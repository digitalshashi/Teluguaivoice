import React, { useState, useRef } from 'react';
import {
  Search,
  Plus,
  Play,
  Square,
  Trash2,
  RefreshCw,
  Radio,
  ArrowRight,
  Fingerprint,
  Wand2,
  Volume2,
  Cloud,
  Copy,
  Check,
} from 'lucide-react';
import { VoiceProfile } from '../types';
import { getVoiceUniqueId } from '../constants';
import { base64ToUint8Array } from '../services/audioUtils';

interface LibraryProps {
  voices: VoiceProfile[];
  isSyncingCloud?: boolean;
  onSyncCloud?: () => void;
  onDelete: (voice: VoiceProfile) => void;
  onUseVoice: (voiceId: string) => void;
  onTalkLive: (voiceId: string) => void;
  onCreateNew: () => void;
}

export const Library: React.FC<LibraryProps> = ({
  voices,
  isSyncingCloud,
  onSyncCloud,
  onDelete,
  onUseVoice,
  onTalkLive,
  onCreateNew,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'Cloned' | 'Designed' | 'Preset'>('all');
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [copiedVoiceId, setCopiedVoiceId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const handleCopyVoiceId = (voice: VoiceProfile) => {
    const uid = getVoiceUniqueId(voice);
    navigator.clipboard.writeText(uid);
    setCopiedVoiceId(voice.id);
    setTimeout(() => setCopiedVoiceId(null), 1800);
  };

  const stopPreview = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPlayingVoiceId(null);
  };

  const handleAudition = (voice: VoiceProfile) => {
    if (playingVoiceId === voice.id) {
      stopPreview();
      return;
    }
    stopPreview();

    if (voice.sampleAudioBase64) {
      try {
        const bytes = base64ToUint8Array(voice.sampleAudioBase64);
        const blob = new Blob([bytes.buffer as ArrayBuffer], {
          type: voice.sampleAudioMimeType || 'audio/wav',
        });
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audioRef.current = audio;
        setPlayingVoiceId(voice.id);
        audio.onended = () => {
          URL.revokeObjectURL(url);
          setPlayingVoiceId(null);
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          setPlayingVoiceId(null);
        };
        audio.play().catch(() => setPlayingVoiceId(null));
        return;
      } catch {
        // fall through to speechSynthesis
      }
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(
        `నమస్కారం! నేను ${voice.name}.`
      );
      const avail = window.speechSynthesis.getVoices();
      const teVoice =
        avail.find((v) => v.lang.startsWith('te')) ||
        avail.find((v) => v.lang.includes('IN'));
      if (teVoice) utter.voice = teVoice;
      utter.pitch = voice.gender === 'Female' ? 1.15 : 0.95;
      utter.onstart = () => setPlayingVoiceId(voice.id);
      utter.onend = () => setPlayingVoiceId(null);
      utter.onerror = () => setPlayingVoiceId(null);
      window.speechSynthesis.speak(utter);
    }
  };

  const filtered = voices.filter((v) => {
    if (filter !== 'all') {
      if (filter === 'Cloned' && v.source !== 'Cloned' && v.source !== 'Custom') {
        return false;
      }
      if (filter === 'Designed' && v.source !== 'Designed') return false;
      if (filter === 'Preset' && v.source !== 'Preset') return false;
    }
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      v.name.toLowerCase().includes(q) ||
      v.accent.toLowerCase().includes(q) ||
      v.description.toLowerCase().includes(q) ||
      v.gender.toLowerCase().includes(q) ||
      getVoiceUniqueId(v).toLowerCase().includes(q)
    );
  });

  const customCount = voices.filter((v) => v.source !== 'Preset').length;

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-16 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-zinc-950">
            My Voices &amp; Studio Catalog
          </h2>
          <p className="text-xs text-zinc-500 mt-1">
            {voices.length} voices ready to use · {customCount} cloned &amp; designed voices synced with Gemini
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onSyncCloud && (
            <button
              type="button"
              onClick={onSyncCloud}
              disabled={isSyncingCloud}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-zinc-50 border border-zinc-200 text-xs font-semibold text-zinc-700 transition-colors"
            >
              <RefreshCw
                size={13}
                className={isSyncingCloud ? 'animate-spin' : ''}
              />
              <span>Sync Cloud</span>
            </button>
          )}
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-zinc-950 hover:bg-zinc-800 text-xs font-semibold text-white transition-colors shadow-sm"
          >
            <Plus size={14} />
            <span>Add a new voice</span>
          </button>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            size={14}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by voice name, accent, or unique Voice ID..."
            className="w-full pl-9 pr-4 py-2 text-xs bg-white border border-zinc-200 rounded-full outline-none focus:border-zinc-900"
          />
        </div>

        <div className="inline-flex p-1 bg-zinc-100/90 border border-zinc-200/80 rounded-full self-start">
          {(['all', 'Cloned', 'Designed', 'Preset'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3.5 py-1 rounded-full text-xs font-semibold transition-all ${
                filter === tab
                  ? 'bg-white text-zinc-950 shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              {tab === 'all' ? 'All' : tab}
            </button>
          ))}
        </div>
      </div>

      {/* Voices Grid */}
      {filtered.length === 0 ? (
        <div className="text-center py-16 bg-white border border-dashed border-zinc-300 rounded-2xl">
          <Volume2 size={28} className="mx-auto text-zinc-300 mb-3" />
          <p className="text-sm font-semibold text-zinc-800">No voices match your filter</p>
          <p className="text-xs text-zinc-500 mt-1">
            Try clearing your search or clone a new voice in Voice Lab.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* ElevenLabs-style Quick Create Voice Tile */}
          <button
            type="button"
            onClick={onCreateNew}
            className="bg-white border border-dashed border-zinc-300 hover:border-zinc-900 hover:bg-zinc-50/70 rounded-2xl p-5 flex flex-col items-center justify-center text-center gap-2.5 min-h-[192px] transition-all group"
          >
            <div className="w-10 h-10 rounded-full bg-zinc-100 group-hover:bg-zinc-950 group-hover:text-white text-zinc-700 flex items-center justify-center transition-colors">
              <Plus size={18} />
            </div>
            <div>
              <p className="text-sm font-semibold text-zinc-950">Add Generative or Cloned Voice</p>
              <p className="text-xs text-zinc-500 mt-0.5 max-w-[220px]">
                Clone your own voice or design a new Telugu/English voice from text
              </p>
            </div>
          </button>

          {filtered.map((voice) => {
            const isPlaying = playingVoiceId === voice.id;
            const isCustom = voice.source !== 'Preset';
            return (
              <div
                key={voice.id}
                className="bg-white border border-zinc-200/90 hover:border-zinc-300 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-all shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:shadow-md"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-full shrink-0 flex items-center justify-center text-white font-bold text-sm shadow-inner"
                        style={{
                          background: `radial-gradient(circle at 30% 30%, ${
                            voice.accentColor || '#6366f1'
                          }, #18181b)`,
                        }}
                      >
                        {voice.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-zinc-950 truncate">
                          {voice.name}
                        </h3>
                        <p className="text-[11px] text-zinc-500">
                          {voice.gender} · {voice.accent}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleAudition(voice)}
                        className={`w-8 h-8 rounded-full flex items-center justify-center border transition-colors ${
                          isPlaying
                            ? 'bg-zinc-950 text-white border-zinc-950'
                            : 'bg-zinc-50 hover:bg-zinc-100 text-zinc-700 border-zinc-200'
                        }`}
                        title={isPlaying ? 'Stop preview' : 'Preview voice'}
                      >
                        {isPlaying ? (
                          <Square size={11} fill="currentColor" />
                        ) : (
                          <Play size={12} fill="currentColor" className="ml-0.5" />
                        )}
                      </button>
                      {isCustom && (
                        <button
                          type="button"
                          onClick={() => onDelete(voice)}
                          className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                          title="Delete voice"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-zinc-600 line-clamp-2 leading-relaxed">
                    {voice.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {voice.source === 'Cloned' || voice.source === 'Custom' ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <Fingerprint size={10} />
                        <span>Cloned</span>
                      </span>
                    ) : voice.source === 'Designed' ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-violet-50 text-violet-700 border border-violet-200">
                        <Wand2 size={10} />
                        <span>Designed</span>
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600">
                        Preset · {voice.geminiMapping}
                      </span>
                    )}

                    {voice.geminiVoiceId && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-50 text-zinc-500 border border-zinc-200">
                        <Cloud size={9} />
                        <span>Cloud ID</span>
                      </span>
                    )}
                  </div>

                  {/* Unique Voice Clone / MCP ID Row */}
                  <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-50 border border-zinc-200/80">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 shrink-0">
                      ID
                    </span>
                    <code
                      className="flex-1 text-[11px] font-mono text-zinc-700 truncate"
                      title={getVoiceUniqueId(voice)}
                    >
                      {getVoiceUniqueId(voice)}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopyVoiceId(voice)}
                      className="px-2 py-0.5 rounded-md bg-white hover:bg-zinc-100 border border-zinc-200 text-[10px] font-semibold text-zinc-800 inline-flex items-center gap-1 shrink-0 transition-colors"
                      title="Copy unique Voice ID for MCP or Studio"
                    >
                      {copiedVoiceId === voice.id ? (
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
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-zinc-100">
                  <button
                    type="button"
                    onClick={() => onUseVoice(voice.id)}
                    className="flex-1 py-2 px-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>Use Voice</span>
                    <ArrowRight size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onTalkLive(voice.id)}
                    className="py-2 px-3 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-zinc-700 text-xs font-semibold flex items-center justify-center gap-1 transition-colors"
                    title="Open in Gemini Live"
                  >
                    <Radio size={12} className="text-emerald-600" />
                    <span>Live</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};