"""
Talks to the LLM. Groq and OpenAI both speak the same "chat completions" API,
so one small function covers both; the provider is picked with LLM_PROVIDER.
"""
import requests
from django.conf import settings

PROVIDERS = {
    # name: (base URL, default model)
    "groq": ("https://api.groq.com/openai/v1", "openai/gpt-oss-120b"),
    "openai": ("https://api.openai.com/v1", "gpt-4.1-mini"),
}


class LLMError(Exception):
    pass


def chat_completion(messages, tools):
    """Send the conversation + tool definitions; return the model's reply message (a dict)."""
    provider = settings.LLM_PROVIDER
    if provider not in PROVIDERS:
        raise LLMError(f"Unknown LLM_PROVIDER '{provider}'. Use one of: {', '.join(PROVIDERS)}")
    if not settings.LLM_API_KEY:
        raise LLMError("No LLM_API_KEY set. Add it to backend/.env (see .env.example).")

    base_url, default_model = PROVIDERS[provider]
    response = requests.post(
        f"{base_url}/chat/completions",
        headers={"Authorization": f"Bearer {settings.LLM_API_KEY}"},
        json={
            "model": settings.LLM_MODEL or default_model,
            "messages": messages,
            "tools": tools,
            "temperature": 0,  # we want factual, repeatable answers
        },
        timeout=60,
    )
    if response.status_code != 200:
        raise LLMError(f"LLM API error {response.status_code}: {response.text[:300]}")
    return response.json()["choices"][0]["message"]
