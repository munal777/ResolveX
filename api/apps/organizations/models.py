from django.db import models

from apps.core.models import TimeStampedModel


class Department(TimeStampedModel):
    """Hospital department (e.g., Emergency, Pharmacy, Laboratory, Radiology)."""

    code = models.CharField(max_length=16, unique=True, db_index=True)
    name = models.CharField(max_length=120, unique=True)
    description = models.TextField(blank=True)
    location = models.CharField(max_length=160, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        ordering = ['name']

    def save(self, *args, **kwargs):
        if self.code:
            self.code = self.code.strip().upper()
        if self.name:
            self.name = self.name.strip()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f'{self.name} ({self.code})'


class Equipment(TimeStampedModel):
    """Hospital medical device, IT asset, or facility equipment tracked by ResolveX."""

    class Category(models.TextChoices):
        MEDICAL_DEVICE = 'MEDICAL_DEVICE', 'Medical Device'
        IT_HARDWARE = 'IT_HARDWARE', 'IT Hardware (Computer / Printer)'
        NETWORK = 'NETWORK', 'Network & Connectivity'
        LAB_EQUIPMENT = 'LAB_EQUIPMENT', 'Laboratory Equipment'
        FACILITY = 'FACILITY', 'Facility / Refrigerator / Utilities'
        OTHER = 'OTHER', 'Other'

    class Status(models.TextChoices):
        OPERATIONAL = 'OPERATIONAL', 'Operational'
        UNDER_MAINTENANCE = 'UNDER_MAINTENANCE', 'Under Maintenance'
        OUT_OF_SERVICE = 'OUT_OF_SERVICE', 'Out of Service'

    asset_tag = models.CharField(max_length=40, unique=True, db_index=True)
    name = models.CharField(max_length=160)
    category = models.CharField(
        max_length=24,
        choices=Category.choices,
        default=Category.MEDICAL_DEVICE,
        db_index=True,
    )
    department = models.ForeignKey(
        Department,
        on_delete=models.PROTECT,
        related_name='equipment',
    )
    location_detail = models.CharField(max_length=160, blank=True)
    serial_number = models.CharField(max_length=80, blank=True)
    status = models.CharField(
        max_length=24,
        choices=Status.choices,
        default=Status.OPERATIONAL,
        db_index=True,
    )
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        ordering = ['department__name', 'name']
        indexes = [
            models.Index(fields=['department', 'status']),
            models.Index(fields=['category', 'status']),
        ]

    def save(self, *args, **kwargs):
        if self.asset_tag:
            self.asset_tag = self.asset_tag.strip().upper()
        if self.name:
            self.name = self.name.strip()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f'{self.name} [{self.asset_tag}]'
