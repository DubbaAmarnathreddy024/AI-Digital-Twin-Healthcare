
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.dependencies.auth import (
    get_current_user,
    require_patient_access,
)

from database.models import (
    User,
    Patient,
    DigitalTwin,
    ClinicalData,
    WearableReading,
    Prediction,
    Alert,
    HealthSnapshot,
)


router = APIRouter(
    prefix="/digital-twin",
    tags=["Digital Twin"],
)


@router.get("/{patient_id}")
def get_digital_twin(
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

    digital_twin = (
        db.query(DigitalTwin)
        .filter(DigitalTwin.patient_id == patient.id)
        .first()
    )

    clinical_records = (
        db.query(ClinicalData)
        .filter(ClinicalData.patient_id == patient.id)
        .order_by(ClinicalData.id.desc())
        .all()
    )

    clinical_data = None

    if clinical_records:
        clinical = clinical_records[0]

        clinical_data = {
            "cp": clinical.cp,
            "trestbps": clinical.trestbps,
            "chol": clinical.chol,
            "fbs": clinical.fbs,
            "restecg": clinical.restecg,
            "thalach": clinical.thalach,
            "exang": clinical.exang,
            "oldpeak": clinical.oldpeak,
            "slope": clinical.slope,
            "ca": clinical.ca,
            "thal": clinical.thal,
        }

    wearable_records = (
        db.query(WearableReading)
        .filter(WearableReading.patient_id == patient.id)
        .order_by(WearableReading.id.desc())
        .limit(10)
        .all()
    )

    wearable_data = [
        {
            "heart_rate": reading.heart_rate,
            "spo2": reading.spo2,
            "steps": reading.steps,
            "sleep_hours": reading.sleep_hours,
            "calories": reading.calories,
        }
        for reading in wearable_records
    ]

    prediction_records = (
        db.query(Prediction)
        .filter(Prediction.patient_id == patient.id)
        .order_by(Prediction.id.desc())
        .limit(10)
        .all()
    )

    predictions = [
        {
            "disease": prediction.disease,
            "prediction": prediction.prediction,
            "probability": prediction.probability,
            "risk_level": prediction.risk_level,
        }
        for prediction in prediction_records
    ]

    alert_records = (
        db.query(Alert)
        .filter(Alert.patient_id == patient.id)
        .order_by(Alert.id.desc())
        .limit(10)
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

    snapshot_records = (
        db.query(HealthSnapshot)
        .filter(HealthSnapshot.patient_id == patient.id)
        .order_by(HealthSnapshot.id.desc())
        .limit(10)
        .all()
    )

    snapshots = [
        {
            "clinical_data": snapshot.clinical_data,
            "wearable_data": snapshot.wearable_data,
            "lab_results": snapshot.lab_results,
            "ai_predictions": snapshot.ai_predictions,
        }
        for snapshot in snapshot_records
    ]

    return {
        "status": "success",
        "patient": {
            "id": patient.id,
            "patient_id": patient.patient_id,
            "name": patient.name,
            "age": patient.age,
            "sex": patient.sex,
        },
        "digital_twin": {
            "database_id": digital_twin.id if digital_twin else None,
        },
        "clinical_data": clinical_data,
        "wearable_data": wearable_data,
        "predictions": predictions,
        "alerts": alerts,
        "health_snapshots": snapshots,
    }
