import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';

/** The repository is public, so the personal part is stored encrypted. */
export function seal(data, key) {
  if (!key) throw new Error('A key is needed');
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', scryptSync(key, salt, 32), iv);
  const body = Buffer.concat([cipher.update(gzipSync(JSON.stringify(data))), cipher.final()]);
  const text = (b) => b.toString('base64');
  return { salt: text(salt), iv: text(iv), tag: text(cipher.getAuthTag()), body: text(body) };
}

/** The data, or null when the key is wrong. */
export function open(sealed, key) {
  if (!key) return null;
  const bytes = (s) => Buffer.from(s, 'base64');
  try {
    const decipher = createDecipheriv('aes-256-gcm', scryptSync(key, bytes(sealed.salt), 32), bytes(sealed.iv), { authTagLength: 16 });
    decipher.setAuthTag(bytes(sealed.tag));
    return JSON.parse(gunzipSync(Buffer.concat([decipher.update(bytes(sealed.body)), decipher.final()])).toString('utf8'));
  } catch {
    return null;
  }
}
