import { defineComponent, type Component } from 'vue';
import { mount, flushPromises } from '@vue/test-utils';

const push = vi.fn();
const resolve = vi.fn(
    (location: { name: string; params: Record<string, string> }) => ({
        href: `/plugins/submissions/permitDetails/${location.params.id}`,
    }),
);
vi.mock('vue-router', () => ({
    useRouter: () => ({ push, resolve }),
}));

const fetchDraftCards = vi.fn();
const fetchCompanyDraftCards = vi.fn();
const fetchMyProjects = vi.fn();
const fetchCompanyProjects = vi.fn();
const deleteDraft = vi.fn();
vi.mock('@/bcap/apps/Permit/api.ts', () => ({
    fetchDraftCards: (...args: unknown[]) => fetchDraftCards(...args),
    fetchCompanyDraftCards: (...args: unknown[]) =>
        fetchCompanyDraftCards(...args),
    fetchMyProjects: (...args: unknown[]) => fetchMyProjects(...args),
    fetchCompanyProjects: (...args: unknown[]) => fetchCompanyProjects(...args),
    deleteDraft: (...args: unknown[]) => deleteDraft(...args),
}));

import SubmissionsDashboard from './SubmissionsDashboard.vue';

import ProjectCard from '@/bcgov_arches_common/components/card/ProjectCard.vue';

const CardStub = defineComponent({
    name: 'CenterCard',
    props: {
        label: { type: String, default: '' },
        description: { type: String, default: '' },
        subtitle: { type: String, default: '' },
        route: { type: Object, default: () => ({}) },
    },
    template: '<div class="center-card-stub">{{ label }}</div>',
});

// Panel/Fluid render nothing useful here but must pass their slots through.
const PassThrough = { template: '<div><slot /></div>' };

// Declares `visible` so the test can read it; the auto-stub does not.
const DialogStub = defineComponent({
    name: 'DeleteDialog',
    props: { visible: { type: Boolean, default: false } },
    template: '<div class="dialog-stub"></div>',
});

function makeProject(overrides: Record<string, unknown> = {}) {
    return {
        id: 'res-1',
        is_draft: false,
        status: 'Under Review',
        created_by_name: 'testuser',
        created_date: '2026-03-04T00:00:00Z',
        project_name: 'My Project',
        application_number: 'APP-123',
        submission_type: 'Site Visit',
        industrial_sector: 'Mining',
        permit_id: null,
        permit_number: 'PN-9',
        urgency: 5,
        priority_level: 'High',
        unresolved_messages: 0,
        module_progress: {
            current_module: 'Permit Review',
            completed: 1,
            total: 3,
        },
        ...overrides,
    };
}

// A draft card as the external dashboard returns it.
function makeDraft(overrides: Record<string, unknown> = {}) {
    return {
        id: 'draft-1',
        is_draft: true,
        graph_slug: 'bcap_service_request',
        permit_application_id: '',
        application_number: 'APP-1',
        status: 'Submission Required',
        project_name: 'Draft One',
        submission_type: 'Permit Application - Standard',
        created_by_name: 'Test User',
        created_date: '2026-03-01T00:00:00Z',
        updated_date: '2026-03-02T00:00:00Z',
        unresolved_messages: 0,
        ...overrides,
    };
}

const STUBS = {
    RouterLink: true,
    Card: CardStub,
    Panel: PassThrough,
    Fluid: PassThrough,
    Dialog: DialogStub,
    Button: true,
    SortingBar: true,
    ProgressSpinner: true,
};

async function mountDashboard() {
    const wrapper = mount(SubmissionsDashboard, { global: { stubs: STUBS } });
    await flushPromises();
    return wrapper;
}

async function switchTab(
    wrapper: Awaited<ReturnType<typeof mountDashboard>>,
    tab: string,
) {
    wrapper
        .findComponent({ name: 'SortingBar' })
        .vm.$emit('update:activeTab', tab);
    await flushPromises();
}

// The checkbox that widens the active tab to the company's own cards.
async function includeCompany(
    wrapper: Awaited<ReturnType<typeof mountDashboard>>,
) {
    wrapper
        .findComponent({ name: 'SortingBar' })
        .vm.$emit('update:includeCompany', true);
    await flushPromises();
}

beforeEach(() => {
    localStorage.clear();
    fetchDraftCards.mockReset().mockResolvedValue([]);
    fetchCompanyDraftCards.mockReset().mockResolvedValue([]);
    fetchMyProjects.mockReset().mockResolvedValue([]);
    fetchCompanyProjects.mockReset().mockResolvedValue([]);
    deleteDraft.mockReset().mockResolvedValue(undefined);
    push.mockReset();
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('data loading', () => {
    it('shows the spinner until both requests resolve', async () => {
        fetchDraftCards.mockReturnValue(new Promise(() => {}));
        const wrapper = mount(SubmissionsDashboard, {
            global: { stubs: STUBS },
        });
        await flushPromises();

        expect(wrapper.find('.loading-state').exists()).toBe(true);
        expect(wrapper.find('.tab-content-container').exists()).toBe(false);
    });

    it('clears the spinner when a request fails', async () => {
        fetchMyProjects.mockRejectedValue(new Error('boom'));
        vi.spyOn(console, 'error').mockImplementation(() => {});

        const wrapper = await mountDashboard();

        expect(wrapper.find('.loading-state').exists()).toBe(false);
        expect(wrapper.find('.inline-error').exists()).toBe(true);
    });
});

describe('project cards', () => {
    it('maps a submitted project onto the card props', async () => {
        fetchMyProjects.mockResolvedValue([makeProject()]);
        const wrapper = await mountDashboard();
        await switchTab(wrapper, 'filings');

        const card = wrapper.findComponent(ProjectCard);
        expect(card.props('bodyTitle')).toBe('My Project');
        expect(card.props('bodySubtitle1')).toBe('APP-123');
        expect(card.props('bodySubtitle2')).toBe('Mining');
        expect(card.props('capLabel')).toBe('Under Review');
        expect(card.props('capPriority')).toBe(true);
        expect(card.props('footerName')).toBe('testuser');
    });

    it('labels the submission type, permit and module progress', async () => {
        fetchMyProjects.mockResolvedValue([makeProject()]);
        const wrapper = await mountDashboard();
        await switchTab(wrapper, 'filings');

        const card = wrapper.findComponent(ProjectCard);
        const body = card.props('body') as string[];
        expect(body[0]).toBe('Type: Site Visit');
        expect(body[2]).toBe('Permit: PN-9');
        expect(body[3]).toContain('1/3 modules complete');
    });

    it('omits the type and permit lines when the values are missing', async () => {
        fetchMyProjects.mockResolvedValue([
            makeProject({ submission_type: '', permit_number: '' }),
        ]);
        const wrapper = await mountDashboard();
        await switchTab(wrapper, 'filings');

        const card = wrapper.findComponent(ProjectCard);
        const body = card.props('body') as string[];
        expect(body[0]).toBe('');
        expect(body[1]).toBe('');
    });

    it('opens the permit details in a named window on click', async () => {
        fetchMyProjects.mockResolvedValue([makeProject()]);
        const windowOpen = vi
            .spyOn(window, 'open')
            .mockImplementation(() => null);
        const wrapper = await mountDashboard();
        await switchTab(wrapper, 'filings');

        await wrapper.findComponent(ProjectCard).trigger('click');

        expect(windowOpen).toHaveBeenCalledWith(
            `/plugins/submissions/permitDetails/res-1`,
            'APP-123',
        );
        windowOpen.mockRestore();
    });

    it('filters projects by the search query', async () => {
        fetchMyProjects.mockResolvedValue([
            makeProject({ id: 'a', project_name: 'Bridge Survey' }),
            makeProject({ id: 'b', project_name: 'Quarry Dig' }),
        ]);
        const wrapper = await mountDashboard();
        await switchTab(wrapper, 'filings');

        wrapper
            .findComponent({ name: 'SortingBar' })
            .vm.$emit('update:search', 'quarry');
        await flushPromises();

        const titles = wrapper
            .findAllComponents(ProjectCard)
            .map((card) => card.props('bodyTitle'));
        expect(titles).toEqual(['Quarry Dig']);
    });

    it('searches the application number, permit number, type and sector too', async () => {
        const matches = async (query: string) => {
            fetchMyProjects.mockResolvedValue([
                makeProject({
                    id: 'a',
                    project_name: 'Bridge Survey',
                    application_number: 'APP-777',
                    permit_number: 'PN-42',
                    submission_type: 'Site Visit',
                    industrial_sector: 'Forestry',
                }),
                makeProject({
                    id: 'b',
                    project_name: 'Unrelated',
                    application_number: 'APP-000',
                    permit_number: 'PN-0',
                    submission_type: 'Alteration',
                    industrial_sector: 'Mining',
                }),
            ]);
            const wrapper = await mountDashboard();
            await switchTab(wrapper, 'filings');
            wrapper
                .findComponent({ name: 'SortingBar' })
                .vm.$emit('update:search', query);
            await flushPromises();
            return wrapper
                .findAllComponents(ProjectCard)
                .map((card) => card.props('bodyTitle'));
        };

        expect(await matches('app-777')).toEqual(['Bridge Survey']);
        expect(await matches('PN-42')).toEqual(['Bridge Survey']);
        expect(await matches('site visit')).toEqual(['Bridge Survey']);
        expect(await matches('forestry')).toEqual(['Bridge Survey']);
    });

    it('swaps in the company scope when the company checkbox is on', async () => {
        fetchMyProjects.mockResolvedValue([
            makeProject({ id: 'mine', project_name: 'Mine' }),
        ]);
        // The company scope already carries the user's own cards back.
        fetchCompanyProjects.mockResolvedValue([
            makeProject({ id: 'mine', project_name: 'Mine' }),
            makeProject({ id: 'theirs', project_name: 'Colleague App' }),
        ]);
        const wrapper = await mountDashboard();
        await switchTab(wrapper, 'filings');

        await includeCompany(wrapper);

        const titles = wrapper
            .findAllComponents(ProjectCard)
            .map((card) => card.props('bodyTitle'));
        expect(titles).toEqual(['Mine', 'Colleague App']);
        const bar = wrapper.findComponent({ name: 'SortingBar' });
        expect(bar.props('shown')).toBe(2);
        expect(bar.props('total')).toBe(2);
    });

    it('names the empty state after the scope', async () => {
        const wrapper = await mountDashboard();

        await switchTab(wrapper, 'filings');
        expect(wrapper.text()).toContain('No submitted projects found.');

        await includeCompany(wrapper);
        expect(wrapper.text()).toContain('No company projects found.');
    });
});

describe('drafts', () => {
    it('labels each draft card with its project name and filing type', async () => {
        fetchDraftCards.mockResolvedValue([
            makeDraft(),
            makeDraft({ id: 'draft-2', project_name: 'Draft Two' }),
        ]);
        const wrapper = await mountDashboard();

        const cards = wrapper.findAllComponents(ProjectCard);
        expect(cards.map((card) => card.props('bodyTitle'))).toEqual([
            'Draft One',
            'Draft Two',
        ]);
        // The filing type comes off the card, not a static draft label.
        expect((cards[0].props('body') as string[])[0]).toBe(
            'Type: Permit Application - Standard',
        );
    });

    it('shows the unresolved message count on a draft card', async () => {
        fetchDraftCards.mockResolvedValue([
            makeDraft({ unresolved_messages: 3 }),
        ]);
        const wrapper = await mountDashboard();

        expect(wrapper.findComponent(ProjectCard).props('unreadMessages')).toBe(
            3,
        );
    });

    it('filters drafts to those with unresolved messages', async () => {
        fetchDraftCards.mockResolvedValue([
            makeDraft({ id: 'draft-1', project_name: 'Open' }),
            makeDraft({
                id: 'draft-2',
                project_name: 'Waiting',
                unresolved_messages: 2,
            }),
        ]);
        const wrapper = await mountDashboard();

        const bar = wrapper.findComponent({ name: 'SortingBar' });
        expect(bar.props('messagesOnlyLabel')).toBe('Unresolved messages only');
        bar.vm.$emit('update:messagesOnly', true);
        await flushPromises();

        expect(
            wrapper
                .findAllComponents(ProjectCard)
                .map((card) => card.props('bodyTitle')),
        ).toEqual(['Waiting']);
    });

    it('names and resumes a module draft through its own workflow', async () => {
        fetchDraftCards.mockResolvedValue([
            makeDraft({
                id: 'draft-3',
                graph_slug: 'document_submission',
                project_name: '',
                submission_type: '',
            }),
        ]);
        const wrapper = await mountDashboard();

        const card = wrapper.findComponent(ProjectCard);
        expect(card.props('bodyTitle')).toBe('Document Submission');
        expect((card.props('body') as string[])[0]).toBe(
            'Type: Document Submission Draft',
        );
        // The permit it hangs off, so the card says what it belongs to.
        expect(card.props('bodySubtitle1')).toBe('APP-1');
        expect(card.props('route')).toEqual({
            name: 'documentSubmission',
            query: { draftId: 'draft-3' },
        });
    });

    it('still names the module when the card carries its permit details', async () => {
        fetchDraftCards.mockResolvedValue([
            makeDraft({
                id: 'draft-4',
                graph_slug: 'document_submission',
                permit_application_id: 'permit-1',
                // Both inherited from the parent permit application.
                project_name: 'Big Project',
                submission_type: 'Permit Application - Standard',
            }),
        ]);
        const wrapper = await mountDashboard();

        const card = wrapper.findComponent(ProjectCard);
        expect(card.props('bodyTitle')).toBe('Document Submission');
        expect((card.props('body') as string[])[0]).toBe(
            'Type: Document Submission Draft',
        );
        // The permit exists, so the card opens its filing summary with the
        // draft's own section expanded.
        expect(card.props('route')).toEqual({
            name: 'permitDetails',
            params: { id: 'permit-1' },
            query: { draft: 'draft-4' },
        });
    });

    it('opens the confirmation dialog from the delete button', async () => {
        fetchDraftCards.mockResolvedValue([makeDraft()]);
        const wrapper = await mountDashboard();

        await wrapper.find('.draft-delete-btn').trigger('click');

        expect(wrapper.findComponent(DialogStub).props('visible')).toBe(true);
        // Opening the dialog must not delete anything on its own.
        expect(deleteDraft).not.toHaveBeenCalled();
    });
});

describe('draft card labels', () => {
    it('uses an untitled fallback when a draft has no project name', async () => {
        fetchDraftCards.mockResolvedValue([
            makeDraft({ project_name: '', submission_type: '' }),
        ]);
        const wrapper = await mountDashboard();
        expect(wrapper.findComponent(ProjectCard).props('bodyTitle')).toBe(
            'Untitled Service Request',
        );
    });

    it('falls back to a label-based description when submission type is absent', async () => {
        fetchDraftCards.mockResolvedValue([makeDraft({ submission_type: '' })]);
        const wrapper = await mountDashboard();
        expect(
            (wrapper.findComponent(ProjectCard).props('body') as string[])[0],
        ).toBe('Type: Service Request Draft');
    });

    it('labels a service request draft as Service Request', async () => {
        fetchDraftCards.mockResolvedValue([
            makeDraft({
                graph_slug: 'bcap_service_request',
                project_name: '',
                submission_type: '',
            }),
        ]);
        const wrapper = await mountDashboard();
        expect(wrapper.findComponent(ProjectCard).props('bodyTitle')).toBe(
            'Untitled Service Request',
        );
    });

    it('routes to the base module workflow when no module matches the slug', async () => {
        fetchDraftCards.mockResolvedValue([
            makeDraft({
                graph_slug: 'bcap_message',
                permit_application_id: '',
            }),
        ]);
        const wrapper = await mountDashboard();
        expect(wrapper.findComponent(ProjectCard).props('route')).toEqual({
            name: 'baseModule',
            query: { draftId: 'draft-1' },
        });
    });
});

describe('draft filtering', () => {
    it('filters drafts by the search query', async () => {
        fetchDraftCards.mockResolvedValue([
            makeDraft({ id: 'd1', project_name: 'Forest Survey' }),
            makeDraft({ id: 'd2', project_name: 'River Dig' }),
        ]);
        const wrapper = await mountDashboard();
        wrapper
            .findComponent({ name: 'SortingBar' })
            .vm.$emit('update:search', 'forest');
        await flushPromises();
        expect(
            wrapper
                .findAllComponents(ProjectCard)
                .map((c) => c.props('bodyTitle')),
        ).toEqual(['Forest Survey']);
    });

    it('swaps to company drafts when the company toggle is on', async () => {
        fetchDraftCards.mockResolvedValue([
            makeDraft({ id: 'mine', project_name: 'My Draft' }),
        ]);
        fetchCompanyDraftCards.mockResolvedValue([
            makeDraft({ id: 'mine', project_name: 'My Draft' }),
            makeDraft({ id: 'theirs', project_name: 'Colleague Draft' }),
        ]);
        const wrapper = await mountDashboard();
        await includeCompany(wrapper);
        expect(
            wrapper
                .findAllComponents(ProjectCard)
                .map((c) => c.props('bodyTitle')),
        ).toEqual(['My Draft', 'Colleague Draft']);
    });
});

describe('project card filtering', () => {
    it('filters projects to those with unresolved messages when messagesOnly is on', async () => {
        fetchMyProjects.mockResolvedValue([
            makeProject({ id: 'a', project_name: 'Normal' }),
            makeProject({
                id: 'b',
                project_name: 'Has Message',
                unresolved_messages: 2,
            }),
        ]);
        const wrapper = await mountDashboard();
        await switchTab(wrapper, 'filings');
        wrapper
            .findComponent({ name: 'SortingBar' })
            .vm.$emit('update:messagesOnly', true);
        await flushPromises();
        expect(
            wrapper
                .findAllComponents(ProjectCard)
                .map((c) => c.props('bodyTitle')),
        ).toEqual(['Has Message']);
    });

    it('shows the organization in the project card body', async () => {
        fetchMyProjects.mockResolvedValue([
            makeProject({ organization: 'Mining Corp' }),
        ]);
        const wrapper = await mountDashboard();
        await switchTab(wrapper, 'filings');
        expect(
            (wrapper.findComponent(ProjectCard).props('body') as string[])[4],
        ).toBe('Organization: Mining Corp');
    });
});

describe('delete draft', () => {
    it('calls deleteDraft and removes the card after confirmation', async () => {
        fetchDraftCards.mockResolvedValue([makeDraft()]);
        const DialogWithFooter: Component = defineComponent({
            props: {
                visible: Boolean,
                closable: Boolean,
                header: String,
                modal: Boolean,
            },
            template: '<div class="dialog-stub"><slot name="footer" /></div>',
        });
        const wrapper = mount(SubmissionsDashboard, {
            global: { stubs: { ...STUBS, Dialog: DialogWithFooter } },
        });
        await flushPromises();

        await wrapper.find('.draft-delete-btn').trigger('click');
        const confirmBtn = wrapper
            .findAll('button-stub')
            .find((b) => b.attributes('label') === 'Delete');
        await confirmBtn!.trigger('click');
        await flushPromises();

        expect(deleteDraft).toHaveBeenCalledWith(
            'bcap_service_request',
            'draft-1',
        );
        expect(wrapper.findAllComponents(ProjectCard)).toHaveLength(0);
    });
});

describe('refresh', () => {
    it('reloads all card data when SortingBar emits refresh', async () => {
        const wrapper = await mountDashboard();
        expect(fetchDraftCards).toHaveBeenCalledTimes(1);
        wrapper.findComponent({ name: 'SortingBar' }).vm.$emit('refresh');
        await flushPromises();
        expect(fetchDraftCards).toHaveBeenCalledTimes(2);
    });
});

describe('tab persistence', () => {
    it('starts on drafts and remembers the chosen tab', async () => {
        const wrapper = await mountDashboard();
        await switchTab(wrapper, 'filings');

        expect(localStorage.getItem('bcap.externalDashboard.tab')).toBe(
            'filings',
        );
    });

    it('restores a stored tab on mount', async () => {
        localStorage.setItem('bcap.externalDashboard.tab', 'filings');
        fetchMyProjects.mockResolvedValue([makeProject()]);

        const wrapper = await mountDashboard();

        expect(wrapper.findComponent(ProjectCard).exists()).toBe(true);
    });

    it('ignores an unrecognised stored tab', async () => {
        localStorage.setItem('bcap.externalDashboard.tab', 'nonsense');
        fetchDraftCards.mockResolvedValue([makeDraft()]);

        const wrapper = await mountDashboard();

        expect(wrapper.findAll('.draft-card-wrapper')).toHaveLength(1);
    });
});
