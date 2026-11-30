/** Turns a Convex error into one readable line for the UI. */
export function friendlyError(e: unknown, fallback = "Something went wrong."): string {
  if (!(e instanceof Error)) return fallback;
  let msg = e.message;
  const uncaught = msg.match(/Uncaught \w+: ([\s\S]*)/);
  if (uncaught) msg = uncaught[1];
  // Drop the stack trace Convex appends
  msg = msg.split(/\n\s+at |\s+at (?:async )?[\w.]+ \(/)[0].split("Called by client")[0].trim();
  return msg || fallback;
}
