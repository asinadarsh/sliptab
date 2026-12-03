// Tauri's event API for the browser version: events reach this tab and the other Sliptab tabs
// (the edge view and the app window) through a BroadcastChannel.
type Handler = (e: { event: string; payload: unknown }) => void;
const handlers = new Map<string, Set<Handler>>();
const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("sliptab-try");

function deliver(event: string, payload: unknown) {
  handlers.get(event)?.forEach((h) => h({ event, payload }));
}
channel?.addEventListener("message", (m) => deliver(m.data.event, m.data.payload));

export function emit(event: string, payload: unknown) {
  queueMicrotask(() => deliver(event, payload));
  channel?.postMessage({ event, payload });
}

export async function listen<T>(event: string, h: (e: { event: string; payload: T }) => void): Promise<() => void> {
  const set = handlers.get(event) ?? new Set();
  handlers.set(event, set);
  set.add(h as Handler);
  return () => set.delete(h as Handler);
}
