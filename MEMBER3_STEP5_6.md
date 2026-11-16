# Member 3 (Pujitha) - Step 5 & Step 6

Add-on only: no existing file's logic was changed.

## Step 5: Incident Lifecycle Management
Open -> Active Response -> Escalated -> Resolved -> Closed
- Every status / escalation-stage change of an incident is logged automatically (`incident_lifecycle/signals.py`).
- `GET /api/v1/incidents/{id}/lifecycle/` - current phase, when each phase was reached, allowed next statuses.

## Step 6: Closure Documentation
- Resolution details: `PATCH /api/v1/incidents/{id}/closure/` (resolution type, resident condition, summary, actions taken, follow-up).
- Closure notes: same endpoint (`closure_notes`); mirrored into the existing `Incident.closure_notes`.
- Incident history: `GET /api/v1/incidents/{id}/history/`.
- Final closure status: `POST /api/v1/incidents/{id}/close/` -> CLOSED (needs a RESOLVED incident + resolution summary; read-only afterwards).
  CLOSED is stored on `IncidentClosure.final_status`; `Incident.status` itself stays RESOLVED.

## Files
Backend (new app `backend/incident_lifecycle/`): models, signals, lifecycle rules, serializers, views, urls, migration, tests.
Frontend (new): `src/types/lifecycle.ts`, `src/services/lifecycleApi.ts`, `src/components/IncidentLifecyclePanel.tsx`.

## One-line hookups in existing files (additions only)
- `backend/config/settings.py`: `'incident_lifecycle'` added to INSTALLED_APPS
- `backend/config/urls.py`: two `include('incident_lifecycle.urls')` lines
- `src/components/IncidentsView.tsx`: one import + one `<IncidentLifecyclePanel />` element

## Run
    cd backend && python manage.py migrate && python manage.py test incident_lifecycle

## Remaining Step 5 additions completed in this update

- Added Member 3-owned `IncidentDetails` storage for an incident title and readable location text. This is a separate one-to-one table and does not alter `incidents.Incident` or Member 1's serializers/views.
- Added `IncidentEvidence` storage and authenticated upload/download endpoints. JPG, PNG, WEBP and PDF files up to 10 MB are accepted; downloads require authentication and the same incident visibility rules.
- Added the Incident Information & Evidence panel to the lifecycle UI, including title/location editing, evidence upload and authenticated download.
- Aligned the lifecycle and history display labels with the milestone terminology: OPEN=Reported, ACKNOWLEDGED=Acknowledged, ACCEPTED=Assigned, ACTIVE_RESPONSE=In Progress, RESOLVED=Resolved, CLOSED=Closed. Existing database status values remain unchanged.
- Corrected lifecycle signal history so model-level status changes are no longer falsely attributed to the assigned responder. Where a save occurs outside a request-aware lifecycle endpoint, the actor is recorded as System because the existing Member 1 status endpoints do not pass the authenticated actor to the Member 3 signal. Closure and final-close actions continue to record the actual request user.

### New API routes

- `GET/PATCH /api/v1/incidents/{id}/details/`
- `GET/POST /api/v1/incidents/{id}/evidence/` (multipart field name: `file`)
- `GET /api/v1/incidents/{id}/evidence/{evidence_id}/download/` (authenticated)

### Database setup

Run `python manage.py migrate` from the `backend` directory to apply `incident_lifecycle.0002_incidentdetails_incidentevidence`. Uploaded evidence is stored under `MEDIA_ROOT` (default: `backend/media`). Configure a persistent, access-controlled media storage location for deployed environments.

### Verification note

Python syntax compilation passed in the build environment. Full Django migration/runtime checks and frontend build were not run because Django and the Node dependencies are not installed in this environment.
