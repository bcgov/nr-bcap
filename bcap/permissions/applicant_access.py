"""Object-level access for external applicants: which instances a caller may
touch, once their route gate has let them in.

An applicant reaches a service request their company holds, or that they
filed under no company, and whatever hangs off one within two hops. Authorship
is not enough on its own and is deliberately taken back: arches permits a
resource's creator before it consults any grant, and the framework narrows that
away with the check here. The reach rules live here too -- the organization
filters and the ids an applicant reaches -- so each service builds its own base
query from the same answer to "my work, and my company's".
"""

import logging

from rest_framework.exceptions import PermissionDenied

from arches.app.models.models import ResourceXResource, TileModel
from arches.app.utils.permission_backend import (
    user_can_edit_resource,
    user_can_read_resource,
)

from arches_querysets.models import ResourceTileTree

from bcap.util.graph import node_id, nodegroup_id as get_nodegroup_id, nodes_for
from bcap.util.tiles import references_any
from bcap.services.contributor.organization_service import OrganizationService
from bcap.util.aliases.bcap_service_request import BcapServiceRequestAliases
from bcap.util.aliases.permit_application import PermitApplicationAliases
from bcap.util.aliases.workflow_drafts import WorkflowDraftsAliases
from bcap.util.bcap_aliases import GraphSlugs

logger = logging.getLogger(__name__)


class ApplicantAccess:
    """Whether a user may touch one resource instance, and the matching filters
    for listing what they may touch."""

    PERMIT_ORG = PermitApplicationAliases.OWNING_ORGANIZATION
    SR_ORG = BcapServiceRequestAliases.RESPONSIBLE_ORGANIZATION
    DRAFT_ORG = WorkflowDraftsAliases.OWNING_ORGANIZATION

    @classmethod
    def own_or_company_permits(cls, user):
        """Their own filed under no company, plus anything filed under a company
        they belong to."""
        return OrganizationService().own_or_company_filter(user, cls.PERMIT_ORG)

    @classmethod
    def own_or_company_service_requests(cls, user):
        """Their own service requests (filed under no organization) plus any
        filed under an organization they belong to. responsible_organization is
        optional, so an unset value is treated as "no organization" and falls
        through to the principaluser check."""
        return OrganizationService().own_or_company_filter(user, cls.SR_ORG)

    @classmethod
    def own_or_company_drafts(cls, user):
        """By the same rule as their permits."""
        return OrganizationService().own_or_company_filter(user, cls.DRAFT_ORG)

    @classmethod
    def own_or_company_resource_ids(cls, user):
        """Every resource id an applicant may open: their own and their company's
        permits and service requests, and what hangs off one within two hops (a
        requirement, its submission host). The list-shaped twin of the reach
        check below."""
        permits = {
            str(pk) for pk in cls._visible_permits(user).values_list("pk", flat=True)
        }
        service_requests = {
            str(pk)
            for pk in cls._visible_service_requests(user).values_list("pk", flat=True)
        }
        named_party_srs = cls._service_request_ids_as_named_party(user)
        top_level = permits | service_requests | named_party_srs
        requirements = cls._referenced_by(top_level)
        return top_level | requirements | cls._referenced_by(requirements)

    @classmethod
    def _visible_permits(cls, user, resource_ids=None):
        """The permits this user may see, carrying just the organization node the
        rule reads."""
        return ResourceTileTree.get_tiles(
            GraphSlugs.PERMIT_APPLICATION,
            nodes=nodes_for(GraphSlugs.PERMIT_APPLICATION, [cls.PERMIT_ORG]),
            resource_ids=resource_ids,
        ).filter(cls.own_or_company_permits(user))

    @classmethod
    def _visible_service_requests(cls, user, resource_ids=None):
        """The service requests this user may see, carrying just the organization
        node the rule reads."""
        return ResourceTileTree.get_tiles(
            GraphSlugs.BCAP_SERVICE_REQUEST,
            nodes=nodes_for(GraphSlugs.BCAP_SERVICE_REQUEST, [cls.SR_ORG]),
            resource_ids=resource_ids,
        ).filter(cls.own_or_company_service_requests(user))

    @staticmethod
    def _referenced_by(resource_ids):
        """The resources these point at, from the reference table arches maintains
        on tile save. The inverse of the walk up to a permit."""
        if not resource_ids:
            return set()
        return {
            str(to_id)
            for to_id in ResourceXResource.objects.filter(
                from_resource_id__in=resource_ids
            ).values_list("to_resource_id", flat=True)
        }

    @classmethod
    def on_visible_permit_or_draft(cls, user, resource_id):
        """Whether this resource hangs off a permit application, service
        request, or draft the user can see, by the same own-or-company rule
        the list filters apply.  Asks nothing of the graph policy, so the
        permission framework can narrow an applicant's graph grant with it
        without looping back through itself."""
        if not resource_id:
            return False
        candidate_ids = cls._candidate_permit_ids(resource_id)
        if cls._own_or_company_permit_exists(user, candidate_ids):
            return True
        if cls._own_or_company_service_request_exists(user, candidate_ids):
            return True
        if cls._named_party_service_request_exists(user, candidate_ids):
            return True
        return cls._own_or_company_draft_exists(user, resource_id)

    @classmethod
    def can_view(cls, user, resource_id):
        """One question for staff and applicants alike: the graph policy, which
        the permission framework narrows for an applicant by calling back into
        the reach check above. Without an id arches answers the model-level
        question instead, which grants rather than denies, so guard it."""
        return bool(resource_id) and user_can_read_resource(
            user, resourceid=resource_id
        )

    @classmethod
    def can_change(cls, user, resource_id):
        """As the read, against the edit grant."""
        return bool(resource_id) and user_can_edit_resource(
            user, resourceid=resource_id
        )

    @classmethod
    def require_view(cls, user, resource_id):
        """Raise 403 unless the user may reach this resource instance. Logged by
        id, since a username is a credential."""
        if not cls.can_view(user, resource_id):
            logger.warning("User %s denied read of resource %s", user.id, resource_id)
            raise PermissionDenied("No access to this resource.")

    @classmethod
    def require_change(cls, user, resource_id):
        """Raise 403 unless the user may act on this resource instance."""
        if not cls.can_change(user, resource_id):
            logger.warning("User %s denied edit of resource %s", user.id, resource_id)
            raise PermissionDenied("No access to this resource.")

    @classmethod
    def _own_or_company_draft_exists(cls, user, resource_id):
        """A draft hangs off no permit, so it answers for itself, by the rule the
        draft list already applies."""
        return (
            ResourceTileTree.get_tiles(GraphSlugs.WORKFLOW_DRAFTS)
            .filter(cls.own_or_company_drafts(user), pk=resource_id)
            .exists()
        )

    @classmethod
    def _candidate_permit_ids(cls, resource_id):
        """The chain a resource can hang off a permit by: permit -> requirement
        -> submission host, walked back up. Only these two hops, so a resource
        shared with other applicants (a contributor, an organization) never
        bridges into their permits."""
        requirements = {str(resource_id)} | cls._referencing(str(resource_id))
        return requirements | cls._referencing(*requirements)

    @staticmethod
    def _referencing(*resource_ids):
        """The resources pointing at these, from the reference table arches
        maintains on tile save."""
        return {
            str(from_id)
            for from_id in ResourceXResource.objects.filter(
                to_resource_id__in=resource_ids
            ).values_list("from_resource_id", flat=True)
        }

    @classmethod
    def _contributor_id_for_user(cls, user):
        """The Contributor resource id for this user, or None."""
        return OrganizationService().username_contributor_id(user.username)

    @classmethod
    def _service_request_ids_as_named_party(cls, user):
        """Service request ids where the user is listed as application_archaeologist
        or application_proponent."""
        contributor_id = cls._contributor_id_for_user(user)
        if not contributor_id:
            return set()
        contacts_ng = get_nodegroup_id(
            GraphSlugs.BCAP_SERVICE_REQUEST,
            BcapServiceRequestAliases.APPLICATION_ARCHAEOLOGIST,
        )
        archaeologist_node = node_id(
            GraphSlugs.BCAP_SERVICE_REQUEST,
            BcapServiceRequestAliases.APPLICATION_ARCHAEOLOGIST,
        )
        proponent_node = node_id(
            GraphSlugs.BCAP_SERVICE_REQUEST,
            BcapServiceRequestAliases.APPLICATION_PROPONENT,
        )
        tiles = TileModel.objects.filter(nodegroup_id=contacts_ng).filter(
            references_any(archaeologist_node, [contributor_id])
            | references_any(proponent_node, [contributor_id])
        )
        return {str(pk) for pk in tiles.values_list("resourceinstance_id", flat=True)}

    @classmethod
    def _named_party_service_request_exists(cls, user, resource_ids):
        """Whether any of these ids is an SR the user is a named party on."""
        named_sr_ids = cls._service_request_ids_as_named_party(user)
        return bool(named_sr_ids & set(resource_ids))

    @classmethod
    def _own_or_company_permit_exists(cls, user, resource_ids):
        """Whether any of these ids is a permit application this user may see."""
        return cls._visible_permits(user, list(resource_ids)).exists()

    @classmethod
    def _own_or_company_service_request_exists(cls, user, resource_ids):
        """Whether any of these ids is a service request this user may see."""
        return cls._visible_service_requests(user, list(resource_ids)).exists()
