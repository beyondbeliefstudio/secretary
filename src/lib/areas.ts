export type Area = "bentobox" | "beyond_belief" | "job_hunt" | "house" | "family" | "personal" | "inbox";

export const AREAS: { id: Area; label: string }[] = [
  { id: "bentobox", label: "BentoBox" },
  { id: "beyond_belief", label: "Beyond Belief" },
  { id: "job_hunt", label: "Job hunt" },
  { id: "house", label: "House" },
  { id: "family", label: "Family" },
  { id: "personal", label: "Personal" },
  { id: "inbox", label: "Inbox" },
];

export const areaLabel = (a: string) => AREAS.find((x) => x.id === a)?.label ?? a;

/** CSS class that sets --area for this area's color. */
export const areaClass = (a: string) => `area-${AREAS.some((x) => x.id === a) ? a : "inbox"}`;
