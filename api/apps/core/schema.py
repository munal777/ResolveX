from drf_spectacular.utils import inline_serializer
from rest_framework import serializers


class ErrorEnvelopeSerializer(serializers.Serializer):
    """Standardized ResolveX error response schema for OpenAPI 3.0 documentation."""

    StatusCode = serializers.IntegerField()
    IsSuccess = serializers.BooleanField(default=False)
    ErrorMessage = serializers.ListField(child=serializers.CharField())
    Result = serializers.JSONField(allow_null=True, default=None)


def envelope_response(
    name: str,
    data_serializer=None,
    *,
    many: bool = False,
    paginated: bool = False,
):
    """Build an OpenAPI 3.0 inline serializer wrapping `data_serializer` in api_response() format."""
    if data_serializer is None:
        result_field = serializers.JSONField(allow_null=True, default=None)
    elif paginated:
        items_field = (
            data_serializer(many=True)
            if not isinstance(data_serializer, serializers.Field)
            else data_serializer
        )
        result_field = inline_serializer(
            name=f'{name}PaginatedResult',
            fields={
                'count': serializers.IntegerField(),
                'page': serializers.IntegerField(),
                'page_size': serializers.IntegerField(),
                'total_pages': serializers.IntegerField(),
                'next': serializers.CharField(allow_null=True),
                'previous': serializers.CharField(allow_null=True),
                'items': items_field,
            },
        )
    elif isinstance(data_serializer, serializers.Field):
        result_field = data_serializer
    else:
        result_field = data_serializer(many=many)

    return inline_serializer(
        name=name,
        fields={
            'StatusCode': serializers.IntegerField(default=200),
            'IsSuccess': serializers.BooleanField(default=True),
            'ErrorMessage': serializers.ListField(child=serializers.CharField(), default=list),
            'Result': result_field,
        },
    )
