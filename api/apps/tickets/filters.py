import django_filters

from apps.tickets.models import ProblemReport


class ProblemReportFilter(django_filters.FilterSet):
    status = django_filters.CharFilter(field_name='status', lookup_expr='iexact')
    priority = django_filters.CharFilter(field_name='priority', lookup_expr='iexact')
    category = django_filters.CharFilter(field_name='category', lookup_expr='iexact')
    department = django_filters.NumberFilter(field_name='department_id')
    equipment = django_filters.NumberFilter(field_name='equipment_id')
    reporter = django_filters.NumberFilter(field_name='reporter_id')
    assigned_technician = django_filters.NumberFilter(field_name='assigned_technician_id')
    unassigned = django_filters.BooleanFilter(field_name='assigned_technician', lookup_expr='isnull')
    created_after = django_filters.IsoDateTimeFilter(field_name='created_at', lookup_expr='gte')
    created_before = django_filters.IsoDateTimeFilter(field_name='created_at', lookup_expr='lte')

    class Meta:
        model = ProblemReport
        fields = (
            'status',
            'priority',
            'category',
            'department',
            'equipment',
            'reporter',
            'assigned_technician',
            'unassigned',
            'created_after',
            'created_before',
        )
