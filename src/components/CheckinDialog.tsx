import { useEffect, useRef, useState, type ReactNode } from "react";
import { useAction } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useKey } from "../session";
import { friendlyError } from "../lib/errors";
import Icon from "./Icon";

export type Answers = {
  bento: number | null;
  bentoNote: string;
  bb: number | null; // Beyond Belief minutes, 0 = none
  bbNote: string;
  meetings: string;
  interview: boolean | null;
  interviewTime: string;
  interviewNote: string;
  house: number | null; // minutes, 0 = none
  houseNote: string;
  family: string;
  dinner: number | null; // extra minutes, 0 = normal
  dinnerNote: string;
  other: string;
};

const EMPTY: Answers = {
  bento: null,
  bentoNote: "",
  bb: null,
  bbNote: "",
  meetings: "",
  interview: null,
  interviewTime: "",
  interviewNote: "",
  house: null,
  houseNote: "",
  family: "",
  dinner: null,
  dinnerNote: "",
  other: "",
};

const mins = (m: number) => (m >= 60 ? `${m / 60} hour${m === 60 ? "" : "s"}` : `${m} minutes`);
const twelve = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "a.m." : "p.m."}`;
};

/** The answers as plain sentences for the planner. Unanswered questions are left out. */
export function summarize(a: Answers): string {
  const lines: string[] = [];
  if (a.bento !== null) lines.push(`BentoBox work: about ${a.bento} hour${a.bento === 1 ? "" : "s"}.${a.bentoNote.trim() ? ` On the plate: ${a.bentoNote.trim()}.` : ""}`);
  else if (a.bentoNote.trim()) lines.push(`BentoBox work on the plate: ${a.bentoNote.trim()}.`);
  if (a.bb) lines.push(`Beyond Belief work: ${mins(a.bb)}${a.bbNote.trim() ? ` for ${a.bbNote.trim()}` : ""}.`);
  else if (a.bb === 0) lines.push("No extra Beyond Belief work beyond the usual prospecting.");
  else if (a.bbNote.trim()) lines.push(`Beyond Belief work to fit in: ${a.bbNote.trim()}.`);
  if (a.meetings.trim()) lines.push(`Meetings not on the calendar: ${a.meetings.trim()}.`);
  if (a.interview === true)
    lines.push(`Interview${a.interviewTime ? ` at ${twelve(a.interviewTime)}` : ""}${a.interviewNote.trim() ? ` (${a.interviewNote.trim()})` : ""}.`);
  if (a.interview === false) lines.push("No interviews.");
  if (a.house) lines.push(`House project: ${mins(a.house)}${a.houseNote.trim() ? ` for ${a.houseNote.trim()}` : ""}.`);
  if (a.house === 0) lines.push("No house project time needed.");
  if (a.family.trim()) lines.push(`Family plans: ${a.family.trim()}.`);
  if (a.dinner) lines.push(`Dinner needs ${mins(a.dinner)} extra${a.dinnerNote.trim() ? ` (${a.dinnerNote.trim()})` : ""}.`);
  if (a.dinner === 0) lines.push("Normal dinner time.");
  if (a.other.trim()) lines.push(`Also: ${a.other.trim()}.`);
  return lines.join("\n");
}

type CalEvent = { start: string; allDay: boolean; title: string };

function Choices<T extends number | boolean>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (v: T | null) => void;
}) {
  return (
    <div className="choices" role="radiogroup">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={`choice${value === o.value ? " is-on" : ""}`}
          onClick={() => onChange(value === o.value ? null : o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function CheckinDialog({
  date,
  dayWord,
  initial,
  onClose,
  onDone,
}: {
  date: string;
  dayWord: "today" | "tomorrow";
  initial: Answers | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const key = useKey();
  const runMorning = useAction(api.app.runMorning);
  const fetchEvents = useAction(api.app.events);
  const [a, setA] = useState<Answers>({ ...EMPTY, ...(initial ?? {}) });
  const [step, setStep] = useState(0);
  const [events, setEvents] = useState<CalEvent[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  const set = <K extends keyof Answers>(k: K, v: Answers[K]) => setA((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    fetchEvents({ key, date })
      .then((e) => setEvents(e))
      .catch(() => setEvents([]));
  }, [key, date, fetchEvents]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  useEffect(() => {
    panel.current?.querySelector<HTMLElement>("input, textarea, .choice")?.focus();
  }, [step]);

  const build = async (withAnswers: boolean) => {
    setBusy(true);
    setError("");
    try {
      const summary = summarize(a);
      await runMorning({
        key,
        ...(dayWord === "tomorrow" ? { date } : {}),
        ...(withAnswers && summary ? { checkin: JSON.stringify({ answers: a, summary }) } : {}),
        ...(withAnswers && a.bento !== null ? { bento_hours: a.bento } : {}),
      });
      onDone();
    } catch (e) {
      setError(friendlyError(e, "The plan didn't build. Try again."));
      setBusy(false);
    }
  };

  const steps: { title: string; hint?: string; body: ReactNode }[] = [
    {
      title: `How much BentoBox work do you have ${dayWord}?`,
      hint: "This sizes your Big ticket block.",
      body: (
        <>
          <Choices
            options={[0, 1, 2, 3, 4, 5, 6].map((h) => ({ value: h, label: h === 0 ? "None" : h === 6 ? "6h+" : `${h}h` }))}
            value={a.bento}
            onChange={(v) => set("bento", v)}
          />
          <textarea rows={2} placeholder="What's on your plate? (optional)" value={a.bentoNote} onChange={(e) => set("bentoNote", e.target.value)} />
        </>
      ),
    },
    {
      title: `Any Beyond Belief work ${dayWord}?`,
      hint: "Gets its own block on top of your usual prospecting hour.",
      body: (
        <>
          <Choices
            options={[
              { value: 0, label: "None" },
              { value: 30, label: "30 min" },
              { value: 60, label: "1 hour" },
              { value: 120, label: "2 hours" },
              { value: 180, label: "3 hours" },
            ]}
            value={a.bb}
            onChange={(v) => set("bb", v)}
          />
          <textarea rows={2} placeholder="What needs doing? e.g. Lambo's homepage revisions" value={a.bbNote} onChange={(e) => set("bbNote", e.target.value)} />
        </>
      ),
    },
    {
      title: `What meetings do you have ${dayWord}?`,
      hint: "Anything already on your calendar is included. Add what isn't.",
      body: (
        <>
          <div className="checkin-events">
            {events === null ? (
              <p className="muted small">Checking your calendars...</p>
            ) : events.length === 0 ? (
              <p className="muted small">Nothing on your connected calendars.</p>
            ) : (
              events.map((e, i) => (
                <div key={i} className="checkin-event">
                  <span className="muted">
                    {e.allDay
                      ? "All day"
                      : new Date(e.start).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })}
                  </span>
                  <span>{e.title}</span>
                </div>
              ))
            )}
          </div>
          <textarea rows={2} placeholder="e.g. Client call at 2, design review at 3:30" value={a.meetings} onChange={(e) => set("meetings", e.target.value)} />
        </>
      ),
    },
    {
      title: "Do you have any interviews?",
      body: (
        <>
          <Choices
            options={[
              { value: true, label: "Yes" },
              { value: false, label: "No" },
            ]}
            value={a.interview}
            onChange={(v) => set("interview", v)}
          />
          {a.interview && (
            <div className="checkin-row">
              <label className="field">
                <span>Time</span>
                <input type="time" value={a.interviewTime} onChange={(e) => set("interviewTime", e.target.value)} />
              </label>
              <label className="field">
                <span>Company or role</span>
                <input value={a.interviewNote} onChange={(e) => set("interviewNote", e.target.value)} placeholder="Optional" />
              </label>
            </div>
          )}
        </>
      ),
    },
    {
      title: "Do you need time for a house project?",
      body: (
        <>
          <Choices
            options={[
              { value: 0, label: "No" },
              { value: 30, label: "30 min" },
              { value: 60, label: "1 hour" },
              { value: 120, label: "2 hours" },
              { value: 180, label: "3 hours" },
            ]}
            value={a.house}
            onChange={(v) => set("house", v)}
          />
          {!!a.house && <input value={a.houseNote} onChange={(e) => set("houseNote", e.target.value)} placeholder="What project? (optional)" />}
        </>
      ),
    },
    {
      title: "Any plans with the family?",
      hint: "These get protected, and work moves around them.",
      body: <textarea rows={3} placeholder="e.g. Park after dinner, Lauren's appointment at 10" value={a.family} onChange={(e) => set("family", e.target.value)} />,
    },
    {
      title: "Do you need extra time to make dinner?",
      body: (
        <>
          <Choices
            options={[
              { value: 0, label: "No, normal" },
              { value: 15, label: "+15 min" },
              { value: 30, label: "+30 min" },
              { value: 60, label: "+1 hour" },
            ]}
            value={a.dinner}
            onChange={(v) => set("dinner", v)}
          />
          {!!a.dinner && <input value={a.dinnerNote} onChange={(e) => set("dinnerNote", e.target.value)} placeholder="What are you making? (optional)" />}
        </>
      ),
    },
    {
      title: "Anything else I should plan around?",
      hint: "Errands, appointments, low energy, a deadline. Anything goes.",
      body: <textarea rows={3} placeholder="e.g. Car inspection before noon, tired from a late night" value={a.other} onChange={(e) => set("other", e.target.value)} />,
    },
  ];

  const last = step === steps.length;
  const summary = summarize(a);

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="checkin-title" ref={panel}>
        <div className="dialog-head">
          <div>
            <p className="dialog-eyebrow">Plan {dayWord}</p>
            <div className="steps-bar" aria-hidden="true">
              {[...steps, null].map((_, i) => (
                <span key={i} className={i <= step ? "is-on" : ""} />
              ))}
            </div>
          </div>
          <button className="icon-btn" aria-label="Close" onClick={onClose} disabled={busy}>
            <Icon name="close" size={16} />
          </button>
        </div>

        {!last ? (
          <div className="dialog-body" key={step}>
            <h2 id="checkin-title" className="dialog-title">
              {steps[step].title}
            </h2>
            {steps[step].hint && <p className="muted dialog-hint">{steps[step].hint}</p>}
            <div className="dialog-fields">{steps[step].body}</div>
          </div>
        ) : (
          <div className="dialog-body">
            <h2 id="checkin-title" className="dialog-title">
              Ready to plan {dayWord}
            </h2>
            {summary ? (
              <ul className="checkin-summary">
                {summary.split("\n").map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            ) : (
              <p className="muted">No answers yet, so the plan will use your standard day and estimates.</p>
            )}
            {error && <p className="error">{error}</p>}
          </div>
        )}

        <div className="dialog-foot">
          {step > 0 ? (
            <button className="btn" onClick={() => setStep(step - 1)} disabled={busy}>
              Back
            </button>
          ) : (
            <button className="link-btn" onClick={() => void build(false)} disabled={busy}>
              Skip and plan
            </button>
          )}
          <span className="dialog-count">{last ? "Review" : `${step + 1} of ${steps.length}`}</span>
          {last ? (
            <button className="btn btn-primary" onClick={() => void build(true)} disabled={busy}>
              <Icon name="bolt" size={15} />
              {busy ? "Planning your day..." : `Plan ${dayWord}`}
            </button>
          ) : (
            <button className="btn btn-primary" onClick={() => setStep(step + 1)}>
              Next
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
