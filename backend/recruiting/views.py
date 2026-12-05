from django.contrib.auth import authenticate
from django.db.models import Count
from rest_framework import status, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from . import services
from .importer import import_candidates_csv
from .models import Candidate, Job
from .permissions import role_permission
from .roles import ROLE_PERMISSIONS, get_role
from .serializers import CandidateSerializer, JobSerializer, StageChangeSerializer


@api_view(["POST"])
@permission_classes([AllowAny])
def login(request):
    user = authenticate(username=request.data.get("username"), password=request.data.get("password"))
    if not user:
        return Response({"detail": "Wrong username or password."}, status=status.HTTP_400_BAD_REQUEST)
    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, **_me(user)})


@api_view(["GET"])
def me(request):
    return Response(_me(request.user))


def _me(user):
    role = get_role(user)
    return {"username": user.username, "role": role, "permissions": sorted(ROLE_PERMISSIONS[role])}


class JobViewSet(viewsets.ModelViewSet):
    queryset = Job.objects.all()
    serializer_class = JobSerializer
    permission_classes = [role_permission("manage_jobs")]


class CandidateViewSet(viewsets.ModelViewSet):
    serializer_class = CandidateSerializer
    permission_classes = [role_permission("manage_candidates")]

    def get_queryset(self):
        qs = Candidate.objects.select_related("job")
        params = self.request.query_params
        if params.get("stage"):
            qs = qs.filter(stage=params["stage"])
        if params.get("job"):
            qs = qs.filter(job_id=params["job"])
        if params.get("search"):
            qs = qs.filter(name__icontains=params["search"])
        return qs

    # Stage moves and notes have their own permissions (hiring managers may do them),
    # so they are separate endpoints with explicit checks instead of a plain PATCH.
    @action(detail=True, methods=["post"], permission_classes=[role_permission("change_stage")])
    def move(self, request, pk=None):
        candidate = self.get_object()
        try:
            services.move_candidate(candidate, request.data.get("stage"), request.user, via="ui")
        except ValueError as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(CandidateSerializer(candidate).data)

    @action(detail=True, methods=["post"], permission_classes=[role_permission("add_note")])
    def note(self, request, pk=None):
        candidate = self.get_object()
        try:
            services.add_note(candidate, request.data.get("text", ""), request.user)
        except ValueError as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(CandidateSerializer(candidate).data)

    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        changes = self.get_object().stage_changes.select_related("changed_by")
        return Response(StageChangeSerializer(changes, many=True).data)


@api_view(["GET"])
def pipeline(request):
    """Candidate count per stage, in pipeline order."""
    counts = dict(Candidate.objects.values_list("stage").annotate(n=Count("id")))
    return Response([{"stage": s, "count": counts.get(s, 0)} for s in Candidate.STAGES])


@api_view(["POST"])
@permission_classes([role_permission("import_csv")])
def import_csv(request):
    """Upload a messy CSV (multipart field "file"); returns the cleaning report."""
    upload = request.FILES.get("file")
    if not upload:
        return Response({"detail": "Attach a CSV file as 'file'."}, status=status.HTTP_400_BAD_REQUEST)
    text = upload.read().decode("utf-8-sig", errors="replace")
    return Response(import_candidates_csv(text))
