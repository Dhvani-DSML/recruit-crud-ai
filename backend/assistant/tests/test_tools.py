from django.test import TestCase

from assistant.models import PolicyDocument, ProposedAction
from assistant.search import search_documents
from assistant.tools import collect_sources, run_tool
from recruiting.models import Candidate, Job
from recruiting.tests.helpers import make_user

POLICY = """# Hiring Policy

## Offers
An offer is valid for 7 days from the date it is sent.

## Referrals
Employees who refer a hired candidate receive a referral bonus of Rs 25,000.
"""


class ToolTests(TestCase):
    def setUp(self):
        self.recruiter = make_user("rec", "recruiter")
        self.viewer = make_user("view", "viewer")
        job = Job.objects.create(title="Backend Developer")
        self.priya = Candidate.objects.create(name="Priya", job=job, notice_period_days=30, skills="Python")
        self.kavya = Candidate.objects.create(name="Kavya", job=job, notice_period_days=0, skills="Node")
        Candidate.objects.create(name="Rohan", notice_period_days=90)
        PolicyDocument.objects.create(title="Hiring Policy", content=POLICY)

    def test_who_can_join_soon_sorted_by_notice(self):
        result = run_tool(self.viewer, "search_candidates", {"max_notice_days": 30})
        self.assertEqual([c["name"] for c in result["candidates"]], ["Kavya", "Priya"])

    def test_results_carry_sources(self):
        result = run_tool(self.viewer, "search_candidates", {"skill": "python"})
        self.assertEqual(collect_sources(result), [f"Candidate #{self.priya.id} Priya (database)"])

    def test_list_jobs_counts_by_stage(self):
        job = run_tool(self.viewer, "list_jobs", {})["jobs"][0]
        self.assertEqual(job["candidates_by_stage"]["applied"], 2)

    def test_policy_search_finds_section(self):
        results = search_documents("how long is an offer valid")
        self.assertEqual(results[0]["source"], "Hiring Policy > Offers")

    def test_broad_question_about_the_whole_policy(self):
        sources = [r["source"] for r in search_documents("What is the hiring policy?")]
        self.assertEqual(sorted(sources), ["Hiring Policy > Offers", "Hiring Policy > Referrals"])

    def test_policy_search_returns_nothing_for_unrelated_question(self):
        self.assertEqual(search_documents("office dress code"), [])

    def test_unknown_tool_and_bad_arguments_are_errors_not_crashes(self):
        self.assertIn("error", run_tool(self.viewer, "drop_database", {}))
        self.assertIn("error", run_tool(self.viewer, "get_candidate", {"wrong": 1}))

    def test_proposal_does_not_change_data(self):
        result = run_tool(self.recruiter, "propose_stage_change",
                          {"candidate_id": self.priya.id, "new_stage": "interview"})
        self.assertIn("proposal_id", result)
        self.priya.refresh_from_db()
        self.assertEqual(self.priya.stage, "applied")
        self.assertEqual(ProposedAction.objects.get().status, "pending")

    def test_same_name_candidates_are_told_apart_by_id(self):
        twin = Candidate.objects.create(name="Priya", notice_period_days=60)
        found = run_tool(self.viewer, "search_candidates", {"name": "Priya"})["candidates"]
        self.assertEqual({c["id"] for c in found}, {self.priya.id, twin.id})
        result = run_tool(self.recruiter, "propose_stage_change", {"candidate_id": twin.id, "new_stage": "offer"})
        self.assertIn(f"#{twin.id}", result["summary"])
        self.assertEqual(ProposedAction.objects.get().candidate, twin)

    def test_viewer_cannot_even_propose(self):
        result = run_tool(self.viewer, "propose_stage_change",
                          {"candidate_id": self.priya.id, "new_stage": "hired"})
        self.assertIn("not allowed", result["error"])
        self.assertEqual(ProposedAction.objects.count(), 0)
