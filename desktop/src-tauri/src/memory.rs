//! Keeping the web views small. Each window is a whole browser engine (WebView2 on Windows,
//! WebKitGTK on Linux), so this is where Sliptab's memory goes; the Rust side is a few MB.

use tauri::WebviewWindow;

/// Linux: WebKit's default cache model is the web-browser one, which keeps decoded pages and
/// resources around for back/forward navigation. Sliptab loads one local page per window, so the
/// document-viewer model (smallest caches) loses nothing.
pub fn tune(w: &WebviewWindow) {
    #[cfg(target_os = "linux")]
    let _ = w.with_webview(|wv| {
        use webkit2gtk::{CacheModel, WebContextExt, WebViewExt};
        if let Some(ctx) = wv.inner().context() {
            ctx.set_cache_model(CacheModel::DocumentViewer);
        }
    });
    #[cfg(not(target_os = "linux"))]
    let _ = w;
}

/// Windows: tell WebView2 how much memory it may keep. The page asks for "low" after the panel
/// has been collapsed for a while (only the bar showing) and "normal" as soon as it is hovered
/// or opened; with low, WebView2 trims its caches and working set. No effect on other systems.
#[tauri::command]
pub fn webview_memory(window: WebviewWindow, low: bool) {
    #[cfg(windows)]
    let _ = window.with_webview(move |wv| {
        use webview2_com::Microsoft::Web::WebView2::Win32::{
            ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
            COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
        };
        use windows_core::Interface;
        let level = if low {
            COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
        } else {
            COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
        };
        // SAFETY: COM calls on the web view's own thread (with_webview runs there); older
        // WebView2 runtimes without ICoreWebView2_19 just fail the cast and nothing happens.
        unsafe {
            if let Ok(core) = wv.controller().CoreWebView2() {
                if let Ok(c19) = core.cast::<ICoreWebView2_19>() {
                    let _ = c19.SetMemoryUsageTargetLevel(level);
                }
            }
        }
    });
    #[cfg(not(windows))]
    let _ = (window, low);
}
