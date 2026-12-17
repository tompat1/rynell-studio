import { createContext, useState, useRef, useContext, useEffect } from 'react';
import { synthesizeSpeech } from '../services/elevenlabs';

const AudioContext = createContext();

const VOICE_MUTED_STORAGE_KEY = 'rynell_voice_muted';

export const AudioProvider = ({ children }) => {
  // Default voice to OFF; remember user's choice in localStorage (wrapped in try/catch).
  const [isMuted, setIsMuted] = useState(() => {
    try {
      const saved = localStorage.getItem(VOICE_MUTED_STORAGE_KEY);
      if (saved === 'false') return false;
      return true;
    } catch {
      return true;
    }
  });
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const audioRef = useRef(null);

  useEffect(() => {
    audioRef.current = new Audio();
    audioRef.current.muted = isMuted;
  }, [isMuted]);

  const toggleMute = () => {
    setIsMuted(prev => {
      const newMuted = !prev;
      if (audioRef.current) {
        audioRef.current.muted = newMuted;
        if (newMuted) {
          audioRef.current.pause();
          setIsPlaying(false);
        }
      }
      try {
        localStorage.setItem(VOICE_MUTED_STORAGE_KEY, String(newMuted));
      } catch {
        // Ignore storage errors in restricted browsers
      }
      return newMuted;
    });
  };

  const playTTS = async (text, options = {}) => {
    if (isMuted) return;

    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }

    let audioUrl = options.preloadedUrl;

    if (!audioUrl) {
      setIsSynthesizing(true);
      const apiKey = import.meta.env.VITE_ELEVENLABS_API_KEY || '';
      const voiceId = import.meta.env.VITE_ELEVENLABS_VOICE_ID || '';
      audioUrl = await synthesizeSpeech(text, voiceId, apiKey);
      setIsSynthesizing(false);
    }
    
    if (audioUrl && audioRef.current) {
      setIsPlaying(true);
      audioRef.current.src = audioUrl;
      audioRef.current.playbackRate = options.playbackRate || 1.0;
      audioRef.current.play().catch(e => {
        console.error("Audio playback failed", e);
        setIsPlaying(false);
      });

      audioRef.current.onended = () => {
        setIsPlaying(false);
        if (!options.preloadedUrl) {
          URL.revokeObjectURL(audioUrl);
        }
      };
    } else {
      setIsPlaying(false);
    }
  };

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setIsSynthesizing(false);
  };

  return (
    <AudioContext.Provider value={{ isMuted, toggleMute, playTTS, stopAudio, isPlaying, isSynthesizing }}>
      {children}
    </AudioContext.Provider>
  );
};

export const useAudio = () => useContext(AudioContext);
