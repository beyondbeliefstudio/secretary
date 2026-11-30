import { useEffect, useRef, useState } from "react";
import { useAction, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useKey } from "../session";
import { friendlyError } from "../lib/errors";
import Icon from "./Icon";
import { localDate } from "../lib/dates";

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

const KINDS = [
  { id: "auto", label: "Auto", placeholder: "" },
  { id: "task", label: "Task", placeholder: "What needs doing?" },
  { id: "reminder", label: "Reminder", placeholder: "Remind me to... (and when)" },
  { id: "note", label: "Note", placeholder: "What should I remember?" },
  { id: "list", label: "List", placeholder: "What goes on the list?" },
  { id: "event", label: "Event", placeholder: "What and when?" },
  { id: "done", label: "Done", placeholder: "What did you finish?" },
] as const;
type Kind = (typeof KINDS)[number]["id"];

/** The always-there capture box. Works exactly like the Action button, with an optional type. */
export default function Compose() {
  const key = useKey();
  const send = useAction(api.app.send);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [hint, setHint] = useState(0);
  const [reply, setReply] = useState<{ text: string; error?: boolean } | null>(null);
  const [kind, setKind] = useState<Kind>("auto");
  const [list, setList] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const counts = useQuery(api.app.counts, { key, date: localDate() });
  const ref = useRef<HTMLTextAreaElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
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
      const message = await send({
        key,
        text: note,
        ...(kind !== "auto" ? { kind } : {}),
        ...(kind === "list" && list ? { list } : {}),
      });
      setReply({ text: message });
      setText("");
      setKind("auto");
      setList(null);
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

  const showKinds = focused || kind !== "auto";
  const placeholder = listening ? "Listening..." : KINDS.find((k) => k.id === kind)!.placeholder || HINTS[hint];
  // Chips use onMouseDown preventDefault so tapping them doesn't blur the text box
  const keep = (e: React.MouseEvent) => e.preventDefault();

  return (
    <div
      className="compose-wrap"
      ref={wrap}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!wrap.current?.contains(e.relatedTarget as Node)) setFocused(false);
      }}
    >
      <div className="compose-pop">
        {showKinds && (
          <div className="compose-kinds">
            <div className="kind-row" role="radiogroup" aria-label="What is this?">
              {KINDS.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  role="radio"
                  aria-checked={kind === k.id}
                  className={`kind${kind === k.id ? " is-on" : ""}`}
                  onMouseDown={keep}
                  onClick={() => {
                    setKind(k.id);
                    if (k.id !== "list") setList(null);
                    ref.current?.focus();
                  }}
                >
                  {k.label}
                </button>
              ))}
            </div>
            {kind === "list" && (
              <div className="kind-row" role="radiogroup" aria-label="Which list?">
                {(counts?.lists ?? []).map((l) => (
                  <button
                    key={l.name}
                    type="button"
                    role="radio"
                    aria-checked={list === l.name}
                    className={`kind kind-list${list === l.name ? " is-on" : ""}`}
                    onMouseDown={keep}
                    onClick={() => {
                      setList(l.name);
                      ref.current?.focus();
                    }}
                  >
                    {l.name}
                  </button>
                ))}
                <button
                  type="button"
                  role="radio"
                  aria-checked={list === null}
                  className={`kind kind-list${list === null ? " is-on" : ""}`}
                  onMouseDown={keep}
                  onClick={() => {
                    setList(null);
                    ref.current?.focus();
                  }}
                >
                  New or let Claude pick
                </button>
              </div>
            )}
          </div>
        )}
        {reply && (
        <p className={`compose-reply${reply.error ? " is-error" : ""}`} role="status">
          {!reply.error && <Icon name="check" size={16} />}
          {reply.text}
          <button className="reply-close" aria-label="Dismiss" onClick={() => setReply(null)}>
            <Icon name="close" size={14} />
          </button>
        </p>
      )}
      </div>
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
        {kind !== "auto" && (
          <span className="kind-badge">
            {KINDS.find((k) => k.id === kind)!.label}
            {kind === "list" && list ? `: ${list}` : ""}
          </span>
        )}
        <label className="sr-only" htmlFor="compose">
          Tell your secretary something
        </label>
        <textarea
          id="compose"
          ref={ref}
          rows={1}
          value={text}
          placeholder={placeholder}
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
