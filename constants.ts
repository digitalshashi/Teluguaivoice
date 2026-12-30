import { VoiceProfile, GeminiTtsModelId } from './types';

export interface TtsModelOption {
  id: GeminiTtsModelId;
  name: string;
  badge: string;
  description: string;
  supportsCloning: boolean;
  supportsExpressiveTags: boolean;
}

export const GEMINI_TTS_MODELS: TtsModelOption[] = [
  {
    id: 'gemini-3.8-flash-tts',
    name: 'Gemini 3.8 Flash TTS',
    badge: 'Latest · Cloning & Voice Design',
    description: 'Flagship expressive speech model supporting cloned voices, voice design, and inline tags (<laugh>, <sigh>, <gasp>).',
    supportsCloning: true,
    supportsExpressiveTags: true,
  },
  {
    id: 'gemini-3.8-flash-lite-tts',
    name: 'Gemini 3.8 Flash-Lite TTS',
    badge: 'Ultra-Fast',
    description: 'High-throughput, ultra-low-latency Gemini 3.8 TTS ideal for long Telugu narrations and dubbing.',
    supportsCloning: true,
    supportsExpressiveTags: true,
  },
  {
    id: 'gemini-2.5-flash-preview-tts',
    name: 'Gemini 2.5 Flash TTS',
    badge: 'Classic Preview',
    description: 'Reliable general-purpose Gemini 2.5 speech synthesis with prebuilt voices.',
    supportsCloning: false,
    supportsExpressiveTags: false,
  },
  {
    id: 'gemini-2.5-pro-preview-tts',
    name: 'Gemini 2.5 Pro TTS',
    badge: 'Pro Preview',
    description: 'High-fidelity nuanced storytelling voice synthesis.',
    supportsCloning: false,
    supportsExpressiveTags: false,
  },
];

// Gemini Prebuilt Voices: 'Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr', 'Aoede', 'Orus', 'Leda'
export const PRESET_VOICES: VoiceProfile[] = [
  {
    id: 'preset_m_tg_geeks',
    name: 'Telugu Geeks',
    gender: 'Male',
    accent: 'Telangana',
    source: 'Preset',
    description: 'Energetic Hyderabad tech creator. Confident, crisp, and engaging.',
    geminiMapping: 'Zephyr',
    languageCode: 'te-IN',
    accentColor: '#6366f1',
  },
  {
    id: 'preset_m_vicky',
    name: 'Vicky',
    gender: 'Male',
    accent: 'Neutral',
    source: 'Preset',
    description: 'Deep, cinematic storyteller with warm studio resonance.',
    geminiMapping: 'Fenrir',
    languageCode: 'te-IN',
    accentColor: '#0f172a',
  },
  {
    id: 'preset_f_tg_1',
    name: 'Anjali (TG)',
    gender: 'Female',
    accent: 'Telangana',
    source: 'Preset',
    description: 'Vibrant, confident conversational Telangana voice.',
    geminiMapping: 'Kore',
    languageCode: 'te-IN',
    accentColor: '#ec4899',
  },
  {
    id: 'preset_f_ap_1',
    name: 'Sita (AP)',
    gender: 'Female',
    accent: 'Andhra',
    source: 'Preset',
    description: 'Calm, articulate Coastal Andhra narrator for audiobooks.',
    geminiMapping: 'Aoede',
    languageCode: 'te-IN',
    accentColor: '#14b8a6',
  },
  {
    id: 'preset_f_tg_2',
    name: 'Latha (TG)',
    gender: 'Female',
    accent: 'Telangana',
    source: 'Preset',
    description: 'Warm, friendly podcast host with effortless clarity.',
    geminiMapping: 'Leda',
    languageCode: 'te-IN',
    accentColor: '#8b5cf6',
  },
  {
    id: 'preset_m_tg_1',
    name: 'Raju (TG)',
    gender: 'Male',
    accent: 'Telangana',
    source: 'Preset',
    description: 'Authoritative documentary and broadcast voice.',
    geminiMapping: 'Orus',
    languageCode: 'te-IN',
    accentColor: '#f59e0b',
  },
  {
    id: 'preset_m_ap_1',
    name: 'Venu (AP)',
    gender: 'Male',
    accent: 'Andhra',
    source: 'Preset',
    description: 'Soft, expressive storytelling cadence.',
    geminiMapping: 'Charon',
    languageCode: 'te-IN',
    accentColor: '#3b82f6',
  },
  {
    id: 'preset_m_ap_2',
    name: 'Krishna (AP)',
    gender: 'Male',
    accent: 'Andhra',
    source: 'Preset',
    description: 'Fast-paced breaking news and tech update anchor.',
    geminiMapping: 'Puck',
    languageCode: 'te-IN',
    accentColor: '#10b981',
  },
];

/**
 * Returns the canonical unique Voice Clone / Studio ID for any voice.
 * Works identically in Text to Speech, Voice Library, and ChatGPT / Gemini MCP calls.
 */
export function getVoiceUniqueId(voice: VoiceProfile): string {
  if (voice.geminiVoiceId && voice.geminiVoiceId.trim()) {
    return voice.geminiVoiceId.trim();
  }
  if (voice.geminiVoiceKey && voice.geminiVoiceKey.trim()) {
    return voice.geminiVoiceKey.trim();
  }
  return voice.id;
}

export const TELUGU_LABELS = {
  appTitle: 'తెలుగు వాయిస్ స్టూడియో',
  subtitle: 'Telugu Voice Studio',
  navSpeech: 'Speech Synthesis',
  navLive: 'Gemini Live Voice',
  navVoiceLab: 'Voice Lab (Clone)',
  navGeeks: 'Telugu Geeks Script',
  navLibrary: 'Voice Library',
  generateTitle: 'Speech Synthesis',
  inputPlaceholder: 'మీ టెక్స్ట్‌ని ఇక్కడ టైప్ చేయండి... (Type Telugu or English text here)',
  voiceSelect: 'Voice',
  generateBtn: 'Generate Speech',
  downloadBtn: 'Download',
  consentCheckbox: 'ఈ వాయిస్‌ నాకు చెందినదే లేదా వాయిస్ యజమాని నుంచి స్పష్టమైన అనుమతి నాకు ఉంది.',
  publicFigureWarning: 'పబ్లిక్ ఫిగర్స్/సెలబ్రిటీల వాయిస్‌ను అనుమతి లేకుండా క్లోన్ చేయడం అనుమతించబడదు.',
  aiLabel: 'Gemini 3.8 Audio',
};

export const RELATIONSHIP_OPTIONS = [
  { value: 'self', label: 'Self (నా స్వంత వాయిస్)' },
  { value: 'authorized_client', label: 'Authorized Client (క్లయింట్)' },
  { value: 'authorized_actor', label: 'Authorized Actor (నటుడు)' },
  { value: 'other_authorized', label: 'Other Authorized (ఇతరులు)' },
];

export const EMOTION_OPTIONS = [
  { value: 'Neutral', label: 'Neutral (సాధారణ)' },
  { value: 'Excited', label: 'Excited (ఉత్సాహం)' },
  { value: 'Happy', label: 'Happy (సంతోషం)' },
  { value: 'Calm', label: 'Calm (ప్రశాంతత)' },
  { value: 'Authoritative', label: 'Authoritative (అధికారిక)' },
  { value: 'Sad', label: 'Sad (విచారం)' },
  { value: 'Dramatic', label: 'Dramatic (నాటకీయం)' },
];

export const EXPRESSIVE_INLINE_TAGS = [
  { tag: '[Excited]', label: 'Excited', kind: 'tone' },
  { tag: '[Curious]', label: 'Curious', kind: 'tone' },
  { tag: '[Whispering]', label: 'Whisper', kind: 'tone' },
  { tag: '<laugh>', label: 'Laugh', kind: 'vocal' },
  { tag: '<sigh>', label: 'Sigh', kind: 'vocal' },
  { tag: '<gasp>', label: 'Gasp', kind: 'vocal' },
  { tag: '<short pause>', label: 'Pause', kind: 'vocal' },
];

export const TEST_SENTENCES = [
  "నమస్కారం! తెలుగు వాయిస్ స్టూడియోకి స్వాగతం. ఇప్పుడు మీ స్వంత గొంతుతో అద్భుతమైన ఆడియోను సృష్టించండి.",
  "హైదరాబాద్ బిర్యానీ, చార్మినార్, మన తెలుగు భాష తియ్యదనం ఎప్పటికీ ప్రత్యేకమే!",
  "Welcome to Telugu Voice Studio. Select any voice or clone your own to generate lifelike studio narration in seconds.",
  "హలో ఫ్రెండ్స్, ఈరోజు మనం కొత్త ఏఐ వాయిస్ టెక్నాలజీ గురించి చాలా సులభంగా తెలుసుకుందాం.",
];

export const ENROLLMENT_SCRIPT_TELUGU = `నమస్కారం. నేను నా స్వంత గొంతును వాయిస్ క్లోనింగ్ కోసం రికార్డ్ చేస్తున్నాను.
తెలుగు భాష చాలా మధురమైనది, స్పష్టమైనది.
హైదరాబాద్ బిర్యానీ, కాకతీయ తోరణం, చార్మినార్ మన సంస్కృతికి ప్రతీకలు.
ప్రతి మనిషిలోనూ ఒక కథ ఉంటుంది. ఆ కథను సహజంగా చెప్పడానికే ఈ స్వరం.
ఈ రికార్డింగ్ పూర్తిగా నా సహజమైన గొంతుతో నిశ్శబ్ద వాతావరణంలో చేయబడింది.`;

export const CONSENT_SCRIPT_ENGLISH = `I am the owner of this voice and I consent to Google using this voice to create a synthetic voice model.`;

export const CONSENT_SCRIPT_TELUGU = `నేను ఈ వాయిస్ యజమానిని మరియు సింతటిక్ వాయిస్ మోడల్ ని రూపొందించడానికి ఈ వాయిస్ ని ఉపయోగించడానికి googleకి నేను సమ్మతిస్తున్నాను.`;

export const CONSENT_SCRIPTS_BY_LANGUAGE: Record<string, { label: string; phrase: string }> = {
  'en-US': {
    label: 'Official Google Verbatim Consent Phrase (English — Read Word-for-Word)',
    phrase: CONSENT_SCRIPT_ENGLISH,
  },
  'en-IN': {
    label: 'Official Google Verbatim Consent Phrase (English — Read Word-for-Word)',
    phrase: CONSENT_SCRIPT_ENGLISH,
  },
  'te-IN': {
    label: 'Official Google Verbatim Consent Phrase (Telugu te-IN — Read Word-for-Word)',
    phrase: CONSENT_SCRIPT_TELUGU,
  },
};

export const GENERATION_TIPS = [
  "Gemini 3.8 Flash TTS supports expressive vocal tags like <laugh>, <sigh>, and <gasp>.",
  "Record 10–30 seconds in a quiet room for crystal-clear Gemini Voice Replication.",
  "Use Voice Design in Voice Lab to create brand-new Telugu personas from a text prompt.",
  "Switch to Gemini Live Voice for real-time two-way Telugu & English conversations.",
  "Toggle Dynamic Tone to let Gemini interpret bracketed cues like [Whispering] and [Excited].",
];