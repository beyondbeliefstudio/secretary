import { Component, useEffect, useState, type ReactNode } from "react";
import { useConvex } from "convex/react";
import { api } from "../convex/_generated/api";
import { KeyContext, loadKey, saveKey } from "./session";
import { HomeProvider, useHome, views } from "./lib/store";
import { UIProvider, useUI } from "./lib/ui";
import { CaptureBox, CaptureFab } from "./components/Capture";
import TaskSheet from "./components/TaskSheet";
import { areaStyle } from "./components/Tag";
import Icon from "./components/Icon";
import TodayPage from "./pages/TodayPage";
import UpcomingPage from "./pages/UpcomingPage";
import ViewPage from "./pages/ViewPage";
import InboxPage from "./pages/InboxPage";
import ReviewPage from "./pages/ReviewPage";
import LogbookPage from "./pages/LogbookPage";
import AreaPage from "./pages/AreaPage";
import ListsPage from "./pages/ListsPage";
import NotesPage from "./pages/NotesPage";
import DumpPage from "./pages/DumpPage";
import SettingsPage from "./pages/SettingsPage";

/** Routes live in the hash: #today, #area/house, #list/Groceries, #task/<id> */
function readHash() {
  const h = decodeURIComponent(window.location.hash.replace(/^#\/?/, ""));
  if (h.startsWith("task/")) return { route: "today", task: h.slice(5) };
  return { route: h || "today", task: null as string | null };
}

export default function App() {
  const [key, setKey] = useState(loadKey);
  const [verified, setVerified] = useState(false);
  const convex = useConvex();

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
      .catch(() => !cancelled && setVerified(false));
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

  return (
    <KeyContext.Provider value={key}>
      <HomeProvider>
        <Shell onSignOut={signOut} />
      </HomeProvider>
    </KeyContext.Provider>
  );
}

function Shell({ onSignOut }: { onSignOut: () => void }) {
  const [{ route, task }, setLoc] = useState(readHash);
  const [taskId, setTaskId] = useState<string | null>(task);

  useEffect(() => {
    const on = () => {
      const r = readHash();
      setLoc(r);
      if (r.task) setTaskId(r.task);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  const go = (r: string) => {
    window.location.hash = r;
    setLoc({ route: r, task: null });
    window.scrollTo({ top: 0 });
  };

  return (
    <UIProvider taskId={taskId} openTask={setTaskId}>
      <div className="shell">
        <Sidebar route={route} go={go} />
        <div className="workspace">
          <header className="topbar">
            <button className="topbar-brand" onClick={() => go("today")}>
              <BrandMark />
              <span className="brand">Secretary</span>
            </button>
            <div className="topbar-capture">
              <CaptureBox compact />
            </div>
            <button className={`icon-btn topbar-dump${route === "dump" ? " is-active" : ""}`} aria-label="Brain dump" onClick={() => go("dump")}>
              <Icon name="dump" />
            </button>
          </header>
          <main className="main">
            <ErrorBoundary onSignOut={onSignOut}>
              <Page route={route} go={go} onSignOut={onSignOut} />
            </ErrorBoundary>
          </main>
        </div>
        <TabBar route={route} go={go} />
        <CaptureFab onDump={() => go("dump")} />
        <TaskSheet />
      </div>
    </UIProvider>
  );
}

function Page({ route, go, onSignOut }: { route: string; go: (r: string) => void; onSignOut: () => void }) {
  if (route === "today") return <TodayPage go={go} />;
  if (route === "upcoming") return <UpcomingPage go={go} />;
  if (route === "inbox" || route === "anytime") return <InboxPage />;
  if (route === "someday") return <ViewPage view="someday" />;
  if (route === "review") return <ReviewPage go={go} />;
  if (route === "logbook") return <LogbookPage />;
  if (route === "lists") return <ListsPage focus={null} go={go} />;
  if (route.startsWith("list/")) return <ListsPage focus={route.slice(5)} go={go} />;
  if (route.startsWith("area/")) return <AreaPage areaKey={route.slice(5)} go={go} />;
  if (route === "notes") return <NotesPage />;
  if (route === "dump") return <DumpPage />;
  if (route === "settings") return <SettingsPage onSignOut={onSignOut} />;
  if (route === "more") return <MorePage go={go} />;
  return <TodayPage go={go} />;
}

function useCounts() {
  const { todos, today, areas } = useHome();
  const v = views(todos, today);
  const byArea: Record<string, number> = {};
  for (const t of todos) if (t.status === "open" && !t.someday) byArea[t.area] = (byArea[t.area] ?? 0) + 1;
  return { v, byArea, areas };
}

const MAIN = [
  { id: "inbox", label: "Inbox", icon: "inbox" },
  { id: "today", label: "Today", icon: "today" },
  { id: "upcoming", label: "Upcoming", icon: "upcoming" },
  { id: "someday", label: "Someday", icon: "someday" },
  { id: "logbook", label: "Logbook", icon: "logbook" },
] as const;

function NavLink({ on, onClick, icon, label, count, style, dot }: { on: boolean; onClick: () => void; icon?: string; label: string; count?: number; style?: React.CSSProperties; dot?: boolean }) {
  return (
    <button className={`side-link${on ? " is-active" : ""}`} aria-current={on ? "page" : undefined} onClick={onClick} style={style} title={label}>
      {dot ? <span className="side-dot" aria-hidden="true" /> : <Icon name={icon ?? "folder"} size={17} />}
      <span className="side-label">{label}</span>
      {!!count && <span className="side-count">{count}</span>}
    </button>
  );
}

function Sidebar({ route, go }: { route: string; go: (r: string) => void }) {
  const { v, byArea, areas } = useCounts();
  const { lists } = useHome();
  const counts: Record<string, number> = { inbox: v.inbox.length, today: v.today.length, upcoming: v.upcoming.length };
  return (
    <aside className="sidebar" aria-label="Navigation">
      <div className="workspace-head">
        <BrandMark />
        <div>
          <div className="workspace-name">Secretary</div>
          <div className="workspace-sub">Everything on your mind</div>
        </div>
      </div>
      <button className={`dump-btn${route === "dump" ? " is-active" : ""}`} onClick={() => go("dump")}>
        <Icon name="dump" size={17} />
        Brain dump
      </button>
      <nav className="side-group">
        {MAIN.map((m) => (
          <NavLink key={m.id} on={route === m.id} onClick={() => go(m.id)} icon={m.icon} label={m.label} count={counts[m.id]} />
        ))}
      </nav>
      <div className="side-section">
        <p className="side-heading">Areas</p>
        {areas.map((a) => (
          <NavLink key={a.key} dot on={route === `area/${a.key}`} onClick={() => go(`area/${a.key}`)} label={a.name} count={byArea[a.key]} style={areaStyle(a.color)} />
        ))}
      </div>
      <div className="side-section">
        <p className="side-heading">Lists</p>
        <NavLink on={route === "lists"} onClick={() => go("lists")} icon="lists" label="All lists" />
        {lists.map((l) => (
          <NavLink key={l.name} on={route === `list/${l.name}`} onClick={() => go(`list/${encodeURIComponent(l.name)}`)} icon="right" label={l.name} count={l.count} />
        ))}
        <NavLink on={route === "notes"} onClick={() => go("notes")} icon="notes" label="Notes" />
      </div>
      <div className="side-foot">
        <NavLink on={route === "settings"} onClick={() => go("settings")} icon="settings" label="Settings" />
      </div>
    </aside>
  );
}

function TabBar({ route, go }: { route: string; go: (r: string) => void }) {
  const { v } = useCounts();
  const tabs = [
    { id: "today", label: "Today", icon: "today", n: v.today.length },
    { id: "upcoming", label: "Upcoming", icon: "upcoming", n: v.upcoming.length },
    { id: "inbox", label: "Inbox", icon: "inbox", n: v.inbox.length },
    { id: "lists", label: "Lists", icon: "lists", n: 0 },
    { id: "more", label: "More", icon: "menu", n: 0 },
  ];
  const active = (id: string) => route === id || (id === "lists" && route.startsWith("list/")) || (id === "more" && !tabs.some((t) => t.id === route) && !route.startsWith("list/"));
  return (
    <nav className="tabbar" aria-label="Pages">
      {tabs.map((t) => (
        <button key={t.id} className={`tab${active(t.id) ? " is-active" : ""}`} aria-current={active(t.id) ? "page" : undefined} onClick={() => go(t.id)}>
          <span className="tab-icon">
            <Icon name={t.icon} size={22} />
            {!!t.n && <span className="tab-badge">{t.n}</span>}
          </span>
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}

function MorePage({ go }: { go: (r: string) => void }) {
  const { v, byArea, areas } = useCounts();
  const { lists } = useHome();
  const Row = ({ to, icon, label, n, color }: { to: string; icon?: string; label: string; n?: number; color?: string }) => (
    <button className="more-row" onClick={() => go(to)} style={color ? areaStyle(color) : undefined}>
      {color ? <span className="side-dot" aria-hidden="true" /> : <Icon name={icon ?? "folder"} size={18} />}
      <span className="side-label">{label}</span>
      {!!n && <span className="side-count">{n}</span>}
      <Icon name="right" size={14} />
    </button>
  );
  return (
    <div className="page">
      <header className="page-top">
        <h1 className="page-title">More</h1>
      </header>
      <div className="more-group">
        <Row to="dump" icon="dump" label="Brain dump" />
        <Row to="someday" icon="someday" label="Someday" n={v.someday.length} />
        <Row to="logbook" icon="logbook" label="Logbook" />
        <Row to="notes" icon="notes" label="Notes" />
      </div>
      <p className="side-heading">Areas</p>
      <div className="more-group">
        {areas.map((a) => (
          <Row key={a.key} to={`area/${a.key}`} label={a.name} n={byArea[a.key]} color={a.color} />
        ))}
      </div>
      {lists.length > 0 && (
        <>
          <p className="side-heading">Lists</p>
          <div className="more-group">
            {lists.map((l) => (
              <Row key={l.name} to={`list/${encodeURIComponent(l.name)}`} icon="lists" label={l.name} n={l.count} />
            ))}
          </div>
        </>
      )}
      <div className="more-group">
        <Row to="settings" icon="settings" label="Settings" />
      </div>
    </div>
  );
}

export function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <Icon name="check" size={16} />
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
            <div className="workspace-sub">{checking ? "Checking your access code..." : "Sign in to see your list"}</div>
          </div>
        </div>
        <label className="field-row field-stack">
          <span className="field-label">Access code</span>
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
    const wrongKey = this.state.error.message.includes("Wrong access code");
    return (
      <div className="empty">
        <p className="empty-title">{wrongKey ? "Your access code changed" : "Something broke on this page"}</p>
        <p className="muted">{wrongKey ? "Sign in again with the new code." : this.state.error.message}</p>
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

// Kept for pages that want to open the capture sheet
export function useOpenCapture() {
  return useUI().openCapture;
}
