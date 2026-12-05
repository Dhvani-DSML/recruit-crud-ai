"""
The tools the assistant can call. Each tool reads live data (or proposes a change)
and returns plain JSON. Every item carries a "source" label, so the answer can
say exactly where each fact came from.

Read tools never change anything. Propose tools only create a *pending*
ProposedAction; nothing changes until the user approves it (see views.approve).
"""
from django.db.models import Count, Q

from recruiting.models import Candidate, Job
from recruiting.roles import can, get_role

from .models import ProposedAction
from .search import search_documents

# JSON-schema descriptions the LLM sees. Keep descriptions short and literal.
TOOL_DEFINITIONS = [
    {
        "type": "function",
        "function": {
            "name": "search_candidates",
            "description": "Find candidates in the live database. All filters are optional. "
                           "Use max_notice_days for questions like 'who can join soon'.",
            "parameters": {
                "type": "object",
                "properties": {
                    "name": {"type": "string", "description": "Part of the candidate's name"},
                    "stage": {"type": "string", "enum": Candidate.STAGES},
                    "job_title": {"type": "string", "description": "Part of the job title"},
                    "skill": {"type": "string"},
                    "location": {"type": "string"},
                    "max_notice_days": {"type": "integer", "description": "Can join within this many days"},
                    "min_years_experience": {"type": "number"},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_candidate",
            "description": "Get full details and stage history for one candidate by id.",
            "parameters": {
                "type": "object",
                "properties": {"candidate_id": {"type": "integer"}},
                "required": ["candidate_id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "list_jobs",
            "description": "List all jobs with how many candidates are in each stage.",
            "parameters": {"type": "object", "properties": {}},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_policy",
            "description": "Search the uploaded policy documents. Use for any question about rules or process.",
            "parameters": {
                "type": "object",
                "properties": {"query": {"type": "string"}},
                "required": ["query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "propose_stage_change",
            "description": "Propose moving a candidate to another stage. This does NOT apply the change; "
                           "the user must approve it first.",
            "parameters": {
                "type": "object",
                "properties": {
                    "candidate_id": {"type": "integer"},
                    "new_stage": {"type": "string", "enum": Candidate.STAGES},
                },
                "required": ["candidate_id", "new_stage"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "propose_note",
            "description": "Propose adding a note to a candidate. Needs the user's approval before it is saved.",
            "parameters": {
                "type": "object",
                "properties": {
                    "candidate_id": {"type": "integer"},
                    "text": {"type": "string"},
                },
                "required": ["candidate_id", "text"],
            },
        },
    },
]


def candidate_source(c):
    return f"Candidate #{c.id} {c.name} (database)"


def candidate_summary(c):
    return {
        "id": c.id,
        "name": c.name,
        "job": c.job.title if c.job else None,
        "stage": c.stage,
        "notice_period_days": c.notice_period_days,
        "years_experience": c.years_experience,
        "location": c.location,
        "skills": c.skills,
        "source": candidate_source(c),
    }


def search_candidates(user, name=None, stage=None, job_title=None, skill=None, location=None,
                      max_notice_days=None, min_years_experience=None):
    qs = Candidate.objects.select_related("job")
    if name:
        qs = qs.filter(name__icontains=name)
    if stage:
        qs = qs.filter(stage=stage)
    if job_title:
        qs = qs.filter(job__title__icontains=job_title)
    if skill:
        qs = qs.filter(skills__icontains=skill)
    if location:
        qs = qs.filter(location__icontains=location)
    if max_notice_days is not None:
        qs = qs.filter(notice_period_days__lte=max_notice_days).order_by("notice_period_days")
    if min_years_experience is not None:
        qs = qs.filter(years_experience__gte=min_years_experience)
    candidates = list(qs[:25])
    return {"count": len(candidates), "candidates": [candidate_summary(c) for c in candidates]}


def get_candidate(user, candidate_id):
    c = Candidate.objects.select_related("job").filter(id=candidate_id).first()
    if not c:
        return {"error": f"No candidate with id {candidate_id}."}
    data = candidate_summary(c)
    data.update({
        "email": c.email, "phone": c.phone, "applied_on": str(c.applied_on or ""), "notes": c.notes,
        "stage_history": [
            {"from": h.from_stage, "to": h.to_stage, "at": h.changed_at.isoformat(), "via": h.via}
            for h in c.stage_changes.all()
        ],
    })
    return data


def list_jobs(user):
    jobs = Job.objects.annotate(
        **{f"n_{s}": Count("candidates", filter=Q(candidates__stage=s)) for s in Candidate.STAGES}
    )
    return {"jobs": [
        {
            "id": j.id, "title": j.title, "status": j.status, "location": j.location,
            "description": j.description,
            "candidates_by_stage": {s: getattr(j, f"n_{s}") for s in Candidate.STAGES},
            "source": f"Job #{j.id} {j.title} (database)",
        }
        for j in jobs
    ]}


def search_policy(user, query):
    results = search_documents(query)
    if not results:
        return {"results": [], "note": "No matching section in the uploaded documents."}
    return {"results": results}


def _propose(user, action_type, candidate_id, payload, summary_text):
    permission = ProposedAction.REQUIRED_PERMISSION[action_type]
    # Only propose what this user is allowed to do. The approve step checks again.
    if not can(user, permission):
        return {"error": f"The user's role ({get_role(user)}) is not allowed to {action_type.replace('_', ' ')}. "
                         "Tell the user they cannot make this change."}
    candidate = Candidate.objects.filter(id=candidate_id).first()
    if not candidate:
        return {"error": f"No candidate with id {candidate_id}."}
    action = ProposedAction.objects.create(
        user=user, action_type=action_type, candidate=candidate, payload=payload,
        summary=summary_text(candidate),
    )
    return {"proposal_id": action.id, "summary": action.summary,
            "status": "pending - shown to the user with Approve / Reject buttons. Not applied yet."}


def propose_stage_change(user, candidate_id, new_stage):
    if new_stage not in Candidate.STAGES:
        return {"error": f"Unknown stage '{new_stage}'."}
    return _propose(user, "change_stage", candidate_id, {"stage": new_stage},
                    lambda c: f"Move {c.name} (#{c.id}{', ' + c.job.title if c.job else ''}) from {c.stage} to {new_stage}")


def propose_note(user, candidate_id, text):
    return _propose(user, "add_note", candidate_id, {"text": text},
                    lambda c: f"Add note to {c.name} (#{c.id}): \"{text}\"")


TOOL_FUNCTIONS = {
    "search_candidates": search_candidates,
    "get_candidate": get_candidate,
    "list_jobs": list_jobs,
    "search_policy": search_policy,
    "propose_stage_change": propose_stage_change,
    "propose_note": propose_note,
}


def run_tool(user, name, arguments):
    """Run one tool by name. Bad names/arguments become an error the model can read."""
    func = TOOL_FUNCTIONS.get(name)
    if not func:
        return {"error": f"Unknown tool '{name}'."}
    try:
        return func(user, **arguments)
    except TypeError as e:
        return {"error": f"Bad arguments for {name}: {e}"}


def collect_sources(result):
    """Pull every "source" label out of a tool result (any nesting depth)."""
    found = []
    if isinstance(result, dict):
        if isinstance(result.get("source"), str):
            found.append(result["source"])
        for value in result.values():
            found.extend(collect_sources(value))
    elif isinstance(result, list):
        for item in result:
            found.extend(collect_sources(item))
    return found
