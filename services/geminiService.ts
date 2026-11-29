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

export const generateSpeech = async (
  text: string,
  voiceName: string,
  settings: VoiceSettings,
  audioContext: AudioContext
): Promise<{ buffer: AudioBuffer; blob: Blob }> => {
  const response = await fetch("/api/gemini/tts", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      text,
      voiceName,
      settings,
    }),
  });

  const data = await response.json();

  if (!response.ok || !data.base64Audio) {
    throw new Error(
      data?.error ||
        "The synthesis engine returned an empty response. This may be due to a temporary service interruption."
    );
  }

  const audioBytes = decode(data.base64Audio);
  const audioBuffer = await decodeAudioData(audioBytes, audioContext);
  const wavBlob = audioBufferToWav(audioBuffer);

  return { buffer: audioBuffer, blob: wavBlob };
};