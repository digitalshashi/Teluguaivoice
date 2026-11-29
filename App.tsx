import React, { useState } from 'react';
import { PRESET_VOICES, TELUGU_LABELS } from './constants';
import { VoiceProfile } from './types';
import { Generator } from './pages/Generator';
import { VoiceCloning } from './pages/VoiceCloning';
import { Library } from './pages/Library';
import { TeluguGeeksStudio } from './pages/TeluguGeeksStudio';
import { Mic2, LayoutGrid, Library as LibraryIcon, Menu, X, Terminal, Sparkles } from 'lucide-react';

export default function App() {
  const [currentView, setCurrentView] = useState<'home' | 'geeks' | 'clone' | 'library'>('home');
  const [voices, setVoices] = useState<VoiceProfile[]>(PRESET_VOICES);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [prefilledText, setPrefilledText] = useState('');
  const [prefilledVoiceId, setPrefilledVoiceId] = useState('');

  const handleVoiceCreated = (newVoice: VoiceProfile) => {
    setVoices(prev => [newVoice, ...prev]);
    setCurrentView('library');
  };

  const handleDeleteVoice = (id: string) => {
    if (confirm("Are you sure you want to delete this voice?")) {
        setVoices(prev => prev.filter(v => v.id !== id));
    }
  };

  const handleLog = (voiceId: string, text: string) => {
    console.log(`[Audit Log] User generated audio. Voice: ${voiceId}, Text: "${text}", Time: ${new Date().toISOString()}`);
  };

  const handleSendToGenerator = (text: string, voiceId?: string) => {
    setPrefilledText(text);
    if (voiceId) {
      setPrefilledVoiceId(voiceId);
    }
    setCurrentView('home');
  };

  const NavItem = ({ view, label, icon: Icon, badge }: { view: 'home' | 'geeks' | 'clone' | 'library', label: string, icon: any, badge?: string }) => (
    <button
        onClick={() => {
            setCurrentView(view);
            setIsMobileMenuOpen(false);
        }}
        className={`flex items-center justify-between px-4 py-3 rounded-xl transition-all w-full text-left
            ${currentView === view 
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-200' 
                : 'text-slate-600 hover:bg-slate-100'}`}
    >
        <div className="flex items-center gap-3">
          <Icon size={20} />
          <span className="font-medium font-telugu text-sm">{label}</span>
        </div>
        {badge && (
          <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-bold ${currentView === view ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'}`}>
            {badge}
          </span>
        )}
    </button>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Sidebar - Desktop */}
      <aside className="hidden md:flex w-72 flex-col bg-white border-r border-slate-200 p-6 fixed h-full z-10">
        <div className="mb-8 flex items-center gap-3 text-indigo-700">
            <div className="p-2 bg-indigo-100 rounded-lg">
                <Mic2 size={24} />
            </div>
            <div>
                <h1 className="font-bold text-lg leading-tight font-telugu">{TELUGU_LABELS.appTitle}</h1>
                <p className="text-xs text-indigo-400 font-medium">VOICE STUDIO</p>
            </div>
        </div>
        
        <nav className="space-y-1.5 flex-1">
            <NavItem view="home" label={TELUGU_LABELS.navHome} icon={LayoutGrid} />
            <NavItem view="geeks" label={TELUGU_LABELS.navGeeks} icon={Terminal} badge="NEW" />
            <NavItem view="clone" label={TELUGU_LABELS.navClone} icon={Mic2} />
            <NavItem view="library" label={TELUGU_LABELS.navLibrary} icon={LibraryIcon} />
        </nav>

        <div className="mt-auto pt-6 border-t border-slate-100">
            <div className="bg-slate-900 rounded-xl p-4 text-white">
                <p className="text-xs text-slate-400 mb-1">PLAN</p>
                <div className="flex justify-between items-end">
                    <span className="font-bold text-lg">Free Tier</span>
                    <button className="text-xs bg-indigo-500 hover:bg-indigo-400 px-2 py-1 rounded transition-colors">
                        Upgrade
                    </button>
                </div>
                <div className="w-full bg-slate-700 h-1.5 rounded-full mt-3 overflow-hidden">
                    <div className="w-[30%] bg-green-400 h-full"></div>
                </div>
                <p className="text-[10px] text-slate-400 mt-2 text-right">12/40 mins used</p>
            </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="md:hidden fixed top-0 w-full bg-white z-20 border-b border-slate-200 p-4 flex justify-between items-center">
        <h1 className="font-bold text-indigo-700 font-telugu">{TELUGU_LABELS.appTitle}</h1>
        <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} className="p-2 text-slate-600">
            {isMobileMenuOpen ? <X /> : <Menu />}
        </button>
      </div>

      {/* Mobile Menu */}
      {isMobileMenuOpen && (
        <div className="md:hidden fixed inset-0 bg-white z-10 pt-20 px-6">
            <nav className="space-y-3">
                <NavItem view="home" label={TELUGU_LABELS.navHome} icon={LayoutGrid} />
                <NavItem view="geeks" label={TELUGU_LABELS.navGeeks} icon={Terminal} badge="NEW" />
                <NavItem view="clone" label={TELUGU_LABELS.navClone} icon={Mic2} />
                <NavItem view="library" label={TELUGU_LABELS.navLibrary} icon={LibraryIcon} />
            </nav>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 md:ml-72 p-6 md:p-10 pt-24 md:pt-10 overflow-y-auto min-h-screen">
        {currentView === 'home' && (
            <Generator 
              voices={voices} 
              onLog={handleLog} 
              initialText={prefilledText}
              initialVoiceId={prefilledVoiceId}
              onNavigateToGeeks={() => setCurrentView('geeks')}
            />
        )}
        {currentView === 'geeks' && (
            <TeluguGeeksStudio onSendToGenerator={handleSendToGenerator} />
        )}
        {currentView === 'clone' && (
            <VoiceCloning onVoiceCreated={handleVoiceCreated} />
        )}
        {currentView === 'library' && (
            <Library voices={voices} onDelete={handleDeleteVoice} />
        )}
      </main>
    </div>
  );
}