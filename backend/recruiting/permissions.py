from rest_framework.permissions import SAFE_METHODS, BasePermission

from .roles import can


def role_permission(permission_name):
    """
    Build a DRF permission class: anyone logged in can read (GET),
    but writes need `permission_name` from roles.ROLE_PERMISSIONS.
    """

    class _RolePermission(BasePermission):
        message = f"Your role is not allowed to do this ({permission_name})."

        def has_permission(self, request, view):
            if not request.user or not request.user.is_authenticated:
                return False
            if request.method in SAFE_METHODS:
                return True
            return can(request.user, permission_name)

    return _RolePermission
