"""
Role-based permissions for Community Emergency Response Platform accounts.
Enforces strict server-side authorization checks based on user primary_role.
"""
from rest_framework import permissions
from .models import CustomUser

class IsPlatformAdmin(permissions.BasePermission):
    """
    Grants access strictly to PLATFORM_ADMIN users, Django staff, or superusers.
    Prevents Society Admins or non-platform users from accessing global administrative provisioning.
    """
    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        return (
            request.user.primary_role == CustomUser.Role.PLATFORM_ADMIN
            or request.user.is_staff
            or request.user.is_superuser
        )


class IsSocietyAdmin(permissions.BasePermission):
    """
    Grants access only to users with SOCIETY_ADMIN or PLATFORM_ADMIN roles (or staff/superuser).
    """
    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        return (
            request.user.primary_role in [CustomUser.Role.SOCIETY_ADMIN, CustomUser.Role.PLATFORM_ADMIN]
            or request.user.is_staff
            or request.user.is_superuser
        )


class IsSecurityStaff(permissions.BasePermission):
    """
    Grants access to on-duty or registered security staff and society/platform administrators.
    """
    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        return (
            request.user.primary_role in [
                CustomUser.Role.SECURITY_STAFF,
                CustomUser.Role.SOCIETY_ADMIN,
                CustomUser.Role.PLATFORM_ADMIN,
            ]
            or request.user.is_staff
            or request.user.is_superuser
        )


class IsResident(permissions.BasePermission):
    """
    Grants access only to residents.
    """
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.primary_role == CustomUser.Role.RESIDENT
        )


class IsVolunteer(permissions.BasePermission):
    """
    Grants access only to registered volunteers.
    """
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.primary_role == CustomUser.Role.VOLUNTEER
        )


class IsGuardian(permissions.BasePermission):
    """
    Grants access only to verified guardians.
    """
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.primary_role == CustomUser.Role.GUARDIAN
        )


class IsIncidentResponder(permissions.BasePermission):
    """
    Grants access only to authenticated emergency responders:
    - SECURITY_STAFF (and SECURITY_GUARD)
    - VOLUNTEER
    - GUARDIAN
    - SOCIETY_ADMIN / PLATFORM_ADMIN / staff / superuser
    Explicitly denies access to users with primary_role == RESIDENT.
    """
    message = "Residents are not authorized to accept, respond to, or resolve incidents. Only authorized responders and staff may perform this action."

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False

        if request.user.is_staff or request.user.is_superuser:
            return True

        # Pure residents are explicitly denied responder actions
        if request.user.primary_role == CustomUser.Role.RESIDENT:
            return False

        allowed_roles = [
            CustomUser.Role.SECURITY_STAFF,
            CustomUser.Role.VOLUNTEER,
            CustomUser.Role.GUARDIAN,
            CustomUser.Role.SOCIETY_ADMIN,
            CustomUser.Role.PLATFORM_ADMIN,
        ]
        return (
            request.user.primary_role in allowed_roles
            or request.user.primary_role == 'SECURITY_GUARD'
            or (hasattr(request.user, 'staff_profile') and request.user.staff_profile is not None)
            or (hasattr(request.user, 'volunteer_profile') and request.user.volunteer_profile is not None)
        )
