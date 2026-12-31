"""Tests for the HCA Permit Application submission endpoint."""

import json
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.test import TestCase, override_settings
from django.urls import reverse

from bcap.builders.process_requirement_builder import ProcessRequirementBuilder
from bcap.permissions.groups import Groups
from bcap.services.workflow_draft_service import WorkflowDraftService
from bcap.util.bcap_aliases import GraphSlugs
from tests.builders import FixtureBuilder, request_as
from tests.views.helpers import AuthTestHelper, login_as

UNKNOWN_ID = "00000000-0000-0000-0000-000000000000"


def _make_requirement():
    """A minimal process requirement for linking."""
    return ProcessRequirementBuilder().make_process_requirement(
        {
            "id": "REQ-SUBMIT",
            "name": "Submit Application",
            "sub_requirements": [],
        }
    )


def _make_service_request(user):
    """A minimal BCAP Service Request owned by user."""
    from bcap.views.generated.bcap_service_request import BcapServiceRequestSerializer
    from bcap.util.aliases.bcap_service_request import (
        BcapServiceRequestAliases as aliases,
        BcapServiceRequestGroupAliases as group_aliases,
    )
    from tests.views.helpers import api_reference_value

    request = request_as(user)
    payload = {
        "aliased_data": {
            group_aliases.SERVICE_REQUEST_IDENTIFICATION: {
                "aliased_data": {
                    aliases.SERVICE_REQUEST_TYPE: api_reference_value(
                        GraphSlugs.BCAP_SERVICE_REQUEST,
                        aliases.SERVICE_REQUEST_TYPE,
                    )
                }
            }
        }
    }
    serializer = BcapServiceRequestSerializer(data=payload, request=request)
    serializer.is_valid(raise_exception=True)
    return serializer.save()


def _make_draft(user, session_id):
    """A workflow draft belonging to user, in the given session."""
    from django.test import RequestFactory

    factory = RequestFactory()
    request = factory.post("/")
    request.user = user
    return WorkflowDraftService().create(
        request=request,
        graph_slug=GraphSlugs.HCA_PERMIT_APPLICATION,
        data={},
        draft_session_id=session_id,
        section="permit_info",
    )


@override_settings(ROOT_URLCONF="tests.test_urls")
class SubmitHcaPermitApplicationTests(AuthTestHelper, TestCase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.service_request = _make_service_request(cls.user)
        cls.permit_id = str(cls.service_request.pk)

    def setUp(self):
        self.idir_login_simulate()
        self.session_id = str(uuid4())
        self.requirement = _make_requirement()
        self.requirement_id = str(self.requirement.pk)

    def _post(self, permit_id, body, client=None):
        c = client or self.client
        url = reverse("submit_hca_permit_application", args=[permit_id])
        return c.post(
            url,
            data=json.dumps(body),
            content_type="application/json",
        )

    def test_missing_fields_returns_400(self):
        resp = self._post(self.permit_id, {})
        self.assertEqual(resp.status_code, 400)

    def test_missing_session_id_returns_400(self):
        resp = self._post(self.permit_id, {"requirement_id": self.requirement_id})
        self.assertEqual(resp.status_code, 400)

    def test_missing_requirement_id_returns_400(self):
        resp = self._post(self.permit_id, {"session_id": self.session_id})
        self.assertEqual(resp.status_code, 400)

    def test_unknown_permit_returns_404(self):
        resp = self._post(
            UNKNOWN_ID,
            {
                "session_id": self.session_id,
                "requirement_id": self.requirement_id,
            },
        )
        self.assertEqual(resp.status_code, 404)

    def test_unauthenticated_returns_redirect(self):
        from django.test import Client

        resp = self._post(
            self.permit_id,
            {
                "session_id": self.session_id,
                "requirement_id": self.requirement_id,
            },
            client=Client(),
        )
        self.assertIn(resp.status_code, [302, 403])

    def test_valid_post_creates_resource_and_returns_201(self):
        """A valid POST creates an HcaPermitApplication resource and deletes
        the session drafts."""
        from arches.app.models.models import ResourceInstance

        draft = _make_draft(self.user, self.session_id)
        draft_id = draft.pk

        resp = self._post(
            self.permit_id,
            {
                "session_id": self.session_id,
                "requirement_id": self.requirement_id,
            },
        )
        self.assertEqual(resp.status_code, 201, resp.content)
        data = resp.json()
        self.assertIn("resourceinstanceid", data)

        # Draft was deleted.
        self.assertFalse(
            ResourceInstance.objects.filter(pk=draft_id).exists(),
            "Session draft should have been deleted after submission",
        )
