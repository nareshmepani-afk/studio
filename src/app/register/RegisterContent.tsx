"use client";

import { useState, type FormEvent, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import Link from 'next/link';
import { Film, Info, Loader2, UserPlus, Mail, Lock, CheckCircle2, Sparkles } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Navbar } from '@/components/layout/Navbar';
import { toast } from 'sonner';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { CinematicBackground } from '@/components/ui/CinematicBackground';
import { usePrimaryFocus } from '@/hooks/studio/usePrimaryFocus';
import { motion, AnimatePresence } from 'framer-motion';
import { useRecaptcha } from '@/hooks/useRecaptcha';
import { firebaseConfig } from '@/lib/config-schema';
import { validateAuthAttempt } from '@/actions/authActions';
import { extractUnboxingVoucherCode } from '@/lib/prelaunch-shared';

export default function RegisterContent() {
  const searchParams = useSearchParams();
  const redirect = searchParams.get('redirect') || searchParams.get('redirectTo') || '';
  const voucherCode = extractUnboxingVoucherCode(redirect);
  const initialName = searchParams.get('name') || '';
  const initialEmail = searchParams.get('email') || '';

  const [name, setName] = useState(() => initialName);
  const [email, setEmail] = useState(() => initialEmail);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [voucherTierLabel, setVoucherTierLabel] = useState<string | null>(null);
  const nameTouchedRef = useRef(false);
  const emailTouchedRef = useRef(false);
  const { register, loading: authLoading } = useAuth();

  const isStagingBypassAllowed = typeof window !== 'undefined' && (
    window.location.hostname === 'dev.memoryweaver.studio' ||
    window.location.hostname.includes('memory-weaver-dev') ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1'
  );

  const { executeAction } = useRecaptcha(
    isStagingBypassAllowed ? undefined : firebaseConfig.recaptchaSiteKey
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasMounted, setHasMounted] = useState(false);
  const [waitlistStatus, setWaitlistStatus] = useState<{
    email: string;
    message: string;
    alreadyListed?: boolean;
  } | null>(null);
  
  // THE INVISIBLE GUIDE: Focus the primary input for Registration on desktop pointers only
  const isDesktopPointer = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: fine)').matches : false;
  const nameRef = usePrimaryFocus(isDesktopPointer);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  // Decision 3/4: Fetch voucher details to pre-fill editable Name & Email when arriving with /unboxing/MW-...
  useEffect(() => {
    if (!voucherCode) return;
    let cancelled = false;

    (async () => {
      try {
        const res = await fetch('/api/gift/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: voucherCode }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || !data?.valid) return;

        if (data.tier === 'generational_vault') {
          setVoucherTierLabel('Generational Heirloom Vault');
        } else if (data.tier === 'director') {
          setVoucherTierLabel("Milestone Director's Edition");
        }

        if (data.recipientName && !nameTouchedRef.current) {
          setName((prev) => prev || data.recipientName);
        }
        if (data.recipientEmail && !emailTouchedRef.current) {
          setEmail((prev) => prev || data.recipientEmail);
        }
      } catch {
        // Non-blocking lookup; manual entry always works
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [voucherCode]);

  const loginSwitchHref = (() => {
    if (!redirect) return '/login';
    const params = new URLSearchParams();
    params.set('redirect', redirect);
    if (name.trim()) params.set('name', name.trim());
    if (email.trim()) params.set('email', email.trim());
    return `/login?${params.toString()}`;
  })();

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (password !== confirmPassword) {
      toast.error("Passwords Mismatch", { description: "Passwords do not match." });
      return;
    }
    if (password.length < 6) {
        toast.error("Password Too Short", { description: "Password must be at least 6 characters." });
        return;
    }
    if (!name.trim()) {
        toast.error("Name Required", { description: "Please enter your name." });
        return;
    }
    if (!agreedToTerms) {
        toast.error("Terms Acceptance Required", { description: "Please agree to the Terms of Service and Privacy Policy to continue." });
        return;
    }

    setIsSubmitting(true);
    try {
      let token: string | null = null;

      if (isStagingBypassAllowed) {
        token = 'BYPASS_STAGE_RECAPTCHA';
      } else {
        token = await executeAction('REGISTER');
        if (!token) {
          throw new Error("Failed to generate security token. Please check your internet connection.");
        }
      }

      console.log("[RegisterPage] reCAPTCHA token generated:", !!token);

      const voucherCode = extractUnboxingVoucherCode(redirect);

      // Verify token & Pre-Launch gate on the server before creating Firebase Auth account
      const attempt = await validateAuthAttempt(token, 'REGISTER', email, {
        name: name.trim(),
        voucherCode,
      });

      if (attempt && attempt.success === false && attempt.code === 'PRELAUNCH_RESTRICTED') {
        setWaitlistStatus({
          email: email.trim().toLowerCase(),
          message:
            attempt.message ||
            'You are on the Memory Weaver Pre-Launch List. We will notify you as soon as your Tester access or public launch opens.',
          alreadyListed: attempt.alreadyListed,
        });
        toast.success("You're on the Pre-Launch List", {
          description: `${email.trim().toLowerCase()} has been saved for pre-launch activation.`,
        });
        return;
      }

      await register(name, email, password, redirect || undefined);
    } catch (error: any) {
      console.error("Register page submit error:", error);
      toast.error("Registration Unavailable", {
        description: error?.message || "Please verify your details and try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };
  
  const isLoading = authLoading || isSubmitting;

  if (!hasMounted) {
    return (
      <CinematicBackground theme="blue">
        <div className="flex flex-grow flex-col items-center justify-center p-4 min-h-[calc(100vh-64px)]">
           <div className="w-full max-w-md bg-black/40 backdrop-blur-xl border border-white/10 rounded-2xl p-8 shadow-2xl">
              <Skeleton className="h-8 w-3/4 mx-auto mb-6 bg-white/5" />
              <div className="space-y-4">
                <Skeleton className="h-12 w-full bg-white/5" />
                <Skeleton className="h-12 w-full bg-white/5" />
                <Skeleton className="h-12 w-full bg-white/5" />
                <Skeleton className="h-12 w-full bg-white/5" />
                <Skeleton className="h-12 w-full bg-white/5" />
              </div>
           </div>
        </div>
      </CinematicBackground>
    );
  }

  return (
    <CinematicBackground theme="blue">
      <div className="flex flex-grow flex-col items-center justify-center p-4 min-h-[calc(100vh-64px)]">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
          className="w-full max-w-md"
        >
          {/* Top Escape Hatch when coming from a specific surface (e.g. /studio/fireside) */}
          {redirect && (
            <div className="mb-4 flex justify-start">
              <Link
                href={redirect}
                data-testid="HS_AUTH_ESCAPE_HATCH"
                className="inline-flex items-center gap-1.5 text-xs font-mono text-amber-400 hover:text-amber-300 transition-colors py-2 px-3.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30"
              >
                <span>←</span>
                <span>{redirect.includes('fireside') ? 'Return to Fireside Studio' : 'Return to Previous Surface'}</span>
              </Link>
            </div>
          )}

          <div className="bg-black/40 backdrop-blur-2xl border border-white/10 rounded-3xl p-8 shadow-[0_0_50px_rgba(0,0,0,0.5)] relative overflow-hidden group">
            
            {/* Ambient inner glow */}
            <div className="absolute -top-24 -right-24 w-48 h-48 bg-primary/10 rounded-full blur-[80px] pointer-events-none group-hover:bg-primary/20 transition-all duration-700" />

            <div className="relative z-10">
              <div className="text-center mb-8">
                <div className="inline-flex justify-center items-center mb-4 p-3 bg-primary/10 rounded-2xl border border-primary/20 shadow-lg shadow-primary/5">
                  <UserPlus className="h-8 w-8 text-primary" />
                </div>
                <h1 className="font-headline text-3xl font-bold tracking-tight text-white mb-2">
                  {voucherCode ? 'Claim Your Heirloom Gift' : 'Stage Registration'}
                </h1>
                <div className="flex items-center justify-center gap-2 text-white/50 text-sm">
                  <span>{voucherCode ? 'Create your Studio login to activate your pass' : 'Activate your 6-month Host Pass'}</span>
                  <TooltipProvider>
                    <Tooltip delayDuration={300}>
                      <TooltipTrigger asChild>
                        <button type="button" className="inline-block transition-colors hover:text-primary">
                          <Info className="h-3.5 w-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent sideOffset={8} className="bg-slate-950 border-white/10 text-white max-w-xs p-3">
                        <p className="leading-relaxed">Your complimentary Host Pass allows full cinematic production access. After 6 months, it remains remarkably affordable—roughly the cost of one coffee per month.</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </div>
                {voucherCode && (
                  <div className="mt-4 space-y-2.5">
                    <div
                      data-testid="AUTH_CLAIMING_VOUCHER_BADGE"
                      className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-mono font-semibold"
                    >
                      <span>🎁 Claiming {voucherCode}</span>
                      {voucherTierLabel && <span className="text-amber-400/80">• {voucherTierLabel}</span>}
                    </div>
                    <div>
                      <Link
                        href={loginSwitchHref}
                        data-testid="VOUCHER_TO_LOGIN_LINK"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200 underline underline-offset-4 transition-colors"
                      >
                        Already have an account? Sign in →
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              {waitlistStatus ? (
                <div
                  data-testid="PRELAUNCH_WAITLIST_CONFIRMATION"
                  className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6 text-center space-y-4"
                >
                  <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center">
                    <Sparkles className="w-6 h-6 text-amber-300" />
                  </div>
                  <div className="space-y-2">
                    <h2 className="text-xl font-bold text-white">
                      {waitlistStatus.alreadyListed
                        ? 'Already on the Pre-Launch List'
                        : "You're on the Pre-Launch List"}
                    </h2>
                    <p className="text-xs font-mono text-amber-300">{waitlistStatus.email}</p>
                    <p className="text-sm text-white/75 leading-relaxed">
                      {waitlistStatus.message}
                    </p>
                  </div>
                  <div className="pt-2 flex flex-col gap-2">
                    <Link
                      href="/gift"
                      className="inline-flex items-center justify-center h-10 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs uppercase tracking-wider transition-colors"
                    >
                      Gifting a Memory Weaver Vault?
                    </Link>
                    <button
                      type="button"
                      onClick={() => setWaitlistStatus(null)}
                      className="text-xs text-white/50 hover:text-white transition-colors py-1.5"
                    >
                      Try another email address
                    </button>
                  </div>
                </div>
              ) : (
              <form onSubmit={handleSubmit} className="space-y-5" suppressHydrationWarning={true}>
                <div className="space-y-2 group/field">
                  <Label htmlFor="name" className="text-[10px] uppercase tracking-[0.2em] text-white/40 group-focus-within/field:text-primary transition-colors ml-1 font-bold">Full Name</Label>
                  <div className="relative">
                    <UserPlus className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20 group-focus-within/field:text-primary transition-colors" />
                    <Input
                      id="name"
                      ref={nameRef as any}
                      type="text"
                      placeholder="Producer Name"
                      value={name}
                      onChange={(e) => {
                        nameTouchedRef.current = true;
                        setName(e.target.value);
                      }}
                      required
                      disabled={isLoading}
                      className="bg-white/5 border-white/10 h-12 pl-12 rounded-xl focus:ring-primary/30 focus:border-primary/50 transition-all placeholder:text-white/10 text-base"
                      suppressHydrationWarning={true}
                    />
                  </div>
                </div>

                <div className="space-y-2 group/field">
                  <Label htmlFor="email" className="text-[10px] uppercase tracking-[0.2em] text-white/40 group-focus-within/field:text-primary transition-colors ml-1 font-bold">Email Address</Label>
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20 group-focus-within/field:text-primary transition-colors" />
                    <Input
                      id="email"
                      type="email"
                      placeholder="producer@studio.com"
                      value={email}
                      onChange={(e) => {
                        emailTouchedRef.current = true;
                        setEmail(e.target.value);
                      }}
                      required
                      disabled={isLoading}
                      className="bg-white/5 border-white/10 h-12 pl-12 rounded-xl focus:ring-primary/30 focus:border-primary/50 transition-all placeholder:text-white/10 text-base"
                      suppressHydrationWarning={true}
                    />
                  </div>
                </div>

                <div className="space-y-2 group/field">
                  <Label htmlFor="password" className="text-[10px] uppercase tracking-[0.2em] text-white/40 group-focus-within/field:text-primary transition-colors ml-1 font-bold">Access Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20 group-focus-within/field:text-primary transition-colors" />
                    <Input
                      id="password"
                      type="password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      disabled={isLoading}
                      className="bg-white/5 border-white/10 h-12 pl-12 rounded-xl focus:ring-primary/30 focus:border-primary/50 transition-all placeholder:text-white/10 text-base"
                      suppressHydrationWarning={true}
                    />
                  </div>
                </div>

                <div className="space-y-2 group/field">
                  <Label htmlFor="confirm-password" className="text-[10px] uppercase tracking-[0.2em] text-white/40 group-focus-within/field:text-primary transition-colors ml-1 font-bold">Verify Password</Label>
                  <div className="relative">
                    <CheckCircle2 className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20 group-focus-within/field:text-primary transition-colors" />
                    <Input
                      id="confirm-password"
                      type="password"
                      placeholder="••••••••"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      disabled={isLoading}
                      className="bg-white/5 border-white/10 h-12 pl-12 rounded-xl focus:ring-primary/30 focus:border-primary/50 transition-all placeholder:text-white/10 text-base"
                      suppressHydrationWarning={true}
                    />
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl border border-white/5 bg-white/[0.02] p-3">
                  <input
                    type="checkbox"
                    id="terms-consent"
                    checked={agreedToTerms}
                    onChange={(e) => setAgreedToTerms(e.target.checked)}
                    disabled={isLoading}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-white/20 bg-white/5 text-primary focus:ring-primary/30 accent-primary cursor-pointer"
                  />
                  <label htmlFor="terms-consent" className="text-xs leading-relaxed text-white/50 cursor-pointer">
                    I agree to the{' '}
                    <Link href="/legal/terms" className="text-primary hover:text-sky-400 underline underline-offset-2 transition-colors" target="_blank">
                      Terms of Service
                    </Link>{' '}
                    and{' '}
                    <Link href="/legal/privacy" className="text-primary hover:text-sky-400 underline underline-offset-2 transition-colors" target="_blank">
                      Privacy Policy
                    </Link>
                  </label>
                </div>

                <Button 
                  type="submit" 
                  className="w-full h-12 rounded-xl bg-primary text-slate-900 font-bold text-base hover:brightness-110 shadow-[0_0_20px_rgba(var(--primary),0.2)] transition-all flex items-center justify-center gap-2 mt-4" 
                  disabled={isLoading}
                >
                  {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Film className="h-5 w-5" />}
                  Register Production Hub
                </Button>
              </form>
              )}

              <div className="mt-8 pt-6 border-t border-white/5 flex flex-col items-center gap-4">
                <p className="text-sm text-white/60">
                  Already have an account?{' '}
                  <Link
                    href={loginSwitchHref}
                    data-testid="HS_AUTH_TO_LOGIN_LINK"
                    className="font-bold text-amber-400 hover:text-amber-300 underline underline-offset-4 transition-colors"
                  >
                    Sign in →
                  </Link>
                </p>
                <Link href="/" className="text-xs text-white/20 hover:text-white/40 transition-colors uppercase tracking-[0.3em] font-medium">
                  Return to Lobby
                </Link>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </CinematicBackground>
  );
}
