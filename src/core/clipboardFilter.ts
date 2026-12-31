/**
 * Pure clipboard privacy filter shared by the React frontend and unit tests.
 * Mirrors the native Rust watcher heuristics to ignore password managers
 * and high-confidence API keys / private keys.
 */

export const DEFAULT_IGNORED_CLIPBOARD_APPS: string[] = [
  '1password',
  'bitwarden',
  'keepass',
  'keepassxc',
  'keychain',
  'lastpass',
  'dashlane',
  'enpass',
  'proton pass',
  'apple passwords',
  'passwords',
];

const SECRET_PATTERNS: RegExp[] = [
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/,
  /\bsk-[A-Za-z0-9_-]{20,}\b/,
  /\bsk-ant-[A-Za-z0-9_-]{20,}\b/,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{16,}\b/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
  /\bsk_live_[A-Za-z0-9]{16,}\b/,
  /\bBearer\s+[A-Za-z0-9\-._~+/]{24,}=*\b/i,
];

export function sanitizeIgnoredApps(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_IGNORED_CLIPBOARD_APPS];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().toLowerCase().slice(0, 60);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= 40) break;
  }
  return out;
}

export function parseIgnoredAppsInput(raw: string): string[] {
  return sanitizeIgnoredApps(raw.split(/[,，\n]/g));
}

export function looksLikeSecretText(text: string): boolean {
  const sample = text.trim();
  if (!sample) return false;
  return SECRET_PATTERNS.some((pattern) => pattern.test(sample));
}

export function isIgnoredClipboardApp(
  sourceApp: string | undefined,
  ignoredApps: string[] = DEFAULT_IGNORED_CLIPBOARD_APPS
): boolean {
  const clean = (sourceApp ?? '').trim().toLowerCase();
  if (!clean) return false;
  return ignoredApps.some((pattern) => {
    const p = pattern.trim().toLowerCase();
    return Boolean(p) && clean.includes(p);
  });
}

export function shouldIgnoreClipboardText(
  text: string,
  options: {
    sourceApp?: string;
    ignoredApps?: string[];
    ignoreSecrets?: boolean;
  } = {}
): { ignore: boolean; reason?: 'app' | 'secret' } {
  const ignoredApps = options.ignoredApps ?? DEFAULT_IGNORED_CLIPBOARD_APPS;
  if (isIgnoredClipboardApp(options.sourceApp, ignoredApps)) {
    return { ignore: true, reason: 'app' };
  }
  if (options.ignoreSecrets !== false && looksLikeSecretText(text)) {
    return { ignore: true, reason: 'secret' };
  }
  return { ignore: false };
}
