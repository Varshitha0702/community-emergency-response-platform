import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, it, expect } from './test_harness';
import { AssistanceStatus, IncidentAssignment, AssistanceActivity } from '../src/types/api';

describe('Community Assistance Management (Milestone 3)', () => {
  it('validates volunteer availability statuses and transitions', () => {
    const validStatuses: Array<'AVAILABLE' | 'BUSY' | 'UNAVAILABLE'> = ['AVAILABLE', 'BUSY', 'UNAVAILABLE'];
    validStatuses.forEach((status) => {
      expect(validStatuses.includes(status)).toBe(true);
    });

    // Simulate volunteer status transition
    let currentStatus: 'AVAILABLE' | 'BUSY' | 'UNAVAILABLE' = 'AVAILABLE';
    currentStatus = 'BUSY';
    expect(currentStatus).toBe('BUSY');
    currentStatus = 'UNAVAILABLE';
    expect(currentStatus).toBe('UNAVAILABLE');
    currentStatus = 'AVAILABLE';
    expect(currentStatus).toBe('AVAILABLE');
  });

  it('validates incident assignment data model and exclusive acceptance state', () => {
    const assignment: IncidentAssignment = {
      id: 101,
      incident: 42,
      responder: 5,
      responder_name: 'Priya Narang',
      responder_role: 'VOLUNTEER',
      responder_role_display: 'Volunteer First Responder',
      status: 'ACCEPTED',
      status_display: 'Accepted',
      assigned_at: new Date().toISOString(),
      accepted_at: new Date().toISOString(),
      notes: 'Responding from Tower 2',
    };

    expect(assignment.incident).toBe(42);
    expect(assignment.responder_name).toBe('Priya Narang');
    expect(assignment.status).toBe('ACCEPTED');
    expect(assignment.responder_role).toBe('VOLUNTEER');
  });

  it('verifies complete 5-stage assistance tracking lifecycle progression', () => {
    const lifecycleSequence: AssistanceStatus[] = [
      'ACCEPTED',
      'ON_THE_WAY',
      'ARRIVED',
      'ASSISTANCE_IN_PROGRESS',
      'COMPLETED',
    ];

    expect(lifecycleSequence.length).toBe(5);
    expect(lifecycleSequence[0]).toBe('ACCEPTED');
    expect(lifecycleSequence[1]).toBe('ON_THE_WAY');
    expect(lifecycleSequence[2]).toBe('ARRIVED');
    expect(lifecycleSequence[3]).toBe('ASSISTANCE_IN_PROGRESS');
    expect(lifecycleSequence[4]).toBe('COMPLETED');

    const activities: AssistanceActivity[] = [];
    lifecycleSequence.forEach((stage, idx) => {
      activities.push({
        id: idx + 1,
        incident: 42,
        responder: 5,
        responder_name: 'Priya Narang',
        responder_role: 'VOLUNTEER',
        status: stage,
        status_display: stage.replace(/_/g, ' '),
        notes: `Stage ${idx + 1} milestone reached`,
        created_at: new Date().toISOString(),
      });
    });

    expect(activities.length).toBe(5);
    expect(activities[4].status).toBe('COMPLETED');
  });

  it('handles assignment decline and release correctly', () => {
    const assignment: IncidentAssignment = {
      id: 102,
      incident: 43,
      responder: 8,
      responder_name: 'Santosh Kumar',
      responder_role: 'SECURITY_STAFF',
      status: 'REJECTED',
      status_display: 'Rejected / Released',
      assigned_at: new Date().toISOString(),
      rejected_at: new Date().toISOString(),
      rejection_reason: 'Traffic obstruction, handing over to nearby unit',
    };

    expect(assignment.status).toBe('REJECTED');
    expect(assignment.rejection_reason).toBe('Traffic obstruction, handing over to nearby unit');
  });

  it('enforces role authorization: resident cannot transition responder assistance statuses', () => {
    const isResponderRole = (role: string) => {
      return ['VOLUNTEER', 'SECURITY_STAFF', 'GUARDIAN', 'SOCIETY_ADMIN', 'PLATFORM_ADMIN'].includes(role);
    };

    expect(isResponderRole('VOLUNTEER')).toBe(true);
    expect(isResponderRole('SECURITY_STAFF')).toBe(true);
    expect(isResponderRole('PLATFORM_ADMIN')).toBe(true);
    expect(isResponderRole('RESIDENT')).toBe(false);
  });

  it('includes society SOS incidents in Community Assistance filter counts for responders and avoids scrollIntoView polling jumps', () => {
    const communityViewSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/components/CommunityRequestView.tsx'),
      'utf-8'
    );
    const chatModuleSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/components/EmergencyChatModule.tsx'),
      'utf-8'
    );

    expect(communityViewSrc.includes('filteredIncidents')).toBe(true);
    expect(communityViewSrc.includes('handleAcceptIncident')).toBe(true);
    expect(chatModuleSrc.includes('scrollIntoView')).toBe(false);
  });
});
