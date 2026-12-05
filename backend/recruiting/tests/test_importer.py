from pathlib import Path

from django.test import TestCase

from recruiting.importer import import_candidates_csv
from recruiting.models import Candidate, Job

SAMPLE = Path(__file__).resolve().parents[3] / "sample_data" / "candidates_messy.csv"


class ImporterTests(TestCase):
    def test_sample_file_imports_cleanly(self):
        report = import_candidates_csv(SAMPLE.read_text(encoding="utf-8"))

        self.assertEqual(report["rows_read"], 74)
        self.assertEqual(report["duplicates_merged"], 5)
        self.assertEqual(report["created"], 65)
        self.assertEqual(len(report["skipped"]), 4)
        reasons = [s["reason"] for s in report["skipped"]]
        self.assertIn("empty row", reasons)
        self.assertTrue(any("test data" in r for r in reasons))

        # "backend dev" and "Backend developer " were merged into one job.
        self.assertEqual(Job.objects.filter(title="Backend Developer").count(), 1)

        # Duplicate Priya rows merged; her skills from both rows are kept.
        priya = Candidate.objects.get(email="priya.sharma@gmail.com")
        self.assertEqual(priya.skills, "Python, Django, SQL, AWS")
        self.assertEqual(priya.phone, "9876543210")

        # Same name, different email = different people (rows 74 and 75).
        self.assertEqual(Candidate.objects.filter(name="Priya Sharma").count(), 2)
        self.assertEqual(Candidate.objects.filter(name="Rahul Verma").count(), 2)

        # Unknown stage kept in notes.
        rohan = Candidate.objects.get(name="Rohan Das")
        self.assertEqual(rohan.stage, "applied")
        self.assertIn("on hold", rohan.notes)

    def test_reimport_updates_but_does_not_move_stage(self):
        text = SAMPLE.read_text(encoding="utf-8")
        import_candidates_csv(text)
        priya = Candidate.objects.get(email="priya.sharma@gmail.com")
        priya.stage = "offer"
        priya.save()

        report = import_candidates_csv(text)

        self.assertEqual(report["created"], 0)
        self.assertEqual(report["updated"], 65)
        priya.refresh_from_db()
        self.assertEqual(priya.stage, "offer")

    def test_row_without_name_is_skipped(self):
        report = import_candidates_csv("Name,Email\n,someone@gmail.com\n")
        self.assertEqual(report["skipped"][0]["reason"], "no name")
        self.assertEqual(Candidate.objects.count(), 0)

    def test_same_name_different_people_are_kept_apart(self):
        text = ("Name,Email,Phone\n"
                "Rahul Sharma,rahul.a@gmail.com,9876500001\n"
                "Rahul Sharma,rahul.b@gmail.com,9876500002\n"
                "Amit Roy,,9876500003\n"
                "Amit Roy,,9876500004\n")
        report = import_candidates_csv(text)
        self.assertEqual(report["created"], 4)
        self.assertEqual(report["duplicates_merged"], 0)
