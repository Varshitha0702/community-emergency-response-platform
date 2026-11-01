# Community Emergency Response Platform with Network Assistance

A web-based community emergency response platform designed to help residents report emergencies, notify relevant community members, and coordinate emergency assistance.

## Project Overview

The platform provides a centralized system for managing community emergencies. Residents can raise SOS alerts, guardians and security personnel can receive notifications, and eligible volunteers can be informed to assist during emergencies.

The project is developed as part of the **Infosys Springboard Virtual Internship – 2026**.

## Technology Stack

### Frontend
- React
- TypeScript
- Vite
- CSS

### Backend
- Python
- Django
- Django REST Framework

### Database
- PostgreSQL

### Testing and API Tools
- Postman
- Vitest
- Django Test Framework

## User Roles

The platform supports the following roles:

- **Resident:** Raises SOS alerts, manages contacts, and views incident information.
- **Guardian:** Receives emergency notifications and monitors incidents involving linked residents.
- **Volunteer:** Receives relevant emergency alerts and can assist the community.
- **Security:** Receives emergency notifications for community-level response.
- **Admin:** Manages and oversees platform operations.

Each user operates under an assigned role.

## Milestone 2 – SOS Alert and Emergency Notification Management

Milestone 2 focuses on implementing SOS incident management and emergency notification functionality.

### Implemented Features

#### 1. SOS Alert Management
- Create SOS emergency incidents.
- Select emergency categories.
- Add emergency descriptions.
- Support optional GPS location.
- Generate unique incident IDs.
- Maintain incident status, including OPEN.
- Store incident information in PostgreSQL.

#### 2. Incident Management
- Retrieve incident lists.
- View individual incident details.
- Access resident incident history.
- Apply role-based access restrictions.

#### 3. Emergency Notification Management
- Identify relevant recipients based on user roles and community relationships.
- Route notifications to guardians, security personnel, and eligible volunteers.
- Support notification channels such as FCM, SMS, and in-app notifications.
- Track notification delivery statuses:
  - PENDING
  - SENT
  - DELIVERED
  - FAILED

#### 4. Notification Tracking
- Retrieve notifications.
- View incident-related notifications.
- Mark notifications as read.
- Track delivery status separately from read and acknowledgment status.

#### 5. Notification Retry
- Retry failed notification jobs.
- Maintain retry counts.
- Apply retry limits.
- Prevent duplicate processing during retries.

#### 6. OTP and Verification
- Implement contact verification functionality.
- Support development-mode OTP simulation.

#### 7. Role-Based Access Control
- Restrict access according to assigned user roles.
- Protect incident information from unauthorized users.

## Project Structure

```text
community_emergency_response_platform/
│
├── backend/
│   ├── accounts/
│   ├── config/
│   ├── core/
│   ├── incidents/
│   ├── societies/
│   ├── manage.py
│   └── requirements.txt
│
├── src/
│   ├── components/
│   ├── services/
│   ├── types/
│   └── main.tsx
│
├── tests/
│
├── postman_collection.json
├── ARCHITECTURE.md
├── SETUP_GUIDE.md
├── docker-compose.yml
├── milestone2_completion_report.md
├── milestone2_verification_audit.md
├── package.json
├── package-lock.json
├── tsconfig.json
├── vite.config.ts
├── index.html
└── README.md
```

## Local Setup and Execution

### Prerequisites

- Python
- Node.js and npm
- PostgreSQL
- Git

### 1. Clone the Repository

```bash
git clone <repository-url>
cd community_emergency_response_platform
```

### 2. Backend Setup

Open a terminal in the project directory.

```bash
cd backend
python -m venv venv
```

Activate the virtual environment.

Windows:

```powershell
venv\Scripts\activate
```

Install backend dependencies:

```bash
pip install -r requirements.txt
```

Configure the database credentials and other environment variables in the backend `.env` file using `.env.example` as a reference.

Apply migrations:

```bash
python manage.py migrate
```

Start the Django development server:

```bash
python manage.py runserver
```

Backend:

`http://127.0.0.1:8000/`

### 3. Frontend Setup

Open another terminal in the project root.

```bash
npm install
npm run dev
```

Frontend:

`http://localhost:5173/`

Keep both development servers running while using the application.

## API Testing

The project includes a Postman collection:

`postman_collection.json`

Import this collection into Postman to test the available backend APIs.

The collection supports testing workflows related to:
- Authentication and user verification
- SOS incident creation
- Incident retrieval
- Notification management
- Notification read status
- Failed notification retry
- Role-based access

## Testing Summary

Reported test results after Milestone 2 implementation:

| Test Suite | Passed |
|---|---:|
| Backend tests | 112/112 |
| Frontend tests | 18/18 |
| **Total** | **130/130** |

Additional manual API verification covered SOS creation, recipient routing, notification delivery simulation, retry behavior, read status, and access restrictions.

## Development Notification Provider

The current development notification provider uses mock/simulated delivery.

- Notification jobs can simulate successful and failed delivery.
- Retry functionality can be tested using simulated failures.
- Development-mode delivery does not represent actual SMS, email, or push notification delivery.

Real notification provider integration requires appropriate service configuration.

## Documentation

Additional project documentation:

- `ARCHITECTURE.md` – System architecture and component organization.
- `SETUP_GUIDE.md` – Detailed environment setup instructions.
- `milestone2_completion_report.md` – Milestone 2 implementation summary.
- `milestone2_verification_audit.md` – Verification and testing audit.

## Project Status

**Milestone 2: SOS Alert and Emergency Notification Management System**

The core SOS incident management, notification routing, delivery tracking, retry handling, and role-based access functionality have been implemented and tested in the development environment.

Further integration, deployment, and real notification provider configuration depend on subsequent project requirements.

## Internship

**Infosys Springboard Virtual Internship – 2026**

Project: Community Emergency Response Platform with Network Assistance (Mobile App)
