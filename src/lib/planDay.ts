import { useState } from "react";
import { useAction } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useKey } from "../session";
import { useUI } from "./ui";
import { friendlyError } from "./errors";

export function usePlanDay() {
  const key = useKey();
  const plan = useAction(api.app.planDay);
  const { toast } = useUI();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (date: string, label: string) => {
    setBusy(date);
    try {
      const r = await plan({ key, date });
      toast(r.count ? `${label}: ${r.count} tasks, Top 3 picked` : r.summary);
    } catch (e) {
      toast(friendlyError(e, "Planning failed. Try again."), undefined, true);
    } finally {
      setBusy(null);
    }
  };
  return { busy, run };
}
