import { FieldValue } from 'firebase-admin/firestore';
import {
  ANALYTICS_DAILY_COLLECTION,
  getBucketForMetric,
  getUtcDateKey,
  isAllowedAnalyticsMetric,
  type AnalyticsMetricKey,
} from '@/lib/telemetry/privacySafeAnalytics';

export async function incrementAnalyticsMetric(
  metricKey: AnalyticsMetricKey,
  appVersion?: string | null
): Promise<void> {
  if (!isAllowedAnalyticsMetric(metricKey)) return;
  if (!process.env.SERVICE_ACCOUNT_JSON && process.env.NODE_ENV === 'test') return;

  try {
    const { adminDb, adminApp } = await import('@/lib/firebase-admin');
    if (!adminDb) return;

    const dateKey = getUtcDateKey();
    const bucket = getBucketForMetric(metricKey);
    const currentEnv =
      adminApp?.options?.projectId === 'memory-weaver-dev' ? 'DEV-APP' : 'LIVE-PRODUCTION';

    await adminDb
      .collection(ANALYTICS_DAILY_COLLECTION)
      .doc(dateKey)
      .set(
        {
          dateKey,
          env: currentEnv,
          totalEvents: FieldValue.increment(1),
          buckets: {
            [bucket]: FieldValue.increment(1),
          },
          counts: {
            [metricKey]: FieldValue.increment(1),
          },
          ...(typeof appVersion === 'string' && appVersion.trim().length > 0
            ? { lastVersion: appVersion.trim().slice(0, 64) }
            : {}),
          updatedAt: Date.now(),
        },
        { merge: true }
      );
  } catch {
    // Non-blocking aggregate counter write
  }
}
