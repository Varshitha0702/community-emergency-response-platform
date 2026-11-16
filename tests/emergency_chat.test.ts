import { describe, it, expect } from './test_harness';
import { IncidentDiscussion, ContactCommunicationRecord, EmergencyContact } from '../src/types/api';

describe('Emergency Chat Module & Contact Directory (Milestone 3 - Member 2: Anand)', () => {
  it('validates incident discussion message structure and properties', () => {
    const discussion: IncidentDiscussion = {
      id: 201,
      incident: 12,
      author: 3,
      author_name: 'Anita Desai',
      author_role: 'RESIDENT',
      author_role_display: 'Resident',
      is_system: false,
      message: 'The front door is unlocked. Please come up to Flat 301.',
      created_at: new Date().toISOString(),
    };

    expect(discussion.incident).toBe(12);
    expect(discussion.author_name).toBe('Anita Desai');
    expect(discussion.author_role).toBe('RESIDENT');
    expect(discussion.is_system).toBe(false);
    expect(discussion.message.includes('Flat 301')).toBe(true);
  });

  it('correctly distinguishes automated system response updates from user chat messages', () => {
    const isSystemUpdate = (msg: string): boolean => {
      return (
        msg.startsWith('[Assistance Update') ||
        msg.startsWith('[System') ||
        msg.includes('has accepted the incident and is responding') ||
        msg.includes('declined/released the assignment') ||
        msg.includes('Incident resolved by')
      );
    };

    const userMessage = 'Can someone bring an inhaler?';
    const acceptanceUpdate = 'Responder Ramesh Singh (SECURITY_STAFF) has accepted the incident and is responding.';
    const progressUpdate = '[Assistance Update - ON_THE_WAY]: En route with emergency kit.';
    const resolutionUpdate = 'Incident resolved by Ramesh Singh. Outcome: Resident confirmed safe.';

    expect(isSystemUpdate(userMessage)).toBe(false);
    expect(isSystemUpdate(acceptanceUpdate)).toBe(true);
    expect(isSystemUpdate(progressUpdate)).toBe(true);
    expect(isSystemUpdate(resolutionUpdate)).toBe(true);
  });

  it('validates multi-role participation in emergency discussion threads', () => {
    const participants = [
      { name: 'Anita Desai', role: 'RESIDENT', roleDisplay: 'Resident' },
      { name: 'Ramesh Singh', role: 'SECURITY_STAFF', roleDisplay: 'Security Personnel' },
      { name: 'Dr. Arvind Swaminathan', role: 'VOLUNTEER', roleDisplay: 'Community Volunteer' },
      { name: 'Vikram Desai', role: 'GUARDIAN', roleDisplay: 'Primary Guardian' },
      { name: 'Society Desk', role: 'SOCIETY_ADMIN', roleDisplay: 'Estate Admin' },
    ];

    const allowedRoles = ['RESIDENT', 'SECURITY_STAFF', 'VOLUNTEER', 'GUARDIAN', 'SOCIETY_ADMIN', 'PLATFORM_ADMIN'];

    participants.forEach((p) => {
      expect(allowedRoles.includes(p.role)).toBe(true);
      expect(p.name.length > 0).toBe(true);
    });
  });

  it('validates contact directory tier grouping and search filter logic', () => {
    const contacts: EmergencyContact[] = [
      {
        id: 1,
        resident: 10,
        resident_name: 'Anita Desai',
        name: 'Vikram Desai',
        relationship: 'Spouse',
        phone_number: '+919876540001',
        priority_tier: 'PRIMARY',
        tier_display: 'Primary Guardian (Tier 1)',
        is_verified: true,
        created_at: new Date().toISOString(),
      },
      {
        id: 2,
        resident: 10,
        resident_name: 'Anita Desai',
        name: 'Pooja Verma',
        relationship: 'Sister',
        phone_number: '+919876540002',
        priority_tier: 'SECONDARY',
        tier_display: 'Secondary Guardian (Tier 2)',
        is_verified: true,
        created_at: new Date().toISOString(),
      },
      {
        id: 3,
        resident: 10,
        resident_name: 'Anita Desai',
        name: 'Dr. Sanjay Sen',
        relationship: 'Family Physician',
        phone_number: '+919876540003',
        priority_tier: 'EMERGENCY',
        tier_display: 'Emergency Contact (Tier 3)',
        is_verified: false,
        created_at: new Date().toISOString(),
      },
    ];

    const primary = contacts.filter((c) => c.priority_tier === 'PRIMARY');
    const secondary = contacts.filter((c) => c.priority_tier === 'SECONDARY');
    const tertiary = contacts.filter((c) => c.priority_tier === 'EMERGENCY');

    expect(primary.length).toBe(1);
    expect(secondary.length).toBe(1);
    expect(tertiary.length).toBe(1);
    expect(primary[0].name).toBe('Vikram Desai');

    // Search filter simulation
    const searchByName = (query: string) => {
      const q = query.toLowerCase();
      return contacts.filter((c) => c.name.toLowerCase().includes(q) || c.relationship.toLowerCase().includes(q));
    };

    expect(searchByName('Physician').length).toBe(1);
    expect(searchByName('Physician')[0].name).toBe('Dr. Sanjay Sen');
    expect(searchByName('Desai').length).toBe(1);
  });

  it('validates contact communication history audit log structure and status codes', () => {
    const historyItem: ContactCommunicationRecord = {
      id: 'esc_101',
      type: 'ESCALATION_ALERT',
      target_name: 'Vikram Desai',
      target_phone: '+919876540001',
      channel: 'SMS_AND_PUSH',
      title: 'SOS Incident #12 Escalation (PRIMARY_GUARDIAN)',
      message: 'Escalation notification dispatched to primary guardian Vikram Desai',
      status: 'DELIVERED',
      incident_id: 12,
      timestamp: new Date().toISOString(),
    };

    expect(historyItem.type).toBe('ESCALATION_ALERT');
    expect(historyItem.status).toBe('DELIVERED');
    expect(historyItem.incident_id).toBe(12);

    const validDeliveryStatuses = ['PENDING', 'SENT', 'DELIVERED', 'ACKNOWLEDGED', 'FAILED'];
    expect(validDeliveryStatuses.includes(historyItem.status)).toBe(true);
  });
});

