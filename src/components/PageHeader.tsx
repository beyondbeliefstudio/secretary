import type { ReactNode } from "react";

export function Status({ tone = "neutral", children }: { tone?: "good" | "warn" | "neutral"; children: ReactNode }) {
  return (
    <span className={`status status-${tone}`}>
      <span className="status-dot" aria-hidden="true" />
      {children}
    </span>
  );
}

/** Title row with an optional status pill, actions on the right, and underline tabs below. */
export default function PageHeader({
  title,
  status,
  actions,
  tabs,
}: {
  title: ReactNode;
  status?: ReactNode;
  actions?: ReactNode;
  tabs?: { id: string; label: string; count?: number }[] & { active?: string; onChange?: (id: string) => void };
}) {
  return (
    <header className="page-header">
      <div className="page-header-row">
        <h1 className="page-title">{title}</h1>
        {status}
        {actions && <div className="page-actions">{actions}</div>}
      </div>
      {tabs && (
        <div className="tabs" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tabs.active === t.id}
              className={`tab-link${tabs.active === t.id ? " is-active" : ""}`}
              onClick={() => tabs.onChange?.(t.id)}
            >
              {t.label}
              {t.count !== undefined && <span className="tab-count">{t.count}</span>}
            </button>
          ))}
        </div>
      )}
    </header>
  );
}

/** Helper to build the tabs prop with its active id and handler attached. */
export function makeTabs(items: { id: string; label: string; count?: number }[], active: string, onChange: (id: string) => void) {
  return Object.assign([...items], { active, onChange });
}
