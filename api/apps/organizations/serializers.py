from rest_framework import serializers

from apps.organizations.models import Department, Equipment


class DepartmentSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ('id', 'code', 'name')


class DepartmentSerializer(serializers.ModelSerializer):
    equipment_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Department
        fields = (
            'id',
            'code',
            'name',
            'description',
            'location',
            'is_active',
            'equipment_count',
            'created_at',
            'updated_at',
        )
        read_only_fields = ('id', 'equipment_count', 'created_at', 'updated_at')

    def validate_code(self, value: str) -> str:
        cleaned = value.strip().upper()
        if len(cleaned) < 2:
            raise serializers.ValidationError('Department code must be at least 2 characters.')
        return cleaned


class EquipmentSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Equipment
        fields = ('id', 'asset_tag', 'name', 'category', 'status', 'location_detail')


class EquipmentSerializer(serializers.ModelSerializer):
    department_detail = DepartmentSummarySerializer(source='department', read_only=True)

    class Meta:
        model = Equipment
        fields = (
            'id',
            'asset_tag',
            'name',
            'category',
            'department',
            'department_detail',
            'location_detail',
            'serial_number',
            'status',
            'is_active',
            'created_at',
            'updated_at',
        )
        read_only_fields = (
            'id',
            'department_detail',
            'created_at',
            'updated_at',
        )

    def validate_asset_tag(self, value: str) -> str:
        cleaned = value.strip().upper()
        if len(cleaned) < 3:
            raise serializers.ValidationError('Asset tag must be at least 3 characters.')
        return cleaned
