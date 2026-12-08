from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator


def _parse_bool_str(value: object) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        norm = value.strip().lower()
        if norm == "true":
            return True
        if norm == "false":
            return False
    raise ValueError(f"Invalid boolean value: {value!r}")


class DepartmentCsvRow(BaseModel):
    department_id: str = Field(min_length=2)
    department_name: str = Field(min_length=2)
    service_scope: str = Field(min_length=2)
    jurisdiction_type: str = Field(min_length=2)
    jurisdiction_mapping: str = Field(min_length=2)
    contact_email_demo: str = Field(min_length=3)
    contact_channel: str = Field(min_length=2)
    mock_webhook_id: str = Field(min_length=2)
    is_real_contact: bool
    notes: str = Field(min_length=2)

    @field_validator("is_real_contact", mode="before")
    @classmethod
    def validate_bool(cls, v: object) -> bool:
        return _parse_bool_str(v)


class CategoryMasterCsvRow(BaseModel):
    category_id: str = Field(min_length=2)
    category: str = Field(min_length=2)
    subcategory: str = Field(min_length=2)
    responsible_department_id: str = Field(min_length=2)
    responsible_department: str = Field(min_length=2)
    default_assignee: str = Field(min_length=2)
    sla_days: int = Field(ge=1)
    sensitive: bool
    identity_hiding: bool
    default_priority: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
    auto_resolution_allowed: bool
    policy_note: str = Field(min_length=2)

    @field_validator("sensitive", "identity_hiding", "auto_resolution_allowed", mode="before")
    @classmethod
    def validate_bools(cls, v: object) -> bool:
        return _parse_bool_str(v)

    @model_validator(mode="after")
    def enforce_sensitive_policy_consistency(self) -> "CategoryMasterCsvRow":
        if self.sensitive and self.auto_resolution_allowed:
            raise ValueError(
                f"Category {self.category_id} is sensitive=True but auto_resolution_allowed=True"
            )
        return self


class HistoricalGrievanceCsvRow(BaseModel):
    grievance_id: str = Field(min_length=3)
    complaint_text: str = Field(min_length=3)
    category_id: str = Field(min_length=2)
    category: str = Field(min_length=2)
    subcategory: str = Field(min_length=2)
    department_id: str = Field(min_length=2)
    broad_location_taluka: str = Field(min_length=2)
    broad_location_locality: str = Field(min_length=2)
    submission_date: date
    resolution_date: date | None = None
    status: Literal["Submitted", "In Progress", "Resolved", "Closed"]
    resolution_text: str | None = None
    citizen_feedback: str = Field(min_length=2)
    priority: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
    sla_days: int = Field(ge=1)
    sensitive: bool
    identity_hiding: bool
    resolution_actor: Literal["NOT_RESOLVED", "HUMAN_OFFICER", "AI_SYSTEM_DEMO"]
    ai_auto_closed: bool
    data_origin: str = Field(min_length=2)

    @field_validator("resolution_date", mode="before")
    @classmethod
    def validate_nullable_date(cls, v: object) -> object:
        if isinstance(v, str) and v.strip() == "":
            return None
        return v

    @field_validator("resolution_text", mode="before")
    @classmethod
    def validate_nullable_text(cls, v: object) -> object:
        if isinstance(v, str) and v.strip() == "":
            return None
        return v

    @field_validator("sensitive", "identity_hiding", "ai_auto_closed", mode="before")
    @classmethod
    def validate_bools(cls, v: object) -> bool:
        return _parse_bool_str(v)

    @model_validator(mode="after")
    def enforce_safety_invariant(self) -> "HistoricalGrievanceCsvRow":
        if self.sensitive and self.ai_auto_closed:
            raise ValueError(
                f"Safety invariant violated in {self.grievance_id}: sensitive=True with ai_auto_closed=True"
            )
        return self
