import { NextRequest, NextResponse } from 'next/server';
import { isProductionProject, resolveProjectId, resolveStorageBucket } from '@/config/environment';
import { adminStorage } from '@/lib/firebaseAdmin';
import { requireAdminSession } from '@/lib/session';
import {
  classifyAttachmentContentType,
  isSafeAdminEvidencePath,
  isValidAdminVerificationScope,
  type AdminEvidenceAttachment,
} from '@/types/adminVerification';

export const dynamic = 'force-dynamic';

function assertStagingEvidenceOnly(): NextResponse | null {
  if (isProductionProject(resolveProjectId())) {
    return NextResponse.json(
      {
        success: false,
        error:
          'QA and Admin verification evidence storage is strictly restricted to Staging (memory-weaver-dev).',
      },
      { status: 403 }
    );
  }
  return null;
}

function resolveAdminBucket() {
  if (!adminStorage) return null;
  const configured = adminStorage.app.options.storageBucket || resolveStorageBucket();
  return configured ? adminStorage.bucket(configured) : adminStorage.bucket();
}

export async function GET(request: NextRequest) {
  try {
    const prodBlocked = assertStagingEvidenceOnly();
    if (prodBlocked) return prodBlocked;

    const authResult = await requireAdminSession();
    if (!authResult.authorized) {
      return NextResponse.json(
        { success: false, error: authResult.error },
        { status: authResult.status }
      );
    }

    const searchParams = (request.nextUrl ?? new URL(request.url)).searchParams;
    const objectPath = searchParams.get('path') || '';
    if (!isSafeAdminEvidencePath(objectPath)) {
      return NextResponse.json(
        { success: false, error: 'Invalid evidence path' },
        { status: 400 }
      );
    }

    const bucket = resolveAdminBucket();
    if (!bucket) {
      return NextResponse.json(
        { success: false, error: 'Storage not initialised' },
        { status: 503 }
      );
    }

    const file = bucket.file(objectPath);
    const [exists] = await file.exists();
    if (!exists) {
      return NextResponse.json(
        { success: false, error: 'Evidence object not found' },
        { status: 404 }
      );
    }

    const [[metadata], [bytes]] = await Promise.all([file.getMetadata(), file.download()]);
    const rawCt = typeof metadata?.contentType === 'string' ? metadata.contentType : 'image/png';
    const contentType =
      rawCt.startsWith('image/') ||
      rawCt.startsWith('video/') ||
      rawCt === 'text/plain' ||
      rawCt === 'application/json'
        ? rawCt
        : 'application/octet-stream';

    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err: any) {
    console.error('[GET /api/admin/qa/evidence] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to read evidence' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const prodBlocked = assertStagingEvidenceOnly();
    if (prodBlocked) return prodBlocked;

    const authResult = await requireAdminSession();
    if (!authResult.authorized) {
      return NextResponse.json(
        { success: false, error: authResult.error },
        { status: authResult.status }
      );
    }

    const bucket = resolveAdminBucket();
    if (!bucket) {
      return NextResponse.json(
        { success: false, error: 'Storage not initialised' },
        { status: 503 }
      );
    }

    const formData = await request.formData();
    const scope = String(formData.get('scope') || '').trim();
    const recordId = String(formData.get('recordId') || '').trim();
    const itemKey = String(formData.get('itemKey') || '').trim();
    const cardNum = String(formData.get('cardNum') || '').trim();
    const itemId = String(formData.get('itemId') || '').trim();
    const file = formData.get('file');

    if (!(file instanceof Blob)) {
      return NextResponse.json(
        { success: false, error: 'Attachment file is required' },
        { status: 400 }
      );
    }

    const originalName =
      typeof (file as File).name === 'string' && (file as File).name.trim()
        ? (file as File).name.trim().slice(0, 160)
        : '';

    const classified = classifyAttachmentContentType(file.type, originalName);
    if (!classified.ok) {
      return NextResponse.json({ success: false, error: classified.error }, { status: 400 });
    }

    if (file.size <= 0 || file.size > classified.maxBytes) {
      return NextResponse.json(
        {
          success: false,
          error: `Attachment file must be between 1 byte and ${Math.round(
            classified.maxBytes / (1024 * 1024)
          )} MB`,
        },
        { status: 400 }
      );
    }

    const now = Date.now();
    let objectPath = '';

    if (scope) {
      if (
        !isValidAdminVerificationScope(scope) ||
        !/^[a-zA-Z0-9._-]{1,120}$/.test(recordId) ||
        !/^[a-zA-Z0-9._-]{1,60}$/.test(itemKey)
      ) {
        return NextResponse.json(
          { success: false, error: 'Invalid scope, recordId, or itemKey' },
          { status: 400 }
        );
      }
      objectPath = `qa-evidence/${scope}/${recordId}/${itemKey}_${now}.${classified.ext}`;
    } else {
      // Legacy /admin/qa cardNum + itemId upload path
      if (!/^\d+$/.test(cardNum) || !/^\d+(\.\d+)?$/.test(itemId)) {
        return NextResponse.json(
          { success: false, error: 'Invalid cardNum or itemId' },
          { status: 400 }
        );
      }
      const safeItemId = itemId.replace(/[^a-zA-Z0-9._-]/g, '_');
      objectPath = `qa-evidence/${cardNum}/${safeItemId}_${now}.${classified.ext}`;
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const uploadedBy = authResult.session.email || 'admin@memoryweaver.studio';

    await bucket.file(objectPath).save(buffer, {
      resumable: false,
      metadata: {
        contentType: classified.contentType,
        metadata: {
          uploadedBy,
          uploadedByUid: authResult.session.uid || '',
          originalName: originalName || `${itemKey || itemId}.${classified.ext}`,
        },
      },
    });

    const url = `/api/admin/qa/evidence?path=${encodeURIComponent(objectPath)}`;
    const attachment: AdminEvidenceAttachment = {
      path: objectPath,
      url,
      name: originalName || `${itemKey || itemId}_${now}.${classified.ext}`,
      contentType: classified.contentType,
      sizeBytes: file.size,
      kind: classified.kind,
      uploadedAtIso: new Date(now).toISOString(),
      uploadedBy,
    };

    return NextResponse.json({ success: true, path: objectPath, url, attachment });
  } catch (err: any) {
    console.error('[POST /api/admin/qa/evidence] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Evidence upload failed' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const prodBlocked = assertStagingEvidenceOnly();
    if (prodBlocked) return prodBlocked;

    const authResult = await requireAdminSession();
    if (!authResult.authorized) {
      return NextResponse.json(
        { success: false, error: authResult.error },
        { status: authResult.status }
      );
    }

    const searchParams = (request.nextUrl ?? new URL(request.url)).searchParams;
    const objectPath = searchParams.get('path') || '';
    if (!isSafeAdminEvidencePath(objectPath)) {
      return NextResponse.json(
        { success: false, error: 'Invalid evidence path' },
        { status: 400 }
      );
    }

    const bucket = resolveAdminBucket();
    if (!bucket) {
      return NextResponse.json(
        { success: false, error: 'Storage not initialised' },
        { status: 503 }
      );
    }

    await bucket
      .file(objectPath)
      .delete({ ignoreNotFound: true })
      .catch(() => null);

    return NextResponse.json({ success: true, deletedPath: objectPath });
  } catch (err: any) {
    console.error('[DELETE /api/admin/qa/evidence] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Evidence delete failed' },
      { status: 500 }
    );
  }
}
