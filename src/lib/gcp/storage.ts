import { Storage } from '@google-cloud/storage';

const globalForStorage = globalThis as unknown as { __careerLensStorage?: Storage };

function getStorage(): Storage {
  if (!globalForStorage.__careerLensStorage) {
    globalForStorage.__careerLensStorage = new Storage();
  }
  return globalForStorage.__careerLensStorage;
}

function getBucket() {
  const name = process.env.GCS_BUCKET_NAME;
  if (!name) {
    throw new Error('GCS_BUCKET_NAME is not configured');
  }
  return getStorage().bucket(name);
}

export const ALLOWED_UPLOAD_TYPES = {
  resume: {
    mimeTypes: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    maxBytes: 10 * 1024 * 1024,
    prefix: 'resumes',
  },
  avatar: {
    mimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
    maxBytes: 2 * 1024 * 1024,
    prefix: 'avatars',
  },
} as const;

export async function getUploadSignedUrl(
  objectPath: string,
  contentType: string
): Promise<string> {
  const [url] = await getBucket()
    .file(objectPath)
    .getSignedUrl({
      version: 'v4',
      action: 'write',
      expires: Date.now() + 15 * 60 * 1000,
      contentType,
    });
  return url;
}

export async function getDownloadSignedUrl(objectPath: string): Promise<string> {
  const [url] = await getBucket()
    .file(objectPath)
    .getSignedUrl({
      version: 'v4',
      action: 'read',
      expires: Date.now() + 60 * 60 * 1000,
    });
  return url;
}
