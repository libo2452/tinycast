use std::process::Command;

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
    if !url.starts_with("http://") && !url.starts_with("https://") {
        return Err("Only http/https URLs are allowed".into());
    }

    #[cfg(windows)]
    {
        Command::new("cmd")
            .args(["/C", "start", "", &url])
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(true);
    }

    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(&url)
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(true);
    }

    #[cfg(not(any(windows, target_os = "macos")))]
    {
        let _ = url;
        Ok(false)
    }
}
