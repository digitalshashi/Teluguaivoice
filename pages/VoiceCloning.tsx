import React, { useState, useRef } from 'react';
import {
  Sparkles,
  Fingerprint,
  Wand2,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Play,
  Pause,
  ArrowRight,
  Radio,
  Cloud,
  KeyRound,
  Cpu,
  Copy,
  Check,
} from 'lucide-react';
import {
  TELUGU_LABELS,
  ENROLLMENT_SCRIPT_TELUGU,
  CONSENT_SCRIPT_ENGLISH,
  CONSENT_SCRIPT_TELUGU,
  CONSENT_SCRIPTS_BY_LANGUAGE,
  RELATIONSHIP_OPTIONS,
  getVoiceUniqueId,
} from '../constants';
import { VoiceProfile, Accent, Gender, Relationship } from '../types';
import {
  cloneVoiceWithGemini,
  designVoiceWithGemini,
} from '../services/geminiService';
import {
  AudioRecorderCard,
  ProcessedAudioSample,
} from '../components/AudioRecorderCard';
import { base64ToUint8Array } from '../services/audioUtils';

interface VoiceCloningProps {
  existingVoices: VoiceProfile[];
  onVoiceCreated: (voice: VoiceProfile, navigateTo?: 'speech' | 'live' | 'library') => void;
}

const VOICE_DESIGN_TEMPLATES = [
  {
    label: 'Hyderabad Tech Creator',
    name: 'Arjun Tech (TG)',
    gender: 'Male' as Gender,
    accent: 'Telangana' as Accent,
    pitch: 'medium' as const,
    prompt:
      'An energetic, crisp young male Telugu tech creator from Hyderabad in his late 20s with warm studio resonance, confident pacing, and relatable friendly delivery.',
  },
  {
    label: 'Telugu Audiobook Narrator',
    name: 'Kavya Stories (AP)',
    gender: 'Female' as Gender,
    accent: 'Andhra' as Accent,
    pitch: 'medium' as const,
    prompt:
      'A calm, velvety female Coastal Andhra narrator voice with expressive emotional range, gentle warmth, and articulate classical Telugu diction for audiobooks.',
  },
  {
    label: 'Cinematic Trailer Voice',
    name: 'Vikram Deep',
    gender: 'Male' as Gender,
    accent: 'Neutral' as Accent,
    pitch: 'low' as const,
    prompt:
      'A deep, booming cinematic male voice with gravelly low-end authority, deliberate dramatic pauses, and studio-grade broadcast presence.',
  },
  {
    label: 'Friendly Podcast Host',
    name: 'Meghana Live',
    gender: 'Female' as Gender,
    accent: 'Telangana' as Accent,
    pitch: 'high' as const,
    prompt:
      'A bright, upbeat conversational Telugu female podcast host with lively intonation, natural smiles in her voice, and crisp microphone clarity.',
  },
];

export const VoiceCloning: React.FC<VoiceCloningProps> = ({
  existingVoices,
  onVoiceCreated,
}) => {
  const [labMode, setLabMode] = useState<'clone' | 'design'>('clone');

  // Shared metadata
  const [voiceName, setVoiceName] = useState('');
  const [gender, setGender] = useState<Gender>('Male');
  const [accent, setAccent] = useState<Accent>('Telangana');
  const [languageCode, setLanguageCode] = useState('te-IN');
  const [description, setDescription] = useState('');

  // Instant Voice Cloning (Replication) states
  const [sourceSample, setSourceSample] = useState<ProcessedAudioSample | null>(null);
  const [consentSample, setConsentSample] = useState<ProcessedAudioSample | null>(null);
  const [consentLanguage, setConsentLanguage] = useState<'en' | 'te'>('en');
  const [ownerName, setOwnerName] = useState('');
  const [relationship, setRelationship] = useState<Relationship>('self');
  const [storageMode, setStorageMode] = useState<'cloud' | 'key' | 'inline'>('cloud');
  const [isPublicFigureSafe, setIsPublicFigureSafe] = useState(false);
  const [isRightsConfirmed, setIsRightsConfirmed] = useState(false);
  const consentCardRef = useRef<HTMLDivElement | null>(null);

  // Voice Design (Prompted) states
  const [designPrompt, setDesignPrompt] = useState('');
  const [baseVoiceId, setBaseVoiceId] = useState('');
  const [designPitch, setDesignPitch] = useState<'low' | 'medium' | 'high'>('medium');
  const [designPersona, setDesignPersona] = useState('Studio Narrator');

  // Submission & Preview
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdVoice, setCreatedVoice] = useState<VoiceProfile | null>(null);
  const [previewAudioUrl, setPreviewAudioUrl] = useState<string | null>(null);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [copiedCreatedId, setCopiedCreatedId] = useState(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const attachPreviewFromVoice = (voice: VoiceProfile) => {
    if (previewAudioUrl) URL.revokeObjectURL(previewAudioUrl);
    if (voice.sampleAudioBase64) {
      const bytes = base64ToUint8Array(voice.sampleAudioBase64);
      const blob = new Blob([bytes.buffer as ArrayBuffer], {
        type: voice.sampleAudioMimeType || 'audio/wav',
      });
      setPreviewAudioUrl(URL.createObjectURL(blob));
    } else if (sourceSample?.wavUrl) {
      setPreviewAudioUrl(sourceSample.wavUrl);
    } else {
      setPreviewAudioUrl(null);
    }
  };

  const handleCloneSubmit = async (forceInline = false) => {
    setErrorMsg(null);

    if (!voiceName.trim()) {
      setErrorMsg('Please enter a name for your cloned voice in Step 3.');
      return;
    }
    if (!sourceSample) {
      setErrorMsg('Please record or upload a clean 10–30 second reference voice sample in Step 1.');
      return;
    }
    if (!consentSample) {
      setErrorMsg(
        'Google requires a separate spoken consent recording in Step 2. Click "Record with Mic" in Step 2 and read the exact phrase shown on screen word-for-word.'
      );
      consentCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!isPublicFigureSafe || !isRightsConfirmed) {
      setErrorMsg('Please check both authorization checkboxes in Step 3 before cloning.');
      return;
    }

    const activeConsent = consentSample;

    // Inline Zero-Shot mode (direct speechConfig.voiceConfig.replicatedVoiceConfig on synthesis)
    if (forceInline || storageMode === 'inline') {
      const inlineVoice: VoiceProfile = {
        id: `inline_clone_${Date.now()}`,
        name: voiceName.trim(),
        gender,
        accent,
        source: 'Cloned',
        description:
          description.trim() ||
          `Zero-shot replicated voice (${ownerName || 'Owner'}) using Gemini replicatedVoiceConfig.`,
        geminiMapping: gender === 'Female' ? 'Kore' : 'Zephyr',
        inlineSampleWavBase64: sourceSample.base64,
        inlineConsentWavBase64: activeConsent.base64,
        sampleAudioBase64: sourceSample.base64,
        sampleAudioMimeType: 'audio/wav',
        languageCode,
        model: 'gemini-3.8-flash-tts',
        ownerName: ownerName.trim() || undefined,
        relationship,
        createdAt: new Date().toISOString(),
        accentColor: '#10b981',
      };
      setCreatedVoice(inlineVoice);
      attachPreviewFromVoice(inlineVoice);
      onVoiceCreated(inlineVoice);
      return;
    }

    setIsSubmitting(true);
    try {
      const voice = await cloneVoiceWithGemini({
        displayName: voiceName.trim(),
        sourceAudioBase64: sourceSample.base64,
        sourceMimeType: 'audio/wav',
        consentAudioBase64: activeConsent.base64,
        consentMimeType: 'audio/wav',
        languageCode,
        gender,
        accent,
        description: description.trim(),
        store: storageMode === 'cloud',
        model: 'gemini-3.8-flash-tts',
      });
      voice.ownerName = ownerName.trim() || undefined;
      voice.relationship = relationship;

      setCreatedVoice(voice);
      attachPreviewFromVoice(voice);
      onVoiceCreated(voice);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          'Gemini Voice Replication returned an error. Ensure your project has access to Gemini 3.8 Voices API or save as Inline Zero-Shot.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDesignSubmit = async () => {
    setErrorMsg(null);
    if (!voiceName.trim()) {
      setErrorMsg('Please enter a name for your designed voice.');
      return;
    }
    if (designPrompt.trim().length < 15) {
      setErrorMsg('Describe the voice timbre, accent, age, and style in at least 15 characters.');
      return;
    }

    setIsSubmitting(true);
    try {
      const voice = await designVoiceWithGemini({
        displayName: voiceName.trim(),
        prompt: designPrompt.trim(),
        baseVoice: baseVoiceId || undefined,
        languageCode,
        gender,
        accent,
        persona: designPersona,
        pitch: designPitch,
        model: 'gemini-3.8-flash-tts',
      });

      setCreatedVoice(voice);
      attachPreviewFromVoice(voice);
      onVoiceCreated(voice);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gemini Voice Design failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const togglePreviewPlay = () => {
    const el = previewAudioRef.current;
    if (!el) return;
    if (isPlayingPreview) {
      el.pause();
      setIsPlayingPreview(false);
    } else {
      el.play().catch(() => {});
      setIsPlayingPreview(true);
    }
  };

  const resetForAnother = () => {
    setCreatedVoice(null);
    setErrorMsg(null);
    setVoiceName('');
    setDescription('');
    setDesignPrompt('');
    setSourceSample(null);
    setConsentSample(null);
    if (previewAudioUrl) {
      URL.revokeObjectURL(previewAudioUrl);
      setPreviewAudioUrl(null);
    }
  };

  if (createdVoice) {
    return (
      <div className="max-w-2xl mx-auto py-8 animate-fade-in">
        <div className="bg-white border border-zinc-200 rounded-3xl p-8 shadow-sm space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 size={24} />
            </div>
            <div>
              <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                {createdVoice.source === 'Cloned'
                  ? 'Gemini Voice Replication Active'
                  : 'Gemini Voice Design Active'}
              </span>
              <h2 className="text-xl font-bold text-zinc-950 mt-1">{createdVoice.name}</h2>
            </div>
          </div>

          {/* Prominent Copyable Unique Voice Clone ID */}
          <div className="p-3.5 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Unique Voice Clone ID (Use in Studio &amp; ChatGPT / Gemini MCP)
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(getVoiceUniqueId(createdVoice));
                  setCopiedCreatedId(true);
                  setTimeout(() => setCopiedCreatedId(false), 1800);
                }}
                className="px-2.5 py-1 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
              >
                {copiedCreatedId ? (
                  <>
                    <Check size={11} className="text-emerald-400" />
                    <span>Copied ID</span>
                  </>
                ) : (
                  <>
                    <Copy size={11} />
                    <span>Copy Voice ID</span>
                  </>
                )}
              </button>
            </div>
            <code className="block font-mono text-xs font-semibold text-zinc-950 break-all bg-white px-3 py-2 rounded-xl border border-zinc-200/80">
              {getVoiceUniqueId(createdVoice)}
            </code>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="bg-zinc-50 border border-zinc-200/80 rounded-xl p-3">
              <p className="text-zinc-400">Model</p>
              <p className="font-mono font-semibold text-zinc-900 mt-0.5">
                {createdVoice.model || 'gemini-3.8-flash-tts'}
              </p>
            </div>
            <div className="bg-zinc-50 border border-zinc-200/80 rounded-xl p-3">
              <p className="text-zinc-400">Accent · Language</p>
              <p className="font-semibold text-zinc-900 mt-0.5">
                {createdVoice.accent} · {createdVoice.languageCode || 'te-IN'}
              </p>
            </div>
          </div>

          {previewAudioUrl && (
            <div className="bg-zinc-950 text-white rounded-2xl p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={togglePreviewPlay}
                  className="w-10 h-10 rounded-full bg-white text-zinc-950 hover:bg-zinc-200 flex items-center justify-center transition-colors"
                >
                  {isPlayingPreview ? (
                    <Pause size={16} fill="currentColor" />
                  ) : (
                    <Play size={16} fill="currentColor" className="ml-0.5" />
                  )}
                </button>
                <div>
                  <p className="text-xs font-semibold">Audition Sample Ready</p>
                  <p className="text-[11px] text-zinc-400">
                    Generated by Gemini 3.8 Voices API
                  </p>
                </div>
              </div>
              <audio
                ref={previewAudioRef}
                src={previewAudioUrl}
                onEnded={() => setIsPlayingPreview(false)}
                className="hidden"
              />
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={() => onVoiceCreated(createdVoice, 'speech')}
              className="flex-1 py-3 px-4 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <span>Use in Speech Studio</span>
              <ArrowRight size={16} />
            </button>
            <button
              type="button"
              onClick={() => onVoiceCreated(createdVoice, 'live')}
              className="flex-1 py-3 px-4 rounded-xl bg-white hover:bg-zinc-50 text-zinc-900 border border-zinc-200 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Radio size={16} className="text-emerald-600" />
              <span>Talk in Gemini Live</span>
            </button>
          </div>

          <button
            type="button"
            onClick={resetForAnother}
            className="w-full py-2 text-xs font-medium text-zinc-500 hover:text-zinc-900 transition-colors"
          >
            + Clone or design another voice
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-20 animate-fade-in">
      {/* ElevenLabs-style Header & Segmented Switcher */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-zinc-200 pb-5">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold text-zinc-600 bg-zinc-100 border border-zinc-200 px-2.5 py-0.5 rounded-full mb-2">
            <Sparkles size={12} className="text-indigo-600" />
            <span>@google/genai v3.12 · v1beta Voices API</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            Voice Lab
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Clone your own voice with Gemini 3.8 Voice Replication or design a custom Telugu persona from text.
          </p>
        </div>

        <div className="inline-flex p-1 bg-zinc-100 border border-zinc-200 rounded-xl self-start">
          <button
            type="button"
            onClick={() => {
              setLabMode('clone');
              setErrorMsg(null);
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
              labMode === 'clone'
                ? 'bg-white text-zinc-950 shadow-sm'
                : 'text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <Fingerprint size={14} />
            <span>Instant Voice Cloning</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setLabMode('design');
              setErrorMsg(null);
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
              labMode === 'design'
                ? 'bg-white text-zinc-950 shadow-sm'
                : 'text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <Wand2 size={14} />
            <span>Voice Design (Prompt)</span>
          </button>
        </div>
      </header>

      {errorMsg && (
        <div
          className={`rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border ${
            /consent|recorded phrase|step 2/i.test(errorMsg)
              ? 'bg-amber-50 border-amber-200'
              : 'bg-red-50 border-red-200'
          }`}
        >
          <div
            className={`flex items-start gap-2.5 text-xs ${
              /consent|recorded phrase|step 2/i.test(errorMsg)
                ? 'text-amber-900'
                : 'text-red-700'
            }`}
          >
            <AlertCircle
              size={16}
              className={`shrink-0 mt-0.5 ${
                /consent|recorded phrase|step 2/i.test(errorMsg)
                  ? 'text-amber-600'
                  : 'text-red-500'
              }`}
            />
            <div className="space-y-1">
              <p
                className={`font-semibold ${
                  /consent|recorded phrase|step 2/i.test(errorMsg)
                    ? 'text-amber-950'
                    : 'text-red-900'
                }`}
              >
                {/consent|recorded phrase|step 2/i.test(errorMsg)
                  ? 'Spoken Consent Verification Required'
                  : 'Voice API Notice'}
              </p>
              <p className="leading-relaxed">{errorMsg}</p>
              {/consent|recorded phrase/i.test(errorMsg) && (
                <p className="text-[11px] font-medium text-amber-800 pt-1">
                  Exact phrase to read in Step 2:{' '}
                  <span className="font-mono bg-white/80 px-1.5 py-0.5 rounded border border-amber-200 text-amber-950">
                    &ldquo;{consentLanguage === 'te' ? CONSENT_SCRIPT_TELUGU : CONSENT_SCRIPT_ENGLISH}&rdquo;
                  </span>
                </p>
              )}
            </div>
          </div>
          {labMode === 'clone' &&
            sourceSample &&
            consentSample &&
            !/consent|recorded phrase/i.test(errorMsg) && (
              <button
                type="button"
                onClick={() => handleCloneSubmit(true)}
                className="shrink-0 px-3 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold transition-colors"
              >
                Use Inline Zero-Shot Instead
              </button>
            )}
        </div>
      )}

      {labMode === 'clone' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Audio Samples */}
          <div className="lg:col-span-7 space-y-5">
            <AudioRecorderCard
              stepBadge="STEP 1"
              title="Reference Voice Sample"
              subtitle="Speak clearly in a quiet room with no background music. Gemini extracts your timbre, cadence, and Telugu pronunciation."
              recommendedDuration="10 – 30 sec"
              scriptTitle="Suggested Telugu Enrollment Script (స్క్రిప్ట్ చదవండి)"
              scriptText={ENROLLMENT_SCRIPT_TELUGU}
              sample={sourceSample}
              onSampleChange={(s) => {
                setSourceSample(s);
                setErrorMsg(null);
              }}
            />

            <div ref={consentCardRef} className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-semibold text-zinc-500">
                  Google Consent Phrase Language (Read Exact Words Below)
                </span>
                <div className="inline-flex p-0.5 bg-zinc-100 border border-zinc-200 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setConsentLanguage('en')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all ${
                      consentLanguage === 'en'
                        ? 'bg-zinc-950 text-white shadow-sm'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    English (Recommended)
                  </button>
                  <button
                    type="button"
                    onClick={() => setConsentLanguage('te')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all ${
                      consentLanguage === 'te'
                        ? 'bg-zinc-950 text-white shadow-sm'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    తెలుగు (te-IN)
                  </button>
                </div>
              </div>

              <AudioRecorderCard
                stepBadge="STEP 2"
                title="Spoken Consent Verification (Exact Phrase)"
                subtitle="Google Gemini verifies your voice matches Step 1 AND that you read the exact phrase below word-for-word with no extra words."
                recommendedDuration="5 – 10 sec"
                scriptTitle={
                  consentLanguage === 'te'
                    ? CONSENT_SCRIPTS_BY_LANGUAGE['te-IN'].label
                    : CONSENT_SCRIPTS_BY_LANGUAGE['en-US'].label
                }
                scriptText={
                  consentLanguage === 'te'
                    ? CONSENT_SCRIPT_TELUGU
                    : CONSENT_SCRIPT_ENGLISH
                }
                secondaryScriptText={
                  consentLanguage === 'te'
                    ? `Or switch to English above and say: "${CONSENT_SCRIPT_ENGLISH}"`
                    : `Telugu verbatim alternative: ${CONSENT_SCRIPT_TELUGU}`
                }
                sample={consentSample}
                onSampleChange={(s) => {
                  setConsentSample(s);
                  setErrorMsg(null);
                }}
              />
            </div>
          </div>

          {/* Right: Voice Metadata & Storage */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full bg-zinc-900 text-white">
                  STEP 3
                </span>
                <h3 className="text-sm font-semibold text-zinc-950">
                  Voice Identity & Storage
                </h3>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Voice Name *
                </label>
                <input
                  type="text"
                  value={voiceName}
                  onChange={(e) => setVoiceName(e.target.value)}
                  placeholder="e.g., Sasi's Studio Voice"
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Gender
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as Gender)}
                    className="w-full px-3 py-2.5 text-sm bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-zinc-900"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Neutral">Neutral</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Accent
                  </label>
                  <select
                    value={accent}
                    onChange={(e) => setAccent(e.target.value as Accent)}
                    className="w-full px-3 py-2.5 text-sm bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-zinc-900"
                  >
                    <option value="Telangana">Telangana</option>
                    <option value="Andhra">Andhra</option>
                    <option value="Neutral">Neutral Telugu</option>
                    <option value="Indian English">Indian English</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Language
                  </label>
                  <select
                    value={languageCode}
                    onChange={(e) => setLanguageCode(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-zinc-900"
                  >
                    <option value="te-IN">Telugu (te-IN)</option>
                    <option value="en-IN">English India (en-IN)</option>
                    <option value="en-US">English US (en-US)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Relationship
                  </label>
                  <select
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value as Relationship)}
                    className="w-full px-3 py-2.5 text-sm bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-zinc-900"
                  >
                    {RELATIONSHIP_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Voice Owner Legal Name
                </label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Optional for audit trail"
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-xl focus:outline-none focus:border-zinc-900"
                />
              </div>

              {/* Storage Mode */}
              <div className="space-y-2 pt-1">
                <label className="block text-xs font-medium text-zinc-700">
                  Gemini Replication Mode
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {[
                    {
                      id: 'cloud' as const,
                      title: 'Google Cloud Stored Voice (voice_...)',
                      desc: 'Persistent ID via ai.voices.create(store: true). Works in TTS & Live.',
                      icon: Cloud,
                    },
                    {
                      id: 'key' as const,
                      title: 'Stateless Voice Key (voicekey_...)',
                      desc: 'Client-managed replication key via ai.voices.create(store: false).',
                      icon: KeyRound,
                    },
                    {
                      id: 'inline' as const,
                      title: 'Inline Zero-Shot (replicatedVoiceConfig)',
                      desc: 'Sends 24kHz WAV directly per request with zero cloud storage.',
                      icon: Cpu,
                    },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = storageMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStorageMode(opt.id)}
                        className={`text-left p-3 rounded-xl border transition-all flex items-start gap-2.5 ${
                          active
                            ? 'border-zinc-950 bg-zinc-50 ring-1 ring-zinc-950'
                            : 'border-zinc-200 hover:border-zinc-300 bg-white'
                        }`}
                      >
                        <Icon
                          size={15}
                          className={`mt-0.5 shrink-0 ${
                            active ? 'text-zinc-950' : 'text-zinc-400'
                          }`}
                        />
                        <div>
                          <p className="text-xs font-semibold text-zinc-900">{opt.title}</p>
                          <p className="text-[11px] text-zinc-500 mt-0.5">{opt.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Safety Checkboxes */}
              <div className="bg-zinc-50 border border-zinc-200/80 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
                  <ShieldCheck size={14} className="text-emerald-600" />
                  <span>Authorization</span>
                </div>
                <label className="flex items-start gap-2.5 cursor-pointer text-xs text-zinc-600">
                  <input
                    type="checkbox"
                    checked={isPublicFigureSafe}
                    onChange={(e) => setIsPublicFigureSafe(e.target.checked)}
                    className="mt-0.5 rounded accent-zinc-950"
                  />
                  <span>
                    I confirm this is <strong>NOT</strong> a celebrity, politician, or unauthorized public figure.
                  </span>
                </label>
                <label className="flex items-start gap-2.5 cursor-pointer text-xs text-zinc-600">
                  <input
                    type="checkbox"
                    checked={isRightsConfirmed}
                    onChange={(e) => setIsRightsConfirmed(e.target.checked)}
                    className="mt-0.5 rounded accent-zinc-950"
                  />
                  <span className="font-telugu">{TELUGU_LABELS.consentCheckbox}</span>
                </label>
              </div>

              {/* Live Readiness Checklist */}
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {[
                  { ok: Boolean(sourceSample), label: '1. Voice Sample' },
                  { ok: Boolean(consentSample), label: '2. Spoken Consent' },
                  { ok: Boolean(voiceName.trim()), label: '3. Voice Name' },
                  { ok: isPublicFigureSafe && isRightsConfirmed, label: '4. Authorization' },
                ].map((item) => (
                  <span
                    key={item.label}
                    className={`px-2 py-0.5 rounded-full font-medium border ${
                      item.ok
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-zinc-50 text-zinc-400 border-zinc-200'
                    }`}
                  >
                    {item.ok ? '✓ ' : '○ '}
                    {item.label}
                  </span>
                ))}
              </div>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleCloneSubmit(false)}
                className="w-full py-3.5 px-4 rounded-xl bg-zinc-950 hover:bg-zinc-800 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Cloning with Gemini 3.8...</span>
                  </>
                ) : (
                  <>
                    <Fingerprint size={16} />
                    <span>Clone Voice with Gemini 3.8</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* VOICE DESIGN (PROMPTED) MODE */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-5">
            <div className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-zinc-950">
                  Describe Your Ideal Voice
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Gemini 3.8 Flash TTS synthesizes a brand-new persistent vocal identity from your prompt.
                </p>
              </div>

              {/* Preset Inspiration Chips */}
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Quick Templates
                </p>
                <div className="flex flex-wrap gap-2">
                  {VOICE_DESIGN_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => {
                        setVoiceName(tpl.name);
                        setGender(tpl.gender);
                        setAccent(tpl.accent);
                        setDesignPitch(tpl.pitch);
                        setDesignPrompt(tpl.prompt);
                      }}
                      className="text-xs px-3 py-1.5 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-medium transition-colors"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Voice Description Prompt *
                </label>
                <textarea
                  rows={5}
                  value={designPrompt}
                  onChange={(e) => setDesignPrompt(e.target.value)}
                  placeholder="Describe age, accent (e.g., Hyderabadi Telugu or Coastal Andhra), timbre, energy, pacing, and microphone feel..."
                  className="w-full p-3.5 text-sm border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900 resize-none leading-relaxed"
                />
                <div className="flex justify-between text-[11px] text-zinc-400 mt-1.5">
                  <span>Include timbre, accent, emotion & use-case</span>
                  <span>{designPrompt.length} chars</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Base Voice to Remix (Optional)
                </label>
                <select
                  value={baseVoiceId}
                  onChange={(e) => setBaseVoiceId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-zinc-900"
                >
                  <option value="">Create from scratch (no base voice)</option>
                  {existingVoices.map((v) => (
                    <option key={v.id} value={v.geminiVoiceId || v.geminiMapping}>
                      Remix: {v.name} ({v.source} · {v.accent})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-4">
              <h3 className="text-sm font-semibold text-zinc-950">
                Voice Attributes
              </h3>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Voice Name *
                </label>
                <input
                  type="text"
                  value={voiceName}
                  onChange={(e) => setVoiceName(e.target.value)}
                  placeholder="e.g., Hyderabad Tech Host"
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-xl focus:outline-none focus:border-zinc-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Gender
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as Gender)}
                    className="w-full px-3 py-2.5 text-sm bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-zinc-900"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Neutral">Neutral</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Pitch
                  </label>
                  <select
                    value={designPitch}
                    onChange={(e) =>
                      setDesignPitch(e.target.value as 'low' | 'medium' | 'high')
                    }
                    className="w-full px-3 py-2.5 text-sm bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-zinc-900"
                  >
                    <option value="low">Low / Deep</option>
                    <option value="medium">Medium</option>
                    <option value="high">High / Bright</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Accent
                  </label>
                  <select
                    value={accent}
                    onChange={(e) => setAccent(e.target.value as Accent)}
                    className="w-full px-3 py-2.5 text-sm bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-zinc-900"
                  >
                    <option value="Telangana">Telangana</option>
                    <option value="Andhra">Andhra</option>
                    <option value="Neutral">Neutral Telugu</option>
                    <option value="Indian English">Indian English</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Language
                  </label>
                  <select
                    value={languageCode}
                    onChange={(e) => setLanguageCode(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-zinc-900"
                  >
                    <option value="te-IN">Telugu (te-IN)</option>
                    <option value="en-IN">English India (en-IN)</option>
                    <option value="en-US">English US (en-US)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Persona Archetype
                </label>
                <input
                  type="text"
                  value={designPersona}
                  onChange={(e) => setDesignPersona(e.target.value)}
                  placeholder="e.g., Warm Storyteller, Tech YouTuber"
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-xl focus:outline-none focus:border-zinc-900"
                />
              </div>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleDesignSubmit}
                className="w-full py-3.5 px-4 rounded-xl bg-zinc-950 hover:bg-zinc-800 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Designing Voice with Gemini 3.8...</span>
                  </>
                ) : (
                  <>
                    <Wand2 size={16} />
                    <span>Generate Custom Voice</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};