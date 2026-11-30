'use client';

import React, { useState, useRef, useEffect } from 'react';
import { usePrimaryFocus } from '@/hooks/studio/usePrimaryFocus';
import Link from 'next/link';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Mail, Lock, LogIn, Ticket, Sparkles, ArrowRight, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';

import { useRecaptcha } from '@/hooks/useRecaptcha';
import { firebaseConfig } from '@/lib/config-schema';
import { validateAuthAttempt, joinPrelaunchListAction } from '@/actions/authActions';
import { extractUnboxingVoucherCode } from '@/lib/prelaunch-shared';
import { useSearchParams } from 'next/navigation';

const LoginForm = () => {
  const { login } = useAuth();
  const searchParams = useSearchParams();
  const redirect = searchParams.get('redirect') || searchParams.get('redirectTo') || '';
  const voucherCode = extractUnboxingVoucherCode(redirect);
  const initialEmail = searchParams.get('email') || '';
  const initialName = searchParams.get('name') || '';
  
  const isStagingBypassAllowed = typeof window !== 'undefined' && (
    window.location.hostname === 'dev.memoryweaver.studio' ||
    window.location.hostname.includes('memory-weaver-dev') ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1'
  );

  const { executeAction } = useRecaptcha(
    isStagingBypassAllowed ? undefined : firebaseConfig.recaptchaSiteKey
  );

  const [email, setEmail] = useState(() => (voucherCode ? initialEmail : 'test@example.com'));
  const [password, setPassword] = useState(() => (voucherCode ? '' : 'password'));
  const [recipientNameHint, setRecipientNameHint] = useState(() => initialName);
  const emailTouchedRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isJoiningList, setIsJoiningList] = useState(false);
  const [prelaunchNotice, setPrelaunchNotice] = useState<{
    email: string;
    message: string;
    joined?: boolean;
    status?: string;
  } | null>(null);
  // THE INVISIBLE GUIDE: Focus the primary input for Login on desktop pointers only to prevent mobile keyboard shove
  const isDesktopPointer = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: fine)').matches : false;
  const emailRef = usePrimaryFocus(isDesktopPointer);

  // Decision 3/4: Pre-fill editable Email & recipient hint when arriving with /unboxing/MW-...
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

        if (data.recipientName) {
          setRecipientNameHint((prev) => prev || data.recipientName);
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

  const registerSwitchHref = (() => {
    if (!redirect) return '/register';
    const params = new URLSearchParams();
    params.set('redirect', redirect);
    if (recipientNameHint.trim()) params.set('name', recipientNameHint.trim());
    if (email.trim() && email.trim() !== 'test@example.com') params.set('email', email.trim());
    return `/register?${params.toString()}`;
  })();

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSubmitting(true);
    setPrelaunchNotice(null);

    try {
      let token: string | null = null;

      if (isStagingBypassAllowed) {
        token = 'BYPASS_STAGE_RECAPTCHA';
      } else {
        token = await executeAction('LOGIN');
        if (!token) {
          throw new Error("Failed to generate security token. Please check your internet connection.");
        }
      }

      console.log("[LoginForm] reCAPTCHA token resolved:", !!token);

      const voucherCode = extractUnboxingVoucherCode(redirect);

      // Verify token & Pre-Launch access on the server before signing in
      const attempt = await validateAuthAttempt(token, 'LOGIN', email, { voucherCode });

      if (attempt && attempt.success === false && attempt.code === 'PRELAUNCH_RESTRICTED') {
        setPrelaunchNotice({
          email: email.trim().toLowerCase(),
          message:
            attempt.message ||
            'Memory Weaver is currently in private pre-launch preview for invited Testers and Gift Voucher recipients.',
          joined: attempt.alreadyListed,
        });
        return;
      }

      await login(email, password, redirect || undefined);
    } catch (error: any) {
      console.error("Login failed from form submission:", error?.message || error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleJoinPrelaunchList = async () => {
    setIsJoiningList(true);
    try {
      const res = await joinPrelaunchListAction({ email });
      setPrelaunchNotice({
        email: email.trim().toLowerCase(),
        message: res.message,
        joined: res.success,
        status: res.status,
      });
    } catch (err: any) {
      setPrelaunchNotice({
        email: email.trim().toLowerCase(),
        message: err?.message || 'Unable to save to the Pre-Launch List right now.',
      });
    } finally {
      setIsJoiningList(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Escape Hatch when coming from a specific surface (e.g. /studio/fireside) */}
      {redirect && (
        <div className="flex justify-start">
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

      <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-8 shadow-2xl relative overflow-hidden group/form">
        <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 rounded-full blur-3xl -mr-16 -mt-16 group-hover/form:bg-primary/20 transition-colors duration-700" />
        
        <form onSubmit={handleSubmit} className="space-y-6 relative z-10">
          {voucherCode && (
            <div className="flex justify-center">
              <div
                data-testid="AUTH_CLAIMING_VOUCHER_BADGE"
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-mono font-semibold"
              >
                <span>🎁 Claiming {voucherCode}</span>
                {recipientNameHint && <span className="text-amber-400/80">• For {recipientNameHint}</span>}
              </div>
            </div>
          )}
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-[10px] uppercase tracking-[0.2em] text-white/40 font-black ml-1">Stage Access (Email)</Label>
              <div className="relative group/input">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30 group-focus-within/input:text-primary transition-colors" />
                <Input
                  id="email"
                  ref={emailRef as any}
                  type="email"
                  placeholder="name@studio.com"
                  required
                  value={email}
                  onChange={(e) => {
                    emailTouchedRef.current = true;
                    setEmail(e.target.value);
                  }}
                  className="bg-white/5 border-white/10 pl-10 h-12 rounded-xl focus:ring-primary/20 focus:border-primary/50 text-white placeholder:text-white/20 transition-all text-base"
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between ml-1">
                <Label htmlFor="password" className="text-[10px] uppercase tracking-[0.2em] text-white/40 font-black">Security Key</Label>
                <Link href="/forgot-password" className="text-[10px] uppercase tracking-wider text-primary/60 hover:text-primary transition-colors">
                  Lost Key?
                </Link>
              </div>
              <div className="relative group/input">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30 group-focus-within/input:text-primary transition-colors" />
                <Input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="bg-white/5 border-white/10 pl-10 h-12 rounded-xl focus:ring-primary/20 focus:border-primary/50 text-white transition-all text-base"
                  disabled={isSubmitting}
                />
              </div>
            </div>
          </div>

          <Button 
            type="submit" 
            data-hotspot-id="HS_AUTH_LOGIN_BTN"
            className="w-full h-12 bg-primary hover:bg-primary/90 text-primary-foreground font-black text-xs uppercase tracking-[0.2em] rounded-xl shadow-lg shadow-primary/20 group transition-all" 
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <span className="flex items-center gap-2">Preparing Studio...</span>
            ) : (
              <span className="flex items-center gap-2">
                Studio Entry
                <LogIn className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </span>
            )}
          </Button>

          {/* New to Memory Weaver? Create an Account link preserving redirect */}
          <div className="pt-2 text-center border-t border-white/10 space-y-3">
            <p className="text-xs text-white/60">
              New to Memory Weaver?{' '}
              <Link
                href={registerSwitchHref}
                data-testid="HS_AUTH_TO_REGISTER_LINK"
                className="font-bold text-amber-400 hover:text-amber-300 underline underline-offset-4 transition-colors ml-1"
              >
                {voucherCode ? 'Create an Account to Claim Gift →' : 'Create an Account (Claim 6-Month Pass) →'}
              </Link>
            </p>
          </div>
        </form>

        {prelaunchNotice && (
          <div
            data-testid="PRELAUNCH_LOGIN_NOTICE"
            className="mt-5 relative z-10 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-3"
          >
            <div className="flex items-start gap-3">
              {prelaunchNotice.joined ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Sparkles className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1 text-left">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-200">
                  {prelaunchNotice.joined ? 'Pre-Launch List Updated' : 'Private Pre-Launch Access'}
                </p>
                <p className="text-xs text-white/80 leading-relaxed">
                  {prelaunchNotice.message}
                </p>
              </div>
            </div>
            {!prelaunchNotice.joined && (
              <Button
                type="button"
                onClick={handleJoinPrelaunchList}
                disabled={isJoiningList}
                data-testid="PRELAUNCH_JOIN_LIST_BTN"
                className="w-full h-10 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs uppercase tracking-wider rounded-xl"
              >
                {isJoiningList ? 'Saving to Pre-Launch List...' : 'Join Pre-Launch List'}
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Guest Entrance Shortcut */}
      <div className="relative">
        <div className="absolute inset-x-0 top-1/2 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />
        <div className="relative flex justify-center">
          <span className="bg-neutral-950 px-4 text-[10px] font-black uppercase tracking-[0.3em] text-white/20">or</span>
        </div>
      </div>

      <Link href="/cinema" className="block group">
        <div className="bg-white/[0.02] hover:bg-white/[0.05] border border-white/5 hover:border-white/10 rounded-2xl p-4 transition-all duration-500">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center border border-blue-500/20 group-hover:scale-110 group-hover:bg-blue-500/20 transition-all">
                <Ticket className="w-5 h-5 text-blue-400" />
              </div>
              <div className="text-left">
                <h3 className="text-[11px] font-black uppercase tracking-widest text-white/80 group-hover:text-white transition-colors">Guest Entrance</h3>
                <p className="text-[10px] text-white/30 group-hover:text-white/50 transition-colors">Heading to a Shared Cinema? Step right in.</p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-white/20 group-hover:text-primary group-hover:translate-x-1 transition-all" />
          </div>
        </div>
      </Link>
    </div>
  );
};

export default LoginForm;
