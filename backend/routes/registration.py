
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from backend.database import get_db
from backend.auth import hash_password

from database.models import User, Patient, DigitalTwin


router = APIRouter(
    prefix="/registration",
    tags=["Registration"],
)


class PatientRegistrationRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    username: str = Field(min_length=3, max_length=100)
    password: str = Field(min_length=8, max_length=72)

    email: str | None = Field(default=None, max_length=255)
    age: int | None = Field(default=None, ge=1, le=120)
    sex: int | None = None


@router.post("/patient", status_code=201)
def register_patient(
    data: PatientRegistrationRequest,
    db: Session = Depends(get_db),
):
    full_name = data.full_name.strip()
    username = data.username.strip()
    email = data.email.strip().lower() if data.email else None

    if len(full_name) < 2:
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid full name.",
        )

    if len(username) < 3:
        raise HTTPException(
            status_code=400,
            detail="Username must contain at least 3 characters.",
        )

    if len(data.password.encode("utf-8")) > 72:
        raise HTTPException(
            status_code=400,
            detail="Password must not exceed 72 UTF-8 bytes.",
        )

    if email == "":
        email = None

    # Check existing username
    if db.query(User).filter(User.username == username).first():
        raise HTTPException(
            status_code=409,
            detail="Username already exists.",
        )

    # Check existing email
    if email and db.query(User).filter(User.email == email).first():
        raise HTTPException(
            status_code=409,
            detail="Email already registered.",
        )

    try:
        # 1. Create patient profile
        patient = Patient(
            patient_id=f"P-REG-{uuid4().hex[:10].upper()}",
            name=full_name,
            age=data.age,
            sex=data.sex,
        )

        db.add(patient)
        db.flush()

        # 2. Create linked user account
        user = User(
            username=username,
            password_hash=hash_password(data.password),
            role="patient",
            account_status="active",
            email=email,
            full_name=full_name,
            patient=patient,
        )

        db.add(user)
        db.flush()

        # 3. Initialize the Digital Twin
        twin = DigitalTwin(
            patient_id=patient.id,
            twin_status="active",
        )

        db.add(twin)

        # 4. Commit all three records together
        db.commit()

        return {
            "message": "Patient registered successfully.",
            "user": {
                "id": user.id,
                "username": user.username,
                "role": user.role,
                "account_status": user.account_status,
            },
            "patient": {
                "id": patient.id,
                "patient_id": patient.patient_id,
                "name": patient.name,
                "age": patient.age,
                "sex": patient.sex,
            },
            "digital_twin": {
                "status": twin.twin_status,
            },
            "next_step": "You can now log in using your username and password.",
        }

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Username, email, or patient identifier already exists.",
        )

    except Exception:
        db.rollback()
        raise
