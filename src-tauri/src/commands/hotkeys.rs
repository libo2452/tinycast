use std::collections::{HashMap, HashSet};
use std::sync::Mutex;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut};

use crate::commands::clipboard::capture_selected_text_blocking;
use crate::commands::launcher::launch_app;
use crate::commands::window_mgr::{apply_window_layout, WindowLayoutAction};
use crate::emit_palette_event;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HotkeySyncItem {
    pub id: String,
    pub combo: String,
    pub target_path: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HotkeySyncFailure {
    pub id: String,
    pub combo: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HotkeySyncResult {
    pub registered: usize,
    pub failed: Vec<HotkeySyncFailure>,
}

#[derive(Debug, Clone)]
pub enum HotkeyAction {
    TogglePalette,
    ClipboardHistory,
    TranslateSelection,
    OpenNotes,
    OpenSettings,
    WindowLayout(WindowLayoutAction),
    LaunchApp(String),
}

pub struct RegisteredHotkeysState {
    pub actions: Mutex<HashMap<u32, HotkeyAction>>,
    pub window_gap: Mutex<i32>,
}

impl Default for RegisteredHotkeysState {
    fn default() -> Self {
        Self {
            actions: Mutex::new(HashMap::new()),
            window_gap: Mutex::new(12),
        }
    }
}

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
        "\\" | "backslash" => Some(Code::Backslash),
        "`" | "backquote" => Some(Code::Backquote),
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
        "sys:translateSelection" => Some(HotkeyAction::TranslateSelection),
        "sys:openNotes" => Some(HotkeyAction::OpenNotes),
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
    let shortcut_id = shortcut.id();
    let (action, gap) = match app.try_state::<RegisteredHotkeysState>() {
        Some(state) => {
            let act = state
                .actions
                .lock()
                .ok()
                .and_then(|map| map.get(&shortcut_id).cloned());
            let g = state.window_gap.lock().map(|v| *v).unwrap_or(12);
            (act, g)
        }
        None => (None, 12),
    };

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
            emit_palette_event(app, "tinycast://navigate", "clipboard");
        }
        HotkeyAction::TranslateSelection => {
            let app_clone = app.clone();
            std::thread::spawn(move || {
                let selected = capture_selected_text_blocking(&app_clone).unwrap_or_default();
                if let Some(win) = app_clone.get_webview_window("palette") {
                    let _ = win.show();
                    let _ = win.set_focus();
                }
                emit_palette_event(&app_clone, "tinycast://translate-selection", &selected);
            });
        }
        HotkeyAction::OpenNotes => {
            if let Some(win) = app.get_webview_window("palette") {
                let _ = win.show();
                let _ = win.set_focus();
            }
            emit_palette_event(app, "tinycast://navigate", "notes");
        }
        HotkeyAction::OpenSettings => {
            if let Some(win) = app.get_webview_window("palette") {
                let _ = win.show();
                let _ = win.set_focus();
            }
            emit_palette_event(app, "tinycast://open-settings", "general");
        }
        HotkeyAction::WindowLayout(layout) => {
            let _ = apply_window_layout(layout, gap);
        }
        HotkeyAction::LaunchApp(path) => {
            let _ = launch_app(path);
        }
    }
}

#[tauri::command]
pub fn clear_global_hotkeys(
    app: AppHandle,
    state: tauri::State<'_, RegisteredHotkeysState>,
) -> Result<(), String> {
    let _ = app.global_shortcut().unregister_all();
    if let Ok(mut guard) = state.actions.lock() {
        guard.clear();
    }
    Ok(())
}

#[tauri::command]
pub fn sync_global_hotkeys(
    app: AppHandle,
    state: tauri::State<'_, RegisteredHotkeysState>,
    bindings: Vec<HotkeySyncItem>,
    window_gap: Option<i32>,
) -> Result<HotkeySyncResult, String> {
    if let Some(gap) = window_gap {
        if let Ok(mut gap_guard) = state.window_gap.lock() {
            *gap_guard = gap.max(0);
        }
    }

    let gs = app.global_shortcut();
    let _ = gs.unregister_all();

    let mut next_map: HashMap<u32, HotkeyAction> = HashMap::new();
    let mut seen_ids: HashSet<u32> = HashSet::new();
    let mut failed: Vec<HotkeySyncFailure> = Vec::new();
    let mut registered_count = 0usize;

    for item in bindings {
        if item.combo.trim().is_empty() {
            continue;
        }
        let Some(shortcut) = parse_shortcut_combo(&item.combo) else {
            failed.push(HotkeySyncFailure {
                id: item.id,
                combo: item.combo,
                reason: "暂不支持该按键组合".into(),
            });
            continue;
        };
        let Some(action) = build_action(&item) else {
            continue;
        };
        let id = shortcut.id();
        if !seen_ids.insert(id) {
            failed.push(HotkeySyncFailure {
                id: item.id,
                combo: item.combo,
                reason: "与其他快捷键冲突".into(),
            });
            continue;
        }
        match gs.register(shortcut) {
            Ok(()) => {
                next_map.insert(id, action);
                registered_count += 1;
            }
            Err(err) => {
                failed.push(HotkeySyncFailure {
                    id: item.id,
                    combo: item.combo,
                    reason: format!("系统注册失败：{}", err),
                });
            }
        }
    }

    if let Ok(mut guard) = state.actions.lock() {
        *guard = next_map;
    }

    Ok(HotkeySyncResult {
        registered: registered_count,
        failed,
    })
}
