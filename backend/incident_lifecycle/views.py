from django.db import transaction
from django.http import Http404, FileResponse
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsIncidentResponder
from incidents.models import Incident, IncidentDiscussion
from incidents.views import IncidentViewSet

from . import lifecycle
from .models import IncidentClosure, IncidentStatusHistory, IncidentDetails, IncidentEvidence
from .serializers import (
    IncidentClosureSerializer,
    IncidentClosureWriteSerializer,
    IncidentStatusHistorySerializer,
    IncidentDetailsSerializer, IncidentEvidenceSerializer,
)


def visible_incident(request, pk, lock=False):
    """Fetch an incident using exactly the same visibility rules as the existing incidents API."""
    viewset = IncidentViewSet()
    viewset.request = request
    viewset.format_kwarg = None
    qs = viewset.get_queryset()
    if lock:
        qs = qs.select_for_update(of=('self',))
    try:
        return qs.get(pk=pk)
    except (Incident.DoesNotExist, ValueError):
        raise Http404


def can_manage_closure(user, incident):
    if user.is_staff or user.is_superuser:
        return True
    if user.primary_role in ('PLATFORM_ADMIN', 'SOCIETY_ADMIN', 'SECURITY_STAFF'):
        return True
    return incident.assigned_responder_id == user.id


def _display(user):
    return user.get_full_name() or user.username


def _apply(closure, data):
    for field, value in data.items():
        setattr(closure, field, value)


class IncidentLifecycleView(APIView):
    """GET /api/v1/incidents/{id}/lifecycle/ - Step 5: current phase, phase timestamps, allowed next steps."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        incident = visible_incident(request, pk)
        data = lifecycle.build_lifecycle(incident)
        data['can_close'] = (data['can_close'] and request.user.primary_role != 'RESIDENT'
                             and can_manage_closure(request.user, incident))
        return Response(data)


class IncidentHistoryView(APIView):
    """GET /api/v1/incidents/{id}/history/ - Step 6: complete history plus the closure record."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        incident = visible_incident(request, pk)
        entries = list(IncidentStatusHistory.objects.filter(incident=incident).select_related('changed_by'))
        closure = IncidentClosure.objects.filter(incident=incident).select_related('resolved_by', 'closed_by').first()
        return Response({
            'incident_id': incident.id,
            'status': lifecycle.effective_status(incident),
            'count': len(entries),
            'history': IncidentStatusHistorySerializer(entries, many=True).data,
            'closure': IncidentClosureSerializer(closure).data if closure else None,
        })


class IncidentClosureView(APIView):
    """
    GET   /api/v1/incidents/{id}/closure/  read the closure record
    PATCH /api/v1/incidents/{id}/closure/  Step 6: record resolution details + save closure notes
    (PUT behaves the same.) Allowed only while the incident is RESOLVED and not yet CLOSED.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        incident = visible_incident(request, pk)
        closure = IncidentClosure.objects.filter(incident=incident).select_related('resolved_by', 'closed_by').first()
        if not closure:
            return Response({'error': 'No closure record exists for this incident yet.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(IncidentClosureSerializer(closure).data)

    def patch(self, request, pk):
        if not IsIncidentResponder().has_permission(request, self):
            return Response({'error': IsIncidentResponder.message}, status=status.HTTP_403_FORBIDDEN)
        serializer = IncidentClosureWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        with transaction.atomic():
            incident = visible_incident(request, pk, lock=True)
            if not can_manage_closure(request.user, incident):
                return Response({'error': 'Only the assigned responder, security staff, or an administrator can document closure.'},
                                status=status.HTTP_403_FORBIDDEN)
            closure = IncidentClosure.objects.filter(incident=incident).first()
            if closure and closure.is_final:
                return Response({'error': 'Incident is closed. Closure documentation is final and cannot be edited.'},
                                status=status.HTTP_409_CONFLICT)
            if incident.status != Incident.Status.RESOLVED:
                return Response({'error': f'Closure details can only be recorded after the incident is resolved (current status: {incident.status}).'},
                                status=status.HTTP_400_BAD_REQUEST)
            if closure is None:
                closure = IncidentClosure(incident=incident, resolved_by=request.user,
                                          resolved_at=incident.resolved_at or timezone.now())
            _apply(closure, serializer.validated_data)
            closure.save()

            public_notes = closure.closure_notes or closure.resolution_summary
            if public_notes and incident.closure_notes != public_notes:
                Incident.objects.filter(pk=incident.pk).update(closure_notes=public_notes)

            IncidentDiscussion.objects.create(
                incident=incident, author=request.user,
                message=f"Closure documentation updated by {_display(request.user)}.")
        return Response(IncidentClosureSerializer(closure).data)

    put = patch


class IncidentCloseView(APIView):
    """
    POST /api/v1/incidents/{id}/close/ - Step 6: final closure status.
    Requires a RESOLVED incident with a resolution summary. Optional closure details may be sent in the body.
    """
    permission_classes = [permissions.IsAuthenticated, IsIncidentResponder]

    def post(self, request, pk):
        serializer = IncidentClosureWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        with transaction.atomic():
            incident = visible_incident(request, pk, lock=True)
            if not can_manage_closure(request.user, incident):
                return Response({'error': 'Only the assigned responder, security staff, or an administrator can close an incident.'},
                                status=status.HTTP_403_FORBIDDEN)
            closure = IncidentClosure.objects.filter(incident=incident).first()
            if closure and closure.is_final:
                return Response({'error': 'Incident is already closed.'}, status=status.HTTP_409_CONFLICT)
            if incident.status != Incident.Status.RESOLVED:
                return Response({'error': f'Only a resolved incident can be closed (current status: {incident.status}). Resolve the incident first.'},
                                status=status.HTTP_400_BAD_REQUEST)

            now = timezone.now()
            if closure is None:
                closure = IncidentClosure(incident=incident, resolved_by=request.user,
                                          resolved_at=incident.resolved_at or now)
            _apply(closure, serializer.validated_data)
            if not closure.resolution_summary.strip():
                return Response({'error': 'A resolution summary is required before the incident can be closed.'},
                                status=status.HTTP_400_BAD_REQUEST)

            closure.closed_by = request.user
            closure.closed_at = now
            closure.final_status = IncidentClosure.FINAL_CLOSED
            closure.save()

            public_notes = closure.closure_notes or closure.resolution_summary
            if public_notes and incident.closure_notes != public_notes:
                Incident.objects.filter(pk=incident.pk).update(closure_notes=public_notes)

            IncidentStatusHistory.objects.create(
                incident=incident, from_status=Incident.Status.RESOLVED, to_status=lifecycle.CLOSED,
                from_stage=incident.escalation_stage, to_stage=incident.escalation_stage,
                changed_by=request.user,
                notes=f"Incident closed by {_display(request.user)}. Final status: CLOSED.")
            IncidentDiscussion.objects.create(
                incident=incident, author=request.user,
                message=f"Incident closed by {_display(request.user)}. Resolution: {closure.get_resolution_type_display()}.")

        return Response({
            'message': 'Incident closed.',
            'closure': IncidentClosureSerializer(closure).data,
            'lifecycle': lifecycle.build_lifecycle(Incident.objects.get(pk=incident.pk)),
        })


class IncidentDetailsView(APIView):
    """GET/PATCH supplemental title and readable location, owned by Member 3."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        incident = visible_incident(request, pk)
        details, _ = IncidentDetails.objects.get_or_create(incident=incident)
        return Response(IncidentDetailsSerializer(details).data)

    def patch(self, request, pk):
        incident = visible_incident(request, pk)
        if not can_manage_closure(request.user, incident):
            return Response({'error': 'Only the assigned responder, security staff, or an administrator can edit incident details.'}, status=status.HTTP_403_FORBIDDEN)
        details, _ = IncidentDetails.objects.get_or_create(incident=incident)
        serializer = IncidentDetailsSerializer(details, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save(updated_by=request.user)
        return Response(serializer.data)


class IncidentEvidenceView(APIView):
    """GET evidence list; POST a supporting image/document using multipart form data."""
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request, pk):
        incident = visible_incident(request, pk)
        rows = IncidentEvidence.objects.filter(incident=incident).select_related('uploaded_by')
        return Response(IncidentEvidenceSerializer(rows, many=True, context={'request': request}).data)

    def post(self, request, pk):
        incident = visible_incident(request, pk)
        if not can_manage_closure(request.user, incident):
            return Response({'error': 'Only the assigned responder, security staff, or an administrator can upload evidence.'}, status=status.HTTP_403_FORBIDDEN)
        uploaded = request.FILES.get('file')
        if not uploaded:
            return Response({'error': 'Choose a file to upload.'}, status=status.HTTP_400_BAD_REQUEST)
        if uploaded.size > 10 * 1024 * 1024:
            return Response({'error': 'File must be 10 MB or smaller.'}, status=status.HTTP_400_BAD_REQUEST)
        allowed = {'image/jpeg', 'image/png', 'image/webp', 'application/pdf'}
        if uploaded.content_type not in allowed:
            return Response({'error': 'Only JPG, PNG, WEBP, and PDF files are allowed.'}, status=status.HTTP_400_BAD_REQUEST)
        row = IncidentEvidence.objects.create(incident=incident, file=uploaded,
            original_name=uploaded.name[:255], content_type=uploaded.content_type or '', uploaded_by=request.user)
        return Response(IncidentEvidenceSerializer(row, context={'request': request}).data, status=status.HTTP_201_CREATED)


class IncidentEvidenceDownloadView(APIView):
    """Authenticated evidence download; files are not exposed through a public media URL."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk, evidence_id):
        incident = visible_incident(request, pk)
        try:
            evidence = IncidentEvidence.objects.get(pk=evidence_id, incident=incident)
        except IncidentEvidence.DoesNotExist:
            raise Http404
        try:
            handle = evidence.file.open('rb')
        except (FileNotFoundError, OSError):
            raise Http404
        return FileResponse(handle, as_attachment=True, filename=evidence.original_name,
                            content_type=evidence.content_type or 'application/octet-stream')
