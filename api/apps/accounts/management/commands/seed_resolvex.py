from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.organizations.models import Department, Equipment
from apps.tickets.models import (
    ActivityLog,
    ProblemReport,
    TicketAssignment,
    TicketComment,
)


class Command(BaseCommand):
    help = (
        'Idempotently seed Himalaya Care Hospital departments, equipment, '
        'demo staff accounts (Sita Gurung, Dr. Anil Sharma, Rajesh Adhikari, etc.), '
        'and baseline historical tickets for ResolveX.'
    )

    @transaction.atomic
    def handle(self, *args, **options):
        departments_spec = [
            ('EMG', 'Emergency', 'Ground Floor — East Wing', '24/7 Emergency & Trauma Care'),
            ('PHM', 'Pharmacy', 'Ground Floor — Main Lobby', 'Hospital Pharmacy & Cold Chain Storage'),
            ('LAB', 'Laboratory', 'First Floor — Diagnostics Wing', 'Clinical Pathology & Hematology Lab'),
            ('RAD', 'Radiology', 'First Floor — Imaging Wing', 'X-Ray, Ultrasound & CT Imaging'),
            ('MED', 'General Medicine', 'Second Floor — Inpatient Ward', 'Outpatient & Inpatient General Medicine'),
            ('ADM', 'Administration', 'Third Floor — Admin Block', 'Hospital Management, Billing & Records'),
            ('BMT', 'Biomedical & IT Maintenance', 'Basement — Engineering', 'Biomedical Engineering & IT Support'),
        ]

        departments: dict[str, Department] = {}
        for code, name, location, description in departments_spec:
            dept, _ = Department.objects.update_or_create(
                code=code,
                defaults={
                    'name': name,
                    'location': location,
                    'description': description,
                    'is_active': True,
                },
            )
            departments[code] = dept

        equipment_spec = [
            (
                'MON-EMG-01',
                'Philips IntelliVue Patient Monitor (Bay 3)',
                Equipment.Category.MEDICAL_DEVICE,
                'EMG',
                'Emergency Bay 3',
                'SN-PH-882101',
            ),
            (
                'NET-EMG-01',
                'Emergency Triage Core Network Switch',
                Equipment.Category.NETWORK,
                'EMG',
                'Emergency Nurse Station',
                'SN-CS-441092',
            ),
            (
                'REF-PHM-02',
                'Vaccine & Insulin Medical Refrigerator',
                Equipment.Category.FACILITY,
                'PHM',
                'Pharmacy Cold Room',
                'SN-MR-309812',
            ),
            (
                'LAB-ANA-01',
                'Automated Hematology Analyzer',
                Equipment.Category.LAB_EQUIPMENT,
                'LAB',
                'Lab Bench 2',
                'SN-HM-771204',
            ),
            (
                'PC-RAD-03',
                'Radiology PACS Viewing Workstation',
                Equipment.Category.IT_HARDWARE,
                'RAD',
                'Radiology Reporting Room',
                'SN-DL-559013',
            ),
            (
                'PRT-ADM-01',
                'Administration Billing Laser Printer',
                Equipment.Category.IT_HARDWARE,
                'ADM',
                'Billing Desk 1',
                'SN-HP-119204',
            ),
            (
                'MON-MED-04',
                'Bedside Vital Signs Monitor (Ward B)',
                Equipment.Category.MEDICAL_DEVICE,
                'MED',
                'General Medicine Ward B',
                'SN-PH-882245',
            ),
        ]

        equipment_map: dict[str, Equipment] = {}
        for tag, name, category, dept_code, location_detail, serial in equipment_spec:
            eq, _ = Equipment.objects.update_or_create(
                asset_tag=tag,
                defaults={
                    'name': name,
                    'category': category,
                    'department': departments[dept_code],
                    'location_detail': location_detail,
                    'serial_number': serial,
                    'is_active': True,
                },
            )
            equipment_map[tag] = eq

        # Default demo password for assessment accounts
        demo_password = 'ResolveX@2026'

        users_spec = [
            {
                'username': 'sita.gurung',
                'email': 'sita.gurung@himalayacare.org',
                'employee_id': 'HCH-EMP-001',
                'first_name': 'Sita',
                'last_name': 'Gurung',
                'role': User.Role.EMPLOYEE,
                'department': departments['EMG'],
                'job_title': 'Senior Emergency Nurse',
                'phone': '+977-9846010001',
                'specialization': '',
            },
            {
                'username': 'prakash.poudel',
                'email': 'prakash.poudel@himalayacare.org',
                'employee_id': 'HCH-EMP-002',
                'first_name': 'Prakash',
                'last_name': 'Poudel',
                'role': User.Role.EMPLOYEE,
                'department': departments['PHM'],
                'job_title': 'Clinical Pharmacist',
                'phone': '+977-9846010002',
                'specialization': '',
            },
            {
                'username': 'anil.sharma',
                'email': 'anil.sharma@himalayacare.org',
                'employee_id': 'HCH-SUP-001',
                'first_name': 'Dr. Anil',
                'last_name': 'Sharma',
                'role': User.Role.SUPERVISOR,
                'department': departments['EMG'],
                'job_title': 'Emergency Department Supervisor',
                'phone': '+977-9846020001',
                'specialization': '',
            },
            {
                'username': 'rajesh.adhikari',
                'email': 'rajesh.adhikari@himalayacare.org',
                'employee_id': 'HCH-TEC-001',
                'first_name': 'Rajesh',
                'last_name': 'Adhikari',
                'role': User.Role.TECHNICIAN,
                'department': departments['BMT'],
                'job_title': 'Biomedical Equipment Technician',
                'phone': '+977-9846030001',
                'specialization': 'Biomedical Equipment',
            },
            {
                'username': 'bikash.thapa',
                'email': 'bikash.thapa@himalayacare.org',
                'employee_id': 'HCH-TEC-002',
                'first_name': 'Bikash',
                'last_name': 'Thapa',
                'role': User.Role.TECHNICIAN,
                'department': departments['BMT'],
                'job_title': 'IT & Network Support Technician',
                'phone': '+977-9846030002',
                'specialization': 'IT & Networking',
            },
            {
                'username': 'meera.karki',
                'email': 'meera.karki@himalayacare.org',
                'employee_id': 'HCH-MGT-001',
                'first_name': 'Meera',
                'last_name': 'Karki',
                'role': User.Role.MANAGEMENT,
                'department': departments['ADM'],
                'job_title': 'Hospital Operations Director',
                'phone': '+977-9846040001',
                'specialization': '',
            },
        ]

        users: dict[str, User] = {}
        for spec in users_spec:
            username = spec['username']
            user, created = User.objects.get_or_create(
                username=username,
                defaults=spec,
            )
            if not created:
                for field, value in spec.items():
                    if field != 'username':
                        setattr(user, field, value)
            user.set_password(demo_password)
            user.is_active = True
            user.save()
            users[username] = user

        # Seed baseline sample tickets only once (idempotent by ticket_number)
        now = timezone.now()
        if not ProblemReport.objects.filter(ticket_number='RX-2026-0001').exists():
            t1 = ProblemReport.objects.create(
                ticket_number='RX-2026-0001',
                title='Medical refrigerator temperature fluctuating above 8°C',
                description='Pharmacy cold storage refrigerator alarm beeped twice during morning shift.',
                category=ProblemReport.Category.FACILITY,
                priority=ProblemReport.Priority.HIGH,
                status=ProblemReport.Status.CLOSED,
                reporter=users['prakash.poudel'],
                department=departments['PHM'],
                equipment=equipment_map['REF-PHM-02'],
                location_detail='Pharmacy Cold Room',
                reviewed_by=users['anil.sharma'],
                reviewed_at=now - timedelta(hours=18),
                review_notes='Urgent cold chain issue; assigned to biomedical maintenance.',
                assigned_technician=users['rajesh.adhikari'],
                assigned_at=now - timedelta(hours=18),
                started_at=now - timedelta(hours=17),
                resolution_summary='Cleaned condenser coils and recalibrated thermostat sensor; holding steady at 4.2°C.',
                resolved_at=now - timedelta(hours=14),
                closed_at=now - timedelta(hours=12),
                closed_by=users['prakash.poudel'],
                closure_feedback='Temperature log stable over 2 hours. Verified operational.',
            )
            ProblemReport.objects.filter(pk=t1.pk).update(created_at=now - timedelta(hours=20))
            TicketAssignment.objects.create(
                ticket=t1,
                technician=users['rajesh.adhikari'],
                assigned_by=users['anil.sharma'],
                notes='Cold chain priority.',
                is_active=True,
            )
            TicketComment.objects.create(
                ticket=t1,
                author=users['rajesh.adhikari'],
                comment_type=TicketComment.CommentType.RESOLUTION,
                message=t1.resolution_summary,
            )
            ActivityLog.objects.create(
                ticket=t1,
                actor=users['prakash.poudel'],
                action='TICKET_CLOSED',
                from_status=ProblemReport.Status.RESOLVED,
                to_status=ProblemReport.Status.CLOSED,
                description='Seeded resolved and verified sample ticket.',
            )

        if not ProblemReport.objects.filter(ticket_number='RX-2026-0002').exists():
            t2 = ProblemReport.objects.create(
                ticket_number='RX-2026-0002',
                title='Radiology PACS workstation unable to reach imaging server',
                description='Workstation PC-RAD-03 intermittently loses LAN connectivity when loading CT scans.',
                category=ProblemReport.Category.NETWORK,
                priority=ProblemReport.Priority.HIGH,
                status=ProblemReport.Status.IN_PROGRESS,
                reporter=users['sita.gurung'],
                department=departments['RAD'],
                equipment=equipment_map['PC-RAD-03'],
                location_detail='Radiology Reporting Room',
                reviewed_by=users['anil.sharma'],
                reviewed_at=now - timedelta(hours=3),
                review_notes='Assigned to IT & Networking team.',
                assigned_technician=users['bikash.thapa'],
                assigned_at=now - timedelta(hours=3),
                started_at=now - timedelta(hours=2),
            )
            ProblemReport.objects.filter(pk=t2.pk).update(created_at=now - timedelta(hours=4))
            equipment_map['PC-RAD-03'].status = Equipment.Status.UNDER_MAINTENANCE
            equipment_map['PC-RAD-03'].save(update_fields=['status'])
            TicketAssignment.objects.create(
                ticket=t2,
                technician=users['bikash.thapa'],
                assigned_by=users['anil.sharma'],
                notes='Check NIC and switch port.',
                is_active=True,
            )
            ActivityLog.objects.create(
                ticket=t2,
                actor=users['bikash.thapa'],
                action='WORK_STARTED',
                from_status=ProblemReport.Status.ASSIGNED,
                to_status=ProblemReport.Status.IN_PROGRESS,
                description='Diagnosing network interface and patch cable.',
            )

        self.stdout.write(
            self.style.SUCCESS(
                f'Seeded {len(departments)} departments, {len(equipment_map)} equipment items, '
                f'{len(users)} demo accounts (password: {demo_password}), and baseline tickets.'
            )
        )
