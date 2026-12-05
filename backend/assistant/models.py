from django.conf import settings
from django.db import models

from recruiting.models import Candidate


class PolicyDocument(models.Model):
    """An uploaded text/markdown document the assistant can search (e.g. the hiring policy)."""

    title = models.CharField(max_length=200)
    content = models.TextField()
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.title


class ProposedAction(models.Model):
    """
    A change the assistant suggested. It does nothing until the same user approves it.
    On approval the server checks the user's role again before applying it.
    """

    # action type -> permission needed (from recruiting.roles)
    REQUIRED_PERMISSION = {"change_stage": "change_stage", "add_note": "add_note"}
    STATUS_CHOICES = [(s, s) for s in ["pending", "approved", "rejected", "failed"]]

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    action_type = models.CharField(max_length=20)
    candidate = models.ForeignKey(Candidate, on_delete=models.CASCADE)
    payload = models.JSONField(default=dict)  # e.g. {"stage": "interview"} or {"text": "..."}
    summary = models.CharField(max_length=300)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default="pending")
    created_at = models.DateTimeField(auto_now_add=True)
    decided_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
