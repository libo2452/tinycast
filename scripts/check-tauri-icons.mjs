#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const confPath = path.join(root, 'src-tauri', 'tauri.conf.json');
const iconsDir = path.join(root, 'src-tauri', 'icons');

function checkPng(filePath, expectedSize) {
  const buf = fs.readFileSync(filePath);
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 26 || !buf.subarray(0, 8).equals(pngMagic)) {
    return { ok: false, reason: '无效 PNG 文件头' };
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const colorType = buf[25];
  if (colorType !== 6) {
    return { ok: false, reason: `颜色类型应为 RGBA(6)，实际为 ${colorType}` };
  }
  if (expectedSize && (width !== expectedSize || height !== expectedSize)) {
    return { ok: false, reason: `尺寸应为 ${expectedSize}x${expectedSize}，实际为 ${width}x${height}` };
  }
  return { ok: true, detail: `${width}x${height} RGBA (${buf.length} bytes)` };
}

function checkIcns(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 8 || buf.subarray(0, 4).toString('ascii') !== 'icns') {
    return { ok: false, reason: '无效 ICNS 文件头' };
  }
  return { ok: true, detail: `ICNS (${buf.length} bytes)` };
}

function checkIco(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 6 || buf.readUInt16LE(0) !== 0 || buf.readUInt16LE(2) !== 1) {
    return { ok: false, reason: '无效 ICO 文件头' };
  }
  const count = buf.readUInt16LE(4);
  return { ok: true, detail: `ICO ${count} frames (${buf.length} bytes)` };
}

let conf;
try {
  conf = JSON.parse(fs.readFileSync(confPath, 'utf8'));
} catch (err) {
  console.error(`无法读取 ${confPath}:`, err.message);
  process.exit(1);
}

const declaredIcons = Array.isArray(conf?.bundle?.icon) ? conf.bundle.icon : [];
const required = [
  { rel: 'icons/32x32.png', check: (p) => checkPng(p, 32) },
  { rel: 'icons/128x128.png', check: (p) => checkPng(p, 128) },
  { rel: 'icons/128x128@2x.png', check: (p) => checkPng(p, 256) },
  { rel: 'icons/icon.png', check: (p) => checkPng(p, null) },
  { rel: 'icons/icon.icns', check: checkIcns },
  { rel: 'icons/icon.ico', check: checkIco },
];

for (const icon of declaredIcons) {
  if (!required.some((r) => r.rel === icon)) {
    required.push({
      rel: icon,
      check: (p) => {
        const size = fs.statSync(p).size;
        return size > 0 ? { ok: true, detail: `${size} bytes` } : { ok: false, reason: '文件为空' };
      },
    });
  }
}

let failed = false;
console.log('检查 Tauri 2 图标资源...');
for (const entry of required) {
  const fullPath = path.join(root, 'src-tauri', entry.rel);
  if (!fs.existsSync(fullPath)) {
    console.error(`  [FAIL] ${entry.rel} — 文件缺失`);
    failed = true;
    continue;
  }
  const result = entry.check(fullPath);
  if (!result.ok) {
    console.error(`  [FAIL] ${entry.rel} — ${result.reason}`);
    failed = true;
  } else {
    console.log(`  [OK]   ${entry.rel} — ${result.detail}`);
  }
}

if (fs.existsSync(iconsDir) && declaredIcons.length === 0) {
  console.error('  [FAIL] tauri.conf.json 的 bundle.icon 为空');
  failed = true;
}

if (failed) {
  console.error('\n部分图标检查未通过，可运行 npx tauri icon ./src-tauri/icons/icon.png 重新生成。');
  process.exit(1);
}

console.log('\n所有 macOS / Windows 打包图标检查通过。');
