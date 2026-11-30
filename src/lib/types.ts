export type Block = {
  start: string;
  end: string;
  area: string;
  title: string;
  note?: string | null;
  task_id?: string | null;
  fixed: boolean;
};

export type Plan = {
  greeting: string;
  top3: string[];
  blocks: Block[];
  push: { title: string; task_id?: string | null; suggest: string }[];
  heads_up: string[];
  bento_note?: string | null;
};
