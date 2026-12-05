"""
Import a messy candidate CSV: clean each row (see cleaning.py), merge duplicates,
then save. Returns a report so the recruiter can see exactly what happened.
"""
import csv
import io

from django.db import transaction

from . import cleaning
from .models import Candidate, Job

# Fields copied onto the Candidate model as-is after cleaning.
SIMPLE_FIELDS = ["name", "email", "phone", "years_experience", "notice_period_days",
                 "location", "skills", "source", "applied_on"]


def clean_row(raw, row_number, report):
    """Turn one raw CSV dict into a clean dict, or None if the row must be skipped."""

    def warn(field, value, message):
        report["warnings"].append({"row": row_number, "field": field, "value": value, "message": message})

    # Rule 2: completely empty rows are ignored.
    if not any((v or "").strip() for v in raw.values()):
        report["skipped"].append({"row": row_number, "reason": "empty row"})
        return None

    row = {"name": cleaning.clean_name(raw.get("name"))}
    if not row["name"]:
        report["skipped"].append({"row": row_number, "reason": "no name"})
        return None

    email = cleaning.clean_email(raw.get("email"))
    if email is None:
        warn("email", raw.get("email"), "not a valid email, left empty")
        email = ""
    if cleaning.is_test_row(email):
        report["skipped"].append({"row": row_number, "reason": f"test data ({email})"})
        return None
    row["email"] = email

    # Each rule returns "" for blank input and None for "couldn't understand it".
    for field, rule in [
        ("phone", cleaning.clean_phone),
        ("years_experience", cleaning.clean_years),
        ("notice_period_days", cleaning.clean_notice_days),
        ("applied_on", cleaning.clean_date),
    ]:
        value = rule(raw.get(field))
        if value is None:
            warn(field, raw.get(field), "could not understand value, left empty")
        row[field] = None if value in ("", None) else value
    row["phone"] = row["phone"] or ""

    row["location"] = cleaning.clean_location(raw.get("location"))
    row["skills"] = cleaning.clean_skills(raw.get("skills"))
    row["source"] = cleaning.collapse_spaces(raw.get("source"))
    row["job"] = cleaning.clean_job_title(raw.get("job"))

    stage, recognised = cleaning.clean_stage(raw.get("stage"))
    row["stage"] = stage
    row["notes"] = ""
    if not recognised:
        warn("stage", raw.get("stage"), "unknown stage, set to 'applied'")
        row["notes"] = f"Imported with unknown stage: '{cleaning.collapse_spaces(raw.get('stage'))}'"
    return row


def merge_into(first, later):
    """Rule 14: a duplicate row fills gaps in the first one; skills are combined."""
    for key, value in later.items():
        if key == "skills":
            first["skills"] = cleaning.merge_skills(first["skills"], value)
        elif first.get(key) in ("", None) and value not in ("", None):
            first[key] = value


def duplicate_key(row):
    # Same person = same email, or (when no email) same name + phone.
    return row["email"] or f"{row['name'].lower()}|{row['phone']}"


def import_candidates_csv(file_text):
    report = {"rows_read": 0, "created": 0, "updated": 0, "duplicates_merged": 0,
              "skipped": [], "warnings": []}

    reader = csv.DictReader(io.StringIO(file_text))
    # Rule 1: rename messy headers to our field names; unknown columns are ignored.
    columns = {h: cleaning.clean_header(h) for h in (reader.fieldnames or [])}

    unique_rows = {}
    for row_number, raw_row in enumerate(reader, start=2):  # row 1 is the header
        report["rows_read"] += 1
        raw = {columns[h]: v for h, v in raw_row.items() if h in columns and columns[h]}
        row = clean_row(raw, row_number, report)
        if row is None:
            continue
        key = duplicate_key(row)
        if key in unique_rows:
            merge_into(unique_rows[key], row)
            report["duplicates_merged"] += 1
        else:
            unique_rows[key] = row

    with transaction.atomic():
        for row in unique_rows.values():
            _save(row, report)
    return report


def _save(row, report):
    job = None
    if row["job"]:
        job = Job.objects.filter(title__iexact=row["job"]).first() or Job.objects.create(title=row["job"])

    existing = None
    if row["email"]:
        existing = Candidate.objects.filter(email__iexact=row["email"]).first()
    else:
        existing = Candidate.objects.filter(name__iexact=row["name"], phone=row["phone"]).first()

    if existing:
        # Re-importing fills in new information but never moves the stage:
        # stage changes happen in the app, where they are logged.
        for field in SIMPLE_FIELDS:
            if row[field] not in ("", None):
                setattr(existing, field, row[field])
        if job:
            existing.job = job
        existing.save()
        report["updated"] += 1
    else:
        Candidate.objects.create(job=job, stage=row["stage"], notes=row["notes"],
                                 **{f: row[f] for f in SIMPLE_FIELDS})
        report["created"] += 1
