import type { CSSProperties, ReactNode } from "react";
import { useArea } from "../lib/store";

export const areaStyle = (color: string) => ({ "--area": color }) as CSSProperties;

export function AreaTag({ area }: { area: string }) {
  const a = useArea(area);
  return (
    <span className="tag tag-area" style={areaStyle(a.color)}>
      <span className="dot" aria-hidden="true" />
      {a.name}
    </span>
  );
}

export default function Tag({ tone = "neutral", icon, children }: { tone?: "neutral" | "red" | "blue" | "green" | "amber" | "violet"; icon?: ReactNode; children: ReactNode }) {
  return (
    <span className={`tag tag-${tone}`}>
      {icon}
      {children}
    </span>
  );
}
