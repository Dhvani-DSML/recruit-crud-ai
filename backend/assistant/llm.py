"""
Talks to the LLM. Groq and OpenAI both speak the same "chat completions" API,
so one small function covers both; the provider is picked with LLM_PROVIDER.
"""
import logging
import time

import requests
from django.conf import settings

PROVIDERS = {
    # name: (base URL, default model)
    "groq": ("https://api.groq.com/openai/v1", "openai/gpt-oss-120b"),
    "openai": ("https://api.openai.com/v1", "gpt-4.1-mini"),
}


logger = logging.getLogger(__name__)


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

    def send():
        return requests.post(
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

    response = send()
    if response.status_code == 429:
        # Rate limited (common on free tiers). Wait as long as the provider asks (max 10s), retry once.
        wait = min(float(response.headers.get("retry-after", 2) or 2), 10)
        time.sleep(wait)
        response = send()
        if response.status_code == 429:
            raise LLMError("The AI provider's rate limit was reached. Please wait a minute and try again.")
    if response.status_code != 200:
        # Log the full error for the developer; show the user a short message without account details.
        logger.warning("LLM API error %s: %s", response.status_code, response.text[:500])
        raise LLMError(f"The AI provider returned an error ({response.status_code}). Check the server log.")
    return response.json()["choices"][0]["message"]
