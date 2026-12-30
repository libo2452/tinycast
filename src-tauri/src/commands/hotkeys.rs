use std::collections::HashMap;
use std::sync::Mutex;
use serde::Deserialize;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut};

use crate::commands::launcher::launch_app;
use crate::commands::window_mgr::{apply_window_layout, WindowLayoutAction};

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HotkeySyncItem {
    pub id: String,
    pub combo: String,
    pub target_path: Option<String>,
}

#[derive(Debug, Clone)]
pub enum HotkeyAction {
    TogglePalette,
    ClipboardHistory,
    OpenSettings,
    WindowLayout(WindowLayoutAction),
    LaunchApp(String),
}

pub struct RegisteredHotkeysState(pub Mutex<HashMap<String, HotkeyAction>>);

fn parse_key_code(key: &str) -> Option<Code> {
    match key.trim().to_ascii_lowercase().as_str() {
        "space" => Some(Code::Space),
        "enter" | "return" => Some(Code::Enter),
        "tab" => Some(Code::Tab),
        "escape" | "esc" => Some(Code::Escape),
        "backspace" => Some(Code::Backspace),
        "delete" => Some(Code::Delete),
        "left" | "arrowleft" => Some(Code::ArrowLeft),
        "right" | "arrowright" => Some(Code::ArrowRight),
        "up" | "arrowup" => Some(Code::ArrowUp),
        "down" | "arrowdown" => Some(Code::ArrowDown),
        "," | "comma" => Some(Code::Comma),
        "." | "period" => Some(Code::Period),
        "/" | "slash" => Some(Code::Slash),
        ";" | "semicolon" => Some(Code::Semicolon),
        "'" | "quote" => Some(Code::Quote),
        "[" | "bracketleft" => Some(Code::BracketLeft),
        "]" | "bracketright" => Some(Code::BracketRight),
        "-" | "minus" => Some(Code::Minus),
        "=" | "equal" => Some(Code::Equal),
        "a" => Some(Code::KeyA),
        "b" => Some(Code::KeyB),
        "c" => Some(Code::KeyC),
        "d" => Some(Code::KeyD),
        "e" => Some(Code::KeyE),
        "f" => Some(Code::KeyF),
        "g" => Some(Code::KeyG),
        "h" => Some(Code::KeyH),
        "i" => Some(Code::KeyI),
        "j" => Some(Code::KeyJ),
        "k" => Some(Code::KeyK),
        "l" => Some(Code::KeyL),
        "m" => Some(Code::KeyM),
        "n" => Some(Code::KeyN),
        "o" => Some(Code::KeyO),
        "p" => Some(Code::KeyP),
        "q" => Some(Code::KeyQ),
        "r" => Some(Code::KeyR),
        "s" => Some(Code::KeyS),
        "t" => Some(Code::KeyT),
        "u" => Some(Code::KeyU),
        "v" => Some(Code::KeyV),
        "w" => Some(Code::KeyW),
        "x" => Some(Code::KeyX),
        "y" => Some(Code::KeyY),
        "z" => Some(Code::KeyZ),
        "0" => Some(Code::Digit0),
        "1" => Some(Code::Digit1),
        "2" => Some(Code::Digit2),
        "3" => Some(Code::Digit3),
        "4" => Some(Code::Digit4),
        "5" => Some(Code::Digit5),
        "6" => Some(Code::Digit6),
        "7" => Some(Code::Digit7),
        "8" => Some(Code::Digit8),
        "9" => Some(Code::Digit9),
        "f1" => Some(Code::F1),
        "f2" => Some(Code::F2),
        "f3" => Some(Code::F3),
        "f4" => Some(Code::F4),
        "f5" => Some(Code::F5),
        "f6" => Some(Code::F6),
        "f7" => Some(Code::F7),
        "f8" => Some(Code::F8),
        "f9" => Some(Code::F9),
        "f10" => Some(Code::F10),
        "f11" => Some(Code::F11),
        "f12" => Some(Code::F12),
        _ => None,
    }
}

pub fn parse_shortcut_combo(combo: &str) -> Option<Shortcut> {
    let parts: Vec<&str> = combo.split('+').map(str::trim).filter(|s| !s.is_empty()).collect();
    if parts.is_empty() {
        return None;
    }
    let mut mods = Modifiers::empty();
    let mut code: Option<Code> = None;

    for part in parts {
        match part.to_ascii_lowercase().as_str() {
            "ctrl" | "control" => mods |= Modifiers::CONTROL,
            "alt" | "option" => mods |= Modifiers::ALT,
            "shift" => mods |= Modifiers::SHIFT,
            "win" | "meta" | "cmd" | "command" | "super" => mods |= Modifiers::SUPER,
            other => {
                code = parse_key_code(other);
            }
        }
    }

    let key = code?;
    Some(Shortcut::new(if mods.is_empty() { None } else { Some(mods) }, key))
}

fn build_action(item: &HotkeySyncItem) -> Option<HotkeyAction> {
    match item.id.as_str() {
        "sys:togglePalette" => Some(HotkeyAction::TogglePalette),
        "sys:clipboardHistory" => Some(HotkeyAction::ClipboardHistory),
        "sys:openSettings" => Some(HotkeyAction::OpenSettings),
        "sys:windowLeftHalf" => Some(HotkeyAction::WindowLayout(WindowLayoutAction::LeftHalf)),
        "sys:windowRightHalf" => Some(HotkeyAction::WindowLayout(WindowLayoutAction::RightHalf)),
        "sys:windowMaximize" => Some(HotkeyAction::WindowLayout(WindowLayoutAction::Maximize)),
        id if id.starts_with("app:") => item
            .target_path
            .as_ref()
            .filter(|p| !p.trim().is_empty())
            .map(|p| HotkeyAction::LaunchApp(p.clone())),
        _ => None,
    }
}

pub fn dispatch_hotkey_action(app: &AppHandle, shortcut: &Shortcut) {
    let key_id = shortcut.to_string();
    let action = app
        .try_state::<RegisteredHotkeysState>()
        .and_then(|state| state.0.lock().ok().and_then(|map| map.get(&key_id).cloned()));

    let Some(action) = action else {
        return;
    };

    match action {
        HotkeyAction::TogglePalette => {
            if let Some(win) = app.get_webview_window("palette") {
                if win.is_visible().unwrap_or(false) {
                    let _ = win.hide();
                } else {
                    let _ = win.show();
                    let _ = win.set_focus();
                }
            }
        }
        HotkeyAction::ClipboardHistory => {
            if let Some(win) = app.get_webview_window("palette") {
                let _ = win.show();
                let _ = win.set_focus();
            }
            let _ = app.emit("tinycast://navigate", "clipboard");
        }
        HotkeyAction::OpenSettings => {
            if let Some(win) = app.get_webview_window("palette") {
                let _ = win.show();
                let _ = win.set_focus();
            }
            let _ = app.emit("tinycast://open-settings", "general");
        }
        HotkeyAction::WindowLayout(layout) => {
            let _ = apply_window_layout(layout, 12);
        }
        HotkeyAction::LaunchApp(path) => {
            let _ = launch_app(path);
        }
    }
}

#[tauri::command]
pub fn sync_global_hotkeys(
    app: AppHandle,
    state: tauri::State<'_, RegisteredHotkeysState>,
    bindings: Vec<HotkeySyncItem>,
) -> Result<usize, String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();

    let mut next_map: HashMap<String, HotkeyAction> = HashMap::new();
    let mut registered_count = 0usize;

    for item in bindings {
        let Some(shortcut) = parse_shortcut_combo(&item.combo) else {
            continue;
        };
        let Some(action) = build_action(&item) else {
            continue;
        };
        if gs.register(shortcut).is_ok() {
            next_map.insert(shortcut.to_string(), action);
            registered_count += 1;
        }
    }

    if let Ok(mut guard) = state.0.lock() {
        *guard = next_map;
    }

    Ok(registered_count)
}
