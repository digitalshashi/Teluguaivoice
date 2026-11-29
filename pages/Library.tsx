import React from 'react';
import { VoiceProfile } from '../types';
import { Trash2, Mic2 } from 'lucide-react';
import { TELUGU_LABELS } from '../constants';

interface LibraryProps {
  voices: VoiceProfile[];
  onDelete: (id: string) => void;
}

export const Library: React.FC<LibraryProps> = ({ voices, onDelete }) => {
  const customVoices = voices.filter(v => v.source === 'Custom');

  return (
    <div className="max-w-4xl mx-auto pb-12">
      <header className="mb-8 flex justify-between items-end">
        <div>
            <h1 className="text-3xl font-bold font-telugu text-slate-900 mb-2">
                {TELUGU_LABELS.navLibrary}
            </h1>
            <p className="text-slate-500">Manage your cloned voices and presets.</p>
        </div>
      </header>

      {customVoices.length === 0 ? (
        <div className="text-center py-20 bg-slate-100 rounded-2xl border-2 border-dashed border-slate-300">
            <div className="w-16 h-16 bg-slate-200 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-400">
                <Mic2 size={32} />
            </div>
            <h3 className="text-lg font-bold text-slate-700 mb-1">No Custom Voices Yet</h3>
            <p className="text-slate-500">Go to the "Clone" tab to create your first voice.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {customVoices.map(voice => (
                <div key={voice.id} className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 hover:shadow-md transition-shadow">
                    <div className="flex justify-between items-start mb-3">
                        <div className="w-10 h-10 bg-indigo-100 rounded-full flex items-center justify-center text-indigo-600 font-bold text-lg">
                            {voice.name.charAt(0)}
                        </div>
                        <button 
                            onClick={() => onDelete(voice.id)}
                            className="text-slate-300 hover:text-red-500 transition-colors p-1"
                            title="Delete Voice"
                        >
                            <Trash2 size={18} />
                        </button>
                    </div>
                    <h3 className="font-bold text-slate-800 text-lg mb-1">{voice.name}</h3>
                    <p className="text-xs text-slate-500 mb-3 line-clamp-2">{voice.description}</p>
                    <div className="flex gap-2">
                        <span className="text-[10px] uppercase tracking-wider font-bold bg-amber-50 text-amber-700 px-2 py-1 rounded-md">
                            Custom
                        </span>
                        <span className="text-[10px] uppercase tracking-wider font-bold bg-slate-50 text-slate-600 px-2 py-1 rounded-md">
                            {voice.createdAt ? new Date(voice.createdAt).toLocaleDateString() : 'N/A'}
                        </span>
                    </div>
                </div>
            ))}
        </div>
      )}
    </div>
  );
};