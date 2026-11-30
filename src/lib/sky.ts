// The Today header's sky follows the time of day in New York.
export type Phase = "dawn" | "morning" | "midday" | "golden" | "dusk" | "night";

export function phaseFor(minutes: number): Phase {
  const h = minutes / 60;
  if (h >= 5 && h < 8) return "dawn";
  if (h >= 8 && h < 12) return "morning";
  if (h >= 12 && h < 16) return "midday";
  if (h >= 16 && h < 18.5) return "golden";
  if (h >= 18.5 && h < 21) return "dusk";
  return "night";
}
