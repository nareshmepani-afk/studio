'use server';

import { setSessionCookie, deleteSession } from "@/lib/session";
import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { evaluatePrelaunchAccess } from '@/lib/prelaunch';
import { reconcileUserEntitlements } from '@/lib/giftEntitlementReconciler';

export async function createSessionAction(
  idToken: string,
  options?: { voucherCode?: string | null }
) {
  if (!adminAuth) {
    console.error("[createSessionAction] Firebase Admin SDK is not initialized.");
    return { success: false, message: "Server-side authentication is not configured." };
  }
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const access = await evaluatePrelaunchAccess({
      email: decoded.email || null,
      name: typeof decoded.name === 'string' ? decoded.name : null,
      voucherCode: options?.voucherCode || null,
      isAdminTokenClaim: decoded.isAdmin === true,
      recordIfBlocked: false,
    });

    if (!access.allowed) {
      return {
        success: false,
        code: 'PRELAUNCH_RESTRICTED' as const,
        message: access.message || 'Memory Weaver is currently in private pre-launch preview.',
      };
    }

    const expiresIn = 60 * 60 * 24 * 5 * 1000; // 5 days
    const sessionCookie = await adminAuth.createSessionCookie(idToken, { expiresIn });
    
    await setSessionCookie(sessionCookie, expiresIn);

    // INVARIANT (MW-467): Self-heal gifted/pass entitlements on session sync if an Auth trigger ever raced registration.
    try {
      await reconcileUserEntitlements(adminDb, decoded.uid, decoded.email || null);
    } catch (reconcileErr) {
      console.warn('[createSessionAction] Non-blocking entitlement reconciliation notice:', reconcileErr);
    }

    return { success: true, message: 'Session created successfully.' };

  } catch (error: any) {
    console.error('Error creating session cookie:', error);
    return { success: false, message: 'Could not create session: ' + error.message };
  }
}

export async function deleteSessionAction() {
    await deleteSession();
    return { success: true, message: "Session deleted successfully." };
}
