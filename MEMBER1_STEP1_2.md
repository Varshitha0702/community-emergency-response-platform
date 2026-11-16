# Member 1 (Varshitha) - Step 1 & Step 2 Completion Documentation

**Author / Assignee:** Member 1 – Varshitha  
**Milestone:** 3 – Real-Time Emergency Coordination, Directory & Lifecycle  
**Modules:** Step 1 (Guardian Escalation Workflow) & Step 2 (Community Assistance Management)  
**Status:** **100% COMPLETE & VERIFIED**

---

## 1. Overview & Objectives

Member 1 is responsible for the automated guardian escalation engine and community assistance workflow:
- **Step 1: Guardian Escalation Workflow**
  - Notify primary guardian.
  - Configure response time window.
  - Escalate to secondary guardian.
  - Escalate to emergency contacts.
- **Step 2: Community Assistance Management**
  - Volunteer availability status.
  - Incident acceptance workflow.
  - Responder assignment.
  - Assistance tracking.

Both workflows are implemented with database transaction locking (`select_for_update`), atomic stage transitions, background celery/scheduler safety-net sweepers, REST APIs, and UI control panels.

---

## 2. Step 1: Guardian Escalation Workflow

### Capabilities Implemented
1. **Notify Primary Guardian (Tier 1):**
   - Automatically dispatched immediately upon SOS alert creation (`POST /api/v1/sos/trigger/`).
   - Targets the resident's designated primary emergency contact (`priority_tier='PRIMARY'`) and verified guardian users.
   - Initial incident status is set to `OPEN`, with `escalation_stage = 'PRIMARY_GUARDIAN'`, and `escalation_status = 'IN_PROGRESS'`.
   - Generates an `EscalationEvent` audit log with event type `NOTIFICATION_SENT`.

2. **Configure Response Time Window:**
   - Supports configurable response deadlines ($T_1$ for Tier 1 and $T_2$ for Tier 2).
   - Production defaults: $T_1 = 120\text{s}$ (2 minutes), $T_2 = 180\text{s}$ (3 minutes).
   - Fast-test mode defaults: $T_1 = 5\text{s}$, $T_2 = 10\text{s}$.
   - Resident configuration modal in `GuardiansView.tsx` allowing custom time window tuning with validation rules:
     - Minimum 30 seconds, maximum 1800 seconds (30 mins).
     - Guard condition: $T_2 \ge T_1$.
     - Live calculation of escalation timeline and notification feedback.

3. **Escalate to Secondary Guardian (Tier 2):**
   - When the primary guardian does not acknowledge or respond within the $T_1$ time window, the system triggers stage escalation:
     - Promotes `escalation_stage` from `PRIMARY_GUARDIAN` to `SECONDARY_GUARDIAN`.
     - Automatically dispatches urgent push/SMS alerts to secondary contacts (`priority_tier='SECONDARY'`).
     - Logs an `EscalationEvent` with `event_type = 'STAGE_ESCALATED'`.

4. **Escalate to Emergency Contacts & Community Broadcast (Tier 3):**
   - If no acknowledgment occurs within the cumulative $T_2$ window, the incident escalates to `COMMUNITY_BROADCAST`:
     - Dispatches alerts to Tier 3 emergency contacts (local clinic, resident contacts).
     - Broadcasts alert to on-duty security personnel (`StaffProfile.is_on_duty=True`) and active community volunteers (`VolunteerProfile.is_available=True`).
   - If any guardian acknowledges or a responder accepts the incident, the escalation workflow is immediately stopped (`escalation_status = 'ACKNOWLEDGED'` or `'COMPLETED'`), and `response_deadline` is cleared.

---

## 3. Step 2: Community Assistance Management

### Capabilities Implemented
1. **Volunteer Availability Status:**
   - Community volunteers can manage their readiness status across three explicit states:
     - `AVAILABLE`: Ready and willing to receive and accept incident dispatches.
     - `BUSY`: Currently occupied with an active emergency or task.
     - `UNAVAILABLE`: Off-duty or away.
   - Synchronized two-way binding between `availability_status` (TextChoices) and boolean `is_available`.
   - API endpoints:
     - `GET /api/v1/auth/volunteer/availability/`: View current volunteer status.
     - `PATCH /api/v1/auth/volunteer/availability/`: Update readiness status.
     - `GET /api/v1/auth/volunteers/?status=AVAILABLE`: List active community volunteers for society admins and emergency dispatchers.

2. **Incident Acceptance Workflow:**
   - Dedicated endpoint: `POST /api/v1/incidents/{id}/accept/`.
   - Atomic concurrency locking (`select_for_update`) guarantees exclusive acceptance: only one responder can accept an incident.
   - If another responder attempts to accept an already-accepted incident, returns `409 Conflict` or descriptive rejection.
   - Updates incident `status` from `OPEN` to `ACTIVE_RESPONSE` (and `ACCEPTED`), sets `assigned_responder`, and creates an `IncidentAssignment` record.
   - Automatically posts an informational system update to the incident discussion thread and emits an SSE update event.

3. **Responder Assignment:**
   - Full tracking of assignments via `IncidentAssignment` model:
     - Records `assigned_at`, `accepted_at`, `rejected_at`, and `rejection_reason`.
     - Allows responders to decline or release assignments if hindered, reverting the incident back to the available pool.
   - Endpoint: `GET /api/v1/incidents/{id}/assignments/`.

4. **Assistance Tracking:**
   - Complete 5-stage progressive assistance lifecycle:
     1. `ACCEPTED`: Responder has taken ownership of the incident.
     2. `ON_THE_WAY`: Responder is traveling to the resident's flat/location.
     3. `ARRIVED`: Responder is on-scene outside/inside the flat.
     4. `ASSISTANCE_IN_PROGRESS`: Actively administering first aid or assistance.
     5. `COMPLETED`: Immediate assistance rendered, incident ready for closure.
   - Managed via `POST /api/v1/incidents/{id}/assistance-progress/` and audited via `GET /api/v1/incidents/{id}/assistance-activities/`.
   - Automatic GPS coordinates logging (`latitude`, `longitude`) during milestone status reports.

---

## 4. API Endpoints Reference

| Method | Endpoint | Description | Role / Auth |
|---|---|---|---|
| `POST` | `/api/v1/sos/trigger/` | Triggers SOS, dispatches Tier 1 Primary Guardian alert | Resident |
| `GET` | `/api/v1/incidents/{id}/status/` | Retrieves current status, escalation stage, and deadline | Authenticated |
| `POST` | `/api/v1/incidents/{id}/accept/` | Responder accepts incident (exclusive lock) | Responder (Staff/Volunteer) |
| `POST` | `/api/v1/incidents/{id}/assistance-progress/` | Progressive tracking: ACCEPTED -> ON_THE_WAY -> ARRIVED -> ASSISTANCE_IN_PROGRESS -> COMPLETED | Assigned Responder |
| `GET` | `/api/v1/incidents/{id}/assistance-activities/` | Chronological log of assistance milestones | Authenticated |
| `GET` | `/api/v1/incidents/{id}/assignments/` | History of responder assignments and declines | Authenticated |
| `GET` | `/api/v1/auth/volunteer/availability/` | Check volunteer readiness status | Volunteer |
| `PATCH` | `/api/v1/auth/volunteer/availability/` | Set volunteer status (AVAILABLE, BUSY, UNAVAILABLE) | Volunteer |
| `GET` | `/api/v1/auth/volunteers/` | Society roster of registered volunteers and availability | Society Member |

---

## 5. Verification & Automated Test Results

### 1. Backend Py-Compile Check
```powershell
python -m py_compile backend/incidents/services.py backend/incidents/views.py backend/accounts/views.py
# Result: 0 Syntax Errors, 100% clean compilation
```

### 2. Frontend Test Specifications (`tests/guardian_escalation.test.ts` & `tests/community_assistance.test.ts`)
- `✓ validates initial incident creation with Tier 1 Primary Guardian notification`
- `✓ validates configurable response time windows (T1 and T2 timeout rules)`
- `✓ verifies strict sequential escalation progression: Tier 1 -> Tier 2 -> Tier 3`
- `✓ validates audit event records for escalation notifications`
- `✓ ensures escalation stops immediately when incident is acknowledged or resolved`
- `✓ validates volunteer availability statuses and transitions`
- `✓ validates incident assignment data model and exclusive acceptance state`
- `✓ verifies complete 5-stage assistance tracking lifecycle progression`
- `✓ handles assignment decline and release correctly`
- `✓ enforces role authorization: resident cannot transition responder assistance statuses`

