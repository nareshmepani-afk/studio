import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase-admin';
import { getSession } from '@/lib/session';
import { upsertPrelaunchTesterForGift } from '@/lib/prelaunch';
import { incrementAnalyticsMetric } from '@/utils/telemetry/analyticsCounter';
import { APP_VERSION } from '@/config/version';
import { GiftVoucherDocument, RedemptionResult } from '@/types/gift';

export const dynamic = 'force-dynamic';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

export async function GET(req: NextRequest) {
  return NextResponse.json({
    status: 'online',
    endpoint: '/api/gift/redeem',
    method: 'POST (Authenticated)',
    description: 'Memory Weaver Atomic Gift Voucher Redemption API',
    usage: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: { code: 'MW-VAULT-XXXX-XXXX' },
    },
    version: '1.1.0-beta',
  }, { headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session?.uid || !session?.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: CORS_HEADERS });
    }

    const body = await req.json();
    const { code } = body;

    if (!code || typeof code !== 'string') {
      return NextResponse.json({ error: 'Invalid code provided' }, { status: 400, headers: CORS_HEADERS });
    }

    if (!adminDb) {
      throw new Error('Firebase Admin DB not initialized');
    }

    let recipientDisplayName = '';

    const result = await adminDb.runTransaction(async (transaction) => {
      const voucherRef = adminDb!.collection('gift_vouchers').doc(code.toUpperCase());
      const voucherSnap = await transaction.get(voucherRef);

      if (!voucherSnap.exists) {
        throw { status: 404, code: 'VOUCHER_NOT_FOUND', message: 'Voucher not found' };
      }

      const voucher = voucherSnap.data() as GiftVoucherDocument;

      if (voucher.status !== 'unredeemed') {
        throw { status: 409, code: 'VOUCHER_ALREADY_REDEEMED', message: 'Voucher is already redeemed or revoked' };
      }

      const userRef = adminDb!.collection('users').doc(session.uid);
      const userSnap = await transaction.get(userRef);

      if (!userSnap.exists) {
        throw { status: 404, code: 'USER_NOT_FOUND', message: 'User not found' };
      }

      const userData = userSnap.data()!;
      recipientDisplayName = String(userData.displayName || userData.name || '').trim();

      if (userData.membershipTier === 'generational_vault' && voucher.tier === 'generational_vault') {
        throw { status: 409, code: 'ALREADY_LIFETIME_HOLDER', message: 'You already have a lifetime Generational Vault' };
      }

      let paidDirectorPassExpiryDate = userData.paidDirectorPassExpiryDate || null;
      if (voucher.tier === 'director') {
        const now = new Date();
        const currentExpiry = paidDirectorPassExpiryDate ? new Date(paidDirectorPassExpiryDate) : now;
        const baseDate = currentExpiry > now ? currentExpiry : now;
        baseDate.setDate(baseDate.getDate() + 31);
        paidDirectorPassExpiryDate = baseDate.toISOString();
      }

      const currentStorageUsed = userData.storageQuota?.used ?? userData.storageUsedBytes ?? 0;
      const targetQuotaGb = Math.max(userData.vaultQuotaGb || 0, voucher.vaultQuotaGb);
      const newStorageTotal = targetQuotaGb * 1024 * 1024 * 1024;

      const nowString = new Date().toISOString();

      // INVARIANT (MW-467): Always promote non-vault gift redemptions to 'director_pass' unless already 'generational_vault',
      // and stamp uid + role='Director' via merge so Navbar & /pricing always recognise gifted accounts.
      const resolvedMembershipTier =
        voucher.tier === 'generational_vault' || userData.membershipTier === 'generational_vault'
          ? 'generational_vault'
          : 'director_pass';
      const resolvedDisplayName = recipientDisplayName || voucher.recipientName || null;

      transaction.update(userRef, {
        uid: session.uid,
        role: userData.role || 'Director',
        subscriptionStatus: 'active',
        ...(resolvedDisplayName && !userData.displayName ? { displayName: resolvedDisplayName } : {}),
        directorPassStatus: 'paid_host_pass_active',
        membershipTier: resolvedMembershipTier,
        vaultQuotaGb: targetQuotaGb,
        storageQuota: {
          used: currentStorageUsed,
          total: newStorageTotal,
        },
        paidDirectorPassExpiryDate:
          resolvedMembershipTier === 'generational_vault' ? null : paidDirectorPassExpiryDate,
        giftRedeemedCode: voucher.code,
        giftGiverName: voucher.giverName,
        updatedAt: nowString,
      });

      transaction.update(voucherRef, {
        status: 'redeemed',
        redeemedByUid: session.uid,
        redeemedByEmail: session.email,
        redeemedAt: nowString,
      });

      return {
        tier: voucher.tier,
        giverName: voucher.giverName,
        vaultQuotaGb: voucher.vaultQuotaGb,
        giftMessage: voucher.giftMessage,
      } as RedemptionResult;
    });

    try {
      await upsertPrelaunchTesterForGift(adminDb, {
        email: session.email,
        name: recipientDisplayName || session.email.split('@')[0] || '',
      });
    } catch (syncErr) {
      console.warn('[GiftRedeem] Non-blocking prelaunch tester sync notice:', syncErr);
    }

    void incrementAnalyticsMetric('tester_voucher_redeemed', APP_VERSION);

    return NextResponse.json({ success: true, ...result }, { headers: CORS_HEADERS });

  } catch (error: any) {
    console.error('Error redeeming gift voucher:', error);
    if (error.status && error.code) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status, headers: CORS_HEADERS });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500, headers: CORS_HEADERS });
  }
}
