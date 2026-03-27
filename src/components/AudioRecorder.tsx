import React, { useState, useRef, useEffect } from 'react';
import { Mic, Square, Loader2, Play, Volume2, Trash2, Settings2, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { convertVoiceToText, generateSpeech } from '../lib/gemini';
import ReactMarkdown from 'react-markdown';

type ConversionType = 'Transcribe' | 'Summarize' | 'Formalize' | 'Translate' | 'Action Items';

const CONVERSION_TYPES: ConversionType[] = ['Transcribe', 'Summarize', 'Formalize', 'Translate', 'Action Items'];

export default function AudioRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [conversionType, setConversionType] = useState<ConversionType>('Transcribe');
  const [error, setError] = useState<string | null>(null);
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (audioSourceRef.current) audioSourceRef.current.stop();
    };
  }, []);

  const startRecording = async () => {
    try {
      setError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        setAudioBlob(blob);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);
      timerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    } catch (err) {
      console.error("Error accessing microphone:", err);
      setError("Microphone access denied. Please check permissions.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleProcess = async () => {
    if (!audioBlob) return;
    
    setIsProcessing(true);
    setError(null);
    try {
      const reader = new FileReader();
      reader.readAsDataURL(audioBlob);
      reader.onloadend = async () => {
        const base64Audio = (reader.result as string).split(',')[1];
        const text = await convertVoiceToText(base64Audio, 'audio/webm', conversionType);
        setResult(text);
        setIsProcessing(false);
      };
    } catch (err) {
      console.error("Processing error:", err);
      setError("Failed to process audio. Please try again.");
      setIsProcessing(false);
    }
  };

  const handleSpeak = async () => {
    if (!result) return;
    
    setIsSpeaking(true);
    try {
      const base64Audio = await generateSpeech(result);
      const binary = atob(base64Audio);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      
      const audioBuffer = await audioContextRef.current.decodeAudioData(bytes.buffer);
      const source = audioContextRef.current.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContextRef.current.destination);
      source.onended = () => setIsSpeaking(false);
      source.start(0);
      audioSourceRef.current = source;
    } catch (err) {
      console.error("TTS error:", err);
      setError("Failed to generate speech.");
      setIsSpeaking(false);
    }
  };

  const reset = () => {
    setAudioBlob(null);
    setResult(null);
    setRecordingTime(0);
    setError(null);
    if (audioSourceRef.current) audioSourceRef.current.stop();
  };

  return (
    <div className={`widget-container ${isRecording ? 'is-recording' : ''}`}>
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-xl font-bold tracking-tighter text-white">VOXCONVERT</h1>
          <p className="status-label">Voice-to-Message Engine v1.0</p>
        </div>
        <div className="flex gap-2">
          <Settings2 className="w-4 h-4 text-secondary opacity-50 cursor-pointer hover:opacity-100" />
        </div>
      </div>

      <div className="relative flex flex-col items-center justify-center py-8 bg-black/20 rounded-xl border border-white/5 mb-6">
        <div className={`radial-track w-32 h-32 flex items-center justify-center mb-4 ${isRecording ? 'animate-pulse' : ''}`}>
          <button
            onClick={isRecording ? stopRecording : startRecording}
            disabled={isProcessing || isSpeaking}
            className={`trigger-icon w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 ${
              isRecording ? 'bg-red-500' : 'bg-white/10 hover:bg-white/20'
            }`}
          >
            {isRecording ? (
              <Square className="w-8 h-8 text-white fill-current" />
            ) : (
              <Mic className="w-8 h-8 text-white" />
            )}
          </button>
        </div>
        
        <div className="timer-display text-white">
          {isRecording ? formatTime(recordingTime) : audioBlob ? "RECORDING READY" : "READY TO RECORD"}
        </div>
        
        {isRecording && (
          <div className="mt-2 flex gap-1">
            {[...Array(5)].map((_, i) => (
              <motion.div
                key={i}
                animate={{ height: [4, 12, 4] }}
                transition={{ duration: 0.5, repeat: Infinity, delay: i * 0.1 }}
                className="w-1 bg-accent-red rounded-full"
              />
            ))}
          </div>
        )}
      </div>

      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {CONVERSION_TYPES.map((type) => (
            <button
              key={type}
              onClick={() => setConversionType(type)}
              className={`px-3 py-1 text-[10px] font-bold rounded border transition-all ${
                conversionType === type 
                  ? 'bg-accent-neon text-black border-accent-neon' 
                  : 'bg-transparent text-secondary border-white/10 hover:border-white/30'
              }`}
            >
              {type.toUpperCase()}
            </button>
          ))}
        </div>

        {audioBlob && !result && !isProcessing && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex gap-2"
          >
            <button
              onClick={handleProcess}
              className="flex-1 bg-white text-black font-bold py-3 rounded-lg flex items-center justify-center gap-2 hover:bg-accent-neon transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              PROCESS MESSAGE
            </button>
            <button
              onClick={reset}
              className="w-12 bg-white/5 text-secondary rounded-lg flex items-center justify-center hover:bg-red-500/20 hover:text-red-500 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </motion.div>
        )}

        {isProcessing && (
          <div className="py-4 flex flex-col items-center justify-center gap-2 text-secondary">
            <Loader2 className="w-6 h-6 animate-spin text-accent-neon" />
            <span className="text-[10px] font-bold">ANALYZING AUDIO SPECTRUM...</span>
          </div>
        )}

        {error && (
          <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-500 text-[11px] font-bold">
            ERROR: {error}
          </div>
        )}

        <AnimatePresence>
          {result && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="space-y-4 pt-4 border-t border-white/5"
            >
              <div className="flex justify-between items-center">
                <span className="status-label">CONVERSION RESULT</span>
                <div className="flex gap-2">
                  <button
                    onClick={handleSpeak}
                    disabled={isSpeaking}
                    className={`p-2 rounded-lg transition-colors ${
                      isSpeaking ? 'bg-accent-neon text-black' : 'bg-white/5 text-secondary hover:bg-white/10'
                    }`}
                  >
                    {isSpeaking ? <Volume2 className="w-4 h-4 animate-pulse" /> : <Play className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={reset}
                    className="p-2 bg-white/5 text-secondary rounded-lg hover:bg-white/10"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              
              <div className="bg-black/30 p-4 rounded-lg border border-white/5 max-h-48 overflow-y-auto custom-scrollbar">
                <div className="markdown-body">
                  <ReactMarkdown>{result}</ReactMarkdown>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="mt-8 pt-4 border-t border-white/5 flex justify-between items-center opacity-30">
        <span className="text-[8px] font-bold tracking-widest">GEMINI AI CORE</span>
        <div className="flex gap-1">
          <div className="w-1 h-1 bg-accent-neon rounded-full" />
          <div className="w-1 h-1 bg-accent-neon rounded-full" />
          <div className="w-1 h-1 bg-accent-neon rounded-full" />
        </div>
      </div>
    </div>
  );
}
