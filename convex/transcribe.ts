// Speech to text for the Action button and the app's mic.
// Set ONE of: OPENAI_API_KEY (gpt-4o-transcribe) or ELEVENLABS_API_KEY (Scribe).

const EXT: Record<string, string> = {
  "audio/mp4": "m4a",
  "audio/m4a": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "m4a",
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
};

export function canTranscribe() {
  return !!(process.env.OPENAI_API_KEY || process.env.ELEVENLABS_API_KEY);
}

/** `hints` are words worth spelling right (names, businesses, areas). */
export async function transcribe(audio: ArrayBuffer, mime: string, hints: string[]): Promise<string> {
  const type = (mime || "audio/mp4").split(";")[0].trim().toLowerCase();
  const file = new Blob([audio], { type });
  const filename = `note.${EXT[type] ?? "m4a"}`;
  const form = new FormData();

  if (process.env.OPENAI_API_KEY) {
    form.append("file", file, filename);
    form.append("model", process.env.OPENAI_STT_MODEL ?? "gpt-4o-transcribe");
    if (hints.length) form.append("prompt", `Names that may come up: ${hints.slice(0, 60).join(", ")}.`);
    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: form,
    });
    if (!res.ok) throw new Error(`Transcription failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
    return ((await res.json()) as { text?: string }).text?.trim() ?? "";
  }

  if (process.env.ELEVENLABS_API_KEY) {
    form.append("file", file, filename);
    form.append("model_id", process.env.ELEVENLABS_STT_MODEL ?? "scribe_v1");
    form.append("tag_audio_events", "false");
    const res = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
      method: "POST",
      headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY },
      body: form,
    });
    if (!res.ok) throw new Error(`Transcription failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
    return ((await res.json()) as { text?: string }).text?.trim() ?? "";
  }

  throw new Error("No transcription key is set. Run: npx convex env set OPENAI_API_KEY <key> (or ELEVENLABS_API_KEY).");
}
