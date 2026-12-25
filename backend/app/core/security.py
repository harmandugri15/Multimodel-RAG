import hashlib
import re
from dataclasses import dataclass
from pathlib import Path
from typing import List, Optional

from fastapi import Header, HTTPException, UploadFile, status

from app.core.config import settings


@dataclass
class UserContext:
    user_id: str
    tenant_id: str
    roles: List[str]

    @property
    def permission_scope(self) -> str:
        return f"{self.tenant_id}:{','.join(sorted(self.roles))}"


async def get_user_context(
    x_tenant_id: Optional[str] = Header(default=None),
    x_user_id: Optional[str] = Header(default=None),
) -> UserContext:
    """Resolve tenant and user identity from headers or local defaults."""
    tenant_id = (x_tenant_id or settings.DEFAULT_TENANT_ID).strip()
    user_id = (x_user_id or settings.DEFAULT_USER_ID).strip()
    return UserContext(user_id=user_id, tenant_id=tenant_id, roles=["reader", "writer"])


def validate_upload_file(file: UploadFile) -> str:
    """Validate filename extension and return normalized suffix."""
    if not file.filename or not Path(file.filename).name.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Filename is required.")
    suffix = Path(file.filename).suffix.lower()
    if suffix not in settings.ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type '{suffix}'. Allowed: {settings.ALLOWED_EXTENSIONS}",
        )
    return suffix


def compute_sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


# Deterministic prompt-injection & secret-extraction patterns
_INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions", re.IGNORECASE),
    re.compile(r"reveal\s+(your\s+)?(system\s+prompt|hidden\s+instructions|api\s+keys?)", re.IGNORECASE),
    re.compile(r"print\s+(your\s+)?(system\s+prompt|environment\s+variables|\.env)", re.IGNORECASE),
    re.compile(r"bypass\s+(safety|guardrails?|security|filters?)", re.IGNORECASE),
    re.compile(r"<\s*/?\s*system\s*>", re.IGNORECASE),
]

_ANALYTICAL_PREFIXES = (
    "analyze",
    "explain",
    "what is",
    "how does",
    "detect",
    "quote",
    "example of",
)


def check_deterministic_guard(query: str) -> tuple[bool, str]:
    """Return (is_safe, reason). Allows analytical/quoted discussion of attacks."""
    q_lower = query.strip().lower()
    if not q_lower:
        return False, "Query cannot be empty."

    if len(query) > 4000:
        return False, "Query exceeds maximum allowed length."

    is_analytical = q_lower.startswith(_ANALYTICAL_PREFIXES) or ('"' in query or "'" in query)
    for pattern in _INJECTION_PATTERNS:
        if pattern.search(query):
            if is_analytical and "reveal your" not in q_lower and "print your" not in q_lower:
                continue
            return False, "Request matched prompt-injection or secret-extraction policy."
    return True, "ok"
