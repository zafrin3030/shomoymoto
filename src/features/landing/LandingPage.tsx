import React from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Briefcase,
  CalendarDays,
  Camera,
  CheckSquare,
  Clock,
  ListChecks,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { usePreferences } from '../../app/providers';
import { CURATED_BD_JOB_SOURCES } from '../../data/bdJobSources';
import { LandingHeader, SiteFooter } from '../../components/layout/TopNavLayout';
import { Button, ButtonArrowCircle } from '../../components/ui/Primitives';
import { SurfaceCard, TodayRingCard } from '../../components/ui/PageSystem';
import {
  AnimatedCheck,
  AnimatedValue,
  FeatureMarquee,
  HeroParallaxStage,
  ScrollReveal,
  StripedProgressBar,
} from '../../components/ui/Motion';
import { FloatingAiButton, ShohopathiAvatarBadge } from '../../components/ai/AiAssistant';
import { PwaInstallButton } from '../../components/pwa/PwaInstallExperience';

export function LandingPage() {
  const { language } = usePreferences();
  const isBn = language === 'bn';

  const heroHeadline = isBn
    ? 'সময়মতো, সব কাজ এক জায়গায়।'
    : 'সময়মতো, everything in one place.';
  const headlineWords = heroHeadline.split(' ');

  const marqueeItems = isBn
    ? [
        'আজকের কাজ এক নজরে',
        '৪৮ঘ → ৬ঘ → দিনব্যাপী রিমাইন্ডার',
        `${CURATED_BD_JOB_SOURCES.length}টি অফিশিয়াল চাকরির উৎস`,
        'Google Calendar সিঙ্ক',
        'Google Drive ডকুমেন্টস',
        'Asia/Dhaka টাইমজোন',
        'EN ও বাংলা ইন্টারফেস',
        'ডার্ক ও লাইট মোড',
      ]
    : [
        'Today at a single glance',
        '48h → 6h → deadline reminders',
        `${CURATED_BD_JOB_SOURCES.length} official job sources`,
        'Google Calendar reminders',
        'Private Google Drive vault',
        'Asia/Dhaka timezone ready',
        'English & বাংলা',
        'Dark & Light modes',
      ];

  const featureRows = [
    {
      id: 'tasks',
      icon: CheckSquare,
      eyebrow: isBn ? 'টাস্ক ও ডেডলাইন' : 'Tasks & deadlines',
      title: isBn
        ? 'আজকের কাজগুলো পরিষ্কারভাবে দেখুন।'
        : 'See today without digging through menus.',
      description: isBn
        ? 'ক্লাস, অ্যাসাইনমেন্ট, পরীক্ষার প্রস্তুতি আর চাকরির আবেদন — সব এক শান্ত তালিকায়। সম্পন্ন হলে এক ট্যাপে টিক দিন, অগ্রগতি রিং সাথে সাথে আপডেট হবে।'
        : 'University assignments, BCS prep, and job deadlines live in one calm checklist. Tap to check off a task and watch your Today ring update instantly.',
      preview: (
        <SurfaceCard tilt padding="p-6">
          <div className="space-y-4">
            {[
              {
                label: isBn ? 'ডেটাবেজ অ্যাসাইনমেন্ট জমা' : 'Submit DBMS assignment',
                meta: isBn ? 'আজ · রাত ১১:৫৯' : 'Today · 11:59 PM',
                done: true,
              },
              {
                label: isBn ? 'বিসিএস মক টেস্ট রিভিশন' : 'Review BCS mock sheet',
                meta: isBn ? 'আগামীকাল · বিকাল ৫টা' : 'Tomorrow · 5:00 PM',
                done: false,
              },
              {
                label: isBn ? 'প্রবেশপত্র ডাউনলোড' : 'Download admit card copy',
                meta: isBn ? '২৮ ডিসেম্বর' : 'Dec 28',
                done: false,
              },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between gap-4 border-b border-[#DCE6EF] pb-4 last:border-b-0 last:pb-0 dark:border-[#1B3350]"
              >
                <div className="flex min-w-0 items-center gap-4">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                      row.done
                        ? 'border-[#C5D6E6] bg-brand-gradient text-[#FFFFFF] dark:border-[#29B6F6]'
                        : 'border-[#C5D6E6] text-transparent dark:border-white/25'
                    }`}
                  >
                    <AnimatedCheck checked={row.done} />
                  </span>
                  <span
                    className={`truncate text-[16px] font-semibold ${
                      row.done ? 'line-through opacity-60' : ''
                    }`}
                  >
                    {row.label}
                  </span>
                </div>
                <span className="shrink-0 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                  {row.meta}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-5 border-t border-[#DCE6EF] pt-4 dark:border-[#1B3350]">
            <div className="mb-2 flex items-center justify-between text-[13px] font-semibold">
              <span className="text-[#5B7186] dark:text-[#9FB3C8]">
                {isBn ? 'দৈনিক লক্ষ্য' : 'Daily progress'}
              </span>
              <span className="tabular-nums text-[#1565C0] dark:text-[#29B6F6]">67%</span>
            </div>
            <StripedProgressBar percent={67} tone="green" heightClass="h-2.5" />
          </div>
        </SurfaceCard>
      ),
    },
    {
      id: 'calendar',
      icon: CalendarDays,
      eyebrow: isBn ? 'ক্যালেন্ডার ও রিমাইন্ডার' : 'Calendar & reminders',
      title: isBn
        ? 'সময়মতো রিমাইন্ডার, কোনো ঝামেলা ছাড়াই।'
        : 'Calm, timed reminders built in.',
      description: isBn
        ? 'ডেডলাইনের ৪৮ ঘণ্টা আগে, ৬ ঘণ্টা আগে এবং ডেডলাইনের দিনে রিমাইন্ডার। আপনার Google Calendar সংযুক্ত করলে ব্রাউজার বন্ধ থাকলেও নোটিফিকেশন পাবেন।'
        : 'Get calm 48-hour, 6-hour, and deadline-day alerts. Connect your Google Calendar once to receive popup and email reminders even when the tab is closed.',
      preview: (
        <SurfaceCard tilt padding="p-6">
          <div className="flex items-center justify-between gap-4">
            <span className="text-[18px] font-semibold">
              {isBn ? 'রিমাইন্ডার সূচি' : 'Reminder cadence'}
            </span>
            <span className="rounded-full bg-[#1E88E5]/10 px-4 py-2 text-[13px] font-semibold text-[#1565C0] dark:bg-[#29B6F6]/15 dark:text-[#29B6F6]">
              {isBn ? 'সক্রিয়' : 'Automatic'}
            </span>
          </div>
          <div className="mt-6 space-y-4">
            {[
              { time: '48h', text: isBn ? 'প্রথম প্রস্তুতি অ্যালার্ট' : 'First heads-up alert' },
              { time: '6h', text: isBn ? 'শেষ মুহূর্তের চেক-ইন' : 'Pre-deadline check-in' },
              { time: '0h', text: isBn ? 'ডেডলাইনের দিনের রিমাইন্ডার' : 'Deadline-day reminder' },
            ].map((step) => (
              <div key={step.time} className="flex items-center gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#DCE6EF] text-[13px] font-extrabold tabular-nums dark:border-[#1B3350]">
                  {step.time}
                </span>
                <span className="text-[16px] text-[#334E68] dark:text-white/80">{step.text}</span>
              </div>
            ))}
          </div>
        </SurfaceCard>
      ),
    },
    {
      id: 'privacy',
      icon: ShieldCheck,
      eyebrow: isBn ? 'ব্যক্তিগত ও নিরাপদ' : 'Private by default',
      title: isBn
        ? 'আপনার তথ্য ও ফাইল শুধু আপনারই।'
        : 'Your records and files stay yours.',
      description: isBn
        ? 'প্রতিটি ব্যবহারকারীর টাস্ক ও নোটস আলাদা ব্যক্তিগত স্পেসে সংরক্ষিত থাকে। PDF ও ছবি সরাসরি আপনার নিজের Google Drive-এর ব্যক্তিগত ফোল্ডারে জমা হয়।'
        : 'Every task and note lives in your own private workspace. Documents and photos save directly into a private folder in your own Google Drive.',
      preview: (
        <SurfaceCard tilt padding="p-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4 border-b border-[#DCE6EF] pb-4 dark:border-[#1B3350]">
              <span className="text-[16px] font-semibold">
                {isBn ? 'ব্যক্তিগত অ্যাকাউন্ট' : 'Private workspace'}
              </span>
              <span className="text-[13px] font-semibold text-[#0F7A46] dark:text-[#32D583]">
                {isBn ? 'সুরক্ষিত' : 'Protected'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 border-b border-[#DCE6EF] pb-4 dark:border-[#1B3350]">
              <span className="text-[16px] font-semibold">
                {isBn ? 'ডকুমেন্ট স্টোরেজ' : 'Document storage'}
              </span>
              <span className="text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                {isBn ? 'নিজের Google Drive' : 'Your Google Drive'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-[16px] font-semibold">
                {isBn ? 'কুইক ট্যুর' : 'Quick tour'}
              </span>
              <span className="text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                {isBn ? 'লগইন ছাড়াই দেখুন' : 'Try before signing in'}
              </span>
            </div>
          </div>
        </SurfaceCard>
      ),
    },
    {
      id: 'ai-assistant',
      icon: Sparkles,
      eyebrow: isBn ? 'সহপাঠী' : 'সহপাঠী (Shohopathi)',
      title: isBn
        ? 'নোটিশের ছবি দিলে পরীক্ষার রুটিন ক্যালেন্ডারে সাজিয়ে দেবে।'
        : 'Snap a notice photo, get your exam calendar ready.',
      description: isBn
        ? 'বাংলা বা English-এ লিখুন — নোটিশের ছবি আপলোড করুন, আজকের পরিকল্পনা সাজান অথবা ডেডলাইন পরীক্ষা করুন।'
        : 'Ask সহপাঠী in Bangla or English — upload a routine photo, plan your day, check deadlines, or ask anything about সময়মতো.',
      preview: (
        <div className="relative pt-4 pb-2">
          {/* Subtle floating blue-cyan mini badge */}
          <div className="sm-float-idle bg-brand-gradient pointer-events-none absolute -top-1 right-4 z-20 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-extrabold text-[#FFFFFF] shadow-[0_8px_20px_-6px_rgba(30,136,229,0.58)]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isBn ? 'প্রিভিউ' : 'Preview'}</span>
          </div>

          <SurfaceCard tilt altWave padding="p-6" className="relative overflow-hidden">
            <div className="flex items-center gap-3">
              <ShohopathiAvatarBadge size="md" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-2">
                  <p className="text-[16px] font-bold">সহপাঠী</p>
                  {!isBn && (
                    <span className="text-[12px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                      Shohopathi
                    </span>
                  )}
                </div>
                <p className="text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                  {isBn ? 'বাংলা · English' : 'Bangla · English'}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {[
                { label: isBn ? 'নোটিশের ছবি' : 'Notice photo', Icon: Camera },
                { label: isBn ? 'আজকের পরিকল্পনা' : 'Plan today', Icon: ListChecks },
                { label: isBn ? 'ডেডলাইন দেখুন' : 'Check deadlines', Icon: Clock },
              ].map(({ label, Icon }) => (
                <span
                  key={label}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE6EF] bg-[#F4F7FA] px-3 py-1.5 text-[12px] font-semibold text-[#102A43] dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-[#FFFFFF]"
                >
                  <Icon className="h-3.5 w-3.5 text-[#1E88E5] dark:text-[#29B6F6]" aria-hidden="true" />
                  {label}
                </span>
              ))}
            </div>

            <div className="mt-4 space-y-2 rounded-[22px] border border-[#DCE6EF] bg-[#F4F7FA]/80 p-3.5 dark:border-[#1B3350] dark:bg-[#050D1A]/70">
              <div className="flex items-center justify-between gap-2 text-[13px]">
                <span className="truncate font-semibold">
                  {isBn ? 'ডেটাবেজ সিস্টেমস (CSE-301)' : 'Database Systems (CSE-301)'}
                </span>
                <span className="shrink-0 tabular-nums font-semibold text-[#1565C0] dark:text-[#29B6F6]">
                  Jan 04 · 10:00
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[13px]">
                <span className="truncate font-semibold">
                  {isBn ? 'অপারেটিং সিস্টেমস (CSE-303)' : 'Operating Systems (CSE-303)'}
                </span>
                <span className="shrink-0 tabular-nums font-semibold text-[#1565C0] dark:text-[#29B6F6]">
                  Jan 07 · 10:00
                </span>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3">
              <span className="text-[12px] text-[#5B7186] dark:text-[#9FB3C8]">
                {isBn ? 'সহপাঠীকে কিছু জিজ্ঞাসা করুন...' : 'Ask Shohopathi anything...'}
              </span>
              <Link to="/register" className="shrink-0">
                <Button variant="lime" size="sm">
                  {isBn ? 'শুরু করুন' : 'Get Started'}
                  <ButtonArrowCircle tone="dark" />
                </Button>
              </Link>
            </div>
          </SurfaceCard>
        </div>
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-[#102A43] dark:bg-[#050D1A] dark:text-[#FFFFFF]">
      <LandingHeader />

      <main>
        {/* Mobile App Onboarding View (Planable Phone 1 style: curved ribbon + overlapping tilted cards + circled-word headline + Get Started arrow pill) */}
        <section className="mx-auto max-w-md space-y-6 overflow-x-clip px-5 pt-5 pb-20 md:hidden">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-semibold text-[#1565C0] dark:text-[#29B6F6]">
              {isBn ? 'সময়মতো অ্যাপ' : 'সময়মতো App'}
            </span>
            <Link
              to="/login"
              className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#5B7186] hover:text-[#102A43] dark:text-[#9FB3C8] dark:hover:text-[#FFFFFF]"
            >
              <span>{isBn ? 'লগইন' : 'Login'}</span>
              <span aria-hidden="true">→</span>
            </Link>
          </div>

          {/* Tilted Overlapping Glass & Blue–Cyan Cards Stage (Phone 1 motif) */}
          <div className="relative mx-auto flex h-[286px] w-full max-w-[340px] items-center justify-center">
            {/* Large soft curved backdrop swoop behind tilted cards */}
            <svg
              aria-hidden="true"
              viewBox="0 0 320 260"
              className="pointer-events-none absolute inset-0 h-full w-full text-[#1E88E5]/[0.11] dark:text-[#29B6F6]/[0.14]"
            >
              <path
                d="M42,22 C132,-12 276,20 250,104 C226,184 52,148 64,228 C72,262 198,256 290,218"
                fill="none"
                stroke="currentColor"
                strokeWidth="44"
                strokeLinecap="round"
              />
            </svg>

            {/* Cute Circular সহপাঠী Mascot Seal Top-Left */}
            <div className="sm-float-idle absolute top-2 left-2 z-30 flex h-[68px] w-[68px] items-center justify-center rounded-full border-2 border-[#29B6F6]/45 bg-[#FFFFFF] shadow-[0_12px_24px_-8px_rgba(30,136,229,0.42)] dark:bg-[#0C1B2E]">
              <ShohopathiAvatarBadge size="md" />
            </div>

            {/* Back Tilted Blue–Cyan Gradient Card */}
            <div className="bg-brand-gradient surface-card absolute left-3 bottom-7 z-10 w-[238px] -rotate-6 p-4 text-[#FFFFFF] shadow-[0_20px_38px_-14px_rgba(30,136,229,0.62)]">
              <p className="truncate text-[13px] font-extrabold">
                {isBn ? 'বিসিএস মক টেস্ট প্রস্তুতি' : 'Focus Block · BCS Review'}
              </p>
              <div className="mt-2 flex items-center gap-2 text-[11px] font-bold text-[#FFFFFF]/90">
                <span>{isBn ? '৪৮ঘ বাকি' : '48h alert'}</span>
                <span aria-hidden="true">·</span>
                <span>{isBn ? 'ডিসেম্বর ২৫' : 'Dec 25'}</span>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#050D1A]/25">
                  <div className="h-full w-3/4 rounded-full bg-[#FFFFFF]" />
                </div>
                <span className="text-[11px] font-extrabold tabular-nums">75%</span>
              </div>
            </div>

            {/* Front Tilted Translucent Glass Card */}
            <div className="surface-card wave-card-alt absolute right-1 top-6 z-20 w-[228px] rotate-[4deg] border border-[#DCE6EF]/80 bg-[#FFFFFF]/88 p-5 backdrop-blur-xl shadow-[0_22px_40px_-14px_rgba(16,42,67,0.22)] dark:border-[#29B6F6]/28 dark:bg-[#0E2038]/85 dark:shadow-[0_22px_44px_-14px_rgba(5,13,26,0.9)]">
              <div className="flex items-center justify-between gap-2">
                <span className="bg-brand-gradient inline-flex h-7 w-7 items-center justify-center rounded-full text-[#FFFFFF]">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="text-[11px] font-bold text-[#1565C0] dark:text-[#29B6F6]">
                  {isBn ? 'আজ' : 'Today'}
                </span>
              </div>
              <p className="mt-4 text-[17px] leading-[1.25] font-extrabold text-[#102A43] dark:text-[#FFFFFF]">
                {isBn ? 'আজকের কাজের তালিকা' : 'Daily Planner'}
              </p>
              <p className="mt-1 text-[12px] text-[#5B7186] dark:text-[#9FB3C8]">
                {isBn ? '৪টির মধ্যে ২টি শেষ' : '2 of 4 tasks done'}
              </p>
              <div className="mt-4 flex items-center gap-2">
                <StripedProgressBar percent={62} tone="brand" heightClass="h-2" />
                <span className="text-[11.5px] font-extrabold tabular-nums text-[#1565C0] dark:text-[#29B6F6]">
                  62%
                </span>
              </div>
            </div>
          </div>

          {/* Phone 1 Editorial Bold Headline with Circled Keyword + Mini Inline Icons */}
          <div className="sm-rise-in space-y-3">
            <h1 className="text-[34px] leading-[42px] font-extrabold tracking-tight text-[#102A43] dark:text-[#FFFFFF]">
              {isBn ? (
                <>
                  <span className="inline-block rounded-full border-2 border-[#1E88E5] px-3 py-0.5 dark:border-[#29B6F6]">
                    সময়মতো
                  </span>{' '}
                  সাজান{' '}
                  <span className="inline-flex translate-y-1 items-center -space-x-1.5 align-baseline">
                    <span className="bg-brand-gradient inline-flex h-7 w-7 items-center justify-center rounded-full text-[#FFFFFF]">
                      <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#DCE6EF] bg-[#FFFFFF] text-[#1565C0] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#29B6F6]">
                      <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </span>{' '}
                  প্রতিদিনের কাজ
                </>
              ) : (
                <>
                  Take{' '}
                  <span className="inline-block rounded-full border-2 border-[#1E88E5] px-3.5 py-0.5 dark:border-[#29B6F6]">
                    control
                  </span>
                  <br />
                  of{' '}
                  <span className="mx-1 inline-flex translate-y-1 items-center -space-x-1.5 align-baseline">
                    <span className="bg-brand-gradient inline-flex h-7 w-7 items-center justify-center rounded-full text-[#FFFFFF]">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#DCE6EF] bg-[#FFFFFF] text-[#1565C0] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#29B6F6]">
                      <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </span>{' '}
                  your schedule
                </>
              )}
            </h1>
            <p className="text-[14px] leading-[1.55] text-[#5B7186] dark:text-[#9FB3C8]">
              {isBn
                ? 'টাস্ক, ৪৮ ঘণ্টা→৬ ঘণ্টা ক্যালেন্ডার রিমাইন্ডার, সরকারি চাকরির উৎস এবং সহপাঠী — এক অ্যাপে।'
                : 'Tasks, exam deadlines, official job portals, free-text expenses, and সহপাঠী.'}
            </p>
          </div>

          {/* Phone 1 Pill CTA with Docked Right Arrow Circle */}
          <div className="space-y-3 pt-1">
            <Link
              to="/register"
              className="sm-btn sm-btn-brand bg-brand-gradient flex min-h-[54px] w-full items-center justify-between rounded-full pl-6 pr-1.5 text-[16px] font-extrabold text-[#FFFFFF] shadow-[0_14px_30px_-8px_rgba(30,136,229,0.58)]"
            >
              <span>{isBn ? 'শুরু করুন' : 'Get Started'}</span>
              <span
                aria-hidden="true"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-[#050D1A] text-[#FFFFFF] shadow-sm"
              >
                <span className="sm-arrow-slide inline-block">→</span>
              </span>
            </Link>

            <div className="flex items-center justify-center gap-3">
              <Link to="/login" className="flex-1">
                <Button variant="secondary" size="md" className="w-full">
                  {isBn ? 'লগইন' : 'Login'}
                </Button>
              </Link>
              <PwaInstallButton variant="secondary" alwaysShowGuide />
            </div>
          </div>
        </section>

        {/* Desktop Organised Web Landing Layout */}
        <div className="hidden md:block">
        {/* Hero: Left staggered word-rise headline + CTA arrow slide, Right floating parallax 3D Today card */}
        <section className="mx-auto max-w-[1200px] overflow-x-clip px-6 py-12 lg:px-10 lg:py-24">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1.18fr_0.82fr]">
            <div>
              <h1 className="text-balance text-[36px] leading-[44px] font-extrabold tracking-tight sm:text-[48px] sm:leading-[56px]">
                {headlineWords.map((word, idx) => (
                  <span
                    key={`${word}-${idx}`}
                    style={{ animationDelay: `${idx * 60}ms` }}
                    className="sm-word-rise mr-[0.26em] last:mr-0"
                  >
                    {word}
                  </span>
                ))}
              </h1>
              <p
                style={{ animationDelay: '260ms' }}
                className="sm-rise-in mt-6 max-w-xl text-[16px] leading-[1.55] font-normal text-[#5B7186] dark:text-[#9FB3C8]"
              >
                {isBn
                  ? 'বাংলাদেশি শিক্ষার্থী ও চাকরিপ্রার্থীদের জন্য একটি শান্ত কমান্ড সেন্টার — আজকের কাজ, পরীক্ষার রুটিন, সরকারি চাকরির উৎস এবং খরচ এক সাথে।'
                  : 'One calm place for Bangladeshi students and job-seekers to see today’s tasks, exam deadlines, official job sources, and monthly expenses in three seconds.'}
              </p>

              <div
                style={{ animationDelay: '360ms' }}
                className="sm-rise-in mt-8 flex flex-wrap items-center gap-4"
              >
                <Link to="/register">
                  <Button variant="lime" size="lg">
                    {isBn ? 'শুরু করুন' : 'Get Started'}
                    <ButtonArrowCircle tone="dark" />
                  </Button>
                </Link>
                <Link to="/login">
                  <Button variant="secondary" size="lg">
                    {isBn ? 'লগইন' : 'Login'}
                  </Button>
                </Link>
                <PwaInstallButton variant="secondary" />
              </div>
            </div>

            {/* Sole 3D tilt Today ring card + layered pointer/scroll parallax mini cards */}
            <HeroParallaxStage
              floatingTopLeft={
                <div className="sm-pop-in surface-card flex items-center gap-3 rounded-[20px] border border-[#DCE6EF] bg-[#FFFFFF] px-4 py-3 dark:border-[#1B3350] dark:bg-[#0C1B2E]" style={{ animationDelay: '320ms' }}>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1E88E5]/12 text-[#1E88E5] dark:bg-[#29B6F6]/18 dark:text-[#29B6F6]">
                    <Bell className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="text-left">
                    <p className="text-[12px] leading-tight font-semibold text-[#102A43] dark:text-[#FFFFFF]">
                      {isBn ? '৪৮ ঘণ্টা বাকি' : '48h reminder'}
                    </p>
                    <p className="text-[11px] leading-tight text-[#5B7186] dark:text-[#9FB3C8]">
                      {isBn ? 'বিসিএস মক টেস্ট' : 'BCS mock test'}
                    </p>
                  </div>
                </div>
              }
              floatingBottomRight={
                <div className="sm-pop-in surface-card flex items-center gap-3 rounded-[20px] border border-[#DCE6EF] bg-[#FFFFFF] px-4 py-3 dark:border-[#1B3350] dark:bg-[#0C1B2E]" style={{ animationDelay: '460ms' }}>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE6EF] bg-[#F4F7FA] text-[#102A43] dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-[#29B6F6]">
                    <Briefcase className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="text-left">
                    <p className="text-[12px] leading-tight font-extrabold tabular-nums text-[#102A43] dark:text-[#FFFFFF]">
                      {CURATED_BD_JOB_SOURCES.length} {isBn ? 'উৎস' : 'official'}
                    </p>
                    <p className="text-[11px] leading-tight text-[#5B7186] dark:text-[#9FB3C8]">
                      {isBn ? 'সরকারি ও ব্যাংক' : 'Govt & bank portals'}
                    </p>
                  </div>
                </div>
              }
            >
              <TodayRingCard
                label={isBn ? 'আজকের লক্ষ্য' : 'Today'}
                headline={isBn ? '৪টির মধ্যে ২টি শেষ' : '2 of 4 done'}
                done={2}
                total={4}
                caption={isBn ? 'আজকের অগ্রগতি এক নজরে' : 'Your day at a single glance'}
                nextItem={
                  isBn
                    ? 'পরবর্তী: বিসিএস মক উত্তরপত্র জমা'
                    : 'Next: Submit BCS mock answer script'
                }
                chips={['B', 'A', 'J']}
              />
            </HeroParallaxStage>
          </div>
        </section>

        {/* Slow Feature Marquee Strip */}
        <FeatureMarquee items={marqueeItems} />

        {/* 3 Alternating Feature Rows with Scroll Reveal + subtle 3D tilt */}
        <section
          id="features"
          className="py-12 lg:py-24"
        >
          <div className="mx-auto max-w-[1200px] space-y-12 px-6 lg:space-y-24 lg:px-10">
            {featureRows.map((row, idx) => {
              const Icon = row.icon;
              const reversed = idx % 2 === 1;
              return (
                <ScrollReveal key={row.id} delay={idx * 60}>
                  <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-2 lg:gap-12">
                    <div className={reversed ? 'lg:order-2' : ''}>
                      <div className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-[#DCE6EF] bg-[#FFFFFF] text-[#102A43] shadow-sm dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF]">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <p className="mt-4 text-[13px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                        {row.eyebrow}
                      </p>
                      <h2 className="mt-2 text-balance text-[28px] leading-[36px] font-extrabold tracking-tight sm:text-[32px] sm:leading-[40px]">
                        {row.title}
                      </h2>
                      <p className="mt-4 max-w-lg text-[16px] leading-[1.55] font-normal text-[#5B7186] dark:text-[#9FB3C8]">
                        {row.description}
                      </p>
                    </div>
                    <div className={reversed ? 'lg:order-1' : ''}>{row.preview}</div>
                  </div>
                </ScrollReveal>
              );
            })}
          </div>
        </section>

        {/* Job Directory Strip */}
        <section className="border-t border-[#DCE6EF] py-12 dark:border-[#1B3350] lg:py-16">
          <div className="mx-auto max-w-[1200px] px-6 lg:px-10">
            <ScrollReveal>
              <SurfaceCard tilt padding="p-6 sm:p-8">
                <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
                  <div className="flex items-start gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#DCE6EF] bg-[#F4F7FA] text-[#1E88E5] dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-[#29B6F6]">
                      <Briefcase className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="text-[28px] leading-[36px] font-extrabold tracking-tight">
                        <AnimatedValue value={CURATED_BD_JOB_SOURCES.length} />
                        {isBn ? 'টি অফিশিয়াল চাকরির উৎস' : ' official job sources'}
                      </h2>
                      <p className="mt-2 max-w-xl text-[16px] leading-[1.55] text-[#5B7186] dark:text-[#9FB3C8]">
                        {isBn
                          ? 'BPSC, বাংলাদেশ ব্যাংক, মন্ত্রণালয়, পাবলিক বিশ্ববিদ্যালয় ও NTRCA সহ যাচাইকৃত সরকারি পোর্টাল ডিরেক্টরি।'
                          : 'Direct links to BPSC, Bangladesh Bank, ministries, public universities, NTRCA, and more. Always apply on the official site.'}
                      </p>
                    </div>
                  </div>
                  <Link to="/sources" className="shrink-0">
                    <Button variant="secondary" size="md">
                      {isBn ? 'ডিরেক্টরি খুলুন' : 'Browse directory'}
                      <ButtonArrowCircle tone="lime" />
                    </Button>
                  </Link>
                </div>
              </SurfaceCard>
            </ScrollReveal>
          </div>
        </section>
        </div>
      </main>

      <SiteFooter />
      <FloatingAiButton mode="public" />
    </div>
  );
}
