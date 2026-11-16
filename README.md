# Development-of-a-Web-Based-Community-Emergency-Response-Platf-with-Net-Assis-using-Mob-App-OCT-2026

# Community Emergency Response Platform

A web-based platform developed as part of the **Infosys Springboard Virtual Internship** to support community safety and emergency response. The project brings together user management, authentication, society management, and API-based communication to help provide a foundation for coordinated emergency services.

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Prerequisites](#prerequisites)
- [Installation and Setup](#installation-and-setup)
- [Running the Application](#running-the-application)
- [API Documentation](#api-documentation)
- [Security](#security)
- [Contributing](#contributing)
- [Project Status](#project-status)
- [License](#license)

## Overview

The platform is designed to support community-based emergency management by providing user authentication, community and residential information management, and communication between frontend and backend services.

The application uses a web frontend, a Django backend, REST APIs, and a PostgreSQL database.

## Features

- User registration and authentication
- Role-based access control
- Society management
- Block and flat management
- Resident mapping
- Emergency contact management
- REST API development and integration
- Backend validation and database integration

Feature availability may vary according to the current implementation status.

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | Python, Django |
| API Framework | Django REST Framework |
| Database | PostgreSQL |
| API Documentation | Swagger / OpenAPI |
| Version Control | Git and GitHub |

## System Architecture

The application follows a frontend-backend architecture:

1. Users interact with the frontend.
2. The frontend sends requests to backend REST APIs.
3. The backend validates requests and applies authentication and permission checks.
4. The backend interacts with the database when required.
5. The API returns responses to the frontend.

## Prerequisites

Install the following software before setting up the project:

- Python
- Node.js and npm
- PostgreSQL
- Git

Verify the installations:

```bash
python --version
node -v
npm -v
git --version
```

## Installation and Setup

### 1. Clone the Repository

Replace the repository URL below with the URL of this repository.

```bash
git clone <repository-url>
cd community_emergency_response_platform
```

### 2. Configure the Backend

Navigate to the backend directory:

```bash
cd backend
```

Create a Python virtual environment:

```bash
python -m venv venv
```

Activate it on Windows:

```bash
venv\Scripts\activate
```

Install the backend dependencies if `requirements.txt` is present:

```bash
pip install -r requirements.txt
```

Configure the required environment variables and PostgreSQL connection settings according to the project's configuration. Create or configure the database before running migrations.

Apply database migrations:

```bash
python manage.py migrate
```

### 3. Configure the Frontend

Open a separate terminal in the frontend directory containing `package.json`.

Install the dependencies:

```bash
npm install
```

Configure any required frontend environment variables using the project's environment template, if available.

## Running the Application

### Start the Backend

From the backend directory, with the virtual environment activated:

```bash
python manage.py runserver
```

Default backend URL:

`http://127.0.0.1:8000/`

### Start the Frontend

From the frontend directory:

```bash
npm run dev
```

Open the URL displayed in the terminal. Vite commonly uses:

`http://localhost:5173/`

Keep both development servers running while testing features that require communication between the frontend and backend.

## API Documentation

If Swagger/OpenAPI documentation is enabled in the current backend configuration, access it at:

`http://127.0.0.1:8000/api/docs/`

Use the documentation to inspect available endpoints, request methods, parameters, and response formats.

The available endpoints depend on the current implementation.

## Security

- Do not commit `.env.local` or other files containing private credentials.
- Keep database passwords, private keys, and secret tokens out of source control.
- Use environment templates with placeholder values when documenting configuration.
- Configure database access, authentication, authorization, and API permissions appropriately.
- Do not expose real user information in screenshots or test examples.

## Contributing

Contributions and improvements can be proposed through GitHub.

1. Fork the repository or create a branch, following the repository's access permissions.
2. Make changes relevant to the project.
3. Test the changes before submitting them.
4. Commit the changes with a clear commit message.
5. Open a pull request for review, if permitted by the repository workflow.

## Project Status & Milestone Division

The platform has completed **Milestone 1, Milestone 2, and Milestone 3** with comprehensive test coverage and documentation:
- **Milestone 2 Report:** [`milestone2_completion_report.md`](file:///c:/Users/Anand%20Wadekar/Desktop/community_emergency_response_platform/milestone2_completion_report.md)
- **Milestone 3 Unified Report:** [`milestone3_completion_report.md`](file:///c:/Users/Anand%20Wadekar/Desktop/community_emergency_response_platform/milestone3_completion_report.md)

### Milestone 3 Task Division Documentation:
- **Member 1 – Varshitha (Steps 1 & 2):** [`MEMBER1_STEP1_2.md`](file:///c:/Users/Anand%20Wadekar/Desktop/community_emergency_response_platform/MEMBER1_STEP1_2.md)
  - *Step 1: Guardian Escalation Workflow* (Primary guardian notification, configurable response window, secondary guardian escalation, emergency contacts escalation).
  - *Step 2: Community Assistance Management* (Volunteer availability status, incident acceptance workflow, responder assignment, 5-stage assistance tracking).
- **Member 2 – Anand (Steps 3 & 4):** [`MEMBER2_STEP3_4.md`](file:///c:/Users/Anand%20Wadekar/Desktop/community_emergency_response_platform/MEMBER2_STEP3_4.md)
  - *Step 3: Emergency Chat Module* (Real-time emergency chat, incident discussion thread, send/receive messages, audio chime, quick presets).
  - *Step 4: Contact Directory & Response Updates* (3-tier emergency directory, response updates feed, communication history audit log, printable safety card).
- **Member 3 – Pujitha (Steps 5 & 6):** [`MEMBER3_STEP5_6.md`](file:///c:/Users/Anand%20Wadekar/Desktop/community_emergency_response_platform/MEMBER3_STEP5_6.md)
  - *Step 5: Incident Lifecycle Management* (Open -> Active Response -> Escalated -> Resolved -> Closed, incident details, evidence upload/download).
  - *Step 6: Closure Documentation* (Resolution details, closure notes, immutable incident history, final closure guard).

No license has been specified in this README. Add a license only after the project owner or internship team confirms which license applies to the repository.
