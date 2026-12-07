"""Import AI-extracted site submission data from S3.

Scans S3 under ``test_ai_json/<run>/<email>/`` and creates one
Archaeological Site Submission resource per email folder. For each folder:

  - ``extraction.json``  — parsed to populate the resource fields
  - ``*.eml`` + attachments — attached to the ``submission_documents`` node

For each extraction the service:

  1. Creates a new Archaeological Site Submission resource.
  2. Links to an Archaeological Site by borden_number if the site exists.
  3. Links to an HCA Permit if the permit_number exists in the DB.
  4. Links to the matching Site Visit if one references the found permit.
  5. Attaches every non-extraction file in the folder to submission_documents.
  6. Stores the full raw extraction JSON in the extraction_data node.
"""

import json
import logging
import mimetypes
import uuid
from pathlib import PurePosixPath

import boto3
from django.conf import settings

from arches.app.models.models import File as FileModel, TileModel

from bcap.builders.resource_builder import ResourceBuilder
from bcap.util.aliases.site_submission import (
    SiteSubmissionAliases as aliases,
    SiteSubmissionGroupAliases as groups,
)
from bcap.util.bcap_aliases import GraphSlugs

logger = logging.getLogger(__name__)

# Node / nodegroup UUIDs used for cross-graph tile lookups.
_BORDEN_NUMBER_NODE = "7e15332c-1c54-11f0-b5bf-0242ac170007"
_BORDEN_NUMBER_NG = "034d1c32-13f2-11f0-9ff8-0242ac170007"
_HCA_PERMIT_NUMBER_NODE = "673aa382-df62-11ef-9ad0-0242ac170009"
_HCA_PERMIT_NUMBER_NG = "588c9c3c-df62-11ef-9ad0-0242ac170009"
_SITE_VISIT_PERMIT_NODE = "b03790fe-df58-11ef-8fa3-0242ac170009"
_SITE_VISIT_PERMIT_NG = "887edb3a-df58-11ef-8fa3-0242ac170009"


class AIExtractionImportService:
    """Read AI extraction JSON from S3 and create Archaeological Site Submission resources."""

    S3_FOLDER = "test_ai_json"

    def __init__(self, owner=None):
        self._builder = ResourceBuilder(tag_as_seed=False, owner=owner)
        self._s3 = None

    # ------------------------------------------------------------------
    # Public interface
    # ------------------------------------------------------------------

    def run(self, limit=None):
        """Process extraction runs found in S3. Returns list of created resource PKs.

        *limit* caps the total number of email folders processed, across all runs.
        Pass ``None`` (default) to process everything.

        Raises on the first folder that fails rather than continuing.
        """
        s3 = self._s3_client()
        bucket = settings.AWS_STORAGE_BUCKET_NAME
        created = []
        for run_prefix in self._list_subfolders(s3, bucket, self.S3_FOLDER + "/"):
            for email_prefix in self._list_subfolders(s3, bucket, run_prefix):
                if limit is not None and len(created) >= limit:
                    return created
                pk = self._process_email_folder(s3, bucket, email_prefix)
                if pk:
                    created.append(pk)
        return created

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

        forms = extraction.get("forms", [])
        if not forms:
            logger.warning(
                "No forms in extraction.json at %s — skipping", folder_prefix
            )
            return None

        form_data = forms[0].get("data", {})
        raw_json = json.dumps(extraction, indent=2)
        s3_files = [
            (key, size)
            for key, size in self._list_objects(s3, bucket, folder_prefix)
            if not key.endswith("extraction.json")
        ]
        return self._create_submission(form_data, raw_json, s3_files)

    # ------------------------------------------------------------------
    # Resource construction
    # ------------------------------------------------------------------

    def _create_submission(self, form_data, raw_json, s3_files):
        """Build, save, and return the PK of one new site submission resource."""
        builder = self._builder
        resource = builder.new_resource(GraphSlugs.SITE_SUBMISSION)

        site_id = form_data.get("site_identification", {})
        visit_info = form_data.get("site_visit_information", {})
        borden_number = site_id.get("borden_number", "").strip()
        permit_number = visit_info.get("permit_number", "").strip()

        # submission_details nodegroup: extraction_data lives here
        details_tile = builder.append_blank_tile_for_group(
            resource,
            groups.SUBMISSION_DETAILS,
            {aliases.EXTRACTION_DATA: raw_json},
        )

        # submission_documents is populated post-save (see _attach_files).

        # Link to Archaeological Site by borden_number
        if borden_number:
            site_pk = self._find_archaeological_site(borden_number)
            if site_pk:
                sites_tile = builder.append_blank_tile_for_group(
                    resource, groups.SUBMITTED_SITES, {}
                )
                builder.append_blank_tile_for_group(
                    sites_tile,
                    aliases.ARCHAEOLOGICAL_SITE,
                    {aliases.ARCHAEOLOGICAL_SITE: _resource_ref(site_pk)},
                )
            else:
                logger.warning(
                    "Archaeological Site not found for borden_number %r", borden_number
                )

        # Link to HCA Permit by permit_number, then Site Visit by permit
        if permit_number:
            permit_pk = self._find_hca_permit(permit_number)
            if permit_pk:
                sv_pk = self._find_site_visit_for_permit(permit_pk)
                if sv_pk:
                    builder.append_blank_tile_for_group(
                        resource,
                        aliases.ASSOCIATED_SITE_VISIT,
                        {aliases.ASSOCIATED_SITE_VISIT: _resource_ref(sv_pk)},
                    )
                else:
                    logger.info("No Site Visit found referencing permit %s", permit_pk)
            else:
                logger.warning(
                    "HCA Permit not found for permit_number %r", permit_number
                )

        resource.save(**builder.save_kwargs)
        builder.claim(resource)

        # Attach S3 files post-save to bypass the arches file-upload pipeline.
        # transform_value_for_tile deletes FileModel records for new tiles (they
        # are normally re-created by post_tile_save from uploaded content), so
        # files that already exist in S3 must be linked after the resource is
        # saved by patching the tile directly.
        if s3_files:
            self._attach_files(resource.pk, s3_files)

        logger.info("Created Archaeological Site Submission %s", resource.pk)
        return resource.pk

    # ------------------------------------------------------------------
    # File attachment helpers
    # ------------------------------------------------------------------

    # submission_documents nodeid == nodegroup_id (collector node)
    _SUBMISSION_DOCUMENTS_NODE = "749a361e-5bf1-11ee-943d-080027b7463b"

    def _attach_files(self, resource_pk, s3_files):
        """Create FileModel records for each S3 file and patch the
        submission_documents tile directly, bypassing the arches file-upload
        pipeline (which would delete pre-created FileModel records for new tiles
        and attempt to reach S3 on save)."""
        file_list = []
        for key, size in s3_files:
            filename = PurePosixPath(key).name
            mime_type, _ = mimetypes.guess_type(filename)
            file_pk = uuid.uuid4()
            file_record = FileModel(pk=file_pk)
            file_record.path.name = key
            file_record.save()
            file_list.append(
                {
                    "file_id": str(file_pk),
                    "name": filename,
                    "url": f"/files/uploadedfiles/{key}",
                    "status": "uploaded",
                    "type": mime_type or "application/octet-stream",
                    "size": size,
                    "content": None,
                    "renderer": None,
                    "thumbnail": "",
                }
            )
        tile = TileModel.objects.get(
            resourceinstance_id=resource_pk,
            nodegroup_id=self._SUBMISSION_DOCUMENTS_NODE,
        )
        TileModel.objects.filter(pk=tile.pk).update(
            data={**tile.data, self._SUBMISSION_DOCUMENTS_NODE: file_list}
        )

    # ------------------------------------------------------------------
    # Cross-graph lookups
    # ------------------------------------------------------------------

    @staticmethod
    def _find_archaeological_site(borden_number):
        tile = TileModel.objects.filter(
            nodegroup_id=_BORDEN_NUMBER_NG,
            data__contains={_BORDEN_NUMBER_NODE: borden_number},
        ).first()
        return tile.resourceinstance_id if tile else None

    @staticmethod
    def _find_hca_permit(permit_number):
        tile = TileModel.objects.filter(
            nodegroup_id=_HCA_PERMIT_NUMBER_NG,
            data__contains={_HCA_PERMIT_NUMBER_NODE: permit_number},
        ).first()
        return tile.resourceinstance_id if tile else None

    @staticmethod
    def _find_site_visit_for_permit(permit_pk):
        tile = TileModel.objects.filter(
            nodegroup_id=_SITE_VISIT_PERMIT_NG,
            data__contains={_SITE_VISIT_PERMIT_NODE: [{"resourceId": str(permit_pk)}]},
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
