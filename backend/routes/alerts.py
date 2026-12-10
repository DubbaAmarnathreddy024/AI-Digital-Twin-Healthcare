from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.dependencies.auth import get_current_user, require_patient_access
from database.models import Alert, Patient, User

router = APIRouter(prefix="/alerts", tags=["Health Alerts"])


class AlertActionRequest(BaseModel):
    note: Optional[str] = Field(default=None, max_length=2000)


def _get_patient_or_404(patient_id: str, db: Session) -> Patient:
    patient = db.query(Patient).filter(Patient.patient_id == patient_id).first()
    if patient is None:
        raise HTTPException(status_code=404, detail="Patient not found")
    return patient


def _get_alert_or_404(alert_id: int, patient: Patient, db: Session) -> Alert:
    alert = (
        db.query(Alert)
        .filter(Alert.id == alert_id, Alert.patient_id == patient.id)
        .first()
    )
    if alert is None:
        raise HTTPException(status_code=404, detail="Alert not found for this patient")
    return alert


def _serialize_alert(alert: Alert, patient: Patient) -> dict:
    return {
        "id": alert.id,
        "patient_id": patient.patient_id,
        "patient_name": patient.name,
        "type": alert.alert_type,
        "message": alert.message,
        "value": float(alert.value) if alert.value is not None else None,
        "severity": (alert.severity or "other").lower(),
        "created_at": alert.created_at.isoformat() if alert.created_at else None,
        "status": alert.status or "open",
        "acknowledged_by": alert.acknowledged_by,
        "acknowledged_at": alert.acknowledged_at.isoformat() if alert.acknowledged_at else None,
        "resolved_by": alert.resolved_by,
        "resolved_at": alert.resolved_at.isoformat() if alert.resolved_at else None,
        "dismissed_by": alert.dismissed_by,
        "dismissed_at": alert.dismissed_at.isoformat() if alert.dismissed_at else None,
        "doctor_note": alert.doctor_note,
        "occurrence_count": alert.occurrence_count or 1,
        "last_seen_at": alert.last_seen_at.isoformat() if alert.last_seen_at else None,
    }


def _require_doctor(user: User) -> None:
    if user.role != "doctor":
        raise HTTPException(status_code=403, detail="Only assigned doctors can perform this action")


@router.get("/{patient_id}")
def get_patient_alerts(
    patient_id: str,
    status: Optional[str] = Query(default=None, pattern="^(open|acknowledged|resolved|dismissed)$"),
    limit: int = Query(default=50, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    patient = _get_patient_or_404(patient_id, db)
    require_patient_access(user, patient, db)

    query = db.query(Alert).filter(Alert.patient_id == patient.id)
    if status:
        query = query.filter(Alert.status == status)
    alerts = query.order_by(Alert.created_at.desc(), Alert.id.desc()).limit(limit).all()

    all_counts = {key: 0 for key in ("critical", "high", "warning", "other")}
    status_counts = {key: 0 for key in ("open", "acknowledged", "resolved", "dismissed")}
    count_rows = db.query(Alert.severity, Alert.status).filter(Alert.patient_id == patient.id).all()
    for severity, alert_status in count_rows:
        key = (severity or "other").lower()
        all_counts[key if key in all_counts else "other"] += 1
        status_key = (alert_status or "open").lower()
        if status_key in status_counts:
            status_counts[status_key] += 1

    return {
        "status": "success",
        "patient": {"patient_id": patient.patient_id, "name": patient.name},
        "count": len(alerts),
        "limit": limit,
        "severity_counts": all_counts,
        "status_counts": status_counts,
        "alerts": [_serialize_alert(item, patient) for item in alerts],
    }


@router.patch("/{patient_id}/{alert_id}/acknowledge")
def acknowledge_alert(
    patient_id: str,
    alert_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    patient = _get_patient_or_404(patient_id, db)
    require_patient_access(user, patient, db)
    alert = _get_alert_or_404(alert_id, patient, db)

    if alert.status in ("resolved", "dismissed"):
        raise HTTPException(status_code=409, detail=f"Cannot acknowledge an alert with status '{alert.status}'")

    if alert.status == "open":
        alert.status = "acknowledged"
        alert.acknowledged_by = user.id
        alert.acknowledged_at = datetime.utcnow()
        db.commit()
        db.refresh(alert)

    return {"status": "success", "alert": _serialize_alert(alert, patient)}


@router.patch("/{patient_id}/{alert_id}/resolve")
def resolve_alert(
    patient_id: str,
    alert_id: int,
    payload: AlertActionRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_doctor(user)
    patient = _get_patient_or_404(patient_id, db)
    require_patient_access(user, patient, db)
    alert = _get_alert_or_404(alert_id, patient, db)

    if alert.status == "dismissed":
        raise HTTPException(status_code=409, detail="A dismissed alert cannot be resolved")
    if alert.status == "resolved":
        raise HTTPException(status_code=409, detail="Alert is already resolved")

    now = datetime.utcnow()
    alert.status = "resolved"
    alert.resolved_by = user.id
    alert.resolved_at = now
    if payload.note:
        alert.doctor_note = payload.note.strip()
    db.commit()
    db.refresh(alert)
    return {"status": "success", "alert": _serialize_alert(alert, patient)}


@router.patch("/{patient_id}/{alert_id}/dismiss")
def dismiss_alert(
    patient_id: str,
    alert_id: int,
    payload: AlertActionRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_doctor(user)
    patient = _get_patient_or_404(patient_id, db)
    require_patient_access(user, patient, db)
    alert = _get_alert_or_404(alert_id, patient, db)

    if alert.status == "resolved":
        raise HTTPException(status_code=409, detail="A resolved alert cannot be dismissed")
    if alert.status == "dismissed":
        raise HTTPException(status_code=409, detail="Alert is already dismissed")

    now = datetime.utcnow()
    alert.status = "dismissed"
    alert.dismissed_by = user.id
    alert.dismissed_at = now
    if payload.note:
        alert.doctor_note = payload.note.strip()
    db.commit()
    db.refresh(alert)
    return {"status": "success", "alert": _serialize_alert(alert, patient)}
