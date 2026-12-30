export function base64ToUint8Array(base64: string): Uint8Array {
  const cleanBase64 = base64.replace(/\s/g, '');
  const binaryString = atob(cleanBase64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

/**
 * Decodes either raw 16-bit LE PCM (audio/pcm) or container audio (audio/wav, audio/mp3)
 * returned by Gemini 3.8 / 2.5 TTS into a Web Audio AudioBuffer.
 */
export async function decodeGeminiAudio(
  base64: string,
  mimeType: string,
  ctx: AudioContext
): Promise<AudioBuffer> {
  const bytes = base64ToUint8Array(base64);
  const lowerMime = (mimeType || '').toLowerCase();

  // Check for RIFF WAV header or non-PCM container mime types
  const hasRiffHeader =
    bytes.length > 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46;

  if (hasRiffHeader || lowerMime.includes('wav') || lowerMime.includes('mpeg') || lowerMime.includes('mp3') || lowerMime.includes('ogg')) {
    const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    return await ctx.decodeAudioData(copy);
  }

  // Parse sample rate from mimeType like "audio/pcm;rate=24000"
  const rateMatch = lowerMime.match(/rate=(\d+)/);
  const sampleRate = rateMatch ? parseInt(rateMatch[1], 10) : 24000;
  return decodePcm16ToAudioBuffer(bytes, ctx, sampleRate, 1);
}

export function decodePcm16ToAudioBuffer(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number = 24000,
  numChannels: number = 1
): AudioBuffer {
  let bufferToUse: ArrayBuffer;
  if (data.byteOffset !== 0 || data.byteLength % 2 !== 0) {
    const padded = new Uint8Array(data.byteLength + (data.byteLength % 2));
    padded.set(data);
    bufferToUse = padded.buffer;
  } else {
    bufferToUse = data.buffer.slice(0, data.byteLength);
  }

  const dataInt16 = new Int16Array(bufferToUse);
  const frameCount = Math.floor(dataInt16.length / numChannels);
  const buffer = ctx.createBuffer(numChannels, Math.max(1, frameCount), sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

export function audioBufferToWavArrayBuffer(buffer: AudioBuffer): ArrayBuffer {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const format = 1; // PCM
  const bitDepth = 16;

  const length = buffer.length * numChannels * 2;
  const bufferArray = new ArrayBuffer(44 + length);
  const view = new DataView(bufferArray);

  function writeString(v: DataView, offset: number, str: string) {
    for (let i = 0; i < str.length; i++) {
      v.setUint8(offset + i, str.charCodeAt(i));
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
      const clamped = Math.max(-1, Math.min(1, sample));
      const intSample = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
      view.setInt16(offset, intSample, true);
      offset += 2;
    }
  }

  return bufferArray;
}

export function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  return new Blob([audioBufferToWavArrayBuffer(buffer)], { type: 'audio/wav' });
}

export function extractWaveformPeaks(buffer: AudioBuffer, barCount: number = 64): number[] {
  const channelData = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(channelData.length / barCount));
  const peaks: number[] = [];
  let maxPeak = 0.01;

  for (let i = 0; i < barCount; i++) {
    const start = i * blockSize;
    let sum = 0;
    const end = Math.min(start + blockSize, channelData.length);
    for (let j = start; j < end; j++) {
      const v = Math.abs(channelData[j]);
      if (v > sum) sum = v;
    }
    peaks.push(sum);
    if (sum > maxPeak) maxPeak = sum;
  }

  return peaks.map((p) => Math.max(0.08, Math.min(1, p / maxPeak)));
}

/**
 * Resamples any browser-recorded or uploaded audio (WebM, MP3, M4A, WAV, OGG)
 * into the exact 24kHz, 16-bit signed little-endian mono PCM WAV format
 * required by Google Gemini Voice Replication API.
 */
export async function convertAudioBlobTo24kMonoWav(
  blob: Blob
): Promise<{
  wavBlob: Blob;
  base64: string;
  duration: number;
  waveform: number[];
}> {
  const arrayBuffer = await blob.arrayBuffer();
  const decodeCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
  try {
    const decoded = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));
    const targetSampleRate = 24000;
    // Cap at 35 seconds max to stay cleanly within optimal Gemini Replication window & payload size
    const effectiveDuration = Math.min(decoded.duration, 35);
    const frameCount = Math.max(1, Math.ceil(effectiveDuration * targetSampleRate));

    const offlineCtx = new OfflineAudioContext(1, frameCount, targetSampleRate);
    const source = offlineCtx.createBufferSource();
    source.buffer = decoded;
    source.connect(offlineCtx.destination);
    source.start(0, 0, effectiveDuration);

    const rendered = await offlineCtx.startRendering();
    const wavArrayBuffer = audioBufferToWavArrayBuffer(rendered);
    const wavBytes = new Uint8Array(wavArrayBuffer);
    const base64 = uint8ArrayToBase64(wavBytes);
    const wavBlob = new Blob([wavArrayBuffer], { type: 'audio/wav' });
    const waveform = extractWaveformPeaks(rendered, 48);

    return {
      wavBlob,
      base64,
      duration: rendered.duration,
      waveform,
    };
  } finally {
    if (decodeCtx.state !== 'closed') {
      await decodeCtx.close();
    }
  }
}

/**
 * Converts Web Audio Float32 mono samples into 16-bit little-endian PCM base64
 * for real-time streaming to Gemini Live API (16kHz input).
 */
export function float32ToPcm16Base64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return uint8ArrayToBase64(new Uint8Array(int16.buffer));
}

export function formatDuration(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
