import { describe, it, expect } from './test_harness';
import assert from 'node:assert/strict';
import { User, Incident, NotificationItem } from '../src/types/api';

// Helper mirroring Sidebar navigation item visibility
export function getSidebarNavItems(currentUser: Partial<User> | null) {
  const isSocietyAdmin =
    currentUser?.primary_role === 'SOCIETY_ADMIN' ||
    currentUser?.primary_role === 'PLATFORM_ADMIN';
  const isSecurityStaff = currentUser?.primary_role === 'SECURITY_STAFF';

  if (isSocietyAdmin) {
    return [
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'admin', label: 'Admin Console' },
      { id: 'incidents', label: 'Incidents & Alerts' },
      { id: 'community-requests', label: 'Community Assistance' },
      { id: 'notifications', label: 'Notifications' },
    ];
  }

  if (isSecurityStaff) {
    return [
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'security-soc', label: 'Security Operations' },
      { id: 'notifications', label: 'Notifications' },
      { id: 'profile', label: 'My Profile' },
    ];
  }

  const isResident = currentUser?.primary_role === 'RESIDENT';
  if (isResident) {
    return [
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'sos', label: 'SOS Emergency' },
      { id: 'incidents', label: 'Incidents & Alerts' },
      { id: 'community-requests', label: 'Community Assistance' },
      { id: 'notifications', label: 'Notifications' },
    ];
  }

  const isGuardian = currentUser?.primary_role === 'GUARDIAN';
  if (isGuardian) {
    return [
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'incidents', label: 'Incidents & Alerts' },
      { id: 'notifications', label: 'Notifications' },
      { id: 'profile', label: 'My Profile' },
    ];
  }

  const isVolunteer = currentUser?.primary_role === 'VOLUNTEER';
  if (isVolunteer) {
    return [
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'incidents', label: 'Incidents & Alerts' },
      { id: 'community-requests', label: 'Community Assistance' },
      { id: 'notifications', label: 'Notifications' },
      { id: 'profile', label: 'My Profile' },
    ];
  }

  const items = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'sos', label: 'SOS Emergency' },
    { id: 'incidents', label: 'Incidents & Alerts' },
    { id: 'emergency-chat', label: 'Emergency Chat' },
    { id: 'community-requests', label: 'Community Assistance' },
    { id: 'contacts', label: 'Emergency Contacts' },
    { id: 'guardians', label: 'Guardians & Escalation' },
    { id: 'responders', label: 'Responders Directory' },
    { id: 'notifications', label: 'Notifications' },
    { id: 'profile', label: 'My Profile & Vitals' },
  ];

  return items;
}

// Helper mirroring login redirection
export function getPostLoginRedirectTab(user: Partial<User>): string {
  if (user.primary_role === 'SECURITY_STAFF') {
    return 'security-soc';
  }
  return 'dashboard';
}

// Helper mirroring admin tab guard
export function canAccessAdminConsole(user: Partial<User> | null): boolean {
  if (!user || !user.primary_role) return false;
  return user.primary_role === 'SOCIETY_ADMIN' || user.primary_role === 'PLATFORM_ADMIN';
}

// Helper mirroring Security SOC metrics computation
export function computeSOCMetrics(incidents: Partial<Incident>[], staffSocietyId: number | null, staffUserId: number) {
  const scoped = staffSocietyId
    ? incidents.filter((i) => !i.society || i.society === staffSocietyId)
    : incidents;

  const totalIncidents = scoped.length;
  const newOrReported = scoped.filter((i) => i.status === 'OPEN' || i.status === 'ESCALATED').length;
  const activeIncidents = scoped.filter((i) => i.status === 'ACTIVE_RESPONSE').length;
  const acknowledgedIncidents = scoped.filter(
    (i) => Boolean(i.acknowledged_at) || i.current_assistance_status === 'ACCEPTED'
  ).length;
  const resolvedIncidents = scoped.filter((i) => i.status === 'RESOLVED').length;
  const pendingActions = scoped.filter(
    (i) =>
      (i.status === 'OPEN' || i.status === 'ESCALATED') ||
      (i.status === 'ACTIVE_RESPONSE' && i.assigned_responder === staffUserId)
  ).length;

  return {
    totalIncidents,
    newOrReported,
    activeIncidents,
    acknowledgedIncidents,
    resolvedIncidents,
    pendingActions,
  };
}

describe('Security Operations Center (SOC) Dashboard & RBAC', () => {
  it('Test 1: Dedicated Security Dashboard navigation item is visible only to SECURITY_STAFF', () => {
    const secUser: Partial<User> = { id: 101, username: 'guard_ramesh', primary_role: 'SECURITY_STAFF' };
    const residentUser: Partial<User> = { id: 102, username: 'resident_ananya', primary_role: 'RESIDENT' };
    const volunteerUser: Partial<User> = { id: 103, username: 'vol_vikram', primary_role: 'VOLUNTEER' };
    const adminUser: Partial<User> = { id: 104, username: 'admin_sharma', primary_role: 'SOCIETY_ADMIN' };
    const guardianUser: Partial<User> = { id: 105, username: 'guardian_varsha', primary_role: 'GUARDIAN' };

    const secNav = getSidebarNavItems(secUser);
    const resNav = getSidebarNavItems(residentUser);
    const volNav = getSidebarNavItems(volunteerUser);
    const admNav = getSidebarNavItems(adminUser);
    const guardNav = getSidebarNavItems(guardianUser);

    assert.ok(secNav.some((item) => item.id === 'security-soc'), 'Security staff must see Security Operations');
    assert.strictEqual(resNav.some((item) => item.id === 'security-soc'), false, 'Resident must NOT see Security Operations');
    assert.strictEqual(volNav.some((item) => item.id === 'security-soc'), false, 'Volunteer must NOT see Security Operations');
    assert.strictEqual(admNav.some((item) => item.id === 'security-soc'), false, 'Admin must NOT see Security Operations (has Admin Console)');
    assert.strictEqual(guardNav.some((item) => item.id === 'security-soc'), false, 'Guardian must NOT see Security Operations');

    // Verify exactly 4 items for Security Staff
    assert.strictEqual(secNav.length, 4, 'Security staff sidebar must contain exactly 4 navigation items');
    assert.deepStrictEqual(
      secNav.map((i) => i.id),
      ['dashboard', 'security-soc', 'notifications', 'profile'],
      'Security staff sidebar items must match requested order'
    );
    assert.strictEqual(secNav.some((i) => i.id === 'sos'), false, 'SOS Emergency must NOT be in Security Staff main sidebar');
    assert.strictEqual(secNav.some((i) => i.id === 'incidents'), false, 'Incidents & Alerts must NOT be in Security Staff main sidebar');
    assert.strictEqual(secNav.some((i) => i.id === 'emergency-chat'), false, 'Emergency Chat must NOT be in Security Staff main sidebar');
    assert.strictEqual(secNav.some((i) => i.id === 'community-requests'), false, 'Community Assistance must NOT be in Security Staff main sidebar');
    assert.strictEqual(secNav.some((i) => i.id === 'contacts'), false, 'Emergency Contacts must NOT be in Security Staff main sidebar');
    assert.strictEqual(secNav.some((i) => i.id === 'guardians'), false, 'Guardians & Escalation must NOT be in Security Staff main sidebar');
    assert.strictEqual(secNav.some((i) => i.id === 'responders'), false, 'Responders Directory must NOT be in Security Staff main sidebar');

    // Verify exactly 5 items for Resident
    assert.strictEqual(resNav.length, 5, 'Resident sidebar must contain exactly 5 navigation items');
    assert.deepStrictEqual(
      resNav.map((i) => i.id),
      ['dashboard', 'sos', 'incidents', 'community-requests', 'notifications'],
      'Resident sidebar items must match requested order'
    );
    assert.strictEqual(resNav.some((i) => i.id === 'emergency-chat'), false, 'Emergency Chat must NOT be in Resident main sidebar');
    assert.strictEqual(resNav.some((i) => i.id === 'contacts'), false, 'Emergency Contacts must NOT be in Resident main sidebar');
    assert.strictEqual(resNav.some((i) => i.id === 'guardians'), false, 'Guardians & Escalation must NOT be in Resident main sidebar');
    assert.strictEqual(resNav.some((i) => i.id === 'responders'), false, 'Responders Directory must NOT be in Resident main sidebar');
    assert.strictEqual(resNav.some((i) => i.id === 'profile'), false, 'My Profile must NOT be in Resident main sidebar');

    // Verify exactly 4 items for Guardian
    assert.strictEqual(guardNav.length, 4, 'Guardian sidebar must contain exactly 4 navigation items');
    assert.deepStrictEqual(
      guardNav.map((i) => i.id),
      ['dashboard', 'incidents', 'notifications', 'profile'],
      'Guardian sidebar items must match requested order'
    );
    assert.strictEqual(guardNav.some((i) => i.id === 'sos'), false, 'SOS Emergency must NOT be in Guardian main sidebar');
    assert.strictEqual(guardNav.some((i) => i.id === 'emergency-chat'), false, 'Emergency Chat must NOT be in Guardian main sidebar');
    assert.strictEqual(guardNav.some((i) => i.id === 'community-requests'), false, 'Community Assistance must NOT be in Guardian main sidebar');
    assert.strictEqual(guardNav.some((i) => i.id === 'contacts'), false, 'Emergency Contacts must NOT be in Guardian main sidebar');
    assert.strictEqual(guardNav.some((i) => i.id === 'guardians'), false, 'Guardians & Escalation must NOT be in Guardian main sidebar');
    assert.strictEqual(guardNav.some((i) => i.id === 'responders'), false, 'Responders Directory must NOT be in Guardian main sidebar');

    // Verify exactly 5 items for Volunteer
    assert.strictEqual(volNav.length, 5, 'Volunteer sidebar must contain exactly 5 navigation items');
    assert.deepStrictEqual(
      volNav.map((i) => i.id),
      ['dashboard', 'incidents', 'community-requests', 'notifications', 'profile'],
      'Volunteer sidebar items must match requested order'
    );
    assert.strictEqual(volNav.some((i) => i.id === 'sos'), false, 'SOS Emergency must NOT be in Volunteer main sidebar');
    assert.strictEqual(volNav.some((i) => i.id === 'emergency-chat'), false, 'Emergency Chat must NOT be in Volunteer main sidebar');
    assert.strictEqual(volNav.some((i) => i.id === 'contacts'), false, 'Emergency Contacts must NOT be in Volunteer main sidebar');
    assert.strictEqual(volNav.some((i) => i.id === 'guardians'), false, 'Guardians & Escalation must NOT be in Volunteer main sidebar');
    assert.strictEqual(volNav.some((i) => i.id === 'responders'), false, 'Responders Directory must NOT be in Volunteer main sidebar');
    assert.strictEqual(volNav.find((i) => i.id === 'profile')?.label, 'My Profile', 'Volunteer profile label must be My Profile');
  });

  it('Test 2: Security staff are directed to security-soc dashboard after login', () => {
    const secUser: Partial<User> = { id: 101, primary_role: 'SECURITY_STAFF' };
    const residentUser: Partial<User> = { id: 102, primary_role: 'RESIDENT' };

    assert.strictEqual(getPostLoginRedirectTab(secUser), 'security-soc');
    assert.strictEqual(getPostLoginRedirectTab(residentUser), 'dashboard');
  });

  it('Test 3: Security staff are strictly denied access to Admin Console', () => {
    const secUser: Partial<User> = { id: 101, primary_role: 'SECURITY_STAFF' };
    const adminUser: Partial<User> = { id: 104, primary_role: 'SOCIETY_ADMIN' };

    assert.strictEqual(canAccessAdminConsole(secUser), false, 'Security staff must NOT access Admin Console');
    assert.strictEqual(canAccessAdminConsole(adminUser), true, 'Society Admin must access Admin Console');
  });

  it('Test 4: Security SOC metrics accurately derive real API counts scoped to society', () => {
    const testIncidents: Partial<Incident>[] = [
      { id: 1, society: 5, status: 'OPEN' },
      { id: 2, society: 5, status: 'ACTIVE_RESPONSE', acknowledged_at: '2026-11-21T18:00:00Z', assigned_responder: 101 },
      { id: 3, society: 5, status: 'RESOLVED', resolved_at: '2026-11-21T17:30:00Z' },
      { id: 4, society: 99, status: 'OPEN' }, // Different society -> should be filtered out
    ];

    const metrics = computeSOCMetrics(testIncidents, 5, 101);

    assert.strictEqual(metrics.totalIncidents, 3, 'Total society incidents should exclude other societies');
    assert.strictEqual(metrics.newOrReported, 1, 'Only open/escalated in society 5 counted');
    assert.strictEqual(metrics.activeIncidents, 1, 'Active incident in society 5 counted');
    assert.strictEqual(metrics.acknowledgedIncidents, 1, 'Incident with acknowledged_at counted');
    assert.strictEqual(metrics.resolvedIncidents, 1, 'Resolved incident in society 5 counted');
    assert.strictEqual(metrics.pendingActions, 2, 'Open incident + active incident assigned to officer 101');
  });
});
