from bcap.util.bcap_aliases import AbstractAliases


class EmailSubmissionAliases(AbstractAliases):
    ASSOCIATED_ARCH_SITE = "associated_arch_site"
    ASSOCIATED_PERMIT = "associated_permit"
    ASSOCIATED_SITE_VISIT_N1 = "associated_site_visit_n1"
    EMAIL_ATTACHMENT = "email_attachment"
    EMAIL_DATE = "email_date"
    EMAIL_RECIPIENT = "email_recipient"
    EMAIL_SENDER = "email_sender"
    EMAIL_SUBJECT = "email_subject"
    EXTRACTED_DATA = "extracted_data"
    IS_SITE_UPDATE_FORM = "is_site_update_form"
    SUBMISSION_INTERNAL_NOTES = "submission_internal_notes"

    @staticmethod
    def get_aliases():
        return AbstractAliases.get_dict(EmailSubmissionAliases)


class EmailSubmissionGroupAliases(AbstractAliases):
    EMAIL_METADATA = "email_metadata"

    @staticmethod
    def get_aliases():
        return AbstractAliases.get_dict(EmailSubmissionGroupAliases)
