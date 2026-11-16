import sys
from django.db import migrations


def seed_default_society(apps, schema_editor):
    # Keep isolated test databases clean so unit tests control their own fixtures.
    if 'test' in sys.argv or 'pytest' in sys.modules:
        return

    Society = apps.get_model('societies', 'Society')
    Tower = apps.get_model('societies', 'Tower')

    existing = (
        Society.objects.filter(registration_code='SOC-BLR-001').first()
        or Society.objects.filter(name__iexact='Palm Meadows Estates').first()
    )
    if existing:
        if not existing.is_active:
            existing.is_active = True
            existing.save(update_fields=['is_active'])
        if not Tower.objects.filter(society=existing).exists():
            Tower.objects.create(society=existing, name='Tower 1')
        return

    if Society.objects.filter(is_active=True).exists():
        return

    society = Society.objects.create(
        name='Palm Meadows Estates',
        registration_code='SOC-BLR-001',
        address_line1='Outer Ring Road',
        city='Bengaluru',
        state='Karnataka',
        postal_code='560103',
        emergency_desk_phone='+919876543210',
        is_active=True,
    )
    Tower.objects.get_or_create(society=society, name='Tower 1')


class Migration(migrations.Migration):

    dependencies = [
        ('societies', '0002_rename_flats_society_9fe43a_idx_flats_society_31f092_idx_and_more'),
    ]

    operations = [
        migrations.RunPython(seed_default_society, migrations.RunPython.noop),
    ]
