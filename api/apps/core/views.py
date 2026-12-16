from rest_framework import status
from rest_framework.generics import GenericAPIView
from rest_framework.response import Response

from apps.core.responses import api_response


class BaseGenericAPIView(GenericAPIView):
    """
    Base GenericAPIView for all ResolveX API endpoints.
    Uses the centralized api_response() helper for all responses.
    """

    def paginated_response(self, queryset, *, serializer_class=None) -> Response:
        serializer_cls = serializer_class or self.get_serializer_class()
        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = serializer_cls(page, many=True, context=self.get_serializer_context())
            return self.paginator.get_paginated_response(serializer.data)
        serializer = serializer_cls(queryset, many=True, context=self.get_serializer_context())
        return api_response(
            result=serializer.data,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )
