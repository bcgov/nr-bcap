"""Contributor lookups that aren't plain graph reads: the pick-lists staff
screens need. The owner-scoped resource routes are generated (see
bcap.views.generated.contributor)."""

from drf_spectacular.utils import extend_schema
from rest_framework.exceptions import NotFound
from rest_framework.generics import RetrieveAPIView
from rest_framework.permissions import IsAdminUser, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from arches_querysets.rest_framework.view_mixins import ArchesModelAPIMixin
from arches_zod_validation.views.mixins import (
    AppResourceSerializer,
    ArchesResourceViewMixin,
)

from bcap.permissions.route_guards import Internal
from bcap.serializers.contributor_serializers import ContributorSummarySerializer
from bcap.services.contributor.contributor_service import ContributorService


class _ContributorSerializer(AppResourceSerializer):
    class Meta(AppResourceSerializer.Meta):
        graph_slug = "contributor"


class _ContributorViewMixin(ArchesResourceViewMixin):
    serializer_class = _ContributorSerializer


@extend_schema(tags=["External: contributor"])
class CurrentUserContributorView(
    _ContributorViewMixin, ArchesModelAPIMixin, RetrieveAPIView
):
    """Return the Contributor linked to the authenticated user's account."""

    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "head", "options"]

    def get_object(self):
        contributor_id = ContributorService().username_contributor_id(
            self.request.user.username
        )
        if not contributor_id:
            raise NotFound("No Contributor is linked to the current user account.")
        self.kwargs["pk"] = contributor_id
        return super().get_object()


@extend_schema(tags=["Internal: contributor"])
class AssignableContributorsView(APIView):
    """GET the Contributors work can be assigned to."""

    permission_classes = [Internal]

    @extend_schema(responses=ContributorSummarySerializer(many=True))
    def get(self, request):
        options = ContributorService().assignable_contributors()
        return Response(ContributorSummarySerializer(options, many=True).data)


@extend_schema(tags=["Admin: registration"])
class UnlinkedContributorsView(APIView):
    permission_classes = [IsAdminUser]

    @extend_schema(
        responses=ContributorSummarySerializer(many=True),
        description="Contributors not yet linked to a user account.",
    )
    def get(self, request):
        options = ContributorService().invitable_contributors(
            request.GET.get("search", "")
        )
        return Response(ContributorSummarySerializer(options, many=True).data)
