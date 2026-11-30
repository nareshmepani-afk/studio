import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FiresideAuthHeader } from '@/components/fireside/FiresideAuthHeader';

let mockUser: { uid: string; email: string | null; isAnonymous: boolean } | null = null;
const mockLogout = vi.fn().mockResolvedValue(undefined);

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: mockUser,
    loading: false,
    logout: mockLogout,
  }),
}));

describe('MW-249: FiresideAuthHeader & Desktop Soundstage Ingress Suite', () => {
  beforeEach(() => {
    mockUser = null;
    mockLogout.mockClear();
  });

  it('renders workspace-isolated Fireside back button that invokes onBack instead of linking out to /studio', () => {
    const onBackSpy = vi.fn();
    render(<FiresideAuthHeader onBack={onBackSpy} />);

    const backBtn = screen.getByTestId('HS_FIRESIDE_HEADER_NAV_DESKTOP_BTN');
    expect(backBtn).toBeInTheDocument();
    expect(backBtn.tagName).toBe('BUTTON');
    expect(backBtn).not.toHaveAttribute('href');
    expect(backBtn).toHaveTextContent(/Chapters/i);
    fireEvent.click(backBtn);
    expect(onBackSpy).toHaveBeenCalledTimes(1);
  });

  it('renders unambiguous "Dev Staging" environment badge on staging project (memory-weaver-dev)', () => {
    const originalProjectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = 'memory-weaver-dev';
    try {
      render(<FiresideAuthHeader />);

      const devStagingBadge = screen.getByTitle(/Deployment Environment: Dev Staging/i);
      expect(devStagingBadge).toBeInTheDocument();
      expect(devStagingBadge).toHaveTextContent(/Dev Staging/i);
    } finally {
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = originalProjectId;
    }
  });

  it('renders commit SHA in Dev Staging badge when NEXT_PUBLIC_COMMIT_SHA is present on staging', () => {
    const originalSha = process.env.NEXT_PUBLIC_COMMIT_SHA;
    const originalProjectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = 'memory-weaver-dev';
    process.env.NEXT_PUBLIC_COMMIT_SHA = 'acc26b20';

    try {
      render(<FiresideAuthHeader />);
      const devStagingBadge = screen.getByTitle(/Deployment Environment: Dev Staging \(acc26b2\)/i);
      expect(devStagingBadge).toBeInTheDocument();
      expect(devStagingBadge).toHaveTextContent(/Dev Staging • acc26b2/i);
    } finally {
      process.env.NEXT_PUBLIC_COMMIT_SHA = originalSha;
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = originalProjectId;
    }
  });

  it('P0 GUARD (RC1.1): never renders Dev Staging badge on production project (memory-weaver-8rk9t) or production hostname', () => {
    const originalProjectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = 'memory-weaver-8rk9t';

    try {
      render(<FiresideAuthHeader />);
      expect(screen.queryByTestId('HS_FIRESIDE_HEADER_STAGING_BADGE')).not.toBeInTheDocument();
      expect(screen.queryByText(/Dev Staging/i)).not.toBeInTheDocument();
    } finally {
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = originalProjectId;
    }
  });

  it('renders dynamic production stage context pill (HS_FIRESIDE_HEADER_ACT_BADGE — MW-88-T8)', () => {
    const { unmount } = render(<FiresideAuthHeader />);

    const stageContextPill = screen.getByTestId('HS_FIRESIDE_HEADER_ACT_BADGE');
    expect(stageContextPill).toBeInTheDocument();
    expect(stageContextPill).toHaveTextContent('🎬 ACT I: SCRIPTORIUM');
    unmount();

    render(<FiresideAuthHeader activeStage={2} />);
    expect(screen.getByTestId('HS_FIRESIDE_HEADER_ACT_BADGE')).toHaveTextContent('✨ ACT II: THE WEAVE');
  });

  it('renders curriculum part title when activePartTitle is provided', () => {
    render(<FiresideAuthHeader activePartTitle="Part 1: Roots & Early Childhood" />);

    const partBadge = screen.getByTitle('Curriculum Alignment: Part 1: Roots & Early Childhood');
    expect(partBadge).toBeInTheDocument();
    expect(partBadge).toHaveTextContent('Part 1');
  });

  it('displays guest session status with link to sign in when unauthenticated', () => {
    mockUser = null;
    render(<FiresideAuthHeader />);

    expect(screen.getByText(/Guest Session/i)).toBeInTheDocument();
    expect(screen.getByText('Sign In')).toBeInTheDocument();
  });

  it('displays authenticated user email, Generational Vault status, and discreet Sign Out button when signed in', () => {
    mockUser = {
      uid: 'user_12345',
      email: 'storyteller@family.org',
      isAnonymous: false,
    };
    render(<FiresideAuthHeader />);

    expect(screen.getByText('storyteller@family.org')).toBeInTheDocument();
    expect(screen.getByText(/Generational Vault/i)).toBeInTheDocument();

    const signOutBtn = screen.getByRole('button', { name: /sign out/i });
    expect(signOutBtn).toBeInTheDocument();

    fireEvent.click(signOutBtn);
    expect(mockLogout).toHaveBeenCalledTimes(1);
    expect(mockLogout).toHaveBeenCalledWith(false);
  });
});
