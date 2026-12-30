import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { WebSocketServer, WebSocket } from "ws";
import { GoogleGenAI, Modality } from "@google/genai";
import { registerMcpRoutes, getMcpAuthState } from "./mcpServer.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SDK_VERSION = "3.12.0";

const VALID_TTS_MODELS = new Set([
  "gemini-3.8-flash-tts",
  "gemini-3.8-flash-lite-tts",
  "gemini-2.5-flash-preview-tts",
  "gemini-2.5-pro-preview-tts",
]);

const VALID_LIVE_MODELS = new Set([
  "gemini-3.8-live",
  "gemini-3.8-live-extended-thinking",
  "gemini-2.5-flash-native-audio-preview-12-2025",
]);

const FALLBACK_LIVE_MODEL = "gemini-2.5-flash-native-audio-preview-12-2025";

const resolveGeminiApiKey = (): string => {
  return (process.env.GEMINI_API_KEY || process.env.API_KEY || "").trim();
};

const getAiClient = (apiVersion: string = "v1beta") => {
  const apiKey = resolveGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured on the server. Add a valid Gemini API key (starting with AIza...) in Settings > Secrets."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      apiVersion,
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
};

function isBillingOrQuotaError(status: number, message: string): boolean {
  if (status === 402 || status === 429) return true;
  return /prepayment credits|RESOURCE_EXHAUSTED|quota exceeded|billing|check your plan/i.test(
    message
  );
}

function parseApiError(error: any): {
  status: number;
  message: string;
  code?: string;
} {
  let status =
    typeof error?.status === "number"
      ? error.status
      : typeof error?.statusCode === "number"
      ? error.statusCode
      : 500;
  let message =
    typeof error?.message === "string" && error.message.trim()
      ? error.message
      : "An unexpected Gemini API error occurred.";
  let apiReason = "";

  const jsonCandidates: string[] = [];
  if (typeof error?.body === "string" && error.body.trim()) {
    jsonCandidates.push(error.body.trim());
  }
  if (typeof message === "string") {
    const firstBrace = message.indexOf("{");
    const lastBrace = message.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      jsonCandidates.push(message.slice(firstBrace, lastBrace + 1));
    }
  }

  for (const candidate of jsonCandidates) {
    try {
      const parsed = JSON.parse(candidate);
      const errObj = parsed?.error ?? parsed;
      if (typeof errObj?.code === "number") {
        status = errObj.code;
      }
      if (typeof errObj?.message === "string" && errObj.message.trim()) {
        message = errObj.message.trim();
      }
      if (Array.isArray(errObj?.details)) {
        const info = errObj.details.find(
          (d: any) => typeof d?.reason === "string"
        );
        if (info?.reason) {
          apiReason = info.reason;
        }
      }
      break;
    } catch {
      // try next candidate
    }
  }

  // Normalize to a single clean line without raw JSON/RPC traces
  message = message.replace(/\s+/g, " ").trim();

  if (
    apiReason === "API_KEY_INVALID" ||
    /API key not valid/i.test(message)
  ) {
    status = 401;
    message =
      "The configured GEMINI_API_KEY is invalid. Update GEMINI_API_KEY in Settings > Secrets.";
  }

  const billing = isBillingOrQuotaError(status, message);
  if (billing && status === 500) {
    status = 402;
  }

  return {
    status,
    message,
    code: billing
      ? "BILLING_CREDITS_DEPLETED"
      : apiReason || undefined,
  };
}

async function startServer() {
  const app = express();
  app.set("trust proxy", true);
  const server = http.createServer(app);
  const PORT = Number(process.env.PORT) || 3000;

  // Allow up to 35MB payloads for 24kHz WAV voice cloning & consent samples
  app.use(express.json({ limit: "35mb" }));

  // Mount Streamable HTTP MCP Server (/mcp, /api/mcp/status, /api/mcp/claim-token, /api/mcp/audio/:filename)
  registerMcpRoutes(app, getAiClient, parseApiError);

  // GET /api/health - SDK and capability status
  app.get("/api/health", (_req, res) => {
    const mcpAuth = getMcpAuthState();
    const apiKey = resolveGeminiApiKey();
    res.json({
      status: "ok",
      sdk: `@google/genai@${SDK_VERSION}`,
      apiVersion: "v1beta",
      hasApiKey: Boolean(apiKey),
      ttsModels: Array.from(VALID_TTS_MODELS),
      liveModels: Array.from(VALID_LIVE_MODELS),
      features: {
        voiceReplication: true,
        voiceDesign: true,
        geminiLive: true,
        expressiveTags: true,
        mcpServer: true,
        mcpAuthConfigured: mcpAuth.configured,
      },
    });
  });

  // GET /api/gemini/voices - Optional background sync of project-stored custom voices
  app.get("/api/gemini/voices", async (_req, res) => {
    if (!resolveGeminiApiKey()) {
      res.json({
        voices: [],
        cloudSynced: false,
        notice: "GEMINI_API_KEY is not configured yet.",
      });
      return;
    }
    try {
      const ai = getAiClient("v1beta");
      const listResponse = await ai.voices.list({ api_version: "v1beta" });
      res.json({
        voices: listResponse.voices ?? [],
        cloudSynced: true,
      });
    } catch (error: any) {
      const { message } = parseApiError(error);
      // Optional cloud voice sync should never break initial page load with a 400 error
      res.json({
        voices: [],
        cloudSynced: false,
        notice: message,
      });
    }
  });

  // POST /api/gemini/voices/clone - Real Gemini Voice Replication (Cloning) via ai.voices.create
  app.post("/api/gemini/voices/clone", async (req, res) => {
    try {
      const {
        displayName,
        sourceAudioBase64,
        sourceMimeType = "audio/wav",
        consentAudioBase64,
        consentMimeType = "audio/wav",
        languageCode = "te-IN",
        gender = "male",
        accent = "Telangana",
        description = "",
        store = true,
        model = "gemini-3.8-flash-tts",
      } = req.body;

      if (!displayName?.trim()) {
        res.status(400).json({ error: "Voice name is required." });
        return;
      }
      if (!sourceAudioBase64 || !consentAudioBase64) {
        res.status(400).json({
          error:
            'Both a reference voice sample (Step 1) and a verbatim spoken consent recording (Step 2) are required. Say: "I am the owner of this voice and I consent to Google using this voice to create a synthetic voice model."',
        });
        return;
      }

      const ai = getAiClient("v1beta");
      const targetModel = VALID_TTS_MODELS.has(model)
        ? model
        : "gemini-3.8-flash-tts";

      const created = await ai.voices.create({
        api_version: "v1beta",
        store: Boolean(store),
        voice: {
          type: "replicated",
          model: targetModel,
          display_name: displayName.trim(),
          language_code: languageCode,
          gender: String(gender).toLowerCase(),
          accent,
          description:
            description?.trim() ||
            `Cloned ${accent} Telugu voice created with Gemini 3.8 Voice Replication.`,
          replicated: {
            source_audio: {
              data: sourceAudioBase64,
              mime_type: sourceMimeType,
            },
            consent_audio: {
              data: consentAudioBase64,
              mime_type: consentMimeType,
            },
          },
        },
      });

      res.json({
        success: true,
        voice: {
          id: created.id,
          key: created.key,
          displayName: created.display_name || displayName.trim(),
          type: created.type,
          model: created.model || targetModel,
          languageCode: created.language_code || languageCode,
          gender: created.gender || gender,
          accent: created.accent || accent,
          description: created.description || description,
          expireTime: created.expire_time,
          sampleAudioBase64: created.sample_audio?.data,
          sampleAudioMimeType: created.sample_audio?.mime_type || "audio/wav",
        },
      });
    } catch (error: any) {
      const { status, message, code } = parseApiError(error);
      const isConsentMismatch = /consent flow failed|recorded phrase|didn't match/i.test(
        message
      );
      if (code === "BILLING_CREDITS_DEPLETED" || isConsentMismatch) {
        console.warn("Server Gemini Voice Clone validation notice:", message);
      } else {
        console.error("Server Gemini Voice Clone Error:", message);
      }
      res.status(status).json({
        error: message,
        code: isConsentMismatch ? "CONSENT_VERIFICATION_FAILED" : code,
      });
    }
  });

  // POST /api/gemini/voices/design - Real Gemini Prompted Voice Design via ai.voices.create
  app.post("/api/gemini/voices/design", async (req, res) => {
    try {
      const {
        displayName,
        prompt,
        baseVoice,
        languageCode = "te-IN",
        gender = "male",
        accent = "Telangana",
        persona = "Studio Narrator",
        pitch = "medium",
        model = "gemini-3.8-flash-tts",
      } = req.body;

      if (!displayName?.trim() || !prompt?.trim()) {
        res.status(400).json({
          error: "Display name and natural-language voice description prompt are required.",
        });
        return;
      }

      const ai = getAiClient("v1beta");
      const targetModel = VALID_TTS_MODELS.has(model)
        ? model
        : "gemini-3.8-flash-tts";

      const created = await ai.voices.create({
        api_version: "v1beta",
        store: true,
        voice: {
          type: "prompted",
          model: targetModel,
          display_name: displayName.trim(),
          language_code: languageCode,
          gender: String(gender).toLowerCase(),
          accent,
          persona,
          pitch,
          description: prompt.trim(),
          prompted: {
            input: prompt.trim(),
            ...(baseVoice ? { base_voice: baseVoice } : {}),
          },
        },
      });

      res.json({
        success: true,
        voice: {
          id: created.id,
          displayName: created.display_name || displayName.trim(),
          type: created.type,
          model: created.model || targetModel,
          languageCode: created.language_code || languageCode,
          gender: created.gender || gender,
          accent: created.accent || accent,
          description: created.description || prompt.trim(),
          expireTime: created.expire_time,
          sampleAudioBase64: created.sample_audio?.data,
          sampleAudioMimeType: created.sample_audio?.mime_type || "audio/wav",
        },
      });
    } catch (error: any) {
      const { status, message, code } = parseApiError(error);
      if (code === "BILLING_CREDITS_DEPLETED") {
        console.warn("Server Gemini Voice Design billing notice:", message);
      } else {
        console.error("Server Gemini Voice Design Error:", message);
      }
      res.status(status).json({ error: message, code });
    }
  });

  // DELETE /api/gemini/voices/:id - Delete a Google-stored custom voice
  app.delete("/api/gemini/voices/:id", async (req, res) => {
    try {
      const { id } = req.params;
      if (!id) {
        res.status(400).json({ error: "Voice ID is required." });
        return;
      }
      const ai = getAiClient("v1beta");
      await ai.voices.delete(id, { api_version: "v1beta" });
      res.json({ success: true, id });
    } catch (error: any) {
      const { status, message } = parseApiError(error);
      console.error("Delete Gemini Voice Error:", message);
      res.status(status).json({ error: message });
    }
  });

  // POST /api/gemini/tts - Latest Gemini 3.8 & 2.5 Text-to-Speech synthesis
  app.post("/api/gemini/tts", async (req, res) => {
    try {
      const {
        text,
        voiceName,
        voiceId,
        voiceKey,
        inlineSampleWavBase64,
        inlineConsentWavBase64,
        settings = {},
      } = req.body;

      if (!text || typeof text !== "string" || !text.trim()) {
        res.status(400).json({ error: "Text prompt is required." });
        return;
      }

      const ai = getAiClient("v1beta");
      const targetModel = VALID_TTS_MODELS.has(settings.model)
        ? settings.model
        : "gemini-3.8-flash-tts";

      // Strip any [Bracketed] stage-direction tags so Gemini TTS NEVER speaks them aloud
      const cleanPlainText = text
        .replace(/\[[^\]]*\]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

      if (!cleanPlainText) {
        res.status(400).json({ error: "Please enter plain text to synthesize." });
        return;
      }

      // Build VoiceConfig supporting:
      // 1. Stored Gemini voice ID (voice_...) or replication key (voicekey_...)
      // 2. Inline zero-shot ReplicatedVoiceConfig (sample + consent 24kHz WAV)
      // 3. Prebuilt speaker name (Zephyr, Fenrir, Kore, etc.)
      const resolvedIdentifier = voiceId || voiceKey || voiceName || "Zephyr";
      const isCustomIdOrKey =
        typeof resolvedIdentifier === "string" &&
        (resolvedIdentifier.startsWith("voice_") ||
          resolvedIdentifier.startsWith("voicekey_"));

      let voiceConfig: Record<string, any>;
      if (inlineSampleWavBase64 && inlineConsentWavBase64 && !isCustomIdOrKey) {
        voiceConfig = {
          replicatedVoiceConfig: {
            mimeType: "audio/wav",
            voiceSampleAudio: inlineSampleWavBase64,
            consentAudio: inlineConsentWavBase64,
          },
        };
      } else if (isCustomIdOrKey) {
        voiceConfig = {
          voice: resolvedIdentifier,
        };
      } else {
        voiceConfig = {
          prebuiltVoiceConfig: { voiceName: resolvedIdentifier },
        };
      }

      // Gemini 3.8 & 2.5 TTS strictly read contents verbatim — never prepend prompt instructions into contents
      const response = await ai.models.generateContent({
        model: targetModel,
        contents: cleanPlainText,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig,
          },
        },
      });

      let base64Audio: string | undefined;
      let mimeType = "audio/pcm;rate=24000";
      const parts = response.candidates?.[0]?.content?.parts;

      if (parts) {
        for (const part of parts) {
          if (part.inlineData?.data) {
            base64Audio = part.inlineData.data;
            if (part.inlineData.mimeType) {
              mimeType = part.inlineData.mimeType;
            }
            break;
          }
        }
      }

      if (!base64Audio) {
        const refusalText = parts?.find((p) => p.text)?.text;
        if (refusalText) {
          res.status(422).json({ error: `Model Refused: ${refusalText}` });
          return;
        }
        res.status(500).json({
          error:
            "The synthesis engine returned an empty response. Please try again.",
        });
        return;
      }

      res.json({
        base64Audio,
        mimeType,
        model: targetModel,
        voiceUsed: resolvedIdentifier,
      });
    } catch (error: any) {
      const { status, message, code } = parseApiError(error);
      if (code === "BILLING_CREDITS_DEPLETED") {
        console.warn("Server Gemini TTS billing notice:", message);
      } else {
        console.error("Server Gemini TTS Error:", message);
      }
      res.status(status).json({ error: message, code });
    }
  });

  // POST /api/gemini/format-geeks - Format prompt into Telugu Geeks script
  app.post("/api/gemini/format-geeks", async (req, res) => {
    try {
      const { prompt, style = "explainer" } = req.body;
      if (!prompt) {
        res.status(400).json({ error: "Missing prompt." });
        return;
      }

      const ai = getAiClient("v1beta");
      const systemInstruction = `You are the master scriptwriter for "Telugu Geeks", the premier Telugu tech YouTuber and podcaster with an energetic Hyderabad tech community voice.
Your task is to take whatever prompt or topic the user provides and transform it into the signature "Telugu Geeks" spoken script format.

ESSENTIAL FORMAT RULES:
1. Speech Modulation Tags:
   Use bracketed emotion cues and Gemini 3.8 vocal tags at key moments: [Excited], [Curious], [Authoritative], [Whispering], [Laughing], [Dramatic], [Calm], <laugh>, <sigh>, <short pause>.

2. Signature Telugu Geeks Structure:
   - Hook: High energy greeting + curiosity hook ("హలో గీక్స్! వెల్కమ్ బ్యాక్...", "హలో టెక్ లవర్స్!").
   - Problem / Teaser: Why this matters to every tech lover or developer.
   - Core Geek Breakdown: Technical concepts explained with crystal clear analogies (blend Telugu with standard English tech terms like 'డెవలపర్', 'ఏపీఐ', 'క్లౌడ్', 'ఫ్రేమ్‌వర్క్', 'బెంచ్‌మార్క్').
   - Hyderabad / Tollywood Relatable Geek Analogy: A witty analogy that every Telugu geek loves.
   - Pro Tip / Inside Hack: [Whispering] Something practical and valuable.
   - Outro: Energetic call to action asking for comments & subscriptions.

3. Style Nuance:
   - 'explainer': Focus on architectural clarity, step-by-step logic, and why it works under the hood.
   - 'review': Focus on real-world benchmarks, thermal throttling, battery, value for money, verdict.
   - 'dev_life': Humorous, Friday evening deploy panic, stackoverflow debugging, coffee vs bugs.
   - 'news': Fast-paced, breaking updates, impact on tech industry.
   - 'quick_short': Compact, 60-90 words max, punchy delivery.

4. Output Language: Modern Conversational Telugu (Telugu script with standard English tech terms transliterated or kept natural).
Do NOT include markdown headers, bold syntax, or meta explanations. Output ONLY the raw spoken script containing the bracketed emotion tags.`;

      const response = await ai.models.generateContent({
        model: "gemini-3.8-flash",
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Style: ${style}\nUser Prompt / Topic: "${prompt}"\nGenerate the complete Telugu Geeks script now.`,
              },
            ],
          },
        ],
        config: {
          systemInstruction,
          temperature: 0.7,
        },
      });

      const script = response.text?.trim();
      if (!script) {
        res.status(500).json({ error: "Empty response from Gemini." });
        return;
      }

      res.json({ script });
    } catch (error: any) {
      const { status, message, code } = parseApiError(error);
      if (code === "BILLING_CREDITS_DEPLETED") {
        console.warn("Server Gemini Format billing notice:", message);
      } else {
        console.error("Server Gemini Format Error:", message);
      }
      res.status(status).json({ error: message, code });
    }
  });

  // WebSocket Server for Real-Time Gemini Live API (/ws/live)
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    const pathname = new URL(
      request.url || "/",
      `http://${request.headers.host || "localhost"}`
    ).pathname;

    if (pathname === "/ws/live") {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    }
    // Let Vite HMR handle all other upgrade paths in dev mode
  });

  wss.on("connection", (clientWs: WebSocket) => {
    let liveSession: any = null;
    let isClosing = false;

    const sendSafe = (payload: Record<string, any>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const connectLiveSession = async (
      ai: GoogleGenAI,
      modelName: string,
      speechConfig: Record<string, any>,
      customSystem: string
    ) => {
      let setupComplete = false;
      const isGemini38Live = modelName.startsWith("gemini-3.8");

      const session = await ai.live.connect({
        model: modelName,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig,
          systemInstruction: customSystem,
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          ...(isGemini38Live ? { enableAffectiveDialog: true } : {}),
        },
        callbacks: {
          onopen: () => {
            // Wait until ai.live.connect resolves (setupComplete) before notifying client
          },
          onmessage: (serverMsg: any) => {
            const sc = serverMsg?.serverContent;
            if (sc?.modelTurn?.parts) {
              for (const part of sc.modelTurn.parts) {
                if (part.inlineData?.data) {
                  sendSafe({
                    type: "audio",
                    data: part.inlineData.data,
                    mimeType:
                      part.inlineData.mimeType || "audio/pcm;rate=24000",
                  });
                }
              }
            }
            if (sc?.outputTranscription?.text) {
              sendSafe({
                type: "transcript",
                role: "model",
                text: sc.outputTranscription.text,
              });
            }
            if (sc?.inputTranscription?.text) {
              sendSafe({
                type: "transcript",
                role: "user",
                text: sc.inputTranscription.text,
              });
            }
            if (sc?.interrupted) {
              sendSafe({ type: "interrupted" });
            }
            if (sc?.turnComplete) {
              sendSafe({ type: "turnComplete" });
            }
          },
          onerror: (err: any) => {
            if (!setupComplete) return;
            const parsed = parseApiError(err);
            if (parsed.code === "BILLING_CREDITS_DEPLETED") {
              console.warn("Gemini Live session billing notice:", parsed.message);
            } else {
              console.warn("Gemini Live session error:", parsed.message);
            }
            sendSafe({
              type: "error",
              code: parsed.code,
              error: parsed.message || "Gemini Live connection error.",
            });
          },
          onclose: (event: any) => {
            if (!setupComplete || isClosing) return;
            const reason = event?.reason || "Live session ended.";
            const billing = isBillingOrQuotaError(0, reason);
            if (billing) {
              sendSafe({
                type: "error",
                code: "BILLING_CREDITS_DEPLETED",
                error: reason,
              });
            } else {
              sendSafe({
                type: "closed",
                reason,
              });
            }
          },
        },
      });

      setupComplete = true;
      return session;
    };

    clientWs.on("message", async (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString());

        if (msg.type === "start") {
          const ai = getAiClient("v1beta");
          const requestedModel = VALID_LIVE_MODELS.has(msg.model)
            ? String(msg.model)
            : "gemini-3.8-live";
          const voiceIdentifier = msg.voiceId || msg.voiceName || "Zephyr";
          const isCustomVoice =
            typeof voiceIdentifier === "string" &&
            (voiceIdentifier.startsWith("voice_") ||
              voiceIdentifier.startsWith("voicekey_"));

          const modeInstruction =
            msg.mode === "reader"
              ? "You are a real-time Telugu & English voice actor in Live Read-Aloud mode. When the user sends text or speaks a script, immediately recite it expressively with studio clarity and natural emotion without adding extra commentary."
              : "You are a warm, expressive, intelligent Telugu & English AI voice partner in Telugu Voice Studio. Respond naturally in conversational Telugu (or English if the user speaks English), keeping answers engaging, crisp, and human-like.";

          const customSystem = msg.systemInstruction
            ? `${modeInstruction}\n${msg.systemInstruction}`
            : modeInstruction;

          const primarySpeechConfig: Record<string, any> = {
            voiceConfig: isCustomVoice
              ? { voice: voiceIdentifier }
              : { prebuiltVoiceConfig: { voiceName: voiceIdentifier } },
          };

          let activeModel = requestedModel;
          let fallbackNotice: string | undefined;

          try {
            liveSession = await connectLiveSession(
              ai,
              requestedModel,
              primarySpeechConfig,
              customSystem
            );
          } catch (primaryErr: any) {
            const parsedPrimary = parseApiError(primaryErr);

            // If a Gemini 3.8 Live model fails (e.g., billing/prepay or model access), attempt Gemini 2.5 Flash Native Audio Live automatically
            if (requestedModel !== FALLBACK_LIVE_MODEL) {
              try {
                const fallbackSpeechConfig: Record<string, any> = {
                  voiceConfig: {
                    prebuiltVoiceConfig: {
                      voiceName: isCustomVoice
                        ? msg.voiceName || "Zephyr"
                        : voiceIdentifier,
                    },
                  },
                };
                liveSession = await connectLiveSession(
                  ai,
                  FALLBACK_LIVE_MODEL,
                  fallbackSpeechConfig,
                  customSystem
                );
                activeModel = FALLBACK_LIVE_MODEL;
                fallbackNotice = `Switched to ${FALLBACK_LIVE_MODEL} because ${requestedModel} was unavailable (${parsedPrimary.message}).`;
              } catch (fallbackErr: any) {
                // Both failed — surface the original clear error
                throw primaryErr;
              }
            } else {
              throw primaryErr;
            }
          }

          sendSafe({
            type: "connected",
            model: activeModel,
            voice: voiceIdentifier,
            fallbackNotice,
          });
        } else if (msg.type === "audio" && liveSession && msg.data) {
          liveSession.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: "audio/pcm;rate=16000",
            },
          });
        } else if (msg.type === "text" && liveSession && msg.text) {
          liveSession.sendClientContent({
            turns: [
              {
                role: "user",
                parts: [{ text: String(msg.text) }],
              },
            ],
            turnComplete: true,
          });
        } else if (msg.type === "stop") {
          isClosing = true;
          try {
            liveSession?.close();
          } catch {}
          liveSession = null;
          sendSafe({ type: "closed", reason: "Stopped by user." });
        }
      } catch (err: any) {
        const { message, code } = parseApiError(err);
        if (code === "BILLING_CREDITS_DEPLETED") {
          console.warn("Live WS billing notice:", message);
        } else {
          console.warn("Live WS session setup notice:", message);
        }
        sendSafe({
          type: "error",
          code,
          error: message,
          billingUrl:
            code === "BILLING_CREDITS_DEPLETED"
              ? "https://aistudio.google.com/projects"
              : undefined,
        });
      }
    });

    clientWs.on("close", () => {
      isClosing = true;
      try {
        liveSession?.close();
      } catch {}
      liveSession = null;
    });
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: { server } },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*all", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(
      `Telugu Voice Studio running on http://localhost:${PORT} (@google/genai@${SDK_VERSION})`
    );
  });
}

startServer();
