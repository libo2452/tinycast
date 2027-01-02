# Tinycast Mini (Hybrid Shell: Tauri 2 + React)

基于「混合轻量壳」路线打造的跨平台最小可用版 **Tinycast**（支持 **Windows** 与 **macOS**）：

- **前端（`src/`）**：React 19 + TypeScript + Tailwind CSS v4
  - `src/core/`：纯逻辑层（模糊搜索、安全算术/单位/汇率/日期计算器、窗口布局几何引擎、片段展开、Markdown 解析、快捷键匹配与冲突检测、跨平台适配、AI 模型配置、自定义应用校验、面板尺寸约束与 Raycast 配置导入导出），全部配有 `node:test` 单元测试
  - `src/bridge/tauriBridge.ts`：双模式 IPC 桥，在 Tauri 2 桌面环境中调用 Rust 原生命令，在浏览器预览中无缝降级为本地交互桌面
- **桌面宿主（`src-tauri/`）**：Tauri 2 + Rust（支持 `.msi` / `.exe` / `.dmg` / `.app`）
  - **Windows**：Win32 `SetWindowPos` + `DwmGetWindowAttribute(DWMWA_EXTENDED_FRAME_BOUNDS)` 无缝贴靠，`cmd /C start` 启动应用
  - **macOS**：`ActivationPolicy::Accessory` 菜单栏驻留不占 Dock，`open` / `open -a` 启动 `.app` 或系统设置，通过 `osascript` 调用辅助功能调整前台窗口（需在「系统设置 → 隐私与安全性 → 辅助功能」授予权限）
  - 全局热键 `Alt+Space` / `⌥Space` 呼出/隐藏无边框透明命令面板，支持顶栏拖动、右下角缩放与尺寸记忆、`set_always_on_top` / `PalettePinState` 面板置顶（开启后失焦不自动隐藏）、系统托盘菜单以及常用功能置顶到「已置顶」分组
- **使用指引**：应用内「设置 → 使用指引」提供 Windows、macOS 与 Web 预览三套完整操作步骤、快捷键对照表与权限提示

## 窗口拖动、缩放与置顶

- **拖动面板**：按住命令面板顶部抓手栏移动位置（桌面壳调用 Tauri `start_dragging()`，Web 预览内实时约束在可视区域内）；双击抓手栏或点击「复位」回到居中位置并还原默认尺寸
- **缩放面板**：拖拽命令面板右下角抓手可调整宽高（自动记忆尺寸）
- **面板置顶**：点击命令面板右上角「置顶」按钮，开启后不会因失焦或执行动作自动收起
- **功能置顶**：鼠标悬停任意工具、应用或窗口布局行点击图钉，即可将其置顶到顶部「已置顶」分组，状态随配置导出备份保存
- **桌面窗口置顶**：模拟桌面中的每个背景窗口也支持拖动标题栏与点击图钉置顶层级

## 环境要求（版本说明）

| 工具 | 推荐版本 | 最低要求 | 说明 |
| --- | --- | --- | --- |
| **Node.js** | **`22.14.0`（22 LTS）** | **`20.19.0` 或 `>=22.12.0`** | 与 Vite 8 及 `@types/node` 一致；仓库根目录已附 `.nvmrc`（`22.14.0`） |
| **npm** | **`10.9+`**（随 Node 22 自带） | `10+` | 若使用 pnpm / bun 也可直接安装依赖 |
| **Rust（rustc / cargo）** | 最新 stable | `1.77.2+` | 通过 [rustup](https://rustup.rs) 安装，仅打包桌面版需要 |
| **macOS 系统工具** | Xcode Command Line Tools | macOS `12.0+` | 执行 `xcode-select --install` 安装 |
| **Windows 系统工具** | VS 2022 C++ 生成工具 | Windows `10 / 11` | 需勾选「使用 C++ 的桌面开发」与 Windows SDK |

> **说明**：项目已将 `devDependencies.esbuild` 升级至 `^0.28.0`，与 `vite@8`（要求 `esbuild ^0.27.0 || ^0.28.0`）和 `tsx`（依赖 `esbuild ~0.28.0`）保持一致，解决了 macOS/Windows 下 `npm install` 的 `ERESOLVE` 冲突。

### 安装 Node.js 指定版本示例

```bash
# macOS / Linux（推荐使用 nvm）
nvm install 22.14.0
nvm use

# 或在 macOS 上使用 Homebrew
brew install node@22

# 确认版本
node -v   # 应输出 v22.14.0 或 >= v22.12.0
npm -v    # 应输出 10.x
```

## 依赖安装与故障排查

```bash
npm install
```

如果此前安装失败并残留了旧缓存或旧 `node_modules` / `package-lock.json`，可先清理再装：

```bash
rm -rf node_modules package-lock.json
npm install
```

> 若在个别镜像源或受限环境中仍出现 peer dependency 冲突提示，可临时执行 `npm install --legacy-peer-deps`（但不建议作为常规方案）。

## 本地运行与单元测试

```bash
# Web 预览（浏览器体验完整交互）
npm run dev

# 运行纯逻辑单元测试
npx --yes tsx --test src/core/*.test.ts

# 仅构建前端静态产物到 dist/
npm run build
```

## 桌面端打包指南（Tauri 2）

### 1. macOS 打包（产出 `.dmg` / `.app`）

> 打包必须在 **macOS** 真机（`12.0+`）上完成，无法在 Linux / Windows 上直接交叉编译 `.dmg`。

```bash
# 1) 确保 Node 版本正确
node -v    # 推荐 v22.14.0（可用 nvm use）

# 2) 安装系统编译依赖与 Rust 工具链
xcode-select --install
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"

# 3) 安装前端依赖与 Tauri CLI
npm install
npm install -D @tauri-apps/cli

# 4) （可选）若尚未生成应用图标，请准备一张 1024x1024 的 PNG 执行：
npx tauri icon ./app-icon.png

# 5) 开发调试桌面窗口
npx tauri dev

# 6) 构建安装包（本机架构：Apple Silicon 为 arm64，Intel 为 x64）
npx tauri build
```

如需构建 **Apple Silicon + Intel 通用包（Universal Binary）**：

```bash
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npx tauri build --target universal-apple-darwin
```

- **产物位置**：
  - 本机构建：`src-tauri/target/release/bundle/dmg/` 与 `src-tauri/target/release/bundle/macos/`
  - 通用架构：`src-tauri/target/universal-apple-darwin/release/bundle/dmg/` 与 `macos/`
- **辅助功能权限（必需）**：首次使用窗口分屏前，前往「系统设置 → 隐私与安全性 → 辅助功能」，勾选并允许 **Tinycast Mini**（开发调试时为终端应用）。
- **未签名应用打开提示**：将自行打包的 `.app` 复制到其他 Mac 提示“无法验证开发者”或“已损坏”时，可执行：
  ```bash
  xattr -cr "/Applications/Tinycast Mini.app"
  ```
  或右键应用选择「打开」。

### 2. Windows 打包（产出 `.msi` / `.exe`）

```powershell
# 1) 确认 Node.js 22.14.0+ 与 Rust 已安装
node -v
rustc --version

# 2) 安装依赖与 Tauri CLI
npm install
npm install -D @tauri-apps/cli

# 3) （可选）生成应用图标
npx tauri icon .\app-icon.png

# 4) 开发调试 / 正式打包
npx tauri dev
npx tauri build
```

- **产物位置**：`src-tauri/target/release/bundle/msi/` 与 `src-tauri/target/release/bundle/nsis/`（内置 WebView2 引导）。
- **管理员窗口限制**：Windows UIPI 机制下，若目标窗口以管理员权限运行，普通权限进程无法直接调整其位置。

### 3. 打包前注意事项

- **应用图标**：当前仓库的 `src-tauri/` 尚未内置 `icons/` 目录，正式打包 `.dmg` / `.msi` / `.exe` 前请先准备一张 `1024×1024` 透明底 PNG 并执行 `npx tauri icon <图标路径>` 生成各平台图标资源。
- **Quick AI 后端接口**：`npm run dev` 启动的是 Express + Vite 服务（提供 `/api/ai/*` 服务端接口）；`npx tauri build` 会调用 `npm run build`（`vite build`）打包静态前端 `dist/`，不含 Express 服务进程。如需在离线打包版使用 Quick AI，请将 AI 接口指向你部署的服务地址或接入客户端直连代理。
- **托盘与热键事件监听**：`src-tauri/` 已实现系统托盘菜单与动态全局热键命令，桌面打包时如需前端实时响应 `tinycast://pin-changed`、`tinycast://open-settings` 等事件，请按需安装 `@tauri-apps/api` 并注册事件监听。
- **配置跨端迁移**：可通过「设置 → 导入与导出」将 Web 预览中整理的设置、自定义应用、片段与快捷链接导出为 JSON，再导入桌面端。

## GitHub Release 自动构建与客户端自动更新

仓库已内置 [`.github/workflows/release.yml`](.github/workflows/release.yml)（基于 Tauri 官方 `tauri-apps/tauri-action@v0`）以及更新器配置模板 [`src-tauri/tauri.updater.conf.example.json`](src-tauri/tauri.updater.conf.example.json)。推送 `v*` 标签后会自动在云端构建 **macOS Apple Silicon (`aarch64`)**、**macOS Intel (`x86_64`)** 与 **Windows (`x86_64`)** 安装包，生成签名文件 `.sig` 和 `latest.json`，并自动发布到 GitHub Releases。

### 第一步：生成 Tauri 更新签名密钥

在本地执行（会生成私钥与公钥）：

```bash
npx tauri signer generate -w ~/.tauri/tinycast-mini.key
```

> **安全提示**：私钥切勿提交到 Git 仓库！

### 第二步：配置 GitHub 仓库权限与 Secrets

1. 打开 GitHub 仓库 **Settings → Actions → General → Workflow permissions**，选择 **Read and write permissions**。
2. 打开 **Settings → Secrets and variables → Actions → New repository secret**，添加：
   - `TAURI_SIGNING_PRIVATE_KEY`：`~/.tauri/tinycast-mini.key` 的完整文件内容
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`：生成密钥时设置的密码（如无密码可不填）

### 第三步：开启 `tauri.conf.json` 更新产物与端点

参考 `src-tauri/tauri.updater.conf.example.json`，将以下字段合并到 `src-tauri/tauri.conf.json`（替换公钥与仓库地址）：

```json
{
  "bundle": {
    "createUpdaterArtifacts": true
  },
  "plugins": {
    "updater": {
      "pubkey": "第一步生成的公钥内容",
      "endpoints": [
        "https://github.com/你的用户名/你的仓库名/releases/latest/download/latest.json"
      ]
    }
  }
}
```

### 第四步：接入 Tauri 2 自动更新插件

更新插件、进程重启插件及其权限已接入项目。桌面客户端可在「设置 → 常规 → 检查更新」检查 GitHub Releases；发现新版本后会下载、安装并重启。Web 预览不显示此入口。

1. **安装 Rust 与前端依赖**：
   ```bash
   # 在 src-tauri/ 下添加 updater 与重启插件
   cargo add --manifest-path src-tauri/Cargo.toml tauri-plugin-updater tauri-plugin-process

   # 安装前端调用包
   npm install @tauri-apps/plugin-updater @tauri-apps/plugin-process
   ```
2. **在 `src-tauri/src/lib.rs` 注册插件**：
   ```rust
   .plugin(tauri_plugin_updater::Builder::new().build())
   .plugin(tauri_plugin_process::init())
   ```
3. **在 `src-tauri/capabilities/default.json` 授权权限**：
   在 `"permissions"` 数组中追加 `"updater:default"` 与 `"process:allow-restart"`。
4. **前端检查与安装更新示例**：
   ```ts
   import { check } from '@tauri-apps/plugin-updater';
   import { relaunch } from '@tauri-apps/plugin-process';

   export async function checkAndInstallUpdate() {
     const update = await check();
     if (!update) return;
     await update.downloadAndInstall();
     await relaunch();
   }
   ```

### 第五步：发布新版本（触发自动构建与更新）

1. 确保已生成并提交 `src-tauri/icons/`（`npx tauri icon ./app-icon.png`）。
2. 将 `src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml` 与 `package.json` 的 `version` 同步改为新版本号（例如 `0.2.0`）。
3. 提交并推送标签：
   ```bash
   git add .
   git commit -m "chore: release v0.2.0"
   git tag v0.2.0
   git push origin main --tags
   ```
4. GitHub Actions 完成后，Release 页面会自动出现 `.dmg`、`.app.tar.gz`、`.msi`、`.exe`、`.sig` 与 `latest.json`；旧版本客户端请求 `releases/latest/download/latest.json` 并通过公钥验签后即可自动升级。

> **关于 macOS 签名**：Tauri 自动更新使用的是独立的 Ed25519 密钥验签，因此即使没有 Apple Developer 证书，**自动更新链路也能正常工作**；只是首次下载 `.dmg` 安装到新 Mac 时仍需右键打开或执行 `xattr -cr`。如需消除 Gatekeeper 警告，可在 `release.yml` 补充 `APPLE_CERTIFICATE`、`APPLE_CERTIFICATE_PASSWORD`、`APPLE_ID` 等公证 Secrets。

