use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::net::IpAddr;
use std::time::{Duration, Instant};
use tauri::AppHandle;
use url::Url;

use crate::emit_palette_event;

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AITestResult {
    pub ok: bool,
    pub latency_ms: Option<u64>,
    pub error: Option<String>,
}

fn is_blocked_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => {
            let [a, b, ..] = v4.octets();
            a == 0
                || a == 10
                || a == 127
                || (a == 169 && b == 254)
                || (a == 172 && (16..=31).contains(&b))
                || (a == 192 && b == 168)
                || (a == 100 && (64..=127).contains(&b))
        }
        IpAddr::V6(v6) => {
            if let Some(mapped) = v6.to_ipv4_mapped() {
                return is_blocked_ip(IpAddr::V4(mapped));
            }
            let first = v6.segments()[0];
            v6.is_loopback()
                || v6.is_unspecified()
                || (first & 0xfe00) == 0xfc00
                || (first & 0xffc0) == 0xfe80
        }
    }
}

fn is_blocked_host(host: &str) -> bool {
    let clean = host.trim().to_ascii_lowercase();
    let unbracketed = clean.trim_start_matches('[').trim_end_matches(']');
    if unbracketed.is_empty()
        || unbracketed == "localhost"
        || unbracketed.ends_with(".localhost")
        || unbracketed.ends_with(".local")
        || unbracketed == "metadata.google.internal"
    {
        return true;
    }
    if let Ok(ip) = unbracketed.parse::<IpAddr>() {
        return is_blocked_ip(ip);
    }
    false
}

fn normalize_base_url(raw: &str) -> String {
    let trimmed = raw.trim().trim_end_matches('/');
    let lower = trimmed.to_ascii_lowercase();
    if lower.ends_with("/chat/completions") {
        trimmed[..trimmed.len() - "/chat/completions".len()]
            .trim_end_matches('/')
            .to_string()
    } else {
        trimmed.to_string()
    }
}

fn validate_https_public_url(raw: &str) -> Result<String, String> {
    let normalized = normalize_base_url(raw);
    if normalized.is_empty() {
        return Err("请填写 API Base URL（例如 https://api.openai.com/v1）。".into());
    }
    let parsed =
        Url::parse(&normalized).map_err(|_| "Base URL 格式无效，请输入完整的 HTTPS 地址。".to_string())?;
    if parsed.scheme() != "https" {
        return Err("出于安全考虑，通用模型接口仅支持 HTTPS 地址。".into());
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("Base URL 中不能包含账号或密码信息。".into());
    }
    let host = parsed
        .host_str()
        .ok_or_else(|| "Base URL 缺少有效域名。".to_string())?;
    if is_blocked_host(host) {
        return Err("不支持本机、局域网或内网元数据地址，请填写公网 API 域名。".into());
    }
    Ok(format!("{}/chat/completions", normalized))
}

fn parse_env_file_for_key(path: &std::path::Path, key: &str) -> Option<String> {
    let content = std::fs::read_to_string(path).ok()?;
    for line in content.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        let Some((k, v)) = trimmed.split_once('=') else {
            continue;
        };
        if k.trim() != key {
            continue;
        }
        let val = v.trim().trim_matches('"').trim_matches('\'').trim();
        if !val.is_empty() {
            return Some(val.to_string());
        }
    }
    None
}

fn read_custom_api_key() -> Option<String> {
    if let Ok(val) = std::env::var("CUSTOM_AI_API_KEY") {
        let clean = val.trim();
        if !clean.is_empty() {
            return Some(clean.to_string());
        }
    }
    if let Ok(cwd) = std::env::current_dir() {
        if let Some(found) = parse_env_file_for_key(&cwd.join(".env"), "CUSTOM_AI_API_KEY") {
            return Some(found);
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            if let Some(found) = parse_env_file_for_key(&parent.join(".env"), "CUSTOM_AI_API_KEY") {
                return Some(found);
            }
        }
    }
    None
}

fn extract_openai_error(status: u16, body: &str) -> String {
    if let Ok(val) = serde_json::from_str::<serde_json::Value>(body) {
        if let Some(msg) = val
            .get("error")
            .and_then(|e| e.get("message").or(Some(e)))
            .and_then(|m| m.as_str())
        {
            if !msg.trim().is_empty() {
                return msg.to_string();
            }
        }
        if let Some(msg) = val.get("message").and_then(|m| m.as_str()) {
            if !msg.trim().is_empty() {
                return msg.to_string();
            }
        }
    }
    match status {
        401 | 403 => "通用模型 API 密钥无效或无权限，请检查环境变量 CUSTOM_AI_API_KEY。".into(),
        429 => "请求频率超限或配额不足，请稍后重试。".into(),
        _ => format!("通用模型接口请求失败（HTTP {}）。", status),
    }
}

fn emit_stream_event(app: &AppHandle, payload: serde_json::Value) {
    if let Ok(json) = serde_json::to_string(&payload) {
        emit_palette_event(app, "tinycast://ai-stream", &json);
    }
}

#[tauri::command]
pub async fn ai_test_model(base_url: String, model_id: String) -> AITestResult {
    let model = model_id.trim();
    if model.is_empty() || model.len() > 120 || model.contains(char::is_whitespace) {
        return AITestResult {
            ok: false,
            latency_ms: None,
            error: Some("请填写有效的模型 ID。".into()),
        };
    }

    let endpoint = match validate_https_public_url(&base_url) {
        Ok(url) => url,
        Err(err) => {
            return AITestResult {
                ok: false,
                latency_ms: None,
                error: Some(err),
            }
        }
    };

    let Some(api_key) = read_custom_api_key() else {
        return AITestResult {
            ok: false,
            latency_ms: None,
            error: Some("未检测到环境变量 CUSTOM_AI_API_KEY（请在系统环境或应用目录 .env 中配置）。".into()),
        };
    };

    let client = match reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .redirect(reqwest::redirect::Policy::none())
        .build()
    {
        Ok(c) => c,
        Err(err) => {
            return AITestResult {
                ok: false,
                latency_ms: None,
                error: Some(err.to_string()),
            }
        }
    };

    let started = Instant::now();
    let res = client
        .post(&endpoint)
        .bearer_auth(api_key)
        .json(&serde_json::json!({
            "model": model,
            "messages": [{ "role": "user", "content": "ping" }],
            "max_tokens": 8,
            "temperature": 0,
            "stream": false
        }))
        .send()
        .await;

    match res {
        Ok(resp) => {
            let status = resp.status().as_u16();
            if resp.status().is_success() {
                AITestResult {
                    ok: true,
                    latency_ms: Some(started.elapsed().as_millis() as u64),
                    error: None,
                }
            } else {
                let text = resp.text().await.unwrap_or_default();
                AITestResult {
                    ok: false,
                    latency_ms: None,
                    error: Some(extract_openai_error(status, &text)),
                }
            }
        }
        Err(err) => AITestResult {
            ok: false,
            latency_ms: None,
            error: Some(if err.is_timeout() {
                "连接超时（15s），请检查 Base URL 或网络状态。".into()
            } else {
                "无法连接到目标通用模型接口，请确认地址正确且支持 OpenAI 兼容协议。".into()
            }),
        },
    }
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub async fn ai_chat_stream(
    app: AppHandle,
    request_id: String,
    messages: Vec<ChatMessage>,
    base_url: String,
    model_id: String,
    temperature: f64,
    max_tokens: u32,
    system_instruction: String,
) -> Result<(), String> {
    let model = model_id.trim().to_string();
    if model.is_empty() || model.len() > 120 || model.contains(char::is_whitespace) {
        return Err("请先配置有效的模型 ID。".into());
    }
    let endpoint = validate_https_public_url(&base_url)?;
    let api_key = read_custom_api_key().ok_or_else(|| {
        "未检测到环境变量 CUSTOM_AI_API_KEY（请在系统环境或应用目录 .env 中配置）。".to_string()
    })?;

    let mut payload_messages = vec![serde_json::json!({
        "role": "system",
        "content": system_instruction.trim().chars().take(2000).collect::<String>(),
    })];
    for msg in messages.into_iter().take(30) {
        let role = if msg.role == "assistant" {
            "assistant"
        } else {
            "user"
        };
        let content = msg.content.trim();
        if !content.is_empty() {
            payload_messages.push(serde_json::json!({
                "role": role,
                "content": content.chars().take(12000).collect::<String>(),
            }));
        }
    }

    let safe_temp = temperature.clamp(0.0, 2.0);
    let safe_tokens = max_tokens.clamp(128, 32768);
    let app_clone = app.clone();
    let req_id = request_id.clone();

    tauri::async_runtime::spawn(async move {
        let client = match reqwest::Client::builder()
            .timeout(Duration::from_secs(45))
            .redirect(reqwest::redirect::Policy::none())
            .build()
        {
            Ok(c) => c,
            Err(err) => {
                emit_stream_event(
                    &app_clone,
                    serde_json::json!({ "requestId": req_id, "type": "error", "error": err.to_string() }),
                );
                return;
            }
        };

        let resp = match client
            .post(&endpoint)
            .bearer_auth(api_key)
            .json(&serde_json::json!({
                "model": model,
                "messages": payload_messages,
                "temperature": safe_temp,
                "max_tokens": safe_tokens,
                "stream": true
            }))
            .send()
            .await
        {
            Ok(r) => r,
            Err(err) => {
                let message = if err.is_timeout() {
                    "通用模型响应超时（45s），请稍后重试。"
                } else {
                    "调用通用模型接口失败，请检查 Base URL、模型 ID 与网络状态。"
                };
                emit_stream_event(
                    &app_clone,
                    serde_json::json!({ "requestId": req_id, "type": "error", "error": message }),
                );
                return;
            }
        };

        if !resp.status().is_success() {
            let status = resp.status().as_u16();
            let text = resp.text().await.unwrap_or_default();
            emit_stream_event(
                &app_clone,
                serde_json::json!({
                    "requestId": req_id,
                    "type": "error",
                    "error": extract_openai_error(status, &text),
                }),
            );
            return;
        }

        let mut stream = resp.bytes_stream();
        let mut buffer = String::new();
        while let Some(chunk_res) = stream.next().await {
            let bytes = match chunk_res {
                Ok(b) => b,
                Err(err) => {
                    emit_stream_event(
                        &app_clone,
                        serde_json::json!({ "requestId": req_id, "type": "error", "error": err.to_string() }),
                    );
                    return;
                }
            };
            buffer.push_str(&String::from_utf8_lossy(&bytes));
            while let Some(pos) = buffer.find('\n') {
                let line = buffer[..pos].trim().to_string();
                buffer.drain(..=pos);
                let Some(data) = line.strip_prefix("data:") else {
                    continue;
                };
                let data_str = data.trim();
                if data_str.is_empty() || data_str == "[DONE]" {
                    continue;
                }
                if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(data_str) {
                    if let Some(err_msg) = parsed
                        .get("error")
                        .and_then(|e| e.get("message"))
                        .and_then(|m| m.as_str())
                    {
                        emit_stream_event(
                            &app_clone,
                            serde_json::json!({ "requestId": req_id, "type": "error", "error": err_msg }),
                        );
                        return;
                    }
                    if let Some(delta) = parsed
                        .get("choices")
                        .and_then(|c| c.get(0))
                        .and_then(|first| first.get("delta"))
                        .and_then(|d| d.get("content"))
                        .and_then(|t| t.as_str())
                    {
                        if !delta.is_empty() {
                            emit_stream_event(
                                &app_clone,
                                serde_json::json!({ "requestId": req_id, "type": "delta", "text": delta }),
                            );
                        }
                    }
                }
            }
        }

        emit_stream_event(
            &app_clone,
            serde_json::json!({ "requestId": req_id, "type": "done" }),
        );
    });

    Ok(())
}

#[tauri::command]
pub fn set_autostart_enabled(enabled: bool) -> Result<bool, String> {
    #[cfg(target_os = "macos")]
    {
        let home = std::env::var("HOME").map_err(|e| e.to_string())?;
        let agents_dir = std::path::PathBuf::from(home).join("Library").join("LaunchAgents");
        let plist_path = agents_dir.join("dev.tinycast.mini.plist");
        if enabled {
            std::fs::create_dir_all(&agents_dir).map_err(|e| e.to_string())?;
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            let plist = format!(
                r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>dev.tinycast.mini</string>
  <key>ProgramArguments</key>
  <array>
    <string>{}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
</dict>
</plist>
"#,
                exe.to_string_lossy()
                    .replace('&', "&amp;")
                    .replace('<', "&lt;")
                    .replace('>', "&gt;")
            );
            std::fs::write(&plist_path, plist).map_err(|e| e.to_string())?;
        } else if plist_path.exists() {
            std::fs::remove_file(&plist_path).map_err(|e| e.to_string())?;
        }
        return Ok(enabled);
    }

    #[cfg(windows)]
    {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let status = if enabled {
            std::process::Command::new("reg")
                .args([
                    "add",
                    r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run",
                    "/v",
                    "TinycastMini",
                    "/t",
                    "REG_SZ",
                    "/d",
                    &format!("\"{}\"", exe.to_string_lossy()),
                    "/f",
                ])
                .status()
                .map_err(|e| e.to_string())?
        } else {
            std::process::Command::new("reg")
                .args([
                    "delete",
                    r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run",
                    "/v",
                    "TinycastMini",
                    "/f",
                ])
                .status()
                .map_err(|e| e.to_string())?
        };
        if !status.success() && enabled {
            return Err("无法写入开机自启动注册表项".into());
        }
        return Ok(enabled);
    }

    #[cfg(not(any(windows, target_os = "macos")))]
    {
        let _ = enabled;
        Ok(false)
    }
}
