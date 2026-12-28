import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

type Toast = { id: number; text: string; action?: { label: string; run: () => void }; error?: boolean };
type UI = {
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
  const n = useRef(0);
  const toast = useCallback((text: string, action?: Toast["action"], error?: boolean) => {
    const id = ++n.current;
    setToasts((t) => [...t.slice(-2), { id, text, action, error }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 6000 : 4000);
  }, []);
  return (
    <UIContext.Provider value={{ toast, openTask, taskId, openCapture: () => setCaptureOpen(true), captureOpen, setCaptureOpen }}>
      {children}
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
