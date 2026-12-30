/**
 * Pure window placement geometry engine (mirrors Tinycast's WindowPlacementEngine).
 * Computes exact target frames inside a usable screen rectangle with configurable gap.
 */

export type WindowLayoutAction =
  | 'left-half'
  | 'right-half'
  | 'top-half'
  | 'bottom-half'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'first-third'
  | 'center-third'
  | 'last-third'
  | 'first-two-thirds'
  | 'last-two-thirds'
  | 'center'
  | 'maximize'
  | 'restore';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ScreenBounds {
  width: number;
  height: number;
  topInset: number;
  bottomInset: number;
  gap: number;
}

export const WINDOW_LAYOUT_META: {
  action: WindowLayoutAction;
  title: string;
  shortcut: string;
  keywords: string[];
}[] = [
  { action: 'left-half', title: 'Left Half · 左半屏', shortcut: 'Win+Alt+←', keywords: ['left', 'half', 'tile', 'snap', '左半'] },
  { action: 'right-half', title: 'Right Half · 右半屏', shortcut: 'Win+Alt+→', keywords: ['right', 'half', 'tile', 'snap', '右半'] },
  { action: 'top-half', title: 'Top Half · 上半屏', shortcut: 'Win+Alt+↑', keywords: ['top', 'half', '上半'] },
  { action: 'bottom-half', title: 'Bottom Half · 下半屏', shortcut: 'Win+Alt+↓', keywords: ['bottom', 'half', '下半'] },
  { action: 'maximize', title: 'Maximize · 最大化', shortcut: 'Win+Alt+↵', keywords: ['max', 'full', 'expand', '最大化'] },
  { action: 'center', title: 'Center · 居中适中', shortcut: 'Win+Alt+C', keywords: ['center', 'middle', '居中'] },
  { action: 'first-third', title: 'First Third · 左侧三分之一', shortcut: 'Win+Alt+D', keywords: ['third', '1/3', 'left'] },
  { action: 'center-third', title: 'Center Third · 中间三分之一', shortcut: 'Win+Alt+F', keywords: ['third', 'middle'] },
  { action: 'last-third', title: 'Last Third · 右侧三分之一', shortcut: 'Win+Alt+G', keywords: ['third', 'right'] },
  { action: 'first-two-thirds', title: 'First Two Thirds · 左侧三分之二', shortcut: 'Win+Alt+E', keywords: ['two thirds', '2/3', 'left'] },
  { action: 'last-two-thirds', title: 'Last Two Thirds · 右侧三分之二', shortcut: 'Win+Alt+T', keywords: ['two thirds', '2/3', 'right'] },
  { action: 'top-left', title: 'Top Left · 左上四分之一', shortcut: 'Win+Alt+U', keywords: ['quarter', 'corner', 'top left'] },
  { action: 'top-right', title: 'Top Right · 右上四分之一', shortcut: 'Win+Alt+I', keywords: ['quarter', 'corner', 'top right'] },
  { action: 'bottom-left', title: 'Bottom Left · 左下四分之一', shortcut: 'Win+Alt+J', keywords: ['quarter', 'corner', 'bottom left'] },
  { action: 'bottom-right', title: 'Bottom Right · 右下四分之一', shortcut: 'Win+Alt+K', keywords: ['quarter', 'corner', 'bottom right'] },
  { action: 'restore', title: 'Restore · 还原位置', shortcut: 'Win+Alt+⌫', keywords: ['reset', 'undo', 'restore', '还原'] },
];

export function computeWindowFrame(
  action: WindowLayoutAction,
  screen: ScreenBounds,
  previousFrame?: Rect
): Rect {
  const g = Math.max(0, screen.gap);
  const usableX = g;
  const usableY = screen.topInset + g;
  const usableW = Math.max(240, screen.width - g * 2);
  const usableH = Math.max(180, screen.height - screen.topInset - screen.bottomInset - g * 2);

  const halfW = (usableW - g) / 2;
  const halfH = (usableH - g) / 2;
  const thirdW = (usableW - g * 2) / 3;

  switch (action) {
    case 'left-half':
      return { x: usableX, y: usableY, width: Math.round(halfW), height: Math.round(usableH) };
    case 'right-half':
      return {
        x: Math.round(usableX + halfW + g),
        y: usableY,
        width: Math.round(halfW),
        height: Math.round(usableH),
      };
    case 'top-half':
      return { x: usableX, y: usableY, width: Math.round(usableW), height: Math.round(halfH) };
    case 'bottom-half':
      return {
        x: usableX,
        y: Math.round(usableY + halfH + g),
        width: Math.round(usableW),
        height: Math.round(halfH),
      };
    case 'top-left':
      return { x: usableX, y: usableY, width: Math.round(halfW), height: Math.round(halfH) };
    case 'top-right':
      return {
        x: Math.round(usableX + halfW + g),
        y: usableY,
        width: Math.round(halfW),
        height: Math.round(halfH),
      };
    case 'bottom-left':
      return {
        x: usableX,
        y: Math.round(usableY + halfH + g),
        width: Math.round(halfW),
        height: Math.round(halfH),
      };
    case 'bottom-right':
      return {
        x: Math.round(usableX + halfW + g),
        y: Math.round(usableY + halfH + g),
        width: Math.round(halfW),
        height: Math.round(halfH),
      };
    case 'first-third':
      return { x: usableX, y: usableY, width: Math.round(thirdW), height: Math.round(usableH) };
    case 'center-third':
      return {
        x: Math.round(usableX + thirdW + g),
        y: usableY,
        width: Math.round(thirdW),
        height: Math.round(usableH),
      };
    case 'last-third':
      return {
        x: Math.round(usableX + (thirdW + g) * 2),
        y: usableY,
        width: Math.round(thirdW),
        height: Math.round(usableH),
      };
    case 'first-two-thirds':
      return {
        x: usableX,
        y: usableY,
        width: Math.round(thirdW * 2 + g),
        height: Math.round(usableH),
      };
    case 'last-two-thirds':
      return {
        x: Math.round(usableX + thirdW + g),
        y: usableY,
        width: Math.round(thirdW * 2 + g),
        height: Math.round(usableH),
      };
    case 'maximize':
      return { x: usableX, y: usableY, width: Math.round(usableW), height: Math.round(usableH) };
    case 'center': {
      const w = Math.round(usableW * 0.68);
      const h = Math.round(usableH * 0.72);
      return {
        x: Math.round(usableX + (usableW - w) / 2),
        y: Math.round(usableY + (usableH - h) / 2),
        width: w,
        height: h,
      };
    }
    case 'restore':
      if (previousFrame) return previousFrame;
      return {
        x: Math.round(usableX + usableW * 0.14),
        y: Math.round(usableY + usableH * 0.1),
        width: Math.round(usableW * 0.56),
        height: Math.round(usableH * 0.68),
      };
  }
}
