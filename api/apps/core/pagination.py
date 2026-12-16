import math

from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response

from apps.core.responses import api_response


class StandardPageNumberPagination(PageNumberPagination):
    """Pagination class emitting ResolveX's centralized api_response() format."""

    page_size = 10
    page_size_query_param = 'page_size'
    max_page_size = 100

    def get_paginated_response(self, data) -> Response:
        page_size = self.get_page_size(self.request) or self.page_size
        total_count = self.page.paginator.count
        total_pages = math.ceil(total_count / page_size) if page_size else 1

        return api_response(
            result={
                'count': total_count,
                'page': self.page.number,
                'page_size': page_size,
                'total_pages': total_pages,
                'next': self.get_next_link(),
                'previous': self.get_previous_link(),
                'items': data,
            },
            is_success=True,
            status_code=status.HTTP_200_OK,
        )
