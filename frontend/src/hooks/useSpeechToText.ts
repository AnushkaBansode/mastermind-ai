import { useCallback, useEffect, useRef, useState } from 'react';
import type { SupportedLanguage } from '../types/grievance';

const SPEECH_LOCALE: Record<SupportedLanguage, string> = {
  en: 'en-IN',
  mr: 'mr-IN',
  hi: 'hi-IN',
};

export type SpeechErrorKind =
  | null
  | 'unsupported'
  | 'permission_denied'
  | 'no_speech'
  | 'network'
  | 'unknown';

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface BrowserSpeechRecognitionErrorEvent {
  error: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

/**
 * Modular Web Speech API dictation hook (swappable later for a backend STT service).
 * Provides honest feature detection and graceful error handling without claiming
 * universal browser/language support.
 */
export function useSpeechToText(options: {
  language: SupportedLanguage;
  onTranscriptChunk: (finalText: string) => void;
}) {
  const { language, onTranscriptChunk } = options;
  const [isSupported] = useState<boolean>(() => getSpeechRecognitionCtor() !== null);
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [errorKind, setErrorKind] = useState<SpeechErrorKind>(null);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const callbackRef = useRef(onTranscriptChunk);
  callbackRef.current = onTranscriptChunk;

  const stop = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore already-stopped errors
    }
    setIsListening(false);
    setInterimText('');
  }, []);

  const start = useCallback(() => {
    setErrorKind(null);
    setInterimText('');

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setErrorKind('unsupported');
      return;
    }

    try {
      recognitionRef.current?.abort();
    } catch {
      // Ignore abort errors
    }

    const recognition = new Ctor();
    recognition.lang = SPEECH_LOCALE[language];
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event: BrowserSpeechRecognitionEvent) => {
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const text = res[0]?.transcript ?? '';
        if (res.isFinal) {
          finalChunk += text;
        } else {
          interim += text;
        }
      }
      setInterimText(interim.trim());
      if (finalChunk.trim()) {
        callbackRef.current(finalChunk.trim());
      }
    };

    recognition.onerror = (event: BrowserSpeechRecognitionErrorEvent) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setErrorKind('permission_denied');
      } else if (event.error === 'no-speech') {
        setErrorKind('no_speech');
      } else if (event.error === 'network') {
        setErrorKind('network');
      } else if (event.error !== 'aborted') {
        setErrorKind('unknown');
      }
      setIsListening(false);
      setInterimText('');
    };

    recognition.onend = () => {
      setIsListening(false);
      setInterimText('');
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsListening(true);
    } catch {
      setErrorKind('unknown');
      setIsListening(false);
    }
  }, [language]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  return {
    isSupported,
    isListening,
    interimText,
    errorKind,
    locale: SPEECH_LOCALE[language],
    start,
    stop,
    clearError: () => setErrorKind(null),
  };
}
