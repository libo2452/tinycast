use std::sync::atomic::{AtomicBool, Ordering};
use tauri::Manager;
use tauri_plugin_clipboard_manager::ClipboardExt;

pub struct PalettePinState(pub AtomicBool);

#[tauri::command]
pub fn write_clipboard_text(app: tauri::AppHandle, text: String) -> Result<bool, String> {
    app.clipboard()
        .write_text(text)
        .map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
pub fn hide_palette(app: tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("palette") {
        let _ = win.hide();
    }
}

#[tauri::command]
pub fn set_palette_always_on_top(
    app: tauri::AppHandle,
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
pub fn start_palette_drag(app: tauri::AppHandle) -> Result<bool, String> {
    if let Some(win) = app.get_webview_window("palette") {
        win.start_dragging().map_err(|e| e.to_string())?;
        return Ok(true);
    }
    Ok(false)
}
