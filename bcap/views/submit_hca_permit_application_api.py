"""Atomic submit endpoint for the HCA Permit Application workflow.

Assembles all section drafts into one merged aliased_data payload, creates an
HcaPermitApplication Arches resource, links the existing process requirement
to the new resource and marks it Submitted, then deletes all session drafts.
"""

from drf_spectacular.utils import extend_schema
from rest_framework.parsers import JSONParser
from rest_framework.response import Response
from rest_framework.serializers import Serializer, UUIDField
from rest_framework.views import APIView

from arches.app.models.models import ResourceInstance
from arches.app.models.resource import Resource
from arches_querysets.models import ResourceTileTree

from bcap.builders.process_requirement_builder import ProcessRequirementBuilder
from bcap.permissions.applicant_access import ApplicantAccess
from bcap.permissions.route_guards import SubmitterOrInternal
from bcap.services.workflow_draft_service import WorkflowDraftService
from bcap.util.bcap_aliases import GraphSlugs
from bcap.views.generated.hca_permit_application import HcaPermitApplicationSerializer
from bcap.views.process_requirement_api import _require_permit_or_service_request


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
