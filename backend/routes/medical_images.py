
import uuid
from io import BytesIO
from pathlib import Path
from datetime import datetime

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    Response,
    UploadFile,
)
from PIL import Image, UnidentifiedImageError
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.dependencies.auth import (
    get_current_user,
    require_patient_access,
)
from backend.services.chest_xray_ai import analyze_chest_xray

from database.models import (
    MedicalImage,
    MedicalImageAnalysis,
    Patient,
    User,
)


router = APIRouter(
    prefix="/medical-images",
    tags=["Medical Images"],
)

IMAGE_DIR = Path("data/medical_images").resolve()
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB
ALLOWED_FORMATS = {"JPEG", "PNG"}
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png"}

IMAGE_DIR.mkdir(parents=True, exist_ok=True)


def get_patient_or_404(patient_id: str, db: Session) -> Patient:
    patient = (
        db.query(Patient)
        .filter(Patient.patient_id == patient_id)
        .first()
    )

    if not patient:
        raise HTTPException(
            status_code=404,
            detail="Patient not found",
        )

    return patient


def verify_image_belongs_to_patient(
    image_id: int,
    patient: Patient,
    db: Session,
) -> MedicalImage:
    record = (
        db.query(MedicalImage)
        .filter(
            MedicalImage.id == image_id,
            MedicalImage.patient_id == patient.id,
        )
        .first()
    )

    if not record:
        raise HTTPException(
            status_code=404,
            detail="Image not found",
        )

    return record


def get_safe_image_path(filename: str) -> Path:
    if not filename or Path(filename).name != filename:
        raise HTTPException(
            status_code=400,
            detail="Invalid stored filename",
        )

    image_path = (IMAGE_DIR / filename).resolve()

    if image_path.parent != IMAGE_DIR or not image_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Image file not found",
        )

    return image_path


# --------------------------------------------------
# 1. Upload a medical image
# --------------------------------------------------

@router.post("/upload/{patient_id}", status_code=201)
async def upload_medical_image(
    patient_id: str,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    patient = get_patient_or_404(patient_id, db)

    require_patient_access(user, patient, db)

    if file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=415,
            detail="Only JPEG and PNG images are supported",
        )

    try:
        contents = await file.read(MAX_FILE_SIZE + 1)

        if not contents:
            raise HTTPException(
                status_code=400,
                detail="The uploaded file is empty",
            )

        if len(contents) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=413,
                detail="Image must not exceed 10 MB",
            )

        try:
            with Image.open(BytesIO(contents)) as image:
                if image.format not in ALLOWED_FORMATS:
                    raise HTTPException(
                        status_code=415,
                        detail="Unsupported image format",
                    )

                image.verify()

        except UnidentifiedImageError:
            raise HTTPException(
                status_code=400,
                detail="The uploaded file is not a valid image",
            )

        except OSError:
            raise HTTPException(
                status_code=400,
                detail="The image file is corrupted or invalid",
            )

    finally:
        await file.close()

    extension = (
        ".jpg"
        if file.content_type == "image/jpeg"
        else ".png"
    )

    stored_name = f"{uuid.uuid4().hex}{extension}"
    destination = IMAGE_DIR / stored_name

    try:
        with destination.open("xb") as image_file:
            image_file.write(contents)

    except OSError:
        raise HTTPException(
            status_code=500,
            detail="Could not save the uploaded image",
        )

    record = MedicalImage(
        patient_id=patient.id,
        stored_filename=stored_name,
        original_filename=Path(
            file.filename or "upload"
        ).name[:255],
        content_type=file.content_type,
        file_size=len(contents),
        analysis_status="not_started",
        uploaded_at=datetime.utcnow(),
    )

    try:
        db.add(record)
        db.commit()
        db.refresh(record)

    except Exception:
        db.rollback()

        try:
            destination.unlink(missing_ok=True)
        except OSError:
            pass

        raise HTTPException(
            status_code=500,
            detail="Could not save image metadata",
        )

    return {
        "message": "Image uploaded successfully",
        "image_id": record.id,
        "patient_id": patient.patient_id,
        "filename": record.stored_filename,
        "content_type": record.content_type,
        "size_bytes": record.file_size,
        "uploaded_at": record.uploaded_at.isoformat(),
        "analysis_status": record.analysis_status,
        "note": "AI analysis has not been performed",
    }


# --------------------------------------------------
# 2. Get a patient's image history
# --------------------------------------------------

@router.get("/{patient_id}/history")
def get_medical_image_history(
    patient_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    patient = get_patient_or_404(patient_id, db)

    require_patient_access(user, patient, db)

    records = (
        db.query(MedicalImage)
        .filter(MedicalImage.patient_id == patient.id)
        .order_by(MedicalImage.uploaded_at.desc())
        .all()
    )

    return {
        "patient_id": patient.patient_id,
        "count": len(records),
        "images": [
            {
                "image_id": record.id,
                "filename": record.stored_filename,
                "content_type": record.content_type,
                "size_bytes": record.file_size,
                "uploaded_at": record.uploaded_at.isoformat(),
                "analysis_status": record.analysis_status,
            }
            for record in records
        ],
    }


# --------------------------------------------------
# 3. View a securely stored medical image
# --------------------------------------------------

@router.get("/{patient_id}/{image_id}/content")
def get_medical_image_content(
    patient_id: str,
    image_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    patient = get_patient_or_404(patient_id, db)

    require_patient_access(user, patient, db)

    record = verify_image_belongs_to_patient(
        image_id,
        patient,
        db,
    )

    if record.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=415,
            detail="Unsupported image type",
        )

    image_path = get_safe_image_path(record.stored_filename)

    try:
        image_contents = image_path.read_bytes()
    except OSError:
        raise HTTPException(
            status_code=500,
            detail="Could not read image file",
        )

    return Response(
        content=image_contents,
        media_type=record.content_type,
        headers={
            "Content-Disposition": "inline",
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


# --------------------------------------------------
# 4. Analyze an image and save results to PostgreSQL
# --------------------------------------------------

@router.post("/{patient_id}/{image_id}/analyze")
def analyze_medical_image(
    patient_id: str,
    image_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    patient = get_patient_or_404(patient_id, db)

    require_patient_access(user, patient, db)

    record = verify_image_belongs_to_patient(
        image_id,
        patient,
        db,
    )

    if record.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=415,
            detail="Only JPEG and PNG images are supported",
        )

    image_path = get_safe_image_path(record.stored_filename)

    try:
        result = analyze_chest_xray(image_path.read_bytes())

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc),
        )

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="AI analysis is temporarily unavailable",
        )

    analysis_record = MedicalImageAnalysis(
        medical_image_id=record.id,
        patient_id=patient.id,
        model_name=result["model"],
        analysis_status="completed",
        predictions=result["predictions"],
        clinical_warning=result["clinical_warning"],
    )

    try:
        db.add(analysis_record)
        record.analysis_status = "completed"

        db.commit()
        db.refresh(analysis_record)

    except Exception:
        db.rollback()

        raise HTTPException(
            status_code=500,
            detail="Could not save AI analysis results",
        )

    return {
        "analysis_id": analysis_record.id,
        "patient_id": patient.patient_id,
        "image_id": record.id,
        "analysis_status": analysis_record.analysis_status,
        "model": analysis_record.model_name,
        "status": "experimental",
        "predictions": analysis_record.predictions,
        "clinical_warning": analysis_record.clinical_warning,
        "created_at": analysis_record.created_at.isoformat(),
    }


# --------------------------------------------------
# 5. Get saved AI analysis history for an image
# --------------------------------------------------

@router.get("/{patient_id}/{image_id}/analyses")
def get_medical_image_analyses(
    patient_id: str,
    image_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    patient = get_patient_or_404(patient_id, db)

    require_patient_access(user, patient, db)

    medical_image = verify_image_belongs_to_patient(
        image_id,
        patient,
        db,
    )

    analyses = (
        db.query(MedicalImageAnalysis)
        .filter(
            MedicalImageAnalysis.medical_image_id == medical_image.id,
            MedicalImageAnalysis.patient_id == patient.id,
        )
        .order_by(MedicalImageAnalysis.created_at.desc())
        .all()
    )

    return {
        "patient_id": patient.patient_id,
        "image_id": medical_image.id,
        "count": len(analyses),
        "analyses": [
            {
                "analysis_id": analysis.id,
                "model": analysis.model_name,
                "analysis_status": analysis.analysis_status,
                "predictions": analysis.predictions,
                "clinical_warning": analysis.clinical_warning,
                "created_at": analysis.created_at.isoformat(),
            }
            for analysis in analyses
        ],
    }
