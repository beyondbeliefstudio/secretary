import type { ReactNode } from "react";
import { areaClass, areaLabel } from "../lib/areas";

export function AreaTag({ area }: { area: string }) {
  return <span className={`tag tag-area ${areaClass(area)}`}>{areaLabel(area)}</span>;
}

export default function Tag({ tone = "neutral", children }: { tone?: "neutral" | "red" | "blue" | "green" | "amber" | "violet"; children: ReactNode }) {
  return <span className={`tag tag-${tone}`}>{children}</span>;
}
