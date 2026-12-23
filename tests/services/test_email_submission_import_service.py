"""Unit tests for EmailBacklogImportService.

All database I/O, S3 access, and ResourceBuilder calls are mocked, so
these tests run without a database or real AWS credentials.
"""

import json
from unittest.mock import MagicMock, patch

from django.test import SimpleTestCase, override_settings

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

    def _run(self, borden="", permit="", site_pk=None, permit_pk=None):
        tile_data = {}
        with (
            patch.object(self.svc, "_find_archaeological_site", return_value=site_pk),
            patch.object(self.svc, "_find_hca_permit", return_value=permit_pk),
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
        ):
            self.svc._populate_links(tile_data, "", "")
        mock_site.assert_not_called()

    def test_empty_permit_skips_permit_lookup(self):
        tile_data = {}
        with (
            patch.object(self.svc, "_find_archaeological_site", return_value=None),
            patch.object(self.svc, "_find_hca_permit") as mock_permit,
        ):
            self.svc._populate_links(tile_data, "", "")
        mock_permit.assert_not_called()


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


# ---------------------------------------------------------------------------
# _parse_date  (exception path)
# ---------------------------------------------------------------------------


class ParseDateExceptionTests(SimpleTestCase):
    def test_non_sliceable_truthy_input_returns_none(self):
        """An int is truthy but not sliceable; the except branch returns None."""
        self.assertIsNone(_parse_date(123))


# ---------------------------------------------------------------------------
# _s3_client
# ---------------------------------------------------------------------------


class S3ClientTests(SimpleTestCase):
    def setUp(self):
        self.svc = _make_service()

    def test_client_created_lazily_and_cached(self):
        mock_client = MagicMock()
        with patch(f"{_SVC_MODULE}.boto3") as mock_boto3:
            mock_boto3.client.return_value = mock_client
            first = self.svc._s3_client()
            second = self.svc._s3_client()
        self.assertIs(first, mock_client)
        self.assertIs(first, second)
        mock_boto3.client.assert_called_once()


# ---------------------------------------------------------------------------
# _list_subfolders
# ---------------------------------------------------------------------------


class ListSubfoldersTests(SimpleTestCase):
    def setUp(self):
        self.svc = _make_service()

    def _make_s3(self, pages):
        s3 = MagicMock()
        paginator = MagicMock()
        s3.get_paginator.return_value = paginator
        paginator.paginate.return_value = pages
        return s3

    def test_yields_all_common_prefix_strings_across_pages(self):
        s3 = self._make_s3(
            [
                {"CommonPrefixes": [{"Prefix": "run_1/"}, {"Prefix": "run_2/"}]},
                {"CommonPrefixes": [{"Prefix": "run_3/"}]},
            ]
        )
        result = list(self.svc._list_subfolders(s3, "bucket", "root/"))
        self.assertEqual(result, ["run_1/", "run_2/", "run_3/"])

    def test_handles_page_without_common_prefixes_key(self):
        s3 = self._make_s3([{}])
        result = list(self.svc._list_subfolders(s3, "bucket", "root/"))
        self.assertEqual(result, [])


# ---------------------------------------------------------------------------
# _list_objects
# ---------------------------------------------------------------------------


class ListObjectsTests(SimpleTestCase):
    def setUp(self):
        self.svc = _make_service()

    def test_yields_key_and_size_tuples(self):
        s3 = MagicMock()
        paginator = MagicMock()
        s3.get_paginator.return_value = paginator
        paginator.paginate.return_value = [
            {"Contents": [{"Key": "file.pdf", "Size": 1024}, {"Key": "file.eml"}]},
        ]
        result = list(self.svc._list_objects(s3, "bucket", "prefix/"))
        self.assertEqual(result, [("file.pdf", 1024), ("file.eml", 0)])

    def test_defaults_size_to_zero_when_absent(self):
        s3 = MagicMock()
        paginator = MagicMock()
        s3.get_paginator.return_value = paginator
        paginator.paginate.return_value = [{"Contents": [{"Key": "file.txt"}]}]
        result = list(self.svc._list_objects(s3, "bucket", "prefix/"))
        self.assertEqual(result[0][1], 0)

    def test_handles_page_without_contents_key(self):
        s3 = MagicMock()
        paginator = MagicMock()
        s3.get_paginator.return_value = paginator
        paginator.paginate.return_value = [{}]
        result = list(self.svc._list_objects(s3, "bucket", "prefix/"))
        self.assertEqual(result, [])


# ---------------------------------------------------------------------------
# _read_json
# ---------------------------------------------------------------------------


class ReadJsonTests(SimpleTestCase):
    def setUp(self):
        self.svc = _make_service()

    def test_returns_parsed_object_on_success(self):
        s3 = MagicMock()
        s3.get_object.return_value = {
            "Body": MagicMock(read=MagicMock(return_value=b'{"a": 1}'))
        }
        result = self.svc._read_json(s3, "bucket", "some/key.json")
        self.assertEqual(result, {"a": 1})

    def test_returns_none_when_key_absent(self):
        class NoSuchKey(Exception):
            pass

        s3 = MagicMock()
        s3.exceptions.NoSuchKey = NoSuchKey
        s3.get_object.side_effect = NoSuchKey("not found")
        result = self.svc._read_json(s3, "bucket", "missing.json")
        self.assertIsNone(result)

    def test_returns_none_on_unexpected_error(self):
        class NoSuchKey(Exception):
            pass

        s3 = MagicMock()
        s3.exceptions.NoSuchKey = NoSuchKey
        s3.get_object.side_effect = RuntimeError("boom")
        result = self.svc._read_json(s3, "bucket", "bad.json")
        self.assertIsNone(result)


# ---------------------------------------------------------------------------
# _all_email_prefixes
# ---------------------------------------------------------------------------


class AllEmailPrefixesTests(SimpleTestCase):
    def setUp(self):
        self.svc = _make_service()

    def test_yields_subfolders_of_every_run(self):
        def mock_list(s3, bucket, prefix):
            if prefix == "test_ai_json/":
                return iter(["run_1/", "run_2/"])
            if prefix == "run_1/":
                return iter(["run_1/email_a/", "run_1/email_b/"])
            if prefix == "run_2/":
                return iter(["run_2/email_c/"])
            return iter([])

        with patch.object(self.svc, "_list_subfolders", side_effect=mock_list):
            result = list(self.svc._all_email_prefixes(MagicMock(), "bucket"))

        self.assertEqual(
            result,
            ["run_1/email_a/", "run_1/email_b/", "run_2/email_c/"],
        )


# ---------------------------------------------------------------------------
# run
# ---------------------------------------------------------------------------


class RunTests(SimpleTestCase):
    def setUp(self):
        self.svc = _make_service()

    @override_settings(AWS_STORAGE_BUCKET_NAME="test-bucket")
    def test_uses_resolve_folder_when_folder_provided(self):
        with (
            patch.object(self.svc, "_s3_client", return_value=MagicMock()),
            patch.object(
                self.svc, "_resolve_folder", return_value=iter([])
            ) as mock_resolve,
            patch.object(self.svc, "_all_email_prefixes") as mock_all,
        ):
            self.svc.run(folder="some/folder")
        mock_resolve.assert_called_once()
        mock_all.assert_not_called()

    @override_settings(AWS_STORAGE_BUCKET_NAME="test-bucket")
    def test_uses_all_email_prefixes_when_no_folder(self):
        with (
            patch.object(self.svc, "_s3_client", return_value=MagicMock()),
            patch.object(
                self.svc, "_all_email_prefixes", return_value=iter([])
            ) as mock_all,
            patch.object(self.svc, "_resolve_folder") as mock_resolve,
        ):
            self.svc.run()
        mock_all.assert_called_once()
        mock_resolve.assert_not_called()

    @override_settings(AWS_STORAGE_BUCKET_NAME="test-bucket")
    def test_returns_pks_of_created_resources_skipping_none(self):
        with (
            patch.object(self.svc, "_s3_client", return_value=MagicMock()),
            patch.object(
                self.svc,
                "_all_email_prefixes",
                return_value=iter(["p1/", "p2/"]),
            ),
            patch.object(
                self.svc,
                "_process_email_folder",
                side_effect=["pk-1", None],
            ),
        ):
            result = self.svc.run()
        self.assertEqual(result, ["pk-1"])

    @override_settings(AWS_STORAGE_BUCKET_NAME="test-bucket")
    def test_limit_stops_processing_once_reached(self):
        with (
            patch.object(self.svc, "_s3_client", return_value=MagicMock()),
            patch.object(
                self.svc,
                "_all_email_prefixes",
                return_value=iter(["p1/", "p2/", "p3/"]),
            ),
            patch.object(
                self.svc, "_process_email_folder", return_value="pk"
            ) as mock_process,
        ):
            result = self.svc.run(limit=2)
        self.assertEqual(len(result), 2)
        self.assertEqual(mock_process.call_count, 2)


# ---------------------------------------------------------------------------
# _process_email_folder
# ---------------------------------------------------------------------------


class ProcessEmailFolderTests(SimpleTestCase):
    def setUp(self):
        self.svc = _make_service()

    def test_returns_none_when_extraction_json_absent(self):
        with patch.object(self.svc, "_read_json", return_value=None):
            result = self.svc._process_email_folder(MagicMock(), "bucket", "prefix/")
        self.assertIsNone(result)

    def test_eml_files_separated_from_non_eml_attachments(self):
        extraction = {
            "emailMetadata": {},
            "forms": [],
            "attachmentFileNames": [],
        }
        objects = [
            ("prefix/extraction.json", 0),
            ("prefix/email.eml", 200),
            ("prefix/doc.pdf", 300),
        ]
        with (
            patch.object(self.svc, "_read_json", return_value=extraction),
            patch.object(self.svc, "_list_objects", return_value=iter(objects)),
            patch.object(
                self.svc, "_create_submission", return_value="pk-1"
            ) as mock_create,
        ):
            result = self.svc._process_email_folder(MagicMock(), "bucket", "prefix/")

        self.assertEqual(result, "pk-1")
        args = mock_create.call_args[0]
        s3_size_by_key, eml_keys = args[3], args[4]
        self.assertIn("prefix/doc.pdf", s3_size_by_key)
        self.assertNotIn("prefix/email.eml", s3_size_by_key)
        self.assertEqual(eml_keys, [("prefix/email.eml", 200)])

    def test_raises_when_create_submission_fails(self):
        extraction = {
            "emailMetadata": {},
            "forms": [],
            "attachmentFileNames": [],
        }
        with (
            patch.object(self.svc, "_read_json", return_value=extraction),
            patch.object(self.svc, "_list_objects", return_value=iter([])),
            patch.object(
                self.svc,
                "_create_submission",
                side_effect=RuntimeError("fail"),
            ),
        ):
            with self.assertRaises(RuntimeError):
                self.svc._process_email_folder(MagicMock(), "bucket", "prefix/")
