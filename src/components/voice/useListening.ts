"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// TypeScript's DOM types have SpeechRecognitionResultList but not SpeechRecognition itself: the part we use.
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: ((event: { results: SpeechRecognitionResultList }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type RecognitionClass = new () => Recognition;

const recognitionClass = (): RecognitionClass | undefined => {
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

// Feature 05, word for word.
const ERRORS: Record<string, string> = {
  "not-allowed": "Iva cannot hear you: the browser blocked the microphone. Allow it in the address bar and try again.",
  "no-speech": "Iva did not hear anything. Press the mic and speak.",
};
const OTHER_ERROR = "Voice is not working right now. Type your question instead.";

/** The browser's speech recognition (en-NG): interim words go to `onWords`; a final result not stopped by the person goes to `onFinal`. */
export function useListening({ onWords, onFinal }: { onWords: (text: string) => void; onFinal: (text: string) => void }) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const stoppedByPerson = useRef(false);

  useEffect(() => {
    // window exists only after hydration, so support can only be known in an effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported(recognitionClass() !== undefined);
  }, []);

  const start = useCallback(() => {
    const Klass = recognitionClass();
    if (!Klass || recognition.current) return;
    const r = new Klass();
    r.lang = "en-NG";
    r.interimResults = true;
    r.continuous = false;
    let finalText = "";
    r.onresult = (event) => {
      const results = Array.from(event.results);
      const text = results.map((res) => res[0].transcript).join("").trim();
      onWords(text);
      if (results.at(-1)?.isFinal) finalText = text;
    };
    r.onerror = (event) => {
      if (event.error !== "aborted") setError(ERRORS[event.error] ?? OTHER_ERROR);
    };
    r.onend = () => {
      recognition.current = null;
      setListening(false);
      if (finalText && !stoppedByPerson.current) onFinal(finalText);
    };
    stoppedByPerson.current = false;
    setError(null);
    recognition.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      recognition.current = null;
      setError(OTHER_ERROR);
    }
  }, [onWords, onFinal]);

  /** Stop and keep the words without sending. */
  const stop = useCallback(() => {
    stoppedByPerson.current = true;
    recognition.current?.stop();
  }, []);

  return { supported, listening, error, start, stop, clearError: () => setError(null) };
}
