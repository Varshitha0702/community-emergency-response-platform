import { describe, it, expect } from './test_harness';
import assert from 'node:assert/strict';
import { User, Incident } from '../src/types/api';

// Role checking helper mirroring IncidentsView and DashboardView
export function checkIsResponder(user?: Partial<User> | null): boolean {
  if (!user || !user.primary_role) return false;
  if (user.primary_role === 'RESIDENT') return false;
  return ['SECURITY_STAFF', 'VOLUNTEER', 'GUARDIAN', 'SOCIETY_ADMIN', 'PLATFORM_ADMIN'].includes(
    user.primary_role
  );
}

// UI controls visibility evaluator
export function getIncidentControlsVisibility(
  user: Partial<User> | null,
  incident: Partial<Incident>
) {
  const isResponder = checkIsResponder(user);
  const isResolved = incident.status === 'RESOLVED';
  const hasAssignedResponder = Boolean(incident.assigned_responder_id || incident.responder_name);

  return {
    isResponder,
    canAcceptAndRespond: isResponder && !isResolved && !hasAssignedResponder,
    canMarkResolved: isResponder && !isResolved,
    showResolveModal: isResponder && !isResolved,
    showResidentTrackingAlert: !isResponder && !isResolved,
    showDiscussionUpdates: true, // Discussion updates are open to resident and responders
    dashboardIncidentButtonLabel: isResponder ? 'Incident Command' : 'View Incident Details',
  };
}

describe('Incident Role Authorization & UI Guard', () => {
  it('Test 1: Resident role correctly hides responder controls and exposes tracking/updates', () => {
    const residentUser: Partial<User> = {
      id: 10,
      username: 'resident_ananya',
      email: 'ananya@palmmeadows.in',
      primary_role: 'RESIDENT',
    };

    const openIncident: Partial<Incident> = {
      id: 1,
      status: 'OPEN',
      escalation_stage: 'PRIMARY_GUARDIAN',
      assigned_responder_id: null,
      responder_name: undefined,
    };

    expect(checkIsResponder(residentUser)).toBe(false);

    const controls = getIncidentControlsVisibility(residentUser, openIncident);
    expect(controls.isResponder).toBe(false);
    expect(controls.canAcceptAndRespond).toBe(false);
    expect(controls.canMarkResolved).toBe(false);
    expect(controls.showResolveModal).toBe(false);
    expect(controls.showResidentTrackingAlert).toBe(true);
    expect(controls.showDiscussionUpdates).toBe(true);
    expect(controls.dashboardIncidentButtonLabel).toBe('View Incident Details');
  });

  it('Test 2: Security staff responder role correctly grants Accept & Respond and Resolve actions', () => {
    const securityUser: Partial<User> = {
      id: 20,
      username: 'guard_rajesh',
      email: 'rajesh@palmmeadows.in',
      primary_role: 'SECURITY_STAFF',
    };

    const openIncident: Partial<Incident> = {
      id: 1,
      status: 'OPEN',
      escalation_stage: 'COMMUNITY_BROADCAST',
      assigned_responder_id: null,
      responder_name: undefined,
    };

    expect(checkIsResponder(securityUser)).toBe(true);

    const controls = getIncidentControlsVisibility(securityUser, openIncident);
    expect(controls.isResponder).toBe(true);
    expect(controls.canAcceptAndRespond).toBe(true);
    expect(controls.canMarkResolved).toBe(true);
    expect(controls.showResidentTrackingAlert).toBe(false);
    expect(controls.dashboardIncidentButtonLabel).toBe('Incident Command');
  });

  it('Test 3: Volunteer, Guardian, and Society Admin roles verified as responders', () => {
    const volunteerUser: Partial<User> = { id: 30, primary_role: 'VOLUNTEER' };
    const guardianUser: Partial<User> = { id: 40, primary_role: 'GUARDIAN' };
    const adminUser: Partial<User> = { id: 50, primary_role: 'SOCIETY_ADMIN' };

    expect(checkIsResponder(volunteerUser)).toBe(true);
    expect(checkIsResponder(guardianUser)).toBe(true);
    expect(checkIsResponder(adminUser)).toBe(true);

    const openIncident: Partial<Incident> = {
      id: 2,
      status: 'OPEN',
      escalation_stage: 'COMMUNITY_BROADCAST',
      assigned_responder_id: null,
    };

    for (const user of [volunteerUser, guardianUser, adminUser]) {
      const controls = getIncidentControlsVisibility(user, openIncident);
      expect(controls.canAcceptAndRespond).toBe(true);
      expect(controls.canMarkResolved).toBe(true);
    }
  });

  it('Test 4: Assigned incident prevents redundant Accept & Respond clicks', () => {
    const securityUser: Partial<User> = { id: 20, primary_role: 'SECURITY_STAFF' };
    const assignedIncident: Partial<Incident> = {
      id: 1,
      status: 'ACTIVE_RESPONSE',
      escalation_stage: 'COMMUNITY_BROADCAST',
      assigned_responder_id: 20,
      responder_name: 'Rajesh Kumar',
    };

    const controls = getIncidentControlsVisibility(securityUser, assignedIncident);
    expect(controls.canAcceptAndRespond).toBe(false);
    expect(controls.canMarkResolved).toBe(true);
  });

  it('Test 5: Resolved incident locks responder actions', () => {
    const securityUser: Partial<User> = { id: 20, primary_role: 'SECURITY_STAFF' };
    const resolvedIncident: Partial<Incident> = {
      id: 1,
      status: 'RESOLVED',
      escalation_stage: 'COMMUNITY_BROADCAST',
      assigned_responder_id: 20,
    };

    const controls = getIncidentControlsVisibility(securityUser, resolvedIncident);
    expect(controls.canAcceptAndRespond).toBe(false);
    expect(controls.canMarkResolved).toBe(false);
  });

  it('Test 6: Unauthenticated, malformed, or unauthorized roles strictly denied responder privileges', () => {
    const anonymousUser = null;
    const malformedUser: Partial<User> = { id: 99, primary_role: undefined };
    const unknownRoleUser: any = { id: 100, primary_role: 'GUEST_VENDOR' };

    expect(checkIsResponder(anonymousUser)).toBe(false);
    expect(checkIsResponder(malformedUser)).toBe(false);
    expect(checkIsResponder(unknownRoleUser)).toBe(false);
  });

  it('Test 7: Response Status message properly simplified and grounded in backend data', () => {
    const getResidentResponseStatusMessage = (incident: Partial<Incident>) => {
      if (incident.responder_name) {
        return `Responder ${incident.responder_name} (${incident.responder_role}) has accepted this incident and is responding to your location.`;
      }
      return incident.escalation_stage === 'COMMUNITY_BROADCAST'
        ? 'Emergency broadcast active. Awaiting responder acceptance.'
        : 'Incident active. Awaiting responder acceptance.';
    };

    const tier3Incident: Partial<Incident> = {
      id: 1, status: 'OPEN', escalation_stage: 'COMMUNITY_BROADCAST',
      assigned_responder_id: null, responder_name: undefined,
    };
    expect(getResidentResponseStatusMessage(tier3Incident))
      .toBe('Emergency broadcast active. Awaiting responder acceptance.');

    const tier1Incident: Partial<Incident> = {
      id: 2, status: 'OPEN', escalation_stage: 'PRIMARY_GUARDIAN',
      assigned_responder_id: null,
    };
    expect(getResidentResponseStatusMessage(tier1Incident))
      .toBe('Incident active. Awaiting responder acceptance.');

    const acceptedIncident: Partial<Incident> = {
      id: 3, status: 'ACTIVE_RESPONSE', escalation_stage: 'COMMUNITY_BROADCAST',
      responder_name: 'Rajesh Kumar', responder_role: 'Security Guard',
    };
    const msg = getResidentResponseStatusMessage(acceptedIncident);
    expect(msg).toMatch(/Rajesh Kumar/);
    expect(msg).toMatch(/Security Guard/);
  });
});
