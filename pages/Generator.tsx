import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, Square, Download, Wand2, Sparkles, RefreshCw, Sliders, Volume2, Gauge, Zap, Activity, StopCircle, X, Timer, FileAudio, BrainCircuit, AlertCircle } from 'lucide-react';
import { VoiceProfile, VoiceSettings } from '../types';
import { TELUGU_LABELS, TEST_SENTENCES, EMOTION_OPTIONS, GENERATION_TIPS, TTS_MODELS } from '../constants';
import { generateSpeech } from '../services/geminiService';

interface GeneratorProps {
  voices: VoiceProfile[];
  onLog: (voiceId: string, text: string) => void;
  activeVoiceId?: string;
  onSelectVoice?: (id: string) => void;
}

export const Generator: React.FC<GeneratorProps> = ({ voices, onLog, activeVoiceId, onSelectVoice }) => {
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(activeVoiceId || voices[0]?.id || '');
  const [text, setText] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioContext, setAudioContext] = useState<AudioContext | null>(null);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [generationNotice, setGenerationNotice] = useState<string | null>(null);
  const [lastGeneratedModel, setLastGeneratedModel] = useState<string>('gemini-3.8-flash-tts');
  
  // Audio Playback Refs
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const currentAudioBufferRef = useRef<AudioBuffer | null>(null);
  const startTimeRef = useRef<number>(0);
  const offsetRef = useRef<number>(0);
  const timerIntervalRef = useRef<number | null>(null);

  // Playback States
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(0);
  
  const abortControllerRef = useRef<AbortController | null>(null);
  const [isDurationMode, setIsDurationMode] = useState(false);

  // Tips Animation
  const [currentTipIndex, setCurrentTipIndex] = useState(0);

  // Settings State
  const [settings, setSettings] = useState<VoiceSettings>({
    speed: 1.0,
    pitch: 0,
    bass: 50,
    emotion: 'Neutral',
    targetDuration: undefined,
    dynamicEmotion: true,
    model: 'gemini-3.8-flash-tts',
  });
  const [showSettings, setShowSettings] = useState(true);

  // Sync selected voice from props if changed externally (e.g., from Voice Cloning tab)
  useEffect(() => {
    if (activeVoiceId && voices.some(v => v.id === activeVoiceId)) {
      setSelectedVoiceId(activeVoiceId);
      const v = voices.find(voice => voice.id === activeVoiceId);
      if (v?.source === 'Custom') {
        setSettings(s => ({
          ...s,
          pitch: v.customPitch ?? s.pitch,
          speed: v.customSpeed ?? s.speed,
          bass: v.customBass ?? s.bass,
        }));
      }
    }
  }, [activeVoiceId, voices]);

  useEffect(() => {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    setAudioContext(ctx);
    return () => {
        if (ctx.state !== 'closed') ctx.close();
        if (timerIntervalRef.current) window.clearInterval(timerIntervalRef.current);
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
    };
  }, []);

  useEffect(() => {
    return () => {
        if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  useEffect(() => {
    let interval: number;
    if (isGenerating) {
        interval = window.setInterval(() => {
            setCurrentTipIndex((prev) => (prev + 1) % GENERATION_TIPS.length);
        }, 3500);
    }
    return () => clearInterval(interval);
  }, [isGenerating]);

  const speakBrowserVoice = (spokenText: string) => {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(spokenText);
        const availVoices = window.speechSynthesis.getVoices();
        const teVoice = availVoices.find(v => v.lang === 'te-IN' || v.lang.startsWith('te')) ||
                        availVoices.find(v => v.lang === 'hi-IN' || v.lang.startsWith('hi')) ||
                        availVoices.find(v => v.lang.includes('IN'));
        if (teVoice) utterance.voice = teVoice;
        utterance.rate = Math.max(0.5, Math.min(2.0, settings.speed || 1.0));
        utterance.pitch = Math.max(0.5, Math.min(1.5, 1.0 + (settings.pitch || 0) * 0.08));
        window.speechSynthesis.speak(utterance);
      }
    } catch {}
  };

  const playVoicePreviewSample = (e: React.MouseEvent, voice: VoiceProfile) => {
    e.stopPropagation();
    handleStopPlayback();
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(`నమస్కారం! నేను ${voice.name}.`);
        const availVoices = window.speechSynthesis.getVoices();
        const teVoice = availVoices.find(v => v.lang === 'te-IN' || v.lang.startsWith('te')) ||
                        availVoices.find(v => v.lang === 'hi-IN' || v.lang.startsWith('hi')) ||
                        availVoices.find(v => v.lang.includes('IN'));
        if (teVoice) utterance.voice = teVoice;
        utterance.rate = 1.0;
        utterance.pitch = voice.gender === 'Female' ? 1.2 : 0.95;
        window.speechSynthesis.speak(utterance);
      }
    } catch {}
  };

  const handleSelectVoice = (id: string) => {
    // Pure silent selection - stop any previous playback
    handleStopPlayback();
    setSelectedVoiceId(id);
    if (onSelectVoice) onSelectVoice(id);
    const v = voices.find(voice => voice.id === id);
    if (v?.source === 'Custom') {
      setSettings(s => ({
        ...s,
        pitch: v.customPitch ?? s.pitch,
        speed: v.customSpeed ?? s.speed,
        bass: v.customBass ?? s.bass,
      }));
    }
  };

  const handleGenerate = async () => {
    if (!text.trim() || !selectedVoiceId || !audioContext) return;
    
    if (audioContext.state === 'suspended') {
      await audioContext.resume();
    }

    setIsGenerating(true);
    setGenerationError(null);
    setGenerationNotice(null);
    handleStopPlayback(); // Reset existing audio

    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    currentAudioBufferRef.current = null;
    offsetRef.current = 0;
    setCurrentTime(0);
    setTotalDuration(0);

    abortControllerRef.current = new AbortController();

    try {
      const selectedVoice = voices.find(v => v.id === selectedVoiceId);
      if (!selectedVoice) throw new Error("Voice not found");

      onLog(selectedVoice.id, text.substring(0, 50));

      const { buffer, blob, modelUsed, warning } = await generateSpeech(
          text, 
          selectedVoice.geminiMapping, 
          settings, 
          audioContext,
          selectedVoice.clonedStylePrompt
      );
      
      if (abortControllerRef.current?.signal.aborted) return;

      currentAudioBufferRef.current = buffer;
      setTotalDuration(buffer.duration);
      setLastGeneratedModel(modelUsed);
      if (warning) {
        setGenerationNotice(warning);
      }
      const url = URL.createObjectURL(blob);
      setAudioUrl(url);
      
      // Auto-start playback
      playAudio();

    } catch (error: any) {
       if (!abortControllerRef.current?.signal.aborted) {
          console.error("Generation failed:", error);
          const errorMsg = error?.message || "Internal error encountered. Please check your text or try a different voice.";
          setGenerationError(errorMsg);
       }
    } finally {
      if (!abortControllerRef.current?.signal.aborted) {
        setIsGenerating(false);
      }
      abortControllerRef.current = null;
    }
  };

  const handleStopGeneration = () => {
    if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        setIsGenerating(false);
    }
  };

  const playAudio = async () => {
    const buffer = currentAudioBufferRef.current;
    if (!audioContext || !buffer) return;
    
    if (audioContext.state === 'suspended') {
        await audioContext.resume();
    }

    // Stop current node if exists
    if (audioSourceRef.current) {
        try { audioSourceRef.current.stop(); } catch (e) {}
    }

    const source = audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(audioContext.destination);
    
    // Calculate effective offset (looping back to 0 if finished)
    if (offsetRef.current >= buffer.duration) {
        offsetRef.current = 0;
        setCurrentTime(0);
    }

    source.onended = () => {
        if (audioSourceRef.current === source) {
            if (offsetRef.current + (audioContext.currentTime - startTimeRef.current) >= buffer.duration) {
                handleStopPlayback();
            }
        }
    };

    source.start(0, offsetRef.current);
    audioSourceRef.current = source;
    startTimeRef.current = audioContext.currentTime;
    setIsPlaying(true);

    // Start Timer Interval
    if (timerIntervalRef.current) window.clearInterval(timerIntervalRef.current);
    timerIntervalRef.current = window.setInterval(() => {
        const elapsed = audioContext.currentTime - startTimeRef.current;
        const currentPos = offsetRef.current + elapsed;
        if (currentPos <= buffer.duration) {
            setCurrentTime(currentPos);
        }
    }, 100);
  };

  const handlePausePlayback = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (audioSourceRef.current && isPlaying && audioContext) {
        try { audioSourceRef.current.stop(); } catch (e) {}
        const elapsed = audioContext.currentTime - startTimeRef.current;
        offsetRef.current += elapsed;
        setIsPlaying(false);
        if (timerIntervalRef.current) window.clearInterval(timerIntervalRef.current);
    }
  };

  const handleStopPlayback = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (audioSourceRef.current) {
        try { audioSourceRef.current.stop(); } catch (e) {}
    }
    if (timerIntervalRef.current) window.clearInterval(timerIntervalRef.current);
    audioSourceRef.current = null;
    offsetRef.current = 0;
    setCurrentTime(0);
    setIsPlaying(false);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const insertSample = (sentence: string) => {
    setText(sentence);
  };

  const resetSettings = () => {
      setSettings({
        speed: 1.0,
        pitch: 0,
        bass: 50,
        emotion: 'Neutral',
        targetDuration: undefined,
        dynamicEmotion: true,
        model: 'gemini-3.8-flash-tts',
      });
      setIsDurationMode(false);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-fade-in pb-12">
      <header className="mb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h1 className="text-3xl font-bold font-telugu text-slate-900">
                {TELUGU_LABELS.generateTitle}
            </h1>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-800 border border-indigo-200">
              <Sparkles size={13} className="text-indigo-600" />
              {TTS_MODELS.find(m => m.id === settings.model)?.name || 'Gemini TTS'}
            </span>
          </div>
          <p className="text-slate-500 text-sm">
              Convert Telugu text to natural, expressive speech with Gemini 3.8, classic preview models, and Studio Telugu engine.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-xl self-start sm:self-auto border border-slate-200 shadow-sm">
          <label className="text-[11px] font-bold text-slate-500 pl-1">Model:</label>
          <select
            value={settings.model}
            onChange={(e) => setSettings(s => ({ ...s, model: e.target.value as any }))}
            className="bg-white text-xs font-semibold text-slate-800 py-1 px-2.5 rounded-lg border border-slate-300 outline-none focus:ring-2 focus:ring-indigo-300"
          >
            {TTS_MODELS.map(m => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.badge})
              </option>
            ))}
          </select>
        </div>
      </header>

      {generationNotice && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 px-4 py-3.5 rounded-2xl flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-sm animate-fade-in shadow-sm">
          <div className="flex items-start gap-2.5">
            <AlertCircle size={18} className="text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-amber-950 flex items-center gap-1.5 flex-wrap">
                <span>Studio Telugu Voice Engine</span>
                <span className="text-[10px] bg-amber-200/80 text-amber-900 px-2 py-0.5 rounded-full font-bold">
                  Audio Generated
                </span>
                <span className="text-[10px] bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded-full font-semibold">
                  Zero Interruption
                </span>
              </p>
              <p className="text-xs text-amber-800 mt-1 leading-relaxed">{generationNotice}</p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  onClick={() => {
                    handleStopPlayback();
                    speakBrowserVoice(text);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-sm transition-colors"
                >
                  <Volume2 size={14} />
                  <span>Play Native Telugu Voice</span>
                </button>
                <span className="text-[11px] text-amber-700">
                  Tip: Switch project or key in <strong>Settings &gt; Secrets</strong>
                </span>
              </div>
            </div>
          </div>
          <button 
            onClick={() => setGenerationNotice(null)}
            className="text-amber-500 hover:text-amber-700 p-1 self-start"
            title="Dismiss notice"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {generationError && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl flex items-start justify-between gap-3 text-sm animate-fade-in">
          <div className="flex items-start gap-2.5">
            <AlertCircle size={18} className="text-red-500 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-red-900">Synthesis Engine Notice</p>
              <p className="text-xs text-red-700 mt-0.5">{generationError}</p>
            </div>
          </div>
          <button 
            onClick={() => setGenerationError(null)}
            className="text-red-400 hover:text-red-600 p-1"
            title="Dismiss notice"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Col: Voice Selection */}
        <div className="lg:col-span-3 space-y-4">
            <label className="block text-sm font-medium text-slate-700 font-telugu">
                {TELUGU_LABELS.voiceSelect}
            </label>
            <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2 custom-scrollbar">
                {voices.map(voice => (
                    <div
                        key={voice.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleSelectVoice(voice.id)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleSelectVoice(voice.id);
                            }
                        }}
                        className={`w-full text-left p-3.5 rounded-xl border-2 transition-all duration-200 relative group cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500
                            ${selectedVoiceId === voice.id 
                                ? 'border-indigo-600 bg-indigo-50/80 shadow-md ring-1 ring-indigo-500/20' 
                                : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50'}`}
                    >
                        <div className="flex justify-between items-center mb-1">
                            <span className={`font-bold text-sm ${selectedVoiceId === voice.id ? 'text-indigo-950 font-bold' : 'text-slate-700'}`}>
                                {voice.name}
                            </span>
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={(e) => playVoicePreviewSample(e, voice)}
                                    className="p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-indigo-100 transition-colors cursor-pointer"
                                    title={`Preview ${voice.name} speech sample`}
                                >
                                    <Volume2 size={14} />
                                </button>
                                {voice.source === 'Custom' ? (
                                    <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold border border-emerald-300">
                                        CLONED AI
                                    </span>
                                ) : null}
                            </div>
                        </div>
                        <div className="text-xs text-slate-500 flex gap-2">
                             <span className="capitalize">{voice.gender}</span> • <span>{voice.accent}</span>
                        </div>
                        {voice.ownerName && (
                          <div className="text-[11px] text-indigo-700 font-medium mt-1 truncate">
                            👤 {voice.ownerName} ({voice.relationship?.replace('_', ' ') || 'Authorized'})
                          </div>
                        )}
                        {selectedVoiceId === voice.id && (
                             <div className="absolute top-3 right-3 text-indigo-600">
                                <Sparkles size={16} fill="currentColor" />
                             </div>
                        )}
                    </div>
                ))}
            </div>
        </div>

        {/* Middle Col: Text Input & Output */}
        <div className="lg:col-span-6 space-y-6">
            {/* Active Voice Persona Banner */}
            {(() => {
              const currentVoice = voices.find(v => v.id === selectedVoiceId);
              if (currentVoice?.source === 'Custom') {
                return (
                  <div className="p-3.5 bg-gradient-to-r from-emerald-50 via-teal-50 to-indigo-50 border border-emerald-200 rounded-2xl flex items-center justify-between text-xs shadow-sm">
                    <div className="flex items-center gap-2">
                      <Sparkles size={16} className="text-emerald-600 shrink-0" />
                      <div>
                        <span className="font-bold text-slate-900">
                          Active Cloned Voice: {currentVoice.name}
                        </span>
                        <p className="text-slate-600 text-[11px] mt-0.5">
                          Speaker: <strong>{currentVoice.ownerName}</strong> • ID: <span className="font-mono">{currentVoice.identificationId || 'VERIFIED'}</span>
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] bg-emerald-200/80 text-emerald-950 font-bold px-2 py-1 rounded-full border border-emerald-300">
                      Gemini 3.8 Persona
                    </span>
                  </div>
                );
              }
              return null;
            })()}

            <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xl shadow-slate-200/50 relative overflow-hidden">
                 
                 {isGenerating && (
                    <div className="absolute inset-0 z-20 bg-white/80 backdrop-blur-md flex flex-col items-center justify-center p-8 text-center animate-fade-in">
                        <div className="relative w-32 h-32 mb-8">
                            <div className="absolute inset-0 bg-gradient-to-tr from-indigo-500 to-purple-500 rounded-full animate-blob filter blur-xl opacity-70"></div>
                            <div className="absolute inset-0 bg-gradient-to-bl from-blue-500 to-cyan-500 rounded-full animate-blob animation-delay-2000 filter blur-xl opacity-70"></div>
                            <div className="relative z-10 w-full h-full bg-white/30 backdrop-blur-sm rounded-full border border-white/50 shadow-inner flex items-center justify-center">
                                <RefreshCw className="text-indigo-600 animate-spin" size={40} />
                            </div>
                        </div>

                        <h3 className="text-xl font-bold text-slate-800 mb-1 font-telugu">ప్రాసెసింగ్ అవుతోంది...</h3>
                        <p className="text-xs text-indigo-600 font-semibold mb-2">
                          Synthesizing with {settings.model === 'gemini-3.8-flash-lite-tts' ? 'Gemini 3.8 Flash Lite' : 'Gemini 3.8 Flash TTS'}
                        </p>
                        
                        <div className="h-16 flex items-center justify-center w-full max-w-sm">
                            <p className="text-sm text-slate-600 font-medium animate-slide-up key={currentTipIndex}">
                                {GENERATION_TIPS[currentTipIndex]}
                            </p>
                        </div>

                        <button 
                            onClick={handleStopGeneration}
                            className="mt-6 flex items-center gap-2 px-6 py-2 bg-red-50 text-red-600 rounded-full font-bold text-sm hover:bg-red-100 transition-colors"
                        >
                            <X size={16} />
                            Stop Generating
                        </button>
                    </div>
                 )}

                 <textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder={`మీ టెక్స్ట్‌ని ఇక్కడ టైప్ చేయండి...\n\nExample:\nనమస్కారం! [Happy] ఈ రోజు చాలా అద్భుతంగా ఉంది. [Whispering] ఇది మా రహస్యం...`}
                    disabled={isGenerating}
                    className="w-full h-48 p-3 resize-none outline-none text-lg font-telugu text-slate-800 placeholder:text-slate-300 bg-transparent relative z-10 disabled:opacity-50"
                />
                <div className="flex justify-between items-center pt-3 border-t border-slate-100 mt-2">
                     <div className="flex gap-2 overflow-x-auto pb-1 max-w-[70%] scrollbar-hide">
                        {TEST_SENTENCES.slice(0, 3).map((s, i) => (
                             <button 
                                 key={i}
                                 onClick={() => insertSample(s)}
                                 disabled={isGenerating}
                                 className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-600 px-2 py-1 rounded-full whitespace-nowrap transition-colors font-telugu"
                             >
                                 Sample {i+1}
                             </button>
                        ))}
                     </div>
                     <span className="text-xs text-slate-400">{text.length} chars</span>
                </div>
            </div>

            {/* Target Duration Input */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-lg transition-colors ${isDurationMode ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-400'}`}>
                        <Timer size={20} />
                    </div>
                    <div>
                        <span className="block text-sm font-bold text-slate-800">Set Target Duration</span>
                        <span className="text-xs text-slate-500">Auto-adjusts speaking speed</span>
                    </div>
                </div>
                
                <div className="flex items-center gap-3">
                    {isDurationMode && (
                        <div className="relative">
                            <input 
                                type="number" 
                                placeholder="Secs"
                                min="1" max="600"
                                value={settings.targetDuration || ''}
                                onChange={(e) => setSettings({...settings, targetDuration: parseInt(e.target.value)})}
                                className="w-24 p-2 pl-3 border border-indigo-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-200 font-mono text-center text-indigo-700 font-bold"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-indigo-400 font-medium">s</span>
                        </div>
                    )}
                    <button 
                        onClick={() => setIsDurationMode(!isDurationMode)}
                        className={`w-12 h-6 rounded-full transition-colors relative ${isDurationMode ? 'bg-indigo-600' : 'bg-slate-300'}`}
                    >
                        <div className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${isDurationMode ? 'translate-x-6' : 'translate-x-0'}`}></div>
                    </button>
                </div>
            </div>

            {/* Audio Player Section */}
            {audioUrl && !isGenerating && (
                <div className="bg-slate-900 rounded-2xl p-5 text-white shadow-2xl shadow-indigo-500/20 animate-fade-in flex flex-col items-center gap-5 border border-slate-700/50 backdrop-blur-xl">
                     <div className="flex items-center gap-4 w-full">
                        <div className="flex gap-2">
                            <button
                                onClick={isPlaying ? handlePausePlayback : playAudio}
                                className="w-12 h-12 flex shrink-0 items-center justify-center bg-gradient-to-br from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500 rounded-full transition-all shadow-lg transform active:scale-95"
                            >
                                {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={24} fill="currentColor" className="ml-1" />}
                            </button>
                            <button
                                onClick={handleStopPlayback}
                                className="w-12 h-12 flex shrink-0 items-center justify-center bg-slate-800 hover:bg-slate-700 rounded-full transition-all border border-slate-700 active:scale-95"
                            >
                                <Square size={18} fill="currentColor" />
                            </button>
                        </div>
                        
                        <div className="flex-1 min-w-0">
                            <div className="flex justify-between mb-2 items-center">
                                <div className="flex items-center gap-2">
                                    <span className="text-sm font-medium text-indigo-100">
                                        {isPlaying ? 'Playing' : 'Audio Ready'}
                                    </span>
                                    <span className="text-[10px] font-mono text-slate-400">
                                        {formatTime(currentTime)} / {formatTime(totalDuration)}
                                    </span>
                                </div>
                                <span className="font-telugu text-amber-400 text-[10px] bg-amber-900/40 px-2 py-0.5 rounded-full border border-amber-500/30 flex items-center gap-1">
                                    <Sparkles size={10} />
                                    {TTS_MODELS.find(m => m.id === lastGeneratedModel)?.name || lastGeneratedModel}
                                </span>
                            </div>
                            <div className="h-1.5 bg-slate-700/50 rounded-full overflow-hidden">
                                <div 
                                    className="h-full bg-gradient-to-r from-indigo-400 to-purple-400 transition-all duration-100" 
                                    style={{width: `${(currentTime / totalDuration) * 100}%`}}
                                ></div>
                            </div>
                        </div>
                     </div>

                      <div className="flex gap-2 w-full">
                        <button
                          onClick={() => {
                            handleStopPlayback();
                            speakBrowserVoice(text);
                          }}
                          className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-slate-800 hover:bg-slate-700 rounded-xl text-indigo-300 hover:text-white transition-colors border border-slate-700 text-xs font-semibold"
                          title="Play native clean speech voice without background sounds"
                        >
                          <Volume2 size={15} />
                          Browser Voice
                        </button>
                        <a 
                            href={audioUrl}
                            download={`telugu-voice-${Date.now()}.wav`}
                            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-white transition-colors border border-indigo-500 shadow-lg text-sm font-bold"
                        >
                            <Download size={16} />
                            WAV
                        </a>
                        <a 
                            href={audioUrl}
                            download={`telugu-voice-${Date.now()}.mp3`}
                            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 rounded-xl text-slate-300 hover:text-white transition-colors border border-slate-700 text-sm font-bold"
                        >
                            <FileAudio size={16} />
                            MP3
                        </a>
                     </div>
                </div>
            )}
            
            <button
                onClick={handleGenerate}
                disabled={isGenerating || !text.trim()}
                className={`w-full flex items-center justify-center gap-3 py-5 rounded-2xl font-bold text-lg transition-all relative overflow-hidden
                    ${isGenerating || !text.trim()
                        ? 'bg-slate-200 text-slate-400 cursor-not-allowed' 
                        : 'bg-gradient-to-r from-indigo-600 via-purple-600 to-violet-600 text-white shadow-xl shadow-indigo-200 hover:shadow-2xl hover:shadow-indigo-300 hover:-translate-y-1'}`}
             >
                <div className="absolute inset-0 bg-white/20 blur-xl opacity-0 hover:opacity-100 transition-opacity duration-500"></div>
                {isGenerating ? (
                    <span className="flex items-center gap-2">Processing...</span>
                ) : (
                    <>
                        {audioUrl ? <RefreshCw size={24} /> : <Wand2 size={24} />}
                        <span className="relative z-10 font-telugu">{audioUrl ? "Regenerate" : "Generate Audio"}</span>
                    </>
                )}
             </button>
        </div>

        {/* Right Col: Settings */}
        <div className="lg:col-span-3">
             <div className="bg-white rounded-2xl border border-slate-200 shadow-lg shadow-slate-100 overflow-hidden">
                <div 
                    onClick={() => setShowSettings(!showSettings)}
                    className="p-4 bg-slate-50/50 backdrop-blur-sm border-b border-slate-100 flex justify-between items-center cursor-pointer select-none"
                >
                    <div className="flex items-center gap-2 text-slate-700 font-bold">
                        <Sliders size={18} />
                        <span>Voice Controls</span>
                    </div>
                    <button 
                        className="text-xs text-indigo-600 font-medium hover:bg-indigo-50 px-2 py-1 rounded" 
                        onClick={(e) => { e.stopPropagation(); resetSettings(); }}
                    >
                        Reset
                    </button>
                </div>

                {showSettings && (
                    <div className="p-5 space-y-6">
                        {/* Gemini 3.8 Model Selector */}
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                                    <Sparkles size={14} className="text-indigo-600" />
                                    AI Speech Model
                                </span>
                                <span className="text-[10px] text-indigo-600 font-bold uppercase tracking-wider bg-indigo-50 px-1.5 py-0.5 rounded">
                                    v3.8
                                </span>
                            </div>
                            <div className="space-y-1.5">
                                {TTS_MODELS.map(m => (
                                    <div
                                        key={m.id}
                                        onClick={() => setSettings(s => ({ ...s, model: m.id }))}
                                        className={`p-2.5 rounded-lg cursor-pointer border text-left transition-all ${
                                            settings.model === m.id
                                                ? 'border-indigo-600 bg-white shadow-sm ring-1 ring-indigo-500/20'
                                                : 'border-slate-200/70 bg-white/50 hover:bg-white hover:border-slate-300'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between mb-0.5">
                                            <span className="text-xs font-bold text-slate-800">{m.name}</span>
                                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                                                m.id === 'studio-telugu-neural-tts' 
                                                    ? 'bg-emerald-100 text-emerald-800' 
                                                    : m.id === 'gemini-3.8-flash-tts' 
                                                        ? 'bg-indigo-100 text-indigo-700' 
                                                        : 'bg-slate-100 text-slate-600'
                                            }`}>
                                                {m.badge}
                                            </span>
                                        </div>
                                        <p className="text-[10px] text-slate-500 leading-tight">
                                            {m.description}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Dynamic Emotion Switch */}
                        <div className="p-3 bg-indigo-50 rounded-xl border border-indigo-100">
                            <div className="flex items-center justify-between mb-1">
                                <div className="flex items-center gap-2 text-indigo-700 font-bold text-sm">
                                    <BrainCircuit size={16} />
                                    <span>Dynamic Tone</span>
                                </div>
                                <button 
                                    onClick={() => setSettings({...settings, dynamicEmotion: !settings.dynamicEmotion})}
                                    className={`w-10 h-5 rounded-full transition-colors relative ${settings.dynamicEmotion ? 'bg-indigo-600' : 'bg-slate-300'}`}
                                >
                                    <div className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform ${settings.dynamicEmotion ? 'translate-x-5' : 'translate-x-0'}`}></div>
                                </button>
                            </div>
                            <p className="text-[10px] text-indigo-600 leading-tight">
                                Automatically detects emotion from text and bracket tags like [Happy].
                            </p>
                        </div>

                        {/* Speed */}
                        <div className={`space-y-3 ${isDurationMode ? 'opacity-50 pointer-events-none' : ''}`}>
                            <div className="flex justify-between text-xs font-medium text-slate-600">
                                <div className="flex items-center gap-1"><Gauge size={14}/> Speed</div>
                                <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-900">{settings.speed}x</span>
                            </div>
                            <input 
                                type="range" 
                                min="0.5" max="2.0" step="0.1"
                                value={settings.speed}
                                onChange={(e) => setSettings({...settings, speed: parseFloat(e.target.value)})}
                                className="w-full h-1.5 bg-slate-200 rounded-full appearance-none cursor-pointer accent-indigo-600"
                            />
                        </div>

                        {/* Pitch */}
                        <div className="space-y-3">
                            <div className="flex justify-between text-xs font-medium text-slate-600">
                                <div className="flex items-center gap-1"><Activity size={14}/> Pitch</div>
                                <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-900">{settings.pitch > 0 ? `+${settings.pitch}` : settings.pitch}</span>
                            </div>
                            <input 
                                type="range" 
                                min="-5" max="5" step="1"
                                value={settings.pitch}
                                onChange={(e) => setSettings({...settings, pitch: parseInt(e.target.value)})}
                                className="w-full h-1.5 bg-slate-200 rounded-full appearance-none cursor-pointer accent-indigo-600"
                            />
                        </div>

                        {/* Bass */}
                        <div className="space-y-3">
                            <div className="flex justify-between text-xs font-medium text-slate-600">
                                <div className="flex items-center gap-1"><Volume2 size={14}/> Bass Boost</div>
                                <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-900">{settings.bass}%</span>
                            </div>
                            <input 
                                type="range" 
                                min="0" max="100" step="10"
                                value={settings.bass}
                                onChange={(e) => setSettings({...settings, bass: parseInt(e.target.value)})}
                                className="w-full h-1.5 bg-slate-200 rounded-full appearance-none cursor-pointer accent-indigo-600"
                            />
                        </div>

                        {/* Global Emotion */}
                        {!settings.dynamicEmotion && (
                            <div className="space-y-2 animate-fade-in">
                                <div className="flex items-center gap-1 text-xs font-medium text-slate-600 mb-1">
                                    <Zap size={14}/> Default Emotion
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    {EMOTION_OPTIONS.slice(0, 6).map(opt => (
                                        <button
                                            key={opt.value}
                                            onClick={() => setSettings({...settings, emotion: opt.value})}
                                            className={`px-2 py-2 rounded-lg text-xs font-medium transition-all border
                                                ${settings.emotion === opt.value 
                                                    ? 'bg-indigo-600 border-indigo-600 text-white shadow-md shadow-indigo-200' 
                                                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}
                                        >
                                            {opt.value}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}
             </div>
             
             <div className="mt-4 bg-gradient-to-br from-indigo-50 to-purple-50 p-4 rounded-2xl border border-indigo-100 text-[11px] text-indigo-900 leading-relaxed shadow-sm">
                <strong>✨ Emotion Tags:</strong> With "Dynamic Tone" on, try typing: 
                <div className="mt-1 font-mono text-[10px] bg-white/50 p-1.5 rounded border border-indigo-200/50">
                    "నమస్కారం! [Excited] మీరు ఎలా ఉన్నారు?"
                </div>
             </div>
        </div>
      </div>
    </div>
  );
};