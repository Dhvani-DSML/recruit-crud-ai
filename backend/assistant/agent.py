"""
The chat loop ("agent"):

1. Send the conversation + tool list to the LLM.
2. If it asks for tools, run them and send back the results.
3. Repeat until it gives a plain answer (max MAX_STEPS rounds).

We also collect the "source" labels from every tool result, so the UI can show
sources even if the model forgets to cite them.
"""
import json
from datetime import date

from recruiting.roles import get_role

from . import llm
from .models import ProposedAction
from .tools import TOOL_DEFINITIONS, collect_sources, run_tool

MAX_STEPS = 6

SYSTEM_PROMPT = """You are a recruiting assistant inside a small applicant-tracking app.
Today is {today}. You are talking to user "{username}" whose role is "{role}".

Rules:
- Answer ONLY from tool results. Never invent candidates, numbers or policy rules.
- For questions about candidates or jobs, call the database tools. For rules or process, call search_policy.
- Cite sources in square brackets after each fact, using the exact "source" labels from tool results,
  e.g. [Candidate #3 Priya Sharma (database)] or [Hiring Policy > Offers].
- If the tools return nothing relevant, reply exactly: "I don't know - I couldn't find that in the
  candidate data or the uploaded documents." Do not guess.
- Candidates are identified by id, not name. If more than one candidate matches a name, do NOT propose
  anything: list the matches (id, job, email) and ask the user which one they mean.
- You cannot change data directly. To change something, call a propose_* tool. Then tell the user the
  change is waiting for their approval below. If a proposal tool returns an error, explain it plainly.
- "Join soon" means a short notice period (notice_period_days, 0 = immediate). Leave out candidates
  who are already hired or rejected unless the user asks for them.
- Write plain text (no markdown like ** or #). Keep answers short."""


def run_chat(user, history):
    """
    history: list of {"role": "user"|"assistant", "content": str} from the browser.
    Returns {"reply", "sources", "proposals", "steps"}. "steps" lists the tools used, so the UI can show its work.
    """
    system = SYSTEM_PROMPT.format(today=date.today(), username=user.username, role=get_role(user))
    messages = [{"role": "system", "content": system}] + history
    sources, proposal_ids, steps = [], [], []

    for _ in range(MAX_STEPS):
        reply = llm.chat_completion(messages, TOOL_DEFINITIONS)
        tool_calls = reply.get("tool_calls") or []
        if not tool_calls:
            return {
                "reply": reply.get("content") or "",
                "sources": list(dict.fromkeys(sources)),  # de-duplicate, keep order
                "proposals": proposal_ids,
                "steps": steps,
            }

        # Echo the model's tool request back, then add one result per call.
        messages.append({"role": "assistant", "content": reply.get("content") or "", "tool_calls": tool_calls})
        for call in tool_calls:
            name = call["function"]["name"]
            try:
                arguments = json.loads(call["function"].get("arguments") or "{}")
            except json.JSONDecodeError:
                arguments = {}
            result = run_tool(user, name, arguments)
            steps.append({"tool": name, "arguments": arguments, "ok": "error" not in result})
            sources.extend(collect_sources(result))
            if "proposal_id" in result:
                proposal_ids.append(result["proposal_id"])
            messages.append({"role": "tool", "tool_call_id": call["id"], "content": json.dumps(result, default=str)})

    return {"reply": "I don't know - I couldn't finish answering that. Please try a simpler question.",
            "sources": [], "proposals": proposal_ids, "steps": steps}


def proposals_data(ids):
    return [proposal_to_dict(p) for p in ProposedAction.objects.filter(id__in=ids).select_related("candidate")]


def proposal_to_dict(p):
    return {"id": p.id, "action_type": p.action_type, "candidate": p.candidate_id,
            "summary": p.summary, "status": p.status}
