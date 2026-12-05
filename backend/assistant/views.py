from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from recruiting import services
from recruiting.permissions import role_permission
from recruiting.roles import can

from . import llm
from .agent import proposal_to_dict, proposals_data, run_chat
from .models import PolicyDocument, ProposedAction


@api_view(["POST"])
def chat(request):
    """Body: {"messages": [{"role": "user"|"assistant", "content": "..."}]}"""
    history = []
    # Only accept plain user/assistant text from the browser: the client must not
    # be able to inject system prompts or fake tool results.
    for m in request.data.get("messages", [])[-20:]:
        if m.get("role") in ("user", "assistant") and isinstance(m.get("content"), str):
            history.append({"role": m["role"], "content": m["content"]})
    if not history or history[-1]["role"] != "user":
        return Response({"detail": "Send at least one user message."}, status=status.HTTP_400_BAD_REQUEST)

    try:
        result = run_chat(request.user, history)
    except llm.LLMError as e:
        return Response({"detail": str(e)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
    result["proposals"] = proposals_data(result["proposals"])
    return Response(result)


@api_view(["GET", "POST"])
@permission_classes([role_permission("upload_policy")])
def documents(request):
    if request.method == "GET":
        docs = PolicyDocument.objects.order_by("-uploaded_at")
        return Response([{"id": d.id, "title": d.title, "uploaded_at": d.uploaded_at,
                          "characters": len(d.content)} for d in docs])

    upload = request.FILES.get("file")
    if not upload or not upload.name.lower().endswith((".txt", ".md")):
        return Response({"detail": "Upload a .txt or .md file as 'file'."}, status=status.HTTP_400_BAD_REQUEST)
    content = upload.read().decode("utf-8", errors="replace")
    title = request.data.get("title") or upload.name.rsplit(".", 1)[0].replace("_", " ").title()
    doc = PolicyDocument.objects.create(title=title, content=content, uploaded_by=request.user)
    return Response({"id": doc.id, "title": doc.title}, status=status.HTTP_201_CREATED)


@api_view(["DELETE"])
@permission_classes([role_permission("upload_policy")])
def delete_document(request, pk):
    get_object_or_404(PolicyDocument, pk=pk).delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["GET"])
def pending_actions(request):
    actions = ProposedAction.objects.filter(user=request.user, status="pending")
    return Response([proposal_to_dict(a) for a in actions])


@api_view(["POST"])
def approve(request, pk):
    # Only the user the proposal was made for can see or approve it.
    action = get_object_or_404(ProposedAction, pk=pk, user=request.user)
    if action.status != "pending":
        return Response({"detail": f"Already {action.status}."}, status=status.HTTP_409_CONFLICT)

    # Server-side permission check at the moment of the change, whatever the UI showed.
    if not can(request.user, ProposedAction.REQUIRED_PERMISSION[action.action_type]):
        return Response({"detail": "Your role is not allowed to make this change."},
                        status=status.HTTP_403_FORBIDDEN)

    try:
        if action.action_type == "change_stage":
            services.move_candidate(action.candidate, action.payload["stage"], request.user, via="assistant")
        elif action.action_type == "add_note":
            services.add_note(action.candidate, action.payload["text"], request.user)
        action.status = "approved"
    except ValueError as e:
        action.status = "failed"
        action.decided_at = timezone.now()
        action.save()
        return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    action.decided_at = timezone.now()
    action.save()
    return Response(proposal_to_dict(action))


@api_view(["POST"])
def reject(request, pk):
    action = get_object_or_404(ProposedAction, pk=pk, user=request.user, status="pending")
    action.status = "rejected"
    action.decided_at = timezone.now()
    action.save()
    return Response(proposal_to_dict(action))
