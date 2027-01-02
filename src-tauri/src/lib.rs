mod commands;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, WindowEvent, Wry};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

struct PomodoroTrayMenuState {
    toggle_item: Mutex<Option<MenuItem<Wry>>>,
    skip_item: Mutex<Option<MenuItem<Wry>>>,
    reset_item: Mutex<Option<MenuItem<Wry>>>,
}

impl Default for PomodoroTrayMenuState {
    fn default() -> Self {
        Self {
            toggle_item: Mutex::new(None),
            skip_item: Mutex::new(None),
            reset_item: Mutex::new(None),
        }
    }
}

pub fn emit_palette_event(app: &tauri::AppHandle, name: &str, payload: &str) {
    let _ = app.emit(name, payload);
    if let Some(win) = app.get_webview_window("palette") {
        let name_json = serde_json::to_string(name).unwrap_or_else(|_| "\"\"".into());
        let payload_json = serde_json::to_string(payload).unwrap_or_else(|_| "null".into());
        let js = format!(
            "window.dispatchEvent(new CustomEvent('tinycast:ipc', {{ detail: {{ event: {}, payload: {} }} }}));",
            name_json, payload_json
        );
        let _ = win.eval(&js);
    }
}

fn toggle_palette_window(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("palette") {
        if win.is_visible().unwrap_or(false) {
            let _ = win.hide();
        } else {
            let _ = win.show();
            let _ = win.set_focus();
        }
    }
}

#[tauri::command]
fn set_auto_hide_on_blur(
    state: tauri::State<'_, commands::clipboard::AutoHideOnBlurState>,
    enabled: bool,
) {
    state.0.store(enabled, Ordering::Relaxed);
}

#[tauri::command]
fn set_tray_title(
    app: tauri::AppHandle,
    state: tauri::State<'_, PomodoroTrayMenuState>,
    title: Option<String>,
    status: Option<String>,
) {
    if let Some(tray) = app.tray_by_id("main-tray") {
        let clean = title.unwrap_or_default();
        #[cfg(target_os = "macos")]
        {
            let _ = tray.set_title(if clean.is_empty() { None } else { Some(clean.as_str()) });
        }
        let tooltip = if clean.is_empty() {
            "Tinycast Mini".to_string()
        } else {
            format!("Tinycast Mini · {}", clean)
        };
        let _ = tray.set_tooltip(Some(tooltip.as_str()));
    }

    let st = status.unwrap_or_else(|| "idle".to_string());
    let (toggle_label, can_reset) = match st.as_str() {
        "running" => ("暂停番茄钟", true),
        "paused" => ("继续番茄钟", true),
        _ => ("开始番茄钟", false),
    };
    if let Ok(guard) = state.toggle_item.lock() {
        if let Some(item) = guard.as_ref() {
            let _ = item.set_text(toggle_label);
        }
    }
    if let Ok(guard) = state.reset_item.lock() {
        if let Some(item) = guard.as_ref() {
            let _ = item.set_enabled(can_reset);
        }
    }
    if let Ok(guard) = state.skip_item.lock() {
        if let Some(item) = guard.as_ref() {
            let _ = item.set_enabled(true);
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(commands::clipboard::PalettePinState(AtomicBool::new(false)))
        .manage(commands::clipboard::AutoHideOnBlurState(AtomicBool::new(true)))
        .manage(commands::clipboard::ClipboardWatcherState::default())
        .manage(commands::hotkeys::RegisteredHotkeysState::default())
        .manage(PomodoroTrayMenuState::default())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        commands::hotkeys::dispatch_hotkey_action(app, shortcut);
                    }
                })
                .build(),
        )
        .setup(|app| {
            // Keep macOS launcher out of the Dock (menu-bar / spotlight style accessory app)
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            // Register initial default toggle shortcut before frontend syncs custom bindings
            let toggle = Shortcut::new(Some(Modifiers::ALT), Code::Space);
            if app.global_shortcut().register(toggle).is_ok() {
                if let Some(state) = app.try_state::<commands::hotkeys::RegisteredHotkeysState>() {
                    if let Ok(mut map) = state.actions.lock() {
                        map.insert(
                            toggle.id(),
                            commands::hotkeys::HotkeyAction::TogglePalette,
                        );
                    }
                }
            }

            // Build cross-platform system tray menu (Windows notification area & macOS menu bar)
            let toggle_item = MenuItem::with_id(app, "toggle", "显示 / 隐藏命令面板", true, None::<&str>)?;
            let sep_pomo = PredefinedMenuItem::separator(app)?;
            let pomodoro_item = MenuItem::with_id(app, "pomodoro", "打开番茄计时", true, None::<&str>)?;
            let pomo_toggle_item = MenuItem::with_id(app, "pomo_toggle", "开始番茄钟", true, None::<&str>)?;
            let pomo_skip_item = MenuItem::with_id(app, "pomo_skip", "跳过到下一阶段", true, None::<&str>)?;
            let pomo_reset_item = MenuItem::with_id(app, "pomo_reset", "重置番茄钟", false, None::<&str>)?;
            let sep_sys = PredefinedMenuItem::separator(app)?;
            let pin_item = MenuItem::with_id(app, "pin", "切换面板置顶", true, None::<&str>)?;
            let settings_item = MenuItem::with_id(app, "settings", "设置...", true, None::<&str>)?;
            let sep_quit = PredefinedMenuItem::separator(app)?;
            let quit_item = MenuItem::with_id(app, "quit", "退出 Tinycast Mini", true, None::<&str>)?;
            let menu = Menu::with_items(
                app,
                &[
                    &toggle_item,
                    &sep_pomo,
                    &pomodoro_item,
                    &pomo_toggle_item,
                    &pomo_skip_item,
                    &pomo_reset_item,
                    &sep_sys,
                    &pin_item,
                    &settings_item,
                    &sep_quit,
                    &quit_item,
                ],
            )?;

            if let Some(pomo_menu) = app.try_state::<PomodoroTrayMenuState>() {
                if let Ok(mut g) = pomo_menu.toggle_item.lock() {
                    *g = Some(pomo_toggle_item);
                }
                if let Ok(mut g) = pomo_menu.skip_item.lock() {
                    *g = Some(pomo_skip_item);
                }
                if let Ok(mut g) = pomo_menu.reset_item.lock() {
                    *g = Some(pomo_reset_item);
                }
            }

            let mut tray_builder = TrayIconBuilder::with_id("main-tray")
                .menu(&menu)
                .tooltip("Tinycast Mini")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "toggle" => toggle_palette_window(app),
                    "pomodoro" => {
                        if let Some(win) = app.get_webview_window("palette") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                        emit_palette_event(app, "tinycast://navigate", "pomodoro");
                    }
                    "pomo_toggle" => emit_palette_event(app, "tinycast://pomodoro-action", "toggle"),
                    "pomo_skip" => emit_palette_event(app, "tinycast://pomodoro-action", "skip"),
                    "pomo_reset" => emit_palette_event(app, "tinycast://pomodoro-action", "reset"),
                    "pin" => {
                        if let Some(pin_state) = app.try_state::<commands::clipboard::PalettePinState>() {
                            let next = !pin_state.0.load(Ordering::Relaxed);
                            pin_state.0.store(next, Ordering::Relaxed);
                            emit_palette_event(app, "tinycast://pin-changed", if next { "true" } else { "false" });
                        }
                    }
                    "settings" => {
                        if let Some(win) = app.get_webview_window("palette") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                        emit_palette_event(app, "tinycast://open-settings", "general");
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        toggle_palette_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            let _ = tray_builder.build(app);

            // Start lightweight background clipboard watcher for macOS / Windows
            commands::clipboard::spawn_clipboard_watcher(app.handle().clone());

            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "palette" {
                if let WindowEvent::Focused(false) = event {
                    let is_pinned = window
                        .app_handle()
                        .try_state::<commands::clipboard::PalettePinState>()
                        .map(|s| s.0.load(Ordering::Relaxed))
                        .unwrap_or(false);
                    let auto_hide = window
                        .app_handle()
                        .try_state::<commands::clipboard::AutoHideOnBlurState>()
                        .map(|s| s.0.load(Ordering::Relaxed))
                        .unwrap_or(true);
                    if auto_hide && !is_pinned {
                        let _ = window.hide();
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::launcher::launch_app,
            commands::launcher::scan_installed_apps,
            commands::launcher::open_url,
            commands::window_mgr::apply_window_layout,
            commands::clipboard::write_clipboard_text,
            commands::clipboard::paste_to_frontmost,
            commands::clipboard::read_selected_text,
            commands::clipboard::set_clipboard_watcher_enabled,
            commands::clipboard::set_clipboard_privacy_config,
            commands::clipboard::hide_palette,
            commands::clipboard::set_palette_always_on_top,
            commands::clipboard::start_palette_drag,
            commands::hotkeys::sync_global_hotkeys,
            commands::hotkeys::clear_global_hotkeys,
            commands::ai::ai_chat_stream,
            commands::ai::ai_test_model,
            commands::ai::set_autostart_enabled,
            set_auto_hide_on_blur,
            set_tray_title,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Tinycast Mini");
}
