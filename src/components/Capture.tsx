import { useEffect, useRef, useState } from "react";
import { useAction } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useKey } from "../session";
import { useHome } from "../lib/store";
import { useUI } from "../lib/ui";
import { routeLabel, whereText } from "../lib/where";
import { friendlyError } from "../lib/errors";
import { useRecorder } from "../lib/useRecorder";
import Icon from "./Icon";

const KINDS = [
  { id: "auto", label: "Auto", hint: "Anything: tasks, list items, notes, changes" },
  { id: "today", label: "Today", hint: "Something to do today" },
  { id: "task", label: "Task", hint: "Something to do" },
  { id: "list", label: "List", hint: "What goes on the list?" },
  { id: "note", label: "Note", hint: "A fact to remember" },
  { id: "done", label: "Done", hint: "What did you finish?" },
] as const;
type Kind = (typeof KINDS)[number]["id"];

/** The capture box. Docked in the top bar on desktop, a sheet on phones. */
export function CaptureBox({ autoFocus, onSent, compact }: { autoFocus?: boolean; onSent?: () => void; compact?: boolean }) {
  const key = useKey();
  const { lists, transcription } = useHome();
  const { toast } = useUI();
  const send = useAction(api.app.send);
  const [text, setText] = useState("");
  const [kind, setKind] = useState<Kind>("auto");
  const [list, setList] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [focused, setFocused] = useState(!!autoFocus);
  const box = useRef<HTMLTextAreaElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const rec = useRecorder((t) => setText((x) => (x.trim() ? `${x.trim()} ${t}` : t)), transcription);

  useEffect(() => {
    if (autoFocus) box.current?.focus();
  }, [autoFocus]);

  const submit = async () => {
    const note = text.trim();
    if (!note || busy) return;
    setBusy(true);
    try {
      const r = await send({ key, text: note, ...(kind !== "auto" ? { kind } : {}), ...(kind === "list" && list ? { list } : {}) });
      const w = whereText(r.where);
      toast(w.text ? `${r.message} (${w.text})` : r.message, w.route ? { label: routeLabel[w.route], run: () => (window.location.hash = w.route!) } : undefined);
      setText("");
      setKind("auto");
      setList(null);
      onSent?.();
    } catch (e) {
      toast(friendlyError(e, "Couldn't file that."), undefined, true);
    } finally {
      setBusy(false);
    }
  };

  const keep = (e: React.MouseEvent) => e.preventDefault(); // chips don't steal focus
  const showChips = compact ? focused || kind !== "auto" || !!text : true;

  return (
    <div
      className={`capture${compact ? " is-compact" : ""}`}
      ref={wrap}
      onFocus={() => setFocused(true)}
      onBlur={(e) => !wrap.current?.contains(e.relatedTarget as Node) && setFocused(false)}
    >
      <form
        className={`capture-bar${rec.state === "recording" ? " is-recording" : ""}`}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {rec.supported && (
          <button
            type="button"
            className="capture-mic"
            onMouseDown={keep}
            onClick={rec.toggle}
            disabled={rec.state === "working"}
            aria-label={rec.state === "recording" ? "Stop recording" : "Record a note"}
            aria-pressed={rec.state === "recording"}
          >
            {rec.state === "working" ? <span className="spinner spinner-dark" aria-hidden="true" /> : <Icon name={rec.state === "recording" ? "stop" : "mic"} />}
          </button>
        )}
        {kind !== "auto" && (
          <span className="kind-badge">
            {KINDS.find((k) => k.id === kind)!.label}
            {kind === "list" && list ? `: ${list}` : ""}
          </span>
        )}
        <textarea
          ref={box}
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={rec.state === "recording" ? `Listening... ${rec.seconds}s, tap stop when done` : rec.state === "working" ? "Transcribing..." : KINDS.find((k) => k.id === kind)!.hint}
          aria-label="Tell your secretary something"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
        />
        <button className="capture-send" disabled={busy || !text.trim()} aria-label="Send">
          {busy ? <span className="spinner" aria-hidden="true" /> : <Icon name="send" />}
        </button>
      </form>
      {rec.error && <p className="capture-error">{rec.error}</p>}
      {showChips && (
        <div className="capture-chips">
          <div className="chip-row" role="radiogroup" aria-label="What is this?">
            {KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                role="radio"
                aria-checked={kind === k.id}
                className={`chip chip-sm${kind === k.id ? " is-on" : ""}`}
                onMouseDown={keep}
                onClick={() => {
                  setKind(k.id);
                  if (k.id !== "list") setList(null);
                  box.current?.focus();
                }}
              >
                {k.label}
              </button>
            ))}
          </div>
          {kind === "list" && (
            <div className="chip-row" role="radiogroup" aria-label="Which list?">
              {lists.map((l) => (
                <button
                  key={l.name}
                  type="button"
                  role="radio"
                  aria-checked={list === l.name}
                  className={`chip chip-sm chip-list${list === l.name ? " is-on" : ""}`}
                  onMouseDown={keep}
                  onClick={() => {
                    setList(l.name);
                    box.current?.focus();
                  }}
                >
                  {l.name}
                </button>
              ))}
              <button
                type="button"
                role="radio"
                aria-checked={list === null}
                className={`chip chip-sm chip-list${list === null ? " is-on" : ""}`}
                onMouseDown={keep}
                onClick={() => setList(null)}
              >
                New or let Claude pick
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Phone: a round button that opens the capture sheet. */
export function CaptureFab({ onDump }: { onDump: () => void }) {
  const { captureOpen, setCaptureOpen } = useUI();
  return (
    <>
      <button className="fab" aria-label="Add something" onClick={() => setCaptureOpen(true)}>
        <Icon name="plus" size={26} />
      </button>
      {captureOpen && (
        <div className="sheet-overlay sheet-overlay-bottom" onMouseDown={(e) => e.target === e.currentTarget && setCaptureOpen(false)}>
          <div className="capture-sheet" role="dialog" aria-modal="true" aria-label="Add something">
            <div className="capture-sheet-head">
              <span className="capture-sheet-title">What's on your mind?</span>
              <button className="icon-btn" aria-label="Close" onClick={() => setCaptureOpen(false)}>
                <Icon name="close" />
              </button>
            </div>
            <CaptureBox autoFocus onSent={() => setCaptureOpen(false)} />
            <button
              className="dump-link"
              onClick={() => {
                setCaptureOpen(false);
                onDump();
              }}
            >
              <Icon name="dump" size={16} />
              Got a lot on your mind? Do a brain dump
              <Icon name="right" size={14} />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
