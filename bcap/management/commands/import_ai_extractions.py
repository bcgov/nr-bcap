"""Management command: import_ai_extractions

Scans the configured S3 bucket under ``test_ai_json/`` for AI-extracted site
submission data and creates one Archaeological Site Submission resource per
email folder found.

Usage::

    python3 manage.py import_ai_extractions

Each run subfolder (``run_<timestamp>/``) may contain one or more email
subfolders.  Each email folder must contain ``extraction.json`` plus the
source ``.eml`` and any attachments.  Files other than ``extraction.json``
are attached to the submission's ``submission_documents`` node.
"""

from django.core.management.base import BaseCommand

from bcap.services.ai_extraction.site_submission_import_service import (
    AIExtractionImportService,
)


class Command(BaseCommand):
    help = (
        "Import AI-extracted site submission data from S3 and create "
        "Archaeological Site Submission resources."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--limit",
            type=int,
            default=None,
            metavar="N",
            help="Stop after processing N email folders (useful for testing).",
        )

    def handle(self, *args, **options):
        service = AIExtractionImportService()
        created = service.run(limit=options["limit"])
        if created:
            self.stdout.write(
                self.style.SUCCESS(
                    f"Created {len(created)} Archaeological Site Submission resource(s)."
                )
            )
            for pk in created:
                self.stdout.write(f"  {pk}")
        else:
            self.stdout.write("No new submissions created.")
