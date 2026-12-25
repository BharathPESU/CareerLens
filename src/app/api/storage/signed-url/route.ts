import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSessionUser } from '@/lib/gcp/auth-server';
import { verifySameOriginCsrf } from '@/lib/gcp/oidc';
import {
  ALLOWED_UPLOAD_TYPES,
  getUploadSignedUrl,
  getDownloadSignedUrl,
} from '@/lib/gcp/storage';

const SignedUploadSchema = z.object({
  category: z.enum(['resume', 'avatar']),
  contentType: z.string().min(1),
  fileSizeBytes: z.number().int().positive(),
});

export async function POST(req: NextRequest) {
  if (!verifySameOriginCsrf(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { category, contentType, fileSizeBytes } = SignedUploadSchema.parse(await req.json());
    const policy = ALLOWED_UPLOAD_TYPES[category];

    if (!(policy.mimeTypes as readonly string[]).includes(contentType)) {
      return NextResponse.json({ error: 'Unsupported file type' }, { status: 400 });
    }
    if (fileSizeBytes > policy.maxBytes) {
      return NextResponse.json({ error: 'File exceeds maximum allowed size' }, { status: 400 });
    }

    const ext =
      contentType === 'application/pdf'
        ? 'pdf'
        : contentType.includes('wordprocessingml')
          ? 'docx'
          : contentType.split('/')[1] || 'bin';

    // Always derive object path server-side from verified user.uid (prevents path traversal).
    const objectPath = `${policy.prefix}/${user.uid}/${crypto.randomUUID()}.${ext}`;
    const uploadUrl = await getUploadSignedUrl(objectPath, contentType);
    const downloadUrl = await getDownloadSignedUrl(objectPath);

    return NextResponse.json({ objectPath, uploadUrl, downloadUrl });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid upload request' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Failed to generate signed URL' }, { status: 500 });
  }
}
