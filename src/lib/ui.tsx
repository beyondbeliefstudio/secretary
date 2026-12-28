import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

type Toast = { id: number; text: string; action?: { label: string; run: () => void }; error?: boolean };
export type Result = { lines: string[]; summary: string; route: string | null };
type UI = {
  showResult: (r: Result) => void;
  toast: (text: string, action?: Toast["action"], error?: boolean) => void;
  openTask: (id: string | null) => void;
  taskId: string | null;
  openCapture: () => void;
  captureOpen: boolean;
  setCaptureOpen: (o: boolean) => void;
};

const UIContext = createContext<UI | null>(null);

export function UIProvider({ children, taskId, openTask }: { children: ReactNode; taskId: string | null; openTask: (id: string | null) => void }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const resultTimer = useRef<number | null>(null);
  const showResult = useCallback((r: Result) => {
    setResult(r);
    if (resultTimer.current) clearTimeout(resultTimer.current);
    resultTimer.current = window.setTimeout(() => setResult(null), 15000);
  }, []);
  const n = useRef(0);
  const toast = useCallback((text: string, action?: Toast["action"], error?: boolean) => {
    const id = ++n.current;
    setToasts((t) => [...t.slice(-2), { id, text, action, error }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 6000 : 4000);
  }, []);
  return (
    <UIContext.Provider value={{ showResult, toast, openTask, taskId, openCapture: () => setCaptureOpen(true), captureOpen, setCaptureOpen }}>
      {children}
      {result && <ResultCard result={result} onClose={() => setResult(null)} />}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast${t.error ? " is-error" : ""}`}>
            <span>{t.text}</span>
            {t.action && (
              <button
                className="toast-action"
                onClick={() => {
                  t.action!.run();
                  setToasts((x) => x.filter((y) => y.id !== t.id));
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </UIContext.Provider>
  );
}

export function useUI() {
  const u = useContext(UIContext);
  if (!u) throw new Error("useUI outside UIProvider");
  return u;
}

const ROUTE_LABEL: Record<string, string> = { inbox: "Open Inbox", upcoming: "See Upcoming", today: "See Today", lists: "See lists", notes: "See notes" };

/** What the + box just did, line by line: "Today: Buy milk", "Changed: Call HVAC (set for Fri, +2 steps)". */
function ResultCard({ result, onClose }: { result: Result; onClose: () => void }) {
  const rows = result.lines.map((l) => {
    const i = l.indexOf(": ");
    return i > 0 ? { kind: l.slice(0, i), text: l.slice(i + 2) } : { kind: "", text: l };
  });
  return (
    <div className="result-card" role="status" aria-live="polite">
      <div className="result-head">
        <span className="result-title">{rows.length ? `Done: ${rows.length} ${rows.length === 1 ? "change" : "changes"}` : "Nothing changed"}</span>
        <button className="icon-btn" aria-label="Close" onClick={onClose}>
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
      </div>
      {rows.length ? (
        <ul className="result-list">
          {rows.map((r, i) => (
            <li key={i}>
              {r.kind && <span className="result-kind">{r.kind}</span>}
              <span className="result-text">{r.text}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="result-text">{result.summary}</p>
      )}
      {result.route && (
        <button
          className="btn btn-small result-go"
          onClick={() => {
            window.location.hash = result.route!;
            onClose();
          }}
        >
          {ROUTE_LABEL[result.route] ?? "Open"}
        </button>
      )}
    </div>
  );
}
