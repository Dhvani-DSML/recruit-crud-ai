"""
Simple roles. A user's role is the name of the Django Group they belong to.

This one dictionary is the single source of truth for "who may do what".
The REST API and the assistant's approve step both call `can()`, so the
server enforces permissions no matter what the UI shows or hides.
"""

ROLE_PERMISSIONS = {
    # Recruiters own the data: full create/update/delete, imports, policy uploads.
    "recruiter": {
        "manage_jobs",
        "manage_candidates",
        "change_stage",
        "add_note",
        "import_csv",
        "upload_policy",
    },
    # Hiring managers can move candidates and leave notes, nothing else.
    "hiring_manager": {"change_stage", "add_note"},
    # Viewers can only read.
    "viewer": set(),
}


def get_role(user):
    """Return the user's role name, or "viewer" if they have none (safest default)."""
    if not user or not user.is_authenticated:
        return None
    group = user.groups.filter(name__in=ROLE_PERMISSIONS).first()
    return group.name if group else "viewer"


def can(user, permission):
    role = get_role(user)
    return role is not None and permission in ROLE_PERMISSIONS[role]
