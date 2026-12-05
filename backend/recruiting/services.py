"""
Business actions shared by the REST API and the assistant.
Keeping them here means a stage move behaves the same whichever way it is triggered.
"""
from .models import Candidate, StageChange


def move_candidate(candidate, new_stage, user, via="ui"):
    if new_stage not in Candidate.STAGES:
        raise ValueError(f"Unknown stage '{new_stage}'. Valid: {', '.join(Candidate.STAGES)}")
    old_stage = candidate.stage
    if old_stage == new_stage:
        return candidate
    candidate.stage = new_stage
    candidate.save(update_fields=["stage", "updated_at"])
    StageChange.objects.create(
        candidate=candidate, from_stage=old_stage, to_stage=new_stage, changed_by=user, via=via
    )
    return candidate


def add_note(candidate, text, user):
    text = text.strip()
    if not text:
        raise ValueError("Note is empty.")
    line = f"[{user.username}] {text}"
    candidate.notes = f"{candidate.notes}\n{line}".strip()
    candidate.save(update_fields=["notes", "updated_at"])
    return candidate
