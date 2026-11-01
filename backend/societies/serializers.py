from rest_framework import serializers
from .models import Society, Block, Tower, Flat

class FlatSerializer(serializers.ModelSerializer):
    society = serializers.PrimaryKeyRelatedField(queryset=Society.objects.all(), required=False)
    tower_name = serializers.CharField(source='tower.name', read_only=True)
    society_name = serializers.CharField(source='society.name', read_only=True)
    block_id = serializers.IntegerField(source='tower.block_id', read_only=True, allow_null=True)
    block_name = serializers.CharField(source='tower.block.name', read_only=True, allow_null=True)
    residents_count = serializers.IntegerField(source='residents.count', read_only=True)

    class Meta:
        model = Flat
        fields = [
            'id',
            'society',
            'society_name',
            'tower',
            'tower_name',
            'block_id',
            'block_name',
            'flat_number',
            'floor',
            'intercom_number',
            'occupancy_status',
            'residents_count',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'society_name', 'tower_name', 'block_id', 'block_name', 'residents_count', 'created_at', 'updated_at']
        validators = []

    def validate(self, attrs):
        tower = attrs.get('tower') or (self.instance.tower if self.instance else None)
        society = attrs.get('society') or (self.instance.society if self.instance else None)
        flat_number = attrs.get('flat_number')

        if not tower:
            raise serializers.ValidationError({"tower": "Tower is required."})

        # Ensure society matches tower.society
        if society and society.id != tower.society_id:
            raise serializers.ValidationError({"society": "Specified society does not match the tower's society."})

        if not society:
            attrs['society'] = tower.society

        if flat_number:
            flat_number = flat_number.strip()
            attrs['flat_number'] = flat_number
            if not flat_number:
                raise serializers.ValidationError({"flat_number": "Flat number cannot be blank."})

            qs = Flat.objects.filter(tower=tower, flat_number__iexact=flat_number)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError({"flat_number": "A flat with this number already exists in this tower."})

        return attrs


class BlockSerializer(serializers.ModelSerializer):
    towers_count = serializers.IntegerField(source='towers.count', read_only=True)

    class Meta:
        model = Block
        fields = [
            'id',
            'society',
            'name',
            'description',
            'towers_count',
            'created_at',
        ]
        read_only_fields = ['id', 'created_at']

    def validate(self, attrs):
        society = attrs.get('society') or (self.instance.society if self.instance else None)
        name = attrs.get('name')
        if name:
            name = name.strip()
            attrs['name'] = name
            if not name:
                raise serializers.ValidationError({"name": "Block name cannot be blank."})

            if society:
                qs = Block.objects.filter(society=society, name__iexact=name)
                if self.instance:
                    qs = qs.exclude(pk=self.instance.pk)
                if qs.exists():
                    raise serializers.ValidationError({"name": "A block with this name already exists in this society."})
        return attrs

class TowerSerializer(serializers.ModelSerializer):
    flats_count = serializers.IntegerField(source='flats.count', read_only=True)
    block_name = serializers.CharField(source='block.name', read_only=True, allow_null=True)

    class Meta:
        model = Tower
        fields = [
            'id',
            'society',
            'block',
            'block_name',
            'name',
            'floors_count',
            'has_elevator',
            'flats_count',
            'created_at',
        ]
        read_only_fields = ['id', 'created_at']

    def validate(self, attrs):
        society = attrs.get('society') or (self.instance.society if self.instance else None)
        block = attrs.get('block') or (self.instance.block if self.instance else None)
        name = attrs.get('name')
        floors_count = attrs.get('floors_count')

        if floors_count is not None and floors_count < 1:
            raise serializers.ValidationError({"floors_count": "Floors count must be at least 1."})

        if name:
            name = name.strip()
            attrs['name'] = name
            if not name:
                raise serializers.ValidationError({"name": "Tower name cannot be blank."})

            if society:
                qs = Tower.objects.filter(society=society, name__iexact=name)
                if self.instance:
                    qs = qs.exclude(pk=self.instance.pk)
                if qs.exists():
                    raise serializers.ValidationError({"name": "A tower with this name already exists in this society."})

        if block and society and block.society_id != society.id:
            raise serializers.ValidationError({"block": "The specified block does not belong to the selected society."})

        return attrs

class SocietySerializer(serializers.ModelSerializer):
    total_blocks = serializers.IntegerField(source='blocks.count', read_only=True)
    total_towers = serializers.IntegerField(source='towers.count', read_only=True)
    total_flats = serializers.IntegerField(source='flats.count', read_only=True)

    class Meta:
        model = Society
        fields = [
            'id',
            'name',
            'registration_code',
            'address_line1',
            'address_line2',
            'city',
            'state',
            'postal_code',
            'emergency_desk_phone',
            'latitude',
            'longitude',
            'is_active',
            'total_blocks',
            'total_towers',
            'total_flats',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate_name(self, value):
        name = value.strip()
        if not name:
            raise serializers.ValidationError("Society name cannot be blank.")
        return name

    def validate_registration_code(self, value):
        code = value.strip()
        if not code:
            raise serializers.ValidationError("Registration code cannot be blank.")
        qs = Society.objects.filter(registration_code__iexact=code)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("A society with this registration code already exists.")
        return code

    def validate_emergency_desk_phone(self, value):
        phone = value.strip()
        if not phone:
            raise serializers.ValidationError("Emergency desk phone cannot be blank.")
        return phone

