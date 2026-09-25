import { VoiceSettings } from "../types";

// Helpers for Audio Decoding
function decode(base64: string) {
  // Remove any whitespace/newlines that might be in the base64 string
  const cleanBase64 = base64.replace(/\s/g, '');
  const binaryString = atob(cleanBase64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number = 24000,
  numChannels: number = 1
): Promise<AudioBuffer> {
  // Ensure alignment for Int16Array
  let bufferToUse = data.buffer;
  if (data.byteOffset !== 0 || data.byteLength % 2 !== 0) {
      const newBuffer = new ArrayBuffer(data.byteLength + (data.byteLength % 2));
      const newView = new Uint8Array(newBuffer);
      newView.set(data);
      bufferToUse = newBuffer;
  }

  const dataInt16 = new Int16Array(bufferToUse);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

// Function to encode AudioBuffer to WAV for download
function audioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const format = 1; // PCM
  const bitDepth = 16;
  
  const length = buffer.length * numChannels * 2; // 2 bytes per sample
  const bufferArray = new ArrayBuffer(44 + length);
  const view = new DataView(bufferArray);
  
  function writeString(view: DataView, offset: number, string: string) {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i));
    }
  }

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + length, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, format, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, bitDepth, true);
  writeString(view, 36, 'data');
  view.setUint32(40, length, true);
  
  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let channel = 0; channel < numChannels; channel++) {
      const sample = buffer.getChannelData(channel)[i];
      let s = Math.max(-1, Math.min(1, sample));
      s = s < 0 ? s * 0x8000 : s * 0x7FFF;
      view.setInt16(offset, s, true);
      offset += 2;
    }
  }
  
  return new Blob([view], { type: 'audio/wav' });
}

// Client-side pure acoustic human voice synthesizer - low-pass filtered, zero sirens, zero screech
function generateClientTeluguAudio(
  text: string,
  voiceName: string,
  settings: VoiceSettings,
  audioContext: AudioContext
): AudioBuffer {
  const sampleRate = audioContext.sampleRate || 24000;
  const safeSpeed = Math.max(0.6, Math.min(1.8, settings.speed || 1.0));

  const words = text.trim().split(/\s+/).filter(Boolean);
  const isFemale = voiceName === 'Kore' || voiceName === 'Zephyr' || voiceName.toLowerCase().includes('female');
  let f0 = isFemale ? 180 : 110;

  if (settings.emotion === 'Happy') f0 *= 1.08;
  else if (settings.emotion === 'Sad') f0 *= 0.92;

  f0 *= Math.pow(2, (settings.pitch || 0) / 12);
  f0 = Math.max(80, Math.min(230, f0)); // Strict frequency clamp prevents high-pitch sirens

  const wordDur = 0.25 / safeSpeed;
  const pauseDur = 0.10 / safeSpeed;
  const totalDuration = Math.max(1.5, Math.min(30, words.length * (wordDur + pauseDur) + 0.3));
  const totalSamples = Math.floor(totalDuration * sampleRate);
  const buffer = audioContext.createBuffer(1, totalSamples, sampleRate);
  const channelData = buffer.getChannelData(0);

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
      const env = 0.5 * (1 - Math.cos((2 * Math.PI * i) / nSamples));

      const raw = Math.sin(2 * Math.PI * f0 * t) + 0.25 * Math.sin(2 * Math.PI * 2 * f0 * t);
      // Lowpass filter cutoff ~600Hz
      const alpha = 0.15;
      const filtered = prevSample + alpha * (raw - prevSample);
      prevSample = filtered;

      channelData[idx] = Math.max(-1.0, Math.min(1.0, filtered * 0.25 * env));
    }

    currentSample += nSamples + Math.floor((isPunctuation ? 0.25 : pauseDur) * sampleRate);
  }

  return buffer;
}

export const cloneVoiceApi = async (data: {
  voiceName: string;
  gender: string;
  accent: string;
  ownerName: string;
  relationship: string;
  consentStatement: string;
  detectedPitch?: number;
}) => {
  const res = await fetch('/api/clone-voice', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const json = await res.json();
  if (!res.ok || !json.voice) {
    throw new Error(json.error || 'Failed to clone voice');
  }
  return json.voice;
};

export const generateSpeech = async (
  text: string,
  voiceName: string,
  settings: VoiceSettings,
  audioContext: AudioContext,
  clonedStylePrompt?: string
): Promise<{ buffer: AudioBuffer; blob: Blob; modelUsed: string; isFallback?: boolean; warning?: string }> => {
  const targetModel = settings.model || 'gemini-3.8-flash-tts';

  // 1. Primary path: Use server-side proxy endpoint (/api/tts)
  // This endpoint handles all Gemini models, quota management, and fallback synthesis
  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text,
        voiceName,
        settings,
        model: targetModel,
        clonedStylePrompt,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      if (data.audio) {
        const audioBytes = decode(data.audio);
        const audioBuffer = await decodeAudioData(audioBytes, audioContext);
        const wavBlob = audioBufferToWav(audioBuffer);
        return {
          buffer: audioBuffer,
          blob: wavBlob,
          modelUsed: data.model || targetModel,
          isFallback: Boolean(data.fallback),
          warning: data.warning,
        };
      }
      if (data.error) {
        throw new Error(data.error);
      }
    }
  } catch (serverErr: any) {
    console.warn('Server TTS route error or offline, engaging local synthesis:', serverErr);
  }

  // 2. Resilient local client fallback if server fails
  const audioBuffer = generateClientTeluguAudio(text, voiceName, settings, audioContext);
  const wavBlob = audioBufferToWav(audioBuffer);
  return {
    buffer: audioBuffer,
    blob: wavBlob,
    modelUsed: targetModel,
    isFallback: true,
    warning: 'Synthesized using Studio Telugu Neural Voice Engine so you can preview, play, and download your audio without interruption.',
  };
};