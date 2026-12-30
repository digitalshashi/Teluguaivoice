import { VoiceProfile, VoiceSettings } from '../types';
import {
  audioBufferToWavBlob,
  decodeGeminiAudio,
  extractWaveformPeaks,
} from './audioUtils';

export interface ServerHealthInfo {
  status: string;
  sdk: string;
  apiVersion: string;
  hasApiKey: boolean;
  ttsModels: string[];
  liveModels: string[];
  features: {
    voiceReplication: boolean;
    voiceDesign: boolean;
    geminiLive: boolean;
    expressiveTags: boolean;
  };
}

export interface SpeechResult {
  buffer: AudioBuffer;
  blob: Blob;
  mimeType: string;
  model: string;
  waveform: number[];
}

export async function fetchServerHealth(): Promise<ServerHealthInfo | null> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function generateSpeech(
  text: string,
  voice: VoiceProfile,
  settings: VoiceSettings,
  audioContext: AudioContext
): Promise<SpeechResult> {
  const response = await fetch('/api/gemini/tts', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text,
      voiceName: voice.geminiMapping,
      voiceId: voice.geminiVoiceId,
      voiceKey: voice.geminiVoiceKey,
      inlineSampleWavBase64: voice.inlineSampleWavBase64,
      inlineConsentWavBase64: voice.inlineConsentWavBase64,
      settings: {
        ...settings,
        stylePrompt:
          settings.stylePrompt ||
          (voice.designPrompt ? `Voice persona: ${voice.designPrompt}` : undefined),
      },
    }),
  });

  const data = await response.json();

  if (!response.ok || !data.base64Audio) {
    throw new Error(
      data?.error ||
        'The synthesis engine returned an empty response. Please check your text or model selection.'
    );
  }

  const mimeType = data.mimeType || 'audio/pcm;rate=24000';
  const audioBuffer = await decodeGeminiAudio(data.base64Audio, mimeType, audioContext);
  const wavBlob = audioBufferToWavBlob(audioBuffer);
  const waveform = extractWaveformPeaks(audioBuffer, 72);

  return {
    buffer: audioBuffer,
    blob: wavBlob,
    mimeType,
    model: data.model || settings.model,
    waveform,
  };
}

export interface CloudVoiceApiItem {
  id?: string;
  key?: string;
  display_name?: string;
  type?: string;
  model?: string;
  language_code?: string;
  gender?: string;
  accent?: string;
  description?: string;
  expire_time?: string;
  sample_audio?: {
    data?: string;
    mime_type?: string;
  };
}

export async function fetchCloudVoices(): Promise<VoiceProfile[]> {
  const response = await fetch('/api/gemini/voices');
  if (!response.ok) {
    return [];
  }
  const data = await response.json();
  const list: CloudVoiceApiItem[] = Array.isArray(data.voices) ? data.voices : [];

  return list
    .filter((v) => v.type === 'replicated' || v.type === 'prompted')
    .map((v) => {
      const normalizedGender =
        v.gender?.toLowerCase() === 'female'
          ? 'Female'
          : v.gender?.toLowerCase() === 'male'
          ? 'Male'
          : 'Neutral';
      return {
        id: v.id || `cloud_${Math.random().toString(36).slice(2, 8)}`,
        name: v.display_name || v.id || 'Gemini Voice',
        gender: normalizedGender,
        accent: (v.accent as VoiceProfile['accent']) || 'Telangana',
        source: v.type === 'replicated' ? 'Cloned' : 'Designed',
        description:
          v.description ||
          (v.type === 'replicated'
            ? 'Gemini 3.8 Replicated Voice (Google Cloud)'
            : 'Gemini 3.8 Designed Voice (Google Cloud)'),
        geminiMapping: v.id || v.key || 'Zephyr',
        geminiVoiceId: v.id,
        geminiVoiceKey: v.key,
        languageCode: v.language_code || 'te-IN',
        model: v.model || 'gemini-3.8-flash-tts',
        expireTime: v.expire_time,
        sampleAudioBase64: v.sample_audio?.data,
        sampleAudioMimeType: v.sample_audio?.mime_type || 'audio/wav',
        accentColor: v.type === 'replicated' ? '#10b981' : '#8b5cf6',
      } as VoiceProfile;
    });
}

export interface CloneVoicePayload {
  displayName: string;
  sourceAudioBase64: string;
  sourceMimeType?: string;
  consentAudioBase64: string;
  consentMimeType?: string;
  languageCode: string;
  gender: 'Male' | 'Female' | 'Neutral';
  accent: VoiceProfile['accent'];
  description?: string;
  store: boolean;
  model: string;
}

export async function cloneVoiceWithGemini(
  payload: CloneVoicePayload
): Promise<VoiceProfile> {
  const response = await fetch('/api/gemini/voices/clone', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok || !data.voice) {
    throw new Error(data?.error || 'Gemini Voice Replication failed.');
  }

  const v = data.voice;
  const identifier = v.id || v.key || 'Zephyr';

  return {
    id: v.id || `replicated_${Date.now()}`,
    name: v.displayName || payload.displayName,
    gender: payload.gender,
    accent: payload.accent,
    source: 'Cloned',
    description:
      v.description ||
      payload.description ||
      `Cloned voice via Gemini 3.8 Voice Replication (${payload.store ? 'Cloud Stored' : 'Replication Key'})`,
    geminiMapping: identifier,
    geminiVoiceId: v.id,
    geminiVoiceKey: v.key,
    languageCode: v.languageCode || payload.languageCode,
    model: v.model || payload.model,
    expireTime: v.expireTime,
    sampleAudioBase64: v.sampleAudioBase64,
    sampleAudioMimeType: v.sampleAudioMimeType || 'audio/wav',
    createdAt: new Date().toISOString(),
    accentColor: '#10b981',
  };
}

export interface DesignVoicePayload {
  displayName: string;
  prompt: string;
  baseVoice?: string;
  languageCode: string;
  gender: 'Male' | 'Female' | 'Neutral';
  accent: VoiceProfile['accent'];
  persona?: string;
  pitch?: 'low' | 'medium' | 'high';
  model: string;
}

export async function designVoiceWithGemini(
  payload: DesignVoicePayload
): Promise<VoiceProfile> {
  const response = await fetch('/api/gemini/voices/design', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok || !data.voice) {
    throw new Error(data?.error || 'Gemini Voice Design failed.');
  }

  const v = data.voice;
  return {
    id: v.id || `designed_${Date.now()}`,
    name: v.displayName || payload.displayName,
    gender: payload.gender,
    accent: payload.accent,
    source: 'Designed',
    description: v.description || payload.prompt,
    designPrompt: payload.prompt,
    geminiMapping: v.id || 'Zephyr',
    geminiVoiceId: v.id,
    languageCode: v.languageCode || payload.languageCode,
    model: v.model || payload.model,
    expireTime: v.expireTime,
    sampleAudioBase64: v.sampleAudioBase64,
    sampleAudioMimeType: v.sampleAudioMimeType || 'audio/wav',
    createdAt: new Date().toISOString(),
    accentColor: '#8b5cf6',
  };
}

export async function deleteCloudVoice(id: string): Promise<void> {
  const res = await fetch(`/api/gemini/voices/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || 'Failed to delete voice from Google Cloud.');
  }
}