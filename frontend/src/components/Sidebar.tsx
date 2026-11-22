import React from 'react';
import { User as UserType } from '../types/api';
import { StickyBottomNav } from './StickyBottomNav';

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
  openCommunityRequestsCount,
  currentUser,
}) => {
  return (
    <StickyBottomNav
      currentTab={currentTab}
      onSelectTab={onSelectTab}
      activeIncidentsCount={activeIncidentsCount}
      unreadNotificationsCount={unreadNotificationsCount}
      openCommunityRequestsCount={openCommunityRequestsCount}
      currentUser={currentUser}
    />
  );
};
