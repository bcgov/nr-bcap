import { effectScope, nextTick, ref } from 'vue';
import { flushPromises } from '@vue/test-utils';
import type { PermitApplicationProcessModuleTile } from '@/bcap/client/types.gen.ts';
import { useModuleActions } from './useModuleActions';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

const {
    patchModuleOrder,
    addBlankRequirement,
    setModuleCompleted,
    setRequirementStatus,
    setRequirementAssignee,
    fetchAssignableContributors,
    fetchRequirementDetails,
} = vi.hoisted(() => ({
    patchModuleOrder: vi.fn().mockResolvedValue(undefined),
    addBlankRequirement: vi.fn().mockResolvedValue(undefined),
    setModuleCompleted: vi.fn().mockResolvedValue(undefined),
    setRequirementStatus: vi.fn().mockResolvedValue(undefined),
    setRequirementAssignee: vi.fn().mockResolvedValue(undefined),
    fetchAssignableContributors: vi.fn().mockResolvedValue([]),
    fetchRequirementDetails: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/bcap/apps/Permit/api.ts', () => ({
    patchModuleOrder,
    addBlankRequirement,
    setModuleCompleted,
    setRequirementStatus,
    setRequirementAssignee,
    fetchAssignableContributors,
    fetchRequirementDetails,
    removeModuleAndRequirements: vi.fn().mockResolvedValue(undefined),
    reorderModuleRequirements: vi.fn().mockResolvedValue(undefined),
    removeRequirement: vi.fn().mockResolvedValue(undefined),
}));

const notifyError = vi.fn();
const inlineMessage = vi.fn((e: unknown) => String(e));
vi.mock('@/bcap/notify.ts', () => ({
    notifyError: (...args: unknown[]) => notifyError(...args),
    inlineMessage: (e: unknown) => inlineMessage(e),
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

type ReqOpts = { resourceId?: string; name?: string; order?: number };

const makeTile = (opts: {
    tileid: string;
    name: string;
    order?: number;
    isCompleted?: boolean;
    requirements?: ReqOpts[];
}): PermitApplicationProcessModuleTile =>
    ({
        tileid: opts.tileid,
        aliased_data: {
            // Omit the key entirely when name is absent so the watcher's
            // `tile.aliased_data?.module_name` check evaluates to falsy.
            module_name: opts.name ? { display_value: opts.name } : undefined,
            module_order: { node_value: opts.order ?? 0 },
            is_module_completed: { node_value: opts.isCompleted ?? false },
            module_completed_date: undefined,
            module_id: undefined,
            process_requirement: (opts.requirements ?? []).map((req) => ({
                aliased_data: {
                    process_requirement_order:
                        req.order !== undefined
                            ? { node_value: req.order }
                            : undefined,
                    process_requirement: {
                        display_value: req.name ?? 'Requirement',
                        node_value: req.resourceId
                            ? [{ resourceId: req.resourceId }]
                            : undefined,
                    },
                    ministry_assignee: undefined,
                },
            })),
        },
    }) as unknown as PermitApplicationProcessModuleTile;

let cleanupScope: (() => void) | undefined;

afterEach(() => {
    cleanupScope?.();
    cleanupScope = undefined;
    vi.clearAllMocks();
    fetchRequirementDetails.mockResolvedValue([]);
});

// initialTiles lets tests pre-populate tiles before the composable runs so the
// immediate watch callback fires with rows already present — which is how the
// composable is used in production (the caller has tiles before mounting).
const setup = (
    overrides: { focusRequirementId?: string } = {},
    initialTiles: PermitApplicationProcessModuleTile[] = [],
) => {
    const tiles = ref<PermitApplicationProcessModuleTile[]>(initialTiles);
    const onChanged = vi.fn();
    let result!: ReturnType<typeof useModuleActions>;
    const scope = effectScope();
    cleanupScope = () => scope.stop();
    scope.run(() => {
        result = useModuleActions({
            permitId: 'permit-1',
            adminTileId: 'admin-tile-1',
            tiles: () => tiles.value,
            onChanged,
            ...overrides,
        });
    });
    return { tiles, onChanged, ...result };
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('initial state', () => {
    it('starts with no rows, no saving, and no open panels', () => {
        const { state, ui } = setup();
        expect(state.rows).toEqual([]);
        expect(state.saving).toBe(false);
        expect(state.loadError).toBe('');
        expect(ui.openPanels).toEqual([]);
    });

    it('hasModules is false when there are no rows', () => {
        const { hasModules } = setup();
        expect(hasModules.value).toBe(false);
    });
});

describe('tile watching', () => {
    it('builds rows sorted by module_order when tiles arrive', async () => {
        const { tiles, state } = setup();

        tiles.value = [
            makeTile({ tileid: 't-2', name: 'Second', order: 2 }),
            makeTile({ tileid: 't-1', name: 'First', order: 1 }),
        ];
        await nextTick();

        expect(state.rows.map((r) => r.name)).toEqual(['First', 'Second']);
        expect(state.rows[0].tileid).toBe('t-1');
    });

    it('hasModules becomes true once rows exist', async () => {
        const { tiles, hasModules } = setup();
        tiles.value = [makeTile({ tileid: 't-1', name: 'Mod', order: 1 })];
        await nextTick();
        expect(hasModules.value).toBe(true);
    });

    it('filters out tiles without a tileid or module_name', async () => {
        const { tiles, state } = setup();
        tiles.value = [
            makeTile({ tileid: '', name: 'No id', order: 1 }),
            makeTile({ tileid: 't-2', name: '', order: 2 }),
            makeTile({ tileid: 't-3', name: 'Valid', order: 3 }),
        ];
        await nextTick();

        expect(state.rows).toHaveLength(1);
        expect(state.rows[0].tileid).toBe('t-3');
    });
});

describe('default open panel seeding', () => {
    // The seeding runs in the immediate watch callback — tiles must be present
    // when the composable is created (matching production usage).

    it('opens the first row on construction', () => {
        const { ui } = setup({}, [
            makeTile({ tileid: 't-1', name: 'First', order: 1 }),
            makeTile({ tileid: 't-2', name: 'Second', order: 2 }),
        ]);

        expect(ui.openPanels).toEqual(['t-1']);
    });

    it('seeds only once — later tile changes leave the open panels alone', async () => {
        const { tiles, ui } = setup({}, [
            makeTile({ tileid: 't-1', name: 'First', order: 1 }),
        ]);
        expect(ui.openPanels).toEqual(['t-1']);

        // User manually opens a different panel
        ui.openPanels = ['t-2'];

        // Tile reload (e.g. parent refetch)
        tiles.value = [...tiles.value];
        await nextTick();

        expect(ui.openPanels).toEqual(['t-2']);
    });

    it('leaves panels empty when there are no rows at construction', () => {
        const { ui } = setup({}, []);
        expect(ui.openPanels).toEqual([]);
    });

    it('opens the panel containing focusRequirementId instead of the first', () => {
        const { ui } = setup({ focusRequirementId: 'r-2' }, [
            makeTile({
                tileid: 't-1',
                name: 'First',
                order: 1,
                requirements: [{ resourceId: 'r-1', order: 1 }],
            }),
            makeTile({
                tileid: 't-2',
                name: 'Second',
                order: 2,
                requirements: [{ resourceId: 'r-2', order: 1 }],
            }),
        ]);

        expect(ui.openPanels).toEqual(['t-2']);
    });

    it('falls back to the first panel when focusRequirementId is not found', () => {
        const { ui } = setup({ focusRequirementId: 'r-missing' }, [
            makeTile({
                tileid: 't-1',
                name: 'First',
                order: 1,
                requirements: [{ resourceId: 'r-1', order: 1 }],
            }),
        ]);

        expect(ui.openPanels).toEqual(['t-1']);
    });
});

describe('onToggleCompleted', () => {
    it('calls setModuleCompleted with the flipped state and fires onChanged', async () => {
        const { tiles, state, onChanged, onToggleCompleted } = setup();
        tiles.value = [
            makeTile({
                tileid: 't-1',
                name: 'Mod',
                order: 1,
                isCompleted: false,
            }),
        ];
        await nextTick();

        await onToggleCompleted(state.rows[0]);

        expect(setModuleCompleted).toHaveBeenCalledWith(
            'permit-1',
            't-1',
            true,
        );
        expect(onChanged).toHaveBeenCalledOnce();
    });

    it('flips a completed module back to incomplete', async () => {
        const { tiles, state, onToggleCompleted } = setup();
        tiles.value = [
            makeTile({
                tileid: 't-1',
                name: 'Mod',
                order: 1,
                isCompleted: true,
            }),
        ];
        await nextTick();

        await onToggleCompleted(state.rows[0]);

        expect(setModuleCompleted).toHaveBeenCalledWith(
            'permit-1',
            't-1',
            false,
        );
    });

    it('sets togglingModule while the call is in flight', async () => {
        let resolveToggle!: () => void;
        setModuleCompleted.mockReturnValueOnce(
            new Promise<void>((r) => {
                resolveToggle = r;
            }),
        );
        const { tiles, state, ui, onToggleCompleted } = setup();
        tiles.value = [makeTile({ tileid: 't-1', name: 'Mod', order: 1 })];
        await nextTick();

        const pending = onToggleCompleted(state.rows[0]);
        expect(ui.togglingModule).toBe('t-1');

        resolveToggle();
        await pending;
        expect(ui.togglingModule).toBeNull();
    });

    it('ignores a second call while one is already in flight', async () => {
        let resolveToggle!: () => void;
        setModuleCompleted.mockReturnValueOnce(
            new Promise<void>((r) => {
                resolveToggle = r;
            }),
        );
        const { tiles, state, onToggleCompleted } = setup();
        tiles.value = [makeTile({ tileid: 't-1', name: 'Mod', order: 1 })];
        await nextTick();

        const first = onToggleCompleted(state.rows[0]);
        const second = onToggleCompleted(state.rows[0]);

        resolveToggle();
        await Promise.all([first, second]);

        expect(setModuleCompleted).toHaveBeenCalledOnce();
    });

    it('notifies on error and does not call onChanged', async () => {
        const error = new Error('server error');
        setModuleCompleted.mockRejectedValueOnce(error);
        const { tiles, state, onChanged, onToggleCompleted } = setup();
        tiles.value = [makeTile({ tileid: 't-1', name: 'Mod', order: 1 })];
        await nextTick();

        await onToggleCompleted(state.rows[0]);

        expect(notifyError).toHaveBeenCalledWith(
            'Failed to change module completion',
            error,
        );
        expect(onChanged).not.toHaveBeenCalled();
    });
});

describe('onToggleRequirement', () => {
    it('toggles null/In Progress → Completed', async () => {
        const { tiles, state, onToggleRequirement } = setup();
        tiles.value = [
            makeTile({
                tileid: 't-1',
                name: 'Mod',
                order: 1,
                requirements: [{ resourceId: 'r-1', name: 'Req', order: 1 }],
            }),
        ];
        await nextTick();

        const req = state.rows[0].requirements[0];
        expect(req.processStatus).toBeNull();

        await onToggleRequirement(req);

        expect(setRequirementStatus).toHaveBeenCalledWith('r-1', 'Completed');
        expect(req.processStatus).toBe('Completed');
    });

    it('toggles Completed → In Progress', async () => {
        const { tiles, state, onToggleRequirement } = setup();
        tiles.value = [
            makeTile({
                tileid: 't-1',
                name: 'Mod',
                order: 1,
                requirements: [{ resourceId: 'r-1', name: 'Req', order: 1 }],
            }),
        ];
        await nextTick();

        const req = state.rows[0].requirements[0];
        req.processStatus = 'Completed';

        await onToggleRequirement(req);

        expect(setRequirementStatus).toHaveBeenCalledWith('r-1', 'In Progress');
        expect(req.processStatus).toBe('In Progress');
    });

    it('guards against concurrent toggles', async () => {
        let resolveToggle!: () => void;
        setRequirementStatus.mockReturnValueOnce(
            new Promise<void>((r) => {
                resolveToggle = r;
            }),
        );
        const { tiles, state, ui, onToggleRequirement } = setup();
        tiles.value = [
            makeTile({
                tileid: 't-1',
                name: 'Mod',
                order: 1,
                requirements: [{ resourceId: 'r-1', order: 1 }],
            }),
        ];
        await nextTick();

        const req = state.rows[0].requirements[0];
        const first = onToggleRequirement(req);
        expect(ui.togglingRequirement).toBe('r-1');

        // second call is ignored while first is in flight
        await onToggleRequirement(req);
        expect(setRequirementStatus).toHaveBeenCalledOnce();

        resolveToggle();
        await first;
        expect(ui.togglingRequirement).toBeNull();
    });

    it('notifies on error without changing the status', async () => {
        const error = new Error('toggle failed');
        setRequirementStatus.mockRejectedValueOnce(error);
        const { tiles, state, onToggleRequirement } = setup();
        tiles.value = [
            makeTile({
                tileid: 't-1',
                name: 'Mod',
                order: 1,
                requirements: [{ resourceId: 'r-1', order: 1 }],
            }),
        ];
        await nextTick();

        const req = state.rows[0].requirements[0];
        await onToggleRequirement(req);

        expect(notifyError).toHaveBeenCalledWith(
            'Failed to change requirement status',
            error,
        );
        expect(req.processStatus).toBeNull();
    });
});

describe('onAssignRequirement', () => {
    it('optimistically updates the assignee and calls setRequirementAssignee', async () => {
        const { tiles, state, onAssignRequirement } = setup();
        state.assignees = [{ id: 'c-1', name: 'Alice' }];
        tiles.value = [
            makeTile({
                tileid: 't-1',
                name: 'Mod',
                order: 1,
                requirements: [{ resourceId: 'r-1', order: 1 }],
            }),
        ];
        await nextTick();

        const row = state.rows[0];
        const req = row.requirements[0];
        await onAssignRequirement(row, req, 'c-1');

        expect(req.ministryAssigneeId).toBe('c-1');
        expect(req.ministryAssignee).toBe('Alice');
        expect(setRequirementAssignee).toHaveBeenCalledWith(
            'permit-1',
            't-1',
            'r-1',
            'c-1',
        );
    });

    it('clears the assignee when contributorId is null', async () => {
        const { tiles, state, onAssignRequirement } = setup();
        tiles.value = [
            makeTile({
                tileid: 't-1',
                name: 'Mod',
                order: 1,
                requirements: [{ resourceId: 'r-1', order: 1 }],
            }),
        ];
        await nextTick();

        const row = state.rows[0];
        const req = row.requirements[0];
        req.ministryAssigneeId = 'c-1';
        req.ministryAssignee = 'Alice';

        await onAssignRequirement(row, req, null);

        expect(req.ministryAssigneeId).toBe('');
        expect(req.ministryAssignee).toBe('');
    });

    it('rolls back the optimistic update on error', async () => {
        setRequirementAssignee.mockRejectedValueOnce(new Error('failed'));
        const { tiles, state, onAssignRequirement } = setup();
        state.assignees = [{ id: 'c-1', name: 'Alice' }];
        tiles.value = [
            makeTile({
                tileid: 't-1',
                name: 'Mod',
                order: 1,
                requirements: [{ resourceId: 'r-1', order: 1 }],
            }),
        ];
        await nextTick();

        const row = state.rows[0];
        const req = row.requirements[0];
        req.ministryAssigneeId = '';
        req.ministryAssignee = '';

        await onAssignRequirement(row, req, 'c-1');

        // Rolled back to the values before the optimistic update
        expect(req.ministryAssigneeId).toBe('');
        expect(req.ministryAssignee).toBe('');
        expect(notifyError).toHaveBeenCalledWith(
            'Failed to set requirement assignee',
            expect.any(Error),
        );
    });
});

describe('onAddRequirement', () => {
    it('calls addBlankRequirement then onChanged', async () => {
        const { tiles, state, onChanged, onAddRequirement } = setup();
        tiles.value = [makeTile({ tileid: 't-1', name: 'Mod', order: 1 })];
        await nextTick();

        await onAddRequirement(state.rows[0]);

        expect(addBlankRequirement).toHaveBeenCalledWith('permit-1', 't-1');
        expect(onChanged).toHaveBeenCalledOnce();
    });

    it('guards against concurrent adds to the same module', async () => {
        let resolveAdd!: () => void;
        addBlankRequirement.mockReturnValueOnce(
            new Promise<void>((r) => {
                resolveAdd = r;
            }),
        );
        const { tiles, state, ui, onAddRequirement } = setup();
        tiles.value = [makeTile({ tileid: 't-1', name: 'Mod', order: 1 })];
        await nextTick();

        const row = state.rows[0];
        const first = onAddRequirement(row);
        expect(ui.addingRequirement).toBe('t-1');

        await onAddRequirement(row);
        expect(addBlankRequirement).toHaveBeenCalledOnce();

        resolveAdd();
        await first;
        expect(ui.addingRequirement).toBeNull();
    });

    it('notifies on error', async () => {
        const error = new Error('add failed');
        addBlankRequirement.mockRejectedValueOnce(error);
        const { tiles, state, onAddRequirement } = setup();
        tiles.value = [makeTile({ tileid: 't-1', name: 'Mod', order: 1 })];
        await nextTick();

        await onAddRequirement(state.rows[0]);

        expect(notifyError).toHaveBeenCalledWith(
            'Failed to add requirement',
            error,
        );
    });
});

describe('persistOrder', () => {
    it('renumbers rows from their current positions and calls patchModuleOrder', async () => {
        const { tiles, state, persistOrder } = setup();
        tiles.value = [
            makeTile({ tileid: 't-1', name: 'First', order: 1 }),
            makeTile({ tileid: 't-2', name: 'Second', order: 2 }),
        ];
        await nextTick();

        // Simulate user dragging second row to the top
        const [first, second] = state.rows;
        state.rows = [second, first];

        await persistOrder();

        expect(patchModuleOrder).toHaveBeenCalledWith(
            'permit-1',
            'admin-tile-1',
            [
                expect.objectContaining({ tileid: 't-2', order: 1 }),
                expect.objectContaining({ tileid: 't-1', order: 2 }),
            ],
        );
        expect(state.rows[0].order).toBe(1);
        expect(state.rows[1].order).toBe(2);
    });

    it('sets saving during the call and clears it after', async () => {
        let resolveSave!: () => void;
        patchModuleOrder.mockReturnValueOnce(
            new Promise<void>((r) => {
                resolveSave = r;
            }),
        );
        const { tiles, state, persistOrder } = setup();
        tiles.value = [makeTile({ tileid: 't-1', name: 'Mod', order: 1 })];
        await nextTick();

        const pending = persistOrder();
        expect(state.saving).toBe(true);

        resolveSave();
        await pending;
        expect(state.saving).toBe(false);
    });

    it('notifies on error and still clears saving', async () => {
        patchModuleOrder.mockRejectedValueOnce(new Error('save failed'));
        const { tiles, state, persistOrder } = setup();
        tiles.value = [makeTile({ tileid: 't-1', name: 'Mod', order: 1 })];
        await nextTick();

        await persistOrder();

        expect(state.saving).toBe(false);
        expect(notifyError).toHaveBeenCalledWith(
            'Failed to save module order',
            expect.any(Error),
        );
    });
});

describe('loadAssignees', () => {
    it('fetches contributors and stores them', async () => {
        const contributors = [{ id: 'c-1', name: 'Alice' }];
        fetchAssignableContributors.mockResolvedValueOnce(contributors);
        const { state, loadAssignees } = setup();

        await loadAssignees();

        expect(fetchAssignableContributors).toHaveBeenCalledOnce();
        expect(state.assignees).toEqual(contributors);
    });

    it('skips the fetch when assignees are already loaded', async () => {
        const { state, loadAssignees } = setup();
        state.assignees = [{ id: 'c-1', name: 'Alice' }];

        await loadAssignees();

        expect(fetchAssignableContributors).not.toHaveBeenCalled();
    });

    it('notifies on error', async () => {
        const error = new Error('fetch failed');
        fetchAssignableContributors.mockRejectedValueOnce(error);
        const { loadAssignees } = setup();

        await loadAssignees();

        expect(notifyError).toHaveBeenCalledWith(
            'Failed to load assignable contributors',
            error,
        );
    });
});

describe('isLoadingRequirements', () => {
    it('returns false for a row not in the loading list', async () => {
        const { tiles, state, isLoadingRequirements } = setup();
        tiles.value = [makeTile({ tileid: 't-1', name: 'Mod', order: 1 })];
        await flushPromises();

        expect(isLoadingRequirements(state.rows[0])).toBe(false);
    });

    it('returns true while the row tileid is in state.loading', async () => {
        const { tiles, state, isLoadingRequirements } = setup();
        tiles.value = [makeTile({ tileid: 't-1', name: 'Mod', order: 1 })];
        await nextTick();

        // Simulate a loading entry
        state.loading.push('t-1');

        expect(isLoadingRequirements(state.rows[0])).toBe(true);
    });
});
