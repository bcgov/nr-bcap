"""Unit tests for EmailBacklogImportService.

All database I/O, S3 access, and ResourceBuilder calls are mocked, so
these tests run without a database or real AWS credentials.
"""

import json
from unittest.mock import MagicMock, patch

from django.test import SimpleTestCase

from bcap.services.email_submission.email_submission_import_service import (
    EmailBacklogImportService,
    _parse_date,
    _s3_key_from_url,
)
from bcap.util.aliases.email_submission import EmailSubmissionAliases as aliases

_SVC_MODULE = "bcap.services.email_submission.email_submission_import_service"


def _make_service():
    """Return a service instance with ResourceBuilder mocked out."""
    with patch(f"{_SVC_MODULE}.ResourceBuilder"):
        return EmailBacklogImportService()


# ---------------------------------------------------------------------------
# _parse_date
# ---------------------------------------------------------------------------


class ParseDateTests(SimpleTestCase):
    def test_date_only_string(self):
        self.assertEqual(_parse_date("2024-05-15"), "2024-05-15")

    def test_datetime_string_truncates_to_date(self):
        self.assertEqual(_parse_date("2024-05-15T12:30:00Z"), "2024-05-15")

    def test_empty_string_returns_none(self):
        self.assertIsNone(_parse_date(""))

    def test_none_returns_none(self):
        self.assertIsNone(_parse_date(None))


# ---------------------------------------------------------------------------
# _s3_key_from_url
# ---------------------------------------------------------------------------


class S3KeyFromUrlTests(SimpleTestCase):
    def test_strips_bucket_prefix_from_url(self):
        url = "https://s3.example.com/mybucket/test_ai_json/run/email/file.pdf"
        self.assertEqual(
            _s3_key_from_url(url, "mybucket"),
            "test_ai_json/run/email/file.pdf",
        )

    def test_url_without_bucket_prefix_strips_leading_slash(self):
        url = "https://s3.example.com/test_ai_json/run/email/file.pdf"
        self.assertEqual(
            _s3_key_from_url(url, "mybucket"),
            "test_ai_json/run/email/file.pdf",
        )

    def test_url_encoded_characters_decoded(self):
        url = "https://s3.example.com/mybucket/test_ai_json/my%20file.pdf"
        self.assertEqual(
            _s3_key_from_url(url, "mybucket"),
            "test_ai_json/my file.pdf",
        )


# ---------------------------------------------------------------------------
# _resolve_folder
# ---------------------------------------------------------------------------


class ResolveFolderTests(SimpleTestCase):
    def setUp(self):
        self.svc = _make_service()

    def test_path_with_subfolders_treated_as_run_folder(self):
        """A path that contains subfolders is a run folder; each subfolder is yielded."""
        subfolders = [
            "test_ai_json/run_1/email_a/",
            "test_ai_json/run_1/email_b/",
        ]
        with patch.object(self.svc, "_list_subfolders", return_value=iter(subfolders)):
            result = list(
                self.svc._resolve_folder(MagicMock(), "bucket", "test_ai_json/run_1")
            )

        self.assertEqual(result, subfolders)

    def test_path_without_subfolders_treated_as_email_folder(self):
        """A path with no subfolders is itself an email folder and is yielded directly."""
        with patch.object(self.svc, "_list_subfolders", return_value=iter([])):
            result = list(
                self.svc._resolve_folder(
                    MagicMock(), "bucket", "test_ai_json/run_1/email_a"
                )
            )

        self.assertEqual(result, ["test_ai_json/run_1/email_a/"])

    def test_trailing_slash_on_input_does_not_produce_double_slash(self):
        with patch.object(self.svc, "_list_subfolders", return_value=iter([])):
            result = list(
                self.svc._resolve_folder(
                    MagicMock(), "bucket", "test_ai_json/run_1/email_a/"
                )
            )
        self.assertFalse(any("//" in p for p in result))


# ---------------------------------------------------------------------------
# _populate_links
# ---------------------------------------------------------------------------


class PopulateLinksTests(SimpleTestCase):
    def setUp(self):
        self.svc = _make_service()

    def _run(self, borden="", permit="", site_pk=None, permit_pk=None, sv_pk=None):
        tile_data = {}
        with (
            patch.object(self.svc, "_find_archaeological_site", return_value=site_pk),
            patch.object(self.svc, "_find_hca_permit", return_value=permit_pk),
            patch.object(self.svc, "_find_site_visit_for_permit", return_value=sv_pk),
        ):
            self.svc._populate_links(tile_data, borden, permit)
        return tile_data

    def test_borden_number_sets_arch_site_link(self):
        tile_data = self._run(borden="HfRn-42", site_pk="site-pk")
        self.assertIn(aliases.ASSOCIATED_ARCH_SITE, tile_data)
        self.assertEqual(
            tile_data[aliases.ASSOCIATED_ARCH_SITE][0]["resourceId"], "site-pk"
        )

    def test_permit_number_sets_permit_link(self):
        tile_data = self._run(permit="2021-0269", permit_pk="permit-pk")
        self.assertIn(aliases.ASSOCIATED_PERMIT, tile_data)
        self.assertEqual(
            tile_data[aliases.ASSOCIATED_PERMIT][0]["resourceId"], "permit-pk"
        )

    def test_permit_number_also_sets_site_visit_link(self):
        tile_data = self._run(permit="2021-0269", permit_pk="permit-pk", sv_pk="sv-pk")
        self.assertIn(aliases.ASSOCIATED_SITE_VISIT_N1, tile_data)
        self.assertEqual(
            tile_data[aliases.ASSOCIATED_SITE_VISIT_N1][0]["resourceId"], "sv-pk"
        )

    def test_arch_site_not_found_does_not_set_link(self):
        tile_data = self._run(borden="HfRn-99", site_pk=None)
        self.assertNotIn(aliases.ASSOCIATED_ARCH_SITE, tile_data)

    def test_permit_not_found_does_not_set_link(self):
        tile_data = self._run(permit="2021-0000", permit_pk=None)
        self.assertNotIn(aliases.ASSOCIATED_PERMIT, tile_data)

    def test_empty_borden_skips_site_lookup(self):
        tile_data = {}
        with (
            patch.object(self.svc, "_find_archaeological_site") as mock_site,
            patch.object(self.svc, "_find_hca_permit", return_value=None),
            patch.object(self.svc, "_find_site_visit_for_permit", return_value=None),
        ):
            self.svc._populate_links(tile_data, "", "")
        mock_site.assert_not_called()

    def test_empty_permit_skips_permit_lookup(self):
        tile_data = {}
        with (
            patch.object(self.svc, "_find_archaeological_site", return_value=None),
            patch.object(self.svc, "_find_hca_permit") as mock_permit,
            patch.object(self.svc, "_find_site_visit_for_permit", return_value=None),
        ):
            self.svc._populate_links(tile_data, "", "")
        mock_permit.assert_not_called()

    def test_no_site_visit_found_does_not_set_sv_link(self):
        tile_data = self._run(permit="2021-0269", permit_pk="permit-pk", sv_pk=None)
        self.assertNotIn(aliases.ASSOCIATED_SITE_VISIT_N1, tile_data)


# ---------------------------------------------------------------------------
# _populate_form_tile_data  (fallback logic)
# ---------------------------------------------------------------------------


class PopulateFormTileDataTests(SimpleTestCase):
    def setUp(self):
        self.svc = _make_service()

    def _run(self, form_data, borden_fallback="", permit_fallback=""):
        """Call _populate_form_tile_data and return (tile_data, mock_populate_links)."""
        tile_data = {}
        form = {"data": form_data}
        with patch.object(self.svc, "_populate_links") as mock_links:
            self.svc._populate_form_tile_data(
                tile_data, form, borden_fallback, permit_fallback
            )
        return tile_data, mock_links

    def test_extracted_data_stored_as_json_string(self):
        form_data = {"site_identification": {"borden_number": "HfRn-42"}}
        tile_data, _ = self._run(form_data)
        stored = json.loads(tile_data[aliases.EXTRACTED_DATA])
        self.assertEqual(stored["site_identification"]["borden_number"], "HfRn-42")

    def test_extracted_borden_takes_precedence_over_fallback(self):
        form_data = {
            "site_identification": {"borden_number": "HfRn-extracted"},
            "site_visit_information": {},
        }
        _, mock_links = self._run(form_data, borden_fallback="HfRn-fallback")
        actual_borden = mock_links.call_args[0][1]
        self.assertEqual(actual_borden, "HfRn-extracted")

    def test_fallback_borden_used_when_absent_from_extracted_data(self):
        form_data = {"site_identification": {}, "site_visit_information": {}}
        _, mock_links = self._run(form_data, borden_fallback="HfRn-fallback")
        actual_borden = mock_links.call_args[0][1]
        self.assertEqual(actual_borden, "HfRn-fallback")

    def test_extracted_permit_takes_precedence_over_fallback(self):
        form_data = {
            "site_identification": {},
            "site_visit_information": {"permit_number": "2021-extracted"},
        }
        _, mock_links = self._run(form_data, permit_fallback="2021-fallback")
        actual_permit = mock_links.call_args[0][2]
        self.assertEqual(actual_permit, "2021-extracted")

    def test_fallback_permit_used_when_absent_from_extracted_data(self):
        form_data = {"site_identification": {}, "site_visit_information": {}}
        _, mock_links = self._run(form_data, permit_fallback="2021-fallback")
        actual_permit = mock_links.call_args[0][2]
        self.assertEqual(actual_permit, "2021-fallback")

    def test_no_fallback_passes_empty_strings_to_populate_links(self):
        form_data = {"site_identification": {}, "site_visit_information": {}}
        _, mock_links = self._run(form_data)
        actual_borden = mock_links.call_args[0][1]
        actual_permit = mock_links.call_args[0][2]
        self.assertEqual(actual_borden, "")
        self.assertEqual(actual_permit, "")
