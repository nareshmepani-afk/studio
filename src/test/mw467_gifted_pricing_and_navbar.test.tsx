import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';

const mockUsePathname = vi.fn();
const mockUseAuth = vi.fn();

vi.mock('next/navigation', () => ({
  usePathname: () => mockUsePathname(),
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

vi.mock('@/hooks/useLanguage', () => ({
  useLanguage: () => ({
    mode: 'en',
    setMode: vi.fn(),
    language: 'en',
    setLanguage: vi.fn(),
    t: (key: string) => key,
  }),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

import { Navbar } from '@/components/layout/Navbar';
import { PricingContent, resolvePricingAccountState } from '@/app/pricing/PricingContent';
import { reconcileUserEntitlements } from '@/lib/giftEntitlementReconciler';

describe('regression MW-467 — Gifted user entitlements, Memory Studio Navbar, and /pricing Active Plan highlighting', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.IntersectionObserver = class IntersectionObserver {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    } as any;
    global.ResizeObserver = class ResizeObserver {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    } as any;
  });

  it('regression MW-467: Cloud Function createUserProfile uses db.runTransaction + merge and 5 GB standard quota so /api/gift/redeem fields are never wiped', () => {
    const fnSrc = fs.readFileSync(path.resolve(process.cwd(), 'functions/src/index.ts'), 'utf8');
    const constSrc = fs.readFileSync(path.resolve(process.cwd(), 'functions/src/constants.ts'), 'utf8');

    expect(fnSrc).toContain('db.runTransaction');
    expect(fnSrc).toContain('existingSnap.exists');
    expect(fnSrc).toContain('{ merge: true }');
    expect(fnSrc).not.toContain('.doc(user.uid).set(userProfile);');
    expect(constSrc).toContain('5 * 1024 * 1024 * 1024');
  });

  it('regression MW-467: reconcileUserEntitlements self-heals a users/{uid} document wiped by legacy createUserProfile after gift redemption', async () => {
    const store: Record<string, any> = {
      'users/xcQUsouQqlalWg7wLmM51Q7dHNt2': {
        id: 'xcQUsouQqlalWg7wLmM51Q7dHNt2',
        email: 'nareshmepani+dad-20261205-1541@hotmail.com',
        name: null,
        createdAt: '2026-12-05T15:42:29.037Z',
        hostPassStatus: 'free_host_pass_active',
        sharedAccessStatus: 'no_pass_initiated',
        storageUsedBytes: 0,
        storageQuota: { total: 52428800, used: 0 },
      },
    };

    const redeemedVoucher = {
      id: 'MW-VAULT-V9H4-BY25',
      data: () => ({
        code: 'MW-VAULT-V9H4-BY25',
        tier: 'generational_vault',
        vaultQuotaGb: 100,
        giverName: 'Memory Weaver Founder',
        recipientName: 'Dad',
        recipientEmail: 'nareshmepani+dad-20261205-1541@hotmail.com',
        redeemedByUid: 'xcQUsouQqlalWg7wLmM51Q7dHNt2',
        status: 'redeemed',
      }),
    };

    const fakeDb: any = {
      collection: (colName: string) => {
        if (colName === 'users') {
          return {
            doc: (docId: string) => ({
              get: async () => ({
                exists: Boolean(store[`users/${docId}`]),
                data: () => store[`users/${docId}`],
              }),
              set: async (patch: Record<string, unknown>, opts?: { merge?: boolean }) => {
                store[`users/${docId}`] = opts?.merge
                  ? { ...(store[`users/${docId}`] || {}), ...patch }
                  : patch;
              },
            }),
          };
        }
        if (colName === 'gift_vouchers') {
          return {
            where: () => ({
              limit: () => ({
                get: async () => ({
                  docs: [redeemedVoucher],
                }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected collection ${colName}`);
      },
    };

    const result = await reconcileUserEntitlements(
      fakeDb,
      'xcQUsouQqlalWg7wLmM51Q7dHNt2',
      'nareshmepani+dad-20261205-1541@hotmail.com'
    );

    expect(result.reconciled).toBe(true);
    expect(result.reason).toBe('redeemed_voucher_restored');

    const healed = store['users/xcQUsouQqlalWg7wLmM51Q7dHNt2'];
    expect(healed.membershipTier).toBe('generational_vault');
    expect(healed.directorPassStatus).toBe('paid_host_pass_active');
    expect(healed.role).toBe('Director');
    expect(healed.vaultQuotaGb).toBe(100);
    expect(healed.storageQuota.total).toBe(100 * 1024 * 1024 * 1024);
    expect(healed.giftRedeemedCode).toBe('MW-VAULT-V9H4-BY25');
    expect(healed.giftGiverName).toBe('Memory Weaver Founder');
    expect(healed.displayName).toBe('Dad');
  });

  it('regression MW-467: Navbar renders Memory Studio as an active <a href="/studio"> link (never greyed-out opacity-30) for gifted and legacy hostPassStatus users', () => {
    mockUsePathname.mockReturnValue('/pricing');
    mockUseAuth.mockReturnValue({
      user: {
        uid: 'xcQUsouQqlalWg7wLmM51Q7dHNt2',
        email: 'nareshmepani+dad-20261205-1541@hotmail.com',
        membershipTier: 'generational_vault',
        giftRedeemedCode: 'MW-VAULT-V9H4-BY25',
      },
      loading: false,
      logout: vi.fn(),
    });

    const { unmount } = render(<Navbar />);
    const studioNav = document.querySelector('[data-hotspot-id="HS_NAV_MEMORY_STUDIO"]');
    expect(studioNav).not.toBeNull();
    expect(studioNav?.tagName).toBe('A');
    expect(studioNav?.getAttribute('href')).toBe('/studio');
    expect(studioNav?.className).not.toContain('opacity-30');
    expect(studioNav?.className).not.toContain('grayscale');
    unmount();

    // Also verify resilience if a legacy profile only carries hostPassStatus
    mockUseAuth.mockReturnValue({
      user: {
        uid: 'legacy_uid',
        email: 'legacy@example.com',
        hostPassStatus: 'free_host_pass_active',
      },
      loading: false,
      logout: vi.fn(),
    });
    render(<Navbar />);
    const legacyStudioNav = document.querySelector('[data-hotspot-id="HS_NAV_MEMORY_STUDIO"]');
    expect(legacyStudioNav?.tagName).toBe('A');
    expect(legacyStudioNav?.getAttribute('href')).toBe('/studio');
    expect(legacyStudioNav?.className).not.toContain('opacity-30');
  });

  it('regression MW-467: /pricing highlights Gifted Generational Vault with banner, Gifted • Active Plan badge, and Enter Studio CTA without Start Here overlap', () => {
    mockUsePathname.mockReturnValue('/pricing');
    mockUseAuth.mockReturnValue({
      user: {
        uid: 'xcQUsouQqlalWg7wLmM51Q7dHNt2',
        email: 'nareshmepani+dad-20261205-1541@hotmail.com',
        membershipTier: 'generational_vault',
        directorPassStatus: 'paid_host_pass_active',
        giftRedeemedCode: 'MW-VAULT-V9H4-BY25',
        giftGiverName: 'Memory Weaver Founder',
        vaultQuotaGb: 100,
      },
      loading: false,
      logout: vi.fn(),
    });

    render(<PricingContent />);

    const banner = screen.getByTestId('pricing-active-plan-banner');
    expect(banner.textContent).toContain('Gifted Plan Active');
    expect(banner.textContent).toContain('You have been gifted the Generational Vault (100 GB Cloud Vault)');
    expect(banner.textContent).toContain('Commissioned by Memory Weaver Founder');
    expect(banner.textContent).toContain('MW-VAULT-V9H4-BY25');

    const vaultBadge = screen.getByTestId('active-plan-badge-generational_vault');
    expect(vaultBadge.textContent).toContain('Gifted • Active Plan');

    const vaultCard = screen.getByTestId('pricing-tier-card-generational_vault');
    expect(vaultCard.className).toContain('border-emerald-500/70');
    expect(within(vaultCard).getByRole('link', { name: /gifted plan — enter studio/i }).getAttribute('href')).toBe('/studio');
    expect(within(vaultCard).queryByText(/claim lifetime vault/i)).toBeNull();

    // 6-Month pass does not compete with "Start Here" when user already has an active gifted plan
    expect(screen.queryByText('Start Here')).toBeNull();

    // 31-Day pass indicates it is already included in the Lifetime Vault
    const directorCard = screen.getByTestId('pricing-tier-card-director');
    expect(within(directorCard).getByRole('link', { name: /included in your vault/i }).getAttribute('href')).toBe('/studio');
  });

  it('regression MW-467: resolvePricingAccountState maps director_pass, director_monthly, and free_host_pass_active onto canonical /pricing card IDs', () => {
    const giftedDirector = resolvePricingAccountState({
      membershipTier: 'director_pass',
      directorPassStatus: 'paid_host_pass_active',
      giftRedeemedCode: 'MW-PASS-1234-5678',
      giftGiverName: 'Alice',
      vaultQuotaGb: 15,
    });
    expect(giftedDirector.activeTierId).toBe('director');
    expect(giftedDirector.activeTierName).toBe('31-Day Director Pass');
    expect(giftedDirector.isGifted).toBe(true);

    const complimentary = resolvePricingAccountState({
      directorPassStatus: 'free_host_pass_active',
    });
    expect(complimentary.activeTierId).toBe('complimentary');
    expect(complimentary.activeTierName).toBe('6-Month Director Host Pass');
    expect(complimentary.isGifted).toBe(false);
  });
});
