import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  Square,
  Upload,
  Play,
  Pause,
  Trash2,
  CheckCircle2,
  Loader2,
  AudioLines,
} from 'lucide-react';
import { convertAudioBlobTo24kMonoWav, formatDuration } from '../services/audioUtils';

export interface ProcessedAudioSample {
  wavUrl: string;
  base64: string;
  duration: number;
  waveform: number[];
  fileName: string;
}

interface AudioRecorderCardProps {
  title: string;
  subtitle: string;
  recommendedDuration: string;
  scriptTitle?: string;
  scriptText?: string;
  secondaryScriptText?: string;
  sample: ProcessedAudioSample | null;
  onSampleChange: (sample: ProcessedAudioSample | null) => void;
  stepBadge: string;
}

export const AudioRecorderCard: React.FC<AudioRecorderCardProps> = ({
  title,
  subtitle,
  recommendedDuration,
  scriptTitle,
  scriptText,
  secondaryScriptText,
  sample,
  onSampleChange,
  stepBadge,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isConverting, setIsConverting] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [liveLevels, setLiveLevels] = useState<number[]>(Array(24).fill(0.12));
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioElemRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      cleanupRecordingResources();
    };
  }, []);

  const cleanupRecordingResources = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  };

  const processBlob = async (blob: Blob, fileName: string) => {
    setError(null);
    setIsConverting(true);
    try {
      const converted = await convertAudioBlobTo24kMonoWav(blob);
      if (sample?.wavUrl) {
        URL.revokeObjectURL(sample.wavUrl);
      }
      const wavUrl = URL.createObjectURL(converted.wavBlob);
      onSampleChange({
        wavUrl,
        base64: converted.base64,
        duration: converted.duration,
        waveform: converted.waveform,
        fileName,
      });
    } catch (err: any) {
      console.error('Audio conversion failed:', err);
      setError('Could not decode audio. Please try a clean WAV, MP3, or fresh mic recording.');
    } finally {
      setIsConverting(false);
    }
  };

  const startRecording = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          channelCount: 1,
        },
      });
      streamRef.current = stream;

      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const updateMeter = () => {
        analyser.getByteFrequencyData(dataArray);
        const bars: number[] = [];
        for (let i = 0; i < 24; i++) {
          const val = dataArray[i % dataArray.length] / 255;
          bars.push(Math.max(0.1, Math.min(1, val * 1.35)));
        }
        setLiveLevels(bars);
        animFrameRef.current = requestAnimationFrame(updateMeter);
      };
      updateMeter();

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = async () => {
        cleanupRecordingResources();
        setIsRecording(false);
        setLiveLevels(Array(24).fill(0.12));
        const rawBlob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        await processBlob(rawBlob, `mic_${Date.now()}.wav`);
      };

      recorder.start(250);
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch (err: any) {
      cleanupRecordingResources();
      setError('Microphone permission denied or unavailable. You can upload an audio file instead.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleFileSelected = async (file?: File) => {
    if (!file) return;
    await processBlob(file, file.name);
  };

  const togglePlay = () => {
    const audio = audioElemRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.play().catch(() => {});
      setIsPlaying(true);
    }
  };

  const handleClear = () => {
    if (audioElemRef.current) {
      audioElemRef.current.pause();
    }
    setIsPlaying(false);
    if (sample?.wavUrl) {
      URL.revokeObjectURL(sample.wavUrl);
    }
    onSampleChange(null);
  };

  return (
    <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full bg-zinc-900 text-white">
              {stepBadge}
            </span>
            <h3 className="text-sm font-semibold text-zinc-950">{title}</h3>
          </div>
          <p className="text-xs text-zinc-500 mt-1">{subtitle}</p>
        </div>
        <span className="text-[11px] font-medium text-zinc-500 bg-zinc-100 px-2.5 py-1 rounded-full shrink-0">
          {recommendedDuration}
        </span>
      </div>

      {scriptText && (
        <div className="bg-zinc-50 border border-zinc-200/80 rounded-xl p-3.5 space-y-1.5">
          {scriptTitle && (
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              {scriptTitle}
            </p>
          )}
          <p className="text-sm text-zinc-800 font-telugu leading-relaxed whitespace-pre-line">
            {scriptText}
          </p>
          {secondaryScriptText && (
            <p className="text-xs text-zinc-500 font-telugu pt-1 border-t border-zinc-200/70">
              {secondaryScriptText}
            </p>
          )}
        </div>
      )}

      {error && (
        <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
          {error}
        </div>
      )}

      {isConverting ? (
        <div className="flex items-center justify-center gap-2.5 py-7 bg-zinc-50 rounded-xl border border-zinc-200 text-xs text-zinc-600">
          <Loader2 size={16} className="animate-spin text-zinc-900" />
          <span>Transcoding to 24kHz · 16-bit Mono PCM WAV for Gemini...</span>
        </div>
      ) : sample ? (
        <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={togglePlay}
                className="w-9 h-9 rounded-full bg-zinc-950 hover:bg-zinc-800 text-white flex items-center justify-center shrink-0 transition-colors"
                aria-label={isPlaying ? 'Pause recording' : 'Play recording'}
              >
                {isPlaying ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" className="ml-0.5" />}
              </button>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-900 truncate">{sample.fileName}</p>
                <div className="flex items-center gap-2 text-[11px] text-emerald-700 mt-0.5">
                  <CheckCircle2 size={12} />
                  <span>24kHz 16-bit Mono WAV · {formatDuration(sample.duration)}</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClear}
              className="p-2 text-zinc-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
              title="Remove sample"
            >
              <Trash2 size={15} />
            </button>
          </div>

          <div className="flex items-center gap-[3px] h-9 px-1">
            {sample.waveform.map((peak, idx) => (
              <div
                key={idx}
                className="flex-1 rounded-full bg-zinc-900/75 transition-all"
                style={{ height: `${Math.max(14, Math.round(peak * 100))}%` }}
              />
            ))}
          </div>

          <audio
            ref={audioElemRef}
            src={sample.wavUrl}
            onEnded={() => setIsPlaying(false)}
            className="hidden"
          />
        </div>
      ) : isRecording ? (
        <div className="bg-zinc-950 text-white rounded-xl p-5 flex flex-col items-center gap-4">
          <div className="flex items-center gap-2 text-xs font-mono text-red-400">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            <span>RECORDING · {formatDuration(recordingSeconds)}</span>
          </div>

          <div className="flex items-center justify-center gap-1 h-12 w-full max-w-xs">
            {liveLevels.map((lvl, idx) => (
              <div
                key={idx}
                className="w-1.5 rounded-full bg-emerald-400 transition-all duration-75"
                style={{ height: `${Math.max(15, Math.round(lvl * 100))}%` }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={stopRecording}
            className="flex items-center gap-2 px-5 py-2 rounded-full bg-red-500 hover:bg-red-600 text-white text-xs font-semibold transition-colors"
          >
            <Square size={13} fill="currentColor" />
            <span>Stop Recording</span>
          </button>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) handleFileSelected(dropped);
          }}
          className={`rounded-xl border-2 border-dashed p-5 transition-colors ${
            isDragging
              ? 'border-zinc-900 bg-zinc-100'
              : 'border-zinc-200 hover:border-zinc-300 bg-zinc-50/60'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              handleFileSelected(file);
            }}
          />
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={startRecording}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold transition-colors"
            >
              <Mic size={15} />
              <span>Record with Mic</span>
            </button>
            <span className="text-[11px] text-zinc-400 font-medium">or</span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-zinc-100 text-zinc-800 border border-zinc-200 text-xs font-semibold transition-colors"
            >
              <Upload size={15} />
              <span>Upload WAV / MP3</span>
            </button>
          </div>
          <p className="text-[11px] text-zinc-400 text-center mt-3 flex items-center justify-center gap-1">
            <AudioLines size={12} />
            <span>Auto-resampled to 24kHz 16-bit mono WAV for Gemini SDK</span>
          </p>
        </div>
      )}
    </div>
  );
};
