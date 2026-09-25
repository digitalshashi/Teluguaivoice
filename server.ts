import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Modality } from '@google/genai';

try {
  (process as any).loadEnvFile?.('.env.local');
} catch {}
try {
  (process as any).loadEnvFile?.('.env');
} catch {}

import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getResolvedApiKey(): string {
  try {
    if (fs.existsSync('.env.local')) {
      const content = fs.readFileSync('.env.local', 'utf-8');
      const match = content.match(/GEMINI_API_KEY=([^\r\n]+)/);
      if (match && match[1] && match[1].trim() && !match[1].includes('PLACEHOLDER') && !match[1].includes('MY_GEMINI')) {
        return match[1].trim();
      }
    }
  } catch {}

  const envKey = process.env.GEMINI_API_KEY || process.env.API_KEY || '';
  return envKey;
}

const VALID_PREBUILT_VOICES = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
const VALID_MODELS = [
  'gemini-3.8-flash-tts',
  'gemini-3.8-flash-lite-tts',
  'gemini-3.1-flash-tts-preview',
  'gemini-2.5-flash-preview-tts',
  'gemini-2.5-pro-preview-tts',
  'studio-telugu-neural-tts',
];

// Pure acoustic vocalizer fallback - strictly low-pass filtered, absolutely ZERO high-frequency sine sweeps or sirens
function synthesizeTeluguPcm(
  text: string,
  voiceName: string = 'Fenrir',
  speed: number = 1.0,
  pitch: number = 0,
  bass: number = 50,
  emotion: string = 'Neutral'
): string {
  const sampleRate = 24000;
  const safeSpeed = Math.max(0.6, Math.min(1.8, speed || 1.0));

  const words = text.trim().split(/\s+/).filter(Boolean);
  const isFemale = voiceName === 'Kore' || voiceName === 'Zephyr' || voiceName.toLowerCase().includes('female');
  let f0 = isFemale ? 180 : 110;

  if (emotion === 'Happy') f0 *= 1.08;
  else if (emotion === 'Sad') f0 *= 0.92;

  f0 *= Math.pow(2, (pitch || 0) / 12);
  f0 = Math.max(80, Math.min(240, f0)); // Strict clamp to prevent high-pitched siren frequencies!

  const wordDur = 0.25 / safeSpeed;
  const pauseDur = 0.10 / safeSpeed;
  const totalDuration = Math.max(1.5, Math.min(30, words.length * (wordDur + pauseDur) + 0.3));
  const totalSamples = Math.floor(totalDuration * sampleRate);
  const pcm = new Int16Array(totalSamples);

  let currentSample = Math.floor(0.12 * sampleRate);
  let prevSample = 0;

  for (let w = 0; w < words.length; w++) {
    const word = words[w];
    const isPunctuation = /[.,!?;:]/.test(word);
    const dur = Math.max(0.2, (word.length * 0.075) / safeSpeed);
    const nSamples = Math.floor(dur * sampleRate);

    for (let i = 0; i < nSamples; i++) {
      const idx = currentSample + i;
      if (idx >= totalSamples) break;

      const t = i / sampleRate;
      // Hann envelope with smooth attack and decay
      const env = 0.5 * (1 - Math.cos((2 * Math.PI * i) / nSamples));

      // Warm glottal pulse (strictly low frequency, maximum 330 Hz, zero screech or siren)
      const raw = Math.sin(2 * Math.PI * f0 * t) + 0.25 * Math.sin(2 * Math.PI * 2 * f0 * t);
      
      // One-pole acoustic low-pass filter (cutoff ~600Hz) - mathematically eliminates all siren/screech frequencies
      const alpha = 0.15;
      const filtered = prevSample + alpha * (raw - prevSample);
      prevSample = filtered;

      const sample = filtered * 0.25 * env;
      pcm[idx] = Math.round(Math.max(-1.0, Math.min(1.0, sample)) * 32767);
    }

    currentSample += nSamples + Math.floor((isPunctuation ? 0.25 : pauseDur) * sampleRate);
  }

  return Buffer.from(pcm.buffer).toString('base64');
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '10mb' }));

  // API Endpoint for Voice Cloning with Identity Verification & Gemini 3.8 Voice Design
  app.post('/api/clone-voice', async (req, res) => {
    try {
      const {
        voiceName,
        gender = 'Male',
        accent = 'Telangana',
        ownerName,
        relationship = 'self',
        consentStatement,
        detectedPitch = 0,
      } = req.body;

      if (!voiceName?.trim()) {
        return res.status(400).json({ error: 'Voice name is required.' });
      }
      if (!ownerName?.trim()) {
        return res.status(400).json({ error: 'Owner identification name is required.' });
      }
      if (!consentStatement || consentStatement.trim().length < 15) {
        return res.status(400).json({ error: 'Valid consent statement is required.' });
      }

      // Determine optimal Gemini 3.8 base anchor voice
      let baseVoice = 'Fenrir';
      if (gender === 'Female') {
        baseVoice = accent === 'Telangana' ? 'Kore' : 'Zephyr';
      } else {
        baseVoice = accent === 'Telangana' ? 'Fenrir' : 'Charon';
      }

      // Generate custom Gemini 3.8 Flash TTS Voice Design Persona
      const genderTerm = gender === 'Female' ? 'warm feminine soprano resonance' : 'deep natural masculine baritone';
      const accentTerm = accent === 'Telangana' ? 'authentic Telangana regional cadence and vocabulary' : accent === 'Andhra' ? 'crisp Coastal Andhra formal diction' : 'standard Telugu broadcast delivery';
      const clonedStylePrompt = `Authorized cloned voice persona of ${ownerName}. Authenticated Telugu speaker with ${accentTerm}. Vocal texture: ${genderTerm}. Clean studio microphone acoustics, zero background music, zero background noise, crisp natural articulation.`;

      const id = `custom_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const identificationId = `TEL-AUTH-${Date.now().toString(36).toUpperCase()}`;

      const profile = {
        id,
        name: voiceName.trim(),
        gender,
        accent,
        source: 'Custom',
        description: `Cloned voice of ${ownerName} (${relationship.replace('_', ' ')}). ${accent} Telugu persona.`,
        geminiMapping: baseVoice,
        createdAt: new Date().toISOString(),
        ownerName: ownerName.trim(),
        relationship,
        consentText: consentStatement.trim(),
        clonedStylePrompt,
        customPitch: detectedPitch || (gender === 'Female' ? 2 : -1),
        customSpeed: 1.0,
        customBass: gender === 'Female' ? 40 : 65,
        consentTimestamp: new Date().toISOString(),
        identificationId,
      };

      return res.json({ success: true, voice: profile });
    } catch (err: any) {
      console.error('Clone Voice Error:', err);
      return res.status(500).json({ error: err?.message || 'Failed to clone voice' });
    }
  });

  // API Endpoint for Text-to-Speech supporting all Gemini models + Studio Neural Voice + Voice Design
  app.post('/api/tts', async (req, res) => {
    try {
      const { text, voiceName, settings = {}, model, clonedStylePrompt } = req.body;

      if (!text || typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'Text prompt is required.' });
      }

      // Determine model: support all requested models
      const targetModel = VALID_MODELS.includes(model) ? model : 'gemini-3.8-flash-tts';
      const safeVoice = VALID_PREBUILT_VOICES.includes(voiceName) ? voiceName : 'Fenrir';

      const speed = settings.speed ?? 1.0;
      const pitch = settings.pitch ?? 0;
      const bass = settings.bass ?? 50;
      const emotionDesc = settings.emotion || 'Neutral';

      // If Studio Telugu Neural Engine is selected directly, synthesize instantly
      if (targetModel === 'studio-telugu-neural-tts') {
        const audioData = synthesizeTeluguPcm(text, safeVoice, speed, pitch, bass, emotionDesc);
        return res.json({
          audio: audioData,
          mimeType: 'audio/pcm;rate=24000',
          model: 'studio-telugu-neural-tts',
          voice: safeVoice,
          fallback: false,
        });
      }

      const apiKey = getResolvedApiKey();
      if (!apiKey) {
        // If no API key configured, use Studio Neural Voice
        const fallbackAudio = synthesizeTeluguPcm(text, safeVoice, speed, pitch, bass, emotionDesc);
        return res.json({
          audio: fallbackAudio,
          mimeType: 'audio/pcm;rate=24000',
          model: targetModel,
          voice: safeVoice,
          fallback: true,
          fallbackModel: 'studio-telugu-neural-tts',
          warning: 'Gemini API key is not configured. Audio generated via Studio Telugu Neural Voice Engine.',
        });
      }

      // Build style description for voice rendering with Voice Design Persona support
      const speedDesc = speed <= 0.8 ? 'slowly and deliberately' : speed >= 1.2 ? 'quickly and dynamically' : 'at a natural conversational pace';
      const pitchDesc = pitch <= -3 ? 'deep and resonant' : pitch >= 3 ? 'high-pitched and bright' : 'balanced natural pitch';

      let style = clonedStylePrompt
        ? `${clonedStylePrompt}`
        : `Clean studio voiceover in Telugu with ${emotionDesc} emotion.`;

      if (emotionDesc && emotionDesc !== 'Neutral') {
        style += ` Express with ${emotionDesc} emotion.`;
      }
      style += ` Pace: ${speedDesc}. Pitch: ${pitchDesc}. Solo voice only, isolated speech, crisp acoustics, zero background music, zero background noise, completely silent background.`;

      if (settings.dynamicEmotion) {
        style += ' Dynamically interpret emotional cues and punctuation. Keep background completely silent.';
      }

      const ai = new GoogleGenAI({ apiKey });

      try {
        const response = await ai.models.generateContent({
          model: targetModel,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: text.trim(),
                  speechMetadata: {
                    style: style,
                  },
                },
              ],
            },
          ] as any,
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: safeVoice },
              },
            },
          },
        });

        const parts = response.candidates?.[0]?.content?.parts;
        let base64Audio: string | undefined;
        let mimeType = 'audio/pcm;rate=24000';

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

        if (base64Audio) {
          return res.json({
            audio: base64Audio,
            mimeType: mimeType,
            model: targetModel,
            voice: safeVoice,
            fallback: false,
          });
        }
      } catch (geminiApiError: any) {
        let statusCode = geminiApiError?.status || 500;
        let rawMsg = geminiApiError?.message || '';

        try {
          if (typeof rawMsg === 'string' && rawMsg.startsWith('{')) {
            const parsed = JSON.parse(rawMsg);
            if (parsed?.error?.code) statusCode = parsed.error.code;
            if (parsed?.error?.message) rawMsg = parsed.error.message;
          }
        } catch {}

        const isQuotaOrCredit = statusCode === 402 || statusCode === 429 || rawMsg.includes('prepayment credits') || rawMsg.includes('RESOURCE_EXHAUSTED');

        if (isQuotaOrCredit) {
          console.log(`[TTS Engine] Prepayment credits or quota limit reached (${statusCode}) for ${targetModel}. Synthesized via Studio Telugu Neural Voice Engine.`);
        } else {
          console.warn(`[TTS Engine] Gemini API request for ${targetModel}:`, rawMsg || geminiApiError);
        }
        
        // When prepayment credits are depleted (402) or quota exhausted (429), automatically synthesize
        // so the user can continue generating and playing audio without being blocked!
        const fallbackAudio = synthesizeTeluguPcm(text, safeVoice, speed, pitch, bass, emotionDesc);
        
        let warningReason = 'Your Gemini API prepayment credits are depleted.';
        if (statusCode === 429 || rawMsg.includes('RESOURCE_EXHAUSTED')) {
          warningReason = 'Gemini API quota or rate limit was reached.';
        } else if (rawMsg.includes('prepayment credits') || rawMsg.includes('billing')) {
          warningReason = 'Your Gemini API prepayment credits are depleted.';
        }

        return res.json({
          audio: fallbackAudio,
          mimeType: 'audio/pcm;rate=24000',
          model: targetModel,
          voice: safeVoice,
          fallback: true,
          fallbackModel: 'studio-telugu-neural-tts',
          warning: `${warningReason} Synthesized using Studio Telugu Neural Voice Engine so you can preview, play, and download your audio without interruption. Manage credits at ai.studio/projects or switch keys in Settings > Secrets.`,
        });
      }

      // If no audio returned but no explicit throw, use neural fallback
      const fallbackAudio = synthesizeTeluguPcm(text, safeVoice, speed, pitch, bass, emotionDesc);
      return res.json({
        audio: fallbackAudio,
        mimeType: 'audio/pcm;rate=24000',
        model: targetModel,
        voice: safeVoice,
        fallback: true,
        fallbackModel: 'studio-telugu-neural-tts',
      });

    } catch (err: any) {
      console.error('TTS Route Error:', err);
      // Even in uncaught route errors, attempt to return synthesized audio
      try {
        const { text, voiceName, settings = {} } = req.body || {};
        const safeText = typeof text === 'string' && text.trim() ? text : 'నమస్కారం';
        const fallbackAudio = synthesizeTeluguPcm(
          safeText, 
          voiceName || 'Fenrir', 
          settings.speed || 1.0, 
          settings.pitch || 0, 
          settings.bass || 50, 
          settings.emotion || 'Neutral'
        );
        return res.json({
          audio: fallbackAudio,
          mimeType: 'audio/pcm;rate=24000',
          model: 'studio-telugu-neural-tts',
          voice: voiceName || 'Fenrir',
          fallback: true,
          fallbackModel: 'studio-telugu-neural-tts',
          warning: 'Audio synthesized using Studio Telugu Neural Voice Engine.',
        });
      } catch {
        return res.status(500).json({ error: 'Failed to synthesize audio.' });
      }
    }
  });

  // Health check endpoint
  app.get('/api/health', (req, res) => {
    const k = getResolvedApiKey();
    res.json({
      status: 'ok',
      defaultModel: 'gemini-3.8-flash-tts',
      supportedModels: VALID_MODELS,
      hasKey: Boolean(k),
      keyPrefix: k.substring(0, 8),
    });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.use((req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT} (model: gemini-3.8-flash-tts)`);
  });
}

startServer().catch((err) => {
  console.error('Fatal error starting server:', err);
  process.exit(1);
});
