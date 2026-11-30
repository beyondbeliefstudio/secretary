import { Component, useEffect, useState, type ReactNode } from "react";
import { useConvex, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import { KeyContext, loadKey, saveKey, useKey } from "./session";
import { AREAS, areaClass } from "./lib/areas";
import { localDate } from "./lib/dates";
import Compose from "./components/Compose";
import Icon from "./components/Icon";
import TodayPage from "./pages/TodayPage";
import TasksPage from "./pages/TasksPage";
import ListsPage from "./pages/ListsPage";
import WeekPage from "./pages/WeekPage";
import NotesPage from "./pages/NotesPage";
import SettingsPage from "./pages/SettingsPage";

export type Page = "today" | "tasks" | "lists" | "week" | "notes" | "settings";

const PAGES: { id: Page; label: string }[] = [
  { id: "today", label: "Plan" },
  { id: "tasks", label: "Tasks" },
  { id: "lists", label: "Lists" },
  { id: "week", label: "Week" },
  { id: "notes", label: "Notes" },
];

function pageFromHash(): Page {
  const h = window.location.hash.replace("#", "");
  return ([...PAGES.map((p) => p.id), "settings"] as Page[]).find((p) => p === h) ?? "today";
}

export default function App() {
  const [key, setKey] = useState(loadKey);
  const [verified, setVerified] = useState(false);
  const [page, setPage] = useState<Page>(pageFromHash);
  const [taskArea, setTaskArea] = useState("all");
  const [listFocus, setListFocus] = useState<string | null>(null);
  // Which day the Plan page shows. After 8 p.m. it opens on tomorrow, since that's when the next day gets planned.
  const [planDay, setPlanDay] = useState<"today" | "tomorrow">(() =>
    Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(new Date())) >= 20
      ? "tomorrow"
      : "today",
  );
  const convex = useConvex();

  useEffect(() => {
    const onHash = () => setPage(pageFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!key) return;
    convex
      .query(api.app.check, { key })
      .then((r) => {
        if (cancelled) return;
        if (r.ok) setVerified(true);
        else {
          saveKey("");
          setKey("");
        }
      })
      .catch(() => {
        if (!cancelled) setVerified(false);
      });
    return () => {
      cancelled = true;
    };
  }, [key, convex]);

  const signOut = () => {
    saveKey("");
    setKey("");
    setVerified(false);
  };

  if (!key || !verified) {
    return (
      <Login
        checking={!!key && !verified}
        onDone={(k) => {
          saveKey(k);
          setKey(k);
          setVerified(true);
        }}
      />
    );
  }

  const go = (p: Page) => {
    window.location.hash = p;
    setPage(p);
    window.scrollTo({ top: 0 });
  };

  return (
    <KeyContext.Provider value={key}>
      <div className="shell">
        <Sidebar
          page={page}
          taskArea={taskArea}
          go={go}
          openArea={(a) => {
            setTaskArea(a);
            go("tasks");
          }}
          listFocus={listFocus}
          openTomorrow={() => {
            setPlanDay("tomorrow");
            go("today");
          }}
          openList={(name) => {
            setListFocus(name);
            go("lists");
          }}
        />

        <div className="workspace">
          <header className="topbar">
            <div className="topbar-brand">
              <BrandMark />
              <span className="brand">Secretary</span>
            </div>
            <Compose />
            <button
              className={`icon-btn topbar-settings${page === "settings" ? " is-active" : ""}`}
              aria-label="Settings"
              onClick={() => go("settings")}
            >
              <Icon name="settings" />
            </button>
          </header>

          <main className="main">
            <ErrorBoundary onSignOut={signOut}>
              {page === "today" && <TodayPage which={planDay} setWhich={setPlanDay} />}
              {page === "tasks" && <TasksPage area={taskArea} setArea={setTaskArea} />}
              {page === "lists" && <ListsPage focus={listFocus} setFocus={setListFocus} />}
              {page === "week" && <WeekPage />}
              {page === "notes" && <NotesPage />}
              {page === "settings" && <SettingsPage onSignOut={signOut} />}
            </ErrorBoundary>
          </main>
        </div>

        <nav className="tabbar" aria-label="Pages">
          {PAGES.map((p) => (
            <button
              key={p.id}
              className={`tab${page === p.id ? " is-active" : ""}`}
              aria-current={page === p.id ? "page" : undefined}
              onClick={() => go(p.id)}
            >
              <Icon name={p.id === "today" ? "calendar" : p.id} size={21} />
              <span>{p.label}</span>
            </button>
          ))}
        </nav>
      </div>
    </KeyContext.Provider>
  );
}

function Sidebar({
  page,
  taskArea,
  go,
  openArea,
  openList,
  listFocus,
  openTomorrow,
}: {
  page: Page;
  taskArea: string;
  go: (p: Page) => void;
  openArea: (a: string) => void;
  openList: (name: string | null) => void;
  listFocus: string | null;
  openTomorrow: () => void;
}) {
  const key = useKey();
  const counts = useQuery(api.app.counts, { key, date: localDate() });
  const badge: Partial<Record<Page, number | undefined>> = {
    today: counts?.due_today,
    tasks: counts?.open,
    lists: counts?.list_items,
    notes: counts?.notes,
  };

  return (
    <aside className="sidebar" aria-label="Navigation">
      <div className="workspace-head">
        <BrandMark />
        <div>
          <div className="workspace-name">Secretary</div>
          <div className="workspace-sub">Chris's day</div>
        </div>
      </div>

      <nav className="side-group">
        {PAGES.map((p) => (
          <button
            key={p.id}
            className={`side-link${
              page === p.id && !(p.id === "tasks" && taskArea !== "all") && !(p.id === "lists" && listFocus) ? " is-active" : ""
            }`}
            aria-current={page === p.id ? "page" : undefined}
            onClick={() => (p.id === "tasks" ? openArea("all") : p.id === "lists" ? openList(null) : go(p.id))}
          >
            <Icon name={p.id === "today" ? "calendar" : p.id} size={17} />
            <span className="side-label">{p.label}</span>
            {!!badge[p.id] && <span className="side-count">{badge[p.id]}</span>}
          </button>
        ))}
      </nav>

      <div className="side-section">
        <p className="side-heading">Areas</p>
        {AREAS.filter((a) => a.id !== "inbox" || (counts?.by_area.inbox ?? 0) > 0).map((a) => (
          <button
            key={a.id}
            className={`side-link ${areaClass(a.id)}${page === "tasks" && taskArea === a.id ? " is-active" : ""}`}
            onClick={() => openArea(a.id)}
          >
            <span className="side-dot" aria-hidden="true" />
            <span className="side-label">{a.label}</span>
            {!!counts?.by_area[a.id] && <span className="side-count">{counts.by_area[a.id]}</span>}
          </button>
        ))}
      </div>

      {!!counts?.lists.length && (
        <div className="side-section">
          <p className="side-heading">Lists</p>
          {counts.lists.map((l) => (
            <button
              key={l.name}
              className={`side-link${page === "lists" && listFocus === l.name ? " is-active" : ""}`}
              onClick={() => openList(l.name)}
              title={l.name}
            >
              <Icon name="lists" size={16} />
              <span className="side-label">{l.name}</span>
              <span className="side-count">{l.count}</span>
            </button>
          ))}
        </div>
      )}

      <div className="side-foot">
        <button className={`side-link${page === "settings" ? " is-active" : ""}`} onClick={() => go("settings")}>
          <Icon name="settings" size={17} />
          <span className="side-label">Settings</span>
        </button>
        <div className="side-card">
          <div>
            <div className="side-card-title">{counts?.tomorrow_planned ? "Tomorrow is planned" : "Tomorrow isn't planned"}</div>
            <div className="side-card-sub">{counts?.tomorrow_planned ? "Review it tonight" : "Plan it before bed"}</div>
          </div>
          <button className="btn btn-small" onClick={openTomorrow}>
            {counts?.tomorrow_planned ? "Review" : "Plan"}
          </button>
        </div>
      </div>
    </aside>
  );
}

export function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <Icon name="today" size={17} />
    </span>
  );
}

function Login({ onDone, checking }: { onDone: (key: string) => void; checking: boolean }) {
  const convex = useConvex();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    setError("");
    try {
      const r = await convex.query(api.app.check, { key: code.trim() });
      if (r.ok) onDone(code.trim());
      else if (!r.configured) setError("No access code is set yet. Run: npx convex env set APP_PASSCODE <code>");
      else setError("That code doesn't match. Try again.");
    } catch {
      setError("Can't reach Convex. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="center-screen">
      <form className="login-card" onSubmit={submit}>
        <div className="workspace-head">
          <BrandMark />
          <div>
            <div className="workspace-name">Secretary</div>
            <div className="workspace-sub">{checking ? "Checking your access code..." : "Sign in to see your day"}</div>
          </div>
        </div>
        <label className="field">
          <span>Access code</span>
          <input type="password" autoComplete="current-password" value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary" disabled={busy || !code.trim()}>
          {busy ? "Checking..." : "Sign in"}
        </button>
      </form>
    </div>
  );
}

class ErrorBoundary extends Component<{ children: ReactNode; onSignOut: () => void }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    const msg = this.state.error.message;
    const wrongKey = msg.includes("Wrong access code");
    return (
      <div className="tint tint-warn">
        <p className="tint-label">{wrongKey ? "Access code changed" : "Something broke on this page"}</p>
        <p>{wrongKey ? "Sign in again with the new code." : msg}</p>
        <div className="row">
          <button className="btn" onClick={() => this.setState({ error: null })}>
            Try again
          </button>
          {wrongKey && (
            <button className="btn btn-primary" onClick={this.props.onSignOut}>
              Sign in again
            </button>
          )}
        </div>
      </div>
    );
  }
}
