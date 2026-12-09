from bcap.util.bcap_aliases import GraphSlugs
from bcap.util.aliases.email_submission import (
    EmailSubmissionAliases as aliases,
)
from bcgov_arches_common.util.bc_primary_descriptors_function import (
    BCPrimaryDescriptorsFunction,
)
from bcgov_arches_common.util.graph_lookup import GraphLookup

details = {
    "functionid": "60000000-0000-0000-0000-000000001005",
    "name": "BCAP Email Submission Descriptors",
    "type": "primarydescriptors",
    "modulename": "bcap_email_submission_descriptors.py",
    "description": "Function that provides the primary descriptors for BC Heritage Email Submissions",
    "defaultconfig": {
        "module": "arches_bcap.functions.bcap_email_submission_descriptors",
        "class_name": "BCAPEmailSubmissionDescriptors",
        "descriptor_types": {
            "name": {},
            "description": {},
            "map_popup": {},
        },
    },
    "classname": "BCAPEmailSubmissionDescriptors",
    "component": "views/components/functions/bcap-site-submission-descriptors",
}


class BCAPEmailSubmissionDescriptors(BCPrimaryDescriptorsFunction):
    # For Name part of descriptor
    _graph_slug = GraphSlugs.EMAIL_SUBMISSION
    _graph_lookup = None

    _name_nodes = [aliases.EMAIL_SENDER, aliases.EMAIL_DATE]
    _card_nodes = [
        aliases.EMAIL_SUBJECT,
        aliases.SUBMISSION_INTERNAL_NOTES,
    ]

    # Initializes the static nodes and datatypes data
    def __init__(self):
        super(BCPrimaryDescriptorsFunction).__init__()
        self._graph_lookup = GraphLookup(
            BCAPEmailSubmissionDescriptors._graph_slug,
            BCAPEmailSubmissionDescriptors._name_nodes
            + BCAPEmailSubmissionDescriptors._card_nodes,
        )

    def get_primary_descriptor_from_nodes(
        self, resource, config, context=None, descriptor=None
    ):
        return_value = ""

        try:
            if descriptor == "name":
                return self._get_email_submission_name(resource)

            for node_alias in self._card_nodes:
                value = self.get_value_from_node(
                    self._graph_lookup.get_node(node_alias),
                    self._graph_lookup.get_datatype(node_alias),
                    resource,
                )
                if value:
                    return_value += self.format_value(
                        self._graph_lookup.get_node(node_alias).name, value, True
                    )

            return return_value

        except ValueError as e:
            print(e, "invalid nodegroupid participating in descriptor function.")

    def _get_email_submission_name(self, resource):
        email_sender = self.get_value_from_node(
            self._graph_lookup.get_node(self._name_nodes[0]),
            self._graph_lookup.get_datatype(self._name_nodes[0]),
            resource,
        )

        email_date = self.get_value_from_node(
            self._graph_lookup.get_node(self._name_nodes[1]),
            self._graph_lookup.get_datatype(self._name_nodes[1]),
            resource,
        )

        return "%s > %s" % (email_sender, email_date)
