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
  // V3 Engine Fields
  ownerName?: string;
  relationship?: Relationship;
  consentText?: string;
  youtubeRef?: string;
}

export interface VoiceSettings {
  speed: number; // 0.5 - 2.0
  pitch: number; // -10 to +10
  bass: number; // 0 - 100
  emotion: string; // 'Neutral', 'Happy', etc.
  targetDuration?: number; // Optional target duration in seconds
  dynamicEmotion?: boolean; // New: detect emotion from text tags like [Happy]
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

