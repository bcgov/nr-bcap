from bcap.util.bcap_aliases import AbstractAliases


class SiteSubmissionAliases(AbstractAliases):
    ALTERNATE_BCAP_ASIGNEE = "alternate_bcap_asignee"
    ARCHAEOLOGICAL_SITE = "archaeological_site"
    ASSIGNED_TO = "assigned_to"
    ASSOCIATED_SITE_VISIT = "associated_site_visit"
    COMMENTS_TO_LG = "comments_to_lg"
    COMPLETION_DATE = "completion_date"
    DELIVERY_DATE = "delivery_date"
    EXTRACTION_DATA = "extraction_data"
    INFORMATION_PROVIDED = "information_provided"
    OPERATION_DETAILS = "operation_details"
    RECIPIENTS = "recipients"
    REQUESTED_OPERATION = "requested_operation"
    SITE_SUBMISSION_INTERNAL_NOTES = "site_submission_internal_notes"
    SUBMISSION_DATE = "submission_date"
    SUBMISSION_DOCUMENTS = "submission_documents"
    SUBMISSION_INTERNAL_NOTES = "submission_internal_notes"
    SUBMISSION_TYPE = "submission_type"
    SUBMITTING_GOVERNMENT = "submitting_government"
    TOTAL_NUMBER_SUBMITTED = "total_number_submitted"

    @staticmethod
    def get_aliases():
        return AbstractAliases.get_dict(SiteSubmissionAliases)


class SiteSubmissionGroupAliases(AbstractAliases):
    SUBMISSION_DETAILS = "submission_details"
    SUBMITTED_SITES = "submitted_sites"

    @staticmethod
    def get_aliases():
        return AbstractAliases.get_dict(SiteSubmissionGroupAliases)
