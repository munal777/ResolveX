from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    """Custom ResolveX user model supporting hospital roles and department affiliation."""

    class Role(models.TextChoices):
        EMPLOYEE = 'EMPLOYEE', 'Employee'
        SUPERVISOR = 'SUPERVISOR', 'Supervisor'
        TECHNICIAN = 'TECHNICIAN', 'Technician'
        MANAGEMENT = 'MANAGEMENT', 'Management'

    email = models.EmailField(unique=True, db_index=True)
    employee_id = models.CharField(max_length=32, unique=True, null=True, blank=True)
    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.EMPLOYEE,
        db_index=True,
    )
    department = models.ForeignKey(
        'organizations.Department',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='staff',
    )
    job_title = models.CharField(max_length=100, blank=True)
    phone = models.CharField(max_length=24, blank=True)
    specialization = models.CharField(
        max_length=100,
        blank=True,
        help_text='Technical specialization for technicians (e.g., Biomedical, IT, Facilities).',
    )

    REQUIRED_FIELDS = ['email', 'first_name', 'last_name']

    class Meta:
        ordering = ['first_name', 'last_name', 'username']
        indexes = [
            models.Index(fields=['role', 'is_active']),
            models.Index(fields=['department', 'role']),
        ]

    @property
    def full_name(self) -> str:
        combined = f'{self.first_name} {self.last_name}'.strip()
        return combined or self.username

    def save(self, *args, **kwargs):
        if self.email:
            self.email = self.email.strip().lower()
        if self.employee_id:
            self.employee_id = self.employee_id.strip().upper()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f'{self.full_name} ({self.get_role_display()})'
