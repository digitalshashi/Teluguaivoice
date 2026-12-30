import crypto from "crypto";
import type { Express, Request, Response, NextFunction } from "express";
import { GoogleGenAI, Modality } from "@google/genai";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

export const MCP_PROTOCOL_VERSION = "2025-03-26";

const VALID_TTS_MODELS = [
  "gemini-3.8-flash-tts",
  "gemini-3.8-flash-lite-tts",
  "gemini-2.5-flash-preview-tts",
  "gemini-2.5-pro-preview-tts",
] as const;

const STUDIO_PRESET_VOICES = [
  {
    voiceId: "preset_m_tg_geeks",
    id: "preset_m_tg_geeks",
    name: "Telugu Geeks",
    geminiVoice: "Zephyr",
    gender: "male",
    accent: "Telangana",
    languageCode: "te-IN",
    description:
      "Energetic Hyderabad tech creator. Confident, crisp, and engaging.",
  },
  {
    voiceId: "preset_m_vicky",
    id: "preset_m_vicky",
    name: "Vicky",
    geminiVoice: "Fenrir",
    gender: "male",
    accent: "Neutral",
    languageCode: "te-IN",
    description:
      "Deep, cinematic storyteller with warm studio resonance.",
  },
  {
    voiceId: "preset_f_tg_1",
    id: "preset_f_tg_1",
    name: "Anjali (TG)",
    geminiVoice: "Kore",
    gender: "female",
    accent: "Telangana",
    languageCode: "te-IN",
    description:
      "Vibrant, confident conversational Telangana voice.",
  },
  {
    voiceId: "preset_f_ap_1",
    id: "preset_f_ap_1",
    name: "Sita (AP)",
    geminiVoice: "Aoede",
    gender: "female",
    accent: "Andhra",
    languageCode: "te-IN",
    description:
      "Calm, articulate Coastal Andhra narrator for audiobooks.",
  },
  {
    voiceId: "preset_f_tg_2",
    id: "preset_f_tg_2",
    name: "Latha (TG)",
    geminiVoice: "Leda",
    gender: "female",
    accent: "Telangana",
    languageCode: "te-IN",
    description:
      "Warm, friendly podcast host with effortless clarity.",
  },
  {
    voiceId: "preset_m_tg_1",
    id: "preset_m_tg_1",
    name: "Raju (TG)",
    geminiVoice: "Orus",
    gender: "male",
    accent: "Telangana",
    languageCode: "te-IN",
    description:
      "Authoritative documentary and broadcast voice.",
  },
  {
    voiceId: "preset_m_ap_1",
    id: "preset_m_ap_1",
    name: "Venu (AP)",
    geminiVoice: "Charon",
    gender: "male",
    accent: "Andhra",
    languageCode: "te-IN",
    description:
      "Soft, expressive storytelling cadence.",
  },
  {
    voiceId: "preset_m_ap_2",
    id: "preset_m_ap_2",
    name: "Krishna (AP)",
    geminiVoice: "Puck",
    gender: "male",
    accent: "Andhra",
    languageCode: "te-IN",
    description:
      "Fast-paced breaking news and tech update anchor.",
  },
];

const PRESET_LOOKUP = new Map<string, string>([
  ...STUDIO_PRESET_VOICES.flatMap((v) => [
    [v.id.toLowerCase(), v.geminiVoice] as [string, string],
    [v.name.toLowerCase(), v.geminiVoice] as [string, string],
    [v.geminiVoice.toLowerCase(), v.geminiVoice] as [string, string],
  ]),
  // Backward-compatible legacy preset aliases
  ["preset_m_tg_vicky", "Fenrir"],
  ["preset_f_ap_ananya", "Kore"],
  ["preset_f_tg_kavya", "Aoede"],
  ["preset_m_ap_ravi", "Orus"],
  ["preset_m_neutral_vikram", "Charon"],
  ["preset_f_neutral_meera", "Leda"],
  ["preset_m_puck_casual", "Puck"],
]);

const KNOWN_PREBUILT_SPEAKERS = new Set([
  "Zephyr",
  "Fenrir",
  "Kore",
  "Aoede",
  "Leda",
  "Orus",
  "Charon",
  "Puck",
]);

interface StoredAudioArtifact {
  id: string;
  buffer: Buffer;
  mimeType: string;
  voiceUsed: string;
  model: string;
  createdAt: number;
  durationSeconds: number;
}

const MAX_AUDIO_ARTIFACTS = 60;
const AUDIO_TTL_MS = 60 * 60 * 1000; // 1 hour
const audioArtifactStore = new Map<string, StoredAudioArtifact>();

// Session-claimed MCP token hash (used only if process.env.MCP_API_KEY is not configured)
let claimedTokenSalt: Buffer | null = null;
let claimedTokenHash: Buffer | null = null;

function sha256(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

function getEnvMcpApiKey(): string | null {
  const key = process.env.MCP_API_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

export function getMcpAuthState(): {
  configured: boolean;
  authSource: "env_secret" | "claimed_session_token" | "unconfigured";
} {
  if (getEnvMcpApiKey()) {
    return { configured: true, authSource: "env_secret" };
  }
  if (claimedTokenHash && claimedTokenSalt) {
    return { configured: true, authSource: "claimed_session_token" };
  }
  return { configured: false, authSource: "unconfigured" };
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const altHeader = req.headers["x-mcp-api-key"] || req.headers["x-api-key"];
  if (typeof altHeader === "string" && altHeader.trim()) {
    return altHeader.trim();
  }
  // Support path capability token (/mcp/t/:token) for ChatGPT Connectors ("No authentication" mode)
  const pathToken = typeof req.params?.token === "string" ? req.params.token.trim() : "";
  if (pathToken) {
    return pathToken;
  }
  // Support query token (?token=... or ?api_key=...)
  const queryToken = req.query?.token ?? req.query?.api_key;
  if (typeof queryToken === "string" && queryToken.trim()) {
    return queryToken.trim();
  }
  return null;
}

function verifyTokenAgainstConfiguredAuth(token: string): boolean {
  const envKey = getEnvMcpApiKey();
  if (envKey) {
    return crypto.timingSafeEqual(sha256(token), sha256(envKey));
  }
  if (claimedTokenHash && claimedTokenSalt) {
    const derived = crypto.scryptSync(token, claimedTokenSalt, 64);
    return (
      derived.length === claimedTokenHash.length &&
      crypto.timingSafeEqual(derived, claimedTokenHash)
    );
  }
  return false;
}

function setMcpCorsHeaders(res: Response) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Accept, Authorization, X-MCP-API-Key, X-API-Key, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID"
  );
  res.setHeader(
    "Access-Control-Expose-Headers",
    "Mcp-Session-Id, Mcp-Protocol-Version"
  );
}

function normalizeAcceptHeaderForMcp(req: Request): { preferSse: boolean } {
  const originalAccept =
    typeof req.headers.accept === "string" ? req.headers.accept : "";
  const hasJson = originalAccept.includes("application/json");
  const hasSse = originalAccept.includes("text/event-stream");
  const preferSse = hasSse && !hasJson;

  if (!hasJson || !hasSse) {
    const normalized = "application/json, text/event-stream";
    req.headers.accept = normalized;
    if (Array.isArray(req.rawHeaders)) {
      let replaced = false;
      for (let i = 0; i < req.rawHeaders.length - 1; i += 2) {
        if (req.rawHeaders[i].toLowerCase() === "accept") {
          req.rawHeaders[i + 1] = normalized;
          replaced = true;
        }
      }
      if (!replaced) {
        req.rawHeaders.push("Accept", normalized);
      }
    }
  }

  return { preferSse };
}

function requireMcpAuth(req: Request, res: Response, next: NextFunction) {
  setMcpCorsHeaders(res);

  const state = getMcpAuthState();
  if (!state.configured) {
    res.setHeader("WWW-Authenticate", 'Bearer realm="Telugu Voice Studio MCP"');
    res.status(401).json({
      jsonrpc: "2.0",
      error: {
        code: -32001,
        message:
          "MCP access token is not configured yet. Add MCP_API_KEY in AI Studio Settings > Secrets, or activate a token on the MCP Connections page.",
      },
      id: null,
    });
    return;
  }

  const token = extractBearerToken(req);
  if (!token || !verifyTokenAgainstConfiguredAuth(token)) {
    res.setHeader("WWW-Authenticate", 'Bearer realm="Telugu Voice Studio MCP"');
    res.status(401).json({
      jsonrpc: "2.0",
      error: {
        code: -32001,
        message:
          "Unauthorized MCP request. Provide Authorization: Bearer <token> or connect via /mcp/t/<token>.",
      },
      id: null,
    });
    return;
  }

  next();
}

function pcm16ToWavBuffer(
  pcmBytes: Buffer,
  sampleRate = 24000,
  numChannels = 1,
  bitsPerSample = 16
): Buffer {
  // If already a valid RIFF WAVE container, return as-is
  if (
    pcmBytes.length > 12 &&
    pcmBytes.toString("ascii", 0, 4) === "RIFF" &&
    pcmBytes.toString("ascii", 8, 12) === "WAVE"
  ) {
    return pcmBytes;
  }

  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBytes.length;
  const header = Buffer.alloc(44);

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // AudioFormat 1 = PCM
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmBytes]);
}

function estimateWavDurationSeconds(wavBuffer: Buffer): number {
  if (wavBuffer.length <= 44) return 0;
  const byteRate = wavBuffer.readUInt32LE(28) || 48000;
  const dataBytes = Math.max(0, wavBuffer.length - 44);
  return Math.round((dataBytes / byteRate) * 100) / 100;
}

function pruneExpiredArtifacts() {
  const now = Date.now();
  for (const [id, item] of audioArtifactStore.entries()) {
    if (now - item.createdAt > AUDIO_TTL_MS) {
      audioArtifactStore.delete(id);
    }
  }
  while (audioArtifactStore.size >= MAX_AUDIO_ARTIFACTS) {
    const oldestKey = audioArtifactStore.keys().next().value;
    if (!oldestKey) break;
    audioArtifactStore.delete(oldestKey);
  }
}

function storeWavArtifact(
  base64Audio: string,
  voiceUsed: string,
  model: string
): StoredAudioArtifact {
  pruneExpiredArtifacts();
  const rawBuffer = Buffer.from(base64Audio, "base64");
  const wavBuffer = pcm16ToWavBuffer(rawBuffer, 24000, 1, 16);
  const id = crypto.randomUUID();
  const artifact: StoredAudioArtifact = {
    id,
    buffer: wavBuffer,
    mimeType: "audio/wav",
    voiceUsed,
    model,
    createdAt: Date.now(),
    durationSeconds: estimateWavDurationSeconds(wavBuffer),
  };
  audioArtifactStore.set(id, artifact);
  return artifact;
}

function getBaseUrl(req: Request): string {
  const forwardedProto = req.headers["x-forwarded-proto"];
  const rawProto =
    typeof forwardedProto === "string"
      ? forwardedProto.split(",")[0].trim().toLowerCase()
      : (req.protocol || "https").toLowerCase();
  const proto = rawProto === "http" ? "http" : "https";

  const rawHostHeader = req.headers["x-forwarded-host"] || req.headers.host || "localhost:3000";
  const candidateHost = (Array.isArray(rawHostHeader) ? rawHostHeader[0] : rawHostHeader)
    .split(",")[0]
    .trim();
  const safeHost = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(candidateHost)
    ? candidateHost
    : "localhost:3000";

  return `${proto}://${safeHost}`;
}

function getPublicBaseUrl(req: Request): {
  currentBaseUrl: string;
  publicBaseUrl: string;
  isPrivateDevHost: boolean;
} {
  const currentBaseUrl = getBaseUrl(req);
  const envPublic = (process.env.SHARED_APP_URL || process.env.PUBLIC_APP_URL || "")
    .trim()
    .replace(/\/+$/, "");

  const isDevHost =
    /^https?:\/\/ais-dev-/i.test(currentBaseUrl) ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(currentBaseUrl);

  if (envPublic && /^https?:\/\//i.test(envPublic)) {
    return {
      currentBaseUrl,
      publicBaseUrl: envPublic,
      isPrivateDevHost: isDevHost,
    };
  }

  if (/^https?:\/\/ais-dev-/i.test(currentBaseUrl)) {
    return {
      currentBaseUrl,
      publicBaseUrl: currentBaseUrl.replace(/^(https?:\/\/)ais-dev-/i, "$1ais-pre-"),
      isPrivateDevHost: true,
    };
  }

  return {
    currentBaseUrl,
    publicBaseUrl: currentBaseUrl,
    isPrivateDevHost: isDevHost,
  };
}

export const MCP_TOOL_CATALOG = [
  {
    name: "list_voices",
    title: "List Voices",
    category: "Voices",
    description:
      "Lists all built-in Telugu/English studio presets plus your custom cloned and designed Google Cloud Gemini voices.",
  },
  {
    name: "create_voice_over",
    title: "Create Voice-Over",
    category: "Synthesis",
    description:
      "Synthesizes a studio-quality voice-over WAV using Gemini 3.8/2.5 TTS with any preset, cloned, or designed voice.",
  },
  {
    name: "design_voice",
    title: "Design Custom Voice",
    category: "Voice Lab",
    description:
      "Creates a new custom voice from a natural-language description via Google Cloud Gemini Voice Design (stored voice_... ID).",
  },
  {
    name: "clone_voice",
    title: "Clone Voice",
    category: "Voice Lab",
    description:
      "Replicates a voice using 24kHz WAV reference + consent audio via Gemini Voice Replication (cloud voice_... or stateless voicekey_...).",
  },
  {
    name: "format_telugu_geeks_script",
    title: "Format Telugu Geeks Script",
    category: "Scripting",
    description:
      "Converts any topic or prompt into a high-energy Telugu Geeks script with expressive [Excited]/[Whispering]/<laugh> speech cues.",
  },
  {
    name: "delete_voice",
    title: "Delete Custom Voice",
    category: "Voices",
    description:
      "Deletes a custom Google Cloud stored voice (voice_...) from your Gemini project.",
  },
];

function createVoiceStudioMcpServer(
  baseUrl: string,
  getAiClient: (apiVersion?: string) => GoogleGenAI,
  parseApiError: (err: any) => { status: number; message: string; code?: string }
) {
  const server = new McpServer({
    name: "telugu-voice-studio-mcp",
    version: "1.0.0",
  });

  // Tool 1: list_voices
  server.tool(
    "list_voices",
    "List all available built-in Telugu & English preset voices and custom cloned/designed voices stored in Google Cloud Gemini.",
    {
      filter: z
        .enum(["all", "preset", "custom"])
        .optional()
        .default("all")
        .describe("Filter by preset voices, custom Google Cloud voices, or all."),
    },
    async ({ filter }) => {
      const result: Record<string, any> = {
        studio: "Telugu Voice Studio",
        supportedTtsModels: VALID_TTS_MODELS,
      };

      if (filter === "all" || filter === "preset") {
        result.presetVoices = STUDIO_PRESET_VOICES;
      }

      if (filter === "all" || filter === "custom") {
        try {
          const ai = getAiClient("v1beta");
          const cloudResp = await ai.voices.list({ api_version: "v1beta" });
          result.customCloudVoices = (cloudResp.voices ?? []).map((v: any) => ({
            voiceId: v.id,
            id: v.id,
            displayName: v.display_name,
            type: v.type,
            model: v.model,
            languageCode: v.language_code,
            gender: v.gender,
            accent: v.accent,
            description: v.description,
            expireTime: v.expire_time,
          }));
        } catch (err: any) {
          const parsed = parseApiError(err);
          result.customCloudVoices = [];
          result.cloudSyncNotice = parsed.message;
        }
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    }
  );

  // Tool 2: create_voice_over
  server.tool(
    "create_voice_over",
    "Generate a studio voice-over audio file (24kHz WAV) in Telugu or English using Gemini TTS. Pass any unique voiceId (cloned voice_..., stateless voicekey_..., or preset_...) and speech will automatically be generated in that exact voice.",
    {
      text: z
        .string()
        .min(1)
        .max(5000)
        .describe(
          "Plain text script to synthesize verbatim in Telugu, English, or Tanglish."
        ),
      voiceId: z
        .string()
        .optional()
        .describe(
          "Unique Voice Clone / Studio ID (e.g., voice_..., voicekey_..., preset_m_tg_geeks, preset_m_vicky, or a voice display name)."
        ),
      voice: z
        .string()
        .optional()
        .describe(
          "Alias for voiceId: prebuilt speaker name (Zephyr, Fenrir, Kore, Aoede, Orus, Charon, Leda, Puck), preset ID (preset_m_tg_geeks), or custom Gemini voice ID (voice_... or voicekey_...)."
        ),
      model: z
        .enum(VALID_TTS_MODELS)
        .optional()
        .default("gemini-3.8-flash-tts")
        .describe("Gemini TTS model to synthesize with."),
      includeBase64: z
        .boolean()
        .optional()
        .default(false)
        .describe("When true, includes raw WAV base64 audio block in addition to the direct download URL."),
    },
    async ({
      text,
      voiceId,
      voice,
      model,
      includeBase64,
    }) => {
      try {
        const ai = getAiClient("v1beta");
        const requestedInput = (voiceId || voice || "preset_m_tg_geeks").trim();

        let resolvedVoice = requestedInput;
        let resolvedDisplayName: string | undefined;

        if (
          requestedInput.startsWith("voice_") ||
          requestedInput.startsWith("voicekey_")
        ) {
          resolvedVoice = requestedInput;
        } else {
          const presetSpeaker = PRESET_LOOKUP.get(requestedInput.toLowerCase());
          if (presetSpeaker) {
            resolvedVoice = presetSpeaker;
          } else if (!KNOWN_PREBUILT_SPEAKERS.has(requestedInput)) {
            // Auto-resolve custom cloud voice by display name or ID
            try {
              const cloudResp = await ai.voices.list({ api_version: "v1beta" });
              const match = (cloudResp.voices ?? []).find(
                (v: any) =>
                  v.id === requestedInput ||
                  String(v.display_name || "").toLowerCase() ===
                    requestedInput.toLowerCase()
              );
              if (match?.id) {
                resolvedVoice = match.id;
                resolvedDisplayName = match.display_name;
              }
            } catch {
              // Fall back to requestedInput as-is
            }
          }
        }

        const isCustomIdOrKey =
          resolvedVoice.startsWith("voice_") || resolvedVoice.startsWith("voicekey_");

        const cleanPlainText = text
          .replace(/\[[^\]]*\]/g, " ")
          .replace(/\s+/g, " ")
          .trim();

        const voiceConfig: Record<string, any> = isCustomIdOrKey
          ? { voice: resolvedVoice }
          : { prebuiltVoiceConfig: { voiceName: resolvedVoice } };

        const response = await ai.models.generateContent({
          model,
          contents: cleanPlainText,
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: { voiceConfig },
          },
        });

        const parts = response.candidates?.[0]?.content?.parts;
        const audioPart = parts?.find((p) => p.inlineData?.data);

        if (!audioPart?.inlineData?.data) {
          const refusalText = parts?.find((p) => p.text)?.text;
          return {
            isError: true,
            content: [
              {
                type: "text",
                text: refusalText
                  ? `Synthesis refused: ${refusalText}`
                  : "Gemini TTS returned an empty audio response.",
              },
            ],
          };
        }

        const artifact = storeWavArtifact(
          audioPart.inlineData.data,
          resolvedVoice,
          model
        );
        const audioUrl = `${baseUrl}/api/mcp/audio/${artifact.id}.wav`;

        const payload = {
          success: true,
          audioUrl,
          mimeType: "audio/wav",
          durationSeconds: artifact.durationSeconds,
          byteSize: artifact.buffer.length,
          voiceId: requestedInput,
          voiceUsed: resolvedVoice,
          ...(resolvedDisplayName ? { displayName: resolvedDisplayName } : {}),
          model,
          expiresInMinutes: 60,
        };

        const contentBlocks: Array<any> = [
          {
            type: "text",
            text: JSON.stringify(payload, null, 2),
          },
        ];

        if (includeBase64) {
          contentBlocks.push({
            type: "audio",
            data: artifact.buffer.toString("base64"),
            mimeType: "audio/wav",
          });
        }

        return { content: contentBlocks };
      } catch (err: any) {
        const parsed = parseApiError(err);
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  error: parsed.message,
                  code: parsed.code || "TTS_ERROR",
                },
                null,
                2
              ),
            },
          ],
        };
      }
    }
  );

  // Tool 3: design_voice
  server.tool(
    "design_voice",
    "Create a brand new custom voice on Google Cloud Gemini from a natural-language description (Prompted Voice Design). Returns a reusable voice_... ID for voice-overs.",
    {
      displayName: z
        .string()
        .min(2)
        .max(80)
        .describe("Name for the newly created custom voice."),
      prompt: z
        .string()
        .min(15)
        .max(1000)
        .describe(
          "Detailed natural-language description of the voice timbre, age, accent, pacing, and persona."
        ),
      gender: z.enum(["male", "female", "neutral"]).optional().default("male"),
      accent: z.string().optional().default("Telangana"),
      languageCode: z.string().optional().default("te-IN"),
      pitch: z.enum(["low", "medium", "high"]).optional().default("medium"),
      persona: z.string().optional().default("Studio Narrator"),
      baseVoice: z
        .string()
        .optional()
        .describe("Optional prebuilt base voice to remix (e.g., Zephyr, Kore, Fenrir)."),
      model: z
        .enum(VALID_TTS_MODELS)
        .optional()
        .default("gemini-3.8-flash-tts"),
    },
    async ({
      displayName,
      prompt,
      gender,
      accent,
      languageCode,
      pitch,
      persona,
      baseVoice,
      model,
    }) => {
      try {
        const ai = getAiClient("v1beta");
        const created = await ai.voices.create({
          api_version: "v1beta",
          store: true,
          voice: {
            type: "prompted",
            model,
            display_name: displayName.trim(),
            language_code: languageCode,
            gender,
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

        let auditionUrl: string | undefined;
        if (created.sample_audio?.data) {
          const artifact = storeWavArtifact(
            created.sample_audio.data,
            created.id || displayName,
            model
          );
          auditionUrl = `${baseUrl}/api/mcp/audio/${artifact.id}.wav`;
        }

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  success: true,
                  voiceId: created.id,
                  displayName: created.display_name || displayName,
                  type: created.type || "prompted",
                  model: created.model || model,
                  languageCode: created.language_code || languageCode,
                  accent: created.accent || accent,
                  expireTime: created.expire_time,
                  auditionUrl,
                  usageTip: `Pass voice: "${created.id}" to create_voice_over to generate speech in this voice.`,
                },
                null,
                2
              ),
            },
          ],
        };
      } catch (err: any) {
        const parsed = parseApiError(err);
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  error: parsed.message,
                  code: parsed.code || "VOICE_DESIGN_ERROR",
                },
                null,
                2
              ),
            },
          ],
        };
      }
    }
  );

  // Tool 4: clone_voice
  server.tool(
    "clone_voice",
    "Clone/replicate a custom voice via Google Cloud Gemini Voice Replication using base64-encoded 24kHz mono WAV reference audio and consent audio.",
    {
      displayName: z.string().min(2).max(80),
      sourceAudioBase64: z
        .string()
        .min(100)
        .describe("Base64-encoded 24kHz 16-bit mono WAV voice reference sample (10–30s)."),
      consentAudioBase64: z
        .string()
        .min(100)
        .describe(
          'Base64-encoded 24kHz 16-bit mono WAV spoken consent audio reading verbatim: "I am the owner of this voice and I consent to Google using this voice to create a synthetic voice model."'
        ),
      languageCode: z.string().optional().default("te-IN"),
      gender: z.enum(["male", "female", "neutral"]).optional().default("male"),
      accent: z.string().optional().default("Telangana"),
      description: z.string().max(400).optional(),
      store: z
        .boolean()
        .optional()
        .default(true)
        .describe("True to store as cloud voice_... ID; false to return stateless voicekey_..."),
      model: z
        .enum(VALID_TTS_MODELS)
        .optional()
        .default("gemini-3.8-flash-tts"),
    },
    async ({
      displayName,
      sourceAudioBase64,
      consentAudioBase64,
      languageCode,
      gender,
      accent,
      description,
      store,
      model,
    }) => {
      try {
        const ai = getAiClient("v1beta");
        const created = await ai.voices.create({
          api_version: "v1beta",
          store,
          voice: {
            type: "replicated",
            model,
            display_name: displayName.trim(),
            language_code: languageCode,
            gender,
            accent,
            description:
              description?.trim() ||
              `Cloned ${accent} voice created via Telugu Voice Studio MCP.`,
            replicated: {
              source_audio: {
                data: sourceAudioBase64,
                mime_type: "audio/wav",
              },
              consent_audio: {
                data: consentAudioBase64 || sourceAudioBase64,
                mime_type: "audio/wav",
              },
            },
          },
        });

        let auditionUrl: string | undefined;
        if (created.sample_audio?.data) {
          const artifact = storeWavArtifact(
            created.sample_audio.data,
            created.id || created.key || displayName,
            model
          );
          auditionUrl = `${baseUrl}/api/mcp/audio/${artifact.id}.wav`;
        }

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  success: true,
                  voiceId: created.id,
                  voiceKey: created.key,
                  displayName: created.display_name || displayName,
                  type: created.type || "replicated",
                  model: created.model || model,
                  expireTime: created.expire_time,
                  auditionUrl,
                  usageTip: `Pass voice: "${created.id || created.key}" to create_voice_over.`,
                },
                null,
                2
              ),
            },
          ],
        };
      } catch (err: any) {
        const parsed = parseApiError(err);
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  error: parsed.message,
                  code: parsed.code || "VOICE_CLONE_ERROR",
                },
                null,
                2
              ),
            },
          ],
        };
      }
    }
  );

  // Tool 5: format_telugu_geeks_script
  server.tool(
    "format_telugu_geeks_script",
    "Transform any topic, English prompt, or raw notes into a high-energy Telugu Geeks spoken script with Gemini TTS emotion cues.",
    {
      prompt: z.string().min(2).max(2000).describe("Topic, tech concept, or raw script notes."),
      style: z
        .enum(["explainer", "review", "dev_life", "news", "quick_short"])
        .optional()
        .default("explainer"),
    },
    async ({ prompt, style }) => {
      try {
        const ai = getAiClient("v1beta");
        const response = await ai.models.generateContent({
          model: "gemini-3.8-flash",
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `Style: ${style}\nUser Prompt / Topic: "${prompt}"\nGenerate the complete Telugu Geeks spoken audio script with [Excited], [Curious], [Authoritative], [Whispering], [Laughing], and <short pause> tags. Output ONLY the raw spoken script without markdown formatting.`,
                },
              ],
            },
          ],
          config: {
            systemInstruction:
              'You are the lead Telugu Geeks tech scriptwriter. Write conversational modern Hyderabad Telugu scripts blending natural English tech terms and vocal emotion tags ready for Gemini TTS.',
            temperature: 0.7,
          },
        });

        const script = response.text?.trim();
        if (!script) {
          return {
            isError: true,
            content: [{ type: "text", text: "Empty response from Gemini formatter." }],
          };
        }

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ success: true, style, script }, null, 2),
            },
          ],
        };
      } catch (err: any) {
        const parsed = parseApiError(err);
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: JSON.stringify(
                { error: parsed.message, code: parsed.code || "FORMAT_ERROR" },
                null,
                2
              ),
            },
          ],
        };
      }
    }
  );

  // Tool 6: delete_voice
  server.tool(
    "delete_voice",
    "Delete a custom Google Cloud Gemini voice by its voice_... ID.",
    {
      voiceId: z
        .string()
        .regex(/^voice_[a-zA-Z0-9_-]+$/, "Must be a valid Gemini voice_... ID"),
    },
    async ({ voiceId }) => {
      try {
        const ai = getAiClient("v1beta");
        await ai.voices.delete(voiceId, { api_version: "v1beta" });
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ success: true, deletedVoiceId: voiceId }, null, 2),
            },
          ],
        };
      } catch (err: any) {
        const parsed = parseApiError(err);
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: JSON.stringify(
                { error: parsed.message, code: parsed.code || "DELETE_VOICE_ERROR" },
                null,
                2
              ),
            },
          ],
        };
      }
    }
  );

  // MCP Resource: Voice Catalog
  server.resource(
    "voice-catalog",
    "voice-studio://catalog",
    {
      description: "Preset studio voices and supported Gemini TTS models.",
      mimeType: "application/json",
    },
    async () => ({
      contents: [
        {
          uri: "voice-studio://catalog",
          mimeType: "application/json",
          text: JSON.stringify(
            {
              presetVoices: STUDIO_PRESET_VOICES,
              supportedTtsModels: VALID_TTS_MODELS,
            },
            null,
            2
          ),
        },
      ],
    })
  );

  // MCP Resource: Quick Start Guide
  server.resource(
    "mcp-guide",
    "voice-studio://guide",
    {
      description: "Instructions for creating voices and voice-overs via MCP.",
      mimeType: "text/plain",
    },
    async () => ({
      contents: [
        {
          uri: "voice-studio://guide",
          mimeType: "text/plain",
          text: [
            "Telugu Voice Studio MCP Server Guide",
            "1. Call list_voices to inspect preset Telugu/English voices and your custom Google Cloud Gemini voices.",
            "2. Call design_voice to create a new custom voice from a prompt, or clone_voice with 24kHz WAV reference + consent audio.",
            "3. Optionally call format_telugu_geeks_script to write a Telugu Geeks script with [Excited]/[Whispering] cues.",
            "4. Call create_voice_over with your script and voice name/ID to get a 24kHz WAV audioUrl ready for playback or download.",
          ].join("\n"),
        },
      ],
    })
  );

  return server;
}

export function registerMcpRoutes(
  app: Express,
  getAiClient: (apiVersion?: string) => GoogleGenAI,
  parseApiError: (err: any) => { status: number; message: string; code?: string }
) {
  // Public status metadata (never reveals secrets or tokens)
  app.get("/api/mcp/status", (req: Request, res: Response) => {
    const auth = getMcpAuthState();
    const { currentBaseUrl, publicBaseUrl, isPrivateDevHost } = getPublicBaseUrl(req);
    res.json({
      status: "online",
      protocolVersion: MCP_PROTOCOL_VERSION,
      transport: "Streamable HTTP (Stateless)",
      endpointUrl: `${currentBaseUrl}/mcp`,
      publicEndpointUrl: `${publicBaseUrl}/mcp`,
      isPrivateDevHost,
      authConfigured: auth.configured,
      authSource: auth.authSource,
      tools: MCP_TOOL_CATALOG,
      cachedAudioCount: audioArtifactStore.size,
      vpcReady: true,
    });
  });

  // Prevent Vite/SPA catch-all from returning HTML 200 on OAuth/MCP .well-known probes
  app.use("/.well-known", (_req: Request, res: Response) => {
    setMcpCorsHeaders(res);
    res.status(404).json({
      error: "not_found",
      message:
        "OAuth discovery is not enabled on this MCP server. Use Bearer token authentication on /mcp or tokenized URL /mcp/t/<token>.",
    });
  });

  // One-time token bootstrap for preview/VPC environments before MCP_API_KEY is set in Settings > Secrets
  app.post("/api/mcp/claim-token", (req: Request, res: Response) => {
    const auth = getMcpAuthState();
    if (auth.authSource === "env_secret") {
      res.status(409).json({
        error:
          "MCP_API_KEY is already configured via server environment Secrets. Manage it in Settings > Secrets.",
      });
      return;
    }
    if (auth.authSource === "claimed_session_token") {
      res.status(409).json({
        error:
          "An MCP access token has already been claimed for this server session. Configure MCP_API_KEY in Settings > Secrets to rotate it permanently.",
      });
      return;
    }

    const rawToken = typeof req.body?.token === "string" ? req.body.token.trim() : "";
    if (rawToken.length < 16 || rawToken.length > 128) {
      res.status(400).json({
        error: "Access token must be between 16 and 128 characters long.",
      });
      return;
    }

    const salt = crypto.randomBytes(16);
    const hash = crypto.scryptSync(rawToken, salt, 64);
    claimedTokenSalt = salt;
    claimedTokenHash = hash;

    res.json({
      success: true,
      authSource: "claimed_session_token",
      message:
        "MCP access token activated and locked on server. For ChatGPT / external Shared App access, also save this exact token as MCP_API_KEY in Settings > Secrets.",
    });
  });

  // Serve generated WAV artifacts by strict UUID filename (in-memory only, no filesystem access)
  app.get("/api/mcp/audio/:filename", (req: Request, res: Response) => {
    setMcpCorsHeaders(res);
    const filename = String(req.params.filename || "");
    const match = filename.match(
      /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.wav$/i
    );
    if (!match) {
      res.status(400).json({ error: "Invalid audio artifact identifier." });
      return;
    }

    pruneExpiredArtifacts();
    const artifact = audioArtifactStore.get(match[1]);
    if (!artifact) {
      res.status(404).json({ error: "Audio artifact not found or expired." });
      return;
    }

    res.setHeader("Content-Type", "audio/wav");
    res.setHeader("Content-Length", String(artifact.buffer.length));
    res.setHeader(
      "Content-Disposition",
      `inline; filename="voiceover-${artifact.id.slice(0, 8)}.wav"`
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.send(artifact.buffer);
  });

  const handleMcpPost = async (req: Request, res: Response) => {
    setMcpCorsHeaders(res);
    const { preferSse } = normalizeAcceptHeaderForMcp(req);
    const { publicBaseUrl } = getPublicBaseUrl(req);
    const server = createVoiceStudioMcpServer(publicBaseUrl, getAiClient, parseApiError);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: !preferSse,
    });

    res.on("close", () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });

    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error: any) {
      console.warn("MCP transport error:", error?.message || error);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: {
            code: -32603,
            message: "Internal MCP server error.",
          },
          id: null,
        });
      }
    }
  };

  const handleMcpOptions = (_req: Request, res: Response) => {
    setMcpCorsHeaders(res);
    res.status(204).end();
  };

  const handleMcpMethodNotAllowed = (_req: Request, res: Response) => {
    setMcpCorsHeaders(res);
    res.setHeader("Allow", "POST, OPTIONS");
    res.status(405).json({
      jsonrpc: "2.0",
      error: {
        code: -32000,
        message:
          "Method not allowed. This stateless MCP server accepts JSON-RPC 2.0 POST requests.",
      },
      id: null,
    });
  };

  // CORS Preflight for standard (/mcp) and tokenized ChatGPT (/mcp/t/:token) endpoints
  app.options("/mcp", handleMcpOptions);
  app.options("/mcp/t/:token", handleMcpOptions);

  // Streamable HTTP MCP Endpoints (Stateless - Cloud Run, Private VPC, ChatGPT Connectors, Gemini CLI / Vertex AI ADK)
  app.post("/mcp", requireMcpAuth, handleMcpPost);
  app.post("/mcp/t/:token", requireMcpAuth, handleMcpPost);

  // Per MCP Streamable HTTP spec, stateless servers return 405 + Allow: POST, OPTIONS for GET/DELETE
  app.get("/mcp", requireMcpAuth, handleMcpMethodNotAllowed);
  app.get("/mcp/t/:token", requireMcpAuth, handleMcpMethodNotAllowed);
  app.delete("/mcp", requireMcpAuth, handleMcpMethodNotAllowed);
  app.delete("/mcp/t/:token", requireMcpAuth, handleMcpMethodNotAllowed);
}
