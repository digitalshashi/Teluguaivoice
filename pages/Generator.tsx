import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Pause,
  Download,
  SlidersHorizontal,
  X,
  AlertCircle,
  ChevronRight,
  Plus,
  History,
  RotateCcw,
  Radio,
  Check,
  Loader2,
  Search,
  RotateCw,
  Fingerprint,
  Wand2,
  Square,
  Sparkles,
  Trash2,
  Copy,
} from 'lucide-react';
import {
  VoiceProfile,
  VoiceSettings,
  GenerationHistoryItem,
  GeminiTtsModelId,
} from '../types';
import {
  TEST_SENTENCES,
  GEMINI_TTS_MODELS,
  getVoiceUniqueId,
} from '../constants';
import { generateSpeech } from '../services/geminiService';
import { base64ToUint8Array, formatDuration } from '../services/audioUtils';

interface GeneratorProps {
  voices: VoiceProfile[];
  onLog: (voiceId: string, text: string) => void;
  initialText?: string;
  initialVoiceId?: string;
  onNavigateToGeeks?: () => void;
  onNavigateToClone?: () => void;
  onNavigateToLive?: (voiceId: string) => void;
}

const STARTER_PROMPTS = [
  {
    label: 'Telugu Greeting',
    text: TEST_SENTENCES[0],
  },
  {
    label: 'Hyderabad Culture',
    text: TEST_SENTENCES[1],
  },
  {
    label: 'English Studio Intro',
    text: TEST_SENTENCES[2],
  },
  {
    label: 'Conversational Telugu',
    text: TEST_SENTENCES[3],
  },
];

const VoiceOrb: React.FC<{ color?: string; name: string; size?: 'sm' | 'md' | 'lg' }> = ({
  color = '#6366f1',
  name,
  size = 'md',
}) => {
  const dims =
    size === 'sm'
      ? 'w-6 h-6 text-[10px]'
      : size === 'lg'
      ? 'w-10 h-10 text-sm'
      : 'w-8 h-8 text-xs';
  return (
    <div
      className={`${dims} rounded-full shrink-0 flex items-center justify-center text-white font-semibold shadow-inner select-none`}
      style={{
        background: `radial-gradient(circle at 30% 25%, ${color}, #18181b 88%)`,
      }}
    >
      {name.charAt(0).toUpperCase()}
    </div>
  );
};

export const Generator: React.FC<GeneratorProps> = ({
  voices,
  onLog,
  initialText,
  initialVoiceId,
  onNavigateToClone,
  onNavigateToLive,
}) => {
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(
    initialVoiceId || voices[0]?.id || ''
  );
  const [text, setText] = useState(initialText || '');
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<'settings' | 'history'>('settings');
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);

  // Voice Picker Modal & Voice ID Quick-Paste state
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [voiceSearch, setVoiceSearch] = useState('');
  const [voiceFilter, setVoiceFilter] = useState<'all' | 'Cloned' | 'Designed' | 'Preset'>('all');
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [voiceIdInput, setVoiceIdInput] = useState('');
  const [directExternalVoice, setDirectExternalVoice] = useState<VoiceProfile | null>(null);
  const [voiceIdStatus, setVoiceIdStatus] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  // Audio playback state
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [waveform, setWaveform] = useState<number[]>([]);
  const [activeAudioMeta, setActiveAudioMeta] = useState<{
    voiceName: string;
    voiceColor?: string;
    model: string;
    textSnippet: string;
  } | null>(null);
  const [history, setHistory] = useState<GenerationHistoryItem[]>([]);

  const [audioContext, setAudioContext] = useState<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const currentAudioBufferRef = useRef<AudioBuffer | null>(null);
  const startTimeRef = useRef<number>(0);
  const offsetRef = useRef<number>(0);
  const timerIntervalRef = useRef<number | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(0);

  // Clean studio settings (playback speed & warmth applied non-destructively in Web Audio)
  const [settings, setSettings] = useState<VoiceSettings>({
    model: 'gemini-3.8-flash-tts',
    speed: 1.0,
    pitch: 0,
    bass: 50,
    emotion: 'Neutral',
    targetDuration: undefined,
    dynamicEmotion: false,
    stylePrompt: '',
  });

  useEffect(() => {
    if (initialText) setText(initialText);
  }, [initialText]);

  useEffect(() => {
    if (initialVoiceId && voices.some((v) => v.id === initialVoiceId)) {
      setSelectedVoiceId(initialVoiceId);
    }
  }, [initialVoiceId, voices]);

  useEffect(() => {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    setAudioContext(ctx);
    return () => {
      if (ctx.state !== 'closed') ctx.close().catch(() => {});
      if (timerIntervalRef.current) window.clearInterval(timerIntervalRef.current);
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
    };
  }, []);

  const selectedVoice =
    (directExternalVoice && directExternalVoice.id === selectedVoiceId
      ? directExternalVoice
      : voices.find((v) => v.id === selectedVoiceId)) || voices[0];

  const copyVoiceId = (uid: string, tag: string) => {
    navigator.clipboard.writeText(uid);
    setCopiedId(tag);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const applyVoiceByUniqueId = (rawInput: string) => {
    const clean = rawInput.trim();
    if (!clean) return;

    const match = voices.find(
      (v) =>
        v.id.toLowerCase() === clean.toLowerCase() ||
        getVoiceUniqueId(v).toLowerCase() === clean.toLowerCase() ||
        (v.geminiVoiceId && v.geminiVoiceId.toLowerCase() === clean.toLowerCase()) ||
        (v.geminiVoiceKey && v.geminiVoiceKey.toLowerCase() === clean.toLowerCase()) ||
        v.geminiMapping.toLowerCase() === clean.toLowerCase()
    );

    if (match) {
      setDirectExternalVoice(null);
      setSelectedVoiceId(match.id);
      setVoiceIdInput('');
      setVoiceIdStatus(`Selected "${match.name}" automatically.`);
      setTimeout(() => setVoiceIdStatus(null), 2500);
      return;
    }

    if (clean.startsWith('voice_') || clean.startsWith('voicekey_')) {
      const isKey = clean.startsWith('voicekey_');
      const customProfile: VoiceProfile = {
        id: clean,
        name: `Cloned Voice (${clean.slice(0, 12)}…)`,
        gender: 'Neutral',
        accent: 'Neutral',
        source: 'Cloned',
        description: 'Loaded directly from unique Gemini Voice Clone ID.',
        geminiMapping: clean,
        ...(isKey ? { geminiVoiceKey: clean } : { geminiVoiceId: clean }),
        languageCode: 'te-IN',
        accentColor: '#10b981',
      };
      setDirectExternalVoice(customProfile);
      setSelectedVoiceId(customProfile.id);
      setVoiceIdInput('');
      setVoiceIdStatus('Loaded custom Voice Clone ID directly.');
      setTimeout(() => setVoiceIdStatus(null), 2500);
      return;
    }

    setVoiceIdStatus('Voice ID not found. Use a preset_..., voice_..., or voicekey_... ID.');
    setTimeout(() => setVoiceIdStatus(null), 3200);
  };

  const selectedModelMeta =
    GEMINI_TTS_MODELS.find((m) => m.id === settings.model) ||
    GEMINI_TTS_MODELS[0];

  const stopVoicePreview = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPreviewingVoiceId(null);
  };

  const handleVoicePreview = (voice: VoiceProfile) => {
    if (previewingVoiceId === voice.id) {
      stopVoicePreview();
      return;
    }
    stopVoicePreview();

    if (voice.sampleAudioBase64) {
      try {
        const bytes = base64ToUint8Array(voice.sampleAudioBase64);
        const blob = new Blob([bytes.buffer as ArrayBuffer], {
          type: voice.sampleAudioMimeType || 'audio/wav',
        });
        const url = URL.createObjectURL(blob);
        const el = new Audio(url);
        previewAudioRef.current = el;
        setPreviewingVoiceId(voice.id);
        el.onended = () => {
          URL.revokeObjectURL(url);
          setPreviewingVoiceId(null);
        };
        el.onerror = () => {
          URL.revokeObjectURL(url);
          setPreviewingVoiceId(null);
        };
        el.play().catch(() => setPreviewingVoiceId(null));
        return;
      } catch {
        // fallback below
      }
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(`Hello, this is ${voice.name}.`);
      utter.pitch = voice.gender === 'Female' ? 1.1 : 0.95;
      utter.onstart = () => setPreviewingVoiceId(voice.id);
      utter.onend = () => setPreviewingVoiceId(null);
      utter.onerror = () => setPreviewingVoiceId(null);
      window.speechSynthesis.speak(utter);
    }
  };

  const handleStopPlayback = () => {
    if (audioSourceRef.current) {
      try {
        audioSourceRef.current.stop();
      } catch {}
    }
    if (timerIntervalRef.current) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    audioSourceRef.current = null;
    offsetRef.current = 0;
    setCurrentTime(0);
    setIsPlaying(false);
  };

  const playFromOffset = async (startOffset: number, rateOverride?: number) => {
    const buffer = currentAudioBufferRef.current;
    if (!audioContext || !buffer) return;

    if (audioContext.state === 'suspended') {
      await audioContext.resume();
    }

    if (audioSourceRef.current) {
      try {
        audioSourceRef.current.stop();
      } catch {}
    }

    const playbackRate = rateOverride ?? settings.speed;
    const safeOffset =
      startOffset >= buffer.duration || startOffset < 0 ? 0 : startOffset;
    offsetRef.current = safeOffset;
    setCurrentTime(safeOffset);

    const source = audioContext.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = playbackRate;

    // Non-destructive studio warmth filter (never alters spoken transcript)
    const warmthFilter = audioContext.createBiquadFilter();
    warmthFilter.type = 'lowshelf';
    warmthFilter.frequency.value = 240;
    warmthFilter.gain.value = ((settings.bass - 50) / 50) * 6;

    source.connect(warmthFilter);
    warmthFilter.connect(audioContext.destination);

    source.onended = () => {
      if (audioSourceRef.current === source) {
        const played =
          offsetRef.current +
          (audioContext.currentTime - startTimeRef.current) * playbackRate;
        if (played >= buffer.duration - 0.08) {
          handleStopPlayback();
        }
      }
    };

    source.start(0, safeOffset);
    audioSourceRef.current = source;
    startTimeRef.current = audioContext.currentTime;
    setIsPlaying(true);

    if (timerIntervalRef.current) window.clearInterval(timerIntervalRef.current);
    timerIntervalRef.current = window.setInterval(() => {
      const elapsed = (audioContext.currentTime - startTimeRef.current) * playbackRate;
      const pos = offsetRef.current + elapsed;
      if (pos <= buffer.duration) {
        setCurrentTime(pos);
      }
    }, 50);
  };

  const handlePausePlayback = () => {
    if (audioSourceRef.current && isPlaying && audioContext) {
      try {
        audioSourceRef.current.stop();
      } catch {}
      const elapsed = (audioContext.currentTime - startTimeRef.current) * settings.speed;
      offsetRef.current = Math.min(totalDuration, offsetRef.current + elapsed);
      setIsPlaying(false);
      if (timerIntervalRef.current) {
        window.clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
    }
  };

  const handleSkip = (deltaSeconds: number) => {
    if (!currentAudioBufferRef.current) return;
    const nextPos = Math.max(0, Math.min(totalDuration - 0.1, currentTime + deltaSeconds));
    if (isPlaying) {
      playFromOffset(nextPos);
    } else {
      offsetRef.current = nextPos;
      setCurrentTime(nextPos);
    }
  };

  const handleGenerate = async () => {
    const plainText = text.trim();
    if (!plainText || !selectedVoice || !audioContext) return;

    handleStopPlayback();
    setErrorMsg(null);
    setIsGenerating(true);

    try {
      const result = await generateSpeech(
        plainText,
        selectedVoice,
        settings,
        audioContext
      );

      const nextUrl = URL.createObjectURL(result.blob);
      currentAudioBufferRef.current = result.buffer;
      setAudioUrl(nextUrl);
      setWaveform(result.waveform);
      setTotalDuration(result.buffer.duration);
      setCurrentTime(0);
      offsetRef.current = 0;

      const meta = {
        voiceName: selectedVoice.name,
        voiceColor: selectedVoice.accentColor,
        model: result.model,
        textSnippet: plainText.slice(0, 90),
      };
      setActiveAudioMeta(meta);

      const historyItem: GenerationHistoryItem = {
        id: `gen_${Date.now()}`,
        text: plainText,
        voiceId: selectedVoice.id,
        voiceName: selectedVoice.name,
        model: result.model,
        duration: result.buffer.duration,
        timestamp: new Date().toISOString(),
        audioUrl: nextUrl,
        waveform: result.waveform,
      };
      setHistory((prev) => {
        const evicted = prev.slice(24);
        evicted.forEach((old) => URL.revokeObjectURL(old.audioUrl));
        return [historyItem, ...prev.slice(0, 24)];
      });
      onLog(selectedVoice.id, plainText);

      await playFromOffset(0);
    } catch (err: any) {
      setErrorMsg(
        err?.message || 'Speech synthesis failed. Please check your connection or API key.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePlayHistoryItem = async (item: GenerationHistoryItem) => {
    if (!audioContext) return;
    handleStopPlayback();
    try {
      const res = await fetch(item.audioUrl);
      const arr = await res.arrayBuffer();
      const buf = await audioContext.decodeAudioData(arr);
      currentAudioBufferRef.current = buf;
      setAudioUrl(item.audioUrl);
      setWaveform(item.waveform);
      setTotalDuration(buf.duration);
      setCurrentTime(0);
      offsetRef.current = 0;
      const v = voices.find((x) => x.id === item.voiceId);
      setActiveAudioMeta({
        voiceName: item.voiceName,
        voiceColor: v?.accentColor,
        model: item.model,
        textSnippet: item.text.slice(0, 90),
      });
      await playFromOffset(0);
    } catch {
      setErrorMsg('Could not replay this history clip.');
    }
  };

  const resetSettings = () => {
    setSettings({
      model: 'gemini-3.8-flash-tts',
      speed: 1.0,
      pitch: 0,
      bass: 50,
      emotion: 'Neutral',
      targetDuration: undefined,
      dynamicEmotion: false,
      stylePrompt: '',
    });
  };

  const filteredModalVoices = voices.filter((v) => {
    if (voiceFilter !== 'all') {
      if (voiceFilter === 'Cloned' && v.source !== 'Cloned' && v.source !== 'Custom') {
        return false;
      }
      if (voiceFilter === 'Designed' && v.source !== 'Designed') return false;
      if (voiceFilter === 'Preset' && v.source !== 'Preset') return false;
    }
    const q = voiceSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      v.name.toLowerCase().includes(q) ||
      v.accent.toLowerCase().includes(q) ||
      v.description.toLowerCase().includes(q) ||
      v.gender.toLowerCase().includes(q) ||
      getVoiceUniqueId(v).toLowerCase().includes(q)
    );
  });

  const progressRatio = totalDuration > 0 ? Math.min(1, currentTime / totalDuration) : 0;

  const InspectorBody = () => (
    <div className="flex flex-col h-full bg-white">
      {/* ElevenLabs Segmented Tabs: Settings | History */}
      <div className="flex items-center border-b border-zinc-200/80 px-5 shrink-0">
        <button
          type="button"
          onClick={() => setRightTab('settings')}
          className={`py-3.5 mr-6 text-[13px] font-semibold border-b-2 transition-colors ${
            rightTab === 'settings'
              ? 'border-zinc-950 text-zinc-950'
              : 'border-transparent text-zinc-400 hover:text-zinc-700'
          }`}
        >
          Settings
        </button>
        <button
          type="button"
          onClick={() => setRightTab('history')}
          className={`py-3.5 text-[13px] font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
            rightTab === 'history'
              ? 'border-zinc-950 text-zinc-950'
              : 'border-transparent text-zinc-400 hover:text-zinc-700'
          }`}
        >
          <span>History</span>
          {history.length > 0 && (
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-zinc-100 text-zinc-600">
              {history.length}
            </span>
          )}
        </button>
      </div>

      {rightTab === 'settings' ? (
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Voice Card */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-zinc-900">Voice</label>
              {onNavigateToClone && (
                <button
                  type="button"
                  onClick={onNavigateToClone}
                  className="text-[11px] font-medium text-zinc-500 hover:text-zinc-950 inline-flex items-center gap-1 transition-colors"
                >
                  <Plus size={12} />
                  <span>Clone new</span>
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setVoiceModalOpen(true)}
              className="w-full p-3 rounded-xl border border-zinc-200 hover:border-zinc-300 bg-white flex items-center justify-between gap-3 text-left transition-all shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <VoiceOrb
                  color={selectedVoice?.accentColor}
                  name={selectedVoice?.name || 'V'}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[13px] font-semibold text-zinc-950 truncate">
                      {selectedVoice?.name}
                    </span>
                    {selectedVoice?.source !== 'Preset' && (
                      <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                        {selectedVoice?.source}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                    {selectedVoice?.gender} · {selectedVoice?.accent}
                  </p>
                </div>
              </div>
              <ChevronRight size={15} className="text-zinc-400 shrink-0" />
            </button>

            {/* Active Unique Voice Clone ID + Quick-Paste Resolver */}
            {selectedVoice && (
              <div className="space-y-2 pt-0.5">
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-50 border border-zinc-200/80">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 shrink-0">
                    Voice ID
                  </span>
                  <code
                    className="flex-1 text-[11px] font-mono text-zinc-700 truncate"
                    title={getVoiceUniqueId(selectedVoice)}
                  >
                    {getVoiceUniqueId(selectedVoice)}
                  </code>
                  <button
                    type="button"
                    onClick={() =>
                      copyVoiceId(getVoiceUniqueId(selectedVoice), 'active_vid')
                    }
                    className="px-2 py-0.5 rounded-md bg-white hover:bg-zinc-100 border border-zinc-200 text-[10px] font-semibold text-zinc-800 inline-flex items-center gap-1 shrink-0 transition-colors"
                    title="Copy unique Voice ID for MCP or ChatGPT"
                  >
                    {copiedId === 'active_vid' ? (
                      <>
                        <Check size={10} className="text-emerald-600" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy size={10} />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    applyVoiceByUniqueId(voiceIdInput);
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={voiceIdInput}
                    onChange={(e) => setVoiceIdInput(e.target.value)}
                    placeholder="Paste Voice Clone ID (voice_...)"
                    className="flex-1 px-2.5 py-1.5 text-[11px] font-mono bg-white border border-zinc-200 rounded-lg outline-none focus:border-zinc-900"
                  />
                  <button
                    type="submit"
                    disabled={!voiceIdInput.trim()}
                    className="px-2.5 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 disabled:opacity-40 text-zinc-900 text-[11px] font-semibold shrink-0 transition-colors"
                  >
                    Use ID
                  </button>
                </form>
                {voiceIdStatus && (
                  <p className="text-[11px] text-emerald-700 font-medium">
                    {voiceIdStatus}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Model Card */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-zinc-900">Model</label>
            <div className="rounded-xl border border-zinc-200 bg-white p-3 space-y-2 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <div className="flex items-center justify-between gap-2">
                <select
                  value={settings.model}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      model: e.target.value as GeminiTtsModelId,
                    }))
                  }
                  className="w-full text-[13px] font-semibold text-zinc-950 bg-transparent outline-none cursor-pointer"
                >
                  {GEMINI_TTS_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-[11px] text-zinc-500 leading-relaxed">
                {selectedModelMeta.description}
              </p>
              <div className="flex items-center gap-1.5 pt-0.5">
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-700">
                  Telugu + English
                </span>
                {selectedModelMeta.supportsCloning && (
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                    Cloned Voices Supported
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Playback Speed Slider */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-zinc-900">Speed</label>
              <span className="text-[11px] font-mono text-zinc-500">
                {settings.speed.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              min={0.75}
              max={1.5}
              step={0.05}
              value={settings.speed}
              onChange={(e) => {
                const next = parseFloat(e.target.value);
                setSettings((s) => ({ ...s, speed: next }));
                if (isPlaying) {
                  playFromOffset(currentTime, next);
                }
              }}
              className="studio-slider"
            />
            <div className="flex justify-between text-[11px] text-zinc-400">
              <span>Slower</span>
              <span>Faster</span>
            </div>
          </div>

          {/* Studio Warmth Slider */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-zinc-900">
                Studio Warmth
              </label>
              <span className="text-[11px] font-mono text-zinc-500">
                {settings.bass}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={settings.bass}
              onChange={(e) =>
                setSettings((s) => ({ ...s, bass: parseInt(e.target.value, 10) }))
              }
              className="studio-slider"
            />
            <div className="flex justify-between text-[11px] text-zinc-400">
              <span>Crisp</span>
              <span>Rich bass</span>
            </div>
          </div>

          {/* Reset & Live Action */}
          <div className="pt-4 border-t border-zinc-100 space-y-3">
            <button
              type="button"
              onClick={resetSettings}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-950 transition-colors"
            >
              <RotateCcw size={12} />
              <span>Reset values</span>
            </button>

            {onNavigateToLive && selectedVoice && (
              <button
                type="button"
                onClick={() => onNavigateToLive(selectedVoice.id)}
                className="w-full py-2.5 px-3 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-xs font-semibold text-zinc-800 flex items-center justify-center gap-2 transition-colors"
              >
                <Radio size={13} className="text-emerald-600" />
                <span>Talk live with {selectedVoice.name}</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2.5">
          {history.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center px-6">
              <History size={24} className="text-zinc-300 mb-2.5" />
              <p className="text-xs font-semibold text-zinc-800">No history yet</p>
              <p className="text-[11px] text-zinc-400 mt-1">
                Generated clips appear here for instant playback and WAV download.
              </p>
            </div>
          ) : (
            history.map((item) => {
              const v = voices.find((x) => x.id === item.voiceId);
              return (
                <div
                  key={item.id}
                  className="p-3 rounded-xl border border-zinc-200/80 hover:border-zinc-300 bg-white transition-all space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <VoiceOrb
                        color={v?.accentColor}
                        name={item.voiceName}
                        size="sm"
                      />
                      <span className="text-xs font-semibold text-zinc-900 truncate">
                        {item.voiceName}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                      {formatDuration(item.duration)}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 font-telugu line-clamp-2 leading-relaxed">
                    {item.text}
                  </p>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] text-zinc-400">
                      {new Date(item.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handlePlayHistoryItem(item)}
                        className="px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Play size={10} fill="currentColor" />
                        <span>Play</span>
                      </button>
                      <a
                        href={item.audioUrl}
                        download={`voice-${item.voiceName.replace(/\s+/g, '-').toLowerCase()}.wav`}
                        className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-950 hover:bg-zinc-100"
                        title="Download WAV"
                      >
                        <Download size={13} />
                      </a>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-white relative">
      {/* Main Split Studio Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left: Pure White ElevenLabs Plain-Text Canvas */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-white">
          {/* Error Banner (only when API error occurs) */}
          {errorMsg && (
            <div className="mx-5 sm:mx-8 mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start justify-between gap-3 text-xs text-amber-950">
              <div className="flex items-start gap-2.5">
                <AlertCircle size={15} className="shrink-0 mt-0.5 text-amber-600" />
                <div>
                  <p className="font-semibold">Synthesis Notice</p>
                  <p className="mt-0.5 leading-relaxed text-amber-900">{errorMsg}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="p-1 rounded-md text-amber-700 hover:bg-amber-100"
                aria-label="Dismiss error"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* Distraction-free Plain Text Area */}
          <div className="flex-1 flex flex-col px-5 sm:px-10 pt-6 sm:pt-8 pb-4 min-h-0 overflow-y-auto">
            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              maxLength={5000}
              placeholder="Start typing here or paste any plain Telugu or English text you want spoken verbatim..."
              className="flex-1 w-full min-h-[240px] resize-none bg-transparent outline-none text-[16px] sm:text-[17px] leading-8 text-zinc-900 placeholder:text-zinc-400 font-telugu"
            />

            {/* Subtle Starter Suggestions (only when empty, pure plain text) */}
            {!text.trim() && (
              <div className="pt-4 border-t border-zinc-100">
                <p className="text-[11px] font-medium text-zinc-400 mb-2.5">
                  Get started with a plain-text sample
                </p>
                <div className="flex flex-wrap gap-2">
                  {STARTER_PROMPTS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => setText(item.text)}
                      className="px-3 py-1.5 rounded-full border border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50 text-xs font-medium text-zinc-600 transition-colors"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Bottom Editor Action Bar (Iconic ElevenLabs layout) */}
          <div className="px-5 sm:px-10 py-3.5 border-t border-zinc-200/80 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
            {/* Left: Voice Pill + Mobile Settings Toggle */}
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setVoiceModalOpen(true)}
                className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-full border border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50 transition-all max-w-[220px] sm:max-w-[260px]"
              >
                <VoiceOrb
                  color={selectedVoice?.accentColor}
                  name={selectedVoice?.name || 'V'}
                  size="sm"
                />
                <span className="text-xs font-semibold text-zinc-900 truncate">
                  {selectedVoice?.name || 'Select voice'}
                </span>
                <ChevronRight size={13} className="text-zinc-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setMobileInspectorOpen(true)}
                className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-zinc-200 hover:bg-zinc-50 text-xs font-medium text-zinc-700"
              >
                <SlidersHorizontal size={13} />
                <span>Settings</span>
              </button>

              {text.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => setText('')}
                  className="p-2 rounded-full text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors"
                  title="Clear text"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>

            {/* Right: Character Count + Generate Speech Button */}
            <div className="flex items-center gap-3 ml-auto">
              <span className="hidden sm:inline text-xs font-mono text-zinc-400">
                {text.length.toLocaleString()} / 5,000
              </span>

              <button
                type="button"
                disabled={isGenerating || !text.trim()}
                onClick={handleGenerate}
                className="px-5 py-2.5 rounded-full bg-zinc-950 hover:bg-zinc-800 disabled:opacity-35 text-white text-[13px] font-semibold inline-flex items-center gap-2 transition-all active:scale-[0.99] shadow-sm"
              >
                {isGenerating ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Generating...</span>
                  </>
                ) : (
                  <span>Generate speech</span>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Desktop Right Panel (ElevenLabs Inspector) */}
        <aside className="hidden lg:flex w-[356px] flex-col border-l border-zinc-200/80 shrink-0 min-h-0">
          <InspectorBody />
        </aside>
      </div>

      {/* Docked ElevenLabs Bottom Audio Player */}
      {audioUrl && activeAudioMeta && (
        <div className="border-t border-zinc-200/90 bg-white px-4 sm:px-8 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 shadow-[0_-4px_20px_rgba(0,0,0,0.03)]">
          {/* Left: Voice Info */}
          <div className="flex items-center gap-3 min-w-0 sm:w-56 shrink-0">
            <VoiceOrb
              color={activeAudioMeta.voiceColor}
              name={activeAudioMeta.voiceName}
              size="md"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-zinc-950 truncate">
                {activeAudioMeta.voiceName}
              </p>
              <p className="text-[11px] text-zinc-400 font-telugu truncate">
                {activeAudioMeta.textSnippet}
              </p>
            </div>
          </div>

          {/* Center: Transport + Interactive Waveform Scrubber */}
          <div className="flex-1 flex flex-col items-center gap-1.5 max-w-2xl w-full">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleSkip(-10)}
                className="p-1.5 rounded-full text-zinc-500 hover:text-zinc-950 hover:bg-zinc-100 transition-colors"
                title="Back 10 seconds"
              >
                <RotateCcw size={14} />
              </button>

              <button
                type="button"
                onClick={() =>
                  isPlaying ? handlePausePlayback() : playFromOffset(offsetRef.current)
                }
                className="w-9 h-9 rounded-full bg-zinc-950 hover:bg-zinc-800 text-white flex items-center justify-center transition-colors shadow-sm"
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? (
                  <Pause size={15} fill="currentColor" />
                ) : (
                  <Play size={15} fill="currentColor" className="ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleSkip(10)}
                className="p-1.5 rounded-full text-zinc-500 hover:text-zinc-950 hover:bg-zinc-100 transition-colors"
                title="Forward 10 seconds"
              >
                <RotateCw size={14} />
              </button>
            </div>

            <div className="w-full flex items-center gap-2.5">
              <span className="text-[10px] font-mono text-zinc-400 w-9 text-right shrink-0">
                {formatDuration(currentTime)}
              </span>

              <div
                className="flex-1 h-6 flex items-center gap-[2px] cursor-pointer group"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = Math.max(
                    0,
                    Math.min(1, (e.clientX - rect.left) / rect.width)
                  );
                  const seekPos = ratio * totalDuration;
                  if (isPlaying) {
                    playFromOffset(seekPos);
                  } else {
                    offsetRef.current = seekPos;
                    setCurrentTime(seekPos);
                  }
                }}
              >
                {(waveform.length > 0 ? waveform : Array(56).fill(0.3)).map(
                  (peak, idx, arr) => {
                    const barRatio = idx / arr.length;
                    const played = barRatio <= progressRatio;
                    return (
                      <div
                        key={idx}
                        className={`flex-1 rounded-full transition-colors ${
                          played
                            ? 'bg-zinc-950'
                            : 'bg-zinc-200 group-hover:bg-zinc-300'
                        }`}
                        style={{ height: `${Math.max(18, Math.round(peak * 100))}%` }}
                      />
                    );
                  }
                )}
              </div>

              <span className="text-[10px] font-mono text-zinc-400 w-9 shrink-0">
                {formatDuration(totalDuration)}
              </span>
            </div>
          </div>

          {/* Right: Speed + Download */}
          <div className="flex items-center justify-end gap-2 sm:w-40 shrink-0">
            <button
              type="button"
              onClick={() => {
                const steps = [0.85, 1.0, 1.15, 1.3];
                const nextIdx = (steps.findIndex((x) => Math.abs(x - settings.speed) < 0.06) + 1) % steps.length;
                const nextSpeed = steps[nextIdx];
                setSettings((s) => ({ ...s, speed: nextSpeed }));
                if (isPlaying) playFromOffset(currentTime, nextSpeed);
              }}
              className="px-2.5 py-1 rounded-lg border border-zinc-200 hover:bg-zinc-50 text-[11px] font-mono font-semibold text-zinc-700"
              title="Toggle playback speed"
            >
              {settings.speed.toFixed(2).replace(/\.00$/, '')}x
            </button>

            <a
              href={audioUrl}
              download={`${activeAudioMeta.voiceName.replace(/\s+/g, '-').toLowerCase()}-studio.wav`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-semibold transition-colors"
              title="Download 24kHz WAV"
            >
              <Download size={13} />
              <span>WAV</span>
            </a>
          </div>
        </div>
      )}

      {/* Mobile/Tablet Slide-Over Inspector Drawer */}
      {mobileInspectorOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-[1px]"
            onClick={() => setMobileInspectorOpen(false)}
          />
          <div className="relative w-[340px] max-w-[90vw] bg-white h-full shadow-2xl z-10 flex flex-col">
            <button
              type="button"
              onClick={() => setMobileInspectorOpen(false)}
              className="absolute top-2.5 right-3 p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 z-20"
              aria-label="Close settings"
            >
              <X size={17} />
            </button>
            <InspectorBody />
          </div>
        </div>
      )}

      {/* ElevenLabs-style Voice Picker Modal */}
      {voiceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/35 backdrop-blur-[2px]"
            onClick={() => {
              stopVoicePreview();
              setVoiceModalOpen(false);
            }}
          />
          <div className="relative w-full max-w-2xl max-h-[82vh] bg-white rounded-2xl border border-zinc-200 shadow-2xl flex flex-col overflow-hidden z-10 animate-fade-in">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-zinc-200/80 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-zinc-950">Select a Voice</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Choose from your cloned voices, designed personas, or built-in Telugu & English studio voices.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopVoicePreview();
                  setVoiceModalOpen(false);
                }}
                className="p-2 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100"
                aria-label="Close voice selector"
              >
                <X size={17} />
              </button>
            </div>

            {/* Search & Filter Row */}
            <div className="px-5 py-3 border-b border-zinc-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 bg-zinc-50/50">
              <div className="relative flex-1">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
                />
                <input
                  type="text"
                  value={voiceSearch}
                  onChange={(e) => setVoiceSearch(e.target.value)}
                  placeholder="Search by voice name, accent, or unique Voice ID..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-zinc-200 rounded-xl outline-none focus:border-zinc-900"
                />
              </div>

              <div className="inline-flex p-0.5 bg-zinc-100 border border-zinc-200 rounded-xl self-start">
                {(['all', 'Cloned', 'Designed', 'Preset'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setVoiceFilter(tab)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                      voiceFilter === tab
                        ? 'bg-white text-zinc-950 shadow-sm'
                        : 'text-zinc-500 hover:text-zinc-900'
                    }`}
                  >
                    {tab === 'all' ? 'All' : tab}
                  </button>
                ))}
              </div>
            </div>

            {/* Voice List (Zero nested buttons) */}
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {filteredModalVoices.length === 0 ? (
                <div className="py-12 text-center text-xs text-zinc-500">
                  No voices found matching your filter.
                </div>
              ) : (
                filteredModalVoices.map((voice) => {
                  const isSelected = voice.id === selectedVoice?.id;
                  const isPreviewing = previewingVoiceId === voice.id;
                  const uid = getVoiceUniqueId(voice);
                  return (
                    <div
                      key={voice.id}
                      className={`flex items-center justify-between gap-2.5 p-2.5 rounded-xl border transition-all ${
                        isSelected
                          ? 'bg-zinc-950/[0.04] border-zinc-900/20'
                          : 'border-transparent hover:bg-zinc-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleVoicePreview(voice)}
                        className={`w-8 h-8 rounded-full flex items-center justify-center border shrink-0 transition-colors ${
                          isPreviewing
                            ? 'bg-zinc-950 text-white border-zinc-950'
                            : 'bg-white hover:bg-zinc-100 text-zinc-700 border-zinc-200'
                        }`}
                        title={isPreviewing ? 'Stop preview' : `Preview ${voice.name}`}
                      >
                        {isPreviewing ? (
                          <Square size={10} fill="currentColor" />
                        ) : (
                          <Play size={11} fill="currentColor" className="ml-0.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setDirectExternalVoice(null);
                          setSelectedVoiceId(voice.id);
                          stopVoicePreview();
                          setVoiceModalOpen(false);
                        }}
                        className="flex-1 flex items-center justify-between gap-3 min-w-0 text-left"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <VoiceOrb
                            color={voice.accentColor}
                            name={voice.name}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[13px] font-semibold text-zinc-950 truncate">
                                {voice.name}
                              </span>
                              {voice.source === 'Cloned' || voice.source === 'Custom' ? (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <Fingerprint size={9} />
                                  Cloned
                                </span>
                              ) : voice.source === 'Designed' ? (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-violet-50 text-violet-700 border border-violet-200">
                                  <Wand2 size={9} />
                                  Designed
                                </span>
                              ) : null}
                            </div>
                            <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                              {voice.gender} · {voice.accent} · <span className="font-mono text-zinc-400">{uid}</span>
                            </p>
                          </div>
                        </div>

                        {isSelected && (
                          <span className="w-6 h-6 rounded-full bg-zinc-950 text-white flex items-center justify-center shrink-0">
                            <Check size={12} />
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => copyVoiceId(uid, `modal_${voice.id}`)}
                        className="px-2 py-1.5 rounded-lg bg-white hover:bg-zinc-100 border border-zinc-200 text-zinc-700 text-[10px] font-mono font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
                        title={`Copy Voice ID: ${uid}`}
                      >
                        {copiedId === `modal_${voice.id}` ? (
                          <Check size={11} className="text-emerald-600" />
                        ) : (
                          <Copy size={11} />
                        )}
                        <span className="hidden sm:inline">ID</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Footer: Create / Clone Voice */}
            {onNavigateToClone && (
              <div className="px-5 py-3 border-t border-zinc-200/80 bg-zinc-50/70 flex items-center justify-between gap-3">
                <span className="text-xs text-zinc-500 flex items-center gap-1.5">
                  <Sparkles size={13} className="text-zinc-700" />
                  Want to clone your own voice or design a new persona?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    stopVoicePreview();
                    setVoiceModalOpen(false);
                    onNavigateToClone();
                  }}
                  className="px-3.5 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
                >
                  <Plus size={13} />
                  <span>Add a new voice</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};