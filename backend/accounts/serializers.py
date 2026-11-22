import re
from django.contrib.auth import get_user_model
from django.db import models, transaction
from rest_framework import serializers, exceptions
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from .models import (
    ResidentProfile,
    GuardianProfile,
    StaffProfile,
    VolunteerProfile,
    EmergencyContact,
)
from societies.serializers import SocietySerializer, FlatSerializer

User = get_user_model()


class ResidentProfileSerializer(serializers.ModelSerializer):
    society_details = SocietySerializer(source='society', read_only=True)
    flat_details = FlatSerializer(source='current_flat', read_only=True)
    flat_display = serializers.SerializerMethodField()
    primary_guardian = serializers.SerializerMethodField()
    secondary_guardian = serializers.SerializerMethodField()

    class Meta:
        model = ResidentProfile
        fields = [
            'society',
            'society_details',
            'current_flat',
            'flat_details',
            'flat_display',
            'primary_guardian',
            'secondary_guardian',
            'blood_group',
            'critical_medical_notes',
            'is_senior_citizen',
            'verified_by_society_admin',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['verified_by_society_admin', 'created_at', 'updated_at']

    def get_flat_display(self, obj):
        if obj.current_flat and obj.current_flat.flat_number:
            fn = obj.current_flat.flat_number.strip()
            if fn and fn != '--':
                tower_name = obj.current_flat.tower.name if obj.current_flat.tower else ''
                return f"{tower_name} - Flat {fn}".strip(' -')
        return None

    def get_primary_guardian(self, obj):
        guardian = obj.user.emergency_contacts.filter(priority_tier='PRIMARY').first()
        if guardian:
            return {
                'id': guardian.id,
                'name': guardian.name,
                'relationship': guardian.relationship,
                'phone_number': guardian.phone_number,
                'email': guardian.email,
                'priority_tier': guardian.priority_tier,
                'is_verified': guardian.is_verified,
            }
        return None

    def get_secondary_guardian(self, obj):
        guardian = obj.user.emergency_contacts.filter(priority_tier='SECONDARY').first()
        if guardian:
            return {
                'id': guardian.id,
                'name': guardian.name,
                'relationship': guardian.relationship,
                'phone_number': guardian.phone_number,
                'email': guardian.email,
                'priority_tier': guardian.priority_tier,
                'is_verified': guardian.is_verified,
            }
        return None


class GuardianProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = GuardianProfile
        fields = [
            'alternative_phone',
            'preferred_channel',
            'can_view_medical_info',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['created_at', 'updated_at']


class StaffProfileSerializer(serializers.ModelSerializer):
    society_name = serializers.CharField(source='society.name', read_only=True)

    class Meta:
        model = StaffProfile
        fields = [
            'society',
            'society_name',
            'staff_role',
            'employee_id',
            'shift_type',
            'is_on_duty',
            'radio_channel',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['created_at', 'updated_at']


class VolunteerProfileSerializer(serializers.ModelSerializer):
    society_name = serializers.CharField(source='society.name', read_only=True)

    class Meta:
        model = VolunteerProfile
        fields = [
            'society',
            'society_name',
            'availability_status',
            'availability_updated_at',
            'is_available',
            'first_aid_certified',
            'cpr_trained',
            'skills_description',
            'total_incidents_assisted',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['total_incidents_assisted', 'availability_updated_at', 'created_at', 'updated_at']


class VolunteerAvailabilitySerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source='user.id', read_only=True)
    username = serializers.CharField(source='user.username', read_only=True)
    full_name = serializers.CharField(source='user.get_full_name', read_only=True)
    society_name = serializers.CharField(source='society.name', read_only=True)

    class Meta:
        model = VolunteerProfile
        fields = [
            'user_id',
            'username',
            'full_name',
            'society',
            'society_name',
            'availability_status',
            'availability_updated_at',
            'is_available',
            'first_aid_certified',
            'cpr_trained',
            'skills_description',
            'total_incidents_assisted',
        ]
        read_only_fields = [
            'user_id',
            'username',
            'full_name',
            'society',
            'society_name',
            'is_available',
            'total_incidents_assisted',
            'availability_updated_at',
        ]

    def validate_availability_status(self, value):
        valid = [c[0] for c in VolunteerProfile.AvailabilityStatus.choices]
        if value not in valid:
            raise serializers.ValidationError(f"Invalid availability status. Must be one of: {', '.join(valid)}.")
        return value


class CustomUserSerializer(serializers.ModelSerializer):
    resident_profile = ResidentProfileSerializer(read_only=True)
    guardian_profile = GuardianProfileSerializer(read_only=True)
    staff_profile = StaffProfileSerializer(read_only=True)
    volunteer_profile = VolunteerProfileSerializer(read_only=True)
    flat_number = serializers.SerializerMethodField()
    flat_display = serializers.SerializerMethodField()
    primary_guardian = serializers.SerializerMethodField()
    secondary_guardian = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'email',
            'first_name',
            'last_name',
            'phone_number',
            'primary_role',
            'is_phone_verified',
            'date_of_birth',
            'flat_number',
            'flat_display',
            'primary_guardian',
            'secondary_guardian',
            'resident_profile',
            'guardian_profile',
            'staff_profile',
            'volunteer_profile',
            'created_at',
        ]
        read_only_fields = [
            'id',
            'primary_role',
            'is_phone_verified',
            'created_at',
            'flat_number',
            'flat_display',
            'primary_guardian',
            'secondary_guardian',
        ]

    def get_primary_guardian(self, obj):
        guardian = obj.emergency_contacts.filter(priority_tier='PRIMARY').first()
        if guardian:
            return {
                'id': guardian.id,
                'name': guardian.name,
                'relationship': guardian.relationship,
                'phone_number': guardian.phone_number,
                'email': guardian.email,
                'priority_tier': guardian.priority_tier,
                'is_verified': guardian.is_verified,
            }
        return None

    def get_secondary_guardian(self, obj):
        guardian = obj.emergency_contacts.filter(priority_tier='SECONDARY').first()
        if guardian:
            return {
                'id': guardian.id,
                'name': guardian.name,
                'relationship': guardian.relationship,
                'phone_number': guardian.phone_number,
                'email': guardian.email,
                'priority_tier': guardian.priority_tier,
                'is_verified': guardian.is_verified,
            }
        return None

    def get_flat_number(self, obj):
        if hasattr(obj, 'resident_profile') and obj.resident_profile.current_flat:
            fn = obj.resident_profile.current_flat.flat_number
            if fn and fn.strip() and fn.strip() != '--':
                return fn.strip()
        return None

    def get_flat_display(self, obj):
        if hasattr(obj, 'resident_profile') and obj.resident_profile.current_flat:
            fn = obj.resident_profile.current_flat.flat_number
            if fn and fn.strip() and fn.strip() != '--':
                tower_name = obj.resident_profile.current_flat.tower.name if obj.resident_profile.current_flat.tower else ''
                return f"{tower_name} - Flat {fn.strip()}".strip(' -')
        return None

    def update(self, instance, validated_data):
        # Strict server-side privilege protection: prevent role or verification elevation
        validated_data.pop('primary_role', None)
        validated_data.pop('is_phone_verified', None)

        request = self.context.get('request')
        if request and hasattr(instance, 'resident_profile'):
            from societies.models import Flat, Tower
            profile = instance.resident_profile
            res_data = request.data.get('resident_profile')
            if not isinstance(res_data, dict):
                res_data = {}

            updated = False

            # 1. Medical vitals updates (preserving existing contract)
            if 'blood_group' in res_data:
                profile.blood_group = res_data['blood_group']
                updated = True
            elif 'blood_group' in request.data:
                profile.blood_group = request.data['blood_group']
                updated = True

            if 'critical_medical_notes' in res_data:
                profile.critical_medical_notes = res_data['critical_medical_notes']
                updated = True
            elif 'critical_medical_notes' in request.data:
                profile.critical_medical_notes = request.data['critical_medical_notes']
                updated = True

            if 'is_senior_citizen' in res_data:
                profile.is_senior_citizen = bool(res_data['is_senior_citizen'])
                updated = True
            elif 'is_senior_citizen' in request.data:
                profile.is_senior_citizen = bool(request.data['is_senior_citizen'])
                updated = True

            # 2. Residential unit updates
            # Distinguish explicit flat_id vs flat_number vs echoed current_flat
            explicit_flat_id = res_data.get('flat_id') or request.data.get('flat_id')
            current_flat_val = res_data.get('current_flat') or request.data.get('current_flat')
            flat_num = res_data.get('flat_number') or request.data.get('flat_number')
            tower_id = (
                res_data.get('tower_id')
                or res_data.get('tower')
                or request.data.get('tower_id')
                or request.data.get('tower')
            )

            # Case A: User explicitly provided a flat_number (e.g. "402")
            if flat_num is not None:
                cleaned_num = str(flat_num).strip()
                if not cleaned_num or cleaned_num == '--':
                    raise serializers.ValidationError({
                        "flat_number": "A valid flat/unit number is required (cannot be empty or '--')."
                    })

                # Determine target tower in resident's society
                target_tower = None
                if tower_id:
                    try:
                        target_tower = Tower.objects.get(id=tower_id, society=profile.society)
                    except (Tower.DoesNotExist, ValueError):
                        raise serializers.ValidationError({
                            "tower_id": "The specified tower was not found in your residential society."
                        })
                elif profile.current_flat and profile.current_flat.tower and profile.current_flat.tower.society_id == profile.society_id:
                    target_tower = profile.current_flat.tower
                else:
                    target_tower = Tower.objects.filter(society=profile.society).first()
                    if not target_tower:
                        target_tower = Tower.objects.create(society=profile.society, name="Tower 1")

                if target_tower.society_id != profile.society_id:
                    raise serializers.ValidationError({
                        "tower_id": "The specified tower was not found in your residential society."
                    })

                # Check if flat already exists for (society, tower, flat_number)
                target_flat = Flat.objects.filter(
                    society=profile.society,
                    tower=target_tower,
                    flat_number=cleaned_num
                ).first()

                if not target_flat:
                    # If current flat was a placeholder '--' and only assigned to this resident, update it in place
                    old_flat = profile.current_flat
                    if (
                        old_flat
                        and old_flat.flat_number in ('--', '')
                        and old_flat.residents.exclude(user=instance).count() == 0
                    ):
                        old_flat.tower = target_tower
                        old_flat.flat_number = cleaned_num
                        old_flat.occupancy_status = Flat.OccupancyStatus.OCCUPIED
                        old_flat.save(update_fields=['tower', 'flat_number', 'occupancy_status', 'updated_at'])
                        target_flat = old_flat
                    else:
                        target_flat = Flat.objects.create(
                            society=profile.society,
                            tower=target_tower,
                            flat_number=cleaned_num,
                            occupancy_status=Flat.OccupancyStatus.OCCUPIED
                        )

                profile.current_flat = target_flat
                if target_flat.occupancy_status != Flat.OccupancyStatus.OCCUPIED:
                    target_flat.occupancy_status = Flat.OccupancyStatus.OCCUPIED
                    target_flat.save(update_fields=['occupancy_status', 'updated_at'])
                updated = True

            # Case B: User explicitly provided a flat_id, OR changed current_flat to another ID
            elif explicit_flat_id is not None or (current_flat_val is not None and current_flat_val != profile.current_flat_id):
                target_id = explicit_flat_id if explicit_flat_id is not None else current_flat_val
                try:
                    target_flat = Flat.objects.select_related('society', 'tower').get(id=target_id)
                except (Flat.DoesNotExist, ValueError):
                    raise serializers.ValidationError({
                        "current_flat": "The specified residential flat was not found.",
                        "flat_id": "The specified residential flat was not found."
                    })

                if target_flat.society_id != profile.society_id:
                    raise serializers.ValidationError({
                        "current_flat": "The specified unit does not belong to your residential society.",
                        "flat_id": "The specified unit does not belong to your residential society."
                    })

                if not target_flat.flat_number or target_flat.flat_number.strip() in ('', '--'):
                    raise serializers.ValidationError({
                        "current_flat": "Cannot assign a unit with an invalid or placeholder flat number.",
                        "flat_id": "Cannot assign a unit with an invalid or placeholder flat number."
                    })

                profile.current_flat = target_flat
                if target_flat.occupancy_status != Flat.OccupancyStatus.OCCUPIED:
                    target_flat.occupancy_status = Flat.OccupancyStatus.OCCUPIED
                    target_flat.save(update_fields=['occupancy_status', 'updated_at'])
                updated = True

            # 3. Primary Guardian updates
            guardian_data = res_data.get('primary_guardian') or request.data.get('primary_guardian')
            if isinstance(guardian_data, dict):
                import re
                from accounts.models import EmergencyContact
                g_name = str(guardian_data.get('name', '')).strip()
                g_phone = str(guardian_data.get('phone_number', '')).strip()
                g_rel = str(guardian_data.get('relationship', 'Primary Caregiver')).strip()
                g_email = str(guardian_data.get('email', '')).strip()

                if not g_name:
                    raise serializers.ValidationError({"primary_guardian": "Guardian name cannot be blank."})
                if not g_phone:
                    raise serializers.ValidationError({"primary_guardian": "Guardian contact phone number is required."})

                cleaned_phone = re.sub(r'[\s\-]', '', g_phone)
                if not re.match(r'^\+?1?\d{9,15}$', cleaned_phone):
                    raise serializers.ValidationError({"primary_guardian": "Phone number must be formatted as '+999999999'. Up to 15 digits allowed."})

                primary_contact = instance.emergency_contacts.filter(priority_tier='PRIMARY').first()
                if primary_contact:
                    primary_contact.name = g_name
                    primary_contact.phone_number = cleaned_phone
                    if g_rel:
                        primary_contact.relationship = g_rel
                    if g_email:
                        primary_contact.email = g_email
                    primary_contact.save()
                else:
                    EmergencyContact.objects.create(
                        resident=instance,
                        name=g_name,
                        relationship=g_rel or 'Primary Caregiver',
                        phone_number=cleaned_phone,
                        email=g_email,
                        priority_tier='PRIMARY',
                        is_verified=True
                    )

            # 4. Secondary Guardian updates
            sec_guardian_data = res_data.get('secondary_guardian') or request.data.get('secondary_guardian')
            if isinstance(sec_guardian_data, dict):
                import re
                from accounts.models import EmergencyContact
                sec_name = str(sec_guardian_data.get('name', '')).strip()
                sec_phone = str(sec_guardian_data.get('phone_number', '')).strip()
                sec_rel = str(sec_guardian_data.get('relationship', 'Secondary Caregiver')).strip()
                sec_email = str(sec_guardian_data.get('email', '')).strip()

                if not sec_name:
                    raise serializers.ValidationError({"secondary_guardian": "Secondary guardian name cannot be blank."})
                if not sec_phone:
                    raise serializers.ValidationError({"secondary_guardian": "Secondary guardian contact phone number is required."})

                cleaned_sec_phone = re.sub(r'[\s\-]', '', sec_phone)
                if not re.match(r'^\+?1?\d{9,15}$', cleaned_sec_phone):
                    raise serializers.ValidationError({"secondary_guardian": "Phone number must be formatted as '+999999999'. Up to 15 digits allowed."})

                sec_contact = instance.emergency_contacts.filter(priority_tier='SECONDARY').first()
                if sec_contact:
                    sec_contact.name = sec_name
                    sec_contact.phone_number = cleaned_sec_phone
                    if sec_rel:
                        sec_contact.relationship = sec_rel
                    if sec_email is not None:
                        sec_contact.email = sec_email
                    sec_contact.save()
                else:
                    EmergencyContact.objects.create(
                        resident=instance,
                        name=sec_name,
                        relationship=sec_rel or 'Secondary Caregiver',
                        phone_number=cleaned_sec_phone,
                        email=sec_email,
                        priority_tier='SECONDARY',
                        is_verified=True
                    )

            if updated:
                profile.save()

        return super().update(instance, validated_data)


class UserRegistrationSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(required=True)
    phone_number = serializers.CharField(required=True, max_length=30)
    password = serializers.CharField(write_only=True, min_length=8)
    society_id = serializers.IntegerField(required=False, write_only=True)
    flat_number = serializers.CharField(required=False, write_only=True, allow_blank=True)
    invitation_token = serializers.CharField(required=False, write_only=True, allow_blank=True)

    class Meta:
        model = User
        fields = [
            'username',
            'email',
            'password',
            'first_name',
            'last_name',
            'phone_number',
            'primary_role',
            'society_id',
            'flat_number',
            'invitation_token',
        ]

    def validate_username(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Username is required.")
        if User.objects.filter(username__iexact=cleaned).exists():
            raise serializers.ValidationError("An account with this username already exists.")
        return cleaned

    def validate_email(self, value):
        cleaned = value.strip().lower()
        if not cleaned:
            raise serializers.ValidationError("A valid email address is required.")
        if User.objects.filter(email__iexact=cleaned).exists():
            raise serializers.ValidationError("An account with this email address already exists.")
        return cleaned

    def validate_phone_number(self, value):
        cleaned = re.sub(r'[\s\-]', '', value.strip())
        if not re.match(r'^\+?1?\d{9,15}$', cleaned):
            raise serializers.ValidationError("Phone number must be formatted as '+999999999'. Up to 15 digits allowed.")
        if User.objects.filter(phone_number=cleaned).exists():
            raise serializers.ValidationError("An account with this phone number already exists.")
        return cleaned

    def validate_password(self, value):
        from django.contrib.auth.password_validation import validate_password
        validate_password(value)
        return value

    def validate_primary_role(self, value):
        allowed_roles = [User.Role.RESIDENT, User.Role.VOLUNTEER, User.Role.GUARDIAN]
        if value not in allowed_roles:
            raise serializers.ValidationError(
                f"Public registration is only permitted for {allowed_roles}. Privileged roles (Security Personnel, Society Admin, Platform Admin) must be authorized by society administration."
            )
        return value

    def validate(self, attrs):
        from societies.models import Society
        role = attrs.get('primary_role')
        society_id = attrs.get('society_id')

        if role == User.Role.RESIDENT:
            if not society_id:
                raise serializers.ValidationError({"society_id": "A residential society must be selected for resident registration."})
            if not Society.objects.filter(id=society_id, is_active=True).exists():
                raise serializers.ValidationError({"society_id": "The specified residential society was not found or is inactive."})
            if not attrs.get('flat_number', '').strip():
                raise serializers.ValidationError({"flat_number": "Flat/Unit number is required for resident registration."})

        elif role == User.Role.VOLUNTEER:
            if not society_id:
                raise serializers.ValidationError({"society_id": "A residential society must be selected for volunteer registration."})
            if not Society.objects.filter(id=society_id, is_active=True).exists():
                raise serializers.ValidationError({"society_id": "The specified residential society was not found or is inactive."})

        elif role == User.Role.GUARDIAN:
            invitation_token = attrs.get('invitation_token', '').strip()
            if invitation_token:
                from incidents.models import GuardianInvitation
                inv = GuardianInvitation.objects.filter(invitation_token=invitation_token, status='PENDING').first()
                if not inv:
                    raise serializers.ValidationError({"invitation_token": "The provided guardian invitation code is invalid, expired, or already used."})

        return attrs

    def create(self, validated_data):
        from societies.models import Society, Flat
        society_id = validated_data.pop('society_id', None)
        flat_number = validated_data.pop('flat_number', None)
        invitation_token = validated_data.pop('invitation_token', None)
        password = validated_data.pop('password')

        with transaction.atomic():
            user = User(**validated_data)
            user.set_password(password)
            user.save()

            if user.primary_role == User.Role.RESIDENT:
                society = Society.objects.get(id=society_id)
                flat_instance = None
                if flat_number:
                    flat_instance = Flat.objects.filter(society=society, flat_number=flat_number).first()
                    if not flat_instance:
                        from societies.models import Tower
                        tower = Tower.objects.filter(society=society).first()
                        if not tower:
                            tower = Tower.objects.create(society=society, name="Tower 1")
                        flat_instance = Flat.objects.create(society=society, tower=tower, flat_number=flat_number)

                ResidentProfile.objects.create(
                    user=user,
                    society=society,
                    current_flat=flat_instance
                )

            elif user.primary_role == User.Role.VOLUNTEER:
                society = Society.objects.get(id=society_id)
                VolunteerProfile.objects.create(
                    user=user,
                    society=society,
                    is_available=True
                )

            elif user.primary_role == User.Role.GUARDIAN:
                GuardianProfile.objects.create(
                    user=user,
                    preferred_channel=GuardianProfile.ChannelPreference.ALL
                )
                if invitation_token:
                    from incidents.models import GuardianInvitation
                    from django.utils import timezone
                    inv = GuardianInvitation.objects.filter(invitation_token=invitation_token, status='PENDING').first()
                    if inv:
                        inv.status = GuardianInvitation.Status.ACCEPTED
                        inv.guardian_user = user
                        inv.responded_at = timezone.now()
                        inv.save()
                        EmergencyContact.objects.update_or_create(
                            resident=inv.resident,
                            phone_number=inv.guardian_phone,
                            defaults={
                                'name': inv.guardian_name,
                                'relationship': f'Verified Guardian ({inv.priority_tier})',
                                'priority_tier': inv.priority_tier,
                                'is_verified': True,
                                'verified_at': timezone.now()
                            }
                        )

            return user


class SecurityStaffRegistrationSerializer(serializers.ModelSerializer):
    """
    Dedicated registration serializer for on-premises security personnel.
    Restricted to authorized society and platform administrators.
    Enforces SECURITY_STAFF primary role assignment and provisions StaffProfile.
    """
    username = serializers.CharField(required=True)
    email = serializers.EmailField(required=True)
    phone_number = serializers.CharField(required=True, max_length=30)
    password = serializers.CharField(write_only=True, min_length=8)
    first_name = serializers.CharField(required=False, allow_blank=True, default='')
    last_name = serializers.CharField(required=False, allow_blank=True, default='')
    society_id = serializers.IntegerField(required=False, write_only=True)
    staff_role = serializers.ChoiceField(
        choices=StaffProfile.StaffRole.choices,
        default=StaffProfile.StaffRole.SECURITY_GUARD,
        required=False,
        write_only=True
    )
    employee_id = serializers.CharField(required=True, max_length=50, write_only=True)
    shift_type = serializers.ChoiceField(
        choices=StaffProfile.ShiftType.choices,
        default=StaffProfile.ShiftType.GENERAL,
        required=False,
        write_only=True
    )
    radio_channel = serializers.CharField(required=False, allow_blank=True, default='', max_length=30, write_only=True)
    is_on_duty = serializers.BooleanField(required=False, default=False, write_only=True)

    class Meta:
        model = User
        fields = [
            'username',
            'email',
            'password',
            'first_name',
            'last_name',
            'phone_number',
            'society_id',
            'staff_role',
            'employee_id',
            'shift_type',
            'radio_channel',
            'is_on_duty',
        ]

    def validate_username(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Username is required.")
        if User.objects.filter(username__iexact=cleaned).exists():
            raise serializers.ValidationError("An account with this username already exists.")
        return cleaned

    def validate_email(self, value):
        cleaned = value.strip().lower()
        if not cleaned:
            raise serializers.ValidationError("A valid email address is required.")
        if User.objects.filter(email__iexact=cleaned).exists():
            raise serializers.ValidationError("An account with this email address already exists.")
        return cleaned

    def validate_phone_number(self, value):
        cleaned = re.sub(r'[\s\-]', '', value.strip())
        if not re.match(r'^\+?1?\d{9,15}$', cleaned):
            raise serializers.ValidationError("Phone number must be formatted as '+999999999'. Up to 15 digits allowed.")
        if User.objects.filter(phone_number=cleaned).exists():
            raise serializers.ValidationError("An account with this phone number already exists.")
        return cleaned

    def validate_password(self, value):
        from django.contrib.auth.password_validation import validate_password
        validate_password(value)
        return value

    def validate_employee_id(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Employee / Badge ID is required.")
        return cleaned

    def validate_staff_role(self, value):
        allowed_roles = [
            StaffProfile.StaffRole.SECURITY_GUARD,
            StaffProfile.StaffRole.SECURITY_SUPERVISOR,
            StaffProfile.StaffRole.FACILITY_MANAGER,
        ]
        if value not in allowed_roles:
            raise serializers.ValidationError(
                f"Invalid staff role for security personnel. Must be one of {[r.value for r in allowed_roles]}."
            )
        return value

    def validate(self, attrs):
        from societies.models import Society
        request = self.context.get('request')
        society_id = attrs.get('society_id')

        # Auto-infer society from requesting admin if omitted
        if not society_id:
            if request and hasattr(request.user, 'staff_profile') and request.user.staff_profile:
                society_id = request.user.staff_profile.society_id
            elif request and hasattr(request.user, 'resident_profile') and request.user.resident_profile:
                society_id = request.user.resident_profile.society_id

        if not society_id:
            raise serializers.ValidationError({
                "society_id": "A residential society must be specified for security personnel registration."
            })

        society = Society.objects.filter(id=society_id, is_active=True).first()
        if not society:
            raise serializers.ValidationError({
                "society_id": "The specified residential society was not found or is inactive."
            })

        # Scope restriction: Society admin cannot register security staff for another society
        if request and request.user and not request.user.is_superuser:
            if request.user.primary_role == User.Role.SOCIETY_ADMIN:
                admin_society_id = getattr(getattr(request.user, 'staff_profile', None), 'society_id', None)
                if admin_society_id and admin_society_id != society.id:
                    raise serializers.ValidationError({
                        "society_id": "You can only register security personnel for your designated residential society."
                    })

        # Check unique employee_id in the society
        employee_id = attrs.get('employee_id', '').strip()
        if StaffProfile.objects.filter(society=society, employee_id__iexact=employee_id).exists():
            raise serializers.ValidationError({
                "employee_id": f"A staff member with employee ID '{employee_id}' is already registered in {society.name}."
            })

        attrs['resolved_society'] = society
        return attrs

    def create(self, validated_data):
        society = validated_data.pop('resolved_society')
        validated_data.pop('society_id', None)
        password = validated_data.pop('password')
        staff_role = validated_data.pop('staff_role', StaffProfile.StaffRole.SECURITY_GUARD)
        employee_id = validated_data.pop('employee_id').strip()
        shift_type = validated_data.pop('shift_type', StaffProfile.ShiftType.GENERAL)
        radio_channel = validated_data.pop('radio_channel', '').strip()
        is_on_duty = validated_data.pop('is_on_duty', False)

        with transaction.atomic():
            user = User(**validated_data)
            user.primary_role = User.Role.SECURITY_STAFF
            user.is_phone_verified = True
            user.set_password(password)
            user.save()

            StaffProfile.objects.create(
                user=user,
                society=society,
                staff_role=staff_role,
                employee_id=employee_id,
                shift_type=shift_type,
                radio_channel=radio_channel,
                is_on_duty=is_on_duty,
            )

            return user

    def to_representation(self, instance):
        return CustomUserSerializer(instance, context=self.context).data


class SocietyAdminRegistrationSerializer(serializers.ModelSerializer):
    """
    Dedicated registration serializer for provisioning Society Administrators.
    Strictly restricted to authorized PLATFORM_ADMIN users, Django staff, or superusers.
    Enforces SOCIETY_ADMIN primary role and provisions StaffProfile with SOCIETY_ADMIN role.
    """
    username = serializers.CharField(required=True)
    email = serializers.EmailField(required=True)
    phone_number = serializers.CharField(required=True, max_length=30)
    password = serializers.CharField(write_only=True, min_length=8)
    first_name = serializers.CharField(required=False, allow_blank=True, default='')
    last_name = serializers.CharField(required=False, allow_blank=True, default='')
    society_id = serializers.IntegerField(required=True, write_only=True)
    employee_id = serializers.CharField(required=False, allow_blank=True, default='', max_length=50, write_only=True)

    class Meta:
        model = User
        fields = [
            'username',
            'email',
            'password',
            'first_name',
            'last_name',
            'phone_number',
            'society_id',
            'employee_id',
        ]

    def validate_username(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Username is required.")
        if User.objects.filter(username__iexact=cleaned).exists():
            raise serializers.ValidationError("An account with this username already exists.")
        return cleaned

    def validate_email(self, value):
        cleaned = value.strip().lower()
        if not cleaned:
            raise serializers.ValidationError("A valid email address is required.")
        if User.objects.filter(email__iexact=cleaned).exists():
            raise serializers.ValidationError("An account with this email address already exists.")
        return cleaned

    def validate_phone_number(self, value):
        cleaned = re.sub(r'[\s\-]', '', value.strip())
        if not re.match(r'^\+?1?\d{9,15}$', cleaned):
            raise serializers.ValidationError("Phone number must be formatted as '+999999999'. Up to 15 digits allowed.")
        if User.objects.filter(phone_number=cleaned).exists():
            raise serializers.ValidationError("An account with this phone number already exists.")
        return cleaned

    def validate_password(self, value):
        from django.contrib.auth.password_validation import validate_password
        validate_password(value)
        return value

    def validate(self, attrs):
        from societies.models import Society
        society_id = attrs.get('society_id')
        if not society_id:
            raise serializers.ValidationError({
                "society_id": "A residential society must be selected for society administrator provisioning."
            })
        society = Society.objects.filter(id=society_id, is_active=True).first()
        if not society:
            raise serializers.ValidationError({
                "society_id": "The specified residential society was not found or is inactive."
            })
        attrs['resolved_society'] = society
        return attrs

    def create(self, validated_data):
        society = validated_data.pop('resolved_society')
        validated_data.pop('society_id', None)
        password = validated_data.pop('password')
        emp_id = validated_data.pop('employee_id', '').strip()
        if not emp_id:
            emp_id = f"ADM-{society.registration_code}-{validated_data['username']}"

        with transaction.atomic():
            user = User(**validated_data)
            user.primary_role = User.Role.SOCIETY_ADMIN
            user.is_phone_verified = True
            user.set_password(password)
            user.save()

            StaffProfile.objects.create(
                user=user,
                society=society,
                staff_role=StaffProfile.StaffRole.SOCIETY_ADMIN,
                employee_id=emp_id,
                shift_type=StaffProfile.ShiftType.GENERAL,
                is_on_duty=True,
            )

            return user

    def to_representation(self, instance):
        return CustomUserSerializer(instance, context=self.context).data


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    """
    Custom JWT login serializer that accepts username, email address, or phone number
    as the primary authentication identifier, without leaking user existence.
    """
    def validate(self, attrs):
        login_identifier = attrs.get(self.username_field, '').strip()
        password = attrs.get('password', '')

        if not login_identifier or not password:
            raise exceptions.AuthenticationFailed('Username or email and password are required.')

        user = User.objects.filter(
            models.Q(username__iexact=login_identifier) |
            models.Q(email__iexact=login_identifier) |
            models.Q(phone_number=login_identifier)
        ).first()

        if not user or not user.check_password(password):
            raise exceptions.AuthenticationFailed('No active account found with the given credentials.')

        if not user.is_active:
            raise exceptions.AuthenticationFailed('This user account is inactive. Please contact your society administrator.')

        # Set username field to user's real username so SimpleJWT generates tokens seamlessly
        attrs[self.username_field] = user.get_username()
        data = super().validate(attrs)
        data['user'] = CustomUserSerializer(self.user).data
        return data


class EmergencyContactSerializer(serializers.ModelSerializer):
    phone_number = serializers.CharField(required=True, max_length=30)
    tier_display = serializers.CharField(source='get_priority_tier_display', read_only=True)

    class Meta:
        model = EmergencyContact
        fields = [
            'id',
            'resident',
            'name',
            'relationship',
            'phone_number',
            'email',
            'priority_tier',
            'tier_display',
            'is_verified',
            'verified_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'resident', 'is_verified', 'verified_at', 'created_at', 'updated_at']

    def validate_name(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Contact name cannot be blank.")
        return cleaned

    def validate_relationship(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Relationship cannot be blank.")
        return cleaned

    def validate_phone_number(self, value):
        cleaned = re.sub(r'[\s\-]', '', value.strip())
        if not re.match(r'^\+?1?\d{9,15}$', cleaned):
            raise serializers.ValidationError("Phone number must be formatted as '+999999999'. Up to 15 digits allowed.")
        return cleaned

    def validate_email(self, value):
        if value:
            return value.strip()
        return ''

    def validate(self, attrs):
        request = self.context.get('request')
        if request and request.user:
            phone = attrs.get('phone_number')
            if phone:
                qs = EmergencyContact.objects.filter(resident=request.user, phone_number=phone)
                if self.instance:
                    qs = qs.exclude(id=self.instance.id)
                if qs.exists():
                    existing = qs.first()
                    tier_display = existing.get_priority_tier_display()
                    raise serializers.ValidationError({
                        'phone_number': f'An emergency contact with this phone number already exists for your account ({tier_display}).'
                    })
        if self.instance and 'priority_tier' in attrs:
            if attrs['priority_tier'] != self.instance.priority_tier:
                raise serializers.ValidationError({
                    'priority_tier': 'Escalation tier assignment cannot be modified directly. Tier assignments are managed through Guardian Relationship Management.'
                })
        return attrs
