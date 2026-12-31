use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Manager};
use tauri_plugin_clipboard_manager::ClipboardExt;

use crate::emit_palette_event;

pub struct PalettePinState(pub AtomicBool);

pub struct ClipboardWatcherState {
    pub enabled: AtomicBool,
    pub last_seen: Mutex<String>,
}

impl Default for ClipboardWatcherState {
    fn default() -> Self {
        Self {
            enabled: AtomicBool::new(true),
            last_seen: Mutex::new(String::new()),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PasteResult {
    pub copied: bool,
    pub pasted: bool,
    pub fallback_reason: Option<String>,
}

fn record_last_seen(state: &ClipboardWatcherState, text: &str) {
    if let Ok(mut guard) = state.last_seen.lock() {
        *guard = text.to_string();
    }
}

pub fn spawn_clipboard_watcher(app: AppHandle) {
    if let Some(state) = app.try_state::<ClipboardWatcherState>() {
        if let Ok(initial) = app.clipboard().read_text() {
            record_last_seen(&state, &initial);
        }
    }

    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_millis(750));

        let Some(state) = app.try_state::<ClipboardWatcherState>() else {
            continue;
        };
        if !state.enabled.load(Ordering::Relaxed) {
            continue;
        }

        let Ok(text) = app.clipboard().read_text() else {
            continue;
        };
        if text.trim().is_empty() || text.len() > 100_000 {
            continue;
        }

        let should_emit = match state.last_seen.lock() {
            Ok(mut guard) => {
                if *guard == text {
                    false
                } else {
                    *guard = text.clone();
                    true
                }
            }
            Err(_) => false,
        };

        if should_emit {
            emit_palette_event(&app, "tinycast://clipboard-changed", &text);
        }
    });
}

#[tauri::command]
pub fn set_clipboard_watcher_enabled(
    state: tauri::State<'_, ClipboardWatcherState>,
    enabled: bool,
) -> Result<bool, String> {
    state.enabled.store(enabled, Ordering::Relaxed);
    Ok(enabled)
}

#[tauri::command]
pub fn write_clipboard_text(
    app: AppHandle,
    state: tauri::State<'_, ClipboardWatcherState>,
    text: String,
) -> Result<bool, String> {
    record_last_seen(&state, &text);
    app.clipboard()
        .write_text(text)
        .map_err(|e| e.to_string())?;
    Ok(true)
}

fn send_system_key_combo(key: u8) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let ch = (key as char).to_ascii_lowercase();
        let script = format!(
            "tell application \"System Events\" to keystroke \"{}\" using command down",
            ch
        );
        let output = std::process::Command::new("osascript")
            .args(["-e", &script])
            .output()
            .map_err(|e| format!("无法执行系统快捷键：{}", e))?;
        if !output.status.success() {
            return Err(
                "需授予辅助功能权限（系统设置 → 隐私与安全性 → 辅助功能）才能自动读取选中文字或自动粘贴"
                    .into(),
            );
        }
        return Ok(());
    }

    #[cfg(windows)]
    {
        use std::mem::size_of;
        use windows::Win32::UI::Input::KeyboardAndMouse::{
            SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS,
            KEYEVENTF_KEYUP, VIRTUAL_KEY, VK_CONTROL,
        };

        fn make_key(vk: VIRTUAL_KEY, flags: KEYBD_EVENT_FLAGS) -> INPUT {
            INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: vk,
                        wScan: 0,
                        dwFlags: flags,
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            }
        }

        let target_vk = VIRTUAL_KEY(key as u16);
        let inputs = [
            make_key(VK_CONTROL, KEYBD_EVENT_FLAGS(0)),
            make_key(target_vk, KEYBD_EVENT_FLAGS(0)),
            make_key(target_vk, KEYEVENTF_KEYUP),
            make_key(VK_CONTROL, KEYEVENTF_KEYUP),
        ];

        let sent = unsafe { SendInput(&inputs, size_of::<INPUT>() as i32) };
        if sent != inputs.len() as u32 {
            return Err("系统阻止了模拟快捷键（目标窗口可能为管理员权限）".into());
        }
        return Ok(());
    }

    #[cfg(not(any(windows, target_os = "macos")))]
    {
        let _ = key;
        Err("当前平台暂不支持模拟系统快捷键".into())
    }
}

fn send_system_paste() -> Result<(), String> {
    send_system_key_combo(b'V')
}

fn send_system_copy() -> Result<(), String> {
    send_system_key_combo(b'C')
}

/// Captures currently selected text from the frontmost OS window without polluting
/// the user's clipboard history or losing the previous clipboard value.
pub fn capture_selected_text_blocking(app: &AppHandle) -> Result<String, String> {
    let sentinel = format!("__TINYCAST_SEL_{}__", std::process::id());
    let prev_text = app.clipboard().read_text().ok();

    if let Some(state) = app.try_state::<ClipboardWatcherState>() {
        record_last_seen(&state, &sentinel);
    }
    let _ = app.clipboard().write_text(&sentinel);

    std::thread::sleep(Duration::from_millis(50));
    let copy_res = send_system_copy();
    std::thread::sleep(Duration::from_millis(120));

    let captured = app.clipboard().read_text().unwrap_or_default();

    // Restore original clipboard silently and prevent watcher echo
    let restore = prev_text.unwrap_or_default();
    if let Some(state) = app.try_state::<ClipboardWatcherState>() {
        record_last_seen(&state, &restore);
    }
    let _ = app.clipboard().write_text(&restore);

    copy_res?;
    if captured == sentinel {
        return Ok(String::new());
    }
    Ok(captured.trim().to_string())
}

#[tauri::command]
pub async fn read_selected_text(app: AppHandle) -> Result<String, String> {
    let app_clone = app.clone();
    tauri::async_runtime::spawn_blocking(move || capture_selected_text_blocking(&app_clone))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn paste_to_frontmost(
    app: AppHandle,
    state: tauri::State<'_, ClipboardWatcherState>,
    text: String,
    hide_before_paste: Option<bool>,
) -> Result<PasteResult, String> {
    record_last_seen(&state, &text);
    app.clipboard()
        .write_text(text)
        .map_err(|e| e.to_string())?;

    let should_hide = hide_before_paste.unwrap_or(true);
    if should_hide {
        if let Some(win) = app.get_webview_window("palette") {
            let _ = win.hide();
        }
    }

    let paste_outcome = tauri::async_runtime::spawn_blocking(move || {
        std::thread::sleep(Duration::from_millis(120));
        send_system_paste()
    })
    .await
    .map_err(|e| e.to_string())?;

    match paste_outcome {
        Ok(()) => Ok(PasteResult {
            copied: true,
            pasted: true,
            fallback_reason: None,
        }),
        Err(reason) => Ok(PasteResult {
            copied: true,
            pasted: false,
            fallback_reason: Some(reason),
        }),
    }
}

#[tauri::command]
pub fn hide_palette(app: AppHandle) {
    if let Some(win) = app.get_webview_window("palette") {
        let _ = win.hide();
    }
}

#[tauri::command]
pub fn set_palette_always_on_top(
    app: AppHandle,
    state: tauri::State<'_, PalettePinState>,
    pinned: bool,
) -> Result<bool, String> {
    state.0.store(pinned, Ordering::Relaxed);
    if let Some(win) = app.get_webview_window("palette") {
        // Keep popup floating above other apps when invoked; PalettePinState controls blur auto-hide.
        win.set_always_on_top(true).map_err(|e| e.to_string())?;
    }
    Ok(pinned)
}

#[tauri::command]
pub fn start_palette_drag(app: AppHandle) -> Result<bool, String> {
    if let Some(win) = app.get_webview_window("palette") {
        win.start_dragging().map_err(|e| e.to_string())?;
        return Ok(true);
    }
    Ok(false)
}
