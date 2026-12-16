from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin

from apps.accounts.models import User


@admin.register(User)
class UserAdmin(DjangoUserAdmin):
    list_display = ('username', 'email', 'full_name', 'role', 'department', 'employee_id', 'is_active')
    list_filter = ('role', 'department', 'is_active')
    search_fields = ('username', 'email', 'first_name', 'last_name', 'employee_id')
    fieldsets = DjangoUserAdmin.fieldsets + (
        (
            'Hospital Profile',
            {
                'fields': ('employee_id', 'role', 'department', 'job_title', 'phone', 'specialization'),
            },
        ),
    )
