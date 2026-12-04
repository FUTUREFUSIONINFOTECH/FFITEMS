
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { AUDIO_DIR, FILES_DIR, PHOTOS_DIR } from './store.js';

// Upload limits
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

const ALLOWED_PHOTO_MIMES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const ALLOWED_FILE_EXTENSIONS = new Set([
  '.pdf', '.doc', '.docx', '.xls', '.xlsx',
  '.png', '.jpg', '.jpeg', '.webp',
  '.zip', '.txt', '.csv',
  '.ts', '.tsx', '.js', '.jsx',
  '.json', '.css', '.html',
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

const ALLOWED_AUDIO_MIMES = new Set(
  Object.keys(AUDIO_MIME_TO_EXTENSION),
);

const ALLOWED_AUDIO_EXTENSIONS = new Set(
  Object.values(AUDIO_MIME_TO_EXTENSION),
);

// --------------------------------------------------
// DIRECTORY AND PATH HELPERS
// --------------------------------------------------

function ensureDirectory(directory: string): void {
  fs.mkdirSync(path.resolve(directory), {
    recursive: true,
  });
}

function isPathInsideDirectory(
  directory: string,
  targetPath: string,
): boolean {
  const resolvedDirectory = path.resolve(directory);
  const resolvedTarget = path.resolve(targetPath);

  const relative = path.relative(
    resolvedDirectory,
    resolvedTarget,
  );

  return (
    relative !== '' &&
    !relative.startsWith('..') &&
    !path.isAbsolute(relative)
  );
}

function writeFileSafely(
  directory: string,
  fileName: string,
  buffer: Buffer,
): string {
  ensureDirectory(directory);

  const targetPath = path.resolve(directory, fileName);

  if (!isPathInsideDirectory(directory, targetPath)) {
    throw new Error('Invalid file storage path.');
  }

  // wx prevents accidentally overwriting an existing file.
  fs.writeFileSync(targetPath, buffer, {
    flag: 'wx',
    mode: 0o644,
  });

  return targetPath;
}

// --------------------------------------------------
// BASE64 DATA URL VALIDATION
// --------------------------------------------------

function decodeBase64DataUrl(
  dataUrl: string,
  expectedPrefix: string,
  maxBytes: number,
): { mimeType: string; buffer: Buffer } {
  if (typeof dataUrl !== 'string' || !dataUrl.trim()) {
    throw new Error('Invalid file payload.');
  }

  const match = dataUrl.match(
    /^data:([^,]*);base64,([A-Za-z0-9+/=\r\n]+)$/i,
  );

  if (!match) {
    throw new Error(
      'Malformed file payload. Please upload the file again.',
    );
  }

  const headerParts = match[1]
    .split(';')
    .map((part) => part.trim());

  const mimeType = (headerParts[0] || '').toLowerCase();

  if (
    expectedPrefix &&
    !mimeType.startsWith(expectedPrefix)
  ) {
    throw new Error(
      `Invalid ${expectedPrefix.replace('/', ' ')} payload.`,
    );
  }

  const base64 = match[2].replace(/\s/g, '');

  if (
    !base64 ||
    base64.length % 4 !== 0 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64)
  ) {
    throw new Error('Invalid base64 data.');
  }

  // Check approximate decoded size before allocating the Buffer.
  const estimatedBytes = Math.floor(
    (base64.length * 3) / 4,
  );

  if (estimatedBytes > maxBytes + 2) {
    throw new Error(
      `File size must not exceed ${Math.round(maxBytes / 1024 / 1024)} MB.`,
    );
  }

  const buffer = Buffer.from(base64, 'base64');

  if (buffer.length === 0 || buffer.length > maxBytes) {
    throw new Error('Invalid file size.');
  }

  return {
    mimeType,
    buffer,
  };
}

// --------------------------------------------------
// IMAGE CONTENT VALIDATION
// --------------------------------------------------

function matchesImageMagicBytes(
  buffer: Buffer,
  ext: string,
): boolean {
  if (ext === 'jpg') {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }

  if (ext === 'png') {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }

  if (ext === 'webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }

  return false;
}

// --------------------------------------------------
// PROFILE PHOTO UPLOAD
// --------------------------------------------------

export function saveProfilePhoto(
  dataUrl: string,
): { url: string; fileName: string } {
  const decoded = decodeBase64DataUrl(
    dataUrl,
    'image/',
    MAX_PHOTO_BYTES,
  );

  const ext = ALLOWED_PHOTO_MIMES[decoded.mimeType];

  if (!ext) {
    throw new Error(
      'Unsupported photo format. Allowed formats: JPG, PNG, WEBP.',
    );
  }

  if (!matchesImageMagicBytes(decoded.buffer, ext)) {
    throw new Error(
      'File contents do not match a valid JPG, PNG, or WEBP image.',
    );
  }

  const fileName = `${crypto.randomUUID()}.${ext}`;

  writeFileSafely(
    PHOTOS_DIR,
    fileName,
    decoded.buffer,
  );

  return {
    fileName,
    // Keep relative API URL in the database.
    // Frontend must resolve it against the backend API URL.
    url: `/api/photos/${fileName}`,
  };
}

// --------------------------------------------------
// SAFE PROFILE PHOTO PATH
// --------------------------------------------------

export function resolveSafePhotoPath(
  filename: string,
): string | null {
  if (
    typeof filename !== 'string' ||
    !/^[a-f0-9-]{36}\.(jpg|png|webp)$/i.test(filename)
  ) {
    return null;
  }

  const resolved = path.resolve(PHOTOS_DIR, filename);

  return isPathInsideDirectory(PHOTOS_DIR, resolved)
    ? resolved
    : null;
}

// --------------------------------------------------
// GENERAL FILE UPLOAD
// --------------------------------------------------

export function saveUploadedFile(
  dataUrl: string,
  originalName: string,
  maxMb: number,
): {
  fileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
} {
  const safeMaxMb =
    Number.isFinite(maxMb) && maxMb > 0
      ? maxMb
      : 10;

  const maxBytes = safeMaxMb * 1024 * 1024;

  const decoded = decodeBase64DataUrl(
    dataUrl,
    '',
    maxBytes,
  );

  const cleanOriginalName = path
    .basename(originalName || 'upload.bin')
    .replace(/[^a-zA-Z0-9._-]/g, '_');

  const ext = path.extname(cleanOriginalName).toLowerCase();

  if (!ext || !ALLOWED_FILE_EXTENSIONS.has(ext)) {
    throw new Error(
      `Unsupported file extension (${ext || 'none'}).`,
    );
  }

  const fileName = `${crypto.randomUUID()}${ext}`;

  writeFileSafely(
    FILES_DIR,
    fileName,
    decoded.buffer,
  );

  return {
    fileName,
    originalName: cleanOriginalName,
    mimeType: decoded.mimeType,
    sizeBytes: decoded.buffer.length,
  };
}

// --------------------------------------------------
// SAFE GENERAL FILE PATH
// --------------------------------------------------

export function resolveSafeFilePath(
  fileName: string,
): string | null {
  if (
    typeof fileName !== 'string' ||
    !/^[a-f0-9-]{36}\.[a-z0-9]+$/i.test(fileName)
  ) {
    return null;
  }

  const resolved = path.resolve(FILES_DIR, fileName);

  return isPathInsideDirectory(FILES_DIR, resolved)
    ? resolved
    : null;
}

// --------------------------------------------------
// VOICE NOTE UPLOAD
// --------------------------------------------------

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
  const decoded = decodeBase64DataUrl(
    dataUrl,
    'audio/',
    MAX_AUDIO_BYTES,
  );

  const mimeType = decoded.mimeType;

  if (!ALLOWED_AUDIO_MIMES.has(mimeType)) {
    throw new Error(
      'Unsupported audio format. Allowed: WEBM, WAV, MP3, M4A, OGG, AAC.',
    );
  }

  const ext = AUDIO_MIME_TO_EXTENSION[mimeType];

  if (!ext || !ALLOWED_AUDIO_EXTENSIONS.has(ext)) {
    throw new Error('Unsupported voice note format.');
  }

  const cleanOriginalName = path
    .basename(originalName || `voice-note${ext}`)
    .replace(/[^a-zA-Z0-9._-]/g, '_');

  const fileName = `${crypto.randomUUID()}${ext}`;

  writeFileSafely(
    AUDIO_DIR,
    fileName,
    decoded.buffer,
  );

  return {
    fileName,
    originalName: cleanOriginalName,
    mimeType,
    sizeBytes: decoded.buffer.length,
    url: `/api/audio/${fileName}`,
  };
}

// --------------------------------------------------
// SAFE AUDIO PATH
// --------------------------------------------------

export function resolveSafeAudioPath(
  filename: string,
): string | null {
  if (
    typeof filename !== 'string' ||
    !/^[a-f0-9-]{36}\.(webm|wav|mp3|mp4|m4a|ogg|aac)$/i.test(filename)
  ) {
    return null;
  }

  const resolved = path.resolve(AUDIO_DIR, filename);

  return isPathInsideDirectory(AUDIO_DIR, resolved)
    ? resolved
    : null;
}
