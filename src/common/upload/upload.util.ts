import { FileFieldsInterceptor, FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { Request } from 'express';
import { join } from 'path';
import { existsSync, mkdirSync } from 'fs';

const UPLOAD_ROOT = process.env.UPLOAD_ROOT || 'uploads';

// Make sure directory exists
function ensureDir(dir: string) {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
}

// Safe filename
function filenameGenerator(_req: Request, file: Express.Multer.File, cb: (err: Error | null, name: string) => void) {
  const timestamp = Date.now();
  const rand = Math.round(Math.random() * 1e9);
  // keep original extension; sanitize name
  const original = (file.originalname || 'file').replace(/\s+/g, '_').replace(/[^a-zA-Z0-9._-]/g, '');
  const dot = original.lastIndexOf('.');
  const base = dot > -1 ? original.slice(0, dot) : original;
  const ext = dot > -1 ? original.slice(dot) : '';
  cb(null, `${timestamp}-${rand}-${base}${ext}`.toLowerCase());
}

function makeStorage(subdir: string) {
  const abs = join(process.cwd(), UPLOAD_ROOT, subdir);
  ensureDir(abs);
  return diskStorage({
    destination: abs,
    filename: filenameGenerator,
  });
}

// Mimetype helpers
const IMG_RE = /^image\/(jpe?g|png|webp|heic|heif)$/i;
const PDF_RE = /^application\/pdf$/i;

// Common single upload factory
function makeSingleUpload(field: string, subdir: string, allowed: RegExp, fileSizeMB = 2) {
  return FileInterceptor(field, {
    storage: makeStorage(subdir),
    limits: { fileSize: fileSizeMB * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      allowed.test(file.mimetype)
        ? cb(null, true)
        : cb(new Error(`Only ${allowed} files allowed`), false);
    },
  });
}

// Common array upload factory
function makeArrayUpload(field: string, subdir: string, allowed: RegExp, maxCount = 10, fileSizeMB = 5) {
  return FilesInterceptor(field, maxCount, {
    storage: makeStorage(subdir),
    limits: { fileSize: fileSizeMB * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      allowed.test(file.mimetype)
        ? cb(null, true)
        : cb(new Error(`Only ${allowed} files allowed`), false);
    },
  });
}

// Common fields upload factory (for mixed fields)
function makeFieldsUpload(
  fields: { name: string; maxCount: number }[],
  subdir: string,
  allowedMap: Record<string, RegExp>,
  fileSizeMB = 10,
) {
  return FileFieldsInterceptor(fields, {
    storage: makeStorage(subdir),
    limits: { fileSize: fileSizeMB * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const rule = allowedMap[file.fieldname];
      if (!rule) return cb(new Error(`No rule for field: ${file.fieldname}`), false);
      rule.test(file.mimetype)
        ? cb(null, true)
        : cb(new Error(`Only ${rule} for ${file.fieldname}`), false);
    },
  });
}

/** ===================== EXPORTED HELPERS (yangiuy) ===================== **/

// 1) User avatar (single image)
export const uploadAvatar = () =>
  makeSingleUpload('avatar', 'avatars', IMG_RE, 2); // 2MB

// 2) Listing photos (multiple images)
export const uploadListingPhotos = (maxCount = 12) =>
  makeArrayUpload('photos', 'listings/photos', IMG_RE, maxCount, 8); // 8MB per image

// 3) Listing docs (multiple PDFs, optional)
export const uploadListingDocs = (maxCount = 5) =>
  makeArrayUpload('docs', 'listings/docs', PDF_RE, maxCount, 10); // 10MB per doc

// 4) Mixed listing upload in one request (photos + docs)
export const uploadListingMixed = (photoMax = 12, docMax = 5) =>
  makeFieldsUpload(
    [
      { name: 'photos', maxCount: photoMax },
      { name: 'docs', maxCount: docMax },
    ],
    'listings/mixed',
    {
      photos: IMG_RE,
      docs: PDF_RE,
    },
    10,
  );

/**
 * Utility to convert saved file path to a public URL path.
 * Example usage in controller after upload:
 *   const urlPath = toPublicUrl(file, 'avatars');
 */
export function toPublicUrl(file: Express.Multer.File, subdir: string) {
  // stored at: <project>/uploads/<subdir>/<filename>
  // public URL (behind static): /uploads/<subdir>/<filename>
  return `/${UPLOAD_ROOT}/${subdir}/${file.filename}`.replace(/\\/g, '/');
}
