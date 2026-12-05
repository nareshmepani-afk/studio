'use client';

import { useState, useEffect } from 'react';
import { PublicPageShell } from '@/components/public/PublicPageShell';
import { Button } from '@/components/ui/button';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { motion } from 'framer-motion';
import { Check, Coffee, Sparkles, Loader2, ArrowRight, Gift } from 'lucide-react';
import { StorageCalculator } from '@/components/public/StorageCalculator';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';

interface PricingTierItem {
  id: 'sandbox' | 'complimentary' | 'director' | 'generational_vault';
  name: string;
  price: string;
  description: string;
  badge?: string;
  isFeatured?: boolean;
  features: string[];
  cta: string;
  href: string;
  ctaVariant: 'outline' | 'default' | 'secondary';
  microcopy: string;
  isCheckoutAction?: boolean;
}

const PRICING_TIERS: PricingTierItem[] = [
  {
    id: 'sandbox',
    name: 'Sandbox',
    price: 'Free forever',
    description: 'Perfect for trying out the storytelling experience.',
    features: [
      'Part I guided prompts',
      'Einstein demo script',
      '2,500 guest views',
      'Basic voice capture',
    ],
    cta: 'Try Free',
    href: '/register',
    ctaVariant: 'outline',
    microcopy: 'No time limit',
  },
  {
    id: 'complimentary',
    name: '6-Month Director Host Pass',
    price: '£0 — Complimentary',
    description: 'Everything you need to capture and publish a complete family memoir.',
    badge: 'Start Here',
    isFeatured: true,
    features: [
      'Full 5-Act studio access',
      'All prompt chapters (Parts I–VI)',
      'AI narrative synthesis',
      'Video stitching & cinema publishing',
      '5 GB 4K cloud vault',
      'Smart TV streaming & QR posters',
    ],
    cta: 'Claim Your Free Pass',
    href: '/register',
    ctaVariant: 'default',
    microcopy: 'One-time claim per account • No credit card required',
  },
  {
    id: 'director',
    name: '31-Day Director Pass',
    price: '£12.99 / ~3.5× ☕',
    description: 'Extend your studio access to polish and add more stories.',
    features: [
      'Everything in Free Pass',
      'Family Storytelling Suite',
      '15 GB 4K cloud vault',
      '4K exhibition exports',
      'Unlimited streaming',
      'Custom scene creation',
    ],
    cta: 'Buy 31-Day Pass',
    href: '#',
    ctaVariant: 'secondary',
    microcopy: 'One-off • 31 days access • Zero recurring commitment',
    isCheckoutAction: true,
  },
  {
    id: 'generational_vault',
    name: 'Generational Vault',
    price: '£195 / ~60× ☕',
    description: 'Secure your family legacy with permanent, lifetime archival storage.',
    badge: 'Lifetime',
    features: [
      'Everything in Director Pass',
      '100 GB generational cloud vault',
      'Offline archive zip package',
      'All future Studio enhancements',
      'Priority production support',
    ],
    cta: 'Claim Lifetime Vault',
    href: '#',
    ctaVariant: 'secondary',
    microcopy: '~60 local coffees — zero monthly rent forever',
    isCheckoutAction: true,
  },
];

const FAQS = [
  {
    question: 'Is Memory Weaver free to use?',
    answer:
      'Yes. Every new Director receives a complimentary 6-Month Director Host Pass with full studio access and 5 GB of 4K cloud storage. No credit card required.',
  },
  {
    question: 'How does dynamic pricing work?',
    answer:
      'Memory Weaver uses a Coffee Index AI to calculate fair local pricing based on Purchasing Power Parity (PPP). Your price is approximately 3.5 local coffees per month for the Director Pass, ensuring affordability worldwide.',
  },
  {
    question: 'Can I stream my memoir on a Smart TV?',
    answer:
      'Yes. Published memoirs generate a unique QR code and streaming link. Anyone scanning the QR or opening the link can watch on mobile, desktop, or Smart TV with zero account creation required.',
  },
  {
    question: 'Who owns my voice recordings and content?',
    answer:
      'You retain 100% copyright ownership of your spoken voice, transcripts, and uploaded media. Memory Weaver never uses your content to train AI models.',
  },
  {
    question: 'What happens when my pass expires?',
    answer:
      'Your stories remain safely stored and viewable. You simply cannot create new recordings or publish new memoirs until you renew. No data is ever deleted upon expiry.',
  },
];

export interface PricingAccountSnapshot {
  membershipTier?: string | null;
  directorPassStatus?: string | null;
  hostPassStatus?: string | null;
  giftRedeemedCode?: string | null;
  giftGiverName?: string | null;
  vaultQuotaGb?: number | null;
}

export interface ResolvedPricingAccountState {
  activeTierId: PricingTierItem['id'] | null;
  activeTierName: string | null;
  isGifted: boolean;
  giftRedeemedCode: string | null;
  giftGiverName: string | null;
  vaultQuotaGb: number | null;
}

// INVARIANT (MW-467): Deterministically map all Firestore membershipTier & pass status variants
// ('generational_vault', 'director_pass', 'director_monthly', 'free_host_pass_active', and redeemed voucher codes)
// onto canonical PRICING_TIERS IDs so gifted and active plans always highlight accurately on /pricing.
export function resolvePricingAccountState(
  snapshot?: PricingAccountSnapshot | null
): ResolvedPricingAccountState {
  if (!snapshot) {
    return {
      activeTierId: null,
      activeTierName: null,
      isGifted: false,
      giftRedeemedCode: null,
      giftGiverName: null,
      vaultQuotaGb: null,
    };
  }

  const rawTier = typeof snapshot.membershipTier === 'string' ? snapshot.membershipTier.trim() : '';
  const passStatus =
    (typeof snapshot.directorPassStatus === 'string' && snapshot.directorPassStatus.trim()) ||
    (typeof snapshot.hostPassStatus === 'string' && snapshot.hostPassStatus.trim()) ||
    '';
  const giftCode =
    typeof snapshot.giftRedeemedCode === 'string' && snapshot.giftRedeemedCode.trim()
      ? snapshot.giftRedeemedCode.trim()
      : null;
  const giverName =
    typeof snapshot.giftGiverName === 'string' && snapshot.giftGiverName.trim()
      ? snapshot.giftGiverName.trim()
      : null;
  const quotaGb =
    typeof snapshot.vaultQuotaGb === 'number' && snapshot.vaultQuotaGb > 0
      ? snapshot.vaultQuotaGb
      : null;

  let activeTierId: PricingTierItem['id'] | null = null;

  if (
    rawTier === 'generational_vault' ||
    giftCode?.startsWith('MW-VAULT-') ||
    (quotaGb !== null && quotaGb >= 100)
  ) {
    activeTierId = 'generational_vault';
  } else if (
    rawTier === 'director_pass' ||
    rawTier === 'director_monthly' ||
    rawTier === 'director' ||
    passStatus === 'paid_host_pass_active' ||
    Boolean(giftCode)
  ) {
    activeTierId = 'director';
  } else if (
    rawTier === 'director_complimentary' ||
    passStatus === 'free_host_pass_active'
  ) {
    activeTierId = 'complimentary';
  } else if (rawTier === 'sandbox' || rawTier === 'free') {
    activeTierId = 'sandbox';
  }

  const matchedTier = activeTierId ? PRICING_TIERS.find((t) => t.id === activeTierId) : null;

  return {
    activeTierId,
    activeTierName: matchedTier?.name || null,
    isGifted: Boolean(giftCode),
    giftRedeemedCode: giftCode,
    giftGiverName: giverName,
    vaultQuotaGb: quotaGb ?? (activeTierId === 'generational_vault' ? 100 : activeTierId === 'director' ? 15 : null),
  };
}

export function PricingContent() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [loadingTier, setLoadingTier] = useState<string | null>(null);
  const [liveProfile, setLiveProfile] = useState<PricingAccountSnapshot | null>(null);

  useEffect(() => {
    if (!user?.uid || !db) {
      setLiveProfile(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (snap.exists()) {
          setLiveProfile(snap.data() as PricingAccountSnapshot);
        }
      },
      (err) => {
        console.warn('[PricingContent] Live user profile listener notice:', err);
      }
    );
    return () => unsub();
  }, [user?.uid]);

  const accountState = resolvePricingAccountState(
    user
      ? {
          membershipTier: user.membershipTier ?? null,
          directorPassStatus: user.directorPassStatus ?? null,
          hostPassStatus: user.hostPassStatus ?? null,
          giftRedeemedCode: user.giftRedeemedCode ?? null,
          giftGiverName: user.giftGiverName ?? null,
          vaultQuotaGb: user.vaultQuotaGb ?? null,
          ...(liveProfile || {}),
        }
      : null
  );

  useEffect(() => {
    if (searchParams.get('checkout') === 'cancelled') {
      toast.info('Checkout Cancelled', {
        description: 'Your account and billing status have not been charged.',
      });
    }
  }, [searchParams]);

  const handleCheckout = async (tier: 'director' | 'generational_vault') => {
    if (!user) {
      router.push(`/login?from=${encodeURIComponent(`/pricing?tier=${tier}`)}`);
      return;
    }

    try {
      setLoadingTier(tier);
      toast.loading('Initiating secure Stripe Checkout...', { id: 'checkout-toast' });

      const response = await fetch('/api/checkout/create-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          tier,
          currency: 'gbp',
          returnUrl: window.location.href,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.url) {
        throw new Error(data.error || 'Failed to initialize checkout session');
      }

      toast.success('Redirecting to Stripe...', { id: 'checkout-toast' });
      window.location.href = data.url;
    } catch (err: any) {
      console.error('Checkout error:', err);
      toast.error('Checkout Error', {
        id: 'checkout-toast',
        description: err.message || 'Could not connect to payment processor. Please try again.',
      });
      setLoadingTier(null);
    }
  };

  return (
    <PublicPageShell>
      <div className="bg-[#050505] min-h-screen text-[#E5E5E5] py-20 px-6 sm:px-8 lg:px-12 font-sans selection:bg-amber-500/30">
        <div className="max-w-7xl mx-auto">
          
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-mono text-amber-400 mb-6">
              <Coffee className="w-3.5 h-3.5" />
              <span>Purchasing Power Parity Active • Prices shown for United Kingdom</span>
            </div>
            
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
            >
              <h1 className="font-serif text-4xl sm:text-6xl font-medium text-white mb-6 tracking-tight">
                Preserve Your Story for Generations
              </h1>
              
              <p className="text-lg text-neutral-400 max-w-2xl mx-auto">
                Start for free with comprehensive studio access. Upgrade to affordable, 
                inflation-resistant archival plans when you are ready to secure your legacy.
              </p>
            </motion.div>
          </div>

          {user && accountState.activeTierId && (
            <div
              data-testid="pricing-active-plan-banner"
              className="mb-12 max-w-4xl mx-auto rounded-2xl bg-emerald-950/30 border border-emerald-500/40 p-5 sm:p-6 shadow-[0_0_30px_-5px_rgba(16,185,129,0.2)] flex flex-col sm:flex-row items-center justify-between gap-4"
            >
              <div className="space-y-1.5 text-center sm:text-left">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-mono font-semibold uppercase tracking-wider">
                  {accountState.isGifted ? (
                    <>
                      <Gift className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>Gifted Plan Active</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>Current Active Plan</span>
                    </>
                  )}
                </div>
                <h2 className="font-serif text-xl sm:text-2xl font-medium text-white">
                  {accountState.isGifted
                    ? `You have been gifted the ${accountState.activeTierName}`
                    : `You are currently on the ${accountState.activeTierName}`}
                  {accountState.vaultQuotaGb ? ` (${accountState.vaultQuotaGb} GB Cloud Vault)` : ''}
                </h2>
                {accountState.isGifted && (
                  <p className="text-xs sm:text-sm text-emerald-200/80">
                    {accountState.giftGiverName
                      ? `Commissioned by ${accountState.giftGiverName}`
                      : 'Heirloom gift pass redeemed and active on your account'}
                    {accountState.giftRedeemedCode ? ` • Voucher ${accountState.giftRedeemedCode}` : ''}
                  </p>
                )}
              </div>
              <Button
                asChild
                className="w-full sm:w-auto shrink-0 bg-emerald-500 hover:bg-emerald-400 text-black font-bold rounded-xl px-5 py-3 shadow-lg shadow-emerald-500/20"
              >
                <Link href="/studio" className="flex items-center justify-center gap-2">
                  <span>Enter Memory Studio</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </Link>
              </Button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 mb-24">
            {PRICING_TIERS.map((tier, index) => {
              const isCheckout = tier.isCheckoutAction;
              const isLoading = loadingTier === tier.id;
              const isActiveTier = Boolean(user && accountState.activeTierId === tier.id);
              const showDefaultFeatured = Boolean(tier.isFeatured && !accountState.activeTierId);
              const isIncludedInActiveVault = Boolean(
                user && accountState.activeTierId === 'generational_vault' && tier.id === 'director'
              );

              return (
                <motion.div
                  key={tier.name}
                  data-testid={`pricing-tier-card-${tier.id}`}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: index * 0.1 }}
                  className={`relative flex flex-col rounded-2xl p-8 backdrop-blur-sm bg-neutral-900/50 border transition-all ${
                    isActiveTier
                      ? 'border-emerald-500/70 bg-emerald-950/15 shadow-[0_0_35px_-5px_rgba(16,185,129,0.3)] ring-1 ring-emerald-500/40 scale-100 xl:scale-105 z-10'
                      : showDefaultFeatured
                        ? 'border-amber-500/50 shadow-[0_0_30px_-5px_rgba(245,158,11,0.15)] scale-100 xl:scale-105 z-10'
                        : 'border-white/10'
                  }`}
                >
                  {isActiveTier ? (
                    <div
                      data-testid={`active-plan-badge-${tier.id}`}
                      className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-3.5 py-1 text-xs font-bold bg-emerald-500 text-black shadow-lg shadow-emerald-500/30"
                    >
                      {accountState.isGifted ? (
                        <Gift className="inline-block w-3.5 h-3.5 mr-1 mb-0.5" />
                      ) : (
                        <Sparkles className="inline-block w-3.5 h-3.5 mr-1 mb-0.5" />
                      )}
                      {accountState.isGifted ? 'Gifted • Active Plan' : 'Active Plan'}
                    </div>
                  ) : tier.badge && (!tier.isFeatured || showDefaultFeatured) ? (
                    <div className={`absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${
                      showDefaultFeatured ? 'bg-amber-500 text-black' : 'bg-neutral-800 text-neutral-300 border border-white/10'
                    }`}>
                      {showDefaultFeatured && <Sparkles className="inline-block w-3 h-3 mr-1 mb-0.5" />}
                      {tier.badge}
                    </div>
                  ) : null}
                  
                  <div className="mb-8">
                    <h3 className="font-serif text-2xl font-medium text-white mb-2">{tier.name}</h3>
                    <div className="text-xl font-medium text-neutral-200 mb-4">{tier.price}</div>
                    <p className="text-sm text-neutral-400 h-10">{tier.description}</p>
                  </div>
                  
                  <ul className="flex-1 space-y-4 mb-8">
                    {tier.features.map((feature, i) => (
                      <li key={i} className="flex gap-3 text-sm text-neutral-300">
                        <Check className="h-5 w-5 shrink-0 text-emerald-500" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  
                  <div className="mt-auto">
                    {isActiveTier ? (
                      <Button
                        asChild
                        className="w-full mb-3 bg-emerald-500 hover:bg-emerald-400 text-black font-semibold shadow-[0_0_15px_rgba(16,185,129,0.25)]"
                      >
                        <Link href="/studio">
                          <span>{accountState.isGifted ? 'Gifted Plan — Enter Studio' : 'Active Plan — Enter Studio'}</span>
                          <ArrowRight className="w-4 h-4 ml-1.5" />
                        </Link>
                      </Button>
                    ) : isIncludedInActiveVault ? (
                      <Button
                        asChild
                        variant="outline"
                        className="w-full mb-3 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/10"
                      >
                        <Link href="/studio">Included in Your Vault</Link>
                      </Button>
                    ) : isCheckout ? (
                      <Button
                        type="button"
                        onClick={() => handleCheckout(tier.id as 'director' | 'generational_vault')}
                        disabled={isLoading}
                        variant={tier.ctaVariant}
                        className="w-full mb-3 bg-amber-500 hover:bg-amber-400 text-black font-semibold cursor-pointer shadow-[0_0_15px_rgba(245,158,11,0.2)]"
                      >
                        {isLoading ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            <span>Connecting...</span>
                          </>
                        ) : (
                          <>
                            <span>{tier.cta}</span>
                            <ArrowRight className="w-4 h-4 ml-1.5" />
                          </>
                        )}
                      </Button>
                    ) : (
                      <Button
                        asChild
                        variant={showDefaultFeatured ? 'default' : tier.ctaVariant}
                        className={`w-full mb-3 ${
                          showDefaultFeatured ? 'bg-amber-500 hover:bg-amber-400 text-black font-semibold' : ''
                        }`}
                      >
                        <Link href={user ? '/studio' : tier.href}>
                          {user ? (tier.isFeatured ? 'Enter Your Studio' : 'Open Studio') : tier.cta}
                        </Link>
                      </Button>
                    )}
                    <p className="text-xs text-center text-neutral-500">{tier.microcopy}</p>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* HEIRLOOM GIFTING CROSS-LINK RIBBON */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="mb-20 max-w-4xl mx-auto rounded-2xl bg-gradient-to-r from-neutral-900 via-amber-950/20 to-neutral-900 border border-amber-500/30 p-5 sm:p-8 shadow-2xl shadow-amber-500/5 relative overflow-hidden"
          >
            <div className="absolute top-0 right-0 -mt-8 -mr-8 w-40 h-40 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />
            <div className="flex flex-col sm:flex-row items-center justify-between gap-6 relative z-10">
              <div className="space-y-1.5 text-center sm:text-left w-full sm:w-auto">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-mono font-medium">
                  <Gift className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>ACT V HEIRLOOM GIFTING STUDIO</span>
                </div>
                <h3 className="font-serif text-lg sm:text-2xl font-medium text-white leading-tight">
                  Commissioning a memoir for parents or grandparents?
                </h3>
                <p className="text-xs sm:text-sm text-neutral-400 max-w-xl leading-relaxed">
                  Personalise a luxury 5&quot;×7&quot; Keepsake Card, audition the cinematic unboxing ceremony in Gujarati, Punjabi, or Hindi, or send an instant unboxing pass.
                </p>
              </div>
              <Button
                asChild
                className="w-full sm:w-auto shrink-0 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-black font-bold rounded-xl px-5 sm:px-6 py-3.5 sm:py-4 min-h-[48px] h-auto shadow-lg shadow-amber-500/20 cursor-pointer transition-all hover:scale-105 active:scale-95 flex items-center justify-center gap-2 text-xs sm:text-sm text-center whitespace-normal leading-snug"
              >
                <Link href="/gift" className="flex items-center justify-center gap-2">
                  <span className="hidden sm:inline">Personalise an Heirloom Keepsake Card &amp; Pass</span>
                  <span className="sm:hidden font-bold">Personalise Keepsake Card &amp; Pass</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </Link>
              </Button>
            </div>
          </motion.div>

          <div className="mb-24">
            <div className="text-center mb-12">
              <h2 className="font-serif text-3xl font-medium text-white mb-4">Storage Estimator</h2>
              <p className="text-neutral-400">Calculate how much space your family stories might need</p>
            </div>
            <div className="max-w-4xl mx-auto">
              <StorageCalculator />
            </div>
          </div>

          <div className="mb-24 max-w-3xl mx-auto">
            <div className="text-center mb-12">
              <h2 className="font-serif text-3xl font-medium text-white mb-4">Frequently Asked Questions</h2>
              <p className="text-neutral-400">Everything you need to know about our plans and archival preservation</p>
            </div>
            <Accordion type="single" collapsible className="w-full">
              {FAQS.map((faq, index) => (
                <AccordionItem key={index} value={`item-${index}`} className="border-white/10">
                  <AccordionTrigger className="text-left text-lg font-medium hover:text-amber-400 hover:no-underline py-6">
                    {faq.question}
                  </AccordionTrigger>
                  <AccordionContent className="text-neutral-400 leading-relaxed pb-6">
                    {faq.answer}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>

          <div className="text-center">
            <div className="inline-block p-6 sm:p-10 md:p-12 rounded-2xl sm:rounded-3xl bg-neutral-900/50 border border-white/10 backdrop-blur-sm w-full max-w-4xl relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-br from-amber-500/10 to-transparent pointer-events-none" />
              <h2 className="font-serif text-2xl sm:text-3xl md:text-4xl font-medium text-white mb-4 sm:mb-6 relative z-10 leading-tight">
                Ready to weave your family&apos;s history?
              </h2>
              <p className="text-sm sm:text-base md:text-lg text-neutral-400 mb-6 sm:mb-8 max-w-2xl mx-auto relative z-10 leading-relaxed">
                Join Memory Weaver today and ensure your stories are never lost to time. 
                Your first 6 months of comprehensive studio access are on us.
              </p>
              <Button 
                asChild 
                className="w-full sm:w-auto h-auto min-h-[50px] bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs sm:text-base md:text-lg px-6 sm:px-8 py-3.5 sm:py-4 rounded-xl sm:rounded-2xl relative z-10 shadow-lg shadow-amber-500/20 whitespace-normal leading-tight text-center justify-center"
              >
                <Link href={user ? "/studio" : "/register"} className="flex items-center justify-center text-center">
                  {user ? (
                    "Enter Memory Studio ↗"
                  ) : (
                    <>
                      <span className="hidden sm:inline">Start Free — Claim Your 6-Month Director Host Pass ↗</span>
                      <span className="sm:hidden">Start Free — Claim 6-Month Pass ↗</span>
                    </>
                  )}
                </Link>
              </Button>
            </div>
          </div>

        </div>
      </div>
    </PublicPageShell>
  );
}
