import { useRef, useState } from "react";
import { useAction } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useKey } from "../session";
import { friendlyError } from "./errors";

// Browser dictation as a fallback when no transcription key is set
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};
const SR: (new () => Recognition) | undefined =
  (window as unknown as { SpeechRecognition?: new () => Recognition }).SpeechRecognition ??
  (window as unknown as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition;

/** Records until stopped, then transcribes on the server (or uses browser dictation as a fallback). */
export function useRecorder(onText: (text: string) => void, serverStt: boolean) {
  const key = useKey();
  const transcribe = useAction(api.app.transcribeAudio);
  const [state, setState] = useState<"idle" | "recording" | "working">("idle");
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const speech = useRef<Recognition | null>(null);
  const tick = useRef<number | null>(null);

  const supported = serverStt ? typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices : !!SR;

  const start = async () => {
    setError("");
    if (!serverStt) {
      if (!SR) return;
      const r = new SR();
      r.lang = "en-US";
      r.interimResults = false;
      r.continuous = true;
      r.onresult = (e) => onText(Array.from(e.results).map((x) => x[0].transcript).join(" "));
      r.onend = () => setState("idle");
      r.onerror = () => setState("idle");
      speech.current = r;
      setState("recording");
      r.start();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find((m) => MediaRecorder.isTypeSupported?.(m)) ?? "";
      const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (tick.current) clearInterval(tick.current);
        const blob = new Blob(chunks, { type: r.mimeType || mime || "audio/mp4" });
        if (blob.size < 1500) {
          setState("idle");
          return;
        }
        setState("working");
        try {
          const text = await transcribe({ key, audio: await blob.arrayBuffer(), mime: blob.type });
          if (text) onText(text);
          else setError("Didn't catch anything.");
        } catch (e) {
          setError(friendlyError(e, "Transcription failed."));
        } finally {
          setState("idle");
        }
      };
      rec.current = r;
      r.start();
      setSeconds(0);
      tick.current = window.setInterval(() => setSeconds((s) => s + 1), 1000);
      setState("recording");
    } catch {
      setError("Microphone access was blocked.");
      setState("idle");
    }
  };

  const stop = () => {
    if (speech.current && state === "recording" && !serverStt) speech.current.stop();
    if (rec.current && rec.current.state === "recording") rec.current.stop();
  };

  return { state, error, seconds, supported, start, stop, toggle: () => (state === "recording" ? stop() : state === "idle" ? void start() : undefined) };
}
