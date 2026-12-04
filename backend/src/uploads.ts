import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { AUDIO_DIR, FILES_DIR, PHOTOS_DIR } from './store.js';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_PHOTO_MIMES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const ALLOWED_FILE_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.zip',
  '.txt',
  '.csv',
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.json',
  '.css',
  '.html',
]);

function ensureDirectory(directory: string): void {
  fs.mkdirSync(directory, { recursive: true });
}

function isPathInsideDirectory(directory: string, targetPath: string): boolean {
  const resolvedDirectory = path.resolve(directory);
  const resolvedTarget = path.resolve(targetPath);
  return resolvedTarget.startsWith(`${resolvedDirectory}${path.sep}`);
}

function matchesImageMagicBytes(buf: Buffer, ext: string): boolean {
  if (buf.length < 12) return false;

  if (ext === 'jpg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }

  if (ext === 'png') {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }

  if (ext === 'webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }

  return false;
}

/**
 * Decode a base64 data URL.
 * Supports parameters in the media type, e.g.
 * data:audio/webm;codecs=opus;base64,...
 */
function decodeBase64DataUrl(
  dataUrl: string,
  expectedPrefix: string,
): { mimeType: string; buffer: Buffer } {
  if (typeof dataUrl !== 'string') {
    throw new Error('Invalid file payload.');
  }

  const match = dataUrl.match(/^data:([^,]*);base64,([A-Za-z0-9+/=\r\n]+)$/i);
  if (!match) {
    throw new Error('Malformed file payload. Please try recording or uploading again.');
  }

  const headerParts = match[1].split(';').map((part) => part.trim());
  const mimeType = (headerParts[0] || '').toLowerCase();

  if (!mimeType.startsWith(expectedPrefix)) {
    throw new Error(`Invalid ${expectedPrefix.replace('/', ' ')} payload.`);
  }

  const base64 = match[2].replace(/\s/g, '');

  // Reject malformed base64 instead of silently accepting a partial decode.
  if (
    base64.length === 0 ||
    base64.length % 4 !== 0 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64)
  ) {
    throw new Error('Invalid base64 data. Please try again.');
  }

  return {
    mimeType,
    buffer: Buffer.from(base64, 'base64'),
  };
}

export function saveProfilePhoto(dataUrl: string): { url: string; fileName: string } {
  const decoded = decodeBase64DataUrl(dataUrl, 'image/');
  const ext = ALLOWED_PHOTO_MIMES[decoded.mimeType];

  if (!ext) {
    throw new Error('Unsupported photo format. Allowed formats: JPG, PNG, WEBP.');
  }

  const buffer = decoded.buffer;

  if (buffer.length === 0) {
    throw new Error('Uploaded photo file is empty.');
  }

  if (buffer.length > MAX_PHOTO_BYTES) {
    throw new Error('Profile photo must be 5 MB or smaller.');
  }

  if (!matchesImageMagicBytes(buffer, ext)) {
    throw new Error('File contents do not match a valid JPG, PNG, or WEBP image.');
  }

  ensureDirectory(PHOTOS_DIR);

  const fileName = `${crypto.randomUUID()}.${ext}`;
  const targetPath = path.resolve(PHOTOS_DIR, fileName);

  if (!isPathInsideDirectory(PHOTOS_DIR, targetPath)) {
    throw new Error('Invalid photo storage path.');
  }

  fs.writeFileSync(targetPath, buffer);

  return {
    fileName,
    url: `/api/photos/${fileName}`,
  };
}

export function resolveSafePhotoPath(filename: string): string | null {
  if (!/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(filename)) {
    return null;
  }

  const resolved = path.resolve(PHOTOS_DIR, filename);
  return isPathInsideDirectory(PHOTOS_DIR, resolved) ? resolved : null;
}

export function saveUploadedFile(
  dataUrl: string,
  originalName: string,
  maxMb: number,
): { fileName: string; originalName: string; mimeType: string; sizeBytes: number } {
  const decoded = decodeBase64DataUrl(dataUrl, '');
  const buffer = decoded.buffer;
  const mimeType = decoded.mimeType;
  const maxBytes = Math.max(1, maxMb) * 1024 * 1024;

  if (buffer.length === 0 || buffer.length > maxBytes) {
    throw new Error(`File size must be between 1 byte and ${maxMb} MB.`);
  }

  const cleanOrig = path
    .basename(originalName || 'upload.bin')
    .replace(/[^a-zA-Z0-9._-]/g, '_');

  const ext = path.extname(cleanOrig).toLowerCase() || '.bin';

  if (!ALLOWED_FILE_EXTENSIONS.has(ext)) {
    throw new Error(`Unsupported file extension (${ext}).`);
  }

  ensureDirectory(FILES_DIR);

  const fileName = `${crypto.randomUUID()}${ext}`;
  const targetPath = path.resolve(FILES_DIR, fileName);

  if (!isPathInsideDirectory(FILES_DIR, targetPath)) {
    throw new Error('Invalid file storage path.');
  }

  fs.writeFileSync(targetPath, buffer);

  return {
    fileName,
    originalName: cleanOrig,
    mimeType,
    sizeBytes: buffer.length,
  };
}

export function resolveSafeFilePath(fileName: string): string | null {
  if (!/^[a-f0-9-]+\.[a-z0-9]+$/i.test(fileName)) {
    return null;
  }

  const resolved = path.resolve(FILES_DIR, fileName);
  return isPathInsideDirectory(FILES_DIR, resolved) ? resolved : null;
}

const MAX_AUDIO_BYTES = 20 * 1024 * 1024; // 20 MB

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/m4a',
  'audio/ogg',
  'audio/aac',
]);

const AUDIO_MIME_TO_EXTENSION: Record<string, string> = {
  'audio/webm': '.webm',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/mp4': '.mp4',
  'audio/m4a': '.m4a',
  'audio/ogg': '.ogg',
  'audio/aac': '.aac',
};

const ALLOWED_AUDIO_EXTENSIONS = new Set([
  '.webm',
  '.wav',
  '.mp3',
  '.mp4',
  '.m4a',
  '.ogg',
  '.aac',
]);

export function saveVoiceNote(
  dataUrl: string,
  originalName: string,
): {
  fileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
} {
  if (typeof dataUrl !== 'string') {
    throw new Error('Audio payload must be a base64 data URL.');
  }

  // This accepts both:
  // data:audio/webm;base64,...
  // data:audio/webm;codecs=opus;base64,...
  const decoded = decodeBase64DataUrl(dataUrl, 'audio/');
  const mimeType = decoded.mimeType;
  const buffer = decoded.buffer;

  if (!ALLOWED_AUDIO_MIMES.has(mimeType)) {
    throw new Error(
      'Unsupported audio format. Allowed: WEBM, WAV, MP3, M4A, OGG, AAC.',
    );
  }

  if (buffer.length === 0 || buffer.length > MAX_AUDIO_BYTES) {
    throw new Error('Voice note must be between 1 byte and 20 MB.');
  }

  const cleanOriginalName = path
    .basename(originalName || 'voice-note.webm')
    .replace(/[^a-zA-Z0-9._-]/g, '_');

  const requestedExt = path.extname(cleanOriginalName).toLowerCase();
  const mimeExt = AUDIO_MIME_TO_EXTENSION[mimeType];

  // Use the MIME-derived extension if the supplied filename extension
  // is missing or unsupported. Otherwise preserve the supplied extension.
  const ext = requestedExt && ALLOWED_AUDIO_EXTENSIONS.has(requestedExt)
    ? requestedExt
    : mimeExt;

  if (!ext || !ALLOWED_AUDIO_EXTENSIONS.has(ext)) {
    throw new Error('Unsupported voice note file extension.');
  }

  ensureDirectory(AUDIO_DIR);

  const fileName = `${crypto.randomUUID()}${ext}`;
  const targetPath = path.resolve(AUDIO_DIR, fileName);

  if (!isPathInsideDirectory(AUDIO_DIR, targetPath)) {
    throw new Error('Invalid audio storage path.');
  }

  fs.writeFileSync(targetPath, buffer);

  return {
    fileName,
    originalName: cleanOriginalName,
    mimeType,
    sizeBytes: buffer.length,
    url: `/api/audio/${fileName}`,
  };
}

export function resolveSafeAudioPath(filename: string): string | null {
  if (!/^[a-f0-9-]+\.(webm|wav|mp3|mp4|m4a|ogg|aac)$/i.test(filename)) {
    return null;
  }

  const resolved = path.resolve(AUDIO_DIR, filename);
  return isPathInsideDirectory(AUDIO_DIR, resolved) ? resolved : null;
}
