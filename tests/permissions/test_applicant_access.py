"""What an external applicant may reach: a service request their company filed,
the requirements attached to it, and a requirement's submission host, but nothing
hanging off someone else's service request. Ministry staff pass on their route gate."""

from django.test import TestCase

from rest_framework.exceptions import PermissionDenied

from arches.app.models.models import ResourceInstance, TileModel

from bcap.permissions.applicant_access import ApplicantAccess
from bcap.util.bcap_aliases import GraphSlugs
from tests.builders import FixtureBuilder
from tests.controlled_list_fixtures import ControlledListFixtures
from tests.permit_fixtures import (
    RequirementRow,
    build_service_request,
    make_requirement,
)
from tests.services.contributor_fixtures import make_contributor, make_party, make_user


class ResourceAccessTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        ControlledListFixtures.seed()
        builder = FixtureBuilder()

        acme = cls.acme = make_contributor(builder, "Acme Corp")
        cls.stranger = make_contributor(builder, "Stranger Co")
        cls.applicant, _ = make_party(
            builder, "applicant", "Amy", "Applicant", associated_organization=acme
        )
        cls.colleague, _ = make_party(
            builder, "colleague", "Cal", "League", associated_organization=acme
        )
        cls.outsider = make_user("outsider")
        cls.staff = make_user("staff", internal=True)

        # service request -> requirement -> submission host, the chain an
        # applicant's module screen walks.
        cls.host = builder.make_resource(GraphSlugs.DOCUMENT_SUBMISSION)
        cls.requirement = make_requirement(builder, "Referral")
        builder.link(str(cls.requirement.pk), submission=cls.host)
        cls.sr = build_service_request(
            builder, "Acme SR", [RequirementRow(cls.requirement)], organization=acme
        )
        cls.own_sr = build_service_request(builder, "Unstamped SR")
        # Filed under a company the applicant is not in.
        cls.former_sr = build_service_request(
            builder,
            "Former Corp SR",
            organization=make_contributor(builder, "Former Corp"),
        )
        cls.other_sr = build_service_request(builder, "Someone Else's")
        # A graph no applicant is granted, on a resource one created anyway.
        cls.own_site = builder.make_resource(GraphSlugs.ARCHAEOLOGICAL_SITE)
        for resource, owner in (
            (cls.sr, cls.applicant),
            (cls.own_sr, cls.applicant),
            (cls.former_sr, cls.applicant),
            (cls.other_sr, cls.outsider),
            (cls.own_site, cls.applicant),
        ):
            ResourceInstance.objects.filter(pk=resource.pk).update(principaluser=owner)

    def test_reaches(self):
        for name, user, resource in (
            ("their organizations service request", self.applicant, self.sr),
            ("a requirement on that sr", self.applicant, self.requirement),
            ("the requirements submission host", self.applicant, self.host),
            ("a colleague in the owning org", self.colleague, self.requirement),
            ("an sr filed under no org", self.applicant, self.own_sr),
            ("internal staff reach anything", self.staff, self.other_sr),
        ):
            with self.subTest(name):
                self.assertTrue(ApplicantAccess.can_view(user, resource.pk))

    def test_does_not_reach(self):
        for name, user, resource in (
            ("an outsider on the sr", self.outsider, self.sr),
            ("an outsider on its requirement", self.outsider, self.requirement),
            ("an outsider on the submission host", self.outsider, self.host),
            ("a colleague on an unstamped sr", self.colleague, self.own_sr),
            ("a filing left at a former company", self.applicant, self.former_sr),
            # The graph grant is applicant-wide, so without narrowing this is
            # every other company's people and organizations.
            ("an unrelated contributor", self.applicant, self.stranger),
            # Arches permits a resource's creator ahead of any grant, so on a
            # graph applicants are never granted, narrowing is all that denies.
            ("a site they created off any sr", self.applicant, self.own_site),
            ("no resource at all", self.applicant, None),
        ):
            with self.subTest(name):
                self.assertFalse(
                    ApplicantAccess.can_view(user, resource and resource.pk)
                )

    def test_require_raises_for_an_outsider(self):
        with self.assertRaises(PermissionDenied):
            ApplicantAccess.require_view(self.outsider, self.requirement.pk)
        ApplicantAccess.require_view(self.applicant, self.requirement.pk)


class NamedPartyAccessTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        ControlledListFixtures.seed()
        builder = FixtureBuilder()

        cls.archaeologist_user, cls.archaeologist = make_party(
            builder, "np_archaeologist", "Arch", "Aeologist"
        )
        cls.proponent_user, cls.proponent = make_party(
            builder, "np_proponent", "Pro", "Ponent"
        )
        cls.outsider = make_user("np_outsider")

        cls.requirement = make_requirement(builder, "NP-Referral")
        cls.sr = build_service_request(
            builder, "Named Party SR", rows=[RequirementRow(cls.requirement)]
        )
        # Named-party tile: archaeologist and proponent listed in
        # service_request_contacts.  Node IDs are stable values confirmed from
        # the BCAP Service Request graph JSON.
        TileModel.objects.create(
            resourceinstance=cls.sr,
            nodegroup_id="ec5e9ca4-0921-41b0-ad70-edaf80989db1",
            data={
                "46ef9616-098b-437b-999e-44151bd7929e": [
                    {"resourceId": str(cls.archaeologist.pk)}
                ],
                "b5a701dd-3bf0-465a-8a40-b56898e1f29b": [
                    {"resourceId": str(cls.proponent.pk)}
                ],
            },
            parenttile=None,
            sortorder=0,
        )

    def test_archaeologist_can_view_sr(self):
        self.assertTrue(ApplicantAccess.can_view(self.archaeologist_user, self.sr.pk))

    def test_archaeologist_can_view_sr_requirement(self):
        self.assertTrue(
            ApplicantAccess.can_view(self.archaeologist_user, self.requirement.pk)
        )

    def test_proponent_can_view_sr(self):
        self.assertTrue(ApplicantAccess.can_view(self.proponent_user, self.sr.pk))

    def test_proponent_can_view_sr_requirement(self):
        self.assertTrue(
            ApplicantAccess.can_view(self.proponent_user, self.requirement.pk)
        )

    def test_outsider_cannot_view_sr(self):
        self.assertFalse(ApplicantAccess.can_view(self.outsider, self.sr.pk))

    def test_outsider_cannot_view_sr_requirement(self):
        self.assertFalse(ApplicantAccess.can_view(self.outsider, self.requirement.pk))

    def test_sr_in_resource_ids_for_named_parties(self):
        for user in (self.archaeologist_user, self.proponent_user):
            with self.subTest(user=user.username):
                ids = ApplicantAccess.own_or_company_resource_ids(user)
                self.assertIn(str(self.sr.pk), ids)
