/**
 * Structured cross-platform usage guide data for Windows, macOS, and Web Preview.
 */

export type GuidePlatform = 'windows' | 'macos' | 'web';

export interface GuideStep {
  title: string;
  detail: string;
}

export interface GuidePlatformSpec {
  id: GuidePlatform;
  label: string;
  badge: string;
  summary: string;
  steps: GuideStep[];
  permissions: {
    title: string;
    detail: string;
  }[];
  commandsTitle: string;
  commands: string[];
  tips: string[];
}

export const PLATFORM_GUIDES: Record<GuidePlatform, GuidePlatformSpec> = {
  windows: {
    id: 'windows',
    label: 'Windows',
    badge: 'Windows 10 / 11',
    summary: '原生 Tauri 2 + Rust 轻量壳，通过 Win32 SetWindowPos 与 DWM 边界补偿实现毫秒级窗口分屏与应用启动。',
    steps: [
      {
        title: '1. 准备编译环境',
        detail: '安装 Node.js 22.14.0（22 LTS；最低 20.19.0 或 >=22.12.0，见 .nvmrc）、Rust (rustup) 与 Visual Studio C++ 生成工具（含 Windows SDK）。',
      },
      {
        title: '2. 启动开发或打包安装包',
        detail: '执行下方命令运行桌面壳调试，或打包生成 .msi / .exe（NSIS）安装程序，内置 WebView2 引导。',
      },
      {
        title: '3. 唤出与自定义快捷键',
        detail: '默认按 Alt+Space 显示/隐藏命令面板；在「设置 → 快捷键」中录制应用专属热键后会自动同步至系统。',
      },
      {
        title: '4. 窗口分屏与置顶',
        detail: '支持按快捷键或搜索「左半屏 / 右半屏 / 最大化」快速排列当前前台窗口；点击面板右上角图钉可置顶悬浮。',
      },
    ],
    permissions: [
      {
        title: '管理员窗口限制',
        detail: 'Windows UIPI 机制下，若目标窗口以管理员权限运行（如任务管理器），普通权限的 Tinycast 无法直接调整其位置。',
      },
      {
        title: '全局热键冲突',
        detail: '如 Alt+Space 与其他工具（如 PowerToys Run / uTools）冲突，请先在「设置 → 快捷键」更换为其他组合键。',
      },
    ],
    commandsTitle: 'Windows 本地运行与打包命令（Node 22.14.0+）',
    commands: [
      'node -v  # 推荐 v22.14.0 (最低 20.19.0 / >=22.12.0)',
      'npm install && npm install -D @tauri-apps/cli',
      'npx tauri icon ./app-icon.png  # 可选：首次打包生成图标',
      'npx tauri dev',
      'npx tauri build',
    ],
    tips: [
      '构建产物位于 src-tauri/target/release/bundle/msi/ 与 nsis/ 目录。',
      '若此前遇到 esbuild ERESOLVE 冲突，请清理 node_modules 与 package-lock.json 后重试（已对齐 esbuild ^0.28.0）。',
      '开启 Windows 系统深色模式时，界面选择「跟随系统」会自动同步切换。',
    ],
  },
  macos: {
    id: 'macos',
    label: 'macOS',
    badge: 'macOS 12.0+',
    summary: '采用 Accessory 无 Dock 图标模式，通过 open / open -a 启动应用，借助辅助功能（Accessibility）调整窗口位置。',
    steps: [
      {
        title: '1. 准备编译环境',
        detail: '安装 Xcode Command Line Tools（xcode-select --install）、Node.js 22.14.0（22 LTS；最低 20.19.0 或 >=22.12.0，可执行 nvm use）与 Rust (rustup)。',
      },
      {
        title: '2. 安装依赖并打包 .dmg / .app',
        detail: '仓库已将 esbuild 对齐至 ^0.28.0 修复 npm install ERESOLVE 冲突。执行下方命令即可启动调试或生成 .dmg / .app。',
      },
      {
        title: '3. 授予「辅助功能」权限',
        detail: '首次使用窗口分屏前，前往「系统设置 → 隐私与安全性 → 辅助功能」，勾选并允许 Tinycast Mini（或调试终端）。',
      },
      {
        title: '4. 使用 macOS 原生快捷键符号',
        detail: '在「设置 → 常规」选择自动或 macOS 模式，界面会以 ⌃ / ⌥ / ⇧ / ⌘ 显示热键，应用路径自动映射为 Finder、TextEdit 等 .app。',
      },
    ],
    permissions: [
      {
        title: '辅助功能权限（必需）',
        detail: '未授予辅助功能权限时，应用启动、剪贴板、计算器与 AI 可正常使用，但 osascript 窗口分屏会返回权限提示。',
      },
      {
        title: '首次打开未签名应用',
        detail: '若在另一台 Mac 打开自行编译的 .app 提示“无法验证开发者”或“已损坏”，可右键选择「打开」或执行 xattr -cr "/Applications/Tinycast Mini.app"。',
      },
      {
        title: '系统快捷键避让',
        detail: '若 ⌥Space 与系统输入法或聚焦搜索冲突，可在「设置 → 快捷键」更换唤出热键。',
      },
    ],
    commandsTitle: 'macOS 本地运行与打包命令（Node 22.14.0+）',
    commands: [
      'xcode-select --install',
      'nvm install 22.14.0 && nvm use  # 最低 20.19.0 或 >=22.12.0',
      'npm install && npm install -D @tauri-apps/cli',
      'npx tauri icon ./app-icon.png  # 可选：首次打包生成图标',
      'npx tauri dev',
      'npx tauri build',
    ],
    tips: [
      '构建产物位于 src-tauri/target/release/bundle/dmg/ 与 macos/ 目录。',
      '如需 Apple Silicon + Intel 通用包，先执行 rustup target add aarch64-apple-darwin x86_64-apple-darwin，再运行 npx tauri build --target universal-apple-darwin。',
      '若旧缓存触发 ERESOLVE 报错，可先执行 rm -rf node_modules package-lock.json && npm install。',
    ],
  },
  web: {
    id: 'web',
    label: 'Web 预览',
    badge: '浏览器沙盒',
    summary: '无需安装 Rust 即可在浏览器中完整体验搜索、计算器、剪贴板、Markdown 便签、Quick AI、拖动置顶与模拟分屏。',
    steps: [
      {
        title: '1. 拖动与复位窗口',
        detail: '按住命令面板顶部抓手栏（或空白处）即可自由拖动位置；双击抓手栏或点击复位图标立即回到屏幕居中位置。',
      },
      {
        title: '2. 面板置顶与功能置顶',
        detail: '点击命令面板右上角的图钉图标可置顶面板（不会因失焦或执行动作自动收起）；鼠标悬停任意命令/应用行点击图钉，即可将其置顶到顶部「已置顶」分组。',
      },
      {
        title: '3. 模拟桌面窗口管理',
        detail: '桌面背景中的代码、终端与浏览器窗口均支持拖动标题栏、点击图钉置顶以及分屏布局演示；可通过「设置 → 常规 → 平台模式」随时预览 Windows 与 macOS 外壳。',
      },
      {
        title: '4. 数据持久化与 Raycast 迁移',
        detail: '所有设置、置顶项、剪贴板、片段、便签与快捷链接均保存在浏览器本地；可在「设置 → 导入与导出」导出 JSON 备份或导入 Raycast Snippets / Quicklinks JSON。',
      },
    ],
    permissions: [
      {
        title: '沙盒能力说明',
        detail: '浏览器预览模式下不会直接启动本机程序或移动操作系统窗口，这些动作会通过 Web Preview Adapter 安全模拟。',
      },
      {
        title: '跨端配置无缝迁移',
        detail: '在浏览器中整理好的配置可直接导出 Tinycast JSON，再到 Windows 或 macOS 的桌面端「设置 → 导入与导出」中导入恢复。',
      },
    ],
    commandsTitle: '本地预览开发命令（Node 22.14.0+）',
    commands: [
      'nvm use  # 推荐 Node.js 22.14.0（最低 20.19.0 / >=22.12.0）',
      'npm install',
      'npm run dev',
      'npm run build',
    ],
    tips: [
      '若导入 Raycast 导出的加密 .rayconfig 文件，请先在 Raycast 中导出未加密的 JSON 格式。',
      '按 Tab 可快速进入 Quick AI 对话，并可在「设置 → AI 模型」配置与切换通用模型。',
    ],
  },
};
