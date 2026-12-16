
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from backend.database import get_db
from backend.auth import hash_password
from backend.dependencies.auth import get_current_user
from database.models import User, Patient, DoctorPatientAssignment


router = APIRouter(tags=["Doctor Registration and Admin"])


# -------------------- REQUEST SCHEMAS --------------------

class DoctorRegistrationRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    username: str = Field(min_length=3, max_length=100)
    password: str = Field(min_length=8, max_length=72)
    email: str = Field(min_length=5, max_length=255)

    specialization: str = Field(min_length=2, max_length=120)
    qualification: str = Field(min_length=2, max_length=150)
    institution: str = Field(min_length=2, max_length=200)
    registration_number: str = Field(min_length=3, max_length=100)
    experience_years: int = Field(ge=0, le=70)


class DoctorRejectionRequest(BaseModel):
    reason: str = Field(min_length=5, max_length=500)


class PatientAssignmentRequest(BaseModel):
    doctor_user_id: int = Field(gt=0)
    patient_id: int = Field(gt=0)


# -------------------- ADMIN GUARD --------------------

def require_admin(user: User = Depends(get_current_user)):
    if user.role != "admin" or user.account_status != "active":
        raise HTTPException(
            status_code=403,
            detail="Administrator access required.",
        )
    return user


# -------------------- DOCTOR REGISTRATION --------------------

@router.post("/registration/doctor", status_code=201)
def register_doctor(
    data: DoctorRegistrationRequest,
    db: Session = Depends(get_db),
):
    username = data.username.strip()
    email = data.email.strip().lower()
    registration_number = data.registration_number.strip().upper()

    if not all([
        data.full_name.strip(),
        username,
        email,
        data.specialization.strip(),
        data.qualification.strip(),
        data.institution.strip(),
        registration_number,
    ]):
        raise HTTPException(
            status_code=400,
            detail="All doctor registration fields are required.",
        )

    if len(data.password.encode("utf-8")) > 72:
        raise HTTPException(
            status_code=400,
            detail="Password must not exceed 72 UTF-8 bytes.",
        )

    if db.query(User).filter(User.username == username).first():
        raise HTTPException(status_code=409, detail="Username already exists.")

    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="Email already registered.")

    if db.query(User).filter(
        User.registration_number == registration_number
    ).first():
        raise HTTPException(
            status_code=409,
            detail="Medical registration number already registered.",
        )

    doctor = User(
        username=username,
        password_hash=hash_password(data.password),
        role="doctor",
        account_status="pending",
        email=email,
        full_name=data.full_name.strip(),
        specialization=data.specialization.strip(),
        qualification=data.qualification.strip(),
        institution=data.institution.strip(),
        registration_number=registration_number,
        experience_years=data.experience_years,
    )

    try:
        db.add(doctor)
        db.commit()
        db.refresh(doctor)

        return {
            "message": "Doctor registration submitted successfully.",
            "doctor": {
                "id": doctor.id,
                "username": doctor.username,
                "full_name": doctor.full_name,
                "role": doctor.role,
                "account_status": doctor.account_status,
            },
            "next_step": "Your account is pending admin verification.",
        }

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Username, email, or registration number already exists.",
        )


# -------------------- LIST PENDING DOCTORS --------------------

@router.get("/admin/doctors/pending")
def get_pending_doctors(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    doctors = (
        db.query(User)
        .filter(
            User.role == "doctor",
            User.account_status == "pending",
        )
        .order_by(User.created_at.asc())
        .all()
    )

    return {
        "count": len(doctors),
        "doctors": [
            {
                "id": doctor.id,
                "full_name": doctor.full_name,
                "username": doctor.username,
                "email": doctor.email,
                "specialization": doctor.specialization,
                "qualification": doctor.qualification,
                "institution": doctor.institution,
                "registration_number": doctor.registration_number,
                "experience_years": doctor.experience_years,
                "created_at": doctor.created_at,
            }
            for doctor in doctors
        ],
    }


# -------------------- APPROVE DOCTOR --------------------

@router.patch("/admin/doctors/{doctor_id}/approve")
def approve_doctor(
    doctor_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    doctor = (
        db.query(User)
        .filter(User.id == doctor_id, User.role == "doctor")
        .first()
    )

    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found.")

    if doctor.account_status != "pending":
        raise HTTPException(
            status_code=409,
            detail=f"Doctor account is already {doctor.account_status}.",
        )

    doctor.account_status = "active"
    doctor.approved_by = admin.id
    doctor.approved_at = datetime.utcnow()
    doctor.rejection_reason = None

    db.commit()

    return {
        "message": "Doctor approved successfully.",
        "doctor_id": doctor.id,
        "account_status": doctor.account_status,
    }


# -------------------- REJECT DOCTOR --------------------

@router.patch("/admin/doctors/{doctor_id}/reject")
def reject_doctor(
    doctor_id: int,
    data: DoctorRejectionRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    doctor = (
        db.query(User)
        .filter(User.id == doctor_id, User.role == "doctor")
        .first()
    )

    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found.")

    if doctor.account_status != "pending":
        raise HTTPException(
            status_code=409,
            detail=f"Doctor account is already {doctor.account_status}.",
        )

    doctor.account_status = "rejected"
    doctor.approved_by = admin.id
    doctor.approved_at = datetime.utcnow()
    doctor.rejection_reason = data.reason.strip()

    db.commit()

    return {
        "message": "Doctor registration rejected.",
        "doctor_id": doctor.id,
        "account_status": doctor.account_status,
    }


# -------------------- LIST PATIENTS AND DOCTORS --------------------


@router.get("/admin/users")
def get_users(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    users = (
        db.query(User)
        .filter(User.role.in_(["patient", "doctor"]))
        .order_by(User.id.desc())
        .all()
    )

    return {
        "count": len(users),
        "users": [
            {
                "id": item.id,
                "username": item.username,
                "full_name": item.full_name,
                "role": item.role,
                "account_status": item.account_status,
                "email": item.email,

                # Existing patient identifier
                "patient_id": (
                    item.patient.patient_id
                    if item.role == "patient" and item.patient
                    else None
                ),

                # New internal numeric patient ID
                "patient_database_id": (
                    item.patient.id
                    if item.role == "patient" and item.patient
                    else None
                ),
            }
            for item in users
        ],
    }



# -------------------- ASSIGN PATIENT TO DOCTOR --------------------

@router.post("/admin/assignments", status_code=201)
def assign_patient(
    data: PatientAssignmentRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    doctor = (
        db.query(User)
        .filter(
            User.id == data.doctor_user_id,
            User.role == "doctor",
            User.account_status == "active",
        )
        .first()
    )

    if not doctor:
        raise HTTPException(
            status_code=404,
            detail="Approved doctor not found.",
        )

    patient = (
        db.query(Patient)
        .filter(Patient.id == data.patient_id)
        .first()
    )

    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")

    existing = (
        db.query(DoctorPatientAssignment)
        .filter(
            DoctorPatientAssignment.doctor_user_id == doctor.id,
            DoctorPatientAssignment.patient_id == patient.id,
        )
        .first()
    )

    if existing:
        raise HTTPException(
            status_code=409,
            detail="This patient is already assigned to this doctor.",
        )

    assignment = DoctorPatientAssignment(
        doctor_user_id=doctor.id,
        patient_id=patient.id,
    )

    try:
        db.add(assignment)
        db.commit()
        db.refresh(assignment)

        return {
            "message": "Patient assigned successfully.",
            "assignment_id": assignment.id,
            "doctor_id": doctor.id,
            "patient_id": patient.patient_id,
        }

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="This assignment already exists.",
        )


# -------------------- LIST EXISTING ASSIGNMENTS --------------------

@router.get("/admin/assignments")
def get_assignments(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    assignments = (
        db.query(DoctorPatientAssignment)
        .order_by(DoctorPatientAssignment.id.desc())
        .all()
    )

    return {
        "count": len(assignments),
        "assignments": [
            {
                "id": item.id,
                "doctor_user_id": item.doctor_user_id,
                "doctor_name": (
                    item.doctor.full_name or item.doctor.username
                    if item.doctor else "Unknown Doctor"
                ),
                "patient_database_id": item.patient_id,
                "patient_id": (
                    item.patient.patient_id
                    if item.patient else None
                ),
                "patient_name": (
                    item.patient.name
                    if item.patient else "Unknown Patient"
                ),
            }
            for item in assignments
        ],
    }
