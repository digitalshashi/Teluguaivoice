import React, { useState } from 'react';
import { 
  Sparkles, 
  Copy, 
  Check, 
  Send, 
  RefreshCw, 
  Terminal, 
  Volume2, 
  Cpu, 
  HelpCircle, 
  Lightbulb, 
  Flame, 
  Smartphone, 
  Bug, 
  Brain, 
  Zap, 
  FileCode,
  BookOpen
} from 'lucide-react';
import { 
  GEEK_STYLES, 
  GeekStyle, 
  EMOTION_TAGS, 
  SAMPLE_GEEK_PROMPTS, 
  generateTeluguGeeksScript 
} from '../services/teluguGeeksFormatter';

interface TeluguGeeksStudioProps {
  onSendToGenerator: (text: string, voiceId?: string) => void;
}

export const TeluguGeeksStudio: React.FC<TeluguGeeksStudioProps> = ({ onSendToGenerator }) => {
  const [promptInput, setPromptInput] = useState('');
  const [selectedStyle, setSelectedStyle] = useState<GeekStyle>('explainer');
  const [formattedScript, setFormattedScript] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showFormulaGuide, setShowFormulaGuide] = useState(true);

  const handleFormat = async () => {
    if (!promptInput.trim()) return;
    setIsProcessing(true);
    try {
      const result = await generateTeluguGeeksScript(promptInput, selectedStyle);
      setFormattedScript(result);
    } catch (e) {
      console.error("Format error:", e);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleInsertTag = (tag: string) => {
    setFormattedScript(prev => {
      if (!prev) return tag + ' ';
      return prev + ' ' + tag + ' ';
    });
  };

  const handleCopy = () => {
    if (!formattedScript) return;
    navigator.clipboard.writeText(formattedScript);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSendToVoiceStudio = () => {
    if (!formattedScript) return;
    // Send formatted script and target the Telugu Geeks voice preset
    onSendToGenerator(formattedScript, 'preset_m_tg_geeks');
  };

  // Estimate speech duration (roughly 130 words per minute for Telugu tech speech)
  const wordCount = formattedScript ? formattedScript.trim().split(/\s+/).length : 0;
  const estimatedSeconds = Math.max(5, Math.round((wordCount / 130) * 60));

  const getStyleIcon = (styleId: GeekStyle) => {
    switch (styleId) {
      case 'explainer': return <Brain size={18} />;
      case 'review': return <Smartphone size={18} />;
      case 'dev_life': return <Bug size={18} />;
      case 'news': return <Flame size={18} />;
      case 'quick_short': return <Zap size={18} />;
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 animate-fade-in pb-16">
      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-tr from-amber-500 to-indigo-600 text-white rounded-xl shadow-md">
              <Terminal size={24} />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-slate-900 font-telugu">
                తెలుగు గీక్స్ టెక్స్ట్ ఫార్మాటర్ (Telugu Geeks Format)
              </h1>
              <p className="text-slate-500 text-sm mt-0.5">
                Transform any prompt, idea, or English text into the signature high-energy Telugu Geeks audio script format.
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={() => setShowFormulaGuide(!showFormulaGuide)}
          className="flex items-center gap-2 text-xs font-semibold px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg transition-colors self-start md:self-auto border border-indigo-200"
        >
          <BookOpen size={16} />
          <span>{showFormulaGuide ? 'Hide Format Blueprint' : 'Show Format Blueprint'}</span>
        </button>
      </header>

      {/* Format Blueprint / Formula Card */}
      {showFormulaGuide && (
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 text-white border border-indigo-500/30 shadow-xl relative overflow-hidden">
          <div className="absolute right-0 top-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none"></div>
          
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded-full text-xs font-bold font-mono">
                THE TELUGU GEEKS FORMULA
              </span>
              <h2 className="text-lg font-bold">Standard Script Structure (ప్రమాణ ఫార్మాట్)</h2>
            </div>
            <span className="text-xs text-indigo-300 hidden sm:inline">Optimized for Gemini Audio Synthesis</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-6 gap-3 text-xs">
            <div className="bg-white/5 border border-white/10 rounded-xl p-3">
              <span className="inline-block px-1.5 py-0.5 bg-emerald-500/30 text-emerald-300 rounded font-mono font-bold mb-1.5">
                [Excited] 1. Hook
              </span>
              <p className="text-slate-300 font-telugu text-[11px] leading-relaxed">
                హలో గీక్స్ / టెక్ లవర్స్! హై-ఎనర్జీ ఇంట్రో తో ఆడియన్స్‌ని కట్టిపడేయడం.
              </p>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-xl p-3">
              <span className="inline-block px-1.5 py-0.5 bg-blue-500/30 text-blue-300 rounded font-mono font-bold mb-1.5">
                [Curious] 2. Curiosity
              </span>
              <p className="text-slate-300 font-telugu text-[11px] leading-relaxed">
                మీరు ఎప్పుడైనా గమనించారా? ఆసక్తి రేకెత్తించే ప్రశ్న లేదా సమస్య.
              </p>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-xl p-3">
              <span className="inline-block px-1.5 py-0.5 bg-indigo-500/30 text-indigo-300 rounded font-mono font-bold mb-1.5">
                [Authoritative] 3. Breakdown
              </span>
              <p className="text-slate-300 font-telugu text-[11px] leading-relaxed">
                టెక్నికల్ కాన్సెప్ట్ డీకోడింగ్ (క్లౌడ్, మెమరీ, డెప్లాయ్‌మెంట్ లాంటి టర్మ్స్).
              </p>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-xl p-3">
              <span className="inline-block px-1.5 py-0.5 bg-amber-500/30 text-amber-300 rounded font-mono font-bold mb-1.5">
                [Laughing] 4. Analogy
              </span>
              <p className="text-slate-300 font-telugu text-[11px] leading-relaxed">
                హైదరాబాద్ బిర్యానీ లేదా టాలీవుడ్ రిలేటబుల్ టెక్ పోలిక / మీమ్.
              </p>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-xl p-3">
              <span className="inline-block px-1.5 py-0.5 bg-purple-500/30 text-purple-300 rounded font-mono font-bold mb-1.5">
                [Whispering] 5. Secret Hack
              </span>
              <p className="text-slate-300 font-telugu text-[11px] leading-relaxed">
                డెవలపర్స్ ఎవరూ చెప్పని ఇన్‌సైడర్ ప్రో-టిప్ లేదా హెచ్చరిక.
              </p>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-xl p-3">
              <span className="inline-block px-1.5 py-0.5 bg-rose-500/30 text-rose-300 rounded font-mono font-bold mb-1.5">
                [Excited] 6. Outro
              </span>
              <p className="text-slate-300 font-telugu text-[11px] leading-relaxed">
                కామెంట్స్ డ్రాప్ చేయండి & తెలుగు గీక్స్ కి సబ్‌స్క్రైబ్ చేసుకోండి!
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Main Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Column: Input & Style Selector */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">
                Whatever You Give in the Prompt (మీ ప్రాంప్ట్):
              </label>
              <p className="text-xs text-slate-500 mb-3">
                Type any topic, query, bug, tech news, or question in English, Telugu, or Tanglish:
              </p>
              <textarea
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                placeholder="ఉదాహరణ:
- Explain Docker vs Virtual Machine
- Why code crashes in production
- iPhone 16 Pro vs S24 Ultra review
- AI will replace software engineers?
- Git merge conflicts solution"
                rows={4}
                className="w-full p-3.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-slate-800 font-telugu text-sm leading-relaxed resize-none"
              />
            </div>

            {/* Quick Sample Prompts */}
            <div>
              <span className="text-xs font-semibold text-slate-500 flex items-center gap-1.5 mb-2">
                <Lightbulb size={14} className="text-amber-500" />
                Quick Prompt Samples (క్లిక్ చేసి ట్రై చేయండి):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {SAMPLE_GEEK_PROMPTS.map((sample, idx) => (
                  <button
                    key={idx}
                    onClick={() => setPromptInput(sample)}
                    className="text-[11px] px-2.5 py-1 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 rounded-lg text-slate-600 transition-colors text-left border border-slate-200/60"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>

            {/* Style Selector */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Select Telugu Geeks Format Style:
              </label>
              <div className="space-y-2">
                {GEEK_STYLES.map((style) => (
                  <button
                    key={style.id}
                    onClick={() => setSelectedStyle(style.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-3
                      ${selectedStyle === style.id
                        ? 'border-indigo-600 bg-indigo-50/80 shadow-sm ring-1 ring-indigo-500'
                        : 'border-slate-200 hover:border-indigo-200 hover:bg-slate-50'
                      }`}
                  >
                    <div className={`p-2 rounded-lg mt-0.5 ${selectedStyle === style.id ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                      {getStyleIcon(style.id)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900 font-telugu">
                          {style.nameTelugu}
                        </span>
                        <span className="text-[10px] text-indigo-600 font-medium">
                          {style.name}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                        {style.description}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Transform Button */}
            <button
              onClick={handleFormat}
              disabled={isProcessing || !promptInput.trim()}
              className="w-full py-3.5 px-4 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:opacity-50 text-white font-bold rounded-xl shadow-lg shadow-indigo-200 flex items-center justify-center gap-2 transition-all active:scale-[0.99]"
            >
              {isProcessing ? (
                <>
                  <RefreshCw size={18} className="animate-spin" />
                  <span className="font-telugu">తెలుగు గీక్స్ ఫార్మాట్ లోకి మారుస్తోంది...</span>
                </>
              ) : (
                <>
                  <Sparkles size={18} />
                  <span className="font-telugu">⚡ ఫార్మాట్ చేయండి (Format for Telugu Geeks)</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right Column: Formatted Output & Speech Studio Bridge */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col h-full">
            
            {/* Output Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                <span className="text-sm font-bold text-slate-800">Telugu Geeks Formatted Script</span>
              </div>

              <div className="flex items-center gap-2">
                {wordCount > 0 && (
                  <span className="text-xs font-mono text-slate-400 bg-slate-100 px-2 py-1 rounded-md">
                    ~{estimatedSeconds}s | {wordCount} words
                  </span>
                )}
                {formattedScript && (
                  <button
                    onClick={handleCopy}
                    className="flex items-center gap-1 text-xs font-medium px-2.5 py-1 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                  >
                    {copied ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
                    <span>{copied ? 'Copied!' : 'Copy'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Quick Speech Modulator Tags palette */}
            <div className="mb-3">
              <span className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                Insert Voice Inflection Tags (క్లిక్ చేసి టోన్ ట్యాగ్ జోడించండి):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {EMOTION_TAGS.map((t, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleInsertTag(t.tag)}
                    className={`text-[11px] font-mono font-medium px-2 py-0.5 rounded-md border transition-all hover:scale-105 ${t.color}`}
                    title="Click to insert at end of script"
                  >
                    {t.tag}
                  </button>
                ))}
              </div>
            </div>

            {/* Script Text Area */}
            <div className="flex-1 relative">
              <textarea
                value={formattedScript}
                onChange={(e) => setFormattedScript(e.target.value)}
                placeholder="మీ ప్రాంప్ట్ ఇచ్చిన తర్వాత, 'ఫార్మాట్ చేయండి' బటన్ నొక్కండి. ఇక్కడ తెలుగు గీక్స్ సిగ్నేచర్ ఆడియో స్క్రిప్ట్ సిద్ధమవుతుంది..."
                rows={12}
                className="w-full h-80 p-4 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white outline-none text-slate-800 font-telugu text-base leading-relaxed resize-none shadow-inner"
              />
            </div>

            {/* Action Buttons */}
            <div className="pt-4 border-t border-slate-100 mt-4 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Volume2 size={16} className="text-indigo-600" />
                <span>Voice Preset: <strong>Telugu Geeks (Zephyr)</strong></span>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  onClick={handleSendToVoiceStudio}
                  disabled={!formattedScript.trim()}
                  className="w-full sm:w-auto px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold rounded-xl shadow-md flex items-center justify-center gap-2 transition-all text-sm font-telugu"
                >
                  <Send size={16} />
                  <span>వాయిస్ స్టూడియోలో రన్ చేయండి (Synthesize Speech)</span>
                </button>
              </div>
            </div>

          </div>
        </div>

      </div>

      {/* Format Specification & Tips Footer */}
      <section className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
        <h3 className="text-base font-bold text-slate-900 mb-3 flex items-center gap-2">
          <FileCode size={18} className="text-indigo-600" />
          Telugu Geeks Text Format Rules & Synthesis Secrets
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
            <h4 className="font-bold text-slate-800 mb-1">1. Bracketed Tags [Tone]</h4>
            <p>
              Always enclose emotion cues in square brackets (e.g., <code className="bg-indigo-100 text-indigo-800 px-1 py-0.5 rounded font-mono">[Excited]</code>, <code className="bg-purple-100 text-purple-800 px-1 py-0.5 rounded font-mono">[Whispering]</code>). Gemini TTS automatically shifts vocal pitch and pacing when Dynamic Emotion is enabled.
            </p>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
            <h4 className="font-bold text-slate-800 mb-1">2. Telugu-English Harmony</h4>
            <p>
              Technical terms like <em>API, Cloud, RAM, Docker, Framework</em> should remain in clear English or standard Telugu transliteration (e.g., సర్వర్, ప్రాసెసర్) so the delivery sounds natural like an actual Hyderabad tech YouTuber.
            </p>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
            <h4 className="font-bold text-slate-800 mb-1">3. Hyderabadi Tech Slang</h4>
            <p>
              Infuse signature colloquial phrases like "అసలు సీన్ ఏంటంటే", "ఒక్క నిమిషం ఆగండి బాస్", "మసాలా బిర్యానీ లాంటి కోడ్" to give it that authentic Telugu Geeks charm.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
