import { useEffect, useRef, useState } from "react";
import { useAction } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useKey } from "../session";
import { friendlyError } from "../lib/errors";
import Icon from "./Icon";

// Browser dictation (Chrome, Edge and Safari expose it under a prefixed name)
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
const SpeechRecognition: (new () => Recognition) | undefined =
  (window as unknown as { SpeechRecognition?: new () => Recognition }).SpeechRecognition ??
  (window as unknown as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition;

const HINTS = [
  "Remind me tomorrow to...",
  "Add to a gift list...",
  "Bento is 3h today",
  "I finished the follow-up",
  "Every Monday, do outreach",
];

/** The always-there capture pill. Works exactly like the Action button. */
export default function Compose() {
  const key = useKey();
  const send = useAction(api.app.send);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [hint, setHint] = useState(0);
  const [reply, setReply] = useState<{ text: string; error?: boolean } | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  const rec = useRef<Recognition | null>(null);

  useEffect(() => {
    const t = setInterval(() => setHint((h) => (h + 1) % HINTS.length), 4000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!reply || reply.error) return;
    const t = setTimeout(() => setReply(null), 9000);
    return () => clearTimeout(t);
  }, [reply]);

  const submit = async (value = text) => {
    const note = value.trim();
    if (!note || busy) return;
    setBusy(true);
    setReply(null);
    try {
      const message = await send({ key, text: note });
      setReply({ text: message });
      setText("");
    } catch (e) {
      setReply({ text: friendlyError(e, "Couldn't send that."), error: true });
    } finally {
      setBusy(false);
    }
  };

  const toggleMic = () => {
    if (!SpeechRecognition) return;
    if (listening) {
      rec.current?.stop();
      return;
    }
    const r = new SpeechRecognition();
    r.lang = "en-US";
    r.interimResults = true;
    r.continuous = false;
    const base = text ? text.trimEnd() + " " : "";
    r.onresult = (e) => {
      const said = Array.from(e.results)
        .map((res) => res[0].transcript)
        .join("");
      setText(base + said);
    };
    r.onend = () => {
      setListening(false);
      ref.current?.focus();
    };
    r.onerror = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  };

  return (
    <div className="compose-wrap">
      {reply && (
        <p className={`compose-reply${reply.error ? " is-error" : ""}`} role="status">
          {!reply.error && <Icon name="check" size={16} />}
          {reply.text}
          <button className="reply-close" aria-label="Dismiss" onClick={() => setReply(null)}>
            <Icon name="close" size={14} />
          </button>
        </p>
      )}
      <form
        className={`compose${busy ? " is-busy" : ""}${listening ? " is-listening" : ""}`}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {SpeechRecognition && (
          <button
            type="button"
            className="mic"
            aria-label={listening ? "Stop dictation" : "Dictate a note"}
            aria-pressed={listening}
            onClick={toggleMic}
          >
            <Icon name="mic" />
          </button>
        )}
        <label className="sr-only" htmlFor="compose">
          Tell your secretary something
        </label>
        <textarea
          id="compose"
          ref={ref}
          rows={1}
          value={text}
          placeholder={listening ? "Listening..." : HINTS[hint]}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
        />
        <button className="send" disabled={busy || !text.trim()} aria-label={busy ? "Filing" : "Send"}>
          {busy ? <span className="spinner" aria-hidden="true" /> : <Icon name="send" />}
        </button>
      </form>
    </div>
  );
}
