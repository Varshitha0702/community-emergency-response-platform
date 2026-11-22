import React from 'react';
import {
  ShieldAlert,
  Radio,
  Shield,
  HeartHandshake,
  Building2,
  AlertOctagon,
  ArrowRight,
  LogIn,
  UserPlus,
  CheckCircle2,
  Clock,
  MapPin,
  PhoneCall,
  Volume2,
  Users,
  Sparkles,
  ChevronRight,
  Eye,
  Activity,
  Heart,
  BadgeCheck,
} from 'lucide-react';
import { CerpMascot } from './CerpMascot';
import { PwaInstallButton } from './PwaInstallButton';

interface LandingPageProps {
  onOpenAuthModal: (mode?: 'login' | 'register' | 'welcome') => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onOpenAuthModal }) => {
  return (
    <div className="w-full min-h-screen text-slate-900 dark:text-slate-100 selection:bg-red-500 selection:text-white">
      {/* --- HERO SECTION --- */}
      <section className="relative overflow-hidden pt-8 pb-16 sm:pt-14 sm:pb-24 lg:pt-20 lg:pb-28">
        {/* Subtle Ambient Background Gradients */}
        <div className="absolute inset-0 pointer-events-none -z-10">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-96 bg-gradient-to-b from-red-500/10 via-rose-500/5 to-transparent blur-3xl opacity-70 dark:opacity-40" />
          <div className="absolute top-32 -left-20 w-72 h-72 rounded-full bg-red-600/10 dark:bg-red-600/5 blur-3xl" />
          <div className="absolute top-48 -right-20 w-72 h-72 rounded-full bg-amber-500/10 dark:bg-amber-500/5 blur-3xl" />
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
            {/* Left Column: Headlines & CTAs */}
            <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
              {/* Trust Badge / Status Element */}
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 shadow-xs">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600" />
                </span>
                <span className="text-xs font-semibold text-red-700 dark:text-red-300 tracking-wide uppercase">
                  Your Community. Your Safety. Connected.
                </span>
              </div>

              {/* Main Headline */}
              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.15]">
                Every Second Matters.{' '}
                <span className="bg-gradient-to-r from-red-600 via-rose-600 to-amber-600 bg-clip-text text-transparent">
                  Every Response Counts.
                </span>
              </h1>

              {/* Supporting Text */}
              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-2xl mx-auto lg:mx-0 leading-relaxed font-normal">
                A smarter community emergency response platform connecting residents, security teams, volunteers and guardians for faster, coordinated emergency assistance.
              </p>

              {/* CTA Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5 pt-2">
                <button
                  type="button"
                  onClick={() => onOpenAuthModal('register')}
                  className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-red-600 hover:bg-red-700 active:scale-98 text-white font-bold text-sm shadow-lg shadow-red-600/25 flex items-center justify-center gap-2.5 transition-all duration-200 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Get Started</span>
                  <ArrowRight className="w-4 h-4 ml-1" />
                </button>

                <button
                  type="button"
                  onClick={() => onOpenAuthModal('login')}
                  className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold text-sm shadow-xs flex items-center justify-center gap-2 transition-all duration-200 cursor-pointer"
                >
                  <LogIn className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  <span>Sign In</span>
                </button>

                <PwaInstallButton className="w-full sm:w-auto px-5 py-3.5 rounded-xl font-bold" />
              </div>

              {/* Quick Jump Links */}
              <div className="pt-4 flex items-center justify-center lg:justify-start gap-4 text-xs font-medium text-slate-500 dark:text-slate-400">
                <a href="#features" className="hover:text-red-600 dark:hover:text-red-400 transition-colors">
                  Platform Features &darr;
                </a>
                <span>&bull;</span>
                <a href="#how-it-works" className="hover:text-red-600 dark:hover:text-red-400 transition-colors">
                  How It Works &darr;
                </a>
                <span>&bull;</span>
                <a href="#roles" className="hover:text-red-600 dark:hover:text-red-400 transition-colors">
                  Role Preview &darr;
                </a>
              </div>
            </div>

            {/* Right Column: Friendly CERP Mascot Visual */}
            <div className="lg:col-span-5 flex items-center justify-center">
              <CerpMascot />
            </div>
          </div>
        </div>
      </section>

      {/* --- PLATFORM FEATURES SECTION --- */}
      <section id="features" className="py-16 sm:py-20 bg-slate-50/80 dark:bg-slate-900/50 border-y border-slate-200/80 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-3 mb-12 sm:mb-16">
            <h2 className="text-xs font-bold uppercase tracking-wider text-red-600 dark:text-red-400">
              Core Capabilities
            </h2>
            <p className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Engineered for Rapid Response When Seconds Count
            </p>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
              A comprehensive safety architecture uniting residents, family guardians, security personnel, and trained volunteers.
            </p>
          </div>

          {/* 4 Feature Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Feature 1: One-Tap Emergency SOS */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs hover:shadow-md hover:border-red-500/50 dark:hover:border-red-500/50 transition-all duration-300 flex flex-col justify-between group">
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-xl bg-red-100 dark:bg-red-950/70 text-red-600 dark:text-red-400 flex items-center justify-center group-hover:scale-105 transition-transform duration-300 shadow-xs">
                  <Radio className="w-6 h-6" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    One-Tap Emergency SOS
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Report emergencies quickly and share relevant location information.
                  </p>
                </div>
                <ul className="space-y-1.5 text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                    <span>Instant panic trigger for Medical, Fire &amp; Safety</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                    <span>Exact apartment unit &amp; device GPS location</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                    <span>Simultaneous cross-device siren broadcast</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Feature 2: Guardian Alert System */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs hover:shadow-md hover:border-amber-500/50 dark:hover:border-amber-500/50 transition-all duration-300 flex flex-col justify-between group">
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 flex items-center justify-center group-hover:scale-105 transition-transform duration-300 shadow-xs">
                  <Shield className="w-6 h-6" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    Guardian Alert System
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Keep guardians informed through emergency escalation and status updates.
                  </p>
                </div>
                <ul className="space-y-1.5 text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Multi-tier guardian escalation ladder</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Automated timeouts for elderly and children</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Direct SMS and push escalation alerts</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Feature 3: Security Operations */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs hover:shadow-md hover:border-blue-500/50 dark:hover:border-blue-500/50 transition-all duration-300 flex flex-col justify-between group">
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-xl bg-blue-100 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center group-hover:scale-105 transition-transform duration-300 shadow-xs">
                  <Building2 className="w-6 h-6" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    Security Operations
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Help security staff monitor incidents and coordinate emergency responses.
                  </p>
                </div>
                <ul className="space-y-1.5 text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>Central gatehouse incident command console</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>Audible siren alarms with fast mute/acknowledgment</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>Gate clearance for ambulances and fire trucks</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Feature 4: Community Volunteer Network */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs hover:shadow-md hover:border-emerald-500/50 dark:hover:border-emerald-500/50 transition-all duration-300 flex flex-col justify-between group">
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center group-hover:scale-105 transition-transform duration-300 shadow-xs">
                  <HeartHandshake className="w-6 h-6" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    Community Volunteer Network
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Connect residents with available volunteers for assistance.
                  </p>
                </div>
                <ul className="space-y-1.5 text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Nearby neighbor volunteers trained in first aid</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Real-time availability toggles (Available / Busy)</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Support for minor falls, mobility &amp; wellness checks</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* --- HOW IT WORKS SECTION --- */}
      <section id="how-it-works" className="py-16 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-3 mb-14 sm:mb-20">
            <h2 className="text-xs font-bold uppercase tracking-wider text-red-600 dark:text-red-400">
              Clear Three-Step Workflow
            </h2>
            <p className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              How ResQCommunity Coordinates Life-Saving Care
            </p>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
              From the instant an alert is triggered to safe on-site resolution.
            </p>
          </div>

          {/* Connected 3 Steps */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
            {/* Step 1: Report */}
            <div className="relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-7 shadow-xs hover:shadow-md transition-all space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-4xl font-black text-red-600/30 dark:text-red-500/20 font-mono">
                  01
                </span>
                <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center font-bold">
                  <Radio className="w-5 h-5" />
                </div>
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                  Report
                </h3>
                <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                  A resident reports an emergency.
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
                  With a single tap from mobile or desktop, the resident signals danger. The platform instantly broadcasts their verified apartment number, medical vitals, and emergency contacts.
                </p>
              </div>
            </div>

            {/* Step 2: Coordinate */}
            <div className="relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-7 shadow-xs hover:shadow-md transition-all space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-4xl font-black text-amber-600/30 dark:text-amber-500/20 font-mono">
                  02
                </span>
                <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
                  <Users className="w-5 h-5" />
                </div>
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                  Coordinate
                </h3>
                <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                  Admins and security teams coordinate the response.
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
                  Security staff hear the loud audible siren, verify incident details, dispatch patrol officers, and assign eligible on-duty volunteers while guardians receive instant escalations.
                </p>
              </div>
            </div>

            {/* Step 3: Respond */}
            <div className="relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-7 shadow-xs hover:shadow-md transition-all space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-4xl font-black text-emerald-600/30 dark:text-emerald-500/20 font-mono">
                  03
                </span>
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                  Respond
                </h3>
                <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  Volunteers and responders provide assistance.
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
                  Responders reach the unit swiftly with first-aid kits, maintain live communication through emergency chat, guide external emergency services, and mark the incident resolved.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* --- ROLE-BASED PLATFORM PREVIEW --- */}
      <section id="roles" className="py-16 sm:py-20 bg-slate-50/80 dark:bg-slate-900/50 border-t border-slate-200/80 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-3 mb-12 sm:mb-16">
            <h2 className="text-xs font-bold uppercase tracking-wider text-red-600 dark:text-red-400">
              Role-Based Access
            </h2>
            <p className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Tailored Portals for Every Member of the Society
            </p>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
              Customized interfaces designed for the distinct responsibilities of each emergency participant.
            </p>
          </div>

          {/* 4 Role Preview Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Role 1: Residents */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-1 rounded-md bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300 font-bold text-[10px] uppercase">
                  Resident Portal
                </span>
                <ShieldAlert className="w-4 h-4 text-red-600" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Residents
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Empowered with one-tap emergency triggers, family guardian management, confidential medical vital notes, and non-emergency community help requests.
              </p>
            </div>

            {/* Role 2: Security Staff */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-1 rounded-md bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 font-bold text-[10px] uppercase">
                  Security Desk
                </span>
                <Building2 className="w-4 h-4 text-blue-600" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Security Staff
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Equipped with live gatehouse alarm monitors, incident triage tools, patrol dispatch capabilities, and gate access clearance for arriving ambulances.
              </p>
            </div>

            {/* Role 3: Volunteers */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-1 rounded-md bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 font-bold text-[10px] uppercase">
                  First Responders
                </span>
                <HeartHandshake className="w-4 h-4 text-emerald-600" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Volunteers
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Vetted neighbors who toggle their on-duty availability, accept assigned incidents, administer immediate first aid, and support mobility requests.
              </p>
            </div>

            {/* Role 4: Administrators & Guardians */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-1 rounded-md bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 font-bold text-[10px] uppercase">
                  Management &amp; Family
                </span>
                <Users className="w-4 h-4 text-purple-600" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Admins &amp; Guardians
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Society managers oversee incident assignment policies and logs, while family guardians receive direct automated escalations and live tracking.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* --- FINAL CALL TO ACTION --- */}
      <section className="relative py-16 sm:py-24 overflow-hidden">
        {/* Ambient Red Glow */}
        <div className="absolute inset-0 pointer-events-none -z-10 flex items-center justify-center">
          <div className="w-96 h-96 rounded-full bg-red-600/10 dark:bg-red-600/15 blur-3xl" />
        </div>

        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
          <div className="w-14 h-14 rounded-2xl bg-red-600 text-white flex items-center justify-center mx-auto shadow-xl shadow-red-600/30">
            <ShieldAlert className="w-7 h-7" />
          </div>

          <h2 className="text-3xl sm:text-5xl font-black text-slate-900 dark:text-white tracking-tight">
            Safety Works Better Together.
          </h2>

          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-xl mx-auto leading-relaxed">
            Connect your residential society with instant SOS alerts, automated guardian escalation, and organized community first-aid responders today.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-3">
            <button
              type="button"
              onClick={() => onOpenAuthModal('register')}
              className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-red-600 hover:bg-red-700 active:scale-98 text-white font-bold text-sm shadow-xl shadow-red-600/25 flex items-center justify-center gap-2 transition-all duration-200 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Get Started</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenAuthModal('login')}
              className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold text-sm shadow-xs flex items-center justify-center gap-2 transition-all duration-200 cursor-pointer"
            >
              <LogIn className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <span>Sign In</span>
            </button>
          </div>

          <p className="text-[11px] text-slate-400 dark:text-slate-500 pt-4">
            ResQCommunity Emergency Response Platform &bull; Built for residential societies and gated communities.
          </p>
        </div>
      </section>
    </div>
  );
};
