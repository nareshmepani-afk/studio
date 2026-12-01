import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebaseAdmin';
import { requireAdminSession } from '@/lib/session';
import { getPrelaunchMode, PRELAUNCH_LIST_COLLECTION } from '@/lib/prelaunch';
import {
  ANALYTICS_DAILY_COLLECTION,
  getRecentUtcDateKeys,
} from '@/lib/telemetry/privacySafeAnalytics';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

export interface AdminPulseSummaryPayload {
  testers: {
    mode: 'RESTRICTED' | 'PUBLIC';
    activeTesters: number;
    waitlist: number;
    totalList: number;
  };
  vouchers: {
    total: number;
    redeemed: number;
    unredeemed: number;
  };
  activity7d: {
    publicViews: number;
    funnelClicks: number;
    studioMilestones: number;
    takesRecorded: number;
  };
  healthAndErrors: {
    errors7d: number;
    systemAlerts24h: number;
    openBugs: number;
    readySignOffBugs: number;
  };
  generatedAt: string;
}

const PUBLIC_VIEW_KEYS = [
  'public_home_view',
  'public_how_it_works_view',
  'public_pricing_view',
  'public_gift_view',
  'public_cinema_view',
  'public_contact_view',
];

const FUNNEL_CLICK_KEYS = [
  'public_cta_register_click',
  'public_cta_gift_click',
  'public_cta_pricing_click',
  'auth_register_view',
  'auth_login_view',
];

const STUDIO_MILESTONE_KEYS = [
  'tester_unboxing_view',
  'tester_voucher_redeemed',
  'studio_hub_view',
  'studio_soundstage_view',
  'studio_fireside_view',
  'studio_weave_completed',
  'studio_take_recorded',
  'studio_cinema_published',
];

export async function GET() {
  try {
    const authResult = await requireAdminSession();
    if (!authResult.authorized) {
      return NextResponse.json(
        { success: false, error: authResult.error },
        { status: authResult.status, headers: NO_STORE_HEADERS }
      );
    }

    if (!adminDb) {
      return NextResponse.json(
        { success: false, error: 'Database not initialised' },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const recentDateKeys = getRecentUtcDateKeys(7);
    const cutoff24hMs = Date.now() - 24 * 60 * 60 * 1000;

    const [modeInfo, prelaunchSnap, vouchersSnap, bugsSnap, logsSnap, dailySnaps] =
      await Promise.all([
        getPrelaunchMode(adminDb).catch(() => ({ mode: 'RESTRICTED' as const })),
        adminDb
          .collection(PRELAUNCH_LIST_COLLECTION)
          .limit(500)
          .get()
          .catch(() => null),
        adminDb
          .collection('gift_vouchers')
          .limit(500)
          .get()
          .catch(() => null),
        adminDb
          .collection('bug_reports')
          .limit(200)
          .get()
          .catch(() => null),
        adminDb
          .collection('system_logs')
          .orderBy('timestamp', 'desc')
          .limit(40)
          .get()
          .catch(() => null),
        Promise.all(
          recentDateKeys.map((dateKey) =>
            adminDb!
              .collection(ANALYTICS_DAILY_COLLECTION)
              .doc(dateKey)
              .get()
              .catch(() => null)
          )
        ),
      ]);

    let activeTesters = 0;
    let waitlist = 0;
    if (prelaunchSnap) {
      for (const docSnap of prelaunchSnap.docs) {
        const d = docSnap.data() || {};
        if (Boolean(d.isTester) || d.status === 'TESTER') {
          activeTesters += 1;
        } else {
          waitlist += 1;
        }
      }
    }

    let redeemedVouchers = 0;
    let unredeemedVouchers = 0;
    const totalVouchers = vouchersSnap ? vouchersSnap.docs.length : 0;
    if (vouchersSnap) {
      for (const docSnap of vouchersSnap.docs) {
        const d = docSnap.data() || {};
        if (d.status === 'redeemed') {
          redeemedVouchers += 1;
        } else if (d.status === 'unredeemed') {
          unredeemedVouchers += 1;
        }
      }
    }

    let publicViews = 0;
    let funnelClicks = 0;
    let studioMilestones = 0;
    let takesRecorded = 0;
    let errors7d = 0;

    for (const snap of dailySnaps) {
      if (!snap || !snap.exists) continue;
      const d = snap.data() || {};
      const counts = (d.counts || {}) as Record<string, number>;
      const buckets = (d.buckets || {}) as Record<string, number>;

      for (const k of PUBLIC_VIEW_KEYS) {
        publicViews += Number(counts[k] || 0);
      }
      for (const k of FUNNEL_CLICK_KEYS) {
        funnelClicks += Number(counts[k] || 0);
      }
      for (const k of STUDIO_MILESTONE_KEYS) {
        studioMilestones += Number(counts[k] || 0);
      }
      takesRecorded += Number(counts.studio_take_recorded || 0);
      errors7d += Number(
        buckets.error ??
          (Number(counts.client_runtime_error || 0) +
            Number(counts.telemetry_warning_or_error || 0))
      );
    }

    let openBugs = 0;
    let readySignOffBugs = 0;
    if (bugsSnap) {
      for (const docSnap of bugsSnap.docs) {
        const st = docSnap.data()?.status;
        if (st === 'OPEN' || st === 'TRIAGED') openBugs += 1;
        else if (st === 'FIXED_ON_DEV') readySignOffBugs += 1;
      }
    }

    let systemAlerts24h = 0;
    if (logsSnap) {
      for (const docSnap of logsSnap.docs) {
        const d = docSnap.data() || {};
        const sev = d.severity;
        if (sev !== 'ERROR' && sev !== 'CRITICAL' && sev !== 'WARNING') continue;
        const tsRaw = d.timestamp;
        const tsMs =
          typeof tsRaw?.toMillis === 'function'
            ? tsRaw.toMillis()
            : typeof tsRaw === 'number'
            ? tsRaw
            : 0;
        if (!tsMs || tsMs >= cutoff24hMs) {
          systemAlerts24h += 1;
        }
      }
    }

    const summary: AdminPulseSummaryPayload = {
      testers: {
        mode: modeInfo.mode === 'PUBLIC' ? 'PUBLIC' : 'RESTRICTED',
        activeTesters,
        waitlist,
        totalList: activeTesters + waitlist,
      },
      vouchers: {
        total: totalVouchers,
        redeemed: redeemedVouchers,
        unredeemed: unredeemedVouchers,
      },
      activity7d: {
        publicViews,
        funnelClicks,
        studioMilestones,
        takesRecorded,
      },
      healthAndErrors: {
        errors7d,
        systemAlerts24h,
        openBugs,
        readySignOffBugs,
      },
      generatedAt: new Date().toISOString(),
    };

    return NextResponse.json(
      { success: true, summary },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error: any) {
    console.error('[GET /api/admin/summary] Failure:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to load admin summary' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
