export type Accent = 'Telangana' | 'Andhra' | 'Neutral' | 'Indian English';
export type Gender = 'Male' | 'Female' | 'Neutral';
export type VoiceSource = 'Preset' | 'Cloned' | 'Designed' | 'Custom';
export type Relationship = 'self' | 'authorized_client' | 'authorized_actor' | 'other_authorized';

export type GeminiTtsModelId =
  | 'gemini-3.8-flash-tts'
  | 'gemini-3.8-flash-lite-tts'
  | 'gemini-2.5-flash-preview-tts'
  | 'gemini-2.5-pro-preview-tts';

export interface VoiceProfile {
  id: string;
  name: string;
  gender: Gender;
  accent: Accent;
  source: VoiceSource;
  description: string;
  /** Prebuilt speaker name (e.g. 'Fenrir', 'Kore') or Gemini voice ID ('voice_...') or key ('voicekey_...') */
  geminiMapping: string;
  /** Real Google Cloud voice ID returned by ai.voices.create (store=true) */
  geminiVoiceId?: string;
  /** Client-managed voice replication key returned by ai.voices.create (store=false) */
  geminiVoiceKey?: string;
  /** Optional inline 24kHz 16-bit mono WAV base64 sample for direct replicatedVoiceConfig fallback */
  inlineSampleWavBase64?: string;
  /** Optional inline 24kHz 16-bit mono WAV base64 consent audio for direct replicatedVoiceConfig */
  inlineConsentWavBase64?: string;
  /** Optional preview sample audio data URL or base64 */
  sampleAudioBase64?: string;
  sampleAudioMimeType?: string;
  /** Natural language persona / voice design prompt */
  designPrompt?: string;
  languageCode?: string;
  model?: string;
  createdAt?: string;
  expireTime?: string;
  ownerName?: string;
  relationship?: Relationship;
  consentText?: string;
  accentColor?: string;
}

export interface VoiceSettings {
  model: GeminiTtsModelId;
  speed: number; // 0.5 - 2.0
  pitch: number; // -5 to +5
  bass: number; // 0 - 100
  emotion: string; // 'Neutral', 'Happy', etc.
  targetDuration?: number;
  dynamicEmotion: boolean;
  stylePrompt?: string;
}

export interface GenerationHistoryItem {
  id: string;
  voiceId: string;
  voiceName: string;
  model: string;
  text: string;
  audioUrl: string;
  duration: number;
  timestamp: string;
  waveform: number[];
}

export interface GenerationLog {
  id: string;
  voiceId: string;
  textSnippet: string;
  timestamp: string;
  isCustom: boolean;
}
