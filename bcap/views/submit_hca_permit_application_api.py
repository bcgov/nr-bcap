"""Atomic submit endpoint for the HCA Permit Application workflow.

Assembles all section drafts into one merged aliased_data payload, creates an
HcaPermitApplication Arches resource, links the existing process requirement
to the new resource and marks it Submitted, then deletes all session drafts.
"""

from arches_zod_validation.schema import ArchesTileAutoSchema
from drf_spectacular.utils import extend_schema
from rest_framework.parsers import JSONParser
from rest_framework.response import Response
from rest_framework.serializers import Serializer, UUIDField
from rest_framework.views import APIView

from arches.app.models.models import ResourceInstance
from arches.app.models.resource import Resource
from arches_controlled_lists.models import ListItem
from arches_querysets.models import ResourceTileTree

from bcap.builders.process_requirement_builder import ProcessRequirementBuilder
from bcap.permissions.applicant_access import ApplicantAccess
from bcap.permissions.route_guards import SubmitterOrInternal
from bcap.services.workflow_draft_service import WorkflowDraftService
from bcap.util.bcap_aliases import GraphSlugs
from bcap.views.generated.hca_permit_application import HcaPermitApplicationSerializer
from bcap.views.process_requirement_api import _require_permit_or_service_request


def _hydrate_reference_item(item):
    """Hydrate a single reference dict from display format to write format.

    Display format (stored in drafts):
        {"uri": "https://localhost/bcap/<uuid>", "labels": [{"value": "...", "language_id": "en"}]}

    Write format (required by ReferenceDataType.to_python):
        {"uri": "...", "list_id": "<uuid>", "labels": [{"id": "...", "value": "...",
         "language_id": "...", "valuetype_id": "...", "list_item_id": "..."}]}

    @TODO UPSTREAM ISSUE: ReferenceSelectWidgetEditor.onUpdateModelValue() sets list_id from
    a ListItemValue.id (a label UUID) rather than the List.id, and in some cases labels
    are stored with only {value, language_id} (representation format) rather than the
    full write-format fields. The fix belongs in arches-controlled-lists
    (ReferenceSelectWidgetEditor.vue). Until then, hydrate from the DB at submission.
    """
    uri = item.get("uri", "")
    if not uri:
        return item
    list_item_id_str = uri.rsplit("/", 1)[-1]
    try:
        list_item = ListItem.objects.prefetch_related("list_item_values").get(
            pk=list_item_id_str
        )
    except ListItem.DoesNotExist:
        return item
    return {
        "uri": uri,
        "list_id": str(list_item.list_id),
        "labels": [
            {
                "id": str(liv.id),
                "value": liv.value,
                "language_id": liv.language_id,
                "valuetype_id": liv.valuetype_id,
                "list_item_id": str(liv.list_item_id),
            }
            for liv in list_item.list_item_values.all()
        ],
    }


def _hydrate_references(obj):
    """Recursively walk a merged draft blob and hydrate any reference values."""
    if isinstance(obj, list):
        if obj and isinstance(obj[0], dict) and "uri" in obj[0]:
            return [_hydrate_reference_item(item) for item in obj]
        return [_hydrate_references(item) for item in obj]
    if isinstance(obj, dict):
        return {k: _hydrate_references(v) for k, v in obj.items()}
    return obj


class _SubmitBodySerializer(Serializer):
    session_id = UUIDField()
    requirement_id = UUIDField()


@extend_schema(
    tags=["External: hca_permit_application"],
    request=_SubmitBodySerializer,
    responses={201: HcaPermitApplicationSerializer},
)
class SubmitHcaPermitApplicationView(APIView):
    """POST: assemble all HCA section drafts for the session, create an
    HcaPermitApplication resource, link the submission requirement to the new
    resource and mark it Submitted, then delete all session drafts atomically.
    Returns the created resource."""

    schema = ArchesTileAutoSchema()
    permission_classes = [SubmitterOrInternal]
    parser_classes = [JSONParser]

    def post(self, request, pk):
        body = _SubmitBodySerializer(data=request.data)
        body.is_valid(raise_exception=True)
        session_id = str(body.validated_data["session_id"])
        requirement_id = str(body.validated_data["requirement_id"])

        _require_permit_or_service_request(pk)
        ApplicantAccess.require_change(request.user, str(pk))

        drafts = list(
            WorkflowDraftService.base_query(
                request.user,
                graph_slug=GraphSlugs.HCA_PERMIT_APPLICATION,
                draft_session_id=session_id,
            )
        )

        merged = {}
        for d in drafts:
            merged.update(WorkflowDraftService.blob(d))

        merged = _hydrate_references(merged)

        serializer = HcaPermitApplicationSerializer(
            data={"aliased_data": merged}, request=request
        )
        serializer.is_valid(raise_exception=True)
        hca = serializer.save()
        Resource.objects.get(pk=hca.pk).save_descriptors()

        builder = ProcessRequirementBuilder(
            skip_refresh=True, tag_as_seed=False, request=request
        )
        builder.link(requirement_id, submission=hca)
        builder.set_requirement_status(requirement_id, "Submitted")

        ResourceInstance.objects.filter(pk__in=[d.pk for d in drafts]).delete()

        result = ResourceTileTree.get_tiles(
            GraphSlugs.HCA_PERMIT_APPLICATION,
            resource_ids=[hca.pk],
            as_representation=True,
        ).get()
        return Response(
            HcaPermitApplicationSerializer(result, request=request).data,
            status=201,
        )
