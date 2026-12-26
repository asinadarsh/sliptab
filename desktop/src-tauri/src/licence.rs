//! Activation of a new install, and the desktop app's trial. The first launch signs in with Google
//! once and asks the server what this account may do (`/v1/me` app_access):
//! - "owned" (a one-time purchase, the $9 plan or its trial, or an account from before the app went paid):
//!   activated for good, offline from then on;
//! - "trial": activated until the trial ends; after that the app is read-only (notes can be read,
//!   copied and deleted, not added or edited, and AI agents can only read) until it is bought;
//! - "none": not activated; the window offers the plan's trial checkout.
//!
//! An install that already had notes (an earlier version) counts as owned, so updating never
//! locks anyone out. Until activation the edge bar and the shortcut stay off.
// ponytail: the licence is a plain file in the app's data folder and the trial end is compared
// with the computer's clock, so editing the file, setting the clock back or building the GPL
// source without this check gets around it. Upgrade path if that ever matters: a licence signed
// by the server (Ed25519), verified here, plus the server's time from each sync.

use std::path::{Path, PathBuf};
use std::sync::Mutex;

use notes_core::client::Client;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};

use crate::CmdResult;

const FILE: &str = "licence.json";
/// Written on a new install's first start, so quitting before activating doesn't turn the next
/// start into an "earlier install" (its notes.db exists by then).
const PENDING: &str = "licence-pending";
pub const ACTIVATED_EVENT: &str = "licence-activated";
/// What a write command answers while the trial is over; the page shows the Buy banner.
pub const LOCKED: &str = "trial_ended";

#[derive(Clone, Default, Serialize, Deserialize)]
struct File {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    email: Option<String>,
    /// Set for a trial (ms since the epoch); absent when owned.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    trial_ends_at: Option<i64>,
}

pub struct Licence {
    dir: PathBuf,
    /// None: not activated.
    state: Mutex<Option<File>>,
}

fn read(dir: &Path) -> Option<File> {
    let text = std::fs::read_to_string(dir.join(FILE)).ok()?;
    Some(serde_json::from_str(&text).unwrap_or_default()) // older files ({"at": …}) mean owned
}

/// Read-only because a trial ended. Used by the MCP server too, which runs without the app.
pub fn locked_in(dir: &Path) -> bool {
    read(dir).and_then(|f| f.trial_ends_at).is_some_and(|t| t <= crate::sync::now_ms())
}

impl Licence {
    /// `existed`: notes.db was there before this start, so this is an update, not a new install.
    pub fn load(dir: &Path, existed: bool) -> Self {
        let (file, pending) = (dir.join(FILE), dir.join(PENDING));
        if !file.exists() {
            if !existed {
                let _ = std::fs::write(&pending, "");
            } else if !pending.exists() {
                save(dir, &File::default()); // an earlier install: owned
            }
        }
        Self { dir: dir.to_owned(), state: Mutex::new(read(dir)) }
    }

    pub fn activated(&self) -> bool {
        self.state.lock().is_ok_and(|s| s.is_some())
    }

    pub fn locked(&self) -> bool {
        locked_in(&self.dir)
    }

    /// Err(LOCKED) while the trial is over: the commands that add or change notes call this.
    pub fn writable(&self) -> CmdResult<()> {
        if self.locked() { Err(LOCKED.to_owned()) } else { Ok(()) }
    }

    /// Applies what the server said; true when this install just became activated.
    fn apply(&self, access: &str, email: &str, trial_ends_at: Option<i64>) -> bool {
        let file = match access {
            "owned" => File { email: Some(email.to_owned()), trial_ends_at: None },
            "trial" => File { email: Some(email.to_owned()), trial_ends_at },
            // Not (or no longer) allowed: an activated trial stays, read-only once it ends; an
            // owned install is never taken back here (a refund is handled by Dodo and support).
            _ => return false,
        };
        let Ok(mut s) = self.state.lock() else { return false };
        let was = s.is_some();
        // A trial never replaces ownership.
        if s.as_ref().is_some_and(|f| f.trial_ends_at.is_none()) && file.trial_ends_at.is_some() {
            return false;
        }
        save(&self.dir, &file);
        let _ = std::fs::remove_file(self.dir.join(PENDING));
        *s = Some(file);
        !was
    }
}

fn save(dir: &Path, f: &File) {
    if let Err(e) = std::fs::write(dir.join(FILE), serde_json::to_string(f).unwrap_or_default()) {
        eprintln!("licence: {e}");
    }
}

/// From the sync loop's account refresh: a purchase or a new trial made elsewhere reaches this
/// install within a few minutes.
pub fn from_server(app: &AppHandle, access: &str, email: &str, trial_ends_at: Option<i64>) {
    let Some(l) = app.try_state::<Licence>() else { return };
    let was_locked = l.locked();
    if l.apply(access, email, trial_ends_at) {
        crate::start_edge(app);
    }
    if was_locked != l.locked() || access == "owned" {
        let _ = app.emit(ACTIVATED_EVENT, ());
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    activated: bool,
    /// The trial is over and the app was not bought: read-only.
    locked: bool,
    /// Ms since the epoch while on a trial; None when owned or not activated.
    trial_ends_at: Option<i64>,
}

fn status(l: &Licence) -> Status {
    let s = l.state.lock().ok().and_then(|s| s.clone());
    Status { activated: s.is_some(), locked: l.locked(), trial_ends_at: s.and_then(|f| f.trial_ends_at) }
}

#[tauri::command]
pub fn licence_status(l: State<Licence>) -> Status {
    status(&l)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Check {
    activated: bool,
    locked: bool,
    trial_ends_at: Option<i64>,
    /// Signed in, so the answer is about this address.
    email: Option<String>,
    error: Option<String>,
}

/// Asks the server what the signed-in account may do and applies it (see the module comment).
#[tauri::command]
pub async fn licence_check(app: AppHandle) -> CmdResult<Check> {
    let done = |app: &AppHandle, email: Option<String>, error: Option<String>| {
        let s = status(&app.state::<Licence>());
        Check { activated: s.activated, locked: s.locked, trial_ends_at: s.trial_ends_at, email, error }
    };
    let Some((email, token)) = crate::sync::signed_in(&app) else {
        return Ok(done(&app, None, None));
    };
    let me = tauri::async_runtime::spawn_blocking(move || Client::new(crate::sync::SERVER).me(&token))
        .await
        .map_err(|e| e.to_string())?;
    match me {
        Ok(me) => {
            from_server(&app, &me.app_access, &me.email, me.app_trial_ends_at);
            Ok(done(&app, Some(email), None))
        }
        Err(e) => Ok(done(&app, Some(email), Some(e.to_string()))),
    }
}

/// Opens the plan's checkout (14-day trial) for the signed-in account in the browser.
#[tauri::command]
pub async fn licence_buy(app: AppHandle) -> CmdResult<()> {
    let (_, token) = crate::sync::signed_in(&app).ok_or("Sign in first.")?;
    let url = tauri::async_runtime::spawn_blocking(move || Client::new(crate::sync::SERVER).buy_app_url(&token))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())?;
    match url {
        Some(url) => crate::google::open_browser(&url),
        None => Ok(()), // already owns it: the next check activates
    }
}

#[test]
fn activation_trial_and_lock() {
    let base = std::env::temp_dir().join(format!("sliptab-licence-{}", std::process::id()));
    let (new, old) = (base.join("new"), base.join("old"));
    for d in [&new, &old] {
        std::fs::create_dir_all(d).unwrap();
    }
    // An update is owned; a new install is not activated, even after quitting once.
    assert!(Licence::load(&old, true).activated() && !locked_in(&old));
    let l = Licence::load(&new, false);
    assert!(!l.activated());
    assert!(!Licence::load(&new, true).activated(), "quit before activating: still a new install");

    // A trial activates; once it has ended the app is read-only; buying unlocks it.
    let now = crate::sync::now_ms();
    assert!(l.apply("trial", "a@b.c", Some(now + 86_400_000)));
    assert!(l.activated() && !l.locked() && l.writable().is_ok());
    assert!(!l.apply("trial", "a@b.c", Some(now - 1)));
    assert!(l.locked() && l.writable().is_err() && locked_in(&new));
    assert!(!l.apply("none", "a@b.c", None) && l.locked(), "still read-only, not deactivated");
    l.apply("owned", "a@b.c", None);
    assert!(!l.locked());
    l.apply("trial", "a@b.c", Some(now - 1));
    assert!(!l.locked(), "a trial never replaces ownership");
    let _ = std::fs::remove_dir_all(base);
}
