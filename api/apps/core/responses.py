from rest_framework import status
from rest_framework.response import Response


def format_serializer_errors(errors):
    """
    Flattens serializer error dictionaries and lists into a clean list of string messages.
    """
    messages = []
    if isinstance(errors, dict):
        for field, field_errors in errors.items():
            if isinstance(field_errors, list):
                for err in field_errors:
                    if field in ('non_field_errors', 'detail'):
                        messages.append(str(err))
                    else:
                        messages.append(f'{field}: {err}')
            elif isinstance(field_errors, dict):
                nested = format_serializer_errors(field_errors)
                for n in nested:
                    messages.append(f'{field}.{n}')
            else:
                if field in ('detail', 'non_field_errors'):
                    messages.append(str(field_errors))
                else:
                    messages.append(f'{field}: {field_errors}')
    elif isinstance(errors, list):
        for err in errors:
            if isinstance(err, (dict, list)):
                messages.extend(format_serializer_errors(err))
            else:
                messages.append(str(err))
    else:
        messages.append(str(errors))
    return messages


def api_response(
    result=None,
    is_success=False,
    error_message=None,
    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
):
    if error_message is not None:
        if isinstance(error_message, (dict, list)):
            formatted_errors = format_serializer_errors(error_message)
        else:
            formatted_errors = [str(error_message)]
    else:
        formatted_errors = []

    return Response(
        {
            'StatusCode': status_code,
            'IsSuccess': is_success,
            'ErrorMessage': formatted_errors,
            'Result': result,
        },
        status=status_code,
    )
