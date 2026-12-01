//! Activation of a new install. The first launch signs in with Google once and checks that the
//! account owns Sliptab ($4.99 once, a paid sync plan, or an account from before the app went
//! paid); after that the app never checks again and works offline. An install that already had
//! notes (an earlier version) counts as activated, so updating never locks anyone out.
//!
//! Until then the edge bar and the shortcut stay off and the window shows the activation step.
// ponytail: activation is a plain file in the app's data folder, so editing it (or building the
// GPL source without this check) skips it. Upgrade path if that ever matters: a licence signed by
// the server (Ed25519) and verified here.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};

use notes_core::client::Client;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::CmdResult;

const FILE: &str = "licence.json";
/// Written on a new install's first start, so quitting before activating doesn't turn the next
/// start into an "earlier install" (its notes.db exists by then).
const PENDING: &str = "licence-pending";
pub const ACTIVATED_EVENT: &str = "licence-activated";

pub struct Licence {
    dir: PathBuf,
    ok: AtomicBool,
}

impl Licence {
    /// `existed`: notes.db was there before this start, so this is an update, not a new install.
    pub fn load(dir: &Path, existed: bool) -> Self {
        let (file, pending) = (dir.join(FILE), dir.join(PENDING));
        if !file.exists() {
            if !existed {
                let _ = std::fs::write(&pending, "");
            } else if !pending.exists() {
                write(&file, &serde_json::json!({ "earlier_install": true, "at": crate::sync::now_ms() }));
            }
        }
        Self { dir: dir.to_owned(), ok: AtomicBool::new(file.exists()) }
    }

    pub fn activated(&self) -> bool {
        self.ok.load(Ordering::Relaxed)
    }
}

fn write(file: &Path, v: &serde_json::Value) {
    if let Err(e) = std::fs::write(file, v.to_string()) {
        eprintln!("licence: {e}");
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Check {
    activated: bool,
    /// Signed in, so the answer is about this address.
    email: Option<String>,
    error: Option<String>,
}

#[tauri::command]
pub fn licence_status(l: State<Licence>) -> bool {
    l.activated()
}

/// Asks the server whether the signed-in account owns Sliptab; activates this install if it does.
#[tauri::command]
pub async fn licence_check(app: AppHandle) -> CmdResult<Check> {
    if app.state::<Licence>().activated() {
        return Ok(Check { activated: true, email: None, error: None });
    }
    let Some((email, token)) = crate::sync::signed_in(&app) else {
        return Ok(Check { activated: false, email: None, error: None });
    };
    let me = tauri::async_runtime::spawn_blocking(move || Client::new(crate::sync::SERVER).me(&token))
        .await
        .map_err(|e| e.to_string())?;
    let me = match me {
        Ok(me) => me,
        Err(e) => return Ok(Check { activated: false, email: Some(email), error: Some(e.to_string()) }),
    };
    if !me.owns_app {
        return Ok(Check { activated: false, email: Some(email), error: None });
    }
    let l = app.state::<Licence>();
    write(&l.dir.join(FILE), &serde_json::json!({ "email": me.email, "at": crate::sync::now_ms() }));
    l.ok.store(true, Ordering::Relaxed);
    let _ = std::fs::remove_file(l.dir.join(PENDING));
    crate::start_edge(&app);
    let _ = app.emit(ACTIVATED_EVENT, ());
    Ok(Check { activated: true, email: Some(email), error: None })
}

/// Opens the $4.99 checkout for the signed-in account in the browser.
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
fn an_update_counts_as_activated_and_a_new_install_does_not() {
    let base = std::env::temp_dir().join(format!("sliptab-licence-{}", std::process::id()));
    let (new, old) = (base.join("new"), base.join("old"));
    for d in [&new, &old] {
        std::fs::create_dir_all(d).unwrap();
    }
    assert!(!Licence::load(&new, false).activated());
    assert!(!Licence::load(&new, true).activated(), "quit before activating: still a new install");
    assert!(Licence::load(&old, true).activated());
    assert!(Licence::load(&old, false).activated(), "remembered on the next start");
    let _ = std::fs::remove_dir_all(base);
}
