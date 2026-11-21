# Community Emergency Response Platform with Network Assistance

A web-based emergency response platform designed to help residents report emergencies, notify guardians, coordinate community volunteers, and manage incidents from creation to closure. The platform also provides Progressive Web App (PWA) capabilities for improved accessibility and offline access to supported application features.

## Project Overview

The Community Emergency Response Platform provides a centralized system for emergency communication and coordination.

Residents can raise SOS alerts, create emergency incidents, notify emergency contacts, request community assistance, communicate through incident-based chat, and track emergency responses until resolution.

## Project Objectives

- Provide a simple emergency reporting system.
- Enable SOS alerts and emergency notifications.
- Support automatic guardian escalation.
- Connect residents with available community volunteers.
- Provide incident-based communication and response updates.
- Maintain incident history and closure records.
- Improve accessibility through Progressive Web App functionality.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, JavaScript, HTML, CSS |
| Backend | Python, Django, Django REST Framework |
| Database | PostgreSQL, SQLite (development configuration) |
| Authentication | Role-based authentication |
| PWA | Service Workers, Web App Manifest, Cache API |
| Tools | Git, GitHub, VS Code, Postman |

## Project Milestones

All three development milestones have been implemented.

### Milestone 1 – Core Platform Development

- User authentication and role-based access.
- Resident, guardian, volunteer, and administrator workflows.
- Resident dashboard.
- SOS emergency reporting.
- Incident creation and management.
- Backend API and database integration.

### Milestone 2 – SOS Alert and Emergency Notification Management

- SOS alert creation and management.
- Emergency contact and guardian notification workflows.
- Notification delivery status tracking.
- Retry handling for failed notifications.
- Role-based access to emergency information.
- Emergency response coordination.

### Milestone 3 – Advanced Emergency Response and PWA Implementation

Milestone 3 introduces advanced emergency coordination, communication, incident lifecycle management, and PWA functionality.

#### 1. Guardian Escalation Workflow

- Primary guardian notification.
- Configurable guardian response window.
- Escalation to secondary guardians when there is no response.
- Emergency contact escalation.
- Guardian response tracking.

#### 2. Community Assistance Management

- Volunteer availability management.
- Community assistance requests.
- Incident acceptance by volunteers.
- Responder assignment and coordination.
- Five-stage assistance tracking.

#### 3. Emergency Chat Module

- Incident-based communication.
- Message exchange between relevant users.
- Audio notification support.
- Quick message presets.
- Communication linked to emergency incidents.

#### 4. Contact Directory and Response Updates

- Emergency contact directory.
- Emergency response updates.
- Communication history.
- Printable emergency safety card.
- Centralized access to important emergency contact information.

#### 5. Incident Lifecycle Management

- Structured incident lifecycle tracking.
- Five incident stages:
  - Open
  - Active Response
  - Escalated
  - Resolved
  - Closed
- Incident details and evidence management.
- Response progress tracking.

#### 6. Closure Documentation

- Incident resolution details.
- Closure notes.
- Incident history maintenance.
- Final closure validation.
- Emergency resolution records.

#### 7. Progressive Web App (PWA)

- Service worker registration.
- Application shell caching.
- Offline access to supported application features.
- Cached incident and notification data.
- Offline SOS restrictions with emergency service guidance.
- PWA installation support.
- Standalone application experience.
- Application update notification.

## Project Structure

```text
community_emergency_response_platform/
│
├── backend/
│   ├── manage.py
│   ├── requirements.txt
│   └── ...
│
├── frontend/
│   ├── src/
│   ├── public/
│   └── ...
│
├── Milestone_3_Documentation/
│   └── ...
│
├── milestone2_completion_report.md
├── milestone3_completion_report.md
└── README.md
```

*The structure above highlights the main project components. Individual application files and folders are omitted for readability.*

## Running the Project Locally

### Backend Setup

1. Navigate to the backend directory:

```bash
cd backend
```

2. Create a virtual environment:

```bash
python -m venv venv
```

3. Activate it in Windows PowerShell:

```powershell
.\venv\Scripts\Activate.ps1
```

4. Install dependencies:

```bash
pip install -r requirements.txt
```

5. Configure the required environment variables using the provided example configuration.

6. Apply database migrations:

```bash
python manage.py migrate
```

7. Start the backend server:

```bash
python manage.py runserver
```

### Frontend Setup

1. Open another terminal and navigate to the frontend directory:

```bash
cd frontend
```

2. Install dependencies:

```bash
npm install
```

3. Start the development server:

```bash
npm run dev
```

Open the frontend URL displayed in the terminal.

*Database credentials, environment variables, and external service configurations must be supplied for the local environment. Do not commit actual secrets or credentials.*

## Testing and Validation

The application has undergone functional and integration checks during development.

Validation areas include:

- User authentication and role-based access.
- SOS incident creation and management.
- Guardian notification and escalation workflows.
- Volunteer availability and assistance tracking.
- Incident-based chat and response updates.
- Incident lifecycle and closure documentation.
- PWA installation and service worker functionality.
- Offline application shell and cached data access.
- Offline SOS handling and emergency guidance.
- Frontend and backend integration.

## Documentation

Project documentation and milestone reports are maintained in the repository.

- [Milestone 2 Completion Report](docs/milestone2_completion_report.md)
- [Milestone 3 Completion Report](docs/milestone3_completion_report.md)
- [Milestone 3 Documentation Folder](docs/Milestone_3_Documentation/)
- [Architecture Guide](docs/ARCHITECTURE.md)
- [Setup Guide](docs/SETUP_GUIDE.md)
- [Postman API Collection](tools/postman/postman_collection.json)

## Future Scope

- Integration with production-ready emergency notification providers.
- Deployment to a production environment.
- Improved location-based emergency responder coordination.
- Additional reliability, security, and performance enhancements.
- Further mobile application integration.

## Internship Information

**Program:** Infosys Springboard Virtual Internship – 2026

**Project:** Web-Based Community Emergency Response Platform with Network Assistance using Mobile App

**Project Status:** Milestones 1, 2, and 3 completed.

---

**Developed as part of the Infosys Springboard Virtual Internship – 2026.**