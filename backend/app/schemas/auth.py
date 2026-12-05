"""Authentication and account schemas."""

from __future__ import annotations

from typing import Literal

from pydantic import EmailStr, Field, field_validator

from app.core.i18n import SUPPORTED_LANGUAGES
from app.schemas.common import CamelModel

LanguageCode = Literal["kn", "en", "hi", "te", "ta"]
SelfServiceRole = Literal["patient", "doctor", "pharmacist"]


class RegisterRequest(CamelModel):
    full_name: str = Field(min_length=2, max_length=200)
    email: EmailStr
    mobile: str | None = Field(default=None, max_length=32)
    password: str = Field(min_length=8, max_length=128)
    language: LanguageCode = "en"
    role: SelfServiceRole = "patient"
    accept_privacy: bool = False
    accept_terms: bool = False
    accept_health: bool = False
    registration_number: str | None = Field(default=None, max_length=80)
    specialty: str | None = Field(default=None, max_length=120)
    facility: str | None = Field(default=None, max_length=200)

    @field_validator("language")
    @classmethod
    def _language_supported(cls, value: str) -> str:
        if value not in SUPPORTED_LANGUAGES:
            raise ValueError("Unsupported language")
        return value


class LoginRequest(CamelModel):
    identifier: str = Field(min_length=3, max_length=320, description="Email address or username")
    password: str = Field(min_length=1, max_length=128)
    remember: bool = True


class LogoutRequest(CamelModel):
    refresh_token: str | None = None
    all_sessions: bool = False


class RefreshRequest(CamelModel):
    refresh_token: str = Field(min_length=10)


class ForgotPasswordRequest(CamelModel):
    email: EmailStr


class ResetPasswordRequest(CamelModel):
    token: str = Field(min_length=10)
    password: str = Field(min_length=8, max_length=128)


class VerifyEmailRequest(CamelModel):
    code: str = Field(min_length=4, max_length=4096)


class ResendVerificationRequest(CamelModel):
    email: EmailStr


class ChangePasswordRequest(CamelModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class ProfessionalSummaryOut(CamelModel):
    id: str
    name: str
    role: str
    specialty: str | None = None
    registration: str | None = None
    facility: str | None = None
    verified: bool


class UserOut(CamelModel):
    id: str
    name: str
    email: str
    username: str
    role: str
    verified: bool
    email_verified: bool
    language: str
    subtitle: str = ""
    mobile: str | None = None
    professional: ProfessionalSummaryOut | None = None


class AuthResponse(CamelModel):
    token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut
