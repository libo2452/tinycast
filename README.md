# Tinycast Mini (Hybrid Shell: Tauri 2 + React)

基于「混合轻量壳」路线打造的跨平台最小可用版 **Tinycast**（支持 **Windows** 与 **macOS**）：

- **前端（`src/`）**：React 19 + TypeScript + Tailwind CSS v4
  - `src/core/`：纯逻辑层（模糊搜索、安全算术/单位/汇率/日期计算器、窗口布局几何引擎、片段展开、Markdown 解析、快捷键匹配与冲突检测、跨平台适配、AI 模型配置与 Raycast 配置导入导出），全部配有 `node:test` 单元测试
  - `src/bridge/tauriBridge.ts`：双模式 IPC 桥，在 Tauri 2 桌面环境中调用 Rust 原生命令，在浏览器预览中无缝降级为本地交互桌面
- **桌面宿主（`src-tauri/`）**：Tauri 2 + Rust（支持 `.msi` / `.nsis` / `.dmg` / `.app`）
  - **Windows**：Win32 `SetWindowPos` + `DwmGetWindowAttribute(DWMWA_EXTENDED_FRAME_BOUNDS)` 无缝贴靠，`cmd /C start` 启动应用
  - **macOS**：`ActivationPolicy::Accessory` 菜单栏驻留不占 Dock，`open` / `open -a` 启动 `.app` 或系统设置，通过 `osascript` 调用辅助功能调整前台窗口（需在「系统设置 → 隐私与安全性 → 辅助功能」授予权限）
  - 全局热键 `Alt+Space` / `⌥Space` 呼出/隐藏无边框透明命令面板，支持顶栏拖动、`set_always_on_top` / `PalettePinState` 面板置顶（开启后失焦不自动隐藏），以及常用功能置顶到「已置顶」分组
- **使用指引**：应用内「设置 → 使用指引」提供 Windows、macOS 与 Web 预览三套完整操作步骤、快捷键对照表与权限提示

## 窗口拖动与置顶

- **拖动面板**：按住命令面板顶部抓手栏移动位置（桌面壳调用 Tauri `start_dragging()`，Web 预览内实时约束在可视区域内）；双击抓手栏或点击「复位」回到居中位置
- **面板置顶**：点击命令面板右上角「置顶」按钮，开启后不会因失焦或执行动作自动收起
- **功能置顶**：鼠标悬停任意工具、应用或窗口布局行点击图钉，即可将其置顶到顶部「已置顶」分组，状态随配置导出备份保存
- **桌面窗口置顶**：模拟桌面中的每个背景窗口也支持拖动标题栏与点击图钉置顶层级

## 本地运行单元测试

```bash
npx --yes tsx --test src/core/*.test.ts
```

## 运行与打包

```bash
npm install
npm install -D @tauri-apps/cli
npx tauri dev
npx tauri build
```

- **Windows（10 / 11）**：需安装 Rust 与 Visual Studio C++ 生成工具；产出 `.msi` / `.exe`（NSIS）。若目标窗口以管理员权限运行，普通权限进程无法直接调整其位置。
- **macOS（12.0+）**：需在 Mac 上安装 Xcode Command Line Tools 与 Rust；产出 `.dmg` / `.app`。首次使用窗口分屏需在「系统设置 → 隐私与安全性 → 辅助功能」授予权限。
- **Web 预览**：直接运行 `npm run dev` 在浏览器体验完整交互，配置可通过「设置 → 导入与导出」迁移至桌面端。
