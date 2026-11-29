import React, { useState, useRef } from 'react';
import { Mic, Upload, Youtube, CheckCircle2, AlertTriangle, FileAudio, ShieldCheck, Activity, Lock, Square, RotateCcw, Play, Cpu, Waves, Fingerprint } from 'lucide-react';
import { TELUGU_LABELS, RELATIONSHIP_OPTIONS, ENROLLMENT_SCRIPT_TELUGU } from '../constants';
import { VoiceProfile, Relationship } from '../types';

interface VoiceCloningProps {
  onVoiceCreated: (voice: VoiceProfile) => void;
}

export const VoiceCloning: React.FC<VoiceCloningProps> = ({ onVoiceCreated }) => {
  const [activeTab, setActiveTab] = useState<'record' | 'upload' | 'youtube'>('record');
  
  // Phase 0 & 1 Inputs
  const [voiceName, setVoiceName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [youtubeUrl, setYoutubeUrl] = useState('');
  
  // Recording State
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | null>(null);
  
  // Consent & Auth Inputs
  const [ownerName, setOwnerName] = useState('');
  const [relationship, setRelationship] = useState<Relationship>('self');
  const [consentStatement, setConsentStatement] = useState('');
  const [isPublicFigureSafe, setIsPublicFigureSafe] = useState(false);
  const [isRightsConfirmed, setIsRightsConfirmed] = useState(false);

  // Processing State
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressStep, setProgressStep] = useState<string>('');
  const [progressValue, setProgressValue] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  // Recording Logic
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      const chunks: BlobPart[] = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'audio/wav' });
        const url = URL.createObjectURL(blob);
        setRecordedAudioUrl(url);
        
        // Convert blob to File to integrate with existing flow
        const recFile = new File([blob], "recorded_voice_sample.wav", { type: "audio/wav" });
        setFile(recFile);

        // Stop all tracks
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);
      
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = window.setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);

    } catch (err) {
      console.error("Error accessing microphone:", err);
      alert("Microphone access denied. Please check your permissions.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  const resetRecording = () => {
    setRecordedAudioUrl(null);
    setFile(null);
    setRecordingTime(0);
    setIsRecording(false);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const validateInputs = () => {
    // C0: Validate Consent
    if (!voiceName) return "Please enter a Voice Name.";
    if (!file) return "Please provide audio (Upload or Record).";
    if (activeTab === 'youtube' && !youtubeUrl) return "Please provide the reference YouTube URL.";
    if (!ownerName) return "Voice Owner Name is required.";
    if (consentStatement.length < 20) return "Consent statement must be at least 20 characters.";
    if (!isPublicFigureSafe) return "You must confirm this is not a public figure.";
    if (!isRightsConfirmed) return "You must confirm ownership/rights.";
    
    return null;
  };

  const runSimulation = async () => {
    const error = validateInputs();
    if (error) {
      alert(error);
      return;
    }

    setIsProcessing(true);
    setProgressValue(0);

    // Advanced Algorithm Simulation Steps
    const steps = [
      { msg: "Initializing Pipeline: Normalizing Audio (44.1kHz, 16-bit)...", time: 1000 },
      { msg: "Phase 1: Generating 40-channel Log Mel-Spectrograms...", time: 1500 },
      { msg: "Phase 2: Extracting Speaker Embeddings (ECAPA-TDNN Architecture)...", time: 2000 },
      { msg: "Phase 2: Analyzing Prosody & Emotional Intonation Patterns...", time: 1800 },
      { msg: "Phase 3: Training Acoustic Model (Tacotron 2 Decoder alignment)...", time: 2500 },
      { msg: "Phase 3: Configuring HiFi-GAN Vocoder for Real-time Synthesis...", time: 2000 },
      { msg: "Phase 4: Running Voice Captcha & Security Verification...", time: 1500 },
      { msg: "Finalizing: Optimizing Latency & Indexing Voice Profile...", time: 1200 },
    ];

    for (let i = 0; i < steps.length; i++) {
      setProgressStep(steps[i].msg);
      // Calculate progress more smoothly
      const targetProgress = ((i + 1) / steps.length) * 100;
      setProgressValue(targetProgress);
      await new Promise(r => setTimeout(r, steps[i].time));
    }

    // Success simulation
    const newVoice: VoiceProfile = {
        id: `custom_${Date.now()}`,
        name: voiceName,
        gender: 'Male', // Mocked, usually detected in Phase 2
        accent: 'Neutral',
        source: 'Custom',
        description: activeTab === 'youtube' 
          ? `Cloned (Ref: ${youtubeUrl})` 
          : (activeTab === 'record' ? 'Cloned from Recording' : `Cloned from file: ${file?.name}`),
        geminiMapping: 'Fenrir', // In a real app, this would be the ID of the fine-tuned model
        createdAt: new Date().toISOString(),
        ownerName,
        relationship,
        consentText: consentStatement,
        youtubeRef: activeTab === 'youtube' ? youtubeUrl : undefined
    };

    onVoiceCreated(newVoice);
    setIsProcessing(false);
    resetForm();
    alert("Voice Profile Created Successfully!");
  };

  const resetForm = () => {
    setVoiceName('');
    setFile(null);
    setRecordedAudioUrl(null);
    setYoutubeUrl('');
    setOwnerName('');
    setRelationship('self');
    setConsentStatement('');
    setIsPublicFigureSafe(false);
    setIsRightsConfirmed(false);
    setProgressStep('');
  };

  if (isProcessing) {
    return (
      <div className="max-w-xl mx-auto py-24 text-center animate-fade-in relative">
        {/* Animated Background Pulse */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-indigo-50 rounded-full animate-ping opacity-20 -z-10"></div>
        
        <div className="mb-8 relative w-28 h-28 mx-auto">
          {/* Outer Ring */}
          <div className="absolute inset-0 border-4 border-indigo-100 rounded-full"></div>
          {/* Spinning Segment */}
          <div className="absolute inset-0 border-4 border-t-indigo-600 border-r-transparent border-b-transparent border-l-transparent rounded-full animate-spin"></div>
          
          <div className="absolute inset-0 flex items-center justify-center flex-col text-indigo-600 gap-1">
             {progressValue < 30 && <Waves size={32} className="animate-pulse"/>}
             {progressValue >= 30 && progressValue < 60 && <Fingerprint size={32} className="animate-pulse"/>}
             {progressValue >= 60 && <Cpu size={32} className="animate-pulse"/>}
          </div>
        </div>

        <h3 className="text-2xl font-bold text-slate-900 mb-2 font-telugu">Training Voice Model</h3>
        <p className="text-indigo-600 font-medium mb-8 min-h-[1.5rem] animate-pulse">{progressStep}</p>
        
        <div className="w-full bg-slate-100 rounded-full h-2 mb-3 overflow-hidden shadow-inner">
          <div 
            className="bg-gradient-to-r from-indigo-500 to-purple-600 h-2 rounded-full transition-all duration-700 ease-out" 
            style={{ width: `${progressValue}%` }}
          ></div>
        </div>
        <div className="flex justify-between text-xs text-slate-400 px-1 font-mono">
            <span>START</span>
            <span>{Math.round(progressValue)}%</span>
            <span>READY</span>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto pb-12">
      <header className="mb-8">
        <h1 className="text-3xl font-bold font-telugu text-slate-900 mb-3">
          కొత్త వాయిస్ క్లోన్ చేయండి
        </h1>
        <p className="text-slate-500">Authorized Telugu Voice Cloning (Engine v3 - Tacotron/HiFi-GAN)</p>
      </header>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        {/* Tabs */}
        <div className="flex border-b border-slate-100">
            <button
                onClick={() => setActiveTab('record')}
                className={`flex-1 py-4 flex items-center justify-center gap-2 font-medium transition-colors
                    ${activeTab === 'record' ? 'text-indigo-600 bg-indigo-50/50' : 'text-slate-500 hover:bg-slate-50'}`}
            >
                <Mic size={18} />
                <span>Record Voice</span>
            </button>
            <button
                onClick={() => setActiveTab('upload')}
                className={`flex-1 py-4 flex items-center justify-center gap-2 font-medium transition-colors
                    ${activeTab === 'upload' ? 'text-indigo-600 bg-indigo-50/50' : 'text-slate-500 hover:bg-slate-50'}`}
            >
                <Upload size={18} />
                <span>Upload Audio</span>
            </button>
            <button
                onClick={() => setActiveTab('youtube')}
                className={`flex-1 py-4 flex items-center justify-center gap-2 font-medium transition-colors
                    ${activeTab === 'youtube' ? 'text-red-600 bg-red-50/50' : 'text-slate-500 hover:bg-slate-50'}`}
            >
                <Youtube size={18} />
                <span>YouTube Clip</span>
            </button>
        </div>

        <div className="p-8 space-y-8">
            
            {/* SECTION 1: VOICE DETAILS */}
            <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider">1. Voice Details</h3>
                <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Voice Name (వాయిస్ పేరు)</label>
                    <input
                        type="text"
                        value={voiceName}
                        onChange={(e) => setVoiceName(e.target.value)}
                        placeholder="Ex: My Storyteller Voice"
                        className="w-full p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-200 outline-none"
                    />
                </div>
            </div>

            {/* SECTION 2: AUDIO SOURCE */}
            <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider">2. Audio Source</h3>
                
                {/* RECORD TAB CONTENT */}
                {activeTab === 'record' && (
                  <div className="bg-slate-50 rounded-xl p-6 border border-slate-200">
                    <label className="block text-sm font-bold text-slate-700 mb-3">
                      Read this script (స్క్రిప్ట్ చదవండి):
                    </label>
                    <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-inner mb-6 max-h-48 overflow-y-auto">
                      <p className="font-telugu text-lg leading-relaxed text-slate-800 whitespace-pre-line">
                        {ENROLLMENT_SCRIPT_TELUGU}
                      </p>
                    </div>

                    <div className="flex flex-col items-center justify-center gap-4">
                        <div className="text-3xl font-mono font-bold text-slate-700">
                          {formatTime(recordingTime)}
                        </div>
                        
                        {!recordedAudioUrl ? (
                          <button
                            onClick={isRecording ? stopRecording : startRecording}
                            className={`w-16 h-16 rounded-full flex items-center justify-center transition-all shadow-lg
                              ${isRecording 
                                ? 'bg-red-500 hover:bg-red-600 text-white animate-pulse' 
                                : 'bg-indigo-600 hover:bg-indigo-700 text-white hover:scale-105'}`}
                          >
                            {isRecording ? <Square fill="currentColor" size={24} /> : <Mic size={28} />}
                          </button>
                        ) : (
                          <div className="flex items-center gap-4 w-full justify-center">
                            <audio src={recordedAudioUrl} controls className="h-10 rounded-full w-full max-w-xs" />
                            <button 
                              onClick={resetRecording}
                              className="p-2 text-slate-500 hover:text-red-500 hover:bg-red-50 rounded-full transition-colors"
                              title="Record Again"
                            >
                              <RotateCcw size={20} />
                            </button>
                          </div>
                        )}
                        
                        <p className="text-xs text-slate-500">
                          {isRecording ? 'Recording in progress... Read clearly.' : (recordedAudioUrl ? 'Recording captured. Ready to train.' : 'Click mic to start.')}
                        </p>
                    </div>
                  </div>
                )}

                {/* YOUTUBE TAB CONTENT */}
                {activeTab === 'youtube' && (
                     <div className="mb-4">
                        <div className="bg-amber-50 p-4 rounded-lg mb-4 border border-amber-100 flex items-start gap-3">
                            <AlertTriangle className="text-amber-500 shrink-0 mt-0.5" size={18} />
                            <div className="text-sm text-amber-800">
                                <strong>Safety Policy:</strong> We do not automatically extract audio from YouTube. 
                                Please provide the URL for reference, but you MUST upload the specific, rights-cleared audio clip yourself.
                            </div>
                        </div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">YouTube Reference URL</label>
                        <input
                            type="text"
                            value={youtubeUrl}
                            onChange={(e) => setYoutubeUrl(e.target.value)}
                            placeholder="https://youtube.com/watch?v=..."
                            className="w-full p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-red-200 outline-none mb-4"
                        />
                     </div>
                )}

                {/* UPLOAD & YOUTUBE FILE INPUT */}
                {(activeTab === 'upload' || activeTab === 'youtube') && (
                  <div 
                      onClick={() => fileInputRef.current?.click()}
                      className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all group
                          ${file ? 'border-green-400 bg-green-50' : 'border-slate-300 hover:border-indigo-400 hover:bg-slate-50'}`}
                  >
                      <input 
                          type="file" 
                          ref={fileInputRef} 
                          className="hidden" 
                          accept="audio/*" 
                          onChange={handleFileChange}
                      />
                      <div className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-3 transition-transform group-hover:scale-110
                          ${file ? 'bg-green-100 text-green-600' : 'bg-slate-100 text-slate-400'}`}>
                          {file ? <FileAudio size={24} /> : (activeTab === 'youtube' ? <Upload size={24} /> : <Upload size={24} />)}
                      </div>
                      {file ? (
                              <p className="text-green-700 font-medium">{file.name}</p>
                      ) : (
                          <>
                              <p className="text-slate-900 font-medium mb-1">
                                  {activeTab === 'youtube' ? 'Upload Extracted Clip' : 'Upload Audio File'}
                              </p>
                              <p className="text-slate-500 text-xs">WAV/MP3 • Min 45s • Mono • No Music</p>
                          </>
                      )}
                  </div>
                )}
            </div>

            {/* SECTION 3: CONSENT & AUTHORIZATION */}
            <div className="bg-slate-50 p-6 rounded-xl border border-slate-200 space-y-5">
                <div className="flex items-center gap-2 mb-2">
                    <ShieldCheck className="text-indigo-600" size={20} />
                    <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">3. Rights & Consent (Required)</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Voice Owner Name</label>
                        <input
                            type="text"
                            value={ownerName}
                            onChange={(e) => setOwnerName(e.target.value)}
                            placeholder="Full Legal Name"
                            className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-200 outline-none text-sm"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Relationship</label>
                        <select
                            value={relationship}
                            onChange={(e) => setRelationship(e.target.value as Relationship)}
                            className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-200 outline-none text-sm bg-white"
                        >
                            {RELATIONSHIP_OPTIONS.map(opt => (
                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                        </select>
                    </div>
                </div>

                <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                        Consent Statement (Type exactly as shown below)
                    </label>
                    <p className="text-xs text-slate-500 mb-2 italic">
                        "I, {ownerName || '[Name]'}, confirm I have rights to this voice and authorize its cloning."
                    </p>
                    <textarea
                        value={consentStatement}
                        onChange={(e) => setConsentStatement(e.target.value)}
                        placeholder="Type confirmation here..."
                        className="w-full p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-200 outline-none text-sm h-20 resize-none"
                    />
                </div>

                <div className="space-y-3 pt-2">
                    <label className="flex items-start gap-3 cursor-pointer group">
                        <div className="relative flex items-center mt-0.5">
                            <input
                                type="checkbox"
                                className="peer h-4 w-4 cursor-pointer appearance-none rounded border border-gray-400 checked:border-indigo-600 checked:bg-indigo-600"
                                checked={isPublicFigureSafe}
                                onChange={(e) => setIsPublicFigureSafe(e.target.checked)}
                            />
                            <CheckCircle2 size={12} className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-white opacity-0 peer-checked:opacity-100" />
                        </div>
                        <span className="text-sm text-slate-700 leading-tight">
                            I declare this is <strong>NOT</strong> a public figure, politician, or celebrity voice.
                        </span>
                    </label>

                    <label className="flex items-start gap-3 cursor-pointer group">
                        <div className="relative flex items-center mt-0.5">
                            <input
                                type="checkbox"
                                className="peer h-4 w-4 cursor-pointer appearance-none rounded border border-gray-400 checked:border-indigo-600 checked:bg-indigo-600"
                                checked={isRightsConfirmed}
                                onChange={(e) => setIsRightsConfirmed(e.target.checked)}
                            />
                            <CheckCircle2 size={12} className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-white opacity-0 peer-checked:opacity-100" />
                        </div>
                        <span className="text-sm text-slate-700 font-telugu leading-tight">
                            {TELUGU_LABELS.consentCheckbox} (I have explicit permission).
                        </span>
                    </label>
                </div>
            </div>

            <button
                onClick={runSimulation}
                disabled={isProcessing}
                className="w-full py-4 bg-slate-900 text-white rounded-xl font-bold hover:bg-slate-800 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg hover:shadow-xl"
            >
                <Lock size={18} className="text-indigo-300" />
                <span className="font-telugu">Secure Train (శిక్షణ ప్రారంభించండి)</span>
            </button>
            <p className="text-center text-xs text-slate-400">
                Audible watermarking will be applied to generated audio.
            </p>
        </div>
      </div>
    </div>
  );
};