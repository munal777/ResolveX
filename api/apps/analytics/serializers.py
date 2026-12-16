from rest_framework import serializers


class OverviewAnalyticsSerializer(serializers.Serializer):
    total_tickets = serializers.IntegerField()
    open_tickets = serializers.IntegerField()
    pending_review_count = serializers.IntegerField()
    assigned_count = serializers.IntegerField()
    in_progress_count = serializers.IntegerField()
    resolved_awaiting_verification_count = serializers.IntegerField()
    closed_count = serializers.IntegerField()
    rejected_count = serializers.IntegerField()
    reopened_count = serializers.IntegerField()
    avg_resolution_hours = serializers.FloatField(allow_null=True)
    resolution_rate_percent = serializers.FloatField()
    by_status = serializers.DictField(child=serializers.IntegerField())
    by_priority = serializers.DictField(child=serializers.IntegerField())
    by_category = serializers.DictField(child=serializers.IntegerField())


class DepartmentAnalyticsItemSerializer(serializers.Serializer):
    department_id = serializers.IntegerField()
    department_code = serializers.CharField()
    department_name = serializers.CharField()
    total_tickets = serializers.IntegerField()
    open_tickets = serializers.IntegerField()
    pending_review = serializers.IntegerField()
    in_progress = serializers.IntegerField()
    resolved_or_closed = serializers.IntegerField()
    critical_open = serializers.IntegerField()


class TechnicianAnalyticsItemSerializer(serializers.Serializer):
    technician_id = serializers.IntegerField()
    full_name = serializers.CharField()
    email = serializers.EmailField()
    specialization = serializers.CharField()
    assigned_active = serializers.IntegerField()
    in_progress = serializers.IntegerField()
    resolved_or_closed = serializers.IntegerField()
    reopened_count = serializers.IntegerField()
    avg_resolution_hours = serializers.FloatField(allow_null=True)


class RecurringEquipmentItemSerializer(serializers.Serializer):
    equipment_id = serializers.IntegerField()
    asset_tag = serializers.CharField()
    equipment_name = serializers.CharField()
    department_name = serializers.CharField()
    status = serializers.CharField()
    ticket_count = serializers.IntegerField()
    open_count = serializers.IntegerField()
    total_reopens = serializers.IntegerField()


class RecurringCategoryItemSerializer(serializers.Serializer):
    category = serializers.CharField()
    ticket_count = serializers.IntegerField()
    open_count = serializers.IntegerField()
    total_reopens = serializers.IntegerField()


class RecurringIssuesAnalyticsSerializer(serializers.Serializer):
    top_equipment = RecurringEquipmentItemSerializer(many=True)
    top_categories = RecurringCategoryItemSerializer(many=True)
