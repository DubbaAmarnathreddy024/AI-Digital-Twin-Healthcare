
from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.auth import (
    verify_password,
    create_access_token,
)

from backend.dependencies.auth import (
    get_current_user as get_authenticated_user,
)

from database.models import User


router = APIRouter(
    prefix="/auth",
    tags=["Authentication"],
)


# ============================================================
# LOGIN REQUEST SCHEMA
# ============================================================

class LoginRequest(BaseModel):
    username: str = Field(
        min_length=1,
        max_length=100,
    )

    password: str = Field(
        min_length=1,
        max_length=128,
    )


# ============================================================
# LOGIN
# ============================================================

@router.post("/login")
def login(
    credentials: LoginRequest,
    db: Session = Depends(get_db),
):
    """
    Authenticate a patient or doctor using JSON credentials.
    Return a JWT access token.
    """

    username = credentials.username.strip()
    password = credentials.password

    if not username:
        raise HTTPException(
            status_code=400,
            detail="Username cannot be empty",
        )

    user = (
        db.query(User)
        .filter(User.username == username)
        .first()
    )

    if not user:
        raise HTTPException(
            status_code=401,
            detail="Invalid username or password",
        )

    try:
        password_valid = verify_password(
            password,
            user.password_hash,
        )
    except (ValueError, TypeError):
        password_valid = False

    if not password_valid:
        raise HTTPException(
            status_code=401,
            detail="Invalid username or password",
        )
    # Block inactive, pending, or rejected accounts
    if user.account_status != "active":
        if user.account_status == "pending":
            raise HTTPException(
                status_code=403,
                detail="Your account is awaiting admin approval.",
            )

        if user.account_status == "rejected":
            raise HTTPException(
                status_code=403,
                detail="Your doctor registration was rejected. Contact the administrator.",
            )

        raise HTTPException(
            status_code=403,
            detail="Your account is inactive.",
        )
    # ADMIN LOGIN
    if user.role == "admin":
        token = create_access_token(
            user_id=user.id,
            username=user.username,
            patient_id=None,
            role=user.role,
        )

        return {
            "access_token": token,
            "token_type": "bearer",
            "user": {
                "id": user.id,
                "username": user.username,
                "patient_id": None,
                "role": "admin",
                "name": user.full_name or "Administrator",
            },
        }

    # --------------------------------------------------------
    # PATIENT LOGIN
    # --------------------------------------------------------

    if user.role == "patient":

        patient = user.patient

        if not patient:
            raise HTTPException(
                status_code=401,
                detail="Patient account is not linked",
            )

        token = create_access_token(
            user_id=user.id,
            username=user.username,
            patient_id=patient.patient_id,
            role=user.role,
        )

        return {
            "access_token": token,
            "token_type": "bearer",
            "user": {
                "id": user.id,
                "username": user.username,
                "patient_id": patient.patient_id,
                "role": user.role,
                "name": patient.name,
            },
        }

    # --------------------------------------------------------
    # DOCTOR LOGIN
    # --------------------------------------------------------

    if user.role == "doctor":

        token = create_access_token(
            user_id=user.id,
            username=user.username,
            patient_id=None,
            role=user.role,
        )

        return {
            "access_token": token,
            "token_type": "bearer",
            "user": {
                "id": user.id,
                "username": user.username,
                "patient_id": None,
                "role": user.role,
                "name": "Doctor",
            },
        }

    raise HTTPException(
        status_code=403,
        detail="Unsupported user role",
    )


# ============================================================
# CURRENT AUTHENTICATED USER
# ============================================================

@router.get("/me")
def get_me(
    user: User = Depends(get_authenticated_user),
):
    if user.role == "admin":
        return {
            "id": user.id,
            "username": user.username,
            "patient_id": None,
            "role": "admin",
            "name": user.full_name or "Administrator",
        }

    # --------------------------------------------------------
    # PATIENT
    # --------------------------------------------------------

    if user.role == "patient":

        patient = user.patient

        if not patient:
            raise HTTPException(
                status_code=401,
                detail="Patient account is not linked",
            )

        return {
            "id": user.id,
            "username": user.username,
            "patient_id": patient.patient_id,
            "role": user.role,
            "name": patient.name,
        }

    # --------------------------------------------------------
    # DOCTOR
    # --------------------------------------------------------

    if user.role == "doctor":

        return {
            "id": user.id,
            "username": user.username,
            "patient_id": None,
            "role": user.role,
            "name": "Doctor",
        }

    raise HTTPException(
        status_code=403,
        detail="Unsupported user role",
    )
