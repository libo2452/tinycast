mod commands;

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, WindowEvent};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(commands::clipboard::PalettePinState(AtomicBool::new(false)))
        .manage(commands::hotkeys::RegisteredHotkeysState(Mutex::new(
            HashMap::new(),
        )))
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_shell::init())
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
                    if let Ok(mut map) = state.0.lock() {
                        map.insert(
                            toggle.to_string(),
                            commands::hotkeys::HotkeyAction::TogglePalette,
                        );
                    }
                }
            }

            // Build cross-platform system tray menu (Windows notification area & macOS menu bar)
            let toggle_item = MenuItem::with_id(app, "toggle", "显示 / 隐藏命令面板", true, None::<&str>)?;
            let pin_item = MenuItem::with_id(app, "pin", "切换面板置顶", true, None::<&str>)?;
            let settings_item = MenuItem::with_id(app, "settings", "设置...", true, None::<&str>)?;
            let sep = PredefinedMenuItem::separator(app)?;
            let quit_item = MenuItem::with_id(app, "quit", "退出 Tinycast Mini", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&toggle_item, &pin_item, &settings_item, &sep, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Tinycast Mini")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "toggle" => toggle_palette_window(app),
                    "pin" => {
                        if let Some(pin_state) = app.try_state::<commands::clipboard::PalettePinState>() {
                            let next = !pin_state.0.load(Ordering::Relaxed);
                            pin_state.0.store(next, Ordering::Relaxed);
                            let _ = app.emit("tinycast://pin-changed", next);
                        }
                    }
                    "settings" => {
                        if let Some(win) = app.get_webview_window("palette") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                        let _ = app.emit("tinycast://open-settings", "general");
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
                    if !is_pinned {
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
            commands::clipboard::hide_palette,
            commands::clipboard::set_palette_always_on_top,
            commands::clipboard::start_palette_drag,
            commands::hotkeys::sync_global_hotkeys,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Tinycast Mini");
}
