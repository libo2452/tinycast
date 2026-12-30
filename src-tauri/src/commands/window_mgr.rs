use serde::Deserialize;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum WindowLayoutAction {
    LeftHalf,
    RightHalf,
    TopHalf,
    BottomHalf,
    TopLeft,
    TopRight,
    BottomLeft,
    BottomRight,
    FirstThird,
    CenterThird,
    LastThird,
    FirstTwoThirds,
    LastTwoThirds,
    Center,
    Maximize,
    Restore,
}

#[cfg(any(windows, target_os = "macos"))]
fn compute_layout_rect(
    action: &WindowLayoutAction,
    work_x: i32,
    work_y: i32,
    work_w: i32,
    work_h: i32,
    gap: i32,
) -> (i32, i32, i32, i32) {
    let g = gap.max(0);
    let ux = work_x + g;
    let uy = work_y + g;
    let uw = (work_w - g * 2).max(240);
    let uh = (work_h - g * 2).max(180);
    let hw = (uw - g) / 2;
    let hh = (uh - g) / 2;
    let tw = (uw - g * 2) / 3;

    match action {
        WindowLayoutAction::LeftHalf => (ux, uy, hw, uh),
        WindowLayoutAction::RightHalf => (ux + hw + g, uy, hw, uh),
        WindowLayoutAction::TopHalf => (ux, uy, uw, hh),
        WindowLayoutAction::BottomHalf => (ux, uy + hh + g, uw, hh),
        WindowLayoutAction::TopLeft => (ux, uy, hw, hh),
        WindowLayoutAction::TopRight => (ux + hw + g, uy, hw, hh),
        WindowLayoutAction::BottomLeft => (ux, uy + hh + g, hw, hh),
        WindowLayoutAction::BottomRight => (ux + hw + g, uy + hh + g, hw, hh),
        WindowLayoutAction::FirstThird => (ux, uy, tw, uh),
        WindowLayoutAction::CenterThird => (ux + tw + g, uy, tw, uh),
        WindowLayoutAction::LastThird => (ux + (tw + g) * 2, uy, tw, uh),
        WindowLayoutAction::FirstTwoThirds => (ux, uy, tw * 2 + g, uh),
        WindowLayoutAction::LastTwoThirds => (ux + tw + g, uy, tw * 2 + g, uh),
        WindowLayoutAction::Maximize => (ux, uy, uw, uh),
        WindowLayoutAction::Center => {
            let cw = (uw as f32 * 0.68) as i32;
            let ch = (uh as f32 * 0.72) as i32;
            (ux + (uw - cw) / 2, uy + (uh - ch) / 2, cw, ch)
        }
        WindowLayoutAction::Restore => (ux + uw / 8, uy + uh / 10, (uw * 3) / 4, (uh * 3) / 4),
    }
}

#[tauri::command]
pub fn apply_window_layout(action: WindowLayoutAction, gap: i32) -> Result<bool, String> {
    #[cfg(windows)]
    {
        use std::mem::size_of;
        use windows::Win32::Foundation::RECT;
        use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_EXTENDED_FRAME_BOUNDS};
        use windows::Win32::Graphics::Gdi::{
            GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST,
        };
        use windows::Win32::UI::WindowsAndMessaging::{
            GetForegroundWindow, GetWindowRect, SetWindowPos, SWP_NOACTIVATE, SWP_NOZORDER,
        };

        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.0.is_null() {
                return Ok(false);
            }
            let monitor = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
            let mut mi = MONITORINFO {
                cbSize: size_of::<MONITORINFO>() as u32,
                ..Default::default()
            };
            if !GetMonitorInfoW(monitor, &mut mi).as_bool() {
                return Ok(false);
            }

            let work = mi.rcWork;
            let (tx, ty, tw_out, th_out) = compute_layout_rect(
                &action,
                work.left,
                work.top,
                work.right - work.left,
                work.bottom - work.top,
                gap,
            );

            // Compensate invisible DWM resize shadow border on Windows 10/11
            let mut win_rect = RECT::default();
            let mut frame_rect = RECT::default();
            let _ = GetWindowRect(hwnd, &mut win_rect);
            let _ = DwmGetWindowAttribute(
                hwnd,
                DWMWA_EXTENDED_FRAME_BOUNDS,
                (&mut frame_rect as *mut RECT).cast(),
                size_of::<RECT>() as u32,
            );

            let left_border = frame_rect.left - win_rect.left;
            let top_border = frame_rect.top - win_rect.top;
            let right_border = win_rect.right - frame_rect.right;
            let bottom_border = win_rect.bottom - frame_rect.bottom;

            let _ = SetWindowPos(
                hwnd,
                None,
                tx - left_border,
                ty - top_border,
                tw_out + left_border + right_border,
                th_out + top_border + bottom_border,
                SWP_NOZORDER | SWP_NOACTIVATE,
            );
        }
        return Ok(true);
    }

    #[cfg(target_os = "macos")]
    {
        use std::process::Command;

        // Read primary screen bounds via Finder desktop window (menu bar offset reserved cleanly)
        let bounds_output = Command::new("osascript")
            .args(["-e", "tell application \"Finder\" to get bounds of window of desktop"])
            .output()
            .map_err(|e| e.to_string())?;

        if !bounds_output.status.success() {
            return Err(String::from_utf8_lossy(&bounds_output.stderr).trim().to_string());
        }

        let bounds_str = String::from_utf8_lossy(&bounds_output.stdout);
        let nums: Vec<i32> = bounds_str
            .split(',')
            .filter_map(|s| s.trim().parse::<i32>().ok())
            .collect();

        if nums.len() != 4 {
            return Ok(false);
        }

        let menu_bar_height = 25;
        let work_x = nums[0];
        let work_y = nums[1] + menu_bar_height;
        let work_w = (nums[2] - nums[0]).max(320);
        let work_h = (nums[3] - nums[1] - menu_bar_height).max(240);

        let (tx, ty, tw_out, th_out) =
            compute_layout_rect(&action, work_x, work_y, work_w, work_h, gap);

        // Uses Accessibility permission (`System Settings > Privacy & Security > Accessibility`)
        let script = format!(
            "tell application \"System Events\" to tell (first application process whose frontmost is true) to tell window 1 to set {{position, size}} to {{{{{}, {}}}, {{{}, {}}}}}",
            tx, ty, tw_out, th_out
        );

        let status = Command::new("osascript")
            .args(["-e", &script])
            .output()
            .map_err(|e| e.to_string())?;

        if !status.status.success() {
            let err = String::from_utf8_lossy(&status.stderr);
            return Err(format!(
                "macOS 窗口调整需要辅助功能权限（系统设置 → 隐私与安全性 → 辅助功能）: {}",
                err.trim()
            ));
        }

        return Ok(true);
    }

    #[cfg(not(any(windows, target_os = "macos")))]
    {
        let _ = (action, gap);
        Ok(false)
    }
}
