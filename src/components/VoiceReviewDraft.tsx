import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Square, X } from "lucide-react";
import { finalVoiceDraft, type VoiceResults } from "@/lib/voice-review-draft";

type LocalRecognition = {
  processLocally?: boolean;
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: { results: VoiceResults }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};

type VoiceWindow = Window & {
  SpeechRecognition?: new () => LocalRecognition;
  webkitSpeechRecognition?: new () => LocalRecognition;
};

export function VoiceReviewDraft({ onApply }: { onApply: (text: string) => void }) {
  const recognition = useRef<LocalRecognition | null>(null);
  const timeout = useRef<number | null>(null);
  const [phase, setPhase] = useState<"idle" | "listening" | "finishing">("idle");
  const [transcript, setTranscript] = useState("");
  const [message, setMessage] = useState("");

  const release = useCallback((abort: boolean) => {
    if (timeout.current !== null) window.clearTimeout(timeout.current);
    timeout.current = null;
    const current = recognition.current;
    recognition.current = null;
    if (!current) return;
    current.onresult = null;
    current.onerror = null;
    current.onend = null;
    if (abort) {
      try {
        current.abort();
      } catch {
        // The recogniser may already have ended.
      }
    }
  }, []);

  useEffect(() => {
    const discard = () => {
      if (!recognition.current) return;
      release(true);
      setPhase("idle");
      setTranscript("");
      setMessage("Voice input stopped. Start again when ready.");
    };
    const visibility = () => {
      if (document.visibilityState !== "visible") discard();
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", discard);
    return () => {
      release(true);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", discard);
    };
  }, [release]);

  function start() {
    if (recognition.current) return;
    setTranscript("");
    setMessage("");
    const browser = window as VoiceWindow;
    const Recognition = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!window.isSecureContext || !Recognition) {
      setMessage(
        "On-device voice input is unavailable. Type or use your device keyboard dictation.",
      );
      return;
    }
    try {
      const current = new Recognition();
      if (!("processLocally" in current)) {
        setMessage("This browser does not support private on-device recognition. Use typing.");
        return;
      }
      current.processLocally = true;
      if (current.processLocally !== true) {
        setMessage("Private recognition could not be enabled. Use typing.");
        return;
      }
      current.lang = "en-GB";
      current.continuous = false;
      current.interimResults = false;
      current.maxAlternatives = 1;
      recognition.current = current;
      let hasText = false;
      current.onresult = (event) => {
        if (recognition.current !== current) return;
        const draft = finalVoiceDraft(event.results);
        if (draft === null) {
          release(true);
          setPhase("idle");
          setTranscript("");
          setMessage("The dictated question is too long or incomplete. Try a shorter question.");
          return;
        }
        if (!draft) return;
        hasText = true;
        setTranscript(draft);
      };
      current.onerror = () => {
        if (recognition.current !== current) return;
        release(true);
        setPhase("idle");
        setTranscript("");
        setMessage(
          "Private recognition failed. Check microphone access and your UK English language pack, or type instead.",
        );
      };
      current.onend = () => {
        if (recognition.current !== current) return;
        release(false);
        setPhase("idle");
        setMessage(
          hasText
            ? "Check the recognised text before using it as your question."
            : "No final words were recognised. Try again or type your question.",
        );
      };
      setPhase("listening");
      timeout.current = window.setTimeout(() => {
        if (recognition.current !== current) return;
        release(true);
        setPhase("idle");
        setTranscript("");
        setMessage("Voice input timed out. Try a shorter question.");
      }, 45000);
      current.start();
    } catch {
      release(true);
      setPhase("idle");
      setMessage("Private recognition could not start. Type your question instead.");
    }
  }

  function finish() {
    const current = recognition.current;
    if (!current) return;
    try {
      setPhase("finishing");
      current.stop();
    } catch {
      cancel();
    }
  }

  function cancel() {
    release(true);
    setPhase("idle");
    setTranscript("");
    setMessage("Voice draft discarded.");
  }

  return (
    <section className="space-y-3 rounded-xl border border-border p-4">
      <div>
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Mic size={16} aria-hidden="true" /> Dictate a draft question
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Optional UK English voice input uses on-device recognition only, where supported. Haccora
          does not record or upload audio. Avoid names, health details and customer information.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-secondary min-h-11 px-3 text-sm"
          disabled={phase !== "idle"}
          onClick={start}
        >
          <Mic size={15} aria-hidden="true" /> Start dictation
        </button>
        {phase !== "idle" && (
          <button
            type="button"
            className="btn-secondary min-h-11 px-3 text-sm"
            disabled={phase === "finishing"}
            onClick={finish}
          >
            <Square size={14} aria-hidden="true" /> Finish
          </button>
        )}
        {(phase !== "idle" || transcript) && (
          <button type="button" className="btn-secondary min-h-11 px-3 text-sm" onClick={cancel}>
            <X size={15} aria-hidden="true" /> Discard
          </button>
        )}
      </div>
      <p role="status" className="text-xs text-muted-foreground">
        {phase === "listening"
          ? "Listening — speak clearly, then finish. Limit 45 seconds."
          : phase === "finishing"
            ? "Finishing recognition…"
            : message}
      </p>
      {phase === "idle" && transcript && (
        <div className="space-y-2 rounded-lg bg-muted/30 p-3">
          <p className="break-words text-sm">{transcript}</p>
          <button
            type="button"
            className="btn-secondary min-h-11 text-sm"
            onClick={() => {
              onApply(transcript);
              setTranscript("");
              setMessage("Draft updated. Check the question and confirm separately.");
            }}
          >
            Replace question with this draft
          </button>
        </div>
      )}
    </section>
  );
}
