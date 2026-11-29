import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Modality } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
};

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "10mb" }));

  // POST /api/gemini/tts - Text-to-Speech synthesis
  app.post("/api/gemini/tts", async (req, res) => {
    try {
      const { text, voiceName, settings } = req.body;
      if (!text || !voiceName) {
        res.status(400).json({ error: "Missing required fields: text or voiceName." });
        return;
      }

      const ai = getAiClient();

      let speedDesc =
        settings?.speed <= 0.8
          ? "slowly"
          : settings?.speed >= 1.2
          ? "quickly"
          : "at a normal pace";

      if (settings?.targetDuration && settings.targetDuration > 0) {
        speedDesc = `so that the total audio length is exactly ${settings.targetDuration} seconds`;
      }

      const pitchDesc =
        settings?.pitch <= -3
          ? "deep"
          : settings?.pitch >= 3
          ? "high-pitched"
          : "natural";
      const bassDesc = settings?.bass > 60 ? "with a deep resonance" : "clear";

      let instructions = `You are a professional Telugu voice actor. `;

      if (settings?.dynamicEmotion) {
        instructions += `Observe the tone of the text. If you see tags like [Happy], [Sad], [Angry], or [Whispering], adjust your delivery accordingly. `;
      } else {
        instructions += `Use a ${settings?.emotion || "Neutral"} tone of voice. `;
      }

      instructions += `Speak ${speedDesc} with a ${pitchDesc} voice that sounds ${bassDesc}. `;

      const promptedText = `${instructions} Please read the following text exactly as written: ${text}`;

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text: promptedText }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      let base64Audio: string | undefined;
      const parts = response.candidates?.[0]?.content?.parts;

      if (parts) {
        for (const part of parts) {
          if (part.inlineData?.data) {
            base64Audio = part.inlineData.data;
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
            "The synthesis engine returned an empty response. This may be due to a temporary service interruption.",
        });
        return;
      }

      res.json({ base64Audio });
    } catch (error: any) {
      console.error("Server Gemini TTS Error:", error);
      const message =
        error?.message?.includes("500") || error?.status === 500
          ? "Internal Server Error (500). The model failed to synthesize this specific request. Try shortening your text or changing the voice settings."
          : error?.message || "Failed to synthesize speech.";
      res.status(error?.status || 500).json({ error: message });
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

      const ai = getAiClient();
      const systemInstruction = `You are the master scriptwriter for "Telugu Geeks", the premier Telugu tech YouTuber and podcaster with an energetic Hyderabad tech community voice.
Your task is to take whatever prompt or topic the user provides and transform it into the signature "Telugu Geeks" spoken script format.

ESSENTIAL FORMAT RULES:
1. Speech Modulation Tags:
   Use bracketed emotion cues at key moments: [Excited], [Curious], [Authoritative], [Whispering], [Laughing], [Dramatic], [Calm]. The TTS engine uses these cues to deliver natural voice modulation.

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
      console.error("Server Gemini Format Error:", error);
      res.status(error?.status || 500).json({
        error: error?.message || "Failed to format script.",
      });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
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

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
