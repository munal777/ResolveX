from django.core.management import call_command
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.organizations.models import Department, Equipment
from apps.tickets.models import Notification, ProblemReport, TicketAssignment


@override_settings(
    REST_FRAMEWORK={
        'DEFAULT_AUTHENTICATION_CLASSES': (
            'rest_framework_simplejwt.authentication.JWTAuthentication',
        ),
        'DEFAULT_PERMISSION_CLASSES': (
            'rest_framework.permissions.IsAuthenticated',
        ),
        'DEFAULT_PAGINATION_CLASS': 'apps.core.pagination.StandardPageNumberPagination',
        'PAGE_SIZE': 10,
        'DEFAULT_FILTER_BACKENDS': (
            'django_filters.rest_framework.DjangoFilterBackend',
            'rest_framework.filters.SearchFilter',
            'rest_framework.filters.OrderingFilter',
        ),
        'EXCEPTION_HANDLER': 'apps.core.exceptions.custom_exception_handler',
        'DEFAULT_SCHEMA_CLASS': 'drf_spectacular.openapi.AutoSchema',
        'DEFAULT_THROTTLE_CLASSES': (),
    }
)
class ResolveXBackendAPITestCase(APITestCase):
    """Comprehensive verification of ResolveX workflow, RBAC, centralized api_response, and Swagger 3.0."""

    @classmethod
    def setUpTestData(cls):
        call_command('seed_resolvex', verbosity=0)
        cls.password = 'ResolveX@2026'
        cls.sita = User.objects.get(username='sita.gurung')
        cls.prakash = User.objects.get(username='prakash.poudel')
        cls.anil = User.objects.get(username='anil.sharma')
        cls.rajesh = User.objects.get(username='rajesh.adhikari')
        cls.bikash = User.objects.get(username='bikash.thapa')
        cls.meera = User.objects.get(username='meera.karki')
        cls.emergency = Department.objects.get(code='EMG')
        cls.patient_monitor = Equipment.objects.get(asset_tag='MON-EMG-01')

    def assert_envelope(self, response, *, expected_status: int, expected_success: bool):
        self.assertEqual(response.status_code, expected_status, msg=response.data)
        self.assertIsInstance(response.data, dict)
        for key in ('StatusCode', 'IsSuccess', 'ErrorMessage', 'Result'):
            self.assertIn(key, response.data, msg=f'Missing response key {key} in {response.data}')
        self.assertEqual(response.data['StatusCode'], expected_status)
        self.assertEqual(response.data['IsSuccess'], expected_success)
        self.assertIsInstance(response.data['ErrorMessage'], list)
        if expected_success:
            self.assertEqual(response.data['ErrorMessage'], [])
        else:
            self.assertGreater(len(response.data['ErrorMessage']), 0)

    def login_as(self, email: str) -> dict:
        self.client.credentials()
        resp = self.client.post(
            '/api/v1/auth/login/',
            {'email': email, 'password': self.password},
            format='json',
        )
        self.assert_envelope(resp, expected_status=status.HTTP_200_OK, expected_success=True)
        tokens = resp.data['Result']
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        return tokens

    def test_deliverable_2_9_full_emergency_monitor_lifecycle(self):
        """
        Scenario 2.9:
        Sita Gurung reports patient monitor failure in Emergency ->
        Dr. Anil Sharma approves & assigns to Rajesh Adhikari ->
        Rajesh marks In Progress -> Rajesh marks Resolved ->
        Sita checks and confirms equipment is working again (Closed).
        """
        # 1. Sita submits the Emergency patient monitor report
        self.login_as(self.sita.email)
        create_resp = self.client.post(
            '/api/v1/tickets/',
            {
                'title': 'Patient monitor in Emergency Bay 3 not powering on',
                'description': 'Philips IntelliVue monitor stopped displaying vitals during emergency intake.',
                'category': ProblemReport.Category.MEDICAL_DEVICE,
                'priority': ProblemReport.Priority.CRITICAL,
                'department': self.emergency.id,
                'equipment': self.patient_monitor.id,
                'location_detail': 'Emergency Bay 3',
            },
            format='json',
        )
        self.assert_envelope(create_resp, expected_status=status.HTTP_201_CREATED, expected_success=True)
        ticket_id = create_resp.data['Result']['id']
        self.assertEqual(create_resp.data['Result']['status'], ProblemReport.Status.SUBMITTED)
        self.patient_monitor.refresh_from_db()
        self.assertEqual(self.patient_monitor.status, Equipment.Status.UNDER_MAINTENANCE)

        # Supervisor Dr. Anil should have received an unread notification
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.anil,
                ticket_id=ticket_id,
                notification_type=Notification.NotificationType.TICKET_SUBMITTED,
            ).exists()
        )

        # 2. Supervisor Dr. Anil Sharma approves & assigns to technician Rajesh Adhikari
        self.login_as(self.anil.email)
        review_resp = self.client.post(
            f'/api/v1/tickets/{ticket_id}/review/',
            {
                'action': 'APPROVE',
                'technician_id': self.rajesh.id,
                'notes': 'Critical emergency device. Prioritize immediately.',
            },
            format='json',
        )
        self.assert_envelope(review_resp, expected_status=status.HTTP_200_OK, expected_success=True)
        self.assertEqual(review_resp.data['Result']['status'], ProblemReport.Status.ASSIGNED)
        self.assertEqual(review_resp.data['Result']['assigned_technician']['id'], self.rajesh.id)

        # 3. Technician Rajesh Adhikari starts work -> IN_PROGRESS
        self.login_as(self.rajesh.email)
        list_resp = self.client.get('/api/v1/tickets/')
        self.assert_envelope(list_resp, expected_status=status.HTTP_200_OK, expected_success=True)
        self.assertIn('items', list_resp.data['Result'])
        ticket_ids_for_rajesh = [item['id'] for item in list_resp.data['Result']['items']]
        self.assertIn(ticket_id, ticket_ids_for_rajesh)

        start_resp = self.client.post(
            f'/api/v1/tickets/{ticket_id}/status/',
            {
                'status': ProblemReport.Status.IN_PROGRESS,
                'notes': 'Inspecting power supply adapter and internal fuse.',
            },
            format='json',
        )
        self.assert_envelope(start_resp, expected_status=status.HTTP_200_OK, expected_success=True)
        self.assertEqual(start_resp.data['Result']['status'], ProblemReport.Status.IN_PROGRESS)

        # 4. Technician Rajesh Adhikari resolves issue -> RESOLVED
        resolve_resp = self.client.post(
            f'/api/v1/tickets/{ticket_id}/status/',
            {
                'status': ProblemReport.Status.RESOLVED,
                'resolution_summary': 'Replaced blown power supply module and ran 15-minute diagnostic self-test.',
            },
            format='json',
        )
        self.assert_envelope(resolve_resp, expected_status=status.HTTP_200_OK, expected_success=True)
        self.assertEqual(resolve_resp.data['Result']['status'], ProblemReport.Status.RESOLVED)
        self.assertIn('Replaced blown power supply', resolve_resp.data['Result']['resolution_summary'])

        # 5. Nurse Sita Gurung checks the report and confirms -> CLOSED
        self.login_as(self.sita.email)
        verify_resp = self.client.post(
            f'/api/v1/tickets/{ticket_id}/verify/',
            {
                'decision': 'CONFIRM',
                'feedback': 'Monitor is displaying ECG and SpO2 waveforms accurately again.',
            },
            format='json',
        )
        self.assert_envelope(verify_resp, expected_status=status.HTTP_200_OK, expected_success=True)
        self.assertEqual(verify_resp.data['Result']['status'], ProblemReport.Status.CLOSED)
        self.assertEqual(verify_resp.data['Result']['closed_by']['id'], self.sita.id)

        # Equipment should return to OPERATIONAL
        self.patient_monitor.refresh_from_db()
        self.assertEqual(self.patient_monitor.status, Equipment.Status.OPERATIONAL)

        # Audit trail should record all 5 lifecycle transitions in order
        history_resp = self.client.get(f'/api/v1/tickets/{ticket_id}/history/')
        self.assert_envelope(history_resp, expected_status=status.HTTP_200_OK, expected_success=True)
        actions = [entry['action'] for entry in history_resp.data['Result']['items']]
        self.assertEqual(
            actions,
            [
                'TICKET_SUBMITTED',
                'TICKET_APPROVED_AND_ASSIGNED',
                'WORK_STARTED',
                'TICKET_RESOLVED',
                'TICKET_CLOSED',
            ],
        )

    def test_alternative_workflows_request_info_reassign_reopen_and_reject(self):
        """Verify REQUEST_INFO -> respond-info, 2-step approve -> assign -> reassign, REOPEN, and REJECT."""
        self.login_as(self.sita.email)
        resp = self.client.post(
            '/api/v1/tickets/',
            {
                'title': 'Emergency nurse station Wi-Fi dropping intermittently',
                'description': 'Tablets lose connection to EHR every few minutes near triage desk.',
                'category': ProblemReport.Category.NETWORK,
                'priority': ProblemReport.Priority.HIGH,
                'department': self.emergency.id,
            },
            format='json',
        )
        self.assert_envelope(resp, expected_status=status.HTTP_201_CREATED, expected_success=True)
        ticket_id = resp.data['Result']['id']

        # Supervisor requests more info
        self.login_as(self.anil.email)
        req_info_resp = self.client.post(
            f'/api/v1/tickets/{ticket_id}/review/',
            {'action': 'REQUEST_INFO', 'notes': 'Please mention which room/access point is affected.'},
            format='json',
        )
        self.assert_envelope(req_info_resp, expected_status=status.HTTP_200_OK, expected_success=True)
        self.assertEqual(req_info_resp.data['Result']['status'], ProblemReport.Status.NEEDS_INFO)

        # Reporter responds with info -> back to SUBMITTED
        self.login_as(self.sita.email)
        respond_resp = self.client.post(
            f'/api/v1/tickets/{ticket_id}/respond-info/',
            {
                'message': 'Happens at Triage Desk AP-02 and Bay 1.',
                'location_detail': 'Emergency Triage Desk AP-02',
            },
            format='json',
        )
        self.assert_envelope(respond_resp, expected_status=status.HTTP_200_OK, expected_success=True)
        self.assertEqual(respond_resp.data['Result']['status'], ProblemReport.Status.SUBMITTED)

        # Supervisor approves without technician (2-step), then assigns Rajesh, then reassigns to Bikash
        self.login_as(self.anil.email)
        approve_resp = self.client.post(
            f'/api/v1/tickets/{ticket_id}/review/',
            {'action': 'APPROVE', 'notes': 'Confirmed issue.'},
            format='json',
        )
        self.assert_envelope(approve_resp, expected_status=status.HTTP_200_OK, expected_success=True)
        self.assertEqual(approve_resp.data['Result']['status'], ProblemReport.Status.APPROVED)

        assign1 = self.client.post(
            f'/api/v1/tickets/{ticket_id}/assign/',
            {'technician_id': self.rajesh.id, 'notes': 'Initial assignment.'},
            format='json',
        )
        self.assert_envelope(assign1, expected_status=status.HTTP_200_OK, expected_success=True)

        reassign = self.client.post(
            f'/api/v1/tickets/{ticket_id}/assign/',
            {'technician_id': self.bikash.id, 'notes': 'Reassigning network issue to IT technician.'},
            format='json',
        )
        self.assert_envelope(reassign, expected_status=status.HTTP_200_OK, expected_success=True)
        self.assertEqual(reassign.data['Result']['assigned_technician']['id'], self.bikash.id)
        self.assertEqual(TicketAssignment.objects.filter(ticket_id=ticket_id).count(), 2)
        self.assertEqual(TicketAssignment.objects.filter(ticket_id=ticket_id, is_active=True).count(), 1)

        # Bikash starts & resolves -> Sita disagrees & reopens
        self.login_as(self.bikash.email)
        self.client.post(
            f'/api/v1/tickets/{ticket_id}/status/',
            {'status': ProblemReport.Status.IN_PROGRESS},
            format='json',
        )
        self.client.post(
            f'/api/v1/tickets/{ticket_id}/status/',
            {'status': ProblemReport.Status.RESOLVED, 'resolution_summary': 'Rebooted AP-02.'},
            format='json',
        )

        self.login_as(self.sita.email)
        reopen_resp = self.client.post(
            f'/api/v1/tickets/{ticket_id}/verify/',
            {'decision': 'REOPEN', 'reopen_reason': 'Connection dropped again after 10 minutes.'},
            format='json',
        )
        self.assert_envelope(reopen_resp, expected_status=status.HTTP_200_OK, expected_success=True)
        self.assertEqual(reopen_resp.data['Result']['status'], ProblemReport.Status.REOPENED)
        self.assertEqual(reopen_resp.data['Result']['reopen_count'], 1)

        # Branch B: Supervisor REJECT
        resp_reject_ticket = self.client.post(
            '/api/v1/tickets/',
            {
                'title': 'Request for personal phone charger cable',
                'description': 'Need a spare USB-C cable for personal mobile phone at desk.',
                'category': ProblemReport.Category.OTHER,
                'priority': ProblemReport.Priority.LOW,
                'department': self.emergency.id,
            },
            format='json',
        )
        reject_id = resp_reject_ticket.data['Result']['id']

        self.login_as(self.anil.email)
        bad_reject = self.client.post(
            f'/api/v1/tickets/{reject_id}/review/',
            {'action': 'REJECT'},
            format='json',
        )
        self.assert_envelope(bad_reject, expected_status=status.HTTP_400_BAD_REQUEST, expected_success=False)

        good_reject = self.client.post(
            f'/api/v1/tickets/{reject_id}/review/',
            {'action': 'REJECT', 'notes': 'Personal accessories are outside hospital equipment maintenance scope.'},
            format='json',
        )
        self.assert_envelope(good_reject, expected_status=status.HTTP_200_OK, expected_success=True)
        self.assertEqual(good_reject.data['Result']['status'], ProblemReport.Status.REJECTED)

    def test_rbac_security_and_internal_notes_isolation(self):
        """Ensure employees cannot access supervisor/technician/management actions or internal notes."""
        self.client.credentials()
        unauth = self.client.get('/api/v1/tickets/')
        self.assert_envelope(unauth, expected_status=status.HTTP_401_UNAUTHORIZED, expected_success=False)

        self.login_as(self.sita.email)
        ticket_resp = self.client.post(
            '/api/v1/tickets/',
            {
                'title': 'Emergency triage printer paper jam',
                'description': 'Thermal triage wristband printer jams every time label roll advances.',
                'category': ProblemReport.Category.IT_HARDWARE,
                'priority': ProblemReport.Priority.MEDIUM,
                'department': self.emergency.id,
            },
            format='json',
        )
        ticket_id = ticket_resp.data['Result']['id']

        self.assert_envelope(
            self.client.post(f'/api/v1/tickets/{ticket_id}/review/', {'action': 'APPROVE'}, format='json'),
            expected_status=status.HTTP_403_FORBIDDEN,
            expected_success=False,
        )
        self.assert_envelope(
            self.client.post(f'/api/v1/tickets/{ticket_id}/assign/', {'technician_id': self.rajesh.id}, format='json'),
            expected_status=status.HTTP_403_FORBIDDEN,
            expected_success=False,
        )
        self.assert_envelope(
            self.client.post(
                f'/api/v1/tickets/{ticket_id}/status/',
                {'status': ProblemReport.Status.IN_PROGRESS},
                format='json',
            ),
            expected_status=status.HTTP_403_FORBIDDEN,
            expected_success=False,
        )
        self.assert_envelope(
            self.client.get('/api/v1/analytics/overview/'),
            expected_status=status.HTTP_403_FORBIDDEN,
            expected_success=False,
        )
        self.assert_envelope(
            self.client.get('/api/v1/users/'),
            expected_status=status.HTTP_403_FORBIDDEN,
            expected_success=False,
        )
        self.assert_envelope(
            self.client.post(
                f'/api/v1/tickets/{ticket_id}/comments/',
                {'message': 'Trying internal note', 'is_internal': True},
                format='json',
            ),
            expected_status=status.HTTP_403_FORBIDDEN,
            expected_success=False,
        )

        # Another employee (Prakash) cannot view Sita's ticket
        self.login_as(self.prakash.email)
        self.assert_envelope(
            self.client.get(f'/api/v1/tickets/{ticket_id}/'),
            expected_status=status.HTTP_403_FORBIDDEN,
            expected_success=False,
        )

        # Supervisor approves & assigns to Rajesh and posts an internal note
        self.login_as(self.anil.email)
        self.client.post(
            f'/api/v1/tickets/{ticket_id}/review/',
            {'action': 'APPROVE', 'technician_id': self.rajesh.id},
            format='json',
        )
        internal_resp = self.client.post(
            f'/api/v1/tickets/{ticket_id}/comments/',
            {'message': 'Internal vendor warranty note: check serial sticker.', 'is_internal': True},
            format='json',
        )
        self.assert_envelope(internal_resp, expected_status=status.HTTP_201_CREATED, expected_success=True)

        # Sita should NOT see the internal note
        self.login_as(self.sita.email)
        sita_detail = self.client.get(f'/api/v1/tickets/{ticket_id}/')
        self.assert_envelope(sita_detail, expected_status=status.HTTP_200_OK, expected_success=True)
        self.assertFalse(any(c['is_internal'] for c in sita_detail.data['Result']['comments']))

        # Unassigned technician (Bikash) cannot update Rajesh's ticket
        self.login_as(self.bikash.email)
        self.assert_envelope(
            self.client.post(
                f'/api/v1/tickets/{ticket_id}/status/',
                {'status': ProblemReport.Status.IN_PROGRESS},
                format='json',
            ),
            expected_status=status.HTTP_403_FORBIDDEN,
            expected_success=False,
        )

    def test_validation_duplicate_guard_and_jwt_logout_blacklist(self):
        """Test incomplete form validation (400), duplicate open equipment guard (409), 404, and JWT logout."""
        tokens = self.login_as(self.sita.email)

        bad_form = self.client.post('/api/v1/tickets/', {'title': 'Bad'}, format='json')
        self.assert_envelope(bad_form, expected_status=status.HTTP_400_BAD_REQUEST, expected_success=False)
        errors_joined = ' '.join(bad_form.data['ErrorMessage'])
        self.assertIn('title:', errors_joined)
        self.assertIn('description:', errors_joined)

        first = self.client.post(
            '/api/v1/tickets/',
            {
                'title': 'Patient monitor screen flickering',
                'description': 'Display flickers whenever bedside cable moves.',
                'category': ProblemReport.Category.MEDICAL_DEVICE,
                'priority': ProblemReport.Priority.HIGH,
                'department': self.emergency.id,
                'equipment': self.patient_monitor.id,
            },
            format='json',
        )
        self.assert_envelope(first, expected_status=status.HTTP_201_CREATED, expected_success=True)

        duplicate = self.client.post(
            '/api/v1/tickets/',
            {
                'title': 'Patient monitor screen flickering again',
                'description': 'Second nurse reporting same patient monitor in Bay 3.',
                'category': ProblemReport.Category.MEDICAL_DEVICE,
                'priority': ProblemReport.Priority.HIGH,
                'department': self.emergency.id,
                'equipment': self.patient_monitor.id,
            },
            format='json',
        )
        self.assert_envelope(duplicate, expected_status=status.HTTP_409_CONFLICT, expected_success=False)
        self.assertEqual(
            duplicate.data['Result']['existing_ticket_number'],
            first.data['Result']['ticket_number'],
        )

        missing = self.client.get('/api/v1/tickets/999999/')
        self.assert_envelope(missing, expected_status=status.HTTP_404_NOT_FOUND, expected_success=False)

        logout_resp = self.client.post(
            '/api/v1/auth/logout/',
            {'refresh': tokens['refresh']},
            format='json',
        )
        self.assert_envelope(logout_resp, expected_status=status.HTTP_200_OK, expected_success=True)

        refresh_after_logout = self.client.post(
            '/api/v1/auth/refresh/',
            {'refresh': tokens['refresh']},
            format='json',
        )
        self.assert_envelope(refresh_after_logout, expected_status=status.HTTP_401_UNAUTHORIZED, expected_success=False)

    def test_management_analytics_and_swagger_openapi_3_docs(self):
        """Verify Management analytics endpoints and OpenAPI 3.0 Swagger schema."""
        self.client.credentials()
        schema_resp = self.client.get('/api/schema/?format=json')
        self.assertEqual(schema_resp.status_code, status.HTTP_200_OK)
        schema_json = schema_resp.json()
        self.assertTrue(schema_json['openapi'].startswith('3.0'))
        self.assertIn('/api/v1/tickets/', schema_json['paths'])
        self.assertIn('/api/v1/tickets/{id}/review/', schema_json['paths'])
        self.assertIn('/api/v1/analytics/overview/', schema_json['paths'])

        docs_resp = self.client.get('/api/docs/')
        self.assertEqual(docs_resp.status_code, status.HTTP_200_OK)
        redoc_resp = self.client.get('/api/redoc/')
        self.assertEqual(redoc_resp.status_code, status.HTTP_200_OK)

        self.login_as(self.meera.email)
        for endpoint in (
            '/api/v1/analytics/overview/',
            '/api/v1/analytics/departments/',
            '/api/v1/analytics/technicians/',
            '/api/v1/analytics/recurring-issues/',
        ):
            resp = self.client.get(endpoint)
            self.assert_envelope(resp, expected_status=status.HTTP_200_OK, expected_success=True)

        overview = self.client.get('/api/v1/analytics/overview/').data['Result']
        self.assertGreaterEqual(overview['total_tickets'], 2)
        self.assertIn('by_status', overview)
        self.assertIn('by_priority', overview)

    def test_profile_auth_refresh_users_organizations_and_notifications(self):
        """Exercise auth refresh/profile/password, user & technician roster, organizations, and notifications."""
        tokens = self.login_as(self.sita.email)

        refresh_resp = self.client.post(
            '/api/v1/auth/refresh/',
            {'refresh': tokens['refresh']},
            format='json',
        )
        self.assert_envelope(refresh_resp, expected_status=status.HTTP_200_OK, expected_success=True)
        self.assertIn('access', refresh_resp.data['Result'])

        me_resp = self.client.get('/api/v1/auth/me/')
        self.assert_envelope(me_resp, expected_status=status.HTTP_200_OK, expected_success=True)
        self.assertEqual(me_resp.data['Result']['email'], self.sita.email)

        patch_me = self.client.patch(
            '/api/v1/auth/me/',
            {'phone': '+977-9846099999'},
            format='json',
        )
        self.assert_envelope(patch_me, expected_status=status.HTTP_200_OK, expected_success=True)
        self.assertEqual(patch_me.data['Result']['phone'], '+977-9846099999')

        self.assert_envelope(
            self.client.get('/api/v1/departments/'),
            expected_status=status.HTTP_200_OK,
            expected_success=True,
        )
        self.assert_envelope(
            self.client.get('/api/v1/equipment/'),
            expected_status=status.HTTP_200_OK,
            expected_success=True,
        )
        self.assert_envelope(
            self.client.post('/api/v1/departments/', {'code': 'ICU', 'name': 'Intensive Care'}, format='json'),
            expected_status=status.HTTP_403_FORBIDDEN,
            expected_success=False,
        )

        created = self.client.post(
            '/api/v1/tickets/',
            {
                'title': 'Emergency oxygen regulator gauge loose',
                'description': 'Wall oxygen regulator in Bay 2 shows unstable pressure gauge.',
                'category': ProblemReport.Category.MEDICAL_DEVICE,
                'priority': ProblemReport.Priority.HIGH,
                'department': self.emergency.id,
            },
            format='json',
        )
        tid = created.data['Result']['id']
        edited = self.client.patch(
            f'/api/v1/tickets/{tid}/',
            {'priority': ProblemReport.Priority.CRITICAL},
            format='json',
        )
        self.assert_envelope(edited, expected_status=status.HTTP_200_OK, expected_success=True)
        self.assertEqual(edited.data['Result']['priority'], ProblemReport.Priority.CRITICAL)

        self.login_as(self.anil.email)
        tech_roster = self.client.get('/api/v1/users/technicians/')
        self.assert_envelope(tech_roster, expected_status=status.HTTP_200_OK, expected_success=True)
        self.assertGreaterEqual(len(tech_roster.data['Result']['items']), 2)
        self.assertIn('active_ticket_count', tech_roster.data['Result']['items'][0])

        notif_list = self.client.get('/api/v1/notifications/?unread=true')
        self.assert_envelope(notif_list, expected_status=status.HTTP_200_OK, expected_success=True)
        self.assertGreaterEqual(len(notif_list.data['Result']['items']), 1)
        first_notif_id = notif_list.data['Result']['items'][0]['id']

        mark_one = self.client.post(f'/api/v1/notifications/{first_notif_id}/read/')
        self.assert_envelope(mark_one, expected_status=status.HTTP_200_OK, expected_success=True)
        self.assertTrue(mark_one.data['Result']['is_read'])

        mark_all = self.client.post('/api/v1/notifications/read-all/')
        self.assert_envelope(mark_all, expected_status=status.HTTP_200_OK, expected_success=True)
        self.assertIn('marked_read_count', mark_all.data['Result'])

        self.client.post(
            f'/api/v1/tickets/{tid}/review/',
            {'action': 'APPROVE', 'technician_id': self.rajesh.id},
            format='json',
        )
        self.login_as(self.rajesh.email)
        invalid_transition = self.client.post(
            f'/api/v1/tickets/{tid}/status/',
            {'status': ProblemReport.Status.RESOLVED, 'resolution_summary': 'Skipped in progress'},
            format='json',
        )
        self.assert_envelope(invalid_transition, expected_status=status.HTTP_400_BAD_REQUEST, expected_success=False)

        self.login_as(self.meera.email)
        new_dept = self.client.post(
            '/api/v1/departments/',
            {'code': 'ICU', 'name': 'Intensive Care Unit', 'location': 'Second Floor — North Wing'},
            format='json',
        )
        self.assert_envelope(new_dept, expected_status=status.HTTP_201_CREATED, expected_success=True)
        dept_id = new_dept.data['Result']['id']

        new_eq = self.client.post(
            '/api/v1/equipment/',
            {
                'asset_tag': 'VENT-ICU-01',
                'name': 'ICU Mechanical Ventilator #1',
                'category': Equipment.Category.MEDICAL_DEVICE,
                'department': dept_id,
                'location_detail': 'ICU Bed 1',
            },
            format='json',
        )
        self.assert_envelope(new_eq, expected_status=status.HTTP_201_CREATED, expected_success=True)

        new_user = self.client.post(
            '/api/v1/users/',
            {
                'username': 'kamala.rai',
                'email': 'kamala.rai@himalayacare.org',
                'employee_id': 'HCH-EMP-010',
                'first_name': 'Kamala',
                'last_name': 'Rai',
                'password': 'StrongPassword@2026',
                'role': User.Role.EMPLOYEE,
                'department': dept_id,
                'job_title': 'ICU Nurse',
            },
            format='json',
        )
        self.assert_envelope(new_user, expected_status=status.HTTP_201_CREATED, expected_success=True)
        uid = new_user.data['Result']['id']

        patch_user = self.client.patch(
            f'/api/v1/users/{uid}/',
            {'job_title': 'Senior ICU Nurse'},
            format='json',
        )
        self.assert_envelope(patch_user, expected_status=status.HTTP_200_OK, expected_success=True)
        self.assertEqual(patch_user.data['Result']['job_title'], 'Senior ICU Nurse')
