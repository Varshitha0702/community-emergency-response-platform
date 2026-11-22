import React from 'react';
import {
  LayoutDashboard,
  ShieldAlert,
  AlertTriangle,
  Building2,
  HeartHandshake,
  Bell,
  User,
  ShieldCheck,
  LucideIcon,
} from 'lucide-react';
import { User as UserType } from '../types/api';

export interface NavItemConfig {
  id: string;
  label: string;
  icon: LucideIcon;
  isEmergency?: boolean;
  badge?: number | string | null;
  badgeColor?: string;
}

export function getRoleNavItems(
  currentUser: UserType | null,
  activeIncidentsCount: number = 0,
  unreadNotificationsCount: number = 0,
  openCommunityRequestsCount: number = 0
): NavItemConfig[] {
  const isSocietyAdmin =
    currentUser?.primary_role === 'SOCIETY_ADMIN' ||
    currentUser?.primary_role === 'PLATFORM_ADMIN';
  const isSecurityStaff = currentUser?.primary_role === 'SECURITY_STAFF';
  const isResident = currentUser?.primary_role === 'RESIDENT';
  const isGuardian = currentUser?.primary_role === 'GUARDIAN';
  const isVolunteer = currentUser?.primary_role === 'VOLUNTEER';

  if (isSocietyAdmin) {
    return [
      {
        id: 'dashboard',
        label: 'Dashboard',
        icon: LayoutDashboard,
        badge: null,
      },
      {
        id: 'admin',
        label: 'Admin Console',
        icon: Building2,
        badge: null,
      },
      {
        id: 'incidents',
        label: 'Incidents & Alerts',
        icon: AlertTriangle,
        badge: activeIncidentsCount > 0 ? activeIncidentsCount : null,
        badgeColor: 'bg-[#EF4444] text-white',
      },
      {
        id: 'community-requests',
        label: 'Community Assistance',
        icon: HeartHandshake,
        badge: openCommunityRequestsCount > 0 ? openCommunityRequestsCount : null,
        badgeColor: 'bg-[#0D9488] text-white',
      },
      {
        id: 'notifications',
        label: 'Notifications',
        icon: Bell,
        badge: unreadNotificationsCount > 0 ? unreadNotificationsCount : null,
        badgeColor: 'bg-[#F59E0B] text-slate-950 font-bold',
      },
    ];
  }

  if (isSecurityStaff) {
    return [
      {
        id: 'dashboard',
        label: 'Dashboard',
        icon: LayoutDashboard,
        badge: null,
      },
      {
        id: 'security-soc',
        label: 'Security Operations',
        icon: ShieldCheck,
        badge: activeIncidentsCount > 0 ? `${activeIncidentsCount}` : null,
        badgeColor: 'bg-[#EF4444] text-white',
      },
      {
        id: 'notifications',
        label: 'Notifications',
        icon: Bell,
        badge: unreadNotificationsCount > 0 ? unreadNotificationsCount : null,
        badgeColor: 'bg-[#F59E0B] text-slate-950 font-bold',
      },
      {
        id: 'profile',
        label: 'My Profile',
        icon: User,
        badge: null,
      },
    ];
  }

  if (isResident) {
    return [
      {
        id: 'dashboard',
        label: 'Dashboard',
        icon: LayoutDashboard,
        badge: null,
      },
      {
        id: 'sos',
        label: 'SOS Emergency',
        icon: ShieldAlert,
        isEmergency: true,
        badge: null,
      },
      {
        id: 'incidents',
        label: 'Incidents & Alerts',
        icon: AlertTriangle,
        badge: activeIncidentsCount > 0 ? activeIncidentsCount : null,
        badgeColor: 'bg-[#EF4444] text-white',
      },
      {
        id: 'community-requests',
        label: 'Community Assistance',
        icon: HeartHandshake,
        badge: openCommunityRequestsCount > 0 ? openCommunityRequestsCount : null,
        badgeColor: 'bg-[#0D9488] text-white',
      },
      {
        id: 'notifications',
        label: 'Notifications',
        icon: Bell,
        badge: unreadNotificationsCount > 0 ? unreadNotificationsCount : null,
        badgeColor: 'bg-[#F59E0B] text-slate-950 font-bold',
      },
    ];
  }

  if (isGuardian) {
    return [
      {
        id: 'dashboard',
        label: 'Dashboard',
        icon: LayoutDashboard,
        badge: null,
      },
      {
        id: 'incidents',
        label: 'Incidents & Alerts',
        icon: AlertTriangle,
        badge: activeIncidentsCount > 0 ? activeIncidentsCount : null,
        badgeColor: 'bg-[#EF4444] text-white',
      },
      {
        id: 'notifications',
        label: 'Notifications',
        icon: Bell,
        badge: unreadNotificationsCount > 0 ? unreadNotificationsCount : null,
        badgeColor: 'bg-[#F59E0B] text-slate-950 font-bold',
      },
      {
        id: 'profile',
        label: 'My Profile',
        icon: User,
        badge: null,
      },
    ];
  }

  if (isVolunteer) {
    return [
      {
        id: 'dashboard',
        label: 'Dashboard',
        icon: LayoutDashboard,
        badge: null,
      },
      {
        id: 'incidents',
        label: 'Incidents & Alerts',
        icon: AlertTriangle,
        badge: activeIncidentsCount > 0 ? activeIncidentsCount : null,
        badgeColor: 'bg-[#EF4444] text-white',
      },
      {
        id: 'community-requests',
        label: 'Community Assistance',
        icon: HeartHandshake,
        badge: openCommunityRequestsCount > 0 ? openCommunityRequestsCount : null,
        badgeColor: 'bg-[#0D9488] text-white',
      },
      {
        id: 'notifications',
        label: 'Notifications',
        icon: Bell,
        badge: unreadNotificationsCount > 0 ? unreadNotificationsCount : null,
        badgeColor: 'bg-[#F59E0B] text-slate-950 font-bold',
      },
      {
        id: 'profile',
        label: 'My Profile',
        icon: User,
        badge: null,
      },
    ];
  }

  // Fallback
  return [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      badge: null,
    },
    {
      id: 'incidents',
      label: 'Incidents & Alerts',
      icon: AlertTriangle,
      badge: activeIncidentsCount > 0 ? activeIncidentsCount : null,
      badgeColor: 'bg-[#EF4444] text-white',
    },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: Bell,
      badge: unreadNotificationsCount > 0 ? unreadNotificationsCount : null,
      badgeColor: 'bg-[#F59E0B] text-slate-950 font-bold',
    },
  ];
}

interface StickyBottomNavProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  currentUser: UserType | null;
  activeIncidentsCount?: number;
  unreadNotificationsCount?: number;
  openCommunityRequestsCount?: number;
}

export const StickyBottomNav: React.FC<StickyBottomNavProps> = ({
  currentTab,
  onSelectTab,
  currentUser,
  activeIncidentsCount = 0,
  unreadNotificationsCount = 0,
  openCommunityRequestsCount = 0,
}) => {
  if (!currentUser) return null;

  const navItems = getRoleNavItems(
    currentUser,
    activeIncidentsCount,
    unreadNotificationsCount,
    openCommunityRequestsCount
  );

  return (
    <nav
      role="navigation"
      aria-label="Primary Sticky Bottom Navigation"
      className="fixed bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-1.5rem)] sm:max-w-max pointer-events-none"
      style={{ paddingBottom: 'max(0px, env(safe-area-inset-bottom))' }}
    >
      <div
        className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 p-1.5 rounded-full backdrop-blur-xl border shadow-xl dark:shadow-2xl transition-all duration-300
          bg-white/95 dark:bg-[#263449] border-slate-300/80 dark:border-[#52647E] shadow-slate-900/15 dark:shadow-black/60 ring-1 ring-slate-900/5 dark:ring-white/10"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;
          const hasBadge = Boolean(item.badge);

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              title={item.label}
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex items-center justify-center gap-1.5 sm:gap-2 rounded-full h-11 px-3.5 sm:px-4 transition-all duration-200 select-none cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-blue-500 ${
                item.isEmergency
                  ? isActive
                    ? 'bg-red-600 text-white font-bold shadow-lg shadow-red-600/30 scale-[1.02]'
                    : 'bg-red-50 text-red-600 hover:bg-red-100 border border-red-200/80 dark:bg-red-950/40 dark:text-red-400 dark:hover:bg-red-900/40 dark:border-red-800/50 font-semibold'
                  : isActive
                  ? 'bg-blue-50 text-blue-700 border border-blue-200/90 shadow-xs dark:bg-[#3B82F6] dark:text-white dark:border-blue-400/40 dark:shadow-md font-semibold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 dark:text-slate-200 dark:hover:text-white dark:hover:bg-white/10 font-medium'
              }`}
            >
              {/* Icon Container with Mobile Badge */}
              <div className="relative shrink-0 flex items-center justify-center">
                <Icon
                  className={`w-4 h-4 transition-transform duration-200 ${
                    isActive ? 'scale-110' : 'group-hover:scale-105'
                  } ${item.isEmergency && isActive ? 'text-white' : ''}`}
                />

                {/* Mobile Icon-Only Circular Badge */}
                {hasBadge && (
                  <span
                    className={`sm:hidden absolute -top-1.5 -right-2.5 inline-flex items-center justify-center shrink-0 w-[18px] h-[18px] min-w-[18px] rounded-full text-[10px] font-bold leading-none ring-2 ring-white dark:ring-[#263449] shadow-xs ${
                      item.badgeColor || 'bg-[#EF4444] text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </div>

              {/* Desktop Label */}
              <span className="text-xs font-semibold whitespace-nowrap hidden sm:inline-block tracking-tight">
                {item.label}
              </span>

              {/* Desktop Genuinely Circular Badge (22px x 22px) */}
              {hasBadge && (
                <span
                  className={`hidden sm:inline-flex items-center justify-center shrink-0 w-[22px] h-[22px] min-w-[22px] rounded-full text-[11px] font-bold leading-none shadow-xs px-1 ${
                    item.badgeColor || 'bg-[#EF4444] text-white'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
