import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

export function isObjectStorageEnabled() {
  return Boolean(
    env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY && env.S3_PUBLIC_BASE_URL,
  );
}

let cachedClientPromise = null;

async function getClient() {
  if (!cachedClientPromise) {
    cachedClientPromise = import('@aws-sdk/client-s3').then(
      ({ S3Client }) =>
        new S3Client({
          region: env.S3_REGION || 'auto',
          endpoint: env.S3_ENDPOINT || undefined,
          forcePathStyle: env.S3_FORCE_PATH_STYLE,
          credentials: {
            accessKeyId: env.S3_ACCESS_KEY_ID,
            secretAccessKey: env.S3_SECRET_ACCESS_KEY,
          },
        }),
    );
  }

  return cachedClientPromise;
}

function normalisedBase() {
  return String(env.S3_PUBLIC_BASE_URL || '').replace(/\/+$/, '');
}

export function publicUrlFor(key) {
  const base = normalisedBase();
  return base ? `${base}/${String(key).replace(/^\/+/, '')}` : key;
}

export async function putObject({ key, body, contentType }) {
  const { PutObjectCommand } = await import('@aws-sdk/client-s3');
  const client = await getClient();

  await client.send(
    new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: 'public, max-age=604800',
    }),
  );

  return publicUrlFor(key);
}

export async function deleteObjectByKey(key) {
  if (!key) return;

  const { DeleteObjectCommand } = await import('@aws-sdk/client-s3');
  const client = await getClient();

  try {
    await client.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
  } catch (error) {
    logger.warn('Object storage delete failed', { message: error.message, key });
  }
}

export async function deleteObjectByUrl(fileUrl) {
  if (!fileUrl) return;

  const base = normalisedBase();
  if (!base || !fileUrl.startsWith(`${base}/`)) return;

  const key = fileUrl.slice(base.length + 1);
  await deleteObjectByKey(key);
}

export default {
  isObjectStorageEnabled,
  publicUrlFor,
  putObject,
  deleteObjectByKey,
  deleteObjectByUrl,
};
