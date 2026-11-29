import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, Square, Download, Wand2, Sparkles, RefreshCw, Sliders, Volume2, Gauge, Zap, Activity, StopCircle, X, Timer, FileAudio, BrainCircuit, AlertCircle, Terminal } from 'lucide-react';
import { VoiceProfile, VoiceSettings } from '../types';
import { TELUGU_LABELS, TEST_SENTENCES, EMOTION_OPTIONS, GENERATION_TIPS } from '../constants';
import { generateSpeech } from '../services/geminiService';
import { generateTeluguGeeksScript, EMOTION_TAGS } from '../services/teluguGeeksFormatter';

interface GeneratorProps {
  voices: VoiceProfile[];
  onLog: (voiceId: string, text: string) => void;
  initialText?: string;
  initialVoiceId?: string;
  onNavigateToGeeks?: () => void;
}

export const Generator: React.FC<GeneratorProps> = ({ 
  voices, 
  onLog, 
  initialText, 
  initialVoiceId, 
  onNavigateToGeeks 
}) => {
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(initialVoiceId || voices[0]?.id || '');
  const [text, setText] = useState(initialText || '');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isFormattingGeeks, setIsFormattingGeeks] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioContext, setAudioContext] = useState<AudioContext | null>(null);

  useEffect(() => {
    if (initialText) {
      setText(initialText);
    }
  }, [initialText]);

  useEffect(() => {
    if (initialVoiceId) {
      setSelectedVoiceId(initialVoiceId);
    }
  }, [initialVoiceId]);
  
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
    dynamicEmotion: true
  });
  const [showSettings, setShowSettings] = useState(true);

  useEffect(() => {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    setAudioContext(ctx);
    return () => {
        if (ctx.state !== 'closed') ctx.close();
        if (timerIntervalRef.current) window.clearInterval(timerIntervalRef.current);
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

  const handleGenerate = async () => {
    if (!text.trim() || !selectedVoiceId || !audioContext) return;
    
    if (audioContext.state === 'suspended') {
      await audioContext.resume();
    }

    setIsGenerating(true);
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

      const { buffer, blob } = await generateSpeech(
          text, 
          selectedVoice.geminiMapping, 
          settings, 
          audioContext
      );
      
      if (abortControllerRef.current?.signal.aborted) return;

      currentAudioBufferRef.current = buffer;
      setTotalDuration(buffer.duration);
      const url = URL.createObjectURL(blob);
      setAudioUrl(url);
      
      // Auto-start playback
      playAudio();

    } catch (error: any) {
       if (!abortControllerRef.current?.signal.aborted) {
          console.error("Generation failed:", error);
          const errorMsg = error?.message || "Internal error encountered. Please check your text or try a different voice.";
          alert(`Synthesis failed: ${errorMsg}`);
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
        // Only stop if this is the active source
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
    if (audioSourceRef.current && isPlaying && audioContext) {
        try { audioSourceRef.current.stop(); } catch (e) {}
        const elapsed = audioContext.currentTime - startTimeRef.current;
        offsetRef.current += elapsed;
        setIsPlaying(false);
        if (timerIntervalRef.current) window.clearInterval(timerIntervalRef.current);
    }
  };

  const handleStopPlayback = () => {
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
        dynamicEmotion: true
      });
      setIsDurationMode(false);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 animate-fade-in pb-12">
      <header className="mb-6">
        <h1 className="text-3xl font-bold font-telugu text-slate-900 mb-2">
            {TELUGU_LABELS.generateTitle}
        </h1>
        <p className="text-slate-500">
            Convert Telugu text to natural sounding speech using AI.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Col: Voice Selection */}
        <div className="lg:col-span-3 space-y-4">
            <label className="block text-sm font-medium text-slate-700 font-telugu">
                {TELUGU_LABELS.voiceSelect}
            </label>
            <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2 custom-scrollbar">
                {voices.map(voice => (
                    <button
                        key={voice.id}
                        onClick={() => setSelectedVoiceId(voice.id)}
                        className={`w-full text-left p-3 rounded-lg border-2 transition-all duration-200 relative group
                            ${selectedVoiceId === voice.id 
                                ? 'border-indigo-600 bg-indigo-50 shadow-sm' 
                                : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50'}`}
                    >
                        <div className="flex justify-between items-center mb-1">
                            <span className={`font-bold ${selectedVoiceId === voice.id ? 'text-indigo-900' : 'text-slate-700'}`}>
                                {voice.name}
                            </span>
                            {voice.source === 'Custom' && (
                                <span className="text-[10px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded font-medium">
                                    CLONED
                                </span>
                            )}
                        </div>
                        <div className="text-xs text-slate-500 flex gap-2">
                             <span className="capitalize">{voice.gender}</span> • <span>{voice.accent}</span>
                        </div>
                        {selectedVoiceId === voice.id && (
                             <div className="absolute top-2 right-2 text-indigo-600">
                                <Sparkles size={16} fill="currentColor" />
                             </div>
                        )}
                    </button>
                ))}
            </div>
        </div>

        {/* Middle Col: Text Input & Output */}
        <div className="lg:col-span-6 space-y-6">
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

                        <h3 className="text-xl font-bold text-slate-800 mb-2 font-telugu">ప్రాసెసింగ్ అవుతోంది...</h3>
                        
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

                 {/* Quick Telugu Geeks Toolbar & Tags */}
                 <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-100">
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
                       <span className="text-[10px] uppercase font-bold text-slate-400 shrink-0">Tags:</span>
                       {EMOTION_TAGS.slice(0, 5).map((t, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setText(prev => (prev ? prev + ' ' + t.tag + ' ' : t.tag + ' '))}
                            disabled={isGenerating}
                            className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border transition-transform active:scale-95 ${t.color}`}
                            title={`Insert ${t.tag}`}
                          >
                            {t.tag}
                          </button>
                       ))}
                    </div>

                    <div className="flex items-center gap-2">
                       <button
                         type="button"
                         onClick={async () => {
                            if (!text.trim()) {
                               if (onNavigateToGeeks) {
                                  onNavigateToGeeks();
                               } else {
                                  setText("[Excited] హలో గీక్స్! [Curious] అసలు లోకల్ మిషన్‌లో రన్ అయ్యే కోడ్ ప్రొడక్షన్‌లో ఎందుకు క్రాష్ అవుతుందో తెలుసా?");
                                  setSelectedVoiceId('preset_m_tg_geeks');
                               }
                               return;
                            }
                            setIsFormattingGeeks(true);
                            try {
                               const formatted = await generateTeluguGeeksScript(text, 'explainer');
                               setText(formatted);
                               setSelectedVoiceId('preset_m_tg_geeks');
                            } finally {
                               setIsFormattingGeeks(false);
                            }
                         }}
                         disabled={isGenerating || isFormattingGeeks}
                         className="flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 bg-gradient-to-r from-amber-500 to-indigo-600 hover:from-amber-600 hover:to-indigo-700 text-white rounded-lg shadow-sm transition-all active:scale-95"
                         title="Format prompt into signature Telugu Geeks script style"
                       >
                         {isFormattingGeeks ? (
                            <RefreshCw size={12} className="animate-spin" />
                         ) : (
                            <Terminal size={12} />
                         )}
                         <span>⚡ గీక్స్ ఫార్మాట్ (Telugu Geeks)</span>
                       </button>

                       {onNavigateToGeeks && (
                          <button
                            type="button"
                            onClick={onNavigateToGeeks}
                            className="text-[11px] text-indigo-600 hover:text-indigo-800 font-semibold underline underline-offset-2"
                          >
                            Open Studio →
                          </button>
                       )}
                    </div>
                 </div>

                 <textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder={`మీ టెక్స్ట్‌ని ఇక్కడ టైప్ చేయండి...\n\nExample:\n[Excited] హలో గీక్స్! [Curious] మీరు ఎప్పుడైనా గమనించారా... [Whispering] ఇది టాప్ సీక్రెట్ ట్రిక్!`}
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
                                <span className="font-telugu text-amber-400 text-[10px] bg-amber-900/40 px-2 py-0.5 rounded-full border border-amber-500/30">
                                    AI Voice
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