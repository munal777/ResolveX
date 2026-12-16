from typing import Any

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import ProtectedError
from django.http import Http404
from rest_framework import status
from rest_framework.exceptions import APIException
from rest_framework.views import exception_handler

from apps.core.responses import api_response


class DomainValidationError(APIException):
    """Domain-level business rule violation returning HTTP 400."""

    status_code = status.HTTP_400_BAD_REQUEST
    default_detail = 'The requested action violates a business rule.'
    default_code = 'domain_validation_error'


class ConflictAPIException(APIException):
    """Conflict error (e.g., duplicate open ticket) returning HTTP 409."""

    status_code = status.HTTP_409_CONFLICT
    default_detail = 'A conflicting record already exists.'
    default_code = 'conflict'

    def __init__(self, detail: Any = None, code: str | None = None, data: Any = None):
        super().__init__(detail=detail, code=code)
        self.extra_data = data


def custom_exception_handler(exc: Exception, context: dict[str, Any]):
    """Centralized DRF exception handler wrapping all errors via api_response()."""
    if isinstance(exc, ProtectedError):
        return api_response(
            result=None,
            is_success=False,
            error_message='Cannot delete this record because other hospital records depend on it.',
            status_code=status.HTTP_409_CONFLICT,
        )

    if isinstance(exc, DjangoValidationError):
        detail = exc.message_dict if hasattr(exc, 'message_dict') else exc.messages
        return api_response(
            result=None,
            is_success=False,
            error_message=detail,
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    if isinstance(exc, Http404):
        return api_response(
            result=None,
            is_success=False,
            error_message=str(exc) or 'The requested resource was not found.',
            status_code=status.HTTP_404_NOT_FOUND,
        )

    if isinstance(exc, DjangoPermissionDenied):
        return api_response(
            result=None,
            is_success=False,
            error_message=str(exc) or 'You do not have permission to perform this action.',
            status_code=status.HTTP_403_FORBIDDEN,
        )

    response = exception_handler(exc, context)
    if response is None:
        return None

    extra_data = getattr(exc, 'extra_data', None)
    return api_response(
        result=extra_data,
        is_success=False,
        error_message=response.data,
        status_code=response.status_code,
    )
