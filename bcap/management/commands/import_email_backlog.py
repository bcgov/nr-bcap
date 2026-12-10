"""Management command: import_email_backlog

Scans the configured S3 bucket under ``test_ai_json/`` for AI-extracted site
submission data and creates one Email Submission resource per email folder found.

Usage::

    # Import everything
    python3 manage.py import_email_backlog

    # Import a single run
    python3 manage.py import_email_backlog --folder test_ai_json/run_2026-12-09T18-52-45-640Z

    # Import a single email folder
    python3 manage.py import_email_backlog --folder test_ai_json/run_2026-12-09T18-52-45-640Z/2026-11-03_151430_katie@landsong.com_...

Each run subfolder (``run_<timestamp>/``) may contain one or more email
subfolders.  Each email folder must contain ``extraction.json`` plus the
source ``.eml`` and any attachments.  Files other than ``extraction.json``
are attached to the submission's ``submission_documents`` node.

Pass ``--delete`` to remove all existing Email Submission resources from the
database without touching any S3 objects, so the import can be re-run from
scratch during testing.
"""

from arches.app.models.models import ResourceInstance
from arches.app.search.mappings import RESOURCES_INDEX, TERMS_INDEX
from arches.app.search.search_engine_factory import SearchEngineFactory

from django.core.management import call_command
from django.core.management.base import BaseCommand

from bcap.services.email_submission.email_submission_import_service import (
    EmailBacklogImportService,
)
from bcap.util.bcap_aliases import GraphIds, GraphSlugs


class Command(BaseCommand):
    help = (
        "Import AI-extracted site submission data from S3 and create "
        "Archaeological Site Submission resources. "
        "Pass --delete to wipe existing imports without touching S3."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--limit",
            type=int,
            default=None,
            metavar="N",
            help="Stop after processing N email folders (useful for testing).",
        )
        parser.add_argument(
            "--folder",
            default=None,
            metavar="S3_PATH",
            help=(
                "Restrict import to a specific S3 path. "
                "May be a run folder (e.g. test_ai_json/run_2026-12-09T18-52-45-640Z) "
                "or a single email folder within a run. "
                "Omit to scan the full test_ai_json/ tree."
            ),
        )
        parser.add_argument(
            "--delete",
            action="store_true",
            help=(
                "Delete all existing Archaeological Site Submission resources "
                "from the database. S3 objects are left untouched. "
                "Does not run the import."
            ),
        )

    def handle(self, *args, **options):
        if options["delete"]:
            self._delete_all_submissions()
            return

        service = EmailBacklogImportService()
        created = service.run(limit=options["limit"], folder=options["folder"])
        if created:
            self.stdout.write(
                self.style.SUCCESS(
                    f"Created {len(created)} Email Submission resource(s)."
                )
            )
            for pk in created:
                self.stdout.write(f"  {pk}")
            self.stdout.write("Indexing into Elasticsearch...")
            call_command(
                "es",
                "index_resources_by_type",
                resource_types=[str(GraphIds.EMAIL_SUBMISSION)],
            )
            self.stdout.write(self.style.SUCCESS("Indexing complete."))
        else:
            self.stdout.write("No new submissions created.")

    def _delete_all_submissions(self):
        """Remove every Archaeological Site Submission resource from the
        database and search index without deleting any S3 objects.

        Uses a direct QuerySet delete rather than Resource.delete() so that
        Arches's post-delete signal (which would remove the attached S3 files)
        is never triggered.
        """
        submissions = ResourceInstance.objects.filter(
            graph__slug=GraphSlugs.EMAIL_SUBMISSION
        )
        ids = [str(pk) for pk in submissions.values_list("pk", flat=True)]
        if not ids:
            self.stdout.write("No Archaeological Site Submission resources found.")
            return

        se = SearchEngineFactory().create()
        se.delete(
            index=RESOURCES_INDEX,
            query={"query": {"ids": {"values": ids}}},
            refresh=True,
        )
        se.delete(
            index=TERMS_INDEX,
            query={"query": {"terms": {"resourceinstanceid": ids}}},
            refresh=True,
        )

        submissions.delete()

        self.stdout.write(
            self.style.SUCCESS(
                f"Deleted {len(ids)} Email Submission resource(s) "
                "(S3 objects untouched)."
            )
        )
