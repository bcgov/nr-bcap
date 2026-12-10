"""Import email backlog data from S3 and create Email Submission resources.

Scans S3 under ``test_ai_json/<run>/<email>/`` and creates one
Email Submission resource per email folder. For each folder:

  - ``extraction.json``  — parsed to populate the resource fields
  - ``*.eml`` + attachments — each becomes one ``email_attachment`` tile

For each extraction the service:

  1. Creates a new Email Submission resource.
  2. Populates ``email_metadata`` (sender, date, subject, recipients).
  3. Creates one ``email_attachment`` tile per file (including the ``.eml``).
  4. For site-update-form attachments: stores the extracted JSON and links
     to an Archaeological Site (borden_number), HCA Permit (permit_number),
     and Site Visit (via permit) when found.  Values from extracted_data take
     precedence; the attachment-level bordenNumber/permitNumber are used as
     fallbacks when the extracted fields are absent.
  5. For non-site-update-form attachments: links to an Archaeological Site and
     HCA Permit using the attachment-level bordenNumber/permitNumber when
     present.
  6. Attaches each file to its tile post-save to bypass the arches
     file-upload pipeline.
"""

import json
import logging
import mimetypes
import time
import uuid
from functools import lru_cache
from pathlib import PurePosixPath
from urllib.parse import unquote, urlparse

import boto3
from django.conf import settings

from arches.app.models.models import File as FileModel, Node, TileModel

from bcap.builders.resource_builder import ResourceBuilder
from bcap.util.aliases.archaeological_site import (
    ArchaeologicalSiteAliases as arch_site_aliases,
)
from bcap.util.aliases.hca_permit import HCAPermitAliases as permit_aliases
from bcap.util.aliases.email_submission import (
    EmailSubmissionAliases as aliases,
    EmailSubmissionGroupAliases as groups,
)
from bcap.util.aliases.site_visit import SiteVisitAliases as site_visit_aliases
from bcap.util.bcap_aliases import GraphSlugs

logger = logging.getLogger(__name__)


@lru_cache(maxsize=None)
def _node_ids(graph_slug, node_alias):
    """Return ``(node_id_str, nodegroup_id_str)`` for a node looked up by alias.

    Results are cached for the lifetime of the process — node UUIDs are stable
    for a given graph version and the management command runs once per process.
    """
    node = Node.objects.get(
        graph__slug=graph_slug,
        alias=node_alias,
        graph__source_identifier__isnull=True,
    )
    return str(node.nodeid), str(node.nodegroup_id)


class EmailBacklogImportService:
    """Read AI extraction JSON from S3 and create Archaeological Site Submission resources."""

    S3_FOLDER = "test_ai_json"

    def __init__(self, owner=None):
        self._builder = ResourceBuilder(tag_as_seed=False, owner=owner)
        self._s3 = None

    # ------------------------------------------------------------------
    # Public interface
    # ------------------------------------------------------------------

    def run(self, limit=None, folder=None):
        """Process extraction runs found in S3. Returns list of created resource PKs.

        *limit* caps the total number of email folders processed, across all runs.
        Pass ``None`` (default) to process everything.

        *folder* restricts processing to a specific S3 path.  It may be:
          - a run folder   (e.g. ``test_ai_json/run_2026-12-09T18-52-45-640Z``)
          - an email folder (e.g. ``test_ai_json/run_.../2026-11-03_151430_...``)
        When omitted the full ``test_ai_json/`` tree is scanned.

        Raises on the first folder that fails rather than continuing.
        """
        s3 = self._s3_client()
        bucket = settings.AWS_STORAGE_BUCKET_NAME
        created = []

        if folder is not None:
            email_prefixes = self._resolve_folder(s3, bucket, folder)
        else:
            email_prefixes = self._all_email_prefixes(s3, bucket)

        for email_prefix in email_prefixes:
            if limit is not None and len(created) >= limit:
                return created
            pk = self._process_email_folder(s3, bucket, email_prefix)
            if pk:
                created.append(pk)
        return created

    def _all_email_prefixes(self, s3, bucket):
        """Yield every email-folder prefix under the root S3 folder."""
        for run_prefix in self._list_subfolders(s3, bucket, self.S3_FOLDER + "/"):
            yield from self._list_subfolders(s3, bucket, run_prefix)

    def _resolve_folder(self, s3, bucket, folder):
        """Yield email-folder prefix(es) for a caller-supplied path.

        If the path has subfolders it is treated as a run folder and each
        subfolder is yielded as an email prefix.  If it has no subfolders it
        is treated as an email folder and yielded directly.
        """
        prefix = folder.rstrip("/") + "/"
        subfolders = list(self._list_subfolders(s3, bucket, prefix))
        if subfolders:
            yield from subfolders
        else:
            yield prefix

    # ------------------------------------------------------------------
    # S3 helpers
    # ------------------------------------------------------------------

    def _s3_client(self):
        if self._s3 is None:
            self._s3 = boto3.client(
                "s3",
                endpoint_url=settings.AWS_S3_ENDPOINT_URL,
                aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
                aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
            )
        return self._s3

    def _list_subfolders(self, s3, bucket, prefix):
        """Yield common-prefix strings (virtual subfolders) under *prefix*."""
        paginator = s3.get_paginator("list_objects_v2")
        for page in paginator.paginate(Bucket=bucket, Prefix=prefix, Delimiter="/"):
            for entry in page.get("CommonPrefixes", []):
                yield entry["Prefix"]

    def _list_objects(self, s3, bucket, prefix):
        """Yield (key, size) for every object directly under *prefix*."""
        paginator = s3.get_paginator("list_objects_v2")
        for page in paginator.paginate(Bucket=bucket, Prefix=prefix):
            for obj in page.get("Contents", []):
                yield obj["Key"], obj.get("Size", 0)

    def _read_json(self, s3, bucket, key):
        try:
            response = s3.get_object(Bucket=bucket, Key=key)
            return json.loads(response["Body"].read())
        except s3.exceptions.NoSuchKey:
            return None
        except Exception:
            logger.exception("Error reading %s from S3", key)
            return None

    # ------------------------------------------------------------------
    # Per-email-folder processing
    # ------------------------------------------------------------------

    def _process_email_folder(self, s3, bucket, folder_prefix):
        """Create one Archaeological Site Submission resource from one email folder."""
        extraction = self._read_json(s3, bucket, folder_prefix + "extraction.json")
        if extraction is None:
            logger.warning("No extraction.json in %s — skipping", folder_prefix)
            return None

        email_meta = extraction.get("emailMetadata", {})
        forms = extraction.get("forms", [])
        attachment_file_names = extraction.get("attachmentFileNames", [])

        # Build a size lookup from the S3 listing; also collect .eml files.
        s3_size_by_key = {}
        eml_keys = []
        for key, size in self._list_objects(s3, bucket, folder_prefix):
            if key.endswith("extraction.json"):
                continue
            fname = PurePosixPath(key).name
            if fname.lower().endswith(".eml"):
                eml_keys.append((key, size))
            else:
                s3_size_by_key[key] = size

        try:
            return self._create_submission(
                email_meta,
                forms,
                attachment_file_names,
                s3_size_by_key,
                eml_keys,
                bucket,
            )
        except Exception:
            logger.exception("Failed to create submission for folder %r", folder_prefix)
            raise

    # ------------------------------------------------------------------
    # Resource construction
    # ------------------------------------------------------------------

    def _create_submission(
        self, email_meta, forms, attachment_file_names, s3_size_by_key, eml_keys, bucket
    ):
        """Build, save, and return the PK of one new site submission resource."""
        builder = self._builder
        resource = builder.new_resource(GraphSlugs.EMAIL_SUBMISSION)

        # email_metadata tile (cardinality=1): sender, date, subject
        meta_tile = builder.append_blank_tile_for_group(
            resource,
            groups.EMAIL_METADATA,
            {
                aliases.EMAIL_SENDER: email_meta.get("from") or None,
                aliases.EMAIL_DATE: _parse_date(email_meta.get("date", "")),
                aliases.EMAIL_SUBJECT: email_meta.get("subject") or None,
            },
        )

        # email_recipient tiles (cardinality=n, children of email_metadata)
        for recipient in email_meta.get("to", []):
            if recipient:
                builder.append_blank_tile_for_group(
                    meta_tile,
                    aliases.EMAIL_RECIPIENT,
                    {aliases.EMAIL_RECIPIENT: recipient},
                )

        # forms[] uses original filenames (may contain spaces).
        form_by_filename = {f["fileName"]: f for f in forms if f.get("fileName")}

        attachment_infos = []  # list of (tile_pk, s3_key, file_size)

        if attachment_file_names:
            # New extraction format: attachmentFileNames drives iteration.
            # s3Url gives the authoritative S3 key (URL-decoded, underscores
            # instead of spaces). isSiteUpdateForm lives on each entry.
            for attachment in attachment_file_names:
                filename = attachment["fileName"]
                is_update_form = attachment.get("isSiteUpdateForm", False)
                s3_url = attachment.get("s3Url", "")

                key = _s3_key_from_url(s3_url, bucket) if s3_url else None
                if not key:
                    logger.warning("No S3 key for attachment %r — skipping", filename)
                    continue
                size = s3_size_by_key.get(key, 0)

                borden_fallback = attachment.get("bordenNumber", "").strip()
                permit_fallback = attachment.get("permitNumber", "").strip()

                tile_data = {aliases.IS_SITE_UPDATE_FORM: is_update_form}

                if is_update_form:
                    form = form_by_filename.get(filename)
                    if form:
                        self._populate_form_tile_data(
                            tile_data, form, borden_fallback, permit_fallback
                        )
                    else:
                        logger.warning(
                            "No form data found for site update attachment %r", filename
                        )
                        self._populate_links(
                            tile_data, borden_fallback, permit_fallback
                        )
                else:
                    self._populate_links(tile_data, borden_fallback, permit_fallback)

                at = builder.append_blank_tile_for_group(
                    resource, aliases.EMAIL_ATTACHMENT, tile_data
                )
                attachment_infos.append((at.pk, key, size))

        else:
            # Old extraction format: no attachmentFileNames; forms have no
            # fileName so assign them to non-.eml S3 files in order.
            unmatched_forms = list(forms)
            for key, size in s3_size_by_key.items():
                form = unmatched_forms.pop(0) if unmatched_forms else None
                is_update_form = form is not None
                tile_data = {aliases.IS_SITE_UPDATE_FORM: is_update_form}
                if is_update_form:
                    self._populate_form_tile_data(tile_data, form)
                at = builder.append_blank_tile_for_group(
                    resource, aliases.EMAIL_ATTACHMENT, tile_data
                )
                attachment_infos.append((at.pk, key, size))

        # .eml file always gets its own attachment tile (not a site update form)
        for key, size in eml_keys:
            at = builder.append_blank_tile_for_group(
                resource,
                aliases.EMAIL_ATTACHMENT,
                {aliases.IS_SITE_UPDATE_FORM: False},
            )
            attachment_infos.append((at.pk, key, size))

        resource.save(**builder.save_kwargs)
        builder.claim(resource)

        # Attach files post-save to bypass the arches file-upload pipeline.
        # transform_value_for_tile deletes FileModel records for new tiles (they
        # are normally re-created by post_tile_save from uploaded content), so
        # files that already exist in S3 must be linked after save by patching
        # each tile directly.
        for tile_pk, key, size in attachment_infos:
            self._attach_file_to_tile(tile_pk, key, size)

        logger.info("Created Archaeological Site Submission %s", resource.pk)
        return resource.pk

    # ------------------------------------------------------------------
    # Form data helpers
    # ------------------------------------------------------------------

    def _populate_form_tile_data(
        self, tile_data, form, borden_fallback="", permit_fallback=""
    ):
        """Populate extracted_data and cross-graph resource links from a form entry.

        Values extracted from the form JSON take precedence.  When a value is
        absent from the extracted data the caller-supplied fallbacks
        (bordenNumber/permitNumber from the attachmentFileNames entry) are used.
        """
        form_data = form.get("data", {})
        tile_data[aliases.EXTRACTED_DATA] = json.dumps(form_data, indent=2)

        site_id = form_data.get("site_identification", {})
        visit_info = form_data.get("site_visit_information", {})
        borden_number = site_id.get("borden_number", "").strip() or borden_fallback
        permit_number = visit_info.get("permit_number", "").strip() or permit_fallback

        self._populate_links(tile_data, borden_number, permit_number)

    def _populate_links(self, tile_data, borden_number, permit_number):
        """Populate archaeological site, permit, and site visit links."""
        if borden_number:
            site_pk = self._find_archaeological_site(borden_number)
            if site_pk:
                tile_data[aliases.ASSOCIATED_ARCH_SITE] = _resource_ref(site_pk)
            else:
                logger.warning(
                    "Archaeological Site not found for borden_number %r", borden_number
                )

        if permit_number:
            permit_pk = self._find_hca_permit(permit_number)
            if permit_pk:
                tile_data[aliases.ASSOCIATED_PERMIT] = _resource_ref(permit_pk)
                sv_pk = self._find_site_visit_for_permit(permit_pk)
                if sv_pk:
                    tile_data[aliases.ASSOCIATED_SITE_VISIT_N1] = _resource_ref(sv_pk)
                else:
                    logger.info("No Site Visit found referencing permit %s", permit_pk)
            else:
                logger.warning(
                    "HCA Permit not found for permit_number %r", permit_number
                )

    # ------------------------------------------------------------------
    # File attachment helpers
    # ------------------------------------------------------------------

    def _attach_file_to_tile(self, tile_pk, key, size):
        """Create a FileModel record for one S3 file and patch the
        email_attachment tile directly, bypassing the arches file-upload
        pipeline (which would delete pre-created FileModel records for new
        tiles and attempt to reach S3 on save)."""
        filename = PurePosixPath(key).name
        mime_type, _ = mimetypes.guess_type(filename)
        file_pk = uuid.uuid4()
        file_record = FileModel(pk=file_pk, tile_id=tile_pk)
        file_record.path.name = key
        try:
            file_record.save()
        except Exception:
            logger.exception("Failed to save FileModel for S3 key %r", key)
            raise
        attachment_node_id, _ = _node_ids(
            GraphSlugs.EMAIL_SUBMISSION, aliases.EMAIL_ATTACHMENT
        )
        _empty_i18n = {"en": {"value": "", "direction": "ltr"}}
        file_entry = {
            "file_id": str(file_pk),
            "name": filename,
            "url": f"/files/{file_pk}",
            "status": "uploaded",
            "type": mime_type or "application/octet-stream",
            "size": size,
            "index": 0,
            "content": None,
            "accepted": True,
            "title": _empty_i18n,
            "altText": _empty_i18n,
            "attribution": _empty_i18n,
            "description": _empty_i18n,
            "lastModified": int(time.time() * 1000),
        }
        tile = TileModel.objects.get(pk=tile_pk)
        TileModel.objects.filter(pk=tile_pk).update(
            data={**tile.data, attachment_node_id: [file_entry]}
        )

    # ------------------------------------------------------------------
    # Cross-graph lookups
    # ------------------------------------------------------------------

    @staticmethod
    def _find_archaeological_site(borden_number):
        node_id, ng_id = _node_ids(
            GraphSlugs.ARCHAEOLOGICAL_SITE, arch_site_aliases.BORDEN_NUMBER
        )
        tile = TileModel.objects.filter(
            nodegroup_id=ng_id,
            data__contains={node_id: borden_number},
        ).first()
        return tile.resourceinstance_id if tile else None

    @staticmethod
    def _find_hca_permit(permit_number):
        node_id, ng_id = _node_ids(GraphSlugs.HCA_PERMIT, permit_aliases.PERMIT_NUMBER)
        tile = TileModel.objects.filter(
            nodegroup_id=ng_id,
            data__contains={node_id: permit_number},
        ).first()
        return tile.resourceinstance_id if tile else None

    @staticmethod
    def _find_site_visit_for_permit(permit_pk):
        node_id, ng_id = _node_ids(
            GraphSlugs.SITE_VISIT, site_visit_aliases.ASSOCIATED_PERMIT
        )
        tile = TileModel.objects.filter(
            nodegroup_id=ng_id,
            data__contains={node_id: [{"resourceId": str(permit_pk)}]},
        ).first()
        return tile.resourceinstance_id if tile else None


def _resource_ref(pk):
    """Tile value for a resource-instance node pointing at one resource."""
    return [
        {
            "resourceId": str(pk),
            "ontologyProperty": "",
            "inverseOntologyProperty": "",
            "resourceXresourceId": "",
        }
    ]


def _parse_date(date_str):
    """Extract the YYYY-MM-DD portion from an ISO-8601 date/datetime string."""
    if not date_str:
        return None
    try:
        return date_str[:10]
    except (TypeError, IndexError):
        return None


def _s3_key_from_url(s3_url, bucket):
    """Derive an S3 object key from a full S3 URL.

    Strips the scheme, host, and ``/<bucket>/`` prefix so the remaining path
    is the bare key suitable for ``s3.get_object`` / ``s3.head_object``.
    """
    parsed = urlparse(s3_url)
    path = unquote(parsed.path)  # e.g. "/bcapdev/test_ai_json/run/.../file.pdf"
    prefix = f"/{bucket}/"
    if path.startswith(prefix):
        return path[len(prefix) :]
    return path.lstrip("/")
