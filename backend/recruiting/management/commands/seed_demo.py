from pathlib import Path

from django.core.management import call_command
from django.core.management.base import BaseCommand

from assistant.models import PolicyDocument

SAMPLE_DIR = Path(__file__).resolve().parents[4] / "sample_data"


class Command(BaseCommand):
    help = "Load everything needed for a demo: users, the messy CSV, and the hiring policy."

    def handle(self, *args, **options):
        call_command("seed_users")
        call_command("import_candidates", str(SAMPLE_DIR / "candidates_messy.csv"))
        if not PolicyDocument.objects.filter(title="Hiring Policy").exists():
            PolicyDocument.objects.create(
                title="Hiring Policy", content=(SAMPLE_DIR / "hiring_policy.md").read_text(encoding="utf-8")
            )
        self.stdout.write(self.style.SUCCESS("Demo data loaded."))
