import React, { useState, useEffect, useCallback } from 'react';
import { PRESET_VOICES } from './constants';
import { VoiceProfile } from './types';
import { Generator } from './pages/Generator';
import { VoiceCloning } from './pages/VoiceCloning';
import { Library } from './pages/Library';
import { TeluguGeeksStudio } from './pages/TeluguGeeksStudio';
import { LiveStudio } from './pages/LiveStudio';
import { McpConnect } from './pages/McpConnect';
import {
  fetchCloudVoices,
  deleteCloudVoice,
  fetchServerHealth,
  ServerHealthInfo,
} from './services/geminiService';
import {
  AudioLines,
  Radio,
  Fingerprint,
  Mic2,
  Terminal,
  Menu,
  X,
  Plug,
  Plus,
  Sparkles,
} from 'lucide-react';

type StudioView = 'speech' | 'live' | 'voicelab' | 'library' | 'geeks' | 'mcp';

const STORAGE_KEY = 'telugu_studio_custom_voices_v3';

function loadLocalCustomVoices(): VoiceProfile[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalCustomVoices(voices: VoiceProfile[]) {
  try {
    const lightweight = voices
      .filter((v) => v.source !== 'Preset')
      .map((v) => ({
        ...v,
        inlineSampleWavBase64: undefined,
        inlineConsentWavBase64: undefined,
        sampleAudioBase64:
          v.sampleAudioBase64 && v.sampleAudioBase64.length < 350000
            ? v.sampleAudioBase64
            : undefined,
      }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lightweight));
  } catch {
    // ignore storage quota issues
  }
}

const VIEW_TITLES: Record<StudioView, { title: string; subtitle: string }> = {
  speech: {
    title: 'Text to Speech',
    subtitle: 'Plain-text studio synthesis',
  },
  voicelab: {
    title: 'Voice Lab',
    subtitle: 'Clone & design custom voices',
  },
  library: {
    title: 'Voices',
    subtitle: 'All studio, cloned & designed voices',
  },
  live: {
    title: 'Conversational AI',
    subtitle: 'Real-time Gemini Live voice',
  },
  geeks: {
    title: 'Telugu Geeks Script',
    subtitle: 'Tech video & podcast formatter',
  },
  mcp: {
    title: 'MCP Connections',
    subtitle: 'ChatGPT & Google Cloud Gemini VPC endpoint',
  },
};

export default function App() {
  const [currentView, setCurrentView] = useState<StudioView>('speech');
  const [voices, setVoices] = useState<VoiceProfile[]>(() => [
    ...loadLocalCustomVoices(),
    ...PRESET_VOICES,
  ]);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [prefilledText, setPrefilledText] = useState('');
  const [activeVoiceId, setActiveVoiceId] = useState<string>(
    () => loadLocalCustomVoices()[0]?.id || PRESET_VOICES[0].id
  );
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [serverHealth, setServerHealth] = useState<ServerHealthInfo | null>(null);

  const syncCloudVoices = useCallback(async () => {
    setIsSyncingCloud(true);
    try {
      const cloudVoices = await fetchCloudVoices();
      if (cloudVoices.length > 0) {
        setVoices((prev) => {
          const existingIds = new Set(cloudVoices.map((cv) => cv.id));
          const remaining = prev.filter(
            (v) => v.source === 'Preset' || !existingIds.has(v.id)
          );
          const merged = [...cloudVoices, ...remaining];
          saveLocalCustomVoices(merged);
          return merged;
        });
      }
    } catch {
      // keep existing voices
    } finally {
      setIsSyncingCloud(false);
    }
  }, []);

  useEffect(() => {
    fetchServerHealth().then((info) => {
      if (info) setServerHealth(info);
    });
    syncCloudVoices();
  }, [syncCloudVoices]);

  const handleVoiceCreated = (
    newVoice: VoiceProfile,
    navigateTo?: 'speech' | 'live' | 'library'
  ) => {
    setVoices((prev) => {
      const updated = [newVoice, ...prev.filter((v) => v.id !== newVoice.id)];
      saveLocalCustomVoices(updated);
      return updated;
    });
    setActiveVoiceId(newVoice.id);
    if (navigateTo) {
      setCurrentView(navigateTo);
    }
  };

  const handleDeleteVoice = async (voice: VoiceProfile) => {
    if (voice.geminiVoiceId) {
      try {
        await deleteCloudVoice(voice.geminiVoiceId);
      } catch (err) {
        console.warn('Cloud delete warning:', err);
      }
    }
    setVoices((prev) => {
      const updated = prev.filter((v) => v.id !== voice.id);
      saveLocalCustomVoices(updated);
      return updated;
    });
  };

  const handleLog = (voiceId: string, text: string) => {
    console.log(
      `[Studio] Voice: ${voiceId}, Chars: ${text.length}, Time: ${new Date().toISOString()}`
    );
  };

  const handleSendToGenerator = (text: string, voiceId?: string) => {
    setPrefilledText(text);
    if (voiceId) setActiveVoiceId(voiceId);
    setCurrentView('speech');
  };

  const customVoiceCount = voices.filter((v) => v.source !== 'Preset').length;
  const currentMeta = VIEW_TITLES[currentView];

  const NavItem = ({
    view,
    label,
    icon: Icon,
    badge,
    count,
  }: {
    view: StudioView;
    label: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
    badge?: string;
    count?: number;
  }) => {
    const active = currentView === view;
    return (
      <button
        type="button"
        onClick={() => {
          setCurrentView(view);
          setIsMobileMenuOpen(false);
        }}
        className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium transition-all ${
          active
            ? 'bg-zinc-900/[0.06] text-zinc-950 font-semibold'
            : 'text-zinc-600 hover:bg-zinc-900/[0.035] hover:text-zinc-950'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Icon
            size={16}
            className={active ? 'text-zinc-950 shrink-0' : 'text-zinc-400 shrink-0'}
          />
          <span className="truncate">{label}</span>
        </span>
        {badge ? (
          <span
            className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-md ${
              active
                ? 'bg-zinc-950 text-white'
                : 'bg-zinc-100 text-zinc-600 border border-zinc-200/80'
            }`}
          >
            {badge}
          </span>
        ) : typeof count === 'number' ? (
          <span className="text-[11px] font-mono text-zinc-400">{count}</span>
        ) : null}
      </button>
    );
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* ElevenLabs-style Minimal Brand Mark */}
      <div className="h-14 px-4 flex items-center gap-2.5 border-b border-zinc-200/70 shrink-0">
        <div className="w-7 h-7 rounded-md bg-zinc-950 text-white flex items-center justify-center gap-[2.5px] shrink-0">
          <span className="w-[2.5px] h-3.5 bg-white rounded-full" />
          <span className="w-[2.5px] h-3.5 bg-white rounded-full" />
        </div>
        <div className="min-w-0">
          <p className="text-[13px] font-bold tracking-tight text-zinc-950 truncate leading-none">
            Telugu Voice Studio
          </p>
          <p className="text-[10px] text-zinc-400 mt-0.5 font-medium truncate">
            AI Audio Platform
          </p>
        </div>
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 px-3 py-4 space-y-6 overflow-y-auto">
        <div className="space-y-0.5">
          <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
            Create
          </p>
          <NavItem view="speech" label="Text to Speech" icon={AudioLines} />
          <NavItem
            view="library"
            label="Voices"
            icon={Mic2}
            count={voices.length}
          />
          <NavItem
            view="voicelab"
            label="Voice Cloning"
            icon={Fingerprint}
            badge="LAB"
          />
          <NavItem
            view="live"
            label="Conversational AI"
            icon={Radio}
            badge="LIVE"
          />
        </div>

        <div className="space-y-0.5">
          <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
            Studio Tools
          </p>
          <NavItem view="geeks" label="Telugu Geeks Script" icon={Terminal} />
          <NavItem view="mcp" label="MCP Connections" icon={Plug} badge="MCP" />
        </div>
      </nav>

      {/* Bottom Workspace Card */}
      <div className="p-3 border-t border-zinc-200/70 space-y-2.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            setCurrentView('voicelab');
            setIsMobileMenuOpen(false);
          }}
          className="w-full py-2 px-3 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
        >
          <Plus size={14} />
          <span>Create or Clone Voice</span>
        </button>

        <div className="px-2.5 py-2 rounded-lg bg-white border border-zinc-200/80 flex items-center justify-between text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-zinc-600 font-medium">
            <Sparkles size={12} className="text-zinc-900" />
            <span>{customVoiceCount} custom · {voices.length} total</span>
          </span>
          <span
            className={`w-2 h-2 rounded-full ${
              serverHealth?.hasApiKey !== false ? 'bg-emerald-500' : 'bg-amber-400'
            }`}
            title={
              serverHealth?.hasApiKey !== false
                ? 'Gemini Engine Ready'
                : 'Check GEMINI_API_KEY in Settings > Secrets'
            }
          />
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen h-[100dvh] flex bg-white text-zinc-950 overflow-hidden">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex w-[240px] flex-col bg-[#FBFBFC] border-r border-zinc-200/80 shrink-0 z-20">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer Overlay */}
      {isMobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-[1px]"
            onClick={() => setIsMobileMenuOpen(false)}
          />
          <div className="relative w-[264px] max-w-[82vw] bg-[#FBFBFC] h-full shadow-2xl border-r border-zinc-200 z-10 flex flex-col">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(false)}
              className="absolute top-3 right-3 p-2 rounded-lg text-zinc-500 hover:bg-zinc-200/60"
              aria-label="Close navigation"
            >
              <X size={18} />
            </button>
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top ElevenLabs-style Slim Studio Header */}
        <header className="h-14 px-4 sm:px-6 bg-white border-b border-zinc-200/80 flex items-center justify-between gap-3 shrink-0 z-10">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              className="md:hidden p-2 -ml-2 rounded-lg text-zinc-700 hover:bg-zinc-100"
              aria-label="Open menu"
            >
              <Menu size={19} />
            </button>
            <div className="flex items-baseline gap-2.5 min-w-0">
              <h1 className="text-[15px] font-semibold tracking-tight text-zinc-950 truncate">
                {currentMeta.title}
              </h1>
              <span className="hidden sm:inline text-xs text-zinc-400 truncate">
                {currentMeta.subtitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {currentView !== 'library' && (
              <button
                type="button"
                onClick={() => setCurrentView('library')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors"
              >
                <Mic2 size={13} className="text-zinc-500" />
                <span>Voices ({voices.length})</span>
              </button>
            )}
            {currentView !== 'voicelab' && (
              <button
                type="button"
                onClick={() => setCurrentView('voicelab')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-xs font-semibold text-white transition-colors"
              >
                <Plus size={13} />
                <span>Clone Voice</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Workspace Body */}
        <main
          className={`flex-1 min-h-0 ${
            currentView === 'speech'
              ? 'overflow-hidden flex flex-col'
              : 'overflow-y-auto px-4 sm:px-8 py-6 bg-[#FAFAFB]'
          }`}
        >
          {currentView === 'speech' && (
            <Generator
              voices={voices}
              onLog={handleLog}
              initialText={prefilledText}
              initialVoiceId={activeVoiceId}
              onNavigateToGeeks={() => setCurrentView('geeks')}
              onNavigateToClone={() => setCurrentView('voicelab')}
              onNavigateToLive={(id) => {
                setActiveVoiceId(id);
                setCurrentView('live');
              }}
            />
          )}
          {currentView === 'live' && (
            <LiveStudio voices={voices} initialVoiceId={activeVoiceId} />
          )}
          {currentView === 'voicelab' && (
            <VoiceCloning
              existingVoices={voices}
              onVoiceCreated={handleVoiceCreated}
            />
          )}
          {currentView === 'library' && (
            <Library
              voices={voices}
              isSyncingCloud={isSyncingCloud}
              onSyncCloud={syncCloudVoices}
              onDelete={handleDeleteVoice}
              onUseVoice={(id) => {
                setActiveVoiceId(id);
                setCurrentView('speech');
              }}
              onTalkLive={(id) => {
                setActiveVoiceId(id);
                setCurrentView('live');
              }}
              onCreateNew={() => setCurrentView('voicelab')}
            />
          )}
          {currentView === 'geeks' && (
            <TeluguGeeksStudio onSendToGenerator={handleSendToGenerator} />
          )}
          {currentView === 'mcp' && (
            <McpConnect voices={voices} onVoiceSyncNeeded={syncCloudVoices} />
          )}
        </main>
      </div>
    </div>
  );
}