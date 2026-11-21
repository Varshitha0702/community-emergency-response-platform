import React, { useState } from 'react';
import {
  ShieldAlert,
  Bell,
  Building,
  CheckCircle2,
  ChevronDown,
  Radio,
  User as UserIcon,
  LogIn,
  LogOut,
  Volume2,
  VolumeX,
  Shield,
  HelpCircle,
  Menu,
  X,
} from 'lucide-react';
import { User } from '../types/api';
import { emergencyAlarm } from '../services/audio';
import { PwaInstallButton } from './PwaInstallButton';

interface HeaderProps {
  currentUser: User | null;
  unreadNotificationsCount: number;
  onNavigateNotifications: () => void;
  activeIncidentsCount: number;
  onOpenAuthModal: (mode?: 'login' | 'register') => void;
  onLogout: () => void;
  onOpenChecklist?: () => void;
  onNavigateProfile?: () => void;
  isFirebaseConnected?: boolean;
  isMobileMenuOpen?: boolean;
  onToggleMobileMenu?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentUser,
  unreadNotificationsCount,
  onNavigateNotifications,
  activeIncidentsCount,
  onOpenAuthModal,
  onLogout,
  onOpenChecklist,
  onNavigateProfile,
  isFirebaseConnected = true,
  isMobileMenuOpen = false,
  onToggleMobileMenu,
}) => {
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [isSirenActive, setIsSirenActive] = useState(false);

  const toggleEmergencySirenTest = () => {
    emergencyAlarm.unlockAudio();
    if (isSirenActive) {
      emergencyAlarm.stopEmergencySiren();
      setIsSirenActive(false);
    } else {
      emergencyAlarm.playEmergencySiren();
      setIsSirenActive(true);
      // Auto-stop siren test after 4 seconds
      setTimeout(() => {
        emergencyAlarm.stopEmergencySiren();
        setIsSirenActive(false);
      }, 4000);
    }
  };

  const getRoleBadge = (role?: string) => {
    switch (role) {
      case 'RESIDENT':
        return 'bg-red-500/20 text-red-400 border-red-500/30';
      case 'GUARDIAN':
        return 'bg-amber-500/20 text-amber-400 border-amber-500/30';
      case 'SECURITY_STAFF':
        return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
      case 'VOLUNTEER':
        return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30';
      case 'SOCIETY_ADMIN':
      case 'PLATFORM_ADMIN':
        return 'bg-purple-500/20 text-purple-400 border-purple-500/30';
      default:
        return 'bg-slate-700 text-slate-300 border-slate-600';
    }
  };

  return (
    <header className="bg-slate-900 border-b border-slate-800 text-white sticky top-0 z-40">
      <div className="w-full px-3 sm:px-6 lg:px-8 xl:px-10">
        <div className="flex items-center justify-between h-16">
          {/* Brand Logo & Name */}
          <div className="flex items-center space-x-2.5 sm:space-x-3 min-w-0">
            {onToggleMobileMenu && (
              <button
                type="button"
                onClick={onToggleMobileMenu}
                className="md:hidden p-2 -ml-1 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 focus:outline-none transition-colors shrink-0"
                aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              >
                {isMobileMenuOpen ? <X className="w-5 h-5 text-red-400" /> : <Menu className="w-5 h-5" />}
              </button>
            )}
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-red-600 flex items-center justify-center text-white shadow-md shadow-red-600/30 shrink-0">
              <ShieldAlert className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-bold text-sm sm:text-base tracking-tight text-white flex items-center gap-2">
                <span className="truncate">ResQCommunity</span>
                <span className="hidden sm:inline-block text-[10px] font-semibold bg-red-500/20 text-red-400 border border-red-500/30 px-2 py-0.5 rounded uppercase shrink-0">
                  Emergency Response
                </span>
              </h1>
              <p className="text-[11px] sm:text-xs text-slate-400 flex items-center gap-1.5 truncate">
                <Building className="w-3 h-3 text-slate-400 shrink-0" />
                <span className="truncate max-w-[130px] sm:max-w-xs md:max-w-none">
                  {currentUser?.resident_profile?.society_details?.name ||
                    currentUser?.society_name ||
                    'Palm Meadows Estates'}
                </span>
              </p>
            </div>
          </div>

          {/* Action Tools & User Account */}
          <div className="flex items-center space-x-1.5 sm:space-x-2.5 md:space-x-3 shrink-0">
            {/* Siren Loud Alarm Test Button */}
            <button
              type="button"
              onClick={toggleEmergencySirenTest}
              className={`px-2 sm:px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-all shrink-0 ${
                isSirenActive
                  ? 'bg-red-600 border-red-500 text-white animate-bounce'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white hover:bg-slate-700'
              }`}
              title="Test Web Audio Emergency Alarm Siren"
            >
              {isSirenActive ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
              <span className="hidden md:inline">{isSirenActive ? 'Mute Siren' : 'Test Siren'}</span>
            </button>

            {/* PWA Install App Button (Milestone 3 Requirement 10) */}
            <PwaInstallButton />

            {/* Firebase Live Cross-Device Sync Indicator */}
            {isFirebaseConnected && (
              <div
                className="hidden lg:flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 rounded-full text-[10px] font-semibold text-emerald-400 shrink-0"
                title="Firebase Firestore live listener active for sub-second cross-device sounding"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                <span>Firebase Live Sync</span>
              </div>
            )}

            {/* Active Incident Live Pulse */}
            {activeIncidentsCount > 0 && (
              <div className="flex items-center gap-1.5 bg-red-600/20 border border-red-500/40 px-2 sm:px-2.5 py-1 rounded-full text-xs font-semibold text-red-400 animate-pulse shrink-0">
                <Radio className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{activeIncidentsCount} Live SOS</span>
                <span className="sm:hidden">{activeIncidentsCount} SOS</span>
              </div>
            )}

            {/* Notifications */}
            <button
              onClick={onNavigateNotifications}
              className="relative p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
              title="Notifications"
            >
              <Bell className="w-5 h-5" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center animate-pulse">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>

            {/* Authenticated User Menu or Sign In */}
            {currentUser ? (
              <div className="relative">
                <button
                  onClick={() => setShowUserMenu(!showUserMenu)}
                  className="flex items-center space-x-2.5 bg-slate-800/90 hover:bg-slate-800 border border-slate-700 px-3 py-1.5 rounded-xl text-xs transition-colors"
                >
                  {currentUser.photo_url ? (
                    <img
                      src={currentUser.photo_url}
                      alt={currentUser.username}
                      className="w-7 h-7 rounded-lg object-cover border border-emerald-500/40"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-lg bg-red-600/30 border border-red-500/40 flex items-center justify-center text-red-300 font-bold text-xs uppercase">
                      {currentUser.first_name?.[0] || currentUser.username?.[0] || 'U'}
                    </div>
                  )}
                  <div className="text-left hidden sm:block">
                    <p className="font-semibold text-slate-100 leading-tight flex items-center gap-1.5">
                      <span>{currentUser.first_name} {currentUser.last_name}</span>
                      {currentUser.auth_provider === 'google' && (
                        <span className="text-[9px] bg-blue-500/20 text-blue-300 border border-blue-500/30 px-1 rounded font-normal">
                          Google
                        </span>
                      )}
                    </p>
                    <p className="text-[10px] text-slate-400 font-mono">
                      {currentUser.primary_role.replace('_', ' ')}
                    </p>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {/* Dropdown Menu */}
                {showUserMenu && (
                  <div className="absolute right-0 mt-2 w-72 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl py-2 z-50 text-xs animate-fadeIn">
                    <div className="px-4 py-2.5 border-b border-slate-800 space-y-1">
                      <div className="font-bold text-slate-100 text-sm flex items-center justify-between">
                        <span>{currentUser.first_name} {currentUser.last_name}</span>
                        {currentUser.auth_provider === 'google' && (
                          <span className="text-[9px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded font-mono">
                            Firebase Auth
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono truncate">
                        {currentUser.email || currentUser.username}
                      </div>
                      <div className="pt-1 flex items-center gap-1.5 flex-wrap">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${getRoleBadge(currentUser.primary_role)}`}>
                          {currentUser.primary_role.replace('_', ' ')}
                        </span>
                        {currentUser.is_phone_verified && (
                          <span className="text-[10px] text-emerald-400 font-medium flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Phone Verified
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="py-1">
                      {onNavigateProfile && (
                        <button
                          onClick={() => { setShowUserMenu(false); onNavigateProfile(); }}
                          className="w-full text-left px-4 py-2 text-slate-300 hover:bg-slate-800 hover:text-white flex items-center gap-2"
                        >
                          <UserIcon className="w-4 h-4 text-slate-400" />
                          <span>Profile &amp; Emergency Vitals</span>
                        </button>
                      )}
                      {onOpenChecklist && (
                        <button
                          onClick={() => { setShowUserMenu(false); onOpenChecklist(); }}
                          className="w-full text-left px-4 py-2 text-slate-300 hover:bg-slate-800 hover:text-white flex items-center gap-2"
                        >
                          <HelpCircle className="w-4 h-4 text-amber-400" />
                          <span>Onboarding Checklist</span>
                        </button>
                      )}
                    </div>

                    <div className="border-t border-slate-800 pt-1">
                      <button
                        onClick={() => { setShowUserMenu(false); onLogout(); }}
                        className="w-full text-left px-4 py-2 text-red-400 hover:bg-red-500/10 flex items-center gap-2 font-semibold"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenAuthModal('login')}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs transition-colors flex items-center gap-1.5"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign In / Google</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuthModal('register')}
                  className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-xs shadow-md shadow-red-600/20 transition-colors hidden sm:flex items-center gap-1.5"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Register</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
