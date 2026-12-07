import { NextRequest, NextResponse } from 'next/server';
import { APP_VERSION } from '@/config/version';
import { submitBugReport, type BugReportPayload } from '@/lib/bugReportService';

export async function GET() {
  return NextResponse.json({
    status: 'online',
    endpoint: '/api/bugs/report',
    method: 'POST',
    description: 'Stateless studio bug & telemetry intake endpoint resilient to Next.js Server Action build-ID skew.',
    usage: 'POST { description: string, diagnostics: { traceId, userId, userEmail, userAgent, path, timestamp, version } }',
    version: APP_VERSION,
  });
}

// INVARIANT (bug_1796646717473_2zg6br): Stateless REST endpoint prevents Server Action build-ID skew failures during live App Hosting rollouts.
export async function POST(req: NextRequest) {
  let body: BugReportPayload;
  try {
    body = (await req.json()) as BugReportPayload;
  } catch {
    return NextResponse.json(
      { success: false, message: 'Invalid JSON payload.' },
      { status: 400 }
    );
  }

  if (!body || typeof body.description !== 'string' || !body.description.trim()) {
    return NextResponse.json(
      { success: false, message: 'Description is required.' },
      { status: 400 }
    );
  }

  const hostHeader =
    req.headers.get('x-forwarded-host') || req.headers.get('host');
  const result = await submitBugReport(body, hostHeader);

  if (!result.success) {
    return NextResponse.json(result, { status: 500 });
  }

  return NextResponse.json(result, { status: 200 });
}
