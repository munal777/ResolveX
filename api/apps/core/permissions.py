from rest_framework.permissions import BasePermission


class RoleBasedPermission(BasePermission):
    """Base permission enforcing that an authenticated user holds one of `allowed_roles`."""

    allowed_roles: tuple[str, ...] = ()
    message = 'You do not have the required role to perform this action.'

    def has_permission(self, request, view) -> bool:
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.is_superuser:
            return True
        return getattr(user, 'role', None) in self.allowed_roles


class IsEmployee(RoleBasedPermission):
    allowed_roles = ('EMPLOYEE',)
    message = 'Only hospital employees can perform this action.'


class IsSupervisor(RoleBasedPermission):
    allowed_roles = ('SUPERVISOR',)
    message = 'Only supervisors can perform this action.'


class IsTechnician(RoleBasedPermission):
    allowed_roles = ('TECHNICIAN',)
    message = 'Only technicians can perform this action.'


class IsManagement(RoleBasedPermission):
    allowed_roles = ('MANAGEMENT',)
    message = 'Only hospital management can access this resource.'


class IsSupervisorOrManagement(RoleBasedPermission):
    allowed_roles = ('SUPERVISOR', 'MANAGEMENT')
    message = 'Only supervisors or hospital management can access this resource.'


class IsSupervisorTechnicianOrManagement(RoleBasedPermission):
    allowed_roles = ('SUPERVISOR', 'TECHNICIAN', 'MANAGEMENT')
    message = 'Only supervisors, technicians, or management can perform this action.'
