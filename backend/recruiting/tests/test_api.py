from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient

from recruiting.models import Candidate, Job, StageChange

from .helpers import client_for, make_user


class ApiPermissionTests(TestCase):
    def setUp(self):
        self.recruiter = make_user("rec", "recruiter")
        self.manager = make_user("man", "hiring_manager")
        self.viewer = make_user("view", "viewer")
        self.job = Job.objects.create(title="Backend Developer")
        self.candidate = Candidate.objects.create(name="Priya", job=self.job)

    def test_must_be_logged_in(self):
        self.assertEqual(APIClient().get("/api/candidates/").status_code, 401)

    def test_login_returns_token_and_role(self):
        res = APIClient().post("/api/login/", {"username": "man", "password": "pw"})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["role"], "hiring_manager")
        self.assertIn("token", res.data)

    def test_everyone_can_read(self):
        for user in [self.recruiter, self.manager, self.viewer]:
            self.assertEqual(client_for(user).get("/api/candidates/").status_code, 200)

    def test_only_recruiter_creates_candidates(self):
        data = {"name": "New Person", "job": self.job.id}
        self.assertEqual(client_for(self.viewer).post("/api/candidates/", data).status_code, 403)
        self.assertEqual(client_for(self.manager).post("/api/candidates/", data).status_code, 403)
        self.assertEqual(client_for(self.recruiter).post("/api/candidates/", data).status_code, 201)

    def test_only_recruiter_posts_jobs(self):
        job = {"title": "ML Engineer", "location": "Pune", "description": "Build ranking models."}
        self.assertEqual(client_for(self.manager).post("/api/jobs/", job).status_code, 403)
        res = client_for(self.recruiter).post("/api/jobs/", job)
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data["description"], "Build ranking models.")

    def test_stage_cannot_be_changed_by_plain_update(self):
        url = f"/api/candidates/{self.candidate.id}/"
        client_for(self.recruiter).patch(url, {"stage": "hired"})
        self.candidate.refresh_from_db()
        self.assertEqual(self.candidate.stage, "applied")

    def test_manager_can_move_stage_and_it_is_logged(self):
        url = f"/api/candidates/{self.candidate.id}/move/"
        res = client_for(self.manager).post(url, {"stage": "interview"})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["stage"], "interview")
        change = StageChange.objects.get()
        self.assertEqual((change.from_stage, change.to_stage, change.changed_by), ("applied", "interview", self.manager))

    def test_viewer_cannot_move_stage(self):
        url = f"/api/candidates/{self.candidate.id}/move/"
        self.assertEqual(client_for(self.viewer).post(url, {"stage": "hired"}).status_code, 403)

    def test_invalid_stage_rejected(self):
        url = f"/api/candidates/{self.candidate.id}/move/"
        self.assertEqual(client_for(self.recruiter).post(url, {"stage": "party"}).status_code, 400)

    def test_filter_by_stage(self):
        Candidate.objects.create(name="Other", stage="offer")
        res = client_for(self.viewer).get("/api/candidates/?stage=offer")
        self.assertEqual([c["name"] for c in res.data], ["Other"])

    def test_csv_upload_only_for_recruiter(self):
        def upload(user):
            f = SimpleUploadedFile("c.csv", b"Full Name,E-mail\n ravi kumar ,RAVI@GMAIL.COM\n")
            return client_for(user).post("/api/import-csv/", {"file": f}, format="multipart")

        self.assertEqual(upload(self.manager).status_code, 403)
        res = upload(self.recruiter)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["created"], 1)
        self.assertTrue(Candidate.objects.filter(name="Ravi Kumar", email="ravi@gmail.com").exists())
