import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import {
  decodeUnencryptedRayconfig,
  decryptRayconfig,
  detectRayconfigFormat,
} from './rayconfig';
import { parseConfigImport } from './configIO';

function packRaycfg3(payloadJson: string, password: string): Uint8Array {
  const iv = crypto.randomBytes(16);
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 });
  const headerObj = {
    schemaVersion: 3,
    appVersion: '1.99.0',
    osName: 'macOS',
    iv: iv.toString('hex'),
    salt: salt.toString('hex'),
  };
  const headerGz = zlib.gzipSync(Buffer.from(JSON.stringify(headerObj), 'utf8'));
  const headerLenBuf = Buffer.alloc(4);
  headerLenBuf.writeUInt32LE(headerGz.length, 0);

  const payloadGz = zlib.gzipSync(Buffer.from(payloadJson, 'utf8'));
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(payloadGz), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const full = Buffer.concat([
    Buffer.from('RAYCFG3\n', 'ascii'),
    headerLenBuf,
    headerGz,
    encrypted,
    authTag,
  ]);
  return new Uint8Array(full);
}

function packOpenSslPbkdf2(payloadJson: string, password: string): Uint8Array {
  const salt = crypto.randomBytes(8);
  const derived = crypto.pbkdf2Sync(password, salt, 10000, 48, 'sha256');
  const key = derived.subarray(0, 32);
  const iv = derived.subarray(32, 48);
  const gz = zlib.gzipSync(Buffer.from(payloadJson, 'utf8'));
  const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
  const ct = Buffer.concat([cipher.update(gz), cipher.final()]);
  return new Uint8Array(Buffer.concat([Buffer.from('Salted__', 'ascii'), salt, ct]));
}

function packLegacyDoubleSha256(payloadJson: string, password: string): Uint8Array {
  const passBuf = Buffer.from(password, 'utf8');
  const hash1 = crypto.createHash('sha256').update(passBuf).digest();
  const hash2 = crypto.createHash('sha256').update(Buffer.concat([hash1, passBuf])).digest();
  const iv = hash2.subarray(0, 16);
  const gz = zlib.gzipSync(Buffer.from(payloadJson, 'utf8'));
  const cipher = crypto.createCipheriv('aes-256-cbc', hash1, iv);
  return new Uint8Array(Buffer.concat([cipher.update(gz), cipher.final()]));
}

test('detects and decodes plain JSON with UTF-8 BOM', async () => {
  const bytes = new Uint8Array(Buffer.from('\ufeff[{"name":"Docs","link":"https://example.com"}]', 'utf8'));
  assert.equal(detectRayconfigFormat(bytes), 'plain-json');
  const decoded = await decodeUnencryptedRayconfig(bytes);
  assert.equal(decoded.ok, true);
  if (!decoded.ok) return;
  const parsed = parseConfigImport(decoded.text, 'quicklinks.json');
  assert.equal(parsed.ok, true);
});

test('detects and decompresses unencrypted gzip .rayconfig', async () => {
  const sample = JSON.stringify({
    snippets: [{ name: 'Hi', keyword: '!hi', text: 'Hello {date}' }],
  });
  const gz = new Uint8Array(zlib.gzipSync(Buffer.from(sample, 'utf8')));
  assert.equal(detectRayconfigFormat(gz), 'gzip');
  const decoded = await decodeUnencryptedRayconfig(gz);
  assert.equal(decoded.ok, true);
  if (!decoded.ok) return;
  const parsed = parseConfigImport(decoded.text, 'backup.rayconfig');
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.bundle.snippets?.length, 1);
  assert.equal(parsed.bundle.sourceLabel, 'Raycast .rayconfig 备份');
});

test('decrypts RAYCFG3 container via scrypt + AES-256-GCM and rejects wrong password', async () => {
  const payload = JSON.stringify({
    data: {
      snippets: [{ name: 'Sig', keyword: '!sig', text: 'Best regards' }],
      quicklinks: [{ name: 'GitHub', link: 'https://github.com/search?q={argument name="Query"}' }],
      raycastNotes: [{ title: 'Daily', body: 'Check mail' }],
      clipboardHistory: [{ value: 'https://tinycast.dev', sourceAppName: 'Safari' }],
    },
    extensions: [{ id: 'ext-1' }],
  });
  const packed = packRaycfg3(payload, 'correct-horse-99');
  assert.equal(detectRayconfigFormat(packed), 'raycfg3');

  const needsPw = await decodeUnencryptedRayconfig(packed);
  assert.equal(needsPw.ok, false);
  if (!needsPw.ok) assert.equal(needsPw.code, 'password-required');

  const bad = await decryptRayconfig(packed, 'wrong-password');
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.equal(bad.code, 'wrong-password');

  const good = await decryptRayconfig(packed, 'correct-horse-99');
  assert.equal(good.ok, true);
  if (!good.ok) return;
  assert.equal(good.headerMeta?.schemaVersion, 3);
  assert.equal(good.headerMeta?.appVersion, '1.99.0');

  const imported = parseConfigImport(good.text, 'export.rayconfig');
  assert.equal(imported.ok, true);
  if (!imported.ok) return;
  assert.equal(imported.bundle.snippets?.length, 1);
  assert.equal(imported.bundle.quicklinks?.[0].urlTemplate, 'https://github.com/search?q={query}');
  assert.equal(imported.bundle.notes?.[0].content, 'Check mail');
  assert.equal(imported.bundle.clipboard?.[0].kind, 'link');
  assert.equal(imported.bundle.warnings.length, 1);
});

test('decrypts OpenSSL Salted__ PBKDF2-SHA256 .rayconfig', async () => {
  const payload = JSON.stringify({
    quicklinks: [{ name: 'Docs', url: 'https://example.com/{argument}' }],
  });
  const packed = packOpenSslPbkdf2(payload, 'raycast-pass-123');
  assert.equal(detectRayconfigFormat(packed), 'openssl-salted');

  const bad = await decryptRayconfig(packed, 'nope-12345');
  assert.equal(bad.ok, false);

  const good = await decryptRayconfig(packed, 'raycast-pass-123');
  assert.equal(good.ok, true);
  if (!good.ok) return;
  const imported = parseConfigImport(good.text, 'backup.rayconfig');
  assert.equal(imported.ok, true);
  if (!imported.ok) return;
  assert.equal(imported.bundle.quicklinks?.[0].needsArg, true);
});

test('decrypts legacy double-SHA256 AES-256-CBC .rayconfig', async () => {
  const payload = JSON.stringify({
    snippets: [{ name: 'Mail', snippet: 'hi@example.com' }],
  });
  const packed = packLegacyDoubleSha256(payload, 'legacy-secret');
  assert.equal(detectRayconfigFormat(packed), 'legacy-encrypted');

  const good = await decryptRayconfig(packed, 'legacy-secret');
  assert.equal(good.ok, true);
  if (!good.ok) return;
  const imported = parseConfigImport(good.text, 'old.rayconfig');
  assert.equal(imported.ok, true);
  if (!imported.ok) return;
  assert.equal(imported.bundle.snippets?.[0].template, 'hi@example.com');
});

test('rejects corrupted RAYCFG3 header cleanly', async () => {
  const corrupt = new Uint8Array(Buffer.concat([Buffer.from('RAYCFG3\n'), Buffer.alloc(32, 0xff)]));
  const res = await decryptRayconfig(corrupt, 'whatever');
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.code, 'invalid-format');
});
