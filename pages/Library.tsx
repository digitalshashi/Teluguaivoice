import React, { useState } from 'react';
import { VoiceProfile } from '../types';
import { Trash2, Mic2, Sparkles, Volume2, ArrowRight, UserCheck, ShieldCheck } from 'lucide-react';
import { TELUGU_LABELS } from '../constants';

interface LibraryProps {
  voices: VoiceProfile[];
  onDelete: (id: string) => void;
  onSelectVoice?: (id: string) => void;
}

export const Library: React.FC<LibraryProps> = ({ voices, onDelete, onSelectVoice }) => {
  const customVoices = voices.filter(v => v.source === 'Custom');
  const [playingId, setPlayingId] = useState<string | null>(null);

  const handlePlaySample = (voice: VoiceProfile) => {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(`నమస్కారం! నేను ${voice.name}. ఇది నా క్లోన్ చేసిన తెలుగు వాయిస్.`);
        const availVoices = window.speechSynthesis.getVoices();
        const teVoice = availVoices.find(v => v.lang === 'te-IN' || v.lang.startsWith('te')) ||
                        availVoices.find(v => v.lang === 'hi-IN' || v.lang.startsWith('hi')) ||
                        availVoices.find(v => v.lang.includes('IN'));
        if (teVoice) utterance.voice = teVoice;
        utterance.rate = 1.0;
        utterance.pitch = voice.gender === 'Female' ? 1.2 : 0.95;
        
        utterance.onstart = () => setPlayingId(voice.id);
        utterance.onend = () => setPlayingId(null);
        utterance.onerror = () => setPlayingId(null);

        window.speechSynthesis.speak(utterance);
      }
    } catch {}
  };

  return (
    <div className="max-w-4xl mx-auto pb-12">
      <header className="mb-8 flex justify-between items-end">
        <div>
            <h1 className="text-3xl font-bold font-telugu text-slate-900 mb-2">
                {TELUGU_LABELS.navLibrary}
            </h1>
            <p className="text-slate-500 text-sm">
              Manage your authenticated cloned voice profiles and Gemini 3.8 Voice Design personas.
            </p>
        </div>
      </header>

      {customVoices.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-3xl border-2 border-dashed border-slate-200 p-8 shadow-sm">
            <div className="w-16 h-16 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center mx-auto mb-4">
                <Mic2 size={30} />
            </div>
            <h3 className="text-xl font-bold text-slate-800 mb-2 font-telugu">ఇంకా క్లోన్ చేసిన వాయిస్‌లు లేవు</h3>
            <p className="text-slate-500 text-sm max-w-sm mx-auto mb-6">
              Anybody can clone their voice by identifying themselves in the Voice Cloning tab.
            </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {customVoices.map(voice => (
                <div key={voice.id} className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 hover:shadow-md transition-all flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-start mb-3">
                          <div className="w-11 h-11 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl flex items-center justify-center text-white font-bold text-lg shadow-md shadow-indigo-100">
                              {voice.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handlePlaySample(voice)}
                              className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                                playingId === voice.id
                                  ? 'bg-indigo-600 text-white border-indigo-600'
                                  : 'text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 border-slate-200'
                              }`}
                              title="Listen to voice sample"
                            >
                              <Volume2 size={16} />
                            </button>
                            <button 
                                onClick={() => onDelete(voice.id)}
                                className="text-slate-400 hover:text-red-600 hover:bg-red-50 p-2 rounded-xl transition-colors border border-slate-200 cursor-pointer"
                                title="Delete Voice"
                            >
                                <Trash2 size={16} />
                            </button>
                          </div>
                      </div>

                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-bold text-slate-900 text-lg">{voice.name}</h3>
                        <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full border border-emerald-300">
                          CLONED
                        </span>
                      </div>

                      {voice.ownerName && (
                        <div className="flex items-center gap-1.5 text-xs text-indigo-700 font-semibold mb-2">
                          <UserCheck size={14} className="text-emerald-600" />
                          <span>Owner: {voice.ownerName}</span>
                          {voice.identificationId && (
                            <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-mono ml-auto">
                              {voice.identificationId}
                            </span>
                          )}
                        </div>
                      )}

                      <p className="text-xs text-slate-500 mb-4 line-clamp-2 leading-relaxed">
                        {voice.description || 'Custom authenticated Telugu cloned voice persona.'}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                        <div className="flex gap-1.5">
                            <span className="text-[10px] uppercase tracking-wider font-bold bg-indigo-50 text-indigo-700 px-2 py-1 rounded-md">
                                {voice.accent}
                            </span>
                            <span className="text-[10px] uppercase tracking-wider font-bold bg-slate-100 text-slate-600 px-2 py-1 rounded-md">
                                {voice.gender}
                            </span>
                        </div>

                        {onSelectVoice && (
                          <button
                            type="button"
                            onClick={() => onSelectVoice(voice.id)}
                            className="flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-xl transition-colors cursor-pointer"
                          >
                            <span>Use in Studio</span>
                            <ArrowRight size={13} />
                          </button>
                        )}
                    </div>
                </div>
            ))}
        </div>
      )}
    </div>
  );
};
