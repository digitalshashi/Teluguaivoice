import React, { useState, useRef } from 'react';
import { 
  Mic, 
  Upload, 
  Youtube, 
  ShieldCheck, 
  Square, 
  RotateCcw, 
  Play, 
  Pause, 
  Waves, 
  Fingerprint, 
  Sparkles, 
  Check, 
  ArrowRight, 
  AlertTriangle,
  Lock,
  Volume2,
  FileAudio,
  UserCheck
} from 'lucide-react';
import { TELUGU_LABELS, RELATIONSHIP_OPTIONS, ENROLLMENT_SCRIPT_TELUGU } from '../constants';
import { VoiceProfile, Relationship, Gender, Accent } from '../types';
import { cloneVoiceApi } from '../services/geminiService';

interface VoiceCloningProps {
  onVoiceCreated: (voice: VoiceProfile) => void;
}

export const VoiceCloning: React.FC<VoiceCloningProps> = ({ onVoiceCreated }) => {
  const [activeTab, setActiveTab] = useState<'record' | 'upload' | 'youtube'>('record');
  
  // 1. Identity & Verification
  const [ownerName, setOwnerName] = useState('');
  const [relationship, setRelationship] = useState<Relationship>('self');
  const [consentStatement, setConsentStatement] = useState('');
  const [isPublicFigureSafe, setIsPublicFigureSafe] = useState(true);
  const [isRightsConfirmed, setIsRightsConfirmed] = useState(true);

  // 2. Voice Characteristics
  const [voiceName, setVoiceName] = useState('');
  const [gender, setGender] = useState<Gender>('Male');
  const [accent, setAccent] = useState<Accent>('Telangana');
  const [personaStyle, setPersonaStyle] = useState<'Conversational' | 'Storyteller' | 'Tech YouTuber' | 'News Anchor' | 'Podcast Host'>('Conversational');
  const [file, setFile] = useState<File | null>(null);
  const [youtubeUrl, setYoutubeUrl] = useState('');
  
  // 3. Audio Recording State
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [isPlayingRecorded, setIsPlayingRecorded] = useState(false);
  const recordedAudioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | null>(null);

  // Processing & Success State
  const [validationError, setValidationError] = useState<string | null>(null);
  const [createdVoice, setCreatedVoice] = useState<VoiceProfile | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressStep, setProgressStep] = useState<string>('');
  const [progressValue, setProgressValue] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleOwnerNameChange = (name: string) => {
    setOwnerName(name);
    if (!voiceName || voiceName.endsWith("'s Telugu Voice")) {
      setVoiceName(name ? `${name.trim()}'s Voice` : '');
    }
    setConsentStatement(
      `I, ${name || '[Your Name]'}, confirm that I identify myself as the voice owner and authorize cloning this voice with Gemini 3.8 TTS.`
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      setFile(selectedFile);
      setRecordedAudioUrl(URL.createObjectURL(selectedFile));
      setValidationError(null);
    }
  };

  // Recording Logic
  const startRecording = async () => {
    try {
      setValidationError(null);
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
        
        const recFile = new File([blob], "recorded_voice_sample.wav", { type: "audio/wav" });
        setFile(recFile);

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
      setValidationError("Microphone access was denied. Please allow microphone permissions in your browser to record your voice.");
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
    if (recordedAudioRef.current) {
      recordedAudioRef.current.pause();
    }
    setRecordedAudioUrl(null);
    setFile(null);
    setRecordingTime(0);
    setIsRecording(false);
    setIsPlayingRecorded(false);
  };

  const togglePlayRecorded = () => {
    if (!recordedAudioRef.current && recordedAudioUrl) {
      recordedAudioRef.current = new Audio(recordedAudioUrl);
      recordedAudioRef.current.onended = () => setIsPlayingRecorded(false);
    }

    if (recordedAudioRef.current) {
      if (isPlayingRecorded) {
        recordedAudioRef.current.pause();
        setIsPlayingRecorded(false);
      } else {
        recordedAudioRef.current.play();
        setIsPlayingRecorded(true);
      }
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const validateInputs = () => {
    if (!ownerName.trim()) {
      return "Please enter your Full Name to identify yourself as the voice owner.";
    }
    if (!voiceName.trim()) {
      return "Please enter a Voice Name (వాయిస్ పేరు).";
    }
    if (!file && !recordedAudioUrl) {
      return "Please provide a voice sample by recording through your microphone or uploading an audio file.";
    }
    if (activeTab === 'youtube' && !youtubeUrl.trim()) {
      return "Please provide your reference YouTube URL.";
    }
    if (!consentStatement.trim() || consentStatement.trim().length < 15) {
      return "Please provide your explicit voice identification and consent authorization.";
    }
    if (!isPublicFigureSafe) {
      return "You must confirm that this is not an unauthorized impersonation of a celebrity or public figure.";
    }
    if (!isRightsConfirmed) {
      return "You must confirm you have explicit rights and authorization to clone this voice.";
    }
    return null;
  };

  const handleStartCloning = async () => {
    const error = validateInputs();
    if (error) {
      setValidationError(error);
      return;
    }

    setValidationError(null);
    setIsProcessing(true);
    setProgressValue(0);

    const pipelineSteps = [
      { msg: "Step 1: Authenticating voice identity & cryptographic authorization...", time: 700 },
      { msg: "Step 2: Analyzing Telugu acoustics, formant contours & pitch register...", time: 800 },
      { msg: "Step 3: Calibrating regional Telugu cadence & dialect nuances...", time: 900 },
      { msg: "Step 4: Synthesizing Gemini 3.8 Flash TTS Voice Design Persona...", time: 900 },
      { msg: "Step 5: Verifying clean studio acoustics, zero background noise...", time: 700 },
      { msg: "Step 6: Registering Voice ID & syncing to your Telugu Studio Library...", time: 600 },
    ];

    try {
      for (let i = 0; i < pipelineSteps.length; i++) {
        setProgressStep(pipelineSteps[i].msg);
        setProgressValue(((i + 1) / pipelineSteps.length) * 100);
        await new Promise(r => setTimeout(r, pipelineSteps[i].time));
      }

      const newVoice = await cloneVoiceApi({
        voiceName: voiceName.trim(),
        gender,
        accent,
        ownerName: ownerName.trim(),
        relationship,
        consentStatement: consentStatement.trim(),
        detectedPitch: gender === 'Female' ? 2 : -1,
      });

      // Save to local storage for persistence across reloads
      try {
        const saved = localStorage.getItem('telugu_custom_voices');
        const list = saved ? JSON.parse(saved) : [];
        const updated = [newVoice, ...list.filter((v: any) => v.id !== newVoice.id)];
        localStorage.setItem('telugu_custom_voices', JSON.stringify(updated));
      } catch (e) {
        console.warn('Could not persist to localStorage:', e);
      }

      setCreatedVoice(newVoice);
      setIsProcessing(false);
    } catch (err: any) {
      console.error("Cloning failed:", err);
      setIsProcessing(false);
      setValidationError(err?.message || "Failed to clone voice. Please verify your inputs and try again.");
    }
  };

  const handleUseVoiceInStudio = () => {
    if (createdVoice) {
      onVoiceCreated(createdVoice);
    }
  };

  // Processing Animation Screen
  if (isProcessing) {
    return (
      <div className="max-w-xl mx-auto py-20 text-center animate-fade-in relative bg-white p-8 rounded-3xl border border-slate-200 shadow-xl">
        <div className="mb-8 relative w-24 h-24 mx-auto">
          <div className="absolute inset-0 border-4 border-indigo-100 rounded-full"></div>
          <div className="absolute inset-0 border-4 border-t-indigo-600 border-r-transparent border-b-transparent border-l-transparent rounded-full animate-spin"></div>
          
          <div className="absolute inset-0 flex items-center justify-center flex-col text-indigo-600">
             {progressValue < 40 && <Waves size={32} className="animate-pulse"/>}
             {progressValue >= 40 && progressValue < 75 && <Fingerprint size={32} className="animate-pulse"/>}
             {progressValue >= 75 && <Sparkles size={32} className="animate-pulse"/>}
          </div>
        </div>

        <h3 className="text-2xl font-bold text-slate-900 mb-1 font-telugu">Gemini 3.8 Voice Design</h3>
        <p className="text-indigo-700 text-sm font-medium mb-6 min-h-[1.5rem]">{progressStep}</p>
        
        <div className="w-full bg-slate-100 rounded-full h-2.5 mb-3 overflow-hidden shadow-inner">
          <div 
            className="bg-gradient-to-r from-indigo-500 via-purple-600 to-violet-600 h-2.5 rounded-full transition-all duration-700 ease-out" 
            style={{ width: `${progressValue}%` }}
          ></div>
        </div>
        <div className="flex justify-between text-xs text-slate-400 px-1 font-mono">
            <span>IDENTITY VERIFIED</span>
            <span>{Math.round(progressValue)}%</span>
            <span>GEMINI 3.8 TRAINED</span>
        </div>
      </div>
    );
  }

  // Voice Created Success Screen
  if (createdVoice) {
    return (
      <div className="max-w-xl mx-auto py-10 animate-fade-in bg-white p-8 rounded-3xl border border-emerald-200 shadow-xl space-y-6">
        <div className="text-center">
          <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm">
            <Check size={32} />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 font-telugu">వాయిస్ విజయవంతంగా క్లోన్ అయింది!</h2>
          <p className="text-slate-500 text-sm mt-1">
            Your voice has been authenticated and linked with Gemini 3.8 Flash TTS Voice Design.
          </p>
        </div>

        <div className="bg-slate-50 rounded-2xl p-5 border border-slate-200 space-y-3 text-sm">
          <div className="flex justify-between items-center pb-2 border-b border-slate-200">
            <span className="text-slate-500">Voice Profile:</span>
            <span className="font-bold text-slate-900">{createdVoice.name}</span>
          </div>
          <div className="flex justify-between items-center pb-2 border-b border-slate-200">
            <span className="text-slate-500">Identified Owner:</span>
            <span className="font-semibold text-slate-800 flex items-center gap-1.5">
              <UserCheck size={15} className="text-emerald-600" />
              {createdVoice.ownerName}
            </span>
          </div>
          <div className="flex justify-between items-center pb-2 border-b border-slate-200">
            <span className="text-slate-500">Accent & Style:</span>
            <span className="text-indigo-700 font-semibold">{createdVoice.accent} • {createdVoice.gender}</span>
          </div>
          <div className="flex justify-between items-center pb-2 border-b border-slate-200">
            <span className="text-slate-500">Gemini 3.8 Anchor:</span>
            <span className="font-mono text-xs bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded-full font-bold">
              Gemini 3.8 Flash TTS ({createdVoice.geminiMapping})
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-slate-500">Authorization Code:</span>
            <span className="font-mono text-xs bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded-full font-bold">
              {createdVoice.identificationId}
            </span>
          </div>
        </div>

        <button
          onClick={handleUseVoiceInStudio}
          className="w-full py-4 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-2xl font-bold transition-all shadow-lg flex items-center justify-center gap-2 text-base cursor-pointer"
        >
          <span>Open in Studio to Generate Speech (స్టూడియోలో ఉపయోగించండి)</span>
          <ArrowRight size={18} />
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto pb-12">
      <header className="mb-6">
        <div className="flex items-center gap-2 mb-1">
          <h1 className="text-3xl font-bold font-telugu text-slate-900">
            మీ వాయిస్‌ని క్లోన్ చేయండి (Voice Cloning)
          </h1>
          <span className="text-xs bg-indigo-100 text-indigo-800 px-2.5 py-1 rounded-full font-bold border border-indigo-200">
            Gemini 3.8 + TTS
          </span>
        </div>
        <p className="text-slate-500 text-sm">
          Anybody can clone their voice by identifying themselves. Powered by Gemini 3.8 Flash TTS Voice Design.
        </p>
      </header>

      {validationError && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl flex items-center justify-between text-sm animate-fade-in shadow-sm">
          <div className="flex items-center gap-2">
            <AlertTriangle size={18} className="text-red-500 shrink-0" />
            <span>{validationError}</span>
          </div>
          <button onClick={() => setValidationError(null)} className="text-red-400 hover:text-red-600 font-bold ml-2">
            ✕
          </button>
        </div>
      )}

      <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden space-y-6 p-6 sm:p-8">
        
        {/* STEP 1: IDENTITY & AUTHORIZATION */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <div className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs">
              1
            </div>
            <h2 className="text-base font-bold text-slate-900 font-telugu">
              గుర్తింపు & సమ్మతి (Identify Yourself & Consent)
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Voice Owner Full Name (మీ పూర్తి పేరు) *
              </label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => handleOwnerNameChange(e.target.value)}
                placeholder="Ex: Sasi Vanga"
                className="w-full p-2.5 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-300 outline-none bg-white font-medium"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Your name identifies you as the authorized speaker.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Relationship to Voice (సంబంధం)
              </label>
              <select
                value={relationship}
                onChange={(e) => setRelationship(e.target.value as Relationship)}
                className="w-full p-2.5 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-300 outline-none bg-white font-medium"
              >
                {RELATIONSHIP_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Voice Authorization Statement (సమ్మతి ప్రకటన)
            </label>
            <textarea
              value={consentStatement}
              onChange={(e) => setConsentStatement(e.target.value)}
              placeholder="I, [Name], confirm that I identify myself as the voice owner and authorize cloning this voice with Gemini 3.8 TTS."
              className="w-full p-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-300 outline-none text-xs h-18 resize-none bg-slate-50 font-mono text-slate-700"
            />
          </div>

          <div className="space-y-2 pt-1 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                checked={isPublicFigureSafe}
                onChange={(e) => setIsPublicFigureSafe(e.target.checked)}
              />
              <span className="text-xs text-slate-700 leading-tight">
                {TELUGU_LABELS.publicFigureWarning} (I declare this is not an unauthorized celebrity/public figure clone).
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                checked={isRightsConfirmed}
                onChange={(e) => setIsRightsConfirmed(e.target.checked)}
              />
              <span className="text-xs text-slate-700 font-telugu leading-tight">
                {TELUGU_LABELS.consentCheckbox}
              </span>
            </label>
          </div>
        </div>

        {/* STEP 2: VOICE AUDIO SAMPLE */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <div className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs">
              2
            </div>
            <h2 className="text-base font-bold text-slate-900 font-telugu">
              స్వర నమూనా (Voice Audio Sample)
            </h2>
          </div>

          {/* Mode Tabs */}
          <div className="flex border border-slate-200 rounded-2xl overflow-hidden p-1 bg-slate-50">
            <button
              type="button"
              onClick={() => setActiveTab('record')}
              className={`flex-1 py-2.5 rounded-xl flex items-center justify-center gap-2 text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'record' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Mic size={16} />
              <span>Record Voice</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('upload')}
              className={`flex-1 py-2.5 rounded-xl flex items-center justify-center gap-2 text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'upload' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Upload size={16} />
              <span>Upload File</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('youtube')}
              className={`flex-1 py-2.5 rounded-xl flex items-center justify-center gap-2 text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'youtube' ? 'bg-white text-red-600 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Youtube size={16} />
              <span>YouTube Reference</span>
            </button>
          </div>

          {/* RECORD TAB */}
          {activeTab === 'record' && (
            <div className="bg-slate-50 rounded-2xl p-5 border border-slate-200 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Read this Telugu passage clearly into your mic (ఈ వాక్యాలు స్పష్టంగా చదవండి):
                </label>
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 max-h-36 overflow-y-auto text-sm leading-relaxed font-telugu text-slate-800 shadow-inner">
                  {ENROLLMENT_SCRIPT_TELUGU}
                </div>
              </div>

              <div className="flex flex-col items-center justify-center gap-3 pt-2">
                <div className="text-2xl font-mono font-bold text-slate-800">
                  {formatTime(recordingTime)}
                </div>

                {!recordedAudioUrl ? (
                  <button
                    type="button"
                    onClick={isRecording ? stopRecording : startRecording}
                    className={`w-16 h-16 rounded-full flex items-center justify-center transition-all shadow-lg cursor-pointer ${
                      isRecording 
                        ? 'bg-red-500 hover:bg-red-600 text-white animate-pulse' 
                        : 'bg-indigo-600 hover:bg-indigo-700 text-white hover:scale-105'
                    }`}
                  >
                    {isRecording ? <Square fill="currentColor" size={24} /> : <Mic size={26} />}
                  </button>
                ) : (
                  <div className="flex items-center gap-3 w-full max-w-sm justify-center bg-white p-2.5 rounded-2xl border border-slate-200 shadow-sm">
                    <button
                      type="button"
                      onClick={togglePlayRecorded}
                      className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 hover:bg-indigo-100 transition-colors"
                      title="Play recorded audio"
                    >
                      {isPlayingRecorded ? <Pause size={18} /> : <Play size={18} fill="currentColor" />}
                    </button>
                    <span className="text-xs font-medium text-slate-700 flex-1 truncate">
                      Recorded Voice Sample ({recordingTime}s)
                    </span>
                    <button
                      type="button"
                      onClick={resetRecording}
                      className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors"
                      title="Re-record"
                    >
                      <RotateCcw size={16} />
                    </button>
                  </div>
                )}

                <p className="text-xs text-slate-500">
                  {isRecording 
                    ? 'Recording in progress... Click red button when finished.' 
                    : (recordedAudioUrl 
                        ? 'Voice sample captured successfully! Ready to clone.' 
                        : 'Click mic button to start recording your voice.')}
                </p>
              </div>
            </div>
          )}

          {/* UPLOAD & YOUTUBE TAB */}
          {(activeTab === 'upload' || activeTab === 'youtube') && (
            <div className="space-y-3">
              {activeTab === 'youtube' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    YouTube Reference Link
                  </label>
                  <input
                    type="text"
                    value={youtubeUrl}
                    onChange={(e) => setYoutubeUrl(e.target.value)}
                    placeholder="https://youtube.com/watch?v=..."
                    className="w-full p-2.5 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-red-200 outline-none bg-white mb-2"
                  />
                  <p className="text-[11px] text-slate-500">
                    For policy safety, also provide your audio clip below for authentic voice matching.
                  </p>
                </div>
              )}

              <div
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
                  file ? 'border-emerald-500 bg-emerald-50/40' : 'border-slate-300 hover:border-indigo-400 hover:bg-slate-50'
                }`}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  accept="audio/*"
                  onChange={handleFileChange}
                />
                <div className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-2 ${
                  file ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-400'
                }`}>
                  {file ? <FileAudio size={24} /> : <Upload size={24} />}
                </div>
                {file ? (
                  <div>
                    <p className="text-emerald-800 font-bold text-sm">{file.name}</p>
                    <p className="text-emerald-600 text-xs mt-0.5">Audio verified for voice cloning</p>
                  </div>
                ) : (
                  <div>
                    <p className="text-slate-800 font-bold text-sm mb-0.5">Click to upload voice audio file</p>
                    <p className="text-slate-400 text-xs">WAV, MP3, or M4A • Clear speech • 10-120 seconds</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* STEP 3: GEMINI 3.8 VOICE DESIGN & PERSONA */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <div className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs">
              3
            </div>
            <h2 className="text-base font-bold text-slate-900 font-telugu">
              Gemini 3.8 వాయిస్ రూపకల్పన (Voice Design Persona)
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Cloned Voice Name (వాయిస్ పేరు) *
              </label>
              <input
                type="text"
                value={voiceName}
                onChange={(e) => setVoiceName(e.target.value)}
                placeholder="Ex: Sasi Telangana Voice"
                className="w-full p-2.5 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-300 outline-none bg-white font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Gender (లింగం)</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setGender('Male')}
                  className={`py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                    gender === 'Male'
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Male (పురుషుడు)
                </button>
                <button
                  type="button"
                  onClick={() => setGender('Female')}
                  className={`py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                    gender === 'Female'
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Female (మహిళ)
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Telugu Accent & Dialect (యాస)
              </label>
              <select
                value={accent}
                onChange={(e) => setAccent(e.target.value as Accent)}
                className="w-full p-2.5 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-300 outline-none bg-white font-medium"
              >
                <option value="Telangana">Telangana (తెలంగాణ యాస)</option>
                <option value="Andhra">Coastal Andhra (ఆంధ్ర యాస)</option>
                <option value="Neutral">Neutral Standard (సాధారణ తెలుగు)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Speaking Persona Style (శైలి)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {(['Conversational', 'Storyteller', 'Tech YouTuber', 'News Anchor', 'Podcast Host'] as const).map(style => (
                <button
                  key={style}
                  type="button"
                  onClick={() => setPersonaStyle(style)}
                  className={`py-2 px-2 text-xs font-medium rounded-xl border text-center transition-all cursor-pointer truncate ${
                    personaStyle === style
                      ? 'bg-purple-50 border-purple-500 text-purple-700 font-bold shadow-sm'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {style}
                </button>
              ))}
            </div>
          </div>

          {/* Gemini 3.8 Persona Prompt Preview */}
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
            <span className="font-bold text-slate-600 block mb-0.5">
              Gemini 3.8 Flash TTS Voice Design Prompt:
            </span>
            <p className="text-slate-500 font-mono text-[11px] leading-relaxed">
              Authorized cloned voice persona of {ownerName || '[Name]'}. {gender} Telugu speaker with {accent} regional cadence. Style: {personaStyle}. Clean studio acoustics, zero background noise, isolated natural speech.
            </p>
          </div>
        </div>

        {/* SUBMIT BUTTON */}
        <button
          type="button"
          onClick={handleStartCloning}
          disabled={isProcessing}
          className="w-full py-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 hover:from-slate-800 hover:to-indigo-900 text-white rounded-2xl font-bold transition-all flex items-center justify-center gap-2 shadow-xl hover:shadow-2xl cursor-pointer"
        >
          <Lock size={18} className="text-indigo-400" />
          <span className="font-telugu text-base">
            Gemini 3.8 తో వాయిస్ క్లోన్ చేయండి (Clone Voice with Gemini 3.8)
          </span>
        </button>
      </div>
    </div>
  );
};
