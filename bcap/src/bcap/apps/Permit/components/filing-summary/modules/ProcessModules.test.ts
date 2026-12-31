import { defineComponent } from 'vue';
import { mount, flushPromises } from '@vue/test-utils';
import type { PermitApplicationProcessModuleTile } from '@/bcap/client/types.gen.ts';

const notifyError = vi.hoisted(() => vi.fn());
const notifyWarn = vi.hoisted(() => vi.fn());
// Spread the real module: the error paths below use its inlineMessage.
vi.mock('@/bcap/notify.ts', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/bcap/notify.ts')>()),
    notifyError,
    notifyWarn,
}));

const routerMock = vi.hoisted(() => ({
    query: {} as Record<string, string>,
    push: vi.fn(),
}));
vi.mock('vue-router', () => ({
    useRoute: () => ({ query: routerMock.query }),
    useRouter: () => ({ push: routerMock.push }),
}));

const api = vi.hoisted(() => ({
    patchModuleOrder: vi.fn(),
    fetchRequirementDetails: vi.fn(),
    removeModuleAndRequirements: vi.fn(),
    reorderModuleRequirements: vi.fn(),
    addBlankRequirement: vi.fn(),
    removeRequirement: vi.fn(),
    setModuleCompleted: vi.fn(),
    setRequirementStatus: vi.fn(),
    setRequirementAssignee: vi.fn(),
    fetchAssignableContributors: vi.fn().mockResolvedValue([]),
    clearCertificationDrafts: vi.fn().mockResolvedValue(undefined),
    // The message store badges unresolved counts per module on mount, and
    // loads each opened module's requirement threads alongside their details.
    getSubmissionModulesUnresolvedCounts: vi.fn().mockResolvedValue([]),
    getThreadsForResources: vi.fn().mockResolvedValue(new Map()),
}));
vi.mock('@/bcap/apps/Permit/api.ts', () => api);

import ProcessModules from '@/bcap/apps/Permit/components/filing-summary/modules/ProcessModules.vue';

// PrimeVue accordion/dialog stubs that always render their slots, so content is
// asserted without driving the real open/close behavior.
const slotStub = (name: string) =>
    defineComponent({
        name,
        template: '<div><slot></slot></div>',
    });
const stubs = {
    Accordion: slotStub('Accordion'),
    AccordionPanel: slotStub('AccordionPanel'),
    AccordionHeader: slotStub('AccordionHeader'),
    AccordionContent: slotStub('AccordionContent'),
    Dialog: slotStub('Dialog'),
    Select: defineComponent({
        name: 'SelectStub',
        props: { modelValue: { type: String, default: '' } },
        emits: ['update:modelValue'],
        template: '<div class="req-assignee-select"></div>',
    }),
};

// A module tile in the aliased_data shape the component reads. requirements is a
// list of [name, resourceId, order, assignee] tuples.
type Req = {
    name: string;
    resourceId: string;
    order: number;
    assignee?: string;
};
const moduleTile = (opts: {
    tileid?: string;
    name?: string;
    moduleId?: string;
    order?: number;
    completedDate?: string;
    requirements?: Req[];
}): PermitApplicationProcessModuleTile =>
    ({
        tileid: opts.tileid ?? 't1',
        aliased_data: {
            module_name: opts.name ? { display_value: opts.name } : undefined,
            module_id: opts.moduleId
                ? { display_value: opts.moduleId }
                : undefined,
            module_order: { node_value: opts.order ?? 1 },
            module_completed_date: opts.completedDate
                ? { display_value: opts.completedDate }
                : undefined,
            process_requirement: (opts.requirements ?? []).map((r) => ({
                aliased_data: {
                    process_requirement_order: { node_value: r.order },
                    process_requirement: {
                        display_value: r.name,
                        node_value: [{ resourceId: r.resourceId }],
                    },
                    ministry_assignee: r.assignee
                        ? { display_value: r.assignee }
                        : undefined,
                },
            })),
        },
    }) as unknown as PermitApplicationProcessModuleTile;

import { requirementDetail } from '@/bcap/apps/Permit/components/filing-summary/modules/testFixtures.ts';
import {
    clearRequirementCache,
    type RequirementItem,
} from '@/bcap/apps/Permit/components/filing-summary/modules/moduleRows.ts';

function mountModules(props: Record<string, unknown>) {
    return mount(ProcessModules, {
        props: {
            permitId: 'permit-1',
            adminTileId: 'admin-1',
            ...props,
        },
        global: { stubs },
    });
}

beforeEach(() => {
    routerMock.query = {};
    routerMock.push.mockReset();
    notifyError.mockClear();
    notifyWarn.mockClear();
    Object.values(api).forEach((fn) => fn.mockReset());
    api.fetchRequirementDetails.mockResolvedValue([]);
    api.removeModuleAndRequirements.mockResolvedValue(undefined);
    api.addBlankRequirement.mockResolvedValue(undefined);
    api.removeRequirement.mockResolvedValue(undefined);
    api.patchModuleOrder.mockResolvedValue(undefined);
    api.setModuleCompleted.mockResolvedValue(undefined);
    api.setRequirementStatus.mockResolvedValue(undefined);
    api.setRequirementAssignee.mockResolvedValue(undefined);
    // The reset above drops the hoisted default; without a list the staff
    // assignee control renders nothing and takes its requirement row with it.
    api.fetchAssignableContributors.mockResolvedValue([]);
    api.clearCertificationDrafts.mockResolvedValue(undefined);
    api.getSubmissionModulesUnresolvedCounts.mockResolvedValue([]);
    api.getThreadsForResources.mockResolvedValue(new Map());
    sessionStorage.clear();
    clearRequirementCache();
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('ProcessModules rendering', () => {
    it('renders nothing when there are no modules', () => {
        const wrapper = mountModules({ modules: [] });
        expect(wrapper.find('.submitted-modules').exists()).toBe(false);
    });

    it('skips tiles missing a tileid or module name', () => {
        const wrapper = mountModules({
            modules: [
                moduleTile({ tileid: 'ok', name: 'Good', order: 1 }),
                moduleTile({ tileid: '', name: 'NoTile', order: 2 }),
                moduleTile({ tileid: 'x', name: undefined, order: 3 }),
            ],
        });
        expect(wrapper.findAll('.module-panel')).toHaveLength(1);
        expect(wrapper.find('.module-name').text()).toBe('Good');
    });

    it('orders modules by module_order and shows the module id', () => {
        const wrapper = mountModules({
            modules: [
                moduleTile({
                    tileid: 'b',
                    name: 'Second',
                    order: 2,
                    moduleId: 'INV-2',
                    completedDate: '2026-02-02',
                }),
                moduleTile({ tileid: 'a', name: 'First', order: 1 }),
            ],
        });
        const names = wrapper.findAll('.module-name').map((n) => n.text());
        expect(names).toEqual(['First', 'Second']);
        expect(wrapper.find('.module-id').text()).toContain('INV-2');
    });

    it('lists requirements sorted by order', async () => {
        const wrapper = mountModules({
            modules: [
                moduleTile({
                    tileid: 'm',
                    name: 'Mod',
                    requirements: [
                        { name: 'Beta', resourceId: 'r-b', order: 2 },
                        { name: 'Alpha', resourceId: 'r-a', order: 1 },
                    ],
                }),
            ],
            // Staff so the internal-visibility filter (which hides requirements
            // until their details load) doesn't suppress the list.
            isStaff: true,
        });
        // Let the detail fetch settle so the list renders instead of the
        // loading note.
        await flushPromises();
        const names = wrapper.findAll('.requirement-name').map((n) => n.text());
        expect(names).toEqual(['Alpha', 'Beta']);
    });

    it('shows an empty note for a module with no requirements', () => {
        const wrapper = mountModules({
            modules: [moduleTile({ tileid: 'm', name: 'Mod' })],
        });
        expect(wrapper.find('.empty-note').text()).toContain(
            'No process requirements on this module',
        );
    });
});

describe('ProcessModules requirement detail loading', () => {
    it('fetches details for referenced requirements and links checklists', async () => {
        api.fetchRequirementDetails.mockResolvedValue([
            requirementDetail({
                id: 'r-1',
                type: 'Checklist',
                processStatus: 'Completed',
            }),
        ]);
        const wrapper = mountModules({
            modules: [
                moduleTile({
                    tileid: 'm',
                    name: 'Mod',
                    requirements: [
                        { name: 'Req', resourceId: 'r-1', order: 1 },
                    ],
                }),
            ],
            isStaff: true,
        });
        await flushPromises();

        expect(api.fetchRequirementDetails).toHaveBeenCalledWith(['r-1']);
        expect(wrapper.find('.requirement-meta').text()).toContain('Checklist');
        // A checklist type surfaces the fill-out link built from arches.urls.
        // Scoped to the requirement so the summary's "View submission" link
        // (also a .req-action) isn't picked up first.
        const fill = wrapper.find('.requirement-item a.req-action');
        expect(fill.attributes('href')).toBe(
            '/plugins/internal-permit-dashboard/checklist?id=r-1&permit=permit-1',
        );
        // A satisfied requirement reads as complete.
        expect(wrapper.find('.requirement-status').classes()).toContain(
            'is-complete',
        );
        expect(wrapper.find('.requirement-status').text()).toBe('Complete');
    });

    it("loads the requirements' threads in one call without waiting on their details", async () => {
        api.fetchRequirementDetails.mockReturnValue(new Promise(() => {}));
        mountModules({
            modules: [
                moduleTile({
                    name: 'Mod',
                    requirements: [
                        { name: 'Req', resourceId: 'r-1', order: 1 },
                    ],
                }),
            ],
        });
        await flushPromises();

        expect(api.getThreadsForResources).toHaveBeenCalledWith(['r-1'], false);
    });

    it('opening another module loads only its own threads', async () => {
        const wrapper = mountModules({
            modules: [
                moduleTile({
                    tileid: 'a',
                    name: 'Mod A',
                    order: 1,
                    requirements: [
                        { name: 'Req', resourceId: 'r-1', order: 1 },
                    ],
                }),
                moduleTile({
                    tileid: 'b',
                    name: 'Mod B',
                    order: 2,
                    requirements: [
                        { name: 'Req', resourceId: 'r-2', order: 1 },
                    ],
                }),
            ],
        });
        await flushPromises();
        const vm = wrapper.vm as unknown as { ui: { openPanels: string[] } };

        vm.ui.openPanels = ['a', 'b'];
        await flushPromises();

        expect(api.getThreadsForResources.mock.calls).toEqual([
            [['r-1'], false],
            [['r-2'], false],
        ]);
    });

    // Requirement details and unresolved badges share one slot above the accordion.
    it('reports a failed detail load in the one error slot', async () => {
        api.fetchRequirementDetails.mockRejectedValue(new Error('boom'));
        const wrapper = mountModules({
            modules: [
                moduleTile({
                    tileid: 'm',
                    name: 'Mod',
                    requirements: [
                        { name: 'Req', resourceId: 'r-1', order: 1 },
                    ],
                }),
            ],
        });
        await flushPromises();

        expect(wrapper.find('.inline-error').text()).toContain(
            'Some module details could not be loaded.',
        );
    });

    it('reports a failed unresolved count in that same slot', async () => {
        api.getSubmissionModulesUnresolvedCounts.mockRejectedValue(
            new Error('boom'),
        );
        const wrapper = mountModules({
            modules: [moduleTile({ tileid: 'm', name: 'Mod' })],
        });
        await flushPromises();

        expect(wrapper.findAll('.inline-error')).toHaveLength(1);
        expect(wrapper.find('.inline-error').text()).toContain(
            'Unresolved message counts could not be loaded.',
        );
    });

    it('does not fetch when no requirement has a resource id', async () => {
        mountModules({
            modules: [
                moduleTile({
                    tileid: 'm',
                    name: 'Mod',
                    requirements: [{ name: 'Req', resourceId: '', order: 1 }],
                }),
            ],
        });
        await flushPromises();
        expect(api.fetchRequirementDetails).not.toHaveBeenCalled();
    });

    it('shows internal requirements to applicants too', async () => {
        api.fetchRequirementDetails.mockResolvedValue([
            requirementDetail({ id: 'r-pub', internal: false }),
            requirementDetail({ id: 'r-int', internal: true }),
        ]);
        const wrapper = mountModules({
            modules: [
                moduleTile({
                    tileid: 'm',
                    name: 'Mod',
                    requirements: [
                        { name: 'Public', resourceId: 'r-pub', order: 1 },
                        { name: 'Internal', resourceId: 'r-int', order: 2 },
                    ],
                }),
            ],
            isStaff: false,
        });
        await flushPromises();

        const names = wrapper.findAll('.requirement-name').map((n) => n.text());
        expect(names).toEqual(['Public', 'Internal']);
    });

    it('shows internal requirements to staff', async () => {
        api.fetchRequirementDetails.mockResolvedValue([
            requirementDetail({ id: 'r-pub2', internal: false }),
            requirementDetail({ id: 'r-int2', internal: true }),
        ]);
        const wrapper = mountModules({
            modules: [
                moduleTile({
                    tileid: 'm',
                    name: 'Mod',
                    requirements: [
                        { name: 'Public', resourceId: 'r-pub2', order: 1 },
                        { name: 'Internal', resourceId: 'r-int2', order: 2 },
                    ],
                }),
            ],
            isStaff: true,
        });
        await flushPromises();

        expect(wrapper.findAll('.requirement-name')).toHaveLength(2);
    });
});

describe('ProcessModules staff controls', () => {
    const staffModule = () =>
        moduleTile({
            tileid: 'm1',
            name: 'Investigation',
            moduleId: 'INV-1',
            requirements: [{ name: 'Req', resourceId: 'r-9', order: 1 }],
        });

    it('hides staff-only controls for applicants', () => {
        const wrapper = mountModules({
            modules: [staffModule()],
            isStaff: false,
        });
        expect(wrapper.find('.drag-handle').exists()).toBe(false);
        expect(wrapper.find('.module-remove').exists()).toBe(false);
        expect(wrapper.find('.add-req-btn').exists()).toBe(false);
    });

    it('confirming module removal deletes it and emits changed', async () => {
        const wrapper = mountModules({
            modules: [staffModule()],
            isStaff: true,
        });
        const vm = wrapper.vm as unknown as {
            moduleRemove: {
                open: (row: { tileid: string }) => void;
                confirm: () => Promise<void>;
                state: { visible: boolean };
            };
        };

        vm.moduleRemove.open({ tileid: 'm1' });
        await vm.moduleRemove.confirm();

        expect(api.removeModuleAndRequirements).toHaveBeenCalledWith(
            'permit-1',
            'm1',
        );
        expect(wrapper.emitted('changed')).toHaveLength(1);
    });

    it('adding a requirement calls the api and emits changed', async () => {
        const wrapper = mountModules({
            modules: [staffModule()],
            isStaff: true,
        });
        const vm = wrapper.vm as unknown as {
            onAddRequirement: (row: { tileid: string }) => Promise<void>;
        };
        await vm.onAddRequirement({ tileid: 'm1' });
        expect(api.addBlankRequirement).toHaveBeenCalledWith('permit-1', 'm1');
        expect(wrapper.emitted('changed')).toHaveLength(1);
    });

    it('confirming requirement removal calls the api and emits changed', async () => {
        const wrapper = mountModules({
            modules: [staffModule()],
            isStaff: true,
        });
        const vm = wrapper.vm as unknown as {
            reqRemove: {
                open: (payload: unknown) => void;
                confirm: () => Promise<void>;
            };
        };
        vm.reqRemove.open({
            row: { tileid: 'm1' },
            requirement: { resourceId: 'r-9' },
        });
        await vm.reqRemove.confirm();
        expect(api.removeRequirement).toHaveBeenCalledWith(
            'permit-1',
            'm1',
            'r-9',
        );
        expect(wrapper.emitted('changed')).toHaveLength(1);
    });

    it('toggling module completion sends the flipped flag and emits changed', async () => {
        const wrapper = mountModules({
            modules: [staffModule()],
            isStaff: true,
        });
        const vm = wrapper.vm as unknown as {
            state: { rows: { tileid: string; isCompleted: boolean }[] };
            onToggleCompleted: (row: {
                tileid: string;
                isCompleted: boolean;
            }) => Promise<void>;
        };
        const row = vm.state.rows[0];
        expect(row.isCompleted).toBe(false);
        await vm.onToggleCompleted(row);

        expect(api.setModuleCompleted).toHaveBeenCalledWith(
            'permit-1',
            'm1',
            true,
        );
        expect(wrapper.emitted('changed')).toHaveLength(1);
    });

    it('toggling a requirement completes it and updates the row in place', async () => {
        const wrapper = mountModules({
            modules: [staffModule()],
            isStaff: true,
        });
        const vm = wrapper.vm as unknown as {
            onToggleRequirement: (r: {
                resourceId: string;
                processStatus: string | null;
            }) => Promise<void>;
        };
        const requirement = { resourceId: 'r-9', processStatus: 'Required' };
        await vm.onToggleRequirement(requirement);

        expect(api.setRequirementStatus).toHaveBeenCalledWith(
            'r-9',
            'Completed',
        );
        // The row flips locally so the status icon updates without a reload.
        expect(requirement.processStatus).toBe('Completed');
    });

    it('tells the user when a write fails, leaving the row alone', async () => {
        const failure = new Error('nope');
        api.setRequirementStatus.mockRejectedValue(failure);
        const wrapper = mountModules({
            modules: [staffModule()],
            isStaff: true,
        });
        const vm = wrapper.vm as unknown as {
            onToggleRequirement: (r: {
                resourceId: string;
                processStatus: string | null;
            }) => Promise<void>;
        };
        const requirement = { resourceId: 'r-9', processStatus: 'Required' };
        await vm.onToggleRequirement(requirement);

        expect(requirement.processStatus).toBe('Required');
        expect(notifyError).toHaveBeenCalledWith(
            'Failed to change requirement status',
            failure,
        );
    });

    it('persisting order renumbers rows and patches every tile', async () => {
        const wrapper = mountModules({
            modules: [
                moduleTile({
                    tileid: 'a',
                    name: 'A',
                    moduleId: 'A-1',
                    order: 1,
                }),
                moduleTile({
                    tileid: 'b',
                    name: 'B',
                    moduleId: 'B-1',
                    order: 2,
                }),
            ],
            isStaff: true,
        });
        const vm = wrapper.vm as unknown as {
            state: { rows: { tileid: string; order: number }[] };
            persistOrder: () => Promise<void>;
        };
        // Simulate a completed drag: B now sits before A.
        vm.state.rows = [vm.state.rows[1], vm.state.rows[0]];
        await vm.persistOrder();

        expect(api.patchModuleOrder).toHaveBeenCalledWith(
            'permit-1',
            'admin-1',
            [
                { tileid: 'b', order: 1, name: 'B', moduleId: 'B-1' },
                { tileid: 'a', order: 2, name: 'A', moduleId: 'A-1' },
            ],
        );
    });
});

describe('ProcessModules assignment', () => {
    const staffModule = () =>
        moduleTile({
            tileid: 'm1',
            name: 'Investigation',
            requirements: [{ name: 'Req', resourceId: 'r-9', order: 1 }],
        });

    const GRACE = { id: 'c-1', name: 'Hopper, Grace' };
    const ALAN = { id: 'c-2', name: 'Turing, Alan' };

    type AssignVm = {
        state: { assignees: { id: string; name: string }[] };
        loadAssignees: () => Promise<void>;
        onAssignRequirement: (
            row: { tileid: string },
            requirement: Record<string, unknown>,
            contributorId: string | null,
        ) => Promise<void>;
    };

    const mountStaff = async (assignees = [GRACE, ALAN]) => {
        api.fetchAssignableContributors.mockResolvedValue(assignees);
        const wrapper = mountModules({
            modules: [staffModule()],
            isStaff: true,
        });
        await flushPromises();
        return wrapper.vm as unknown as AssignVm;
    };

    it('loads the contributor list once for staff on mount', async () => {
        const vm = await mountStaff();

        await vm.loadAssignees();

        expect(api.fetchAssignableContributors).toHaveBeenCalledTimes(1);
        expect(vm.state.assignees).toEqual([GRACE, ALAN]);
    });

    it('does not load contributors for an applicant', async () => {
        mountModules({ modules: [staffModule()], isStaff: false });
        await flushPromises();

        expect(api.fetchAssignableContributors).not.toHaveBeenCalled();
    });

    it('names the assignee on the row before the request settles', async () => {
        const vm = await mountStaff();
        const requirement = {
            resourceId: 'r-9',
            ministryAssignee: '',
            ministryAssigneeId: '',
        };
        let resolve: () => void = () => {};
        api.setRequirementAssignee.mockReturnValue(
            new Promise<void>((done) => {
                resolve = done;
            }),
        );

        const pending = vm.onAssignRequirement(
            { tileid: 'm1' },
            requirement,
            'c-1',
        );

        // Updated optimistically: the row reads right before the PATCH returns.
        expect(requirement).toMatchObject({
            ministryAssigneeId: 'c-1',
            ministryAssignee: 'Hopper, Grace',
        });
        resolve();
        await pending;
        expect(api.setRequirementAssignee).toHaveBeenCalledWith(
            'permit-1',
            'm1',
            'r-9',
            'c-1',
        );

        // The unassigned choice sends null and empties the row.
        await vm.onAssignRequirement({ tileid: 'm1' }, requirement, null);

        expect(requirement).toMatchObject({
            ministryAssigneeId: '',
            ministryAssignee: '',
        });
        expect(api.setRequirementAssignee).toHaveBeenLastCalledWith(
            'permit-1',
            'm1',
            'r-9',
            null,
        );
    });

    it('rolls the row back when the assignment fails', async () => {
        const vm = await mountStaff();
        api.setRequirementAssignee.mockRejectedValue(new Error('boom'));
        const requirement = {
            resourceId: 'r-9',
            ministryAssignee: 'Turing, Alan',
            ministryAssigneeId: 'c-2',
        };

        await vm.onAssignRequirement({ tileid: 'm1' }, requirement, 'c-1');

        expect(requirement).toMatchObject({
            ministryAssigneeId: 'c-2',
            ministryAssignee: 'Turing, Alan',
        });
    });

    it('refetches while the contributor list is genuinely empty', async () => {
        // Pins a known gap: the memo guards on length, so an empty list is
        // indistinguishable from "not loaded yet".
        const vm = await mountStaff([]);

        await vm.loadAssignees();

        expect(api.fetchAssignableContributors).toHaveBeenCalledTimes(2);
    });
});

describe('ProcessModules in-flight guards', () => {
    const staffModule = () =>
        moduleTile({
            tileid: 'm1',
            name: 'Investigation',
            requirements: [{ name: 'Req', resourceId: 'r-9', order: 1 }],
        });

    // A write that never settles, so the second call hits the guard.
    const pending = () => new Promise<void>(() => {});

    it('ignores a second requirement toggle while the first is in flight', async () => {
        api.setRequirementStatus.mockReturnValue(pending());
        const wrapper = mountModules({
            modules: [staffModule()],
            isStaff: true,
        });
        const vm = wrapper.vm as unknown as {
            onToggleRequirement: (r: {
                resourceId: string;
                processStatus: string | null;
            }) => Promise<void>;
        };
        const requirement = { resourceId: 'r-9', processStatus: 'Required' };

        vm.onToggleRequirement(requirement);
        vm.onToggleRequirement(requirement);

        expect(api.setRequirementStatus).toHaveBeenCalledTimes(1);
    });
});

describe('ProcessModules certification gate', () => {
    // Certification steps are identified by their workflow slugs via the rule
    // registry. Prior steps must be complete for them to be enabled; once a
    // cert completes, prior steps that carry an HCA PA rule are locked.
    const RC_SLUG =
        'submissions/hcaPermitApplication/archaeologistCertification';
    const PRIOR_SLUG = 'submissions/hcaPermitApplication/personnel';

    const rcDetail = (status: string) =>
        requirementDetail({
            id: 'rc-req',
            workflowUrl: RC_SLUG,
            processStatus: status,
        });

    const priorDetail = (id: string, status: string, workflowUrl?: string) =>
        requirementDetail({ id, processStatus: status, workflowUrl });

    // Both requirements in one module so the auto-opened panel hydrates both.
    const twoModuleTiles = () => [
        moduleTile({
            tileid: 'm1',
            name: 'Application',
            order: 1,
            requirements: [
                { name: 'Site Info', resourceId: 'prior-req', order: 1 },
                { name: 'R&C', resourceId: 'rc-req', order: 2 },
            ],
        }),
    ];

    it('stores the cert requirement ids in sessionStorage when found', async () => {
        api.fetchRequirementDetails.mockResolvedValue([
            priorDetail('prior-req', 'Completed'),
            rcDetail('Required'),
        ]);
        mountModules({ modules: twoModuleTiles(), isStaff: false });
        await flushPromises();

        expect(sessionStorage.getItem('bcap_cert_reqs_permit-1')).toBe(
            JSON.stringify(['rc-req']),
        );
    });

    it('reports R&C as disabled when prior steps are incomplete', async () => {
        api.fetchRequirementDetails.mockResolvedValue([
            priorDetail('prior-req', 'Required'),
            rcDetail('Required'),
        ]);
        const wrapper = mountModules({
            modules: twoModuleTiles(),
            isStaff: false,
        });
        await flushPromises();

        const vm = wrapper.vm as unknown as {
            isCompleteDisabled: (r: RequirementItem) => boolean;
            state: { rows: { requirements: RequirementItem[] }[] };
        };
        const rcReq = vm.state.rows
            .flatMap((r) => r.requirements)
            .find((r) => r.resourceId === 'rc-req')!;
        expect(vm.isCompleteDisabled(rcReq)).toBe(true);
    });

    it('reports R&C as enabled when all prior steps are complete', async () => {
        api.fetchRequirementDetails.mockResolvedValue([
            priorDetail('prior-req', 'Completed'),
            rcDetail('Required'),
        ]);
        const wrapper = mountModules({
            modules: twoModuleTiles(),
            isStaff: false,
        });
        await flushPromises();

        const vm = wrapper.vm as unknown as {
            isCompleteDisabled: (r: RequirementItem) => boolean;
            state: { rows: { requirements: RequirementItem[] }[] };
        };
        const rcReq = vm.state.rows
            .flatMap((r) => r.requirements)
            .find((r) => r.resourceId === 'rc-req')!;
        expect(vm.isCompleteDisabled(rcReq)).toBe(false);
    });

    it('locks prior steps once R&C is complete', async () => {
        api.fetchRequirementDetails.mockResolvedValue([
            priorDetail('prior-req', 'Completed', PRIOR_SLUG),
            rcDetail('Completed'),
        ]);
        const wrapper = mountModules({
            modules: twoModuleTiles(),
            isStaff: false,
        });
        await flushPromises();

        const vm = wrapper.vm as unknown as {
            editLocked: (r: RequirementItem) => boolean;
            state: { rows: { requirements: RequirementItem[] }[] };
        };
        const allReqs = vm.state.rows.flatMap((r) => r.requirements);
        const priorReq = allReqs.find((r) => r.resourceId === 'prior-req')!;
        const rcReq = allReqs.find((r) => r.resourceId === 'rc-req')!;
        expect(vm.editLocked(priorReq)).toBe(true);
        // R&C itself is not locked
        expect(vm.editLocked(rcReq)).toBe(false);
    });

    it('does not lock prior steps when R&C is not yet complete', async () => {
        api.fetchRequirementDetails.mockResolvedValue([
            priorDetail('prior-req', 'Completed'),
            rcDetail('Required'),
        ]);
        const wrapper = mountModules({
            modules: twoModuleTiles(),
            isStaff: false,
        });
        await flushPromises();

        const vm = wrapper.vm as unknown as {
            editLocked: (r: RequirementItem) => boolean;
            state: { rows: { requirements: RequirementItem[] }[] };
        };
        const priorReq = vm.state.rows
            .flatMap((r) => r.requirements)
            .find((r) => r.resourceId === 'prior-req')!;
        expect(vm.editLocked(priorReq)).toBe(false);
    });

    it('onEditApplication clears the certification draft and toggles the requirement', async () => {
        api.fetchRequirementDetails.mockResolvedValue([
            priorDetail('prior-req', 'Completed'),
            rcDetail('Completed'),
        ]);
        api.setRequirementStatus.mockResolvedValue(undefined);
        const wrapper = mountModules({
            modules: twoModuleTiles(),
            isStaff: false,
        });
        await flushPromises();

        const vm = wrapper.vm as unknown as {
            onEditApplication: (r: {
                resourceId: string;
                processStatus: string | null;
            }) => Promise<void>;
        };
        const rcReq = { resourceId: 'rc-req', processStatus: 'Completed' };
        await vm.onEditApplication(rcReq);

        expect(api.clearCertificationDrafts).toHaveBeenCalledWith('permit-1');
        expect(api.setRequirementStatus).toHaveBeenCalled();
    });

    it('onEditApplication also resets the sibling certification when it is completed', async () => {
        const PROPONENT_SLUG =
            'submissions/hcaPermitApplication/proponentCertification';
        api.fetchRequirementDetails.mockResolvedValue([
            priorDetail('prior-req', 'Completed'),
            rcDetail('Completed'),
            requirementDetail({
                id: 'proponent-req',
                workflowUrl: PROPONENT_SLUG,
                processStatus: 'Completed',
            }),
        ]);
        api.setRequirementStatus.mockResolvedValue(undefined);
        const wrapper = mountModules({
            modules: [
                moduleTile({
                    tileid: 'm1',
                    name: 'Application',
                    order: 1,
                    requirements: [
                        {
                            name: 'Site Info',
                            resourceId: 'prior-req',
                            order: 1,
                        },
                        { name: 'Arch Cert', resourceId: 'rc-req', order: 2 },
                        {
                            name: 'Prop Cert',
                            resourceId: 'proponent-req',
                            order: 3,
                        },
                    ],
                }),
            ],
            isStaff: false,
        });
        await flushPromises();

        const vm = wrapper.vm as unknown as {
            onEditApplication: (r: {
                resourceId: string;
                processStatus: string | null;
            }) => Promise<void>;
        };
        await vm.onEditApplication({
            resourceId: 'rc-req',
            processStatus: 'Completed',
        });

        // Both certifications should have been reset.
        expect(api.setRequirementStatus).toHaveBeenCalledTimes(2);
        expect(api.setRequirementStatus).toHaveBeenCalledWith(
            'rc-req',
            expect.any(String),
        );
        expect(api.setRequirementStatus).toHaveBeenCalledWith(
            'proponent-req',
            expect.any(String),
        );
        expect(api.clearCertificationDrafts).toHaveBeenCalledWith('permit-1');
    });

    it('onEditPriorStep warns and does not navigate when R&C is confirmed complete', async () => {
        api.fetchRequirementDetails
            // initial hydration
            .mockResolvedValueOnce([
                priorDetail('prior-req', 'Completed'),
                rcDetail('Completed'),
            ])
            // fresh RC check in onEditPriorStep
            .mockResolvedValueOnce([rcDetail('Completed')]);

        sessionStorage.setItem(
            'bcap_cert_reqs_permit-1',
            JSON.stringify(['rc-req']),
        );
        const wrapper = mountModules({
            modules: twoModuleTiles(),
            isStaff: false,
        });
        await flushPromises();

        const windowOpen = vi
            .spyOn(window, 'open')
            .mockImplementation(() => null);
        const vm = wrapper.vm as unknown as {
            onEditPriorStep: (r: {
                resourceId: string;
                workflowUrl: string;
            }) => Promise<void>;
        };
        await vm.onEditPriorStep({
            resourceId: 'prior-req',
            workflowUrl: '/some/url',
        });

        expect(notifyWarn).toHaveBeenCalled();
        expect(windowOpen).not.toHaveBeenCalled();
        windowOpen.mockRestore();
    });

    it('onEditPriorStep opens the workflow when R&C is not complete', async () => {
        api.fetchRequirementDetails
            // initial hydration
            .mockResolvedValueOnce([
                priorDetail('prior-req', 'Completed'),
                rcDetail('Required'),
            ])
            // fresh RC check
            .mockResolvedValueOnce([rcDetail('Required')]);

        sessionStorage.setItem(
            'bcap_cert_reqs_permit-1',
            JSON.stringify(['rc-req']),
        );
        const wrapper = mountModules({
            modules: twoModuleTiles(),
            isStaff: false,
        });
        await flushPromises();

        const windowOpen = vi
            .spyOn(window, 'open')
            .mockImplementation(() => null);
        const vm = wrapper.vm as unknown as {
            onEditPriorStep: (r: {
                resourceId: string;
                workflowUrl: string;
            }) => Promise<void>;
        };
        await vm.onEditPriorStep({
            resourceId: 'prior-req',
            workflowUrl: '/some/url',
        });

        expect(notifyWarn).not.toHaveBeenCalled();
        expect(windowOpen).toHaveBeenCalledWith(
            '/some/url?requirementId=prior-req&permit=permit-1',
            '_blank',
        );
        windowOpen.mockRestore();
    });
});

describe('ProcessModules default open panel', () => {
    const named = (tileid: string, order: number) =>
        moduleTile({ tileid, name: `Module ${order}`, order });

    it('opens the top module on first load, and nothing when there are none', async () => {
        const wrapper = mountModules({
            modules: [named('b', 2), named('a', 1)],
        });
        await flushPromises();
        const vm = wrapper.vm as unknown as { ui: { openPanels: string[] } };

        expect(vm.ui.openPanels).toEqual(['a']);

        const empty = mountModules({ modules: [] });
        await flushPromises();
        expect(
            (empty.vm as unknown as { ui: { openPanels: string[] } }).ui
                .openPanels,
        ).toEqual([]);
    });

    it('opens the module holding the drilled-in requirement instead of the top one', async () => {
        routerMock.query = { requirement: 'r-9' };
        const wrapper = mountModules({
            modules: [
                named('a', 1),
                moduleTile({
                    tileid: 'b',
                    name: 'Module 2',
                    order: 2,
                    requirements: [
                        { name: 'Req', resourceId: 'r-9', order: 1 },
                    ],
                }),
            ],
        });
        await flushPromises();
        const vm = wrapper.vm as unknown as { ui: { openPanels: string[] } };

        expect(vm.ui.openPanels).toEqual(['b']);
        expect(wrapper.find('#req-r-9').classes()).toContain('is-focused');
    });

    it("leaves the user's choice alone once the tiles reload", async () => {
        const wrapper = mountModules({
            modules: [named('a', 1), named('b', 2)],
        });
        await flushPromises();
        const vm = wrapper.vm as unknown as { ui: { openPanels: string[] } };

        // The user closes everything, then the parent reloads the tiles.
        vm.ui.openPanels = [];
        await wrapper.setProps({ modules: [named('a', 1), named('b', 2)] });
        await flushPromises();

        expect(vm.ui.openPanels).toEqual([]);
    });
});
