
import random
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.dependencies.auth import (
    get_current_user,
    require_patient_access,
)

from database.models import (
    Patient,
    User,
    WearableReading,
    Alert,
)


router = APIRouter(
    prefix="/monitoring",
    tags=["Health Monitoring"],
)


@router.get("/{patient_id}")
def get_monitoring_data(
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

    wearable_records = (
        db.query(WearableReading)
        .filter(WearableReading.patient_id == patient.id)
        .order_by(
            WearableReading.recorded_at.desc(),
            WearableReading.id.desc(),
        )
        .limit(20)
        .all()
    )

    wearable_data = [
        {
            "heart_rate": reading.heart_rate,
            "spo2": float(reading.spo2) if reading.spo2 is not None else None,
            "steps": reading.steps,
            "sleep_hours": (
                float(reading.sleep_hours)
                if reading.sleep_hours is not None
                else None
            ),
            "calories": reading.calories,
            "recorded_at": (
                reading.recorded_at.isoformat()
                if reading.recorded_at
                else None
            ),
            "data_source": reading.data_source,
        }
        for reading in wearable_records
    ]

    alert_records = (
        db.query(Alert)
        .filter(Alert.patient_id == patient.id)
        .order_by(Alert.id.desc())
        .limit(20)
        .all()
    )

    alerts = [
        {
            "type": alert.alert_type,
            "message": alert.message,
            "value": alert.value,
            "severity": alert.severity,
        }
        for alert in alert_records
    ]

    latest_reading = None

    if wearable_records:
        latest = wearable_records[0]

        latest_reading = {
            "heart_rate": latest.heart_rate,
            "spo2": float(latest.spo2) if latest.spo2 is not None else None,
            "steps": latest.steps,
            "sleep_hours": (
                float(latest.sleep_hours)
                if latest.sleep_hours is not None
                else None
            ),
            "calories": latest.calories,
            "recorded_at": (
                latest.recorded_at.isoformat()
                if latest.recorded_at
                else None
            ),
            "data_source": latest.data_source,
        }

    return {
        "status": "success",
        "patient": {
            "patient_id": patient.patient_id,
            "name": patient.name,
        },
        "latest_reading": latest_reading,
        "wearable_history": wearable_data,
        "alerts": alerts,
        "alert_count": len(alerts),
        "monitoring_status": (
            "alerts_present" if alerts else "normal"
        ),
        "data_disclaimer": (
            "Readings marked synthetic are simulated test data, "
            "not actual wearable measurements or clinical evidence."
        ),
    }


@router.post("/{patient_id}/synthetic")
def generate_synthetic_readings(
    patient_id: str,
    count: int = Query(default=10, ge=1, le=50),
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

    generated_records = []
    current_time = datetime.utcnow()

    try:
        for index in range(count):
            reading_time = current_time - timedelta(days=index)

            reading = WearableReading(
                patient_id=patient.id,
                heart_rate=random.randint(60, 100),
                spo2=round(random.uniform(95.0, 100.0), 2),
                steps=random.randint(1000, 12000),
                sleep_hours=round(random.uniform(5.0, 9.0), 2),
                calories=random.randint(100, 650),
                recorded_at=reading_time,
                data_source="synthetic",
            )

            db.add(reading)
            generated_records.append(reading)

        db.commit()

        for reading in generated_records:
            db.refresh(reading)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not generate synthetic readings",
        )

    return {
        "status": "success",
        "patient_id": patient.patient_id,
        "generated_count": len(generated_records),
        "data_source": "synthetic",
        "records": [
            {
                "id": reading.id,
                "heart_rate": reading.heart_rate,
                "spo2": float(reading.spo2),
                "steps": reading.steps,
                "sleep_hours": float(reading.sleep_hours),
                "calories": reading.calories,
                "recorded_at": reading.recorded_at.isoformat(),
                "data_source": reading.data_source,
            }
            for reading in generated_records
        ],
        "warning": (
            "SIMULATED DATA: These readings are artificially generated "
            "for software testing and demonstration. They are not real "
            "patient measurements and must not be used for medical "
            "diagnosis or treatment decisions."
        ),
    }
