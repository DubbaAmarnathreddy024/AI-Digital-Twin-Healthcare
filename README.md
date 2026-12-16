# HealthTwin – AI-Powered Digital Twin for Healthcare

An AI-driven healthcare platform that combines patient management, machine learning predictions, digital twin concepts, and health monitoring into a unified system.

## Overview

HealthTwin is a research-oriented healthcare prototype designed to support patient data management and AI-assisted health risk analysis.

The platform provides separate interfaces for patients, doctors, and administrators, enabling structured healthcare workflows and centralized patient management.

## Key Features

- **Patient Registration:** Patients can create accounts and access their healthcare dashboard.
- **Doctor Registration:** Doctors can register and await administrator approval.
- **Admin Dashboard:** Administrators can manage users, approve doctors, and assign patients.
- **Role-Based Authentication:** Access is controlled according to user roles.
- **Digital Twin:** Software-based representation of patient health information.
- **AI Risk Prediction:** Machine learning-based health risk analysis.
- **Explainable AI:** SHAP-based global model explanations.
- **Wearable Monitoring:** Simulated wearable data and health history.
- **Alert Management:** Create, acknowledge, resolve, and dismiss monitoring alerts.
- **PDF Health Reports:** Generate patient health reports.

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | React.js, Vite |
| Backend | Python, FastAPI |
| Database | PostgreSQL |
| ORM | SQLAlchemy |
| Authentication | JWT |
| Machine Learning | Random Forest |
| Explainable AI | SHAP |
| API Documentation | Swagger UI |

## System Architecture

The application follows a frontend-backend-database architecture.

1. React frontend provides patient, doctor, and admin interfaces.
2. FastAPI backend handles authentication, business logic, and API requests.
3. PostgreSQL stores user, patient, assignment, and monitoring information.
4. Machine learning components provide AI-assisted risk predictions.

## Project Structure

```text
AI-Digital-Twin-Healthcare/
│
├── backend/
│   ├── dependencies/
│   ├── routes/
│   └── main.py
│
├── database/
│   └── models.py
│
├── frontend/
│   └── src/
│       ├── pages/
│       ├── App.jsx
│       └── App.css
│
├── create_admin.py
├── .gitignore
└── README.md
```

## Installation and Setup

### Prerequisites

- Python
- Node.js and npm
- PostgreSQL
- Git

### 1. Clone the repository

```bash
git clone https://github.com/DubbaAmarnathreddy024/AI-Digital-Twin-Healthcare.git

cd AI-Digital-Twin-Healthcare
```

### 2. Configure the database

Create a PostgreSQL database named:

```text
ai_healthcare
```

Configure the database connection using your local environment settings. Never commit database passwords or secret keys.

### 3. Start the backend

Activate your Python virtual environment and install the dependencies listed in the project's requirements file.

Run:

```bash
uvicorn backend.main:app --reload --port 8001
```

Backend:

```text
http://127.0.0.1:8001
```

API documentation:

```text
http://127.0.0.1:8001/docs
```

### 4. Start the frontend

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local frontend URL displayed by Vite.

## Security

- JWT-based authentication.
- Role-based access control.
- Patient data access restrictions.
- Doctor-patient assignment-based authorization.
- Administrator-controlled doctor approval.

## Current Limitations

- Wearable monitoring includes simulated data; real-device synchronization is not established.
- The system is a research prototype and has not been clinically validated.
- AI predictions should not be interpreted as medical diagnoses.

## Future Enhancements

- Integration with real wearable devices.
- Real-time health monitoring.
- Expanded clinical datasets and model evaluation.
- Advanced explainable AI.
- Improved interoperability with healthcare systems.

## Disclaimer

HealthTwin is an academic research prototype developed for educational and demonstration purposes. It is not intended to replace professional medical advice, diagnosis, or treatment.

## Author

**Dubba Amarnath Reddy**

GitHub: https://github.com/DubbaAmarnathreddy024

Project: [AI-Digital-Twin-Healthcare](https://github.com/DubbaAmarnathreddy024/AI-Digital-Twin-Healthcare)
