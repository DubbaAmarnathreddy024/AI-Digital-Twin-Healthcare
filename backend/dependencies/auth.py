
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer
from sqlalchemy.orm import Session

from backend.auth import decode_access_token
from backend.database import get_db

from database.models import (
    User,
    Patient,
    DoctorPatientAssignment,
)


security = HTTPBearer(auto_error=False)


# ============================================================
# GET CURRENT AUTHENTICATED USER
# ============================================================

def get_current_user(
    credentials=Depends(security),
    db: Session = Depends(get_db),
) -> User:

    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        payload = decode_access_token(
            credentials.credentials
        )

        user_id = int(payload["sub"])

    except Exception:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = (
        db.query(User)
        .filter(User.id == user_id)
        .first()
    )

    if user is None:
        raise HTTPException(
            status_code=401,
            detail="User not found",
        )

    if user.role not in {"patient", "doctor","admin"}:
        raise HTTPException(
            status_code=403,
            detail="Unsupported user role",
        )

    return user


# ============================================================
# VERIFY PATIENT ACCESS
# ============================================================

def require_patient_access(
    user: User,
    patient: Patient,
    db: Session,
):
    """
    Patients:
        Can access only their own records.

    Doctors:
        Can access only explicitly assigned patients.
    """

    # --------------------------------------------------------
    # PATIENT ACCESS
    # --------------------------------------------------------

    if user.role == "patient":

        if (
            user.patient is None
            or user.patient.id != patient.id
        ):
            raise HTTPException(
                status_code=403,
                detail="You can only access your own health records",
            )

        return True

    # --------------------------------------------------------
    # DOCTOR ACCESS
    # --------------------------------------------------------

    if user.role == "doctor":

        assignment = (
            db.query(DoctorPatientAssignment.id)
            .filter(
                DoctorPatientAssignment.doctor_user_id == user.id,
                DoctorPatientAssignment.patient_id == patient.id,
            )
            .first()
        )

        if assignment is None:
            raise HTTPException(
                status_code=403,
                detail="You are not assigned to this patient",
            )

        return True

    raise HTTPException(
        status_code=403,
        detail="Access denied",
    )
