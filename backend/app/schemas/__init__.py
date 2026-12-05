"""Validated request/response schemas.

Requests accept camelCase (what the React client sends) and snake_case.
Responses are serialised with camelCase aliases to match the existing UI.
"""

from app.schemas.admin import (
    DatasetCreate,
    InventoryReport,
    RoleUpdate,
    SourceCreate,
    VerificationDecision,
)
from app.schemas.auth import (
    AuthResponse,
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    LogoutRequest,
    RefreshRequest,
    RegisterRequest,
    ResendVerificationRequest,
    ResetPasswordRequest,
    UserOut,
    VerifyEmailRequest,
)
from app.schemas.clinical import (
    AllergyCreate,
    AllergyUpdate,
    MedicationCreate,
    ReportShareRequest,
    ReviewCreate,
    ReviewDecision,
    ScreeningRequest,
)
from app.schemas.common import CamelModel, MessageOut, PageMeta
from app.schemas.medicine import (
    DuplicationCheckRequest,
    InteractionCheckRequest,
    MedicineOut,
)
from app.schemas.profile import ConsentUpdate, DeletionRequest, ProfileUpdate
from app.schemas.sync import SyncPushRequest

__all__ = [
    "CamelModel",
    "MessageOut",
    "PageMeta",
    "AuthResponse",
    "ChangePasswordRequest",
    "ForgotPasswordRequest",
    "LoginRequest",
    "LogoutRequest",
    "RefreshRequest",
    "RegisterRequest",
    "ResendVerificationRequest",
    "ResetPasswordRequest",
    "UserOut",
    "VerifyEmailRequest",
    "AllergyCreate",
    "AllergyUpdate",
    "MedicationCreate",
    "ReportShareRequest",
    "ReviewCreate",
    "ReviewDecision",
    "ScreeningRequest",
    "DuplicationCheckRequest",
    "InteractionCheckRequest",
    "MedicineOut",
    "ConsentUpdate",
    "DeletionRequest",
    "ProfileUpdate",
    "SyncPushRequest",
    "DatasetCreate",
    "InventoryReport",
    "RoleUpdate",
    "SourceCreate",
    "VerificationDecision",
]
