use serde::Serialize;
use std::collections::HashSet;
use std::fs;
#[cfg(any(target_os = "macos", windows))]
use std::path::Path;
use std::path::PathBuf;
use std::process::Command;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScannedApp {
    pub name: String,
    pub path: String,
    pub category: String,
    pub platform: String,
    pub icon_key: String,
}

fn infer_app_meta(name: &str, path: &str) -> (&'static str, &'static str) {
    let h = format!("{} {}", name, path).to_lowercase();
    if [
        "code", "cursor", "xcode", "intellij", "webstorm", "pycharm", "goland", "zed", "sublime",
        "vim", "android studio",
    ]
    .iter()
    .any(|k| h.contains(k))
    {
        return ("code", "开发工具");
    }
    if ["terminal", "iterm", "warp", "alacritty", "kitty", "wezterm", "powershell", "cmd"]
        .iter()
        .any(|k| h.contains(k))
    {
        return ("terminal", "终端");
    }
    if ["chrome", "safari", "edge", "firefox", "arc", "brave", "opera", "vivaldi"]
        .iter()
        .any(|k| h.contains(k))
    {
        return ("globe", "浏览器");
    }
    if ["chatgpt", "claude", "ollama", "lm studio", "notion", "raycast", "copilot"]
        .iter()
        .any(|k| h.contains(k))
    {
        return ("sparkles", "效率工具");
    }
    if h.contains("calculator") || h.contains("calc") {
        return ("calculator", "系统工具");
    }
    if h.contains("finder") || h.contains("explorer") {
        return ("folder", "系统工具");
    }
    if h.contains("settings") || h.contains("preferences") {
        return ("settings", "系统工具");
    }
    ("file", "系统应用")
}

#[cfg(target_os = "macos")]
fn scan_macos_dir(dir: &Path, depth: u8, seen: &mut HashSet<String>, out: &mut Vec<ScannedApp>) {
    if depth > 1 || out.len() >= 200 {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        if out.len() >= 200 {
            break;
        }
        let file_name = entry.file_name().to_string_lossy().to_string();
        if file_name.starts_with('.') {
            continue;
        }
        let full_path = entry.path();
        if file_name.ends_with(".app") {
            let display_name = file_name.trim_end_matches(".app").trim().to_string();
            let path_str = full_path.to_string_lossy().to_string();
            let key = path_str.to_lowercase();
            if display_name.is_empty() || !seen.insert(key) {
                continue;
            }
            let (icon_key, category) = infer_app_meta(&display_name, &path_str);
            out.push(ScannedApp {
                name: display_name,
                path: path_str,
                category: category.into(),
                platform: "macos".into(),
                icon_key: icon_key.into(),
            });
        } else if depth == 0 && full_path.is_dir() {
            scan_macos_dir(&full_path, depth + 1, seen, out);
        }
    }
}

#[cfg(windows)]
fn is_ignored_windows_entry(name: &str) -> bool {
    let lower = name.to_lowercase();
    [
        "uninstall",
        "卸载",
        "readme",
        "help",
        "release notes",
        "documentation",
        "manual",
        "update",
        "更新",
        "website",
        "license",
    ]
    .iter()
    .any(|kw| lower.contains(kw))
}

#[cfg(windows)]
fn scan_windows_dir(dir: &Path, depth: u8, seen: &mut HashSet<String>, out: &mut Vec<ScannedApp>) {
    if depth > 4 || out.len() >= 200 {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        if out.len() >= 200 {
            break;
        }
        let file_name = entry.file_name().to_string_lossy().to_string();
        if file_name.starts_with('.') {
            continue;
        }
        let full_path = entry.path();
        if full_path.is_dir() {
            scan_windows_dir(&full_path, depth + 1, seen, out);
            continue;
        }
        let lower = file_name.to_lowercase();
        if !lower.ends_with(".lnk") && !lower.ends_with(".exe") {
            continue;
        }
        let display_name = file_name[..file_name.len() - 4].trim().to_string();
        if display_name.is_empty() || is_ignored_windows_entry(&display_name) {
            continue;
        }
        let key = display_name.to_lowercase();
        if !seen.insert(key) {
            continue;
        }
        let path_str = full_path.to_string_lossy().to_string();
        let (icon_key, category) = infer_app_meta(&display_name, &path_str);
        out.push(ScannedApp {
            name: display_name,
            path: path_str,
            category: category.into(),
            platform: "windows".into(),
            icon_key: icon_key.into(),
        });
    }
}

#[tauri::command]
pub fn scan_installed_apps() -> Result<Vec<ScannedApp>, String> {
    let mut seen = HashSet::new();
    let mut results = Vec::new();

    #[cfg(target_os = "macos")]
    {
        let mut roots = vec![
            PathBuf::from("/Applications"),
            PathBuf::from("/System/Applications"),
            PathBuf::from("/System/Applications/Utilities"),
        ];
        if let Ok(home) = std::env::var("HOME") {
            roots.push(PathBuf::from(home).join("Applications"));
        }
        for root in roots {
            scan_macos_dir(&root, 0, &mut seen, &mut results);
        }
    }

    #[cfg(windows)]
    {
        let mut roots = Vec::new();
        if let Ok(program_data) = std::env::var("ProgramData") {
            roots.push(
                PathBuf::from(program_data)
                    .join("Microsoft")
                    .join("Windows")
                    .join("Start Menu")
                    .join("Programs"),
            );
        }
        if let Ok(app_data) = std::env::var("APPDATA") {
            roots.push(
                PathBuf::from(app_data)
                    .join("Microsoft")
                    .join("Windows")
                    .join("Start Menu")
                    .join("Programs"),
            );
        }
        for root in roots {
            scan_windows_dir(&root, 0, &mut seen, &mut results);
        }
    }

    #[cfg(target_os = "linux")]
    {
        let mut roots = vec![PathBuf::from("/usr/share/applications")];
        if let Ok(home) = std::env::var("HOME") {
            roots.push(PathBuf::from(home).join(".local/share/applications"));
        }
        for root in roots {
            let Ok(entries) = fs::read_dir(&root) else {
                continue;
            };
            for entry in entries.flatten() {
                if results.len() >= 200 {
                    break;
                }
                let path = entry.path();
                if path.extension().and_then(|e| e.to_str()) != Some("desktop") {
                    continue;
                }
                let Ok(content) = fs::read_to_string(&path) else {
                    continue;
                };
                if content.lines().any(|l| l.trim() == "NoDisplay=true") {
                    continue;
                }
                let name = content
                    .lines()
                    .find_map(|l| l.strip_prefix("Name="))
                    .map(str::trim)
                    .unwrap_or("");
                let exec = content
                    .lines()
                    .find_map(|l| l.strip_prefix("Exec="))
                    .map(|v| v.split_whitespace().next().unwrap_or("").trim())
                    .unwrap_or("");
                if name.is_empty() || exec.is_empty() {
                    continue;
                }
                if !seen.insert(name.to_lowercase()) {
                    continue;
                }
                let (icon_key, category) = infer_app_meta(name, exec);
                results.push(ScannedApp {
                    name: name.to_string(),
                    path: exec.to_string(),
                    category: category.into(),
                    platform: "linux".into(),
                    icon_key: icon_key.into(),
                });
            }
        }
    }

    results.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    Ok(results)
}

#[tauri::command]
pub fn launch_app(path: String) -> Result<bool, String> {
    let target = path.trim();
    if target.is_empty() {
        return Err("Application path cannot be empty".into());
    }

    #[cfg(windows)]
    {
        Command::new("cmd")
            .args(["/C", "start", "", target])
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(true);
    }

    #[cfg(target_os = "macos")]
    {
        // Support system preference URL schemes directly via `open <url>`
        if target.starts_with("x-apple.systempreferences:") {
            Command::new("open")
                .arg(target)
                .spawn()
                .map_err(|e| e.to_string())?;
            return Ok(true);
        }

        let mut cmd = Command::new("open");
        if target.ends_with(".app") || target.starts_with('/') {
            cmd.arg(target);
        } else {
            cmd.args(["-a", target]);
        }
        cmd.spawn().map_err(|e| e.to_string())?;
        return Ok(true);
    }

    #[cfg(not(any(windows, target_os = "macos")))]
    {
        let _ = target;
        Ok(false)
    }
}

#[tauri::command]
pub fn open_url(url: String) -> Result<bool, String> {
    let trimmed = url.trim();
    let lower = trimmed.to_ascii_lowercase();
    if !lower.starts_with("http://") && !lower.starts_with("https://") {
        return Err("仅支持 http:// 或 https:// 链接".into());
    }

    #[cfg(windows)]
    {
        Command::new("cmd")
            .args(["/C", "start", "", trimmed])
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(true);
    }

    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(true);
    }

    #[cfg(not(any(windows, target_os = "macos")))]
    {
        let _ = trimmed;
        Ok(false)
    }
}
