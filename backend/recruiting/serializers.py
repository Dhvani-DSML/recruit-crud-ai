from rest_framework import serializers

from .models import Candidate, Job, StageChange


class JobSerializer(serializers.ModelSerializer):
    candidate_count = serializers.IntegerField(source="candidates.count", read_only=True)

    class Meta:
        model = Job
        fields = ["id", "title", "department", "location", "description", "status", "candidate_count", "created_at"]


class StageChangeSerializer(serializers.ModelSerializer):
    changed_by = serializers.StringRelatedField()

    class Meta:
        model = StageChange
        fields = ["from_stage", "to_stage", "changed_by", "via", "changed_at"]


class CandidateSerializer(serializers.ModelSerializer):
    job_title = serializers.CharField(source="job.title", read_only=True, default=None)

    class Meta:
        model = Candidate
        fields = [
            "id", "name", "email", "phone", "job", "job_title", "stage",
            "years_experience", "notice_period_days", "location", "skills",
            "source", "applied_on", "notes", "created_at", "updated_at",
        ]
        # Stage only changes through the /move/ endpoint, so it is logged and permission-checked.
        read_only_fields = ["stage"]
