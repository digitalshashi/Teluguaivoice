import { VoiceProfile } from './types';

// Gemini Prebuilt Voices: 'Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'
export const PRESET_VOICES: VoiceProfile[] = [
  {
    id: 'preset_m_vicky',
    name: 'Vicky',
    gender: 'Male',
    accent: 'Neutral',
    source: 'Preset',
    description: 'Deep, Husky, Cinematic. Professional storyteller with a casual vibe.',
    geminiMapping: 'Fenrir',
  },
  {
    id: 'preset_f_tg_1',
    name: 'Anjali (TG)',
    gender: 'Female',
    accent: 'Telangana',
    source: 'Preset',
    description: 'Energetic, confident Telangana slang',
    geminiMapping: 'Kore',
  },
  {
    id: 'preset_f_ap_1',
    name: 'Sita (AP)',
    gender: 'Female',
    accent: 'Andhra',
    source: 'Preset',
    description: 'Calm, formal Andhra accent',
    geminiMapping: 'Puck',
  },
  {
    id: 'preset_f_tg_2',
    name: 'Latha (TG)',
    gender: 'Female',
    accent: 'Telangana',
    source: 'Preset',
    description: 'Casual, conversational',
    geminiMapping: 'Zephyr',
  },
  {
    id: 'preset_m_tg_1',
    name: 'Raju (TG)',
    gender: 'Male',
    accent: 'Telangana',
    source: 'Preset',
    description: 'Deep, authoritative',
    geminiMapping: 'Fenrir',
  },
  {
    id: 'preset_m_ap_1',
    name: 'Venu (AP)',
    gender: 'Male',
    accent: 'Andhra',
    source: 'Preset',
    description: 'Soft, storytelling style',
    geminiMapping: 'Charon',
  },
  {
    id: 'preset_m_ap_2',
    name: 'Krishna (AP)',
    gender: 'Male',
    accent: 'Andhra',
    source: 'Preset',
    description: 'Fast-paced, news reader style',
    geminiMapping: 'Fenrir',
  },
  {
    id: 'preset_m_tg_geeks',
    name: 'Telugu Geeks',
    gender: 'Male',
    accent: 'Telangana',
    source: 'Preset',
    description: 'Energetic tech YouTuber, Hyderabad accent. Confident, friendly, and authoritative but relatable.',
    geminiMapping: 'Zephyr',
  },
];

export const TELUGU_LABELS = {
  appTitle: 'తెలుగు వాయిస్ స్టూడియో',
  subtitle: 'Telugu Voice Studio',
  navHome: 'హోమ్ (Home)',
  navClone: 'వాయిస్ క్లోన్ (Clone)',
  navLibrary: 'లైబ్రరీ (Library)',
  generateTitle: 'వాయిస్ సృష్టించండి (Generate)',
  inputPlaceholder: 'మీ టెక్స్ట్‌ని ఇక్కడ టైప్ చేయండి... (Type text here)',
  voiceSelect: 'వాయిస్‌ని ఎంచుకోండి (Select Voice)',
  generateBtn: 'ఆడియో రూపొందించండి',
  downloadBtn: 'డౌన్‌లోడ్',
  consentCheckbox: 'ఈ వాయిస్‌ నాకు చెందినదే లేదా వాయిస్ యజమాని నుంచి స్పష్టమైన అనుమతి నాకు ఉంది.',
  publicFigureWarning: 'పబ్లిక్ ఫిగర్స్/సెలబ్రిటీల వాయిస్‌ను అనుమతి లేకుండా క్లోన్ చేయడం అనుమతించబడదు.',
  aiLabel: 'ఇది AI ద్వారా రూపొందించిన వాయిస్ (AI-Generated Voice).',
};

export const RELATIONSHIP_OPTIONS = [
  { value: 'self', label: 'Self (నా స్వంత వాయిస్)' },
  { value: 'authorized_client', label: 'Authorized Client (క్లయింట్)' },
  { value: 'authorized_actor', label: 'Authorized Actor (నటుడు)' },
  { value: 'other_authorized', label: 'Other Authorized (ఇతరులు)' }
];

export const EMOTION_OPTIONS = [
  { value: 'Neutral', label: 'Neutral (సాధారణ)' },
  { value: 'Happy', label: 'Happy (సంతోషం)' },
  { value: 'Sad', label: 'Sad (విచారం)' },
  { value: 'Excited', label: 'Excited (ఉత్సాహం)' },
  { value: 'Calm', label: 'Calm (ప్రశాంతత)' },
  { value: 'Authoritative', label: 'Authoritative (అధికారిక)' },
  { value: 'Fearful', label: 'Fearful (భయం)' },
];

export const TEST_SENTENCES = [
  "నమస్కారం! మీరు ఎలా ఉన్నారు?",
  "హైదరాబాద్ బిర్యానీ చాలా రుచిగా ఉంటుంది.",
  "ఏం సామి, ఎట్లున్నావ్? అంతా మంచేనా?",
];

export const ENROLLMENT_SCRIPT_TELUGU = `నమస్కారం. నా వాయిస్ క్లోనింగ్ కోసం నేను ఈ వాక్యాలను చదువుతున్నాను.
నేను తెలుగు భాషను ప్రేమిస్తున్నాను. అది చాలా మధురమైన భాష.
హైదరాబాద్ బిర్యానీ, కాకతీయ తోరణం, చార్మినార్ మన సంస్కృతికి ప్రతీకలు.
ప్రతి మనిషిలోనూ ఒక కథ ఉంటుంది. ఆ కథను చెప్పడానికే ఈ స్వరం.
ఆకాశంలో నక్షత్రాలు మెరుస్తున్నాయి. రేపు మంచి రోజు అవుతుందని నేను నమ్ముతున్నాను.
దయచేసి ఈ రికార్డింగ్‌ను జాగ్రత్తగా వినండి. ఇది నా సహజమైన గొంతు.
మనం ఎప్పుూ నిజాయితీగా, ధైర్యంగా ఉండాలి.
ధన్యవాదాలు.`;

export const TTS_MODELS = [
  {
    id: 'gemini-3.8-flash-tts' as const,
    name: 'Gemini 3.8 Flash TTS',
    badge: 'Flagship Voice Studio',
    category: 'Gemini v3.8',
    description: 'Advanced voice personas, nuanced emotion & expressive Telugu delivery',
  },
  {
    id: 'gemini-3.8-flash-lite-tts' as const,
    name: 'Gemini 3.8 Flash Lite TTS',
    badge: 'High Speed & Efficiency',
    category: 'Gemini v3.8',
    description: 'Fast, responsive synthesis optimized for long texts & real-time dialog',
  },
  {
    id: 'gemini-3.1-flash-tts-preview' as const,
    name: 'Gemini 3.1 Flash TTS',
    badge: 'Preview Architecture',
    category: 'Gemini v3.1',
    description: 'Gemini 3.1 preview neural speech model for multilingual voice generation',
  },
  {
    id: 'gemini-2.5-flash-preview-tts' as const,
    name: 'Gemini 2.5 Flash TTS',
    badge: 'Classic Preview',
    category: 'Legacy v2.5',
    description: 'Earlier generation Gemini 2.5 Flash multimodal voice synthesizer',
  },
  {
    id: 'gemini-2.5-pro-preview-tts' as const,
    name: 'Gemini 2.5 Pro TTS',
    badge: 'Studio HD Preview',
    category: 'Legacy v2.5',
    description: 'Earlier generation Gemini 2.5 Pro acoustic voice model',
  },
  {
    id: 'studio-telugu-neural-tts' as const,
    name: 'Studio Telugu Neural Voice',
    badge: 'Free & Instant (No Quota Needed)',
    category: 'Studio Engine',
    description: 'High-fidelity Telugu synthesis engine. Works 100% offline & when API credits are depleted',
  },
];

export const GENERATION_TIPS = [
  "Gemini 3.8 Text-to-Speech supports expressive voice design and dynamic Telugu accents.",
  "Use tags like [Whispering], [Dramatic] or [Excited] in your text for an expressive delivery.",
  "Gemini 3.8 natively understands Telangana and Andhra regional vocabulary and cadence.",
  "Try adding [Sad] at the start of a sentence and [Happy] at the end for smooth emotional shifts.",
  "Adjust the speed slider (0.8x - 1.2x) to craft natural narration, dialogue, or news reading styles.",
  "Gemini 3.8 Flash TTS supports conversational backchanneling and natural vocal phrasing."
];