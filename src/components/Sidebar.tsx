import React from 'react';
import {
  LayoutDashboard,
  ShieldAlert,
  AlertTriangle,
  Users,
  Shield,
  HeartHandshake,
  Bell,
  User,
  Radio,
  Building2,
  X,
  MessageSquare,
} from 'lucide-react';
import { User as UserType } from '../types/api';

interface SidebarProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  activeIncidentsCount: number;
  unreadNotificationsCount: number;
  openCommunityRequestsCount?: number;
  currentUser: UserType | null;
  isOpen?: boolean;
  onClose?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  activeIncidentsCount,
  unreadNotificationsCount,
  openCommunityRequestsCount = 0,
  currentUser,
  isOpen = false,
  onClose,
}) => {
  const isSocietyAdmin = currentUser?.primary_role === 'SOCIETY_ADMIN' || currentUser?.primary_role === 'PLATFORM_ADMIN';
  const navItems = [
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
      badgeColor: 'bg-red-500 text-white',
    },
    {
      id: 'emergency-chat',
      label: 'Emergency Chat',
      icon: MessageSquare,
      badge: activeIncidentsCount > 0 ? `${activeIncidentsCount} Live` : null,
      badgeColor: 'bg-blue-600 text-white',
    },
    {
      id: 'community-requests',
      label: 'Community Assistance',
      icon: HeartHandshake,
      badge: openCommunityRequestsCount > 0 ? openCommunityRequestsCount : null,
      badgeColor: 'bg-emerald-600 text-white',
    },
    {
      id: 'contacts',
      label: 'Emergency Contacts',
      icon: Users,
      badge: null,
    },
    {
      id: 'guardians',
      label: 'Guardians & Escalation',
      icon: Shield,
      badge: null,
    },
    {
      id: 'responders',
      label: 'Responders Directory',
      icon: Radio,
      badge: null,
    },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: Bell,
      badge: unreadNotificationsCount > 0 ? unreadNotificationsCount : null,
      badgeColor: 'bg-blue-600 text-white',
    },
    {
      id: 'profile',
      label: 'My Profile & Vitals',
      icon: User,
      badge: null,
    },
    ...(isSocietyAdmin
      ? [
          {
            id: 'admin',
            label: 'Admin Console',
            icon: Building2,
            badge: null,
          },
        ]
      : []),
  ];

  const renderNavList = (isMobile = false) => (
    <div className={`space-y-1 ${isMobile ? 'py-3 px-3' : 'py-4 px-3'}`}>
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = currentTab === item.id;
        return (
          <button
            key={item.id}
            onClick={() => {
              onSelectTab(item.id);
              if (isMobile && onClose) onClose();
            }}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-medium transition-all ${
              item.isEmergency
                ? isActive
                  ? 'bg-red-600 text-white font-bold shadow-md'
                  : 'bg-red-600/10 text-red-400 hover:bg-red-600/20 border border-red-500/30 font-semibold'
                : isActive
                ? 'bg-slate-800 text-white font-semibold border border-slate-700/80 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
            }`}
          >
            <div className="flex items-center space-x-3 truncate">
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  item.isEmergency
                    ? isActive
                      ? 'text-white'
                    : 'text-red-400'
                    : isActive
                    ? 'text-blue-400'
                    : 'text-slate-400'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </div>
            {item.badge !== null && (
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                  item.badgeColor || 'bg-slate-700 text-slate-300'
                }`}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  const renderDeskWidget = () => (
    <div className="p-4 m-3 rounded-xl bg-slate-950 border border-slate-800 text-xs shrink-0">
      <div className="flex items-center gap-2 text-slate-300 font-semibold mb-1">
        <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
        <span>Security Desk (24/7)</span>
      </div>
      <p className="text-[11px] text-slate-400 font-mono">+91 98765 43210</p>
      <p className="text-[10px] text-slate-500 mt-1">Gate 1 Control Room &bull; Channel 4</p>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar: docked below header, sticky top-16, full viewport height minus header */}
      <aside className="hidden md:flex md:w-60 lg:w-64 bg-slate-900 border-r border-slate-800 flex-col justify-between shrink-0 sticky top-16 h-[calc(100vh-4rem)] z-30">
        <div className="flex-1 overflow-y-auto">
          {renderNavList(false)}
        </div>
        {renderDeskWidget()}
      </aside>

      {/* Mobile Drawer Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-50 md:hidden transition-opacity"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Mobile Drawer Off-Canvas */}
      <aside
        className={`fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-slate-900 z-50 flex flex-col justify-between shadow-2xl border-r border-slate-800 md:hidden transform transition-transform duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Mobile Navigation Drawer"
      >
        <div className="flex-1 flex flex-col min-h-0">
          {/* Drawer Header */}
          <div className="p-4 border-b border-slate-800 flex items-center justify-between shrink-0">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-lg bg-red-600 flex items-center justify-center text-white shadow-md shadow-red-600/30">
                <ShieldAlert className="w-4 h-4" />
              </div>
              <span className="font-bold text-white text-sm">ResQCommunity</span>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              aria-label="Close navigation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Nav Items */}
          <div className="flex-1 overflow-y-auto">
            {renderNavList(true)}
          </div>
        </div>

        {renderDeskWidget()}
      </aside>
    </>
  );
};
