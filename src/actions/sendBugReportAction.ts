'use server';

import { headers } from 'next/headers';
import {
  submitBugReport,
  type BugReportPayload,
  type BugReportResult,
} from '@/lib/bugReportService';

export async function sendBugReportAction(
  payload: BugReportPayload
): Promise<BugReportResult> {
  let hostHeader: string | null = null;
  try {
    const headersList = await headers();
    hostHeader = headersList.get('x-forwarded-host') || headersList.get('host');
  } catch {
    hostHeader = null;
  }

  return submitBugReport(payload, hostHeader);
}
