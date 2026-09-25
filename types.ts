export type Accent = 'Telangana' | 'Andhra' | 'Neutral';
export type Gender = 'Male' | 'Female';
export type VoiceSource = 'Preset' | 'Custom';
export type Relationship = 'self' | 'authorized_client' | 'authorized_actor' | 'other_authorized';

export interface VoiceProfile {
  id: string;
  name: string;
  gender: Gender;
  accent: Accent;
  source: VoiceSource;
  description: string; // e.g., "Energetic, Youthful"
  geminiMapping: string; // Map to a real Gemini prebuilt voice (Puck, Kore, etc.)
  createdAt?: string;
  // Gemini 3.8 Voice Design & Identification Fields
  ownerName?: string;
  relationship?: Relationship;
  consentText?: string;
  youtubeRef?: string;
  clonedStylePrompt?: string;
  customPitch?: number;
  customSpeed?: number;
  customBass?: number;
  audioSampleUrl?: string;
  consentTimestamp?: string;
  identificationId?: string;
}

export type TTSModelId =
  | 'gemini-3.8-flash-tts'
  | 'gemini-3.8-flash-lite-tts'
  | 'gemini-3.1-flash-tts-preview'
  | 'gemini-2.5-flash-preview-tts'
  | 'gemini-2.5-pro-preview-tts'
  | 'studio-telugu-neural-tts';

export interface VoiceSettings {
  speed: number; // 0.5 - 2.0
  pitch: number; // -10 to +10
  bass: number; // 0 - 100
  emotion: string; // 'Neutral', 'Happy', etc.
  targetDuration?: number; // Optional target duration in seconds
  dynamicEmotion?: boolean; // detect emotion from text tags like [Happy]
  model?: TTSModelId;
}

export interface GenerationLog {
  id: string;
  voiceId: string;
  textSnippet: string;
  timestamp: string;
  isCustom: boolean;
}

export interface AudioState {
  isPlaying: boolean;
  audioBuffer: AudioBuffer | null;
  blobUrl: string | null;
  duration: number;
}

declare global {
  interface Window {
    aistudio: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}
