from rest_framework import viewsets, permissions, filters, mixins, status
from rest_framework.response import Response
from rest_framework.decorators import action
from drf_spectacular.utils import extend_schema, extend_schema_view
from accounts.permissions import IsSocietyAdmin
from .models import Society, Block, Tower, Flat
from .serializers import (
    SocietySerializer,
    BlockSerializer,
    TowerSerializer,
    FlatSerializer,
)

@extend_schema_view(
    list=extend_schema(summary="List residential societies"),
    retrieve=extend_schema(summary="Retrieve society details"),
    create=extend_schema(summary="Register a new residential society"),
)
class SocietyViewSet(
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.ListModelMixin,
    viewsets.GenericViewSet,
):
    """
    API endpoint for listing, retrieving, and registering residential societies.
    Allows public read access (list/retrieve) for resident signup and discovery,
    while restricting creation (POST) strictly to authorized society/platform admins.
    """
    queryset = Society.objects.filter(is_active=True).prefetch_related('blocks', 'towers', 'flats')
    serializer_class = SocietySerializer
    filter_backends = [filters.SearchFilter]
    search_fields = ['name', 'city', 'registration_code']

    def get_permissions(self):
        """
        Public read access (list and retrieve) for resident registration and discovery.
        Creation (POST) is strictly restricted to authenticated society/platform admins.
        """
        if self.action in ['list', 'retrieve'] or (self.action is None and self.request.method in permissions.SAFE_METHODS):
            return [permissions.AllowAny()]
        return [IsSocietyAdmin()]

    @action(detail=True, methods=['get'], permission_classes=[IsSocietyAdmin])
    def residents(self, request, pk=None):
        """
        Lists all registered residents within the society with their flat mapping status.
        Restricted to authorized society/platform administrators.
        """
        society = self.get_object()
        from accounts.models import ResidentProfile
        profiles = (
            ResidentProfile.objects.filter(society=society)
            .select_related('user', 'current_flat', 'current_flat__tower')
            .order_by('user__first_name', 'user__last_name', 'user__username')
        )
        data = [
            {
                'id': p.user_id,
                'username': p.user.username,
                'email': p.user.email,
                'phone_number': p.user.phone_number,
                'first_name': p.user.first_name,
                'last_name': p.user.last_name,
                'role': p.user.primary_role,
                'flat_id': p.current_flat_id,
                'flat_number': p.current_flat.flat_number if p.current_flat else None,
                'tower_name': p.current_flat.tower.name if (p.current_flat and p.current_flat.tower) else None,
                'unit_display': f"{p.current_flat.tower.name} - Flat {p.current_flat.flat_number}" if p.current_flat else 'Unassigned',
                'verified': p.verified_by_society_admin,
                'blood_group': p.blood_group,
                'critical_medical_notes': p.critical_medical_notes,
                'is_senior_citizen': p.is_senior_citizen,
                'created_at': p.created_at,
            }
            for p in profiles
        ]
        return Response(data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['get'], permission_classes=[IsSocietyAdmin])
    def security_staff(self, request, pk=None):
        """
        Lists all registered security staff within the society.
        Restricted to authorized society/platform administrators.
        """
        society = self.get_object()
        from accounts.models import StaffProfile, CustomUser
        profiles = (
            StaffProfile.objects.filter(
                society=society,
                user__primary_role=CustomUser.Role.SECURITY_STAFF
            )
            .select_related('user')
            .order_by('user__first_name', 'user__last_name', 'user__username')
        )
        data = [
            {
                'id': p.user_id,
                'username': p.user.username,
                'email': p.user.email,
                'phone_number': p.user.phone_number,
                'first_name': p.user.first_name,
                'last_name': p.user.last_name,
                'role': p.user.primary_role,
                'staff_role': p.staff_role,
                'staff_role_display': p.get_staff_role_display(),
                'employee_id': p.employee_id,
                'shift_type': p.shift_type,
                'shift_type_display': p.get_shift_type_display(),
                'is_on_duty': p.is_on_duty,
                'radio_channel': p.radio_channel,
                'created_at': p.created_at,
            }
            for p in profiles
        ]
        return Response(data, status=status.HTTP_200_OK)

@extend_schema_view(
    list=extend_schema(summary="List society blocks"),
    retrieve=extend_schema(summary="Retrieve block details"),
    create=extend_schema(summary="Create a block within a society"),
)
class BlockViewSet(
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.ListModelMixin,
    viewsets.GenericViewSet,
):
    """
    API endpoint for blocks within a society.
    """
    queryset = Block.objects.select_related('society').prefetch_related('towers')
    serializer_class = BlockSerializer
    filter_backends = [filters.SearchFilter]
    search_fields = ['name']

    def get_permissions(self):
        if self.action in ['list', 'retrieve'] or (self.action is None and self.request.method in permissions.SAFE_METHODS):
            return [permissions.AllowAny()]
        return [IsSocietyAdmin()]

    def get_queryset(self):
        queryset = Block.objects.select_related('society').prefetch_related('towers')
        society_id = self.request.query_params.get('society')
        if society_id:
            queryset = queryset.filter(society_id=society_id)
        return queryset

@extend_schema_view(
    list=extend_schema(summary="List towers/wings"),
    retrieve=extend_schema(summary="Retrieve tower details"),
    create=extend_schema(summary="Create a tower within a society/block"),
)
class TowerViewSet(
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.ListModelMixin,
    viewsets.GenericViewSet,
):
    """
    API endpoint for towers within a society/block.
    """
    queryset = Tower.objects.select_related('society', 'block').prefetch_related('flats')
    serializer_class = TowerSerializer
    filter_backends = [filters.SearchFilter]
    search_fields = ['name']

    def get_permissions(self):
        if self.action in ['list', 'retrieve'] or (self.action is None and self.request.method in permissions.SAFE_METHODS):
            return [permissions.AllowAny()]
        return [IsSocietyAdmin()]

    def get_queryset(self):
        queryset = Tower.objects.select_related('society', 'block').prefetch_related('flats')
        society_id = self.request.query_params.get('society')
        block_id = self.request.query_params.get('block')
        if society_id:
            queryset = queryset.filter(society_id=society_id)
        if block_id:
            queryset = queryset.filter(block_id=block_id)
        return queryset

@extend_schema_view(
    list=extend_schema(summary="List residential flats"),
    retrieve=extend_schema(summary="Retrieve flat details"),
    create=extend_schema(summary="Create a flat within a tower"),
)
class FlatViewSet(
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.ListModelMixin,
    viewsets.GenericViewSet,
):
    """
    API endpoint for flats within a tower and society.
    Supports filtering by society, tower, block, and occupancy_status.
    Provides privileged resident mapping and unmapping actions for administrators.
    """
    queryset = Flat.objects.select_related('society', 'tower', 'tower__block').prefetch_related('residents', 'residents__user')
    serializer_class = FlatSerializer
    filter_backends = [filters.SearchFilter]
    search_fields = ['flat_number', 'tower__name', 'intercom_number']

    def get_permissions(self):
        if self.action in ['list', 'retrieve'] or (self.action is None and self.request.method in permissions.SAFE_METHODS):
            return [permissions.AllowAny()]
        return [IsSocietyAdmin()]

    def get_queryset(self):
        queryset = Flat.objects.select_related('society', 'tower', 'tower__block').prefetch_related('residents', 'residents__user')
        society_id = self.request.query_params.get('society')
        tower_id = self.request.query_params.get('tower')
        block_id = self.request.query_params.get('block')
        occupancy = self.request.query_params.get('occupancy_status')

        if society_id:
            queryset = queryset.filter(society_id=society_id)
        if tower_id:
            queryset = queryset.filter(tower_id=tower_id)
        if block_id:
            queryset = queryset.filter(tower__block_id=block_id)
        if occupancy:
            queryset = queryset.filter(occupancy_status=occupancy)

        return queryset

    @action(detail=True, methods=['post'], permission_classes=[IsSocietyAdmin])
    def map_resident(self, request, pk=None):
        """
        Maps a resident to this flat unit.
        Enforces society boundary check, resets old flat occupancy if vacant,
        and sets this flat to OCCUPIED.
        """
        flat = self.get_object()
        resident_id = request.data.get('resident_id') or request.data.get('user_id')
        if not resident_id:
            return Response(
                {"error": "resident_id or user_id is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        from accounts.models import ResidentProfile
        try:
            resident_profile = ResidentProfile.objects.select_related('user', 'society', 'current_flat').get(user_id=resident_id)
        except ResidentProfile.DoesNotExist:
            return Response(
                {"error": f"No resident profile found for user ID {resident_id}."},
                status=status.HTTP_404_NOT_FOUND
            )

        # Requirement 5: Prevent cross-society mapping
        if resident_profile.society_id != flat.society_id:
            return Response(
                {"error": f"Resident belongs to society ID {resident_profile.society_id}, cannot map to flat in society ID {flat.society_id}."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Requirement 6: Maintain consistent occupancy status
        old_flat = resident_profile.current_flat
        if old_flat and old_flat.id != flat.id:
            other_residents_count = old_flat.residents.exclude(user_id=resident_id).count()
            if other_residents_count == 0:
                old_flat.occupancy_status = Flat.OccupancyStatus.VACANT
                old_flat.save(update_fields=['occupancy_status', 'updated_at'])

        resident_profile.current_flat = flat
        resident_profile.verified_by_society_admin = True
        resident_profile.save(update_fields=['current_flat', 'verified_by_society_admin', 'updated_at'])

        if flat.occupancy_status != Flat.OccupancyStatus.OCCUPIED:
            flat.occupancy_status = Flat.OccupancyStatus.OCCUPIED
            flat.save(update_fields=['occupancy_status', 'updated_at'])

        flat.refresh_from_db()
        return Response({
            "message": f"Resident {resident_profile.user.username} successfully mapped to flat {flat.flat_number}.",
            "flat": FlatSerializer(flat).data,
            "resident_id": resident_id,
            "verified": True,
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], permission_classes=[IsSocietyAdmin])
    def unmap_resident(self, request, pk=None):
        """
        Unmaps a resident from this flat unit.
        If no residents remain, updates flat occupancy to VACANT.
        """
        flat = self.get_object()
        resident_id = request.data.get('resident_id') or request.data.get('user_id')
        if not resident_id:
            return Response(
                {"error": "resident_id or user_id is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        from accounts.models import ResidentProfile
        try:
            resident_profile = ResidentProfile.objects.select_related('user').get(user_id=resident_id)
        except ResidentProfile.DoesNotExist:
            return Response(
                {"error": f"No resident profile found for user ID {resident_id}."},
                status=status.HTTP_404_NOT_FOUND
            )

        if resident_profile.current_flat_id != flat.id:
            return Response(
                {"error": f"Resident {resident_profile.user.username} is not mapped to flat {flat.flat_number}."},
                status=status.HTTP_400_BAD_REQUEST
            )

        resident_profile.current_flat = None
        resident_profile.save(update_fields=['current_flat', 'updated_at'])

        remaining_count = ResidentProfile.objects.filter(current_flat=flat).count()
        if remaining_count == 0:
            flat.occupancy_status = Flat.OccupancyStatus.VACANT
            flat.save(update_fields=['occupancy_status', 'updated_at'])

        flat.refresh_from_db()
        return Response({
            "message": f"Resident {resident_profile.user.username} unmapped from flat {flat.flat_number}.",
            "flat": FlatSerializer(flat).data,
            "remaining_residents": remaining_count,
        }, status=status.HTTP_200_OK)

