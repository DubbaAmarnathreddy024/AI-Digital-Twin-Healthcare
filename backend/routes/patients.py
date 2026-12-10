
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.dependencies.auth import (
    get_current_user,
    require_patient_access,
)
from database.models import (
    Patient,
    User,
    DoctorPatientAssignment,
)


router = APIRouter(
    prefix="/patients",
    tags=["Patients"],
)


@router.get("/")
def get_patients(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.role == "patient":
        patients = [user.patient] if user.patient is not None else []

    elif user.role == "doctor":
        patients = (
            db.query(Patient)
            .join(
                DoctorPatientAssignment,
                DoctorPatientAssignment.patient_id == Patient.id,
            )
            .filter(
                DoctorPatientAssignment.doctor_user_id == user.id,
            )
            .order_by(Patient.id.asc())
            .all()
        )

    else:
        raise HTTPException(
            status_code=403,
            detail="Access denied",
        )

    return {
        "count": len(patients),
        "patients": [
            {
                "id": patient.id,
                "patient_id": patient.patient_id,
                "name": patient.name,
                "age": patient.age,
                "sex": patient.sex,
            }
            for patient in patients
        ],
    }


@router.get("/{patient_id}")
def get_patient(
    patient_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    patient = (
        db.query(Patient)
        .filter(Patient.patient_id == patient_id)
        .first()
    )

    if patient is None:
        raise HTTPException(
            status_code=404,
            detail="Patient not found",
        )

    require_patient_access(user, patient, db)

    return {
        "id": patient.id,
        "patient_id": patient.patient_id,
        "name": patient.name,
        "age": patient.age,
        "sex": patient.sex,
    }
