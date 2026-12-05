from pathlib import Path

from django.core.management import call_command
from django.core.management.base import BaseCommand

from assistant.models import PolicyDocument
from recruiting.models import Job

SAMPLE_DIR = Path(__file__).resolve().parents[4] / "sample_data"

# Demo details for the jobs the CSV creates (the CSV only has job titles).
JOB_DETAILS = {
    "Backend Developer": ("Engineering", "Bangalore", "Build and run our Django APIs. Python, SQL and some cloud experience."),
    "Frontend Engineer": ("Engineering", "Pune", "Craft fast, friendly React screens for recruiters."),
    "Senior Frontend Engineer": ("Engineering", "Hyderabad", "Lead frontend architecture and mentor the team. 5+ years with React."),
    "Data Analyst": ("Analytics", "Mumbai", "Turn hiring data into dashboards and insights. SQL and PowerBI or Tableau."),
    "DevOps Engineer": ("Platform", "Bangalore", "Own CI/CD, AWS and Kubernetes. Keep everything fast and reliable."),
    "QA Engineer": ("Engineering", "Chennai", "Automate tests with Selenium or Cypress and guard release quality."),
    "Product Designer": ("Design", "Bangalore", "Design simple, delightful recruiter workflows in Figma."),
    "ML Engineer": ("AI", "Remote", "Build ranking and matching models that help recruiters find the right people."),
}


class Command(BaseCommand):
    help = "Load everything needed for a demo: users, the messy CSV, and the hiring policy."

    def handle(self, *args, **options):
        call_command("seed_users")
        call_command("import_candidates", str(SAMPLE_DIR / "candidates_messy.csv"))
        if not PolicyDocument.objects.filter(title="Hiring Policy").exists():
            PolicyDocument.objects.create(
                title="Hiring Policy", content=(SAMPLE_DIR / "hiring_policy.md").read_text(encoding="utf-8")
            )
        for title, (department, location, description) in JOB_DETAILS.items():
            Job.objects.filter(title=title, description="").update(
                department=department, location=location, description=description
            )
        self.stdout.write(self.style.SUCCESS("Demo data loaded."))
