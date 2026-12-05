from django.conf import settings
from django.db import models


class Job(models.Model):
    STATUS_CHOICES = [("open", "Open"), ("closed", "Closed")]

    title = models.CharField(max_length=200)
    department = models.CharField(max_length=100, blank=True)
    location = models.CharField(max_length=100, blank=True)
    description = models.TextField(blank=True)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default="open")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["title"]

    def __str__(self):
        return self.title


class Candidate(models.Model):
    # The hiring pipeline, in order. A candidate is always in exactly one stage.
    STAGES = ["applied", "screening", "interview", "offer", "hired", "rejected"]
    STAGE_CHOICES = [(s, s.title()) for s in STAGES]

    name = models.CharField(max_length=200)
    email = models.EmailField(blank=True)  # blank allowed: messy data may lack it
    phone = models.CharField(max_length=20, blank=True)
    job = models.ForeignKey(
        Job, null=True, blank=True, on_delete=models.SET_NULL, related_name="candidates"
    )
    stage = models.CharField(max_length=20, choices=STAGE_CHOICES, default="applied")
    years_experience = models.FloatField(null=True, blank=True)
    # Days until the candidate can join. 0 = immediate. Answers "who can join soon?".
    notice_period_days = models.PositiveIntegerField(null=True, blank=True)
    location = models.CharField(max_length=100, blank=True)
    skills = models.CharField(max_length=500, blank=True)  # comma-separated
    source = models.CharField(max_length=50, blank=True)
    applied_on = models.DateField(null=True, blank=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class StageChange(models.Model):
    """Audit trail: every stage move, who did it, and whether it came from the UI or the assistant."""

    candidate = models.ForeignKey(Candidate, on_delete=models.CASCADE, related_name="stage_changes")
    from_stage = models.CharField(max_length=20)
    to_stage = models.CharField(max_length=20)
    changed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    via = models.CharField(max_length=20, default="ui")  # "ui" or "assistant"
    changed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-changed_at"]
