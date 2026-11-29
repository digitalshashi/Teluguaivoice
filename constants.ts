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
  navGeeks: 'తెలుగు గీక్స్ ఫార్మాట్ (Telugu Geeks)',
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
  "[Excited] హలో గీక్స్! [Curious] అసలు లోకల్ మిషన్‌లో రన్ అయ్యే కోడ్ ప్రొడక్షన్‌లో ఎందుకు క్రాష్ అవుతుందో తెలుసా? [Whispering] ఫ్రైడే ఈవెనింగ్ 5 గంటలకి డెప్లాయ్ చేయడమే అసలు తప్పు!",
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

export const GENERATION_TIPS = [
  "Use tags like [Whispering] or [Shouting] within your text for a dynamic performance.",
  "ElevenLabs Style: The AI now understands context. Slower speeds (0.9x) improve emotional depth.",
  "Try adding [Sad] at the start of a sentence and [Happy] at the end to hear a transition.",
  "Did you know? Gemini 2.5 natively understands Telugu slang if you use the Dynamic Tone mode.",
  "Use 'Neutral' emotion for news reading or documentary styles.",
  "For professional storytelling, lower the pitch to -2 and use [Dramatic] tags."
];