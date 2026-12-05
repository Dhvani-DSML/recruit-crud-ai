import json

from django.core.management.base import BaseCommand

from recruiting.importer import import_candidates_csv


class Command(BaseCommand):
    help = "Clean and import a messy candidate CSV file."

    def add_arguments(self, parser):
        parser.add_argument("csv_path")

    def handle(self, *args, **options):
        with open(options["csv_path"], encoding="utf-8-sig") as f:
            report = import_candidates_csv(f.read())
        self.stdout.write(json.dumps(report, indent=2, default=str))
