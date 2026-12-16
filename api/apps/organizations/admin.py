from django.contrib import admin

from apps.organizations.models import Department, Equipment


@admin.register(Department)
class DepartmentAdmin(admin.ModelAdmin):
    list_display = ('code', 'name', 'location', 'is_active', 'created_at')
    list_filter = ('is_active',)
    search_fields = ('code', 'name', 'location')


@admin.register(Equipment)
class EquipmentAdmin(admin.ModelAdmin):
    list_display = ('asset_tag', 'name', 'category', 'department', 'status', 'is_active')
    list_filter = ('category', 'status', 'department', 'is_active')
    search_fields = ('asset_tag', 'name', 'serial_number')
