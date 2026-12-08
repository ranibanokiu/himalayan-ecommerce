from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import require_permission
from app.core.database import get_db
from app.models import User
from app.schemas.common import ok
from app.services.analytics_service import get_dashboard_analytics

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("/dashboard")
def dashboard_analytics(
    _admin: User = Depends(require_permission("analytics.view")),
    db: Session = Depends(get_db),
):
    return ok(get_dashboard_analytics(db))
