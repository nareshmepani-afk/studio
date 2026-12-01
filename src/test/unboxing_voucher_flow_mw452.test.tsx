import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, fireEvent, waitFor, act } from '@testing-library/react';
import { NextRequest } from 'next/server';

const mockPush = vi.fn();
const mockRefresh = vi.fn();
let mockSearchParamsString = '';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
    refresh: mockRefresh,
    back: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(mockSearchParamsString),
  usePathname: () => '/',
}));

const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    success: (...args: any[]) => mockToastSuccess(...args),
    error: (...args: any[]) => mockToastError(...args),
  },
}));

const mockFirestoreDocs = new Map<string, Record<string, any>>();
const mockSetDocAdmin = vi.fn(async (docPath: string, data: any) => {
  mockFirestoreDocs.set(docPath, data);
});

vi.mock('@/lib/firebase-admin', () => ({
  adminDb: {
    collection: (colName: string) => ({
      doc: (docId: string) => ({
        get: async () => {
          const key = `${colName}/${docId}`;
          const exists = mockFirestoreDocs.has(key);
          return {
            exists,
            data: () => mockFirestoreDocs.get(key),
          };
        },
        set: async (data: any, opts?: any) => {
          const key = `${colName}/${docId}`;
          if (opts?.merge && mockFirestoreDocs.has(key)) {
            mockFirestoreDocs.set(key, { ...mockFirestoreDocs.get(key), ...data });
          } else {
            await mockSetDocAdmin(key, data);
          }
        },
      }),
    }),
  },
  adminAuth: {
    getUserByEmail: vi.fn().mockRejectedValue(new Error('not-found')),
  },
}));

const mockUpsertPrelaunchTesterForGift = vi.fn().mockResolvedValue(undefined);
vi.mock('@/lib/prelaunch', async () => {
  const actual = await vi.importActual<typeof import('@/lib/prelaunch')>('@/lib/prelaunch');
  return {
    ...actual,
    upsertPrelaunchTesterForGift: (...args: any[]) => mockUpsertPrelaunchTesterForGift(...args),
  };
});

vi.mock('@/lib/session', () => ({
  getSession: vi.fn().mockResolvedValue({ email: 'founder@memoryweaver.studio', uid: 'admin_1' }),
  verifyAdminWhitelist: vi.fn().mockResolvedValue({ isValid: true }),
}));

vi.mock('@/lib/voucherTokens', async () => {
  const actual = await vi.importActual<typeof import('@/lib/voucherTokens')>('@/lib/voucherTokens');
  return {
    ...actual,
    checkCodeExists: vi.fn().mockResolvedValue(false),
  };
});

vi.mock('@/hooks/useRecaptcha', () => ({
  useRecaptcha: () => ({
    executeAction: vi.fn().mockResolvedValue('mock-recaptcha-token'),
  }),
}));

vi.mock('@/actions/authActions', () => ({
  validateAuthAttempt: vi.fn().mockResolvedValue({ success: true }),
  createSessionAction: vi.fn().mockResolvedValue({ success: true }),
  clearSessionAction: vi.fn().mockResolvedValue(undefined),
  joinPrelaunchListAction: vi.fn().mockResolvedValue({ success: true, message: 'Joined' }),
}));

vi.mock('@/actions/emailActions', () => ({
  sendWelcomeEmailAction: vi.fn().mockResolvedValue({ success: true }),
}));

vi.mock('@/actions/aiWeaver', () => ({
  checkAndPolishGrammar: vi.fn().mockResolvedValue('Polished message'),
}));

vi.mock('@/actions/createSessionAction', () => ({
  createSessionAction: vi.fn().mockResolvedValue({ success: true }),
  clearSessionAction: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/lib/audio/unboxingAudio', () => ({
  playWaxSealFractureSound: vi.fn(),
  playSolfeggioHarmonicChime: vi.fn(),
  unboxingAudio: { resumeAudioContext: vi.fn().mockResolvedValue(undefined) },
}));

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: vi.fn((_auth, cb) => {
    cb(null);
    return () => {};
  }),
  onIdTokenChanged: vi.fn((_auth, cb) => {
    cb(null);
    return () => {};
  }),
  signInWithEmailAndPassword: vi.fn().mockResolvedValue({
    user: {
      uid: 'uid_recipient_1',
      email: 'mum@family.com',
      getIdToken: vi.fn().mockResolvedValue('id-token-login'),
    },
  }),
  createUserWithEmailAndPassword: vi.fn().mockResolvedValue({
    user: {
      uid: 'uid_recipient_2',
      email: 'mum@family.com',
      getIdToken: vi.fn().mockResolvedValue('id-token-register'),
    },
  }),
  updateProfile: vi.fn().mockResolvedValue(undefined),
  signOut: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('firebase/firestore', () => ({
  doc: vi.fn(() => ({})),
  setDoc: vi.fn().mockResolvedValue(undefined),
  onSnapshot: vi.fn(() => () => {}),
  serverTimestamp: vi.fn(() => 'mock-ts'),
}));

vi.mock('@/lib/firebase', () => ({
  auth: {},
  db: {},
}));

describe('MW-452: 5-Item Unboxing & Voucher Pre-Population Flow', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    mockFirestoreDocs.clear();
    mockSearchParamsString = '';
    process.env.STAGING_ACCESS_PASSCODE = 'TEST-PASS-0000';
  });

  afterEach(() => {
    vi.useRealTimers();
    global.fetch = originalFetch;
  });

  it('Decision 1/4: pre-populates MW-VAULT-... on /staging-lock and accepts valid unredeemed gift_vouchers/{CODE} in staging-unlock', async () => {
    mockSearchParamsString = 'from=%2Funboxing%2FMW-VAULT-TEST-0001';
    const StagingLockContent = (await import('@/components/auth/StagingLockContent')).default;

    const { getByTestId } = render(React.createElement(StagingLockContent));
    const input = getByTestId('STAGING_LOCK_PASSCODE_INPUT') as HTMLInputElement;
    expect(input.value).toBe('MW-VAULT-TEST-0001');
    expect(input.type).toBe('text');
    expect(getByTestId('STAGING_LOCK_VOUCHER_PREFILL_BADGE').textContent).toContain('MW-VAULT-TEST-0001');

    // Seed unredeemed voucher in Firestore
    mockFirestoreDocs.set('gift_vouchers/MW-VAULT-TEST-0001', {
      code: 'MW-VAULT-TEST-0001',
      status: 'unredeemed',
      tier: 'generational_vault',
    });

    const { POST: stagingUnlockPost, resetStagingUnlockRateLimitForTests } = await import(
      '@/app/api/auth/staging-unlock/route'
    );
    resetStagingUnlockRateLimitForTests();

    const unlockReq = new NextRequest('https://dev.memoryweaver.studio/api/auth/staging-unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'MW-VAULT-TEST-0001' }),
    });
    const unlockRes = await stagingUnlockPost(unlockReq);
    expect(unlockRes.status).toBe(200);
    expect((await unlockRes.json()).success).toBe(true);

    // Redeemed vouchers must NOT unlock /staging-lock
    mockFirestoreDocs.set('gift_vouchers/MW-VAULT-USED-CODE', {
      code: 'MW-VAULT-USED-CODE',
      status: 'redeemed',
      tier: 'generational_vault',
    });
    const usedReq = new NextRequest('https://dev.memoryweaver.studio/api/auth/staging-unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'MW-VAULT-USED-CODE' }),
    });
    const usedRes = await stagingUnlockPost(usedReq);
    expect(usedRes.status).toBe(401);
  });

  it('Decision 2/4: UnboxingCeremonyStage routes unauthenticated Claim clicks to /register with redirect, name & email hints', async () => {
    const UnboxingCeremonyStage = (await import('@/components/gifting/UnboxingCeremonyStage')).default;

    const { getByRole, getByText } = render(
      React.createElement(UnboxingCeremonyStage, {
        code: 'MW-VAULT-TEST-0001',
        voucher: {
          code: 'MW-VAULT-TEST-0001',
          tier: 'generational_vault',
          status: 'unredeemed',
          giverName: 'Naresh',
          recipientName: 'Grandma Savita',
          recipientEmail: 'savita@family.com',
          giftMessage: 'For our family archive.',
          unboxingLanguage: 'en',
        },
      })
    );

    const sealBtn = getByRole('button', { name: /Crack wax seal to open unboxing ceremony/i });
    fireEvent.click(sealBtn);

    const claimBtn = await waitFor(() => getByText(/Step Onto Your Soundstage/i), {
      timeout: 3500,
    });
    fireEvent.click(claimBtn);

    expect(mockPush).toHaveBeenCalledTimes(1);
    const pushedUrl = mockPush.mock.calls[0][0] as string;
    expect(pushedUrl.startsWith('/register?')).toBe(true);
    expect(pushedUrl).toContain('redirect=%2Funboxing%2FMW-VAULT-TEST-0001');
    expect(pushedUrl).toContain('name=Grandma+Savita');
    expect(pushedUrl).toContain('email=savita%40family.com');
  });

  it('Decision 3/4: /api/gift/verify returns recipientEmail and RegisterContent + LoginForm pre-fill editable fields & render Claiming badge', async () => {
    mockFirestoreDocs.set('gift_vouchers/MW-VAULT-TEST-0001', {
      code: 'MW-VAULT-TEST-0001',
      tier: 'generational_vault',
      giverName: 'Naresh',
      recipientName: 'Grandma Savita',
      recipientEmail: 'savita@family.com',
      giftMessage: 'Happy Birthday!',
      status: 'unredeemed',
      unboxingLanguage: 'en',
    });

    const { POST: verifyPost } = await import('@/app/api/gift/verify/route');
    const verifyReq = new NextRequest('https://dev.memoryweaver.studio/api/gift/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'MW-VAULT-TEST-0001' }),
    });
    const verifyRes = await verifyPost(verifyReq);
    const verifyData = await verifyRes.json();
    expect(verifyData.valid).toBe(true);
    expect(verifyData.recipientName).toBe('Grandma Savita');
    expect(verifyData.recipientEmail).toBe('savita@family.com');

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => verifyData,
    }) as any;

    mockSearchParamsString = 'redirect=%2Funboxing%2FMW-VAULT-TEST-0001';
    const RegisterContent = (await import('@/app/register/RegisterContent')).default;
    const regView = render(React.createElement(RegisterContent));

    await waitFor(() => {
      expect((regView.container.querySelector('#name') as HTMLInputElement)?.value).toBe('Grandma Savita');
      expect((regView.container.querySelector('#email') as HTMLInputElement)?.value).toBe('savita@family.com');
    });

    expect(regView.getByTestId('AUTH_CLAIMING_VOUCHER_BADGE').textContent).toContain('MW-VAULT-TEST-0001');
    const toLoginLink = regView.getByTestId('VOUCHER_TO_LOGIN_LINK') as HTMLAnchorElement;
    expect(toLoginLink.getAttribute('href')).toContain('/login?redirect=%2Funboxing%2FMW-VAULT-TEST-0001');

    // Editable check: recipient can freely change their email
    const emailInput = regView.container.querySelector('#email') as HTMLInputElement;
    fireEvent.change(emailInput, { target: { value: 'personal@savita.org' } });
    expect(emailInput.value).toBe('personal@savita.org');
    regView.unmount();

    // LoginForm also pre-fills email & renders Claiming badge
    const LoginForm = (await import('@/components/auth/LoginForm')).default;
    const loginView = render(React.createElement(LoginForm));
    await waitFor(() => {
      expect((loginView.container.querySelector('#email') as HTMLInputElement)?.value).toBe('savita@family.com');
    });
    expect(loginView.getByTestId('AUTH_CLAIMING_VOUCHER_BADGE').textContent).toContain('MW-VAULT-TEST-0001');
    loginView.unmount();
  });

  it('Decision 4/4: useAuth auto-redeems /api/gift/redeem after registration & login and routes directly to /studio?claimed=heirloom', async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        tier: 'generational_vault',
        giverName: 'Naresh',
        vaultQuotaGb: 100,
      }),
    });
    global.fetch = fetchSpy as any;

    const { AuthProvider, useAuth } = await import('@/hooks/useAuth');

    let authApi: ReturnType<typeof useAuth> | null = null;
    function Harness() {
      authApi = useAuth();
      return null;
    }

    render(React.createElement(AuthProvider, null, React.createElement(Harness)));

    await act(async () => {
      await authApi!.register('Savita', 'savita@family.com', 'secret123', '/unboxing/MW-VAULT-TEST-0001');
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/gift/redeem',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ code: 'MW-VAULT-TEST-0001' }),
      })
    );
    expect(mockPush).toHaveBeenCalledWith('/studio?claimed=heirloom');
    expect(mockToastSuccess).toHaveBeenCalledWith(
      expect.stringContaining('Heirloom Vault Activated'),
      expect.any(Object)
    );

    mockPush.mockClear();
    fetchSpy.mockClear();

    await act(async () => {
      await authApi!.login('savita@family.com', 'secret123', '/unboxing/MW-VAULT-TEST-0001');
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/gift/redeem',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ code: 'MW-VAULT-TEST-0001' }),
      })
    );
    expect(mockPush).toHaveBeenCalledWith('/studio?claimed=heirloom');
  });

  it('Item 5: VoucherMintingConsole renders Recipient Email input and /api/gift/create upserts prelaunch tester access', async () => {
    const { VoucherMintingConsole } = await import('@/components/admin/VoucherMintingConsole');
    const view = render(React.createElement(VoucherMintingConsole));
    const emailInput = view.getByTestId('VOUCHER_RECIPIENT_EMAIL_INPUT') as HTMLInputElement;
    expect(emailInput.type).toBe('email');
    fireEvent.change(emailInput, { target: { value: 'Mum@Family.com' } });
    expect(emailInput.value).toBe('Mum@Family.com');
    view.unmount();

    const { POST: createGiftPost } = await import('@/app/api/gift/create/route');
    const createReq = new NextRequest('https://dev.memoryweaver.studio/api/gift/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tier: 'generational_vault',
        giverUid: 'admin_founder',
        giverName: 'Memory Weaver Founder',
        giverEmail: 'founder@memoryweaver.studio',
        giftMessage: 'Welcome!',
        recipientName: 'Mum',
        recipientEmail: 'Mum@Family.com',
        deliveryMode: 'instant_link',
        unboxingLanguage: 'en',
        vanityCode: 'MW-MUM-TEST',
      }),
    });

    const res = await createGiftPost(createReq);
    expect(res.status).toBe(200);
    const savedVoucher = mockFirestoreDocs.get('gift_vouchers/MW-MUM-TEST');
    expect(savedVoucher?.recipientEmail).toBe('mum@family.com');
    expect(mockUpsertPrelaunchTesterForGift).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        email: 'mum@family.com',
        name: 'Mum',
      })
    );
  });
});
