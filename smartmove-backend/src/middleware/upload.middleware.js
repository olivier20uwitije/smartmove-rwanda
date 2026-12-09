import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from '../utils/response.js';
import { logger } from '../utils/logger.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export const UPLOAD_ROOT = path.isAbsolute(env.UPLOAD_DIR)
  ? env.UPLOAD_DIR
  : path.resolve(projectRoot, env.UPLOAD_DIR);

export const BUS_UPLOAD_DIR = path.join(UPLOAD_ROOT, 'buses');

fs.mkdirSync(BUS_UPLOAD_DIR, { recursive: true });

const IMAGE_TYPES = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

const DOCUMENT_TYPES = new Map([
  ...IMAGE_TYPES,
  ['application/pdf', '.pdf'],
]);

const storage = multer.diskStorage({
  destination(req, file, callback) {
    callback(null, BUS_UPLOAD_DIR);
  },
  filename(req, file, callback) {
    const extension = file.safeExtension;
    const filename = `${Date.now()}-${randomBytes(8).toString('hex')}${extension}`;
    callback(null, filename);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: env.MAX_UPLOAD_MB * 1024 * 1024,
    files: 2,
    fields: 20,
  },
  fileFilter(req, file, callback) {
    const allowedTypes = file.fieldname === 'photo' ? IMAGE_TYPES : DOCUMENT_TYPES;
    const extension = allowedTypes.get(file.mimetype);

    if (!extension) {
      const label = file.fieldname === 'photo' ? 'JPEG, PNG or WebP image' : 'PDF, JPEG, PNG or WebP file';
      callback(new AppError(`The ${file.fieldname} must be a ${label}`, 400));
      return;
    }

    file.safeExtension = extension;
    callback(null, true);
  },
});

const busFileUpload = upload.fields([
  { name: 'photo', maxCount: 1 },
  { name: 'document', maxCount: 1 },
]);

export function uploadBusFiles(req, res, next) {
  busFileUpload(req, res, (error) => {
    if (!error) {
      next();
      return;
    }

    if (error instanceof multer.MulterError) {
      const message =
        error.code === 'LIMIT_FILE_SIZE'
          ? `Each file must be ${env.MAX_UPLOAD_MB} MB or smaller`
          : error.code === 'LIMIT_UNEXPECTED_FILE'
            ? 'Only one photo and one registration document are allowed'
            : error.message;
      next(new AppError(message, 400));
      return;
    }

    next(error);
  });
}

function filesFromRequest(req) {
  if (!req.files) return [];
  if (Array.isArray(req.files)) return req.files;
  return Object.values(req.files).flat();
}

function absoluteFilePath(file) {
  if (!file?.path) return null;
  const resolved = path.resolve(file.path);
  return resolved.startsWith(UPLOAD_ROOT) ? resolved : null;
}

export async function cleanupUploadedFiles(req) {
  await Promise.all(
    filesFromRequest(req).map(async (file) => {
      const target = absoluteFilePath(file);
      if (!target) return;
      await fs.promises.unlink(target).catch(() => {});
    }),
  );
}

export async function removeUploadedFileByUrl(fileUrl) {
  if (!fileUrl || !fileUrl.startsWith('/uploads/buses/')) return;

  const filename = path.basename(fileUrl);
  const target = path.resolve(BUS_UPLOAD_DIR, filename);

  if (!target.startsWith(BUS_UPLOAD_DIR)) return;

  try {
    await fs.promises.unlink(target);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      logger.warn('Failed to remove replaced fleet file', { message: error.message, filename });
    }
  }
}

export function uploadedFileUrl(req, field) {
  const files = req.files?.[field];
  const file = Array.isArray(files) ? files[0] : null;
  return file ? `/uploads/buses/${file.filename}` : null;
}

export default {
  UPLOAD_ROOT,
  BUS_UPLOAD_DIR,
  uploadBusFiles,
  cleanupUploadedFiles,
  removeUploadedFileByUrl,
  uploadedFileUrl,
};
