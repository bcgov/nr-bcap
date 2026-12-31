import { mount } from '@vue/test-utils';
import DetailsSection1 from './DetailsSection1.vue';

// Render slot content so we can inspect the actual dl/ul/table elements.
const stubs = {
    DetailsSection: {
        template: '<div><slot name="sectionContent" /></div>',
    },
    EmptyState: {
        props: ['message'],
        template: '<div class="empty-state">{{ message }}</div>',
    },
};

// ---------------------------------------------------------------------------
// Data builders
// ---------------------------------------------------------------------------

function makeEmail({
    sender = 'alice@example.com',
    date = '2024-05-15',
    subject = 'Test Subject',
    recipients = ['bob@example.com'],
    attachments = [] as unknown[],
} = {}) {
    return {
        aliased_data: {
            email_metadata: {
                aliased_data: {
                    email_sender: { node_value: sender },
                    email_date: { node_value: date },
                    email_subject: { node_value: subject },
                    email_recipient: recipients.map((r) => ({
                        aliased_data: { email_recipient: { node_value: r } },
                    })),
                },
            },
            email_attachment: attachments,
        },
    };
}

function makePlainAttachment(name = 'document.pdf') {
    return {
        tileid: 'tile-plain',
        aliased_data: {
            email_attachment: { node_value: [{ name }] },
            is_site_update_form: { node_value: false },
        },
    };
}

function makeFormAttachment(
    name = 'form.pdf',
    extractedData: Record<string, unknown> | null = null,
) {
    return {
        tileid: 'tile-form',
        aliased_data: {
            email_attachment: { node_value: [{ name }] },
            is_site_update_form: { node_value: true },
            extracted_data: extractedData
                ? { node_value: JSON.stringify(extractedData) }
                : null,
        },
    };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('EmailSubmission DetailsSection1', () => {
    it('renders without error when data is undefined', () => {
        const wrapper = mount(DetailsSection1, {
            props: { data: undefined },
            global: { stubs },
        });
        expect(wrapper.html()).toBeTruthy();
    });

    it('shows email sender, date, subject, and recipient from metadata', () => {
        const wrapper = mount(DetailsSection1, {
            props: { data: makeEmail() },
            global: { stubs },
        });
        const html = wrapper.html();
        expect(html).toContain('alice@example.com');
        expect(html).toContain('2024-05-15');
        expect(html).toContain('Test Subject');
        expect(html).toContain('bob@example.com');
    });

    it('shows EmptyState when metadata is absent', () => {
        const wrapper = mount(DetailsSection1, {
            props: { data: { aliased_data: { email_metadata: null } } },
            global: { stubs },
        });
        expect(wrapper.find('.empty-state').exists()).toBe(true);
    });

    it('shows EmptyState when there are no attachments', () => {
        const wrapper = mount(DetailsSection1, {
            props: { data: makeEmail({ attachments: [] }) },
            global: { stubs },
        });
        expect(wrapper.find('.empty-state').exists()).toBe(true);
    });

    it('renders plain attachment filename in file list', () => {
        const wrapper = mount(DetailsSection1, {
            props: {
                data: makeEmail({
                    attachments: [makePlainAttachment('report.pdf')],
                }),
            },
            global: { stubs },
        });
        expect(wrapper.find('.file-list').exists()).toBe(true);
        expect(wrapper.find('.file-list').text()).toContain('report.pdf');
    });

    it('renders form attachment with Site Update Form badge', () => {
        const wrapper = mount(DetailsSection1, {
            props: {
                data: makeEmail({
                    attachments: [makeFormAttachment('form.pdf')],
                }),
            },
            global: { stubs },
        });
        expect(wrapper.find('.update-form-badge').exists()).toBe(true);
        expect(wrapper.find('.update-form-badge').text()).toContain(
            'Site Update Form',
        );
    });

    it('does not show Site Update Form badge for plain attachments', () => {
        const wrapper = mount(DetailsSection1, {
            props: {
                data: makeEmail({ attachments: [makePlainAttachment()] }),
            },
            global: { stubs },
        });
        expect(wrapper.find('.update-form-badge').exists()).toBe(false);
    });

    it('renders extracted object section as a definition list', () => {
        const extractedData = {
            site_identification: {
                borden_number: 'HfRn-42',
                site_name: 'Test Site',
            },
        };
        const wrapper = mount(DetailsSection1, {
            props: {
                data: makeEmail({
                    attachments: [
                        makeFormAttachment('form.pdf', extractedData),
                    ],
                }),
            },
            global: { stubs },
        });
        expect(wrapper.find('.extracted-dl').exists()).toBe(true);
        expect(wrapper.find('.extracted-dl').text()).toContain('HfRn-42');
    });

    it('renders extracted array section as a table', () => {
        const extractedData = {
            contacts: [
                { name: 'Alice', role: 'PI' },
                { name: 'Bob', role: 'Crew' },
            ],
        };
        const wrapper = mount(DetailsSection1, {
            props: {
                data: makeEmail({
                    attachments: [
                        makeFormAttachment('form.pdf', extractedData),
                    ],
                }),
            },
            global: { stubs },
        });
        expect(wrapper.find('.data-table').exists()).toBe(true);
        const tableText = wrapper.find('.data-table').text();
        expect(tableText).toContain('Alice');
        expect(tableText).toContain('Bob');
    });

    it('renders table column headers from union of array item keys', () => {
        const extractedData = {
            contacts: [
                { name: 'Alice', role: 'PI' },
                { name: 'Bob', role: 'Crew' },
            ],
        };
        const wrapper = mount(DetailsSection1, {
            props: {
                data: makeEmail({
                    attachments: [
                        makeFormAttachment('form.pdf', extractedData),
                    ],
                }),
            },
            global: { stubs },
        });
        const thead = wrapper.find('.data-table thead');
        expect(thead.text()).toContain('Name');
        expect(thead.text()).toContain('Role');
    });

    it('converts snake_case extracted keys to Title Case labels', () => {
        const extractedData = {
            site_identification: { borden_number: 'HfRn-42' },
        };
        const wrapper = mount(DetailsSection1, {
            props: {
                data: makeEmail({
                    attachments: [
                        makeFormAttachment('form.pdf', extractedData),
                    ],
                }),
            },
            global: { stubs },
        });
        expect(wrapper.text()).toContain('Borden Number');
    });

    it('converts snake_case section titles to Title Case', () => {
        const extractedData = {
            site_identification: { borden_number: 'HfRn-42' },
        };
        const wrapper = mount(DetailsSection1, {
            props: {
                data: makeEmail({
                    attachments: [
                        makeFormAttachment('form.pdf', extractedData),
                    ],
                }),
            },
            global: { stubs },
        });
        expect(wrapper.text()).toContain('Site Identification');
    });

    it('renders scalar extracted section as a paragraph', () => {
        const extractedData = { notes: 'Some free text.' };
        const wrapper = mount(DetailsSection1, {
            props: {
                data: makeEmail({
                    attachments: [
                        makeFormAttachment('form.pdf', extractedData),
                    ],
                }),
            },
            global: { stubs },
        });
        expect(wrapper.find('.extracted-scalar').exists()).toBe(true);
        expect(wrapper.find('.extracted-scalar').text()).toContain(
            'Some free text.',
        );
    });

    it('shows EmptyState for form attachment with no extracted data', () => {
        const wrapper = mount(DetailsSection1, {
            props: {
                data: makeEmail({
                    attachments: [makeFormAttachment('form.pdf', null)],
                }),
            },
            global: { stubs },
        });
        expect(wrapper.find('.empty-state').exists()).toBe(true);
    });

    it('renders both plain and form attachments together', () => {
        const wrapper = mount(DetailsSection1, {
            props: {
                data: makeEmail({
                    attachments: [
                        makePlainAttachment('plain.pdf'),
                        makeFormAttachment('form.pdf'),
                    ],
                }),
            },
            global: { stubs },
        });
        expect(wrapper.find('.file-list').text()).toContain('plain.pdf');
        expect(wrapper.find('.update-form-badge').exists()).toBe(true);
    });
});
