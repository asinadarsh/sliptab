// The browser version of Sliptab (sliptab.com/try): the desktop app's own page, with the Rust
// commands it calls answered here from localStorage. Built with `npm run build:web`, which points
// "@tauri-apps/api/*" at this folder. Notes stay in this browser. What only the app can do (the
// bar on the edge of the whole screen, the shortcut, sync, AI agents, attachments, saved links)
// answers with a short "in the app" message.
import { emit } from "./event";
import { plain } from "$lib/format";
import "./try";

type Note = {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  created_at: number;
  updated_at: number;
  color: string | null;
  pin_order: number | null;
  attachments: never[];
  deleted_at?: number | null;
};

const KEY = "sliptab-try-notes";
const SEEN = "sliptab-try-seen";
const SETTINGS = "sliptab-try-settings";
export const IN_APP = "That works in the Sliptab app for Windows, Mac and Linux.";

const load = <T>(k: string, d: T): T => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? "null") ?? d;
  } catch {
    return d;
  }
};
const store = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};

/** Same rule as notes-core's derive_title: the first non-empty line, without list or heading marks. */
function title(body: string): string {
  const line = body.split("\n").map((l) => l.trim()).find((l) => l) ?? "";
  const bare = ["- [ ] ", "- [x] ", "- [X] "].reduce((s, p) => (s.startsWith(p) ? s.slice(p.length) : s), line);
  return [...plain(bare.replace(/^#+/, "").trim()).trim()].slice(0, 120).join("");
}

function make(body: string, pinned = false, color: string | null = null, at = Date.now()): Note {
  return { id: crypto.randomUUID(), title: title(body), body, pinned, created_at: at, updated_at: at, color, pin_order: pinned ? at : null, attachments: [] };
}

/** A first visit gets a few notes to play with, so the edge has tabs to hover. */
function seed(): Note[] {
  const t = Date.now();
  return [
    make("Hover this tab 👋\nPinned notes sit on the edge as colored tabs. Hover one to read it, click to edit.", true, "#f5a524", t - 3000),
    make("Before Friday's demo\n- [x] Fix the login redirect\n- [ ] Send Dana the slides\n- [ ] Book the conference room", true, "#3b82f6", t - 2000),
    make("Staging: https://staging.example.com\nTest login: demo@example.com", true, "#22c55e", t - 1000),
    make("Ideas for the weekend\nFarmers market Saturday morning, then the lake if it's sunny.", false, null, t - 500),
  ];
}

let notes: Note[] = load<Note[] | null>(KEY, null) ?? seed();
store(KEY, notes);
const save = () => {
  store(KEY, notes);
  emit("notes-changed", null);
};
addEventListener("storage", (e) => {
  if (e.key === KEY) notes = load(KEY, notes); // another tab (the app window) changed them
});

const visible = () =>
  notes
    .filter((n) => !n.deleted_at)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updated_at - a.updated_at || (a.id < b.id ? 1 : -1));
const get = (id: string) => {
  const n = notes.find((x) => x.id === id && !x.deleted_at);
  if (!n) throw "That note is gone.";
  return n;
};
const edit = (id: string, f: (n: Note) => void) => {
  const n = get(id);
  f(n);
  n.updated_at = Date.now();
  save();
  return { ...n };
};
const pinKey = (n: Note) => n.pin_order ?? n.created_at;

const DEFAULTS = {
  hotkey: "Super+Shift+N",
  side: "right",
  barPosition: 0.5,
  panelWidth: null,
  hoverOpen: true,
  checkUpdates: false,
  showBar: true,
  theme: "light",
  layout: "cards",
  barColor: null,
  onboarded: true,
  mcpAccess: "off",
};
const settings = () => ({ ...DEFAULTS, ...load(SETTINGS, {}) });
const os = /Mac/.test(navigator.platform) ? "macos" : /Win/.test(navigator.platform) ? "windows" : "linux";
const signedOut = { email: null, lastSyncedAt: null, error: null, received: 0, beta: false, trialEndsAt: null, paidUntil: null, billing: false, devices: 0 };
/* Dev builds only: ?plan=trial12 | ending5 | ending1 | expired | premium previews the plan badge. */
const DEMO = import.meta.env.DEV ? new URLSearchParams(location.search).get("plan") : null;
const DAY = 86_400_000;
const demoLicence = () => {
  const m = DEMO && /^(trial|ending)(\d+)$/.exec(DEMO);
  if (m) return { activated: true, locked: false, trialEndsAt: Date.now() + Number(m[2]) * DAY - 3_600_000 };
  if (DEMO === "expired") return { activated: true, locked: true, trialEndsAt: Date.now() - DAY };
  return { activated: true, locked: false, trialEndsAt: null };
};
const demoSync = () => (DEMO === "premium" ? { ...signedOut, paidUntil: Date.now() + 300 * DAY } : signedOut);

type Args = Record<string, any>;
const commands: Record<string, (a: Args) => unknown> = {
  notes_list: () => visible(),
  notes_search: ({ query }) => {
    const words = String(query).toLowerCase().split(/\s+/).filter(Boolean);
    return visible().filter((n) => {
      const have = `${n.title} ${n.body}`.toLowerCase().split(/[^\p{L}\p{N}]+/u);
      return words.every((w) => have.some((h) => h.startsWith(w)));
    });
  },
  note_create: ({ body }) => {
    const n = make(String(body).slice(0, 100_000));
    notes.push(n);
    save();
    return { ...n };
  },
  note_update: ({ id, body }) => edit(id, (n) => ((n.body = String(body).slice(0, 100_000)), (n.title = title(n.body)))),
  note_delete: ({ id }) => void edit(id, (n) => (n.deleted_at = Date.now())),
  note_set_color: ({ id, color }) => edit(id, (n) => (n.color = color ?? null)),
  note_set_pinned: ({ id, pinned }) => {
    const first = Math.min(...visible().filter((n) => n.pinned).map(pinKey));
    return edit(id, (n) => {
      if (pinned && !n.pinned) n.pin_order = Number.isFinite(first) ? first - 1000 : Date.now();
      n.pinned = !!pinned;
    });
  },
  note_move_pin: ({ id, before }) => {
    const pins = visible().filter((n) => n.pinned && n.id !== id).sort((a, b) => pinKey(a) - pinKey(b));
    const at = before ? Math.max(0, pins.findIndex((n) => n.id === before)) : pins.length;
    const lo = pins[at - 1] ? pinKey(pins[at - 1]) : null;
    const hi = pins[at] ? pinKey(pins[at]) : null;
    const order = lo != null && hi != null ? (lo + hi) / 2 : lo != null ? lo + 1000 : hi != null ? hi - 1000 : Date.now();
    return edit(id, (n) => (n.pin_order = order));
  },
  notes_clean: ({ keep }) => {
    const empty = notes.filter((n) => !n.deleted_at && !n.pinned && n.id !== keep && !n.body.trim());
    empty.forEach((n) => (n.deleted_at = Date.now()));
    if (empty.length) save();
    return empty.length;
  },
  pins_unseen: () => {
    const seen = new Set(load<string[]>(SEEN, []));
    return visible().filter((n) => n.pinned && !seen.has(n.id)).map((n) => n.id);
  },
  pin_seen: ({ id }) => store(SEEN, [...new Set([...load<string[]>(SEEN, []), id])]),

  saves_list: () => [],
  saves_search: () => [],
  saves_today: () => [],
  save_folders: () => [[], []],
  save_create: () => Promise.reject("Saving links from Instagram, X and the web works in the Sliptab app."),
  save_open: ({ id }) => get(id),
  save_set_done: ({ id }) => get(id),
  save_set_folder: ({ id }) => get(id),

  get_settings: () => settings(),
  save_settings: ({ new: s }) => {
    const next = { ...settings(), ...s, hotkey: DEFAULTS.hotkey };
    store(SETTINGS, next);
    emit("settings-changed", next);
    return next;
  },
  platform: () => ({ focusOnHover: false, fixedWindow: true, os }),
  get_hotkey: () => ({ accelerator: DEFAULTS.hotkey, bound: null, portal: false, error: `The shortcut opens Sliptab from any app. ${IN_APP}` }),
  set_hotkey: () => Promise.reject(IN_APP),
  get_autostart: () => null,
  set_autostart: () => Promise.reject(IN_APP),
  open_home: () => void window.open("?w=home", "sliptab-window"),
  open_link: ({ url }) => void window.open(url, "_blank", "noopener"),
  clip_read: () => navigator.clipboard.readText(),
  clip_write: ({ text }) => navigator.clipboard.writeText(text),
  mcp_info: () => ({ command: "sliptab mcp", last: null, subscribed: false }),

  sync_status: () => demoSync(),
  sync_sign_in_google: () => Promise.reject(`Sync between your computers and phone is part of Sliptab Sync. ${IN_APP}`),
  sync_sign_out: () => signedOut,
  sync_delete_account: () => signedOut,
  plan_info: () => fetch("/v1/plan").then((r) => (r.ok ? r.json() : null)).catch(() => null),
  billing_checkout: () => Promise.reject(IN_APP),
  billing_portal: () => Promise.reject(IN_APP),
  licence_status: () => demoLicence(),
  licence_check: () => ({ activated: true, locked: false, trialEndsAt: null, email: null, error: null }),
  licence_buy: () => void (location.href = "/#pricing"),

  note_attach: () => Promise.reject(`Images and voice notes ${IN_APP.replace("That works", "work")}`),
  note_detach: ({ id }) => get(id),
  media_get: () => Promise.reject(IN_APP),
  media_open: () => Promise.reject(IN_APP),
  media_save: () => Promise.reject(IN_APP),
  media_copy_image: () => Promise.reject(IN_APP),
};
// The window, the edge and the updater: nothing to do in a browser.
for (const c of ["set_tab_count", "set_expanded", "set_peek", "set_badge", "focus_panel", "debug_log", "sync_now", "restart_for_update"])
  commands[c] = () => undefined;

export async function invoke<T>(cmd: string, args: Args = {}): Promise<T> {
  const f = commands[cmd];
  if (!f) throw `${cmd}: not in the browser version`;
  return (await f(args)) as T;
}

/** For the self-check (web/shim.test.ts). */
export const _reset = (n: Note[] = []) => {
  notes = n;
  store(KEY, notes);
};
