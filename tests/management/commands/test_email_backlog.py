"""Unit tests for the email_backlog management command.

All database, search-engine, and S3 access is mocked, so these tests
run without a real database or AWS credentials.
"""

from io import StringIO
from unittest.mock import MagicMock, patch

from django.core.management import call_command
from django.test import SimpleTestCase

_MODULE = "bcap.management.commands.email_backlog"


# ---------------------------------------------------------------------------
# delete operation
# ---------------------------------------------------------------------------


class DeleteCommandTests(SimpleTestCase):
    def _run_delete(self, resource_pks=()):
        """Run the command with the 'delete' operation and return (stdout, qs_mock, se_mock)."""
        out = StringIO()
        qs = MagicMock()
        qs.values_list.return_value = list(resource_pks)
        with (
            patch(f"{_MODULE}.ResourceInstance") as mock_ri,
            patch(f"{_MODULE}.SearchEngineFactory") as mock_sef,
        ):
            mock_ri.objects.filter.return_value = qs
            mock_se = MagicMock()
            mock_sef.return_value.create.return_value = mock_se
            call_command("email_backlog", "delete", stdout=out, no_color=True)
        return out.getvalue(), qs, mock_se

    def test_no_resources_prints_nothing_found_message(self):
        out, _, _ = self._run_delete(resource_pks=[])
        self.assertIn("No", out)

    def test_no_resources_does_not_call_db_delete(self):
        _, qs, _ = self._run_delete(resource_pks=[])
        qs.delete.assert_not_called()

    def test_resources_found_calls_db_delete(self):
        _, qs, _ = self._run_delete(resource_pks=["pk-1", "pk-2"])
        qs.delete.assert_called_once()

    def test_resources_found_calls_es_delete_twice(self):
        """ES delete must be called for both RESOURCES_INDEX and TERMS_INDEX."""
        _, _, mock_se = self._run_delete(resource_pks=["pk-1"])
        self.assertEqual(mock_se.delete.call_count, 2)

    def test_resources_found_prints_count_in_output(self):
        out, _, _ = self._run_delete(resource_pks=["pk-1", "pk-2"])
        self.assertIn("2", out)

    def test_delete_does_not_start_import(self):
        """The 'delete' operation must exit before the import service is invoked."""
        with (
            patch(f"{_MODULE}.ResourceInstance") as mock_ri,
            patch(f"{_MODULE}.SearchEngineFactory"),
            patch(f"{_MODULE}.EmailBacklogImportService") as mock_svc_cls,
        ):
            qs = MagicMock()
            qs.values_list.return_value = []
            mock_ri.objects.filter.return_value = qs
            call_command("email_backlog", "delete", stdout=StringIO())
        mock_svc_cls.assert_not_called()


# ---------------------------------------------------------------------------
# import operation
# ---------------------------------------------------------------------------


class ImportCommandTests(SimpleTestCase):
    def _run_import(self, created=(), folder=None, limit=None):
        """Run the import operation and return (stdout, service_mock, inner_call_command_mock)."""
        out = StringIO()
        with (
            patch(f"{_MODULE}.EmailBacklogImportService") as mock_svc_cls,
            patch(f"{_MODULE}.call_command") as mock_cc,
        ):
            mock_svc = MagicMock()
            mock_svc.run.return_value = list(created)
            mock_svc_cls.return_value = mock_svc

            kwargs = {"stdout": out, "no_color": True}
            if folder is not None:
                kwargs["folder"] = folder
            if limit is not None:
                kwargs["limit"] = limit
            call_command("email_backlog", "import", **kwargs)
        return out.getvalue(), mock_svc, mock_cc

    def test_no_created_resources_prints_no_new_submissions(self):
        out, _, _ = self._run_import(created=[])
        self.assertIn("No new submissions", out)

    def test_created_resources_prints_count(self):
        out, _, _ = self._run_import(created=["pk-1", "pk-2"])
        self.assertIn("2", out)

    def test_created_resource_pks_printed_individually(self):
        out, _, _ = self._run_import(created=["pk-abc"])
        self.assertIn("pk-abc", out)

    def test_es_reindex_called_after_successful_import(self):
        _, _, mock_cc = self._run_import(created=["pk-1"])
        mock_cc.assert_called_once()
        self.assertEqual(mock_cc.call_args[0][0], "es")
        self.assertEqual(mock_cc.call_args[0][1], "index_resources_by_type")

    def test_es_reindex_not_called_when_nothing_created(self):
        _, _, mock_cc = self._run_import(created=[])
        mock_cc.assert_not_called()

    def test_folder_option_forwarded_to_service(self):
        _, mock_svc, _ = self._run_import(
            created=[], folder="test_ai_json/run_2026-12-09"
        )
        mock_svc.run.assert_called_once()
        _, run_kwargs = mock_svc.run.call_args
        self.assertEqual(run_kwargs.get("folder"), "test_ai_json/run_2026-12-09")

    def test_limit_option_forwarded_to_service(self):
        _, mock_svc, _ = self._run_import(created=[], limit=5)
        _, run_kwargs = mock_svc.run.call_args
        self.assertEqual(run_kwargs.get("limit"), 5)

    def test_default_folder_is_none(self):
        _, mock_svc, _ = self._run_import(created=[])
        _, run_kwargs = mock_svc.run.call_args
        self.assertIsNone(run_kwargs.get("folder"))

    def test_default_operation_runs_import(self):
        """Calling the command with no operation defaults to 'import'."""
        out = StringIO()
        with (
            patch(f"{_MODULE}.EmailBacklogImportService") as mock_svc_cls,
            patch(f"{_MODULE}.call_command"),
        ):
            mock_svc = MagicMock()
            mock_svc.run.return_value = []
            mock_svc_cls.return_value = mock_svc
            call_command("email_backlog", stdout=out, no_color=True)
        mock_svc_cls.assert_called_once()
