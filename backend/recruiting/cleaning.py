"""
Cleaning rules for the messy candidate CSV.

Every rule is a small pure function (text in, clean value out) so it is easy
to read and easy to test. Rules never guess silently: when a value cannot be
understood it becomes empty and the caller records a warning.

The numbered rules match the "Cleaning rules" section of the README.
"""
import re
from datetime import datetime

# Rule 1: messy header names -> our field names.
HEADER_ALIASES = {
    "name": "name", "full name": "name", "candidate": "name", "candidate name": "name",
    "email": "email", "e-mail": "email", "email id": "email", "mail": "email",
    "phone": "phone", "phone no.": "phone", "phone no": "phone", "mobile": "phone", "contact": "phone",
    "applied for": "job", "job": "job", "role": "job", "position": "job",
    "stage": "stage", "status": "stage",
    "exp (yrs)": "years_experience", "experience": "years_experience", "exp": "years_experience",
    "notice period": "notice_period_days", "notice": "notice_period_days",
    "location": "location", "city": "location",
    "skills": "skills",
    "source": "source",
    "applied date": "applied_on", "applied on": "applied_on", "date": "applied_on",
}


def clean_header(header):
    key = " ".join(header.strip().lower().split())
    return HEADER_ALIASES.get(key)  # None = column we don't use


def collapse_spaces(text):
    return " ".join((text or "").split())


# Rule 3: names are trimmed and Title Cased ("  priya sharma " -> "Priya Sharma").
def clean_name(value):
    return collapse_spaces(value).title()


# Rule 4: emails are trimmed and lower-cased; anything that doesn't look like
# name@domain.tld is dropped (returns None) so we never store a broken address.
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[a-z]{2,}$")


def clean_email(value):
    email = (value or "").strip().lower()
    if not email:
        return ""
    return email if EMAIL_RE.match(email) else None


# Rule 5: phones keep digits only, drop the +91 / 0 prefix, and must end up as
# 10 digits (Indian mobile). Placeholders like 0000000000 are rejected.
def clean_phone(value):
    digits = re.sub(r"\D", "", value or "")
    if not digits:
        return ""
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    if len(digits) != 10 or len(set(digits)) == 1:
        return None
    return digits


# Rule 6: job titles: expand common abbreviations, then Title Case,
# so "backend dev" and "Backend Developer " become the same job.
TITLE_ABBREVIATIONS = {"sr": "senior", "sr.": "senior", "jr": "junior", "jr.": "junior",
                       "dev": "developer", "eng": "engineer", "engg": "engineer"}


# Words that should keep their usual capitalisation instead of Title Case.
SPECIAL_CASE_WORDS = {"qa": "QA", "devops": "DevOps", "ui": "UI", "ux": "UX", "ml": "ML", "ai": "AI"}


def clean_job_title(value):
    words = collapse_spaces(value).lower().split()
    words = [TITLE_ABBREVIATIONS.get(w, w) for w in words]
    return " ".join(SPECIAL_CASE_WORDS.get(w, w.capitalize()) for w in words)


# Rule 7: stages: map the many spellings to our pipeline stages.
# Unknown values (e.g. "on hold") go to "applied" and the original is kept in notes.
STAGE_ALIASES = {
    "applied": "applied", "new": "applied",
    "screening": "screening", "screen": "screening", "phone screen": "screening",
    "interview": "interview", "interviewing": "interview",
    "offer": "offer", "offer extended": "offer", "offered": "offer",
    "hired": "hired", "joined": "hired",
    "rejected": "rejected", "declined": "rejected", "withdrawn": "rejected",
}


def clean_stage(value):
    """Returns (stage, recognised?)."""
    key = collapse_spaces(value).lower()
    if not key:
        return "applied", True
    if key in STAGE_ALIASES:
        return STAGE_ALIASES[key], True
    return "applied", False


# Rule 8: experience: take the first number ("3 yrs", "3+", "6 years"),
# or a number word ("two"). "Fresher" means 0 years. Anything else is unknown.
NUMBER_WORDS = {"zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
                "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10}


def clean_years(value):
    text = collapse_spaces(value).lower()
    if not text:
        return ""
    if "fresher" in text:
        return 0.0
    match = re.search(r"\d+(\.\d+)?", text)
    if match:
        return float(match.group())
    for word, number in NUMBER_WORDS.items():
        if re.search(rf"\b{word}\b", text):
            return float(number)
    return None


# Rule 9: notice period -> whole days. "Immediate" = 0, weeks x 7, months x 30,
# a bare number means days. "N/A" or blank = unknown.
def clean_notice_days(value):
    text = collapse_spaces(value).lower()
    if not text or text in {"n/a", "na", "-", "unknown"}:
        return ""
    if "immediate" in text:
        return 0
    match = re.search(r"\d+", text)
    number = int(match.group()) if match else None
    if number is None:
        for word, n in NUMBER_WORDS.items():
            if re.search(rf"\b{word}\b", text):
                number = n
                break
    if number is None:
        return None
    if "week" in text:
        return number * 7
    if "month" in text:
        return number * 30
    return number


# Rule 10: skills: split on commas or semicolons, trim, drop duplicates
# (case-insensitive), and join with ", ".
def clean_skills(value):
    seen, result = set(), []
    for part in re.split(r"[,;]", value or ""):
        skill = collapse_spaces(part)
        if skill and skill.lower() not in seen:
            seen.add(skill.lower())
            result.append(skill)
    return ", ".join(result)


def merge_skills(a, b):
    return clean_skills(f"{a},{b}")


# Rule 11: locations: Title Case and one name per city.
LOCATION_ALIASES = {"bengaluru": "Bangalore", "bombay": "Mumbai", "gurgaon": "Gurugram",
                    "new delhi": "Delhi", "calcutta": "Kolkata", "madras": "Chennai"}


def clean_location(value):
    text = collapse_spaces(value)
    return LOCATION_ALIASES.get(text.lower(), text.title())


# Rule 12: dates: accept the formats we saw in the file. Slashed and dashed
# day-first dates (03/11/2026) are read as DD/MM/YYYY, the Indian convention.
DATE_FORMATS = ["%Y-%m-%d", "%Y/%m/%d", "%d/%m/%Y", "%d-%m-%Y", "%d.%m.%Y", "%b %d %Y", "%d %b %Y"]


def clean_date(value):
    text = collapse_spaces(value)
    if not text:
        return ""
    for fmt in DATE_FORMATS:
        try:
            return datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    return None


# Rule 13: obvious test rows (test/example email domains) are skipped.
TEST_EMAIL_DOMAINS = {"test.com", "example.com"}


def is_test_row(email):
    return bool(email) and email.split("@")[-1] in TEST_EMAIL_DOMAINS
