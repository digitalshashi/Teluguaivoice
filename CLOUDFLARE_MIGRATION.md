# Cloudflare Workers + R2 + D1 Migration Guide
## Telugu Voice Studio (ElevenLabs-Style Gemini 3.8 TTS, Voice Lab, Gemini Live & MCP)

This guide walks through migrating **Telugu Voice Studio** from its current Node.js + Express (`server.ts`, `mcpServer.ts`) setup to **Cloudflare Workers** with:

- **Cloudflare Workers + Static Assets** — hosts both the React 19 + Vite frontend (`dist/`) and the Hono API/MCP backend on a single edge domain (no cold-start login walls like `ais-dev-...`, works seamlessly with ChatGPT Connectors & Google Cloud Gemini).
- **Cloudflare D1 (SQLite)** — persists your custom voices, unique Voice Clone IDs (`voice_...`, `voicekey_...`, `preset_...`), generation history, and MCP access token hashes.
- **Cloudflare R2 (Object Storage)** — stores generated 24kHz WAV voice-overs, voice audition samples, and cloned voice reference clips (replacing the current in-memory `audioArtifactStore` `Map`).
- **Frontend-Supplied Gemini API Key (BYOK)** — users enter their own Gemini API key (`AIza...`) in the frontend UI and pass it per request over HTTPS (`X-Gemini-API-Key` header), with an optional Worker Secret fallback for headless ChatGPT/MCP calls.

---

## 1. Architecture Mapping (Before vs. After)

| Current Component | Current Implementation | Cloudflare Target |
| :--- | :--- | :--- |
| **Frontend UI** | Vite SPA served by Express | Cloudflare Workers **Static Assets** (`[assets]` serving `dist/`) |
| **HTTP API Server** | Express 5 (`server.ts`) | **Hono** on Cloudflare Workers (`worker/index.ts`) |
| **MCP Server** | `StreamableHTTPServerTransport` (`mcpServer.ts`) | `WebStandardStreamableHTTPServerTransport` (`worker/mcp.ts`) |
| **Generated WAV Storage** | In-memory `Map` (`audioArtifactStore`, 1h TTL) | **Cloudflare R2** bucket (`AUDIO_BUCKET`) + R2 lifecycle auto-expiry |
| **Voices & History DB** | Browser `localStorage` + Gemini Cloud sync | **Cloudflare D1** database (`DB`) |
| **Gemini Live WebSocket** | Node `ws` server (`/ws/live`) | Cloudflare Workers **`WebSocketPair`** (or Durable Object) |
| **Gemini API Key** | Server `.env` (`GEMINI_API_KEY`) | **Frontend BYOK** (`X-Gemini-API-Key` header) + optional Worker Secret for headless MCP |

---

## 2. Prerequisites & Package Installation

1. Install **Wrangler** (Cloudflare CLI) and **Hono** (lightweight Web Standard router for Workers):

```bash
npm install hono
npm install -D wrangler @cloudflare/workers-types
```

2. Authenticate Wrangler with your Cloudflare account:

```bash
npx wrangler login
```

3. Update `package.json` scripts so you can build the Vite frontend and run/deploy the Worker:

```json
{
  "scripts": {
    "dev:frontend": "vite",
    "dev:worker": "wrangler dev",
    "build": "vite build",
    "deploy": "vite build && wrangler deploy",
    "db:migrate:local": "wrangler d1 migrations apply voice-studio-db --local",
    "db:migrate:prod": "wrangler d1 migrations apply voice-studio-db --remote"
  }
}
```

---

## 3. Provision Cloudflare D1 Database & R2 Bucket

Run these commands once from your project root:

```bash
# 1. Create the D1 SQLite database
npx wrangler d1 create voice-studio-db

# 2. Create the R2 bucket for 24kHz WAV voice-overs & audition samples
npx wrangler r2 bucket create voice-studio-audio
```

Copy the `database_id` printed by `wrangler d1 create voice-studio-db` into `wrangler.toml` below.

*(Optional)* Configure an R2 Lifecycle Rule in the Cloudflare Dashboard (**R2 → voice-studio-audio → Settings → Object lifecycle rules**) to automatically delete objects under prefix `mcp-audio/` after **1 day** so temporary MCP WAV files never accumulate storage costs.

---

## 4. Create `wrangler.toml`

Create `wrangler.toml` in the repository root:

```toml
name = "telugu-voice-studio"
main = "worker/index.ts"
compatibility_date = "2025-05-01"
compatibility_flags = ["nodejs_compat"]

# Serves your built React + Vite SPA directly from the same Worker domain
[assets]
directory = "./dist"
binding = "ASSETS"
not_found_handling = "single-page-application"
run_worker_first = ["/api/*", "/mcp", "/mcp/*", "/ws/*", "/.well-known/*"]

# Cloudflare D1 Database binding (env.DB)
[[d1_databases]]
binding = "DB"
database_name = "voice-studio-db"
database_id = "REPLACE_WITH_YOUR_D1_DATABASE_ID"
migrations_dir = "migrations"

# Cloudflare R2 Storage binding (env.AUDIO_BUCKET)
[[r2_buckets]]
binding = "AUDIO_BUCKET"
bucket_name = "voice-studio-audio"
```

> **Why `run_worker_first` matters:** It ensures `/api/*`, `/mcp`, `/mcp/t/:token`, `/ws/live`, and `/.well-known/*` ALWAYS execute your Worker code instead of returning `index.html`, preventing ChatGPT MCP discovery errors.

---

## 5. Create the D1 Database Schema (`migrations/0001_init.sql`)

Create `migrations/0001_init.sql`:

```sql
-- 1. Custom & synced voices (each voice has a canonical unique_voice_id for Studio & MCP)
CREATE TABLE IF NOT EXISTS voices (
  id TEXT PRIMARY KEY,
  unique_voice_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  gender TEXT NOT NULL DEFAULT 'Neutral',
  accent TEXT NOT NULL DEFAULT 'Telangana',
  source TEXT NOT NULL CHECK (source IN ('Preset', 'Cloned', 'Designed', 'Custom')),
  description TEXT NOT NULL DEFAULT '',
  gemini_mapping TEXT NOT NULL,
  gemini_voice_id TEXT,
  gemini_voice_key TEXT,
  design_prompt TEXT,
  language_code TEXT NOT NULL DEFAULT 'te-IN',
  model TEXT NOT NULL DEFAULT 'gemini-3.8-flash-tts',
  sample_r2_key TEXT,
  accent_color TEXT DEFAULT '#10b981',
  expire_time TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_voices_unique_id ON voices(unique_voice_id);
CREATE INDEX IF NOT EXISTS idx_voices_source ON voices(source);

-- 2. Text-to-Speech generation history (WAV files stored in R2)
CREATE TABLE IF NOT EXISTS generations (
  id TEXT PRIMARY KEY,
  voice_id TEXT NOT NULL,
  voice_name TEXT NOT NULL,
  model TEXT NOT NULL,
  text_content TEXT NOT NULL,
  r2_key TEXT NOT NULL,
  duration_seconds REAL NOT NULL DEFAULT 0,
  byte_size INTEGER NOT NULL DEFAULT 0,
  waveform_json TEXT,
  source_channel TEXT NOT NULL DEFAULT 'studio', -- 'studio' or 'mcp'
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_generations_created_at ON generations(created_at DESC);

-- 3. Temporary MCP audio artifact lookup (maps UUID filename -> R2 key & expiry)
CREATE TABLE IF NOT EXISTS mcp_audio_artifacts (
  id TEXT PRIMARY KEY,
  r2_key TEXT NOT NULL,
  voice_used TEXT NOT NULL,
  model TEXT NOT NULL,
  duration_seconds REAL NOT NULL DEFAULT 0,
  byte_size INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

-- 4. MCP Access Tokens (stores SHA-256 hash only — never raw tokens)
CREATE TABLE IF NOT EXISTS mcp_tokens (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL DEFAULT 'default',
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

Apply the migration locally and to production D1:

```bash
npm run db:migrate:local
npm run db:migrate:prod
```

---

## 6. Worker Types & Environment Bindings (`worker/env.ts`)

Create `worker/env.ts`:

```ts
export interface Env {
  DB: D1Database;
  AUDIO_BUCKET: R2Bucket;
  ASSETS: Fetcher;

  // Optional Worker Secrets (recommended for headless ChatGPT / Gemini MCP clients)
  GEMINI_API_KEY?: string;
  MCP_API_KEY?: string;
  PUBLIC_APP_URL?: string;
}
```

---

## 7. R2 Audio Storage Helper (`worker/r2Storage.ts`)

Replaces the Node.js in-memory `Map` (`audioArtifactStore`) and `Buffer` WAV encoder with Web Standard `Uint8Array` + Cloudflare R2 storage:

```ts
import type { Env } from "./env";

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function pcm16ToWavBytes(
  pcmBytes: Uint8Array,
  sampleRate = 24000,
  numChannels = 1,
  bitsPerSample = 16
): Uint8Array {
  // Return as-is if already a RIFF/WAVE file
  if (
    pcmBytes.length > 12 &&
    pcmBytes[0] === 0x52 && pcmBytes[1] === 0x49 && pcmBytes[2] === 0x46 && pcmBytes[3] === 0x46 &&
    pcmBytes[8] === 0x57 && pcmBytes[9] === 0x41 && pcmBytes[10] === 0x56 && pcmBytes[11] === 0x45
  ) {
    return pcmBytes;
  }

  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBytes.length;
  const wav = new Uint8Array(44 + dataSize);
  const view = new DataView(wav.buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) wav[offset + i] = s.charCodeAt(i);
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);
  wav.set(pcmBytes, 44);
  return wav;
}

export function estimateWavDurationSeconds(wavBytes: Uint8Array): number {
  if (wavBytes.length <= 44) return 0;
  const view = new DataView(wavBytes.buffer, wavBytes.byteOffset, wavBytes.byteLength);
  const byteRate = view.getUint32(28, true) || 48000;
  return Math.round(((wavBytes.length - 44) / byteRate) * 100) / 100;
}

/**
 * Saves a 24kHz WAV to Cloudflare R2 and indexes it in D1.
 */
export async function storeWavInR2(
  env: Env,
  base64Audio: string,
  options: {
    prefix: "mcp-audio" | "studio-audio" | "voice-samples";
    voiceUsed: string;
    model: string;
  }
) {
  const id = crypto.randomUUID();
  const rawBytes = base64ToUint8Array(base64Audio);
  const wavBytes = pcm16ToWavBytes(rawBytes, 24000, 1, 16);
  const durationSeconds = estimateWavDurationSeconds(wavBytes);
  const r2Key = `${options.prefix}/${id}.wav`;

  await env.AUDIO_BUCKET.put(r2Key, wavBytes, {
    httpMetadata: {
      contentType: "audio/wav",
      cacheControl: "private, max-age=3600",
    },
    customMetadata: {
      voiceUsed: options.voiceUsed,
      model: options.model,
    },
  });

  if (options.prefix === "mcp-audio") {
    const now = Date.now();
    const expiresAt = now + 24 * 60 * 60 * 1000; // 24 hours
    await env.DB.prepare(
      `INSERT INTO mcp_audio_artifacts (id, r2_key, voice_used, model, duration_seconds, byte_size, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(id, r2Key, options.voiceUsed, options.model, durationSeconds, wavBytes.byteLength, now, expiresAt)
      .run();
  }

  return {
    id,
    r2Key,
    durationSeconds,
    byteSize: wavBytes.byteLength,
    wavBytes,
  };
}
```

---

## 8. Frontend-Supplied Gemini API Key (BYOK) Strategy & Security

Because you want to provide your Gemini API key from the **frontend**:

### Recommended Security Pattern
1. **Never save the key in `localStorage` or D1 unencrypted.** Store it in React memory (or `sessionStorage` so it clears when the tab closes).
2. **Send it over HTTPS via a dedicated request header (`X-Gemini-API-Key`)** on every `/api/gemini/*` call.
3. **Never log `X-Gemini-API-Key`** in Worker `console.log` / `console.error`.
4. **Never pass the API key in URL query parameters** (URLs appear in Cloudflare request logs and browser history).
5. **For headless MCP clients (ChatGPT Connectors):** ChatGPT cannot read your browser's memory, so either:
   - Set a fallback secret via `npx wrangler secret put GEMINI_API_KEY` for MCP calls, **or**
   - Pass `X-Gemini-API-Key` inside Gemini CLI / Vertex AI ADK / Cursor MCP headers alongside `Authorization: Bearer <MCP_API_KEY>`.

### Worker Key Resolver (`worker/geminiClient.ts`)

```ts
import { GoogleGenAI } from "@google/genai";
import type { Env } from "./env";

export function resolveGeminiApiKey(req: Request, env: Env): string {
  // 1. Frontend-provided BYOK key (highest priority)
  const headerKey = (req.headers.get("x-gemini-api-key") || "").trim();
  if (headerKey) {
    if (!/^AIza[0-9A-Za-z_-]{20,}$/.test(headerKey)) {
      throw new Error("Invalid X-Gemini-API-Key format. Gemini API keys start with AIza...");
    }
    return headerKey;
  }

  // 2. Fallback to Cloudflare Worker Secret (used by headless ChatGPT MCP calls)
  const envKey = (env.GEMINI_API_KEY || "").trim();
  if (envKey) return envKey;

  throw new Error(
    "Missing Gemini API key. Enter your Gemini API key in the top-bar API Key settings (or configure GEMINI_API_KEY as a Cloudflare Worker Secret for headless MCP)."
  );
}

export function createGeminiClient(apiKey: string, apiVersion = "v1beta") {
  return new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion },
  });
}
```

---

## 9. Porting the Express Backend to Hono Worker (`worker/index.ts`)

Create `worker/index.ts` to replace `server.ts`. All routes preserve the exact same paths and JSON payloads your React UI already expects, plus D1 & R2 persistence:

```ts
import { Hono } from "hono";
import { cors } from "hono/cors";
import { Modality } from "@google/genai";
import type { Env } from "./env";
import { resolveGeminiApiKey, createGeminiClient } from "./geminiClient";
import { storeWavInR2 } from "./r2Storage";
import { registerWorkerMcpRoutes } from "./mcp";

const app = new Hono<{ Bindings: Env }>();

const VALID_TTS_MODELS = new Set([
  "gemini-3.8-flash-tts",
  "gemini-3.8-flash-lite-tts",
  "gemini-2.5-flash-preview-tts",
  "gemini-2.5-pro-preview-tts",
]);

app.use("/api/*", cors());

// 1. Health check
app.get("/api/health", (c) => {
  return c.json({
    status: "ok",
    runtime: "cloudflare-workers",
    hasServerApiKey: Boolean(c.env.GEMINI_API_KEY),
    byokFrontendSupported: true,
    storage: { d1: true, r2: true },
    ttsModels: Array.from(VALID_TTS_MODELS),
  });
});

// 2. List voices (merges D1 persisted voices + live Google Cloud Gemini voices)
app.get("/api/gemini/voices", async (c) => {
  const { results: d1Voices } = await c.env.DB.prepare(
    "SELECT * FROM voices ORDER BY created_at DESC"
  ).all();

  let cloudVoices: any[] = [];
  let cloudSynced = false;
  let notice: string | undefined;

  try {
    const apiKey = resolveGeminiApiKey(c.req.raw, c.env);
    const ai = createGeminiClient(apiKey, "v1beta");
    const resp = await ai.voices.list({ api_version: "v1beta" });
    cloudVoices = resp.voices ?? [];
    cloudSynced = true;
  } catch (err: any) {
    notice = err?.message || "Enter your Gemini API key to sync cloud voices.";
  }

  return c.json({
    voices: cloudVoices,
    d1Voices,
    cloudSynced,
    notice,
  });
});

// 3. Verbatim Plain-Text TTS + Save to R2 & D1 History
app.post("/api/gemini/tts", async (c) => {
  try {
    const body = await c.req.json();
    const { text, voiceName, voiceId, voiceKey, settings = {}, saveHistory = true } = body;

    const cleanPlainText = String(text || "")
      .replace(/\[[^\]]*\]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (!cleanPlainText) {
      return c.json({ error: "Please enter plain text to synthesize." }, 400);
    }

    const apiKey = resolveGeminiApiKey(c.req.raw, c.env);
    const ai = createGeminiClient(apiKey, "v1beta");
    const targetModel = VALID_TTS_MODELS.has(settings.model)
      ? settings.model
      : "gemini-3.8-flash-tts";

    const resolvedIdentifier = voiceId || voiceKey || voiceName || "Zephyr";
    const isCustom =
      typeof resolvedIdentifier === "string" &&
      (resolvedIdentifier.startsWith("voice_") || resolvedIdentifier.startsWith("voicekey_"));

    const voiceConfig = isCustom
      ? { voice: resolvedIdentifier }
      : { prebuiltVoiceConfig: { voiceName: resolvedIdentifier } };

    // Strict verbatim contents — never prepend prompt instructions
    const response = await ai.models.generateContent({
      model: targetModel,
      contents: cleanPlainText,
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: { voiceConfig },
      },
    });

    const parts = response.candidates?.[0]?.content?.parts;
    const audioPart = parts?.find((p) => p.inlineData?.data);
    if (!audioPart?.inlineData?.data) {
      return c.json({ error: "Gemini TTS returned an empty audio response." }, 500);
    }

    const base64Audio = audioPart.inlineData.data;
    const mimeType = audioPart.inlineData.mimeType || "audio/pcm;rate=24000";

    // Optional durable R2 + D1 history persistence
    let storedAudioUrl: string | undefined;
    if (saveHistory) {
      const saved = await storeWavInR2(c.env, base64Audio, {
        prefix: "studio-audio",
        voiceUsed: resolvedIdentifier,
        model: targetModel,
      });
      await c.env.DB.prepare(
        `INSERT INTO generations (id, voice_id, voice_name, model, text_content, r2_key, duration_seconds, byte_size, source_channel)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'studio')`
      )
        .bind(
          saved.id,
          resolvedIdentifier,
          voiceName || resolvedIdentifier,
          targetModel,
          cleanPlainText,
          saved.r2Key,
          saved.durationSeconds,
          saved.byteSize
        )
        .run();
      storedAudioUrl = `/api/audio/${saved.id}.wav`;
    }

    return c.json({
      base64Audio,
      mimeType,
      model: targetModel,
      voiceUsed: resolvedIdentifier,
      storedAudioUrl,
    });
  } catch (err: any) {
    return c.json({ error: err?.message || "TTS synthesis failed." }, 500);
  }
});

// 4. Voice Replication (Clone) -> Gemini + R2 Sample + D1 Unique Voice ID
app.post("/api/gemini/voices/clone", async (c) => {
  try {
    const body = await c.req.json();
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
    } = body;

    if (!displayName?.trim() || !sourceAudioBase64 || !consentAudioBase64) {
      return c.json({ error: "Voice name, reference audio, and verbatim consent audio are required." }, 400);
    }

    const apiKey = resolveGeminiApiKey(c.req.raw, c.env);
    const ai = createGeminiClient(apiKey, "v1beta");
    const targetModel = VALID_TTS_MODELS.has(model) ? model : "gemini-3.8-flash-tts";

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
        description: description.trim() || `Cloned ${accent} voice`,
        replicated: {
          source_audio: { data: sourceAudioBase64, mime_type: sourceMimeType },
          consent_audio: { data: consentAudioBase64, mime_type: consentMimeType },
        },
      },
    });

    const uniqueVoiceId = created.id || created.key || `replicated_${crypto.randomUUID()}`;
    let sampleR2Key: string | null = null;
    if (created.sample_audio?.data) {
      const savedSample = await storeWavInR2(c.env, created.sample_audio.data, {
        prefix: "voice-samples",
        voiceUsed: uniqueVoiceId,
        model: targetModel,
      });
      sampleR2Key = savedSample.r2Key;
    }

    await c.env.DB.prepare(
      `INSERT OR REPLACE INTO voices
       (id, unique_voice_id, name, gender, accent, source, description, gemini_mapping, gemini_voice_id, gemini_voice_key, language_code, model, sample_r2_key, expire_time)
       VALUES (?, ?, ?, ?, ?, 'Cloned', ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        uniqueVoiceId,
        uniqueVoiceId,
        created.display_name || displayName.trim(),
        gender,
        accent,
        created.description || description,
        uniqueVoiceId,
        created.id ?? null,
        created.key ?? null,
        languageCode,
        targetModel,
        sampleR2Key,
        created.expire_time ?? null
      )
      .run();

    return c.json({
      success: true,
      voice: {
        id: created.id,
        key: created.key,
        uniqueVoiceId,
        displayName: created.display_name || displayName.trim(),
        type: created.type,
        model: created.model || targetModel,
        languageCode,
        gender,
        accent,
        description: created.description || description,
        expireTime: created.expire_time,
        sampleAudioBase64: created.sample_audio?.data,
        sampleAudioMimeType: created.sample_audio?.mime_type || "audio/wav",
      },
    });
  } catch (err: any) {
    return c.json({ error: err?.message || "Voice cloning failed." }, 500);
  }
});

// 5. Voice Design -> Gemini + R2 Sample + D1 Unique Voice ID
app.post("/api/gemini/voices/design", async (c) => {
  try {
    const body = await c.req.json();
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
    } = body;

    if (!displayName?.trim() || !prompt?.trim()) {
      return c.json({ error: "Display name and prompt are required." }, 400);
    }

    const apiKey = resolveGeminiApiKey(c.req.raw, c.env);
    const ai = createGeminiClient(apiKey, "v1beta");
    const targetModel = VALID_TTS_MODELS.has(model) ? model : "gemini-3.8-flash-tts";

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

    const uniqueVoiceId = created.id || `designed_${crypto.randomUUID()}`;
    let sampleR2Key: string | null = null;
    if (created.sample_audio?.data) {
      const savedSample = await storeWavInR2(c.env, created.sample_audio.data, {
        prefix: "voice-samples",
        voiceUsed: uniqueVoiceId,
        model: targetModel,
      });
      sampleR2Key = savedSample.r2Key;
    }

    await c.env.DB.prepare(
      `INSERT OR REPLACE INTO voices
       (id, unique_voice_id, name, gender, accent, source, description, gemini_mapping, gemini_voice_id, design_prompt, language_code, model, sample_r2_key, accent_color, expire_time)
       VALUES (?, ?, ?, ?, ?, 'Designed', ?, ?, ?, ?, ?, ?, ?, '#8b5cf6', ?)`
    )
      .bind(
        uniqueVoiceId,
        uniqueVoiceId,
        created.display_name || displayName.trim(),
        gender,
        accent,
        prompt.trim(),
        uniqueVoiceId,
        created.id ?? null,
        prompt.trim(),
        languageCode,
        targetModel,
        sampleR2Key,
        created.expire_time ?? null
      )
      .run();

    return c.json({
      success: true,
      voice: {
        id: created.id,
        uniqueVoiceId,
        displayName: created.display_name || displayName.trim(),
        type: created.type,
        model: created.model || targetModel,
        languageCode,
        gender,
        accent,
        description: prompt.trim(),
        expireTime: created.expire_time,
        sampleAudioBase64: created.sample_audio?.data,
        sampleAudioMimeType: created.sample_audio?.mime_type || "audio/wav",
      },
    });
  } catch (err: any) {
    return c.json({ error: err?.message || "Voice design failed." }, 500);
  }
});

// 6. Delete Voice (Gemini + D1 + R2)
app.delete("/api/gemini/voices/:id", async (c) => {
  const id = c.req.param("id");
  const row = await c.env.DB.prepare("SELECT sample_r2_key FROM voices WHERE id = ? OR unique_voice_id = ?")
    .bind(id, id)
    .first<{ sample_r2_key?: string }>();

  try {
    const apiKey = resolveGeminiApiKey(c.req.raw, c.env);
    const ai = createGeminiClient(apiKey, "v1beta");
    if (id.startsWith("voice_")) {
      await ai.voices.delete(id, { api_version: "v1beta" });
    }
  } catch {
    // Continue local cleanup even if already expired on Google Cloud
  }

  if (row?.sample_r2_key) {
    await c.env.AUDIO_BUCKET.delete(row.sample_r2_key);
  }
  await c.env.DB.prepare("DELETE FROM voices WHERE id = ? OR unique_voice_id = ?").bind(id, id).run();
  return c.json({ success: true, id });
});

// 7. Stream stored Studio WAV from R2
app.get("/api/audio/:filename", async (c) => {
  const filename = c.req.param("filename");
  const match = filename.match(/^([0-9a-f-]{36})\.wav$/i);
  if (!match) return c.json({ error: "Invalid audio ID." }, 400);

  const obj = await c.env.AUDIO_BUCKET.get(`studio-audio/${match[1]}.wav`);
  if (!obj) return c.json({ error: "Audio not found." }, 404);

  return new Response(obj.body, {
    headers: {
      "Content-Type": "audio/wav",
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

// 8. Stream MCP WAV from R2
app.get("/api/mcp/audio/:filename", async (c) => {
  const filename = c.req.param("filename");
  const match = filename.match(/^([0-9a-f-]{36})\.wav$/i);
  if (!match) return c.json({ error: "Invalid MCP audio ID." }, 400);

  const obj = await c.env.AUDIO_BUCKET.get(`mcp-audio/${match[1]}.wav`);
  if (!obj) return c.json({ error: "MCP audio artifact not found or expired." }, 404);

  return new Response(obj.body, {
    headers: {
      "Content-Type": "audio/wav",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

// 9. Generation History API (from D1)
app.get("/api/history", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id, voice_id, voice_name, model, text_content, r2_key, duration_seconds, created_at FROM generations ORDER BY created_at DESC LIMIT 50"
  ).all();
  return c.json({ history: results });
});

// 10. Mount Streamable HTTP MCP Server (/mcp, /mcp/t/:token, /.well-known/*)
registerWorkerMcpRoutes(app);

// 11. Fallback to Cloudflare Static Assets (React SPA)
app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
```

---

## 10. Porting the MCP Server to Workers (`worker/mcp.ts`)

In `mcpServer.ts`, swap Node's `StreamableHTTPServerTransport` for **`WebStandardStreamableHTTPServerTransport`** from `@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js`, and swap Node `crypto.scryptSync` for Web Crypto **`crypto.subtle.digest("SHA-256", ...)`** + D1 `mcp_tokens`:

```ts
import type { Hono } from "hono";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { Env } from "./env";
import { resolveGeminiApiKey, createGeminiClient } from "./geminiClient";
import { storeWavInR2 } from "./r2Storage";

async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function verifyMcpToken(token: string, env: Env): Promise<boolean> {
  const incomingHash = await sha256Hex(token);

  // Check Worker Secret MCP_API_KEY first
  if (env.MCP_API_KEY?.trim()) {
    const expectedHash = await sha256Hex(env.MCP_API_KEY.trim());
    if (incomingHash === expectedHash) return true;
  }

  // Otherwise check D1 mcp_tokens table
  const row = await env.DB.prepare("SELECT id FROM mcp_tokens WHERE token_hash = ?")
    .bind(incomingHash)
    .first();
  return Boolean(row);
}

export function registerWorkerMcpRoutes(app: Hono<{ Bindings: Env }>) {
  // Prevent SPA fallback from returning HTML on OAuth discovery probes
  app.all("/.well-known/*", (c) =>
    c.json(
      { error: "not_found", message: "Use Bearer auth on /mcp or tokenized URL /mcp/t/<token>." },
      404,
      { "Access-Control-Allow-Origin": "*" }
    )
  );

  // CORS Preflight
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, Accept, Authorization, X-MCP-API-Key, X-Gemini-API-Key, Mcp-Session-Id, Mcp-Protocol-Version",
  };

  app.options("/mcp", (c) => c.body(null, 204, corsHeaders));
  app.options("/mcp/t/:token", (c) => c.body(null, 204, corsHeaders));

  const handleMcp = async (c: any) => {
    const pathToken = c.req.param("token");
    const authHeader = c.req.header("authorization") || "";
    const bearer = authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : "";
    const token = pathToken || bearer || c.req.header("x-mcp-api-key") || "";

    if (!token || !(await verifyMcpToken(token, c.env))) {
      return c.json(
        { jsonrpc: "2.0", error: { code: -32001, message: "Unauthorized MCP request." }, id: null },
        401,
        { ...corsHeaders, "WWW-Authenticate": 'Bearer realm="Telugu Voice Studio MCP"' }
      );
    }

    if (c.req.method !== "POST") {
      return c.json(
        { jsonrpc: "2.0", error: { code: -32000, message: "Use POST for stateless MCP." }, id: null },
        405,
        { ...corsHeaders, Allow: "POST, OPTIONS" }
      );
    }

    // Normalize Accept header so strict SDK checks never throw 406 Not Acceptable
    const headers = new Headers(c.req.raw.headers);
    const accept = headers.get("accept") || "";
    if (!accept.includes("application/json") || !accept.includes("text/event-stream")) {
      headers.set("accept", "application/json, text/event-stream");
    }
    const normalizedReq = new Request(c.req.raw, { headers });

    const baseUrl = (c.env.PUBLIC_APP_URL || new URL(c.req.url).origin).replace(/\/+$/, "");
    const server = new McpServer({ name: "telugu-voice-studio-mcp", version: "1.0.0" });

    // Register your 6 tools here (list_voices, create_voice_over, design_voice, clone_voice,
    // format_telugu_geeks_script, delete_voice) using:
    //   - resolveGeminiApiKey(c.req.raw, c.env) + createGeminiClient(...)
    //   - storeWavInR2(c.env, base64Audio, { prefix: "mcp-audio", ... })
    //   - c.env.DB for reading/writing custom unique Voice IDs
    // (Copy the exact tool definitions from existing /mcpServer.ts lines 358–974.)

    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });

    await server.connect(transport);
    const mcpResponse = await transport.handleRequest(normalizedReq);

    // Attach CORS headers to the MCP response
    const finalHeaders = new Headers(mcpResponse.headers);
    Object.entries(corsHeaders).forEach(([k, v]) => finalHeaders.set(k, v));
    return new Response(mcpResponse.body, {
      status: mcpResponse.status,
      headers: finalHeaders,
    });
  };

  app.all("/mcp", handleMcp);
  app.all("/mcp/t/:token", handleMcp);
}
```

---

## 11. Porting Gemini Live WebSocket (`/ws/live`)

Cloudflare Workers supports bidirectional WebSockets natively using `WebSocketPair` (no `ws` package needed):

1. When the browser connects to `wss://<your-worker-domain>/ws/live`:
   - Worker checks `Upgrade: websocket`.
   - Creates `const [client, server] = Object.values(new WebSocketPair());` and calls `server.accept()`.
2. Browser sends the first JSON frame `{ type: "setup", geminiApiKey: "AIza...", model: "...", voice: "..." }` (never put the key in the WebSocket URL!).
3. Worker opens an upstream WebSocket (`fetch("https://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=" + encodeURIComponent(apiKey), { headers: { Upgrade: "websocket" } })`) and relays audio/text frames between `server` and upstream.
4. For long-running Live sessions (>30 seconds), wrap the WebSocket relay inside a **Cloudflare Durable Object** so Cloudflare never terminates idle or long voice conversations.

---

## 12. Frontend Updates for BYOK Gemini API Key

### Step 12.1 — Create a Memory/Session Key Helper (`services/apiKeyStore.ts`)

```ts
const SESSION_STORAGE_KEY = "tvs_gemini_api_key_session";

let inMemoryKey = "";

export function getFrontendGeminiKey(): string {
  if (inMemoryKey) return inMemoryKey;
  if (typeof window !== "undefined") {
    return window.sessionStorage.getItem(SESSION_STORAGE_KEY) || "";
  }
  return "";
}

export function setFrontendGeminiKey(key: string): void {
  const clean = key.trim();
  inMemoryKey = clean;
  if (typeof window !== "undefined") {
    if (clean) {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, clean);
    } else {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    }
  }
}

export function buildGeminiHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const key = getFrontendGeminiKey();
  return {
    ...extra,
    ...(key ? { "X-Gemini-API-Key": key } : {}),
  };
}
```

### Step 12.2 — Attach `X-Gemini-API-Key` in `services/geminiService.ts`

Update every `fetch('/api/gemini/...')` call in `services/geminiService.ts` to use `buildGeminiHeaders()`:

```ts
const response = await fetch("/api/gemini/tts", {
  method: "POST",
  headers: buildGeminiHeaders({ "Content-Type": "application/json" }),
  body: JSON.stringify({ /* ... */ }),
});
```

Do the same for:
- `GET /api/gemini/voices`
- `POST /api/gemini/voices/clone`
- `POST /api/gemini/voices/design`
- `DELETE /api/gemini/voices/:id`
- `POST /api/gemini/format-geeks`

### Step 12.3 — Add a Clean "API Key" Button in the Studio Top Bar (`App.tsx`)

Add a masked password input modal in `App.tsx` where users paste their `AIza...` key:
- Shows a green **Key Connected** badge when a key is loaded in session memory.
- Includes a **Clear Key** button that wipes memory + `sessionStorage`.
- Never sends the key to `localStorage` or third-party domains.

---

## 13. Configure Secrets & Deploy to Cloudflare Workers

1. Set your **MCP Bearer token** (required to protect `/mcp` and `/mcp/t/:token`):

```bash
npx wrangler secret put MCP_API_KEY
# Paste a strong 32+ char token, e.g. mcp_tvs_9f3c...
```

2. *(Optional — required ONLY if you want ChatGPT / headless MCP clients to generate audio without passing `X-Gemini-API-Key`)*:

```bash
npx wrangler secret put GEMINI_API_KEY
# Paste your AIza... Gemini API key
```

3. Test locally with real local D1 + R2 emulation:

```bash
npm run build
npx wrangler dev
```

4. Deploy to production:

```bash
npm run deploy
```

Your app and MCP server will go live immediately at:
- **Studio UI:** `https://telugu-voice-studio.<your-subdomain>.workers.dev`
- **ChatGPT Connector URL (No Authentication mode):**
  `https://telugu-voice-studio.<your-subdomain>.workers.dev/mcp/t/<YOUR_MCP_API_KEY>`
- **Google Cloud Gemini CLI / Vertex AI ADK / Cursor URL (Bearer Header):**
  `https://telugu-voice-studio.<your-subdomain>.workers.dev/mcp`

---

## 14. Post-Migration Verification Checklist

- [ ] **Frontend BYOK:** Enter your `AIza...` Gemini API key in the studio UI and generate a plain-text Telugu voice-over — verify `200 OK` and playback works.
- [ ] **R2 Persistence:** Confirm the generated `.wav` file appears in Cloudflare Dashboard → **R2 → voice-studio-audio** under `studio-audio/` and replays via `/api/audio/<uuid>.wav`.
- [ ] **D1 Persistence:** Clone or design a voice, refresh the page, and confirm the voice + its **Unique Voice Clone ID (`voice_...`)** loads from D1.
- [ ] **ChatGPT MCP Connector:** In ChatGPT (**Apps & Connectors → Create**), paste `https://<your-worker-domain>/mcp/t/<YOUR_MCP_API_KEY>`, choose **No authentication**, and click **Create** — verify all 6 tools appear.
- [ ] **Voice ID Auto-Resolve via MCP:** Ask ChatGPT: *"Use create_voice_over with voiceId `<your-voice-id>` to speak: నమస్కారం!"* and confirm it returns a working R2 WAV URL (`https://<your-worker-domain>/api/mcp/audio/<uuid>.wav`).
- [ ] **Payload Limit Note:** Cloudflare Workers Free/Paid plans allow up to **100 MB** request bodies (plenty for 10–30s 24kHz mono WAV cloning uploads, which are ~1–3 MB).
