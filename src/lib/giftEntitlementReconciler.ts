import type { Firestore } from 'firebase-admin/firestore';
import type { GiftVoucherDocument } from '@/types/gift';

const FIVE_GB_BYTES = 5 * 1024 * 1024 * 1024;
const ONE_GB_BYTES = 1024 * 1024 * 1024;

export interface ReconcileUserEntitlementsResult {
  reconciled: boolean;
  reason?: 'redeemed_voucher_restored' | 'legacy_host_pass_backfilled';
  membershipTier?: string;
  directorPassStatus?: string;
}

/**
 * INVARIANT (MW-467): Self-healing server-side reconciliation for gifted & newly registered accounts.
 * If an older/concurrent Cloud Function overwrite stripped `membershipTier`, `directorPassStatus`, `role`,
 * or `giftRedeemedCode` after `/api/gift/redeem` committed `gift_vouchers/{CODE}.redeemedByUid = uid`,
 * this restores the user's authoritative entitlements on `users/{uid}` idempotently.
 */
export async function reconcileUserEntitlements(
  db: Firestore | null | undefined,
  uid: string,
  email?: string | null
): Promise<ReconcileUserEntitlementsResult> {
  if (!db || !uid) {
    return { reconciled: false };
  }

  const userRef = db.collection('users').doc(uid);
  const userSnap = await userRef.get();
  const userData = userSnap.exists ? (userSnap.data() || {}) : {};

  // Fast path: user already holds complete Generational Vault + paid pass + Director role + gift metadata (or non-gifted complete profile)
  const hasCompletePaidVault =
    userData.membershipTier === 'generational_vault' &&
    userData.directorPassStatus === 'paid_host_pass_active' &&
    Boolean(userData.role) &&
    Number(userData.vaultQuotaGb || 0) >= 100;

  if (hasCompletePaidVault) {
    return {
      reconciled: false,
      membershipTier: userData.membershipTier,
      directorPassStatus: userData.directorPassStatus,
    };
  }

  // Check if this user has redeemed any gift voucher whose entitlements were stripped or incomplete
  const needsVoucherCheck =
    !userData.giftRedeemedCode ||
    userData.directorPassStatus !== 'paid_host_pass_active' ||
    !userData.membershipTier ||
    !userData.role;

  if (needsVoucherCheck) {
    const voucherQuerySnap = await db
      .collection('gift_vouchers')
      .where('redeemedByUid', '==', uid)
      .limit(5)
      .get();

    const redeemedVouchers = voucherQuerySnap.docs
      .map((d) => ({ ...(d.data() as GiftVoucherDocument), code: d.id }))
      .filter((v) => v.status === 'redeemed');

    if (redeemedVouchers.length > 0) {
      const vaultVoucher = redeemedVouchers.find((v) => v.tier === 'generational_vault');
      const primaryVoucher = vaultVoucher || redeemedVouchers[0];
      const targetTier = vaultVoucher || userData.membershipTier === 'generational_vault'
        ? 'generational_vault'
        : 'director_pass';
      const maxVoucherGb = Math.max(
        ...redeemedVouchers.map((v) => Number(v.vaultQuotaGb || (v.tier === 'generational_vault' ? 100 : 15)))
      );
      const targetQuotaGb = Math.max(Number(userData.vaultQuotaGb || 0), maxVoucherGb);
      const targetStorageTotal = Math.max(
        Number(userData.storageQuota?.total || 0),
        targetQuotaGb * ONE_GB_BYTES
      );
      const currentStorageUsed = Number(userData.storageQuota?.used ?? userData.storageUsedBytes ?? 0);

      let paidExpiry = userData.paidDirectorPassExpiryDate ?? null;
      if (targetTier !== 'generational_vault' && !paidExpiry) {
        const base = primaryVoucher.redeemedAt ? new Date(primaryVoucher.redeemedAt) : new Date();
        base.setDate(base.getDate() + 31);
        paidExpiry = base.toISOString();
      }

      const patch: Record<string, unknown> = {
        uid,
        ...(email && !userData.email ? { email } : {}),
        role: userData.role || 'Director',
        subscriptionStatus: 'active',
        directorPassStatus: 'paid_host_pass_active',
        membershipTier: targetTier,
        vaultQuotaGb: targetQuotaGb,
        storageQuota: {
          used: currentStorageUsed,
          total: targetStorageTotal,
        },
        paidDirectorPassExpiryDate: targetTier === 'generational_vault' ? null : paidExpiry,
        giftRedeemedCode: userData.giftRedeemedCode || primaryVoucher.code,
        giftGiverName: userData.giftGiverName || primaryVoucher.giverName || 'Memory Weaver',
        updatedAt: new Date().toISOString(),
      };

      const recipientName = String(userData.displayName || userData.name || primaryVoucher.recipientName || '').trim();
      if (recipientName && !userData.displayName) {
        patch.displayName = recipientName;
      }

      await userRef.set(patch, { merge: true });
      return {
        reconciled: true,
        reason: 'redeemed_voucher_restored',
        membershipTier: targetTier,
        directorPassStatus: 'paid_host_pass_active',
      };
    }
  }

  // Backfill legacy `hostPassStatus`-only profiles created by older `createUserProfile` trigger
  if (
    userSnap.exists &&
    (!userData.directorPassStatus || !userData.role) &&
    (userData.hostPassStatus === 'free_host_pass_active' || userData.hostPassStatus === 'paid_host_pass_active')
  ) {
    const mappedPassStatus =
      userData.hostPassStatus === 'paid_host_pass_active'
        ? 'paid_host_pass_active'
        : 'free_host_pass_active';
    const currentTotal = Number(userData.storageQuota?.total || 0);
    const currentUsed = Number(userData.storageQuota?.used ?? userData.storageUsedBytes ?? 0);

    await userRef.set(
      {
        uid,
        ...(email && !userData.email ? { email } : {}),
        role: userData.role || 'Director',
        subscriptionStatus: userData.subscriptionStatus || 'trial',
        directorPassStatus: mappedPassStatus,
        ...(userData.freeHostPassActivatedDate && !userData.freeDirectorPassActivatedDate
          ? { freeDirectorPassActivatedDate: userData.freeHostPassActivatedDate }
          : {}),
        storageQuota: {
          used: currentUsed,
          total: Math.max(currentTotal, FIVE_GB_BYTES),
        },
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    return {
      reconciled: true,
      reason: 'legacy_host_pass_backfilled',
      membershipTier: userData.membershipTier,
      directorPassStatus: mappedPassStatus,
    };
  }

  return {
    reconciled: false,
    membershipTier: userData.membershipTier,
    directorPassStatus: userData.directorPassStatus,
  };
}
