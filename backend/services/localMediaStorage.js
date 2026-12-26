// services/localMediaStorage.js
//
// Development stand-in for cloud storage: listing photos and brochures are kept
// in backend/uploads/ (gitignored). Same contract as R2 in mediaStorage.js: the
// browser PUTs each file once to a short-lived link made for that exact file.
//
// Never used in production: Render's disk is wiped on every deploy.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FILE_EXTENSIONS, UPLOAD_URL_TTL_SECONDS } from '../constants/media.js';

export const LOCAL_MEDIA_ROOT = fileURLToPath(new URL('../uploads', import.meta.url));
// Relative, so stored links work on localhost and on the LAN address alike
// (Vite proxies /api to this server).
export const LOCAL_MEDIA_PATH = '/api/local-media';

// Made at startup: a restart only cancels links that are minutes old anyway.
const SECRET = randomBytes(32);

// Exactly what newObjectKey() makes, so a key can never leave LOCAL_MEDIA_ROOT.
const KEY = /^listings\/(customer|user)\/[a-z0-9]+\/[a-z0-9-]+\.(webp|jpg|pdf)$/i;
const TYPE_BY_EXTENSION = Object.fromEntries(Object.entries(FILE_EXTENSIONS).map(([type, ext]) => [ext, type]));

const sign = (key, contentType, size, expires) =>
  createHmac('sha256', SECRET).update([key, contentType, size, expires].join('\n')).digest();

export const presignLocalUpload = ({ key, contentType, size, now = Date.now() }) => {
  const expires = now + UPLOAD_URL_TTL_SECONDS * 1000;
  const signature = sign(key, contentType, size, expires).toString('hex');
  return {
    uploadUrl: `${LOCAL_MEDIA_PATH}/${key}?${new URLSearchParams({ size, expires, signature })}`,
    headers: { 'Content-Type': contentType },
  };
};

/** True when the link was made by presignLocalUpload for this key, type and size, and is still valid. */
export const isValidLocalUpload = ({ key, contentType, size, expires, signature }) => {
  if (!KEY.test(key) || !(Number(expires) > Date.now())) return false;
  const given = Buffer.from(String(signature), 'hex');
  const expected = sign(key, contentType, size, expires);
  return given.length === expected.length && timingSafeEqual(given, expected);
};

/** Saves a file. Throws EEXIST when the key is taken: a stored file is never replaced. */
export const saveLocalFile = async (key, body) => {
  const file = path.join(LOCAL_MEDIA_ROOT, key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, body, { flag: 'wx' });
};

/** Size and type of a stored file, or null when nothing is stored under `key`. */
export const headLocalFile = async (key) => {
  if (!KEY.test(key)) return null;
  try {
    const { size } = await stat(path.join(LOCAL_MEDIA_ROOT, key));
    return { size, contentType: TYPE_BY_EXTENSION[path.extname(key).slice(1)] };
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
};
