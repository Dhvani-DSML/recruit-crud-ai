"""
Very small document search ("RAG" without embeddings).

1. Split each document into sections at markdown headings / blank lines.
2. Score each section by how many of the question's words it contains.
3. Return the best few sections with a label saying where they came from.

Keyword overlap is easy to explain and good enough for a one-page policy.
Embeddings would be the next step for larger document sets.
"""
import re

from .models import PolicyDocument

STOPWORDS = {
    "a", "an", "the", "is", "are", "was", "be", "to", "of", "and", "or", "in", "on", "for",
    "with", "what", "who", "how", "when", "can", "do", "does", "we", "our", "i", "you", "it",
    "this", "that", "my", "me", "about", "any", "there", "should", "must", "may", "after", "before",
}


def words(text):
    return [w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in STOPWORDS]


def split_sections(document):
    """Yield (section_heading, paragraph_text) pairs for one document."""
    heading = "Introduction"
    for block in re.split(r"\n\s*\n", document.content):
        block = block.strip()
        if not block:
            continue
        lines = block.splitlines()
        if lines[0].startswith("#"):
            heading = lines[0].lstrip("#").strip()
            block = "\n".join(lines[1:]).strip()
            if not block:
                continue
        yield heading, block


def search_documents(query, limit=6):
    query_words = set(words(query))
    if not query_words:
        return []
    results = []
    for doc in PolicyDocument.objects.all():
        for heading, text in split_sections(doc):
            # The document title counts too, so broad questions like
            # "what is the hiring policy?" match every section of "Hiring Policy".
            section_words = words(f"{doc.title} {heading} {text}")
            matched = query_words & set(section_words)
            # Need at least 2 matching words (or 1 for a one-word query) to count as relevant.
            if len(matched) < min(2, len(query_words)):
                continue
            # Rank by distinct words matched, then by how often they appear.
            score = (len(matched), sum(section_words.count(w) for w in matched))
            results.append({
                "source": f"{doc.title} > {heading}",
                "text": text,
                "score": score,
            })
    results.sort(key=lambda r: r["score"], reverse=True)
    for r in results:
        del r["score"]
    return results[:limit]
