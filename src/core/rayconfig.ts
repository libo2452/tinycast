/**
 * Client-side Raycast `.rayconfig` format detector, gzip decoder, and decryptor.
 * Runs 100% locally using Web Crypto API, Compression Streams API (`DecompressionStream`),
 * and `@noble/hashes` (`scryptAsync`, `md5`). Zero passwords ever leave the device or persist.
 *
 * Supported formats:
 * 1) Plain UTF-8 JSON (with optional BOM)
 * 2) Unencrypted gzip-compressed JSON (`.rayconfig` magic `1f 8b`)
 * 3) Raycast 2.x `RAYCFG3` container (`RAYCFG3\n` + uint32le headerLen + gzip JSON header +
 *    AES-256-GCM ciphertext + 16-byte auth tag; key derived via `scrypt(N=16384, r=8, p=1)`)
 * 4) OpenSSL `Salted__` AES-256-CBC container (PBKDF2-SHA256 & EVP_BytesToKey MD5/SHA-256)
 * 5) Legacy Raycast 1.x AES-256-CBC encrypted gzip/JSON payloads
 */

import { md5 } from '@noble/hashes/legacy.js';
import { scryptAsync } from '@noble/hashes/scrypt.js';

export type RayconfigFormat =
  | 'plain-json'
  | 'gzip'
  | 'raycfg3'
  | 'openssl-salted'
  | 'legacy-encrypted';

export type DecodeRayconfigResult =
  | { ok: true; text: string; format: RayconfigFormat; headerMeta?: Raycfg3HeaderMeta }
  | { ok: false; error: string; code: 'password-required' | 'wrong-password' | 'invalid-format' | 'unsupported' };

export interface Raycfg3HeaderMeta {
  schemaVersion?: number;
  appVersion?: string;
  osName?: string;
  exportedAt?: string;
}

const RAYCFG3_MAGIC = new Uint8Array([0x52, 0x41, 0x59, 0x43, 0x46, 0x47, 0x33]); // "RAYCFG3"
const SALTED_MAGIC = new Uint8Array([0x53, 0x61, 0x6c, 0x74, 0x65, 0x64, 0x5f, 0x5f]); // "Salted__"
const MAX_HEADER_BYTES = 2 * 1024 * 1024;
const MAX_SCRYPT_N = 1 << 20;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: false });
const strictTextDecoder = new TextDecoder('utf-8', { fatal: true });

function startsWith(bytes: Uint8Array, prefix: Uint8Array): boolean {
  if (bytes.length < prefix.length) return false;
  for (let i = 0; i < prefix.length; i++) {
    if (bytes[i] !== prefix[i]) return false;
  }
  return true;
}

function isGzip(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

function toArrayBufferView(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

function concatBytes(...chunks: Uint8Array[]): Uint8Array<ArrayBuffer> {
  let total = 0;
  for (const c of chunks) total += c.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

function parseHex(hex: string): Uint8Array<ArrayBuffer> | null {
  const clean = hex.trim();
  if (!clean || clean.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(clean)) return null;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function looksLikeJsonText(bytes: Uint8Array): boolean {
  let i = 0;
  // Skip UTF-8 BOM
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    i = 3;
  }
  while (i < bytes.length && i < 64) {
    const b = bytes[i];
    if (b === 0x20 || b === 0x09 || b === 0x0a || b === 0x0d) {
      i++;
      continue;
    }
    return b === 0x7b /* { */ || b === 0x5b /* [ */;
  }
  return false;
}

function getRaycfg3MagicLength(bytes: Uint8Array): number {
  if (!startsWith(bytes, RAYCFG3_MAGIC)) return 0;
  if (bytes.length >= 9 && bytes[7] === 0x0d && bytes[8] === 0x0a) return 9;
  if (bytes.length >= 8 && bytes[7] === 0x0a) return 8;
  return 0;
}

export function detectRayconfigFormat(bytes: Uint8Array): RayconfigFormat {
  if (getRaycfg3MagicLength(bytes) > 0) return 'raycfg3';
  if (startsWith(bytes, SALTED_MAGIC) && bytes.length > 16) return 'openssl-salted';
  if (isGzip(bytes)) return 'gzip';
  if (looksLikeJsonText(bytes)) return 'plain-json';
  return 'legacy-encrypted';
}

export function isEncryptedRayconfigFormat(format: RayconfigFormat): boolean {
  return format === 'raycfg3' || format === 'openssl-salted' || format === 'legacy-encrypted';
}

export function getRayconfigFormatLabel(format: RayconfigFormat): string {
  switch (format) {
    case 'raycfg3':
      return 'Raycast RAYCFG3 加密备份';
    case 'openssl-salted':
      return 'OpenSSL 加密备份 (.rayconfig)';
    case 'legacy-encrypted':
      return 'Raycast 旧版加密备份 (.rayconfig)';
    case 'gzip':
      return 'Raycast 未加密压缩配置 (.rayconfig)';
    case 'plain-json':
      return 'JSON 配置文件';
  }
}

async function gunzipBytes(bytes: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  if (typeof DecompressionStream !== 'function') {
    throw new Error('当前运行环境不支持 gzip 解压（DecompressionStream）。');
  }
  const ds = new DecompressionStream('gzip');
  const stream = new Blob([toArrayBufferView(bytes)]).stream().pipeThrough(ds);
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

function decodeStrictJson(bytes: Uint8Array): string | null {
  try {
    let text = strictTextDecoder.decode(bytes);
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    const trimmed = text.trim();
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
    JSON.parse(trimmed);
    return trimmed;
  } catch {
    return null;
  }
}

async function unpackPayloadIfValidJson(raw: Uint8Array): Promise<string | null> {
  try {
    const candidate = isGzip(raw) ? await gunzipBytes(raw) : raw;
    return decodeStrictJson(candidate);
  } catch {
    return null;
  }
}

function getSubtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('当前环境不支持 Web Crypto API，请在现代浏览器或桌面客户端中操作。');
  }
  return subtle;
}

async function sha256Bytes(bytes: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  const subtle = getSubtleCrypto();
  const digest = await subtle.digest('SHA-256', toArrayBufferView(bytes));
  return new Uint8Array(digest);
}

async function decryptAesCbc(
  ciphertext: Uint8Array,
  keyBytes: Uint8Array,
  ivBytes: Uint8Array
): Promise<Uint8Array | null> {
  if (ciphertext.length === 0 || ciphertext.length % 16 !== 0) return null;
  if (keyBytes.length !== 32 || ivBytes.length !== 16) return null;
  try {
    const subtle = getSubtleCrypto();
    const cryptoKey = await subtle.importKey(
      'raw',
      toArrayBufferView(keyBytes),
      { name: 'AES-CBC' },
      false,
      ['decrypt']
    );
    const plain = await subtle.decrypt(
      { name: 'AES-CBC', iv: toArrayBufferView(ivBytes) },
      cryptoKey,
      toArrayBufferView(ciphertext)
    );
    return new Uint8Array(plain);
  } catch {
    return null;
  }
}

async function deriveEvpBytesToKey(
  passBytes: Uint8Array,
  salt: Uint8Array,
  keyLen: number,
  ivLen: number,
  hashAlg: 'md5' | 'sha256'
): Promise<{ key: Uint8Array; iv: Uint8Array }> {
  const total = keyLen + ivLen;
  const blocks: Uint8Array[] = [];
  let collected = 0;
  let prev: Uint8Array = new Uint8Array(0);
  while (collected < total) {
    const input = concatBytes(prev, passBytes, salt);
    prev = hashAlg === 'md5' ? md5(input) : await sha256Bytes(input);
    blocks.push(prev);
    collected += prev.byteLength;
  }
  const derived = concatBytes(...blocks);
  return {
    key: derived.subarray(0, keyLen),
    iv: derived.subarray(keyLen, keyLen + ivLen),
  };
}

async function derivePbkdf2KeyAndIv(
  passBytes: Uint8Array,
  salt: Uint8Array,
  iterations: number
): Promise<{ key: Uint8Array; iv: Uint8Array }> {
  const subtle = getSubtleCrypto();
  const baseKey = await subtle.importKey('raw', toArrayBufferView(passBytes), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: toArrayBufferView(salt),
      iterations,
    },
    baseKey,
    (32 + 16) * 8
  );
  const derived = new Uint8Array(bits);
  return {
    key: derived.subarray(0, 32),
    iv: derived.subarray(32, 48),
  };
}

async function decryptRaycfg3(
  bytes: Uint8Array,
  password: string
): Promise<DecodeRayconfigResult> {
  const magicLen = getRaycfg3MagicLength(bytes);
  if (magicLen === 0 || bytes.length < magicLen + 4 + 16) {
    return {
      ok: false,
      code: 'invalid-format',
      error: 'RAYCFG3 文件头不完整，文件可能已损坏。',
    };
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerLen = view.getUint32(magicLen, true);
  const headerStart = magicLen + 4;
  const headerEnd = headerStart + headerLen;

  if (headerLen === 0 || headerLen > MAX_HEADER_BYTES || headerEnd + 16 >= bytes.length) {
    return {
      ok: false,
      code: 'invalid-format',
      error: 'RAYCFG3 元数据长度异常，请确认导出文件是否完整。',
    };
  }

  const rawHeader = bytes.subarray(headerStart, headerEnd);
  let headerText: string;
  try {
    const headerBytes = isGzip(rawHeader) ? await gunzipBytes(rawHeader) : rawHeader;
    headerText = strictTextDecoder.decode(headerBytes);
  } catch {
    return {
      ok: false,
      code: 'invalid-format',
      error: '无法解压 RAYCFG3 元数据头，文件可能已损坏。',
    };
  }

  let header: Record<string, unknown>;
  try {
    const parsed = JSON.parse(headerText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('header not object');
    }
    header = parsed as Record<string, unknown>;
  } catch {
    return {
      ok: false,
      code: 'invalid-format',
      error: 'RAYCFG3 元数据不是有效的 JSON。',
    };
  }

  const schemaVersion = typeof header.schemaVersion === 'number' ? header.schemaVersion : undefined;
  if (schemaVersion !== undefined && schemaVersion !== 3) {
    return {
      ok: false,
      code: 'unsupported',
      error: `暂不支持 RAYCFG3 schemaVersion=${schemaVersion}（当前仅支持版本 3）。`,
    };
  }

  const ivHex = typeof header.iv === 'string' ? header.iv : '';
  const saltHex = typeof header.salt === 'string' ? header.salt : '';
  const ivBytes = parseHex(ivHex);
  const saltBytes = parseHex(saltHex);

  if (!ivBytes || !saltBytes || ivBytes.length < 12 || saltBytes.length < 8) {
    return {
      ok: false,
      code: 'invalid-format',
      error: 'RAYCFG3 缺少有效的 iv 或 salt 参数。',
    };
  }

  const scryptParams =
    header.scrypt && typeof header.scrypt === 'object'
      ? (header.scrypt as Record<string, unknown>)
      : null;
  const N = typeof scryptParams?.N === 'number' && scryptParams.N >= 16 && scryptParams.N <= MAX_SCRYPT_N
    ? scryptParams.N
    : 16384;
  const r = typeof scryptParams?.r === 'number' && scryptParams.r >= 1 && scryptParams.r <= 64
    ? scryptParams.r
    : 8;
  const p = typeof scryptParams?.p === 'number' && scryptParams.p >= 1 && scryptParams.p <= 16
    ? scryptParams.p
    : 1;

  const passBytes = textEncoder.encode(password);
  let keyBytes: Uint8Array<ArrayBuffer>;
  try {
    keyBytes = await scryptAsync(passBytes, saltBytes, {
      N,
      r,
      p,
      dkLen: 32,
      maxmem: 64 * 1024 * 1024,
      asyncTick: 10,
    });
  } catch {
    return {
      ok: false,
      code: 'invalid-format',
      error: 'scrypt 密钥派生失败，请检查文件头参数。',
    };
  }

  const ciphertextAndTag = bytes.subarray(headerEnd);
  let decryptedBytes: Uint8Array;
  try {
    const subtle = getSubtleCrypto();
    const cryptoKey = await subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, [
      'decrypt',
    ]);
    const plain = await subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: ivBytes,
        tagLength: 128,
      },
      cryptoKey,
      toArrayBufferView(ciphertextAndTag)
    );
    decryptedBytes = new Uint8Array(plain);
  } catch {
    return {
      ok: false,
      code: 'wrong-password',
      error: '密码不正确或认证校验失败，请重新输入 Raycast 导出密码。',
    };
  }

  const jsonText = await unpackPayloadIfValidJson(decryptedBytes);
  if (!jsonText) {
    return {
      ok: false,
      code: 'invalid-format',
      error: '已解密成功，但内部配置内容不是有效的 gzip/JSON 数据。',
    };
  }

  return {
    ok: true,
    format: 'raycfg3',
    text: jsonText,
    headerMeta: {
      schemaVersion,
      appVersion: typeof header.appVersion === 'string' ? header.appVersion : undefined,
      osName: typeof header.osName === 'string' ? header.osName : undefined,
      exportedAt: typeof header.exportedAt === 'string' ? header.exportedAt : undefined,
    },
  };
}

async function decryptOpenSslSalted(
  bytes: Uint8Array,
  password: string
): Promise<DecodeRayconfigResult> {
  const salt = bytes.subarray(8, 16);
  const ciphertext = bytes.subarray(16);
  const passBytes = textEncoder.encode(password);

  const strategies: (() => Promise<{ key: Uint8Array; iv: Uint8Array }>)[] = [
    () => derivePbkdf2KeyAndIv(passBytes, salt, 10000),
    () => deriveEvpBytesToKey(passBytes, salt, 32, 16, 'md5'),
    () => deriveEvpBytesToKey(passBytes, salt, 32, 16, 'sha256'),
    () => derivePbkdf2KeyAndIv(passBytes, salt, 100000),
  ];

  for (const derive of strategies) {
    try {
      const { key, iv } = await derive();
      const plain = await decryptAesCbc(ciphertext, key, iv);
      if (!plain) continue;
      const jsonText = await unpackPayloadIfValidJson(plain);
      if (jsonText) {
        return { ok: true, format: 'openssl-salted', text: jsonText };
      }
    } catch {
      // Try next strategy
    }
  }

  return {
    ok: false,
    code: 'wrong-password',
    error: '密码不正确或该 OpenSSL 加密参数暂不兼容，请重试或导出 Raycast 2.x/JSON。',
  };
}

async function decryptLegacyAesCbc(
  bytes: Uint8Array,
  password: string
): Promise<DecodeRayconfigResult> {
  const passBytes = textEncoder.encode(password);
  const hash1 = await sha256Bytes(passBytes);
  const hash2 = await sha256Bytes(concatBytes(hash1, passBytes));
  const zeroIv = new Uint8Array(16);

  const candidates: { ct: Uint8Array; key: Uint8Array; iv: Uint8Array }[] = [
    // Raycast v1 double-SHA256 KDF
    { ct: bytes, key: hash1, iv: hash2.subarray(0, 16) },
    // Prepended 16-byte IV + SHA-256 key
    ...(bytes.length > 32
      ? [
          { ct: bytes.subarray(16), key: hash1, iv: bytes.subarray(0, 16) },
          { ct: bytes.subarray(16), key: hash1, iv: hash2.subarray(0, 16) },
        ]
      : []),
    // Zero IV + SHA-256 key
    { ct: bytes, key: hash1, iv: zeroIv },
  ];

  for (const c of candidates) {
    const plain = await decryptAesCbc(c.ct, c.key, c.iv);
    if (!plain) continue;
    const jsonText = await unpackPayloadIfValidJson(plain);
    if (jsonText) {
      return { ok: true, format: 'legacy-encrypted', text: jsonText };
    }
  }

  return {
    ok: false,
    code: 'wrong-password',
    error: '密码不正确或文件格式不匹配。请核对 Raycast 导出密码；若仍无法读取，可确认是否来自新版 Raycast 导出。',
  };
}

export async function decodeUnencryptedRayconfig(
  bytes: Uint8Array
): Promise<DecodeRayconfigResult> {
  if (bytes.length === 0) {
    return {
      ok: false,
      code: 'invalid-format',
      error: '文件内容为空，请选择有效的配置文件。',
    };
  }

  const format = detectRayconfigFormat(bytes);

  if (format === 'plain-json') {
    let text = textDecoder.decode(bytes);
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    return { ok: true, format, text };
  }

  if (format === 'gzip') {
    try {
      const unpacked = await gunzipBytes(bytes);
      const text = textDecoder.decode(unpacked);
      return { ok: true, format, text };
    } catch {
      return {
        ok: false,
        code: 'invalid-format',
        error: 'gzip 解压失败，文件可能已损坏。',
      };
    }
  }

  return {
    ok: false,
    code: 'password-required',
    error: `检测到${getRayconfigFormatLabel(format)}，请输入导出密码解锁。`,
  };
}

export async function decryptRayconfig(
  bytes: Uint8Array,
  password: string
): Promise<DecodeRayconfigResult> {
  const format = detectRayconfigFormat(bytes);
  if (!isEncryptedRayconfigFormat(format)) {
    return decodeUnencryptedRayconfig(bytes);
  }
  if (!password) {
    return {
      ok: false,
      code: 'password-required',
      error: '请输入 Raycast 导出密码。',
    };
  }

  if (format === 'raycfg3') {
    return decryptRaycfg3(bytes, password);
  }
  if (format === 'openssl-salted') {
    return decryptOpenSslSalted(bytes, password);
  }
  return decryptLegacyAesCbc(bytes, password);
}
