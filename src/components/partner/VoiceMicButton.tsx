import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { useToast } from '../../context/ToastContext';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  [index: number]: SpeechRecognitionAlternativeLike;
  length: number;
}

interface SpeechRecognitionEventLike {
  results: {
    [index: number]: SpeechRecognitionResultLike;
    length: number;
  };
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onstart: (() => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

interface VoiceMicButtonProps {
  onTranscript: (text: string) => void;
  lang?: 'en-IN' | 'hi-IN';
  title?: string;
  className?: string;
  size?: 'sm' | 'md';
}

export const VoiceMicButton: React.FC<VoiceMicButtonProps> = ({
  onTranscript,
  lang = 'en-IN',
  title = 'Voice search (Hindi / English)',
  className = '',
  size = 'sm',
}) => {
  const { notify } = useToast();
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore stop errors on unmount
      }
      recognitionRef.current = null;
    };
  }, []);

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();

    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      notify(
        'Voice search is not supported on this browser/device. Try Chrome or Edge.',
        'info'
      );
      return;
    }

    try {
      const recognition = new Ctor();
      recognitionRef.current = recognition;
      recognition.lang = lang;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      recognition.onstart = () => {
        setListening(true);
      };

      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim() || '';
        if (transcript) {
          onTranscript(transcript);
          notify(`Heard: "${transcript}"`, 'success');
        }
      };

      recognition.onerror = (event) => {
        const err = event?.error || '';
        if (err === 'not-allowed' || err === 'service-not-allowed') {
          notify('Microphone permission denied. Please allow mic access to use voice search.', 'error');
        } else if (err === 'no-speech') {
          notify('No speech detected. Tap the mic and speak clearly.', 'info');
        } else if (err !== 'aborted') {
          notify('Could not capture voice right now. Please try again.', 'info');
        }
        setListening(false);
      };

      recognition.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };

      recognition.start();
    } catch {
      setListening(false);
      notify('Could not start voice input on this device.', 'info');
    }
  };

  const dims = size === 'md' ? 'h-9 w-9' : 'h-8 w-8';

  return (
    <button
      type="button"
      onClick={handleToggle}
      title={listening ? 'Listening... Tap to stop' : title}
      aria-label={listening ? 'Stop voice listening' : title}
      className={`relative inline-flex ${dims} shrink-0 items-center justify-center rounded-lg transition cursor-pointer ${
        listening
          ? 'bg-rose-600 text-white shadow-sm ring-2 ring-rose-400/70 animate-pulse'
          : 'bg-orange-50 text-orange-700 hover:bg-orange-100 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:bg-orange-500/25'
      } ${className}`}
    >
      {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
      {listening && (
        <span className="pointer-events-none absolute -inset-0.5 rounded-lg border border-rose-400 animate-ping opacity-60" />
      )}
    </button>
  );
};
