import { shallowMount, flushPromises } from '@vue/test-utils';
import WorkflowStepper from './WorkflowStepper.vue';
import { useDraftStore } from '@/bcap/stores/draft.ts';
import { GraphSlug } from '@/bcap/apps/Permit/graphSlug.ts';
import { ApiError } from '@/bcap/api.ts';

// Own the api mocks so assertions read them without a top-level import (which
// Vite resolves before the mock applies).
const { submitModule, fetchDraft, fetchRequirementDetails } = vi.hoisted(
    () => ({
        submitModule: vi.fn(),
        fetchDraft: vi.fn(),
        fetchRequirementDetails: vi.fn(),
    }),
);

vi.mock('@/bcap/apps/Permit/api.ts', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/bcap/apps/Permit/api.ts')>()),
    submitModule,
    fetchDraft,
    fetchRequirementDetails,
}));

// Stub the shared review and nav so the test doesn't transform the real
// arches_vue_components widget tree.
const stub = vi.hoisted(() => () => ({ default: { template: '<div />' } }));
vi.mock('@/bcap/apps/Permit/Modules/Step99_Review.vue', stub);
vi.mock(
    '@/bcgov_arches_common/components/Stepper/components/StepperNavigation/StepperNavigation.vue',
    stub,
);

// The component reads route.query; let each test set it.
const routeQuery = vi.hoisted(() => ({ value: {} as Record<string, string> }));
const routerPush = vi.fn();
const routerReplace = vi.fn();
vi.mock('vue-router', () => ({
    useRoute: () => ({ query: routeQuery.value }),
    useRouter: () => ({ push: routerPush, replace: routerReplace }),
}));

const StubStep = { template: '<div />' };
const steps = [
    { label: 'Submission Information', component: StubStep, heading: '' },
    { label: 'Details', component: StubStep },
];

const mountStepper = () =>
    shallowMount(WorkflowStepper, {
        props: {
            graphSlug: GraphSlug.DocumentSubmission,
            title: 'Submit Document Submission',
            steps,
        },
    });

type StepperVm = {
    submitFiling: () => Promise<boolean>;
    saveAndExit: () => Promise<void>;
    state: {
        isDataLoaded: boolean;
        finalizedResourceData: unknown;
        submissionError: string;
    };
};

describe('WorkflowStepper.vue', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        routeQuery.value = {};
        sessionStorage.clear();
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    it('fetches an existing draft on mount when a draftId is in the query', async () => {
        routeQuery.value = { permitId: 'permit-1', draftId: 'draft-7' };
        fetchDraft.mockResolvedValue({
            id: 'draft-7',
            parent_resource_id: 'permit-1',
            data: {},
        });

        const wrapper = mountStepper();
        await flushPromises();

        expect(fetchDraft).toHaveBeenCalledWith(
            GraphSlug.DocumentSubmission,
            'draft-7',
        );
        expect(useDraftStore().draftId).toBe('draft-7');
        expect((wrapper.vm as unknown as StepperVm).state.isDataLoaded).toBe(
            true,
        );
    });

    it('does not fetch a draft when the query has no draftId', async () => {
        routeQuery.value = { permitId: 'permit-1' };

        const wrapper = mountStepper();
        await flushPromises();

        expect(fetchDraft).not.toHaveBeenCalled();
        expect((wrapper.vm as unknown as StepperVm).state.isDataLoaded).toBe(
            true,
        );
    });

    it('submits the active draft and stores the finalized resource', async () => {
        routeQuery.value = { permitId: 'permit-1' };
        submitModule.mockResolvedValue({ aliased_data: { foo: 'bar' } });

        const wrapper = mountStepper();
        await flushPromises();

        // initDraft set the parent permit from the URL; supply a draft id as the
        // first edit would have.
        useDraftStore().loadDraft('draft-7', { x: 1 });

        const vm = wrapper.vm as unknown as StepperVm;
        const ok = await vm.submitFiling();

        expect(ok).toBe(true);
        expect(submitModule).toHaveBeenCalledWith(
            'permit-1',
            'draft-7',
            GraphSlug.DocumentSubmission,
            { x: 1 },
        );
        expect(vm.state.finalizedResourceData).toEqual({
            aliased_data: { foo: 'bar' },
        });
    });

    it("shows the server's reason when the submit fails", async () => {
        routeQuery.value = { permitId: 'permit-1' };
        submitModule.mockRejectedValue(
            new ApiError('Submission Type is required.', 400),
        );

        const wrapper = mountStepper();
        await flushPromises();
        useDraftStore().loadDraft('draft-7', {});

        const vm = wrapper.vm as unknown as StepperVm;
        const ok = await vm.submitFiling();

        expect(ok).toBe(false);
        expect(submitModule).toHaveBeenCalled();
        expect(vm.state.submissionError).toBe('Submission Type is required.');
    });

    it('keeps a bug out of the message', async () => {
        routeQuery.value = { permitId: 'permit-1' };
        submitModule.mockRejectedValue(new TypeError('x is undefined'));

        const wrapper = mountStepper();
        await flushPromises();
        useDraftStore().loadDraft('draft-7', {});

        const vm = wrapper.vm as unknown as StepperVm;
        await vm.submitFiling();

        expect(vm.state.submissionError).not.toContain('undefined');
        expect(vm.state.submissionError).toContain('Please try again');
    });

    it('saves the draft and returns to the parent permit on save and exit', async () => {
        routeQuery.value = { permitId: 'permit-1' };

        const wrapper = mountStepper();
        await flushPromises();
        const store = useDraftStore();
        store.loadDraft('draft-7', { x: 1 });
        const saveNow = vi.spyOn(store, 'saveNow').mockResolvedValue();

        await (wrapper.vm as unknown as StepperVm).saveAndExit();

        expect(saveNow).toHaveBeenCalled();
        expect(routerPush).toHaveBeenCalledWith({
            name: 'permitDetails',
            params: { id: 'permit-1' },
        });
    });

    it('exits to the dashboard when the filing has no parent permit', async () => {
        routeQuery.value = {};

        const wrapper = mountStepper();
        await flushPromises();
        vi.spyOn(useDraftStore(), 'saveNow').mockResolvedValue();

        await (wrapper.vm as unknown as StepperVm).saveAndExit();

        expect(routerPush).toHaveBeenCalledWith({ name: 'root' });
    });

    describe('resuming a draft', () => {
        const resumeAt = async (currentStep: string) => {
            routeQuery.value = { draftId: 'draft-7' };
            fetchDraft.mockResolvedValue({
                id: 'draft-7',
                data: {},
                current_step: currentStep,
            });

            const wrapper = mountStepper();
            await flushPromises();
            return (wrapper.vm as unknown as { resumeStep: number }).resumeStep;
        };

        it('reopens the step the draft was left on', async () => {
            expect(await resumeAt('Details')).toBe(2);
            expect(await resumeAt('Submission Information')).toBe(1);
        });

        it('falls back to the first step for a step name it no longer has', async () => {
            // A renamed or removed step must not resume at 0.
            expect(await resumeAt('Some Retired Step')).toBe(1);
        });

        it('starts at the first step when the draft never recorded one', async () => {
            expect(await resumeAt('')).toBe(1);
        });

        it('starts at the first step for a fresh filing', async () => {
            routeQuery.value = {};

            const wrapper = mountStepper();
            await flushPromises();

            expect(
                (wrapper.vm as unknown as { resumeStep: number }).resumeStep,
            ).toBe(1);
            expect(fetchDraft).not.toHaveBeenCalled();
        });
    });

    it('refuses to submit without an active draft', async () => {
        routeQuery.value = { permitId: 'permit-1' };

        const wrapper = mountStepper();
        await flushPromises();

        const vm = wrapper.vm as unknown as StepperVm;
        const ok = await vm.submitFiling();

        expect(ok).toBe(false);
        expect(submitModule).not.toHaveBeenCalled();
        expect(vm.state.submissionError).toBe('No active draft found.');
    });

    describe('URL gate (certification lock)', () => {
        const certDetail = (status: string) => ({
            aliased_data: {
                sub_requirement_assessment_n1: {
                    aliased_data: {
                        process_status: { display_value: status },
                    },
                },
            },
        });

        it('redirects to view-only when THIS cert is Completed', async () => {
            sessionStorage.setItem(
                'bcap_cert_reqs_permit-1',
                JSON.stringify(['rc-req-1']),
            );
            routeQuery.value = {
                permitId: 'permit-1',
                requirementId: 'rc-req-1',
            };
            fetchRequirementDetails.mockResolvedValue([
                certDetail('Completed'),
            ]);

            mountStepper();
            await flushPromises();

            expect(fetchRequirementDetails).toHaveBeenCalledWith(['rc-req-1']);
            expect(routerReplace).toHaveBeenCalledWith({
                query: {
                    permitId: 'permit-1',
                    requirementId: 'rc-req-1',
                    view: '1',
                },
            });
        });

        it('redirects to view-only when THIS cert is Submitted', async () => {
            sessionStorage.setItem(
                'bcap_cert_reqs_permit-1',
                JSON.stringify(['rc-req-1']),
            );
            routeQuery.value = {
                permitId: 'permit-1',
                requirementId: 'rc-req-1',
            };
            fetchRequirementDetails.mockResolvedValue([
                certDetail('Submitted'),
            ]);

            mountStepper();
            await flushPromises();

            expect(routerReplace).toHaveBeenCalled();
        });

        it('does not redirect when THIS cert is not yet complete', async () => {
            sessionStorage.setItem(
                'bcap_cert_reqs_permit-1',
                JSON.stringify(['rc-req-1']),
            );
            routeQuery.value = {
                permitId: 'permit-1',
                requirementId: 'rc-req-1',
            };
            fetchRequirementDetails.mockResolvedValue([certDetail('Required')]);

            mountStepper();
            await flushPromises();

            expect(routerReplace).not.toHaveBeenCalled();
        });

        it('does not redirect when ?view is already present', async () => {
            sessionStorage.setItem(
                'bcap_cert_reqs_permit-1',
                JSON.stringify(['rc-req-1']),
            );
            routeQuery.value = {
                permitId: 'permit-1',
                requirementId: 'rc-req-1',
                view: '1',
            };

            mountStepper();
            await flushPromises();

            expect(fetchRequirementDetails).not.toHaveBeenCalled();
            expect(routerReplace).not.toHaveBeenCalled();
        });

        it('does not redirect when the other cert is complete but this one is not', async () => {
            // cert-a is this workflow; cert-b is the sibling that is Completed.
            // cert-a should still be fillable.
            sessionStorage.setItem(
                'bcap_cert_reqs_permit-1',
                JSON.stringify(['cert-a', 'cert-b']),
            );
            routeQuery.value = {
                permitId: 'permit-1',
                requirementId: 'cert-a',
            };
            // The server reports cert-a as Required (not yet complete).
            fetchRequirementDetails.mockResolvedValue([certDetail('Required')]);

            mountStepper();
            await flushPromises();

            // Only cert-a (this workflow) is checked.
            expect(fetchRequirementDetails).toHaveBeenCalledWith(['cert-a']);
            expect(routerReplace).not.toHaveBeenCalled();
        });

        it('does not check when this workflow is not in the cert list', async () => {
            // requirementId is present but not among the known certs.
            sessionStorage.setItem(
                'bcap_cert_reqs_permit-1',
                JSON.stringify(['rc-req-1']),
            );
            routeQuery.value = {
                permitId: 'permit-1',
                requirementId: 'some-other-req',
            };

            mountStepper();
            await flushPromises();

            expect(fetchRequirementDetails).not.toHaveBeenCalled();
            expect(routerReplace).not.toHaveBeenCalled();
        });

        it('does not redirect (fail open) when the server check throws', async () => {
            sessionStorage.setItem(
                'bcap_cert_reqs_permit-1',
                JSON.stringify(['rc-req-1']),
            );
            routeQuery.value = {
                permitId: 'permit-1',
                requirementId: 'rc-req-1',
            };
            fetchRequirementDetails.mockRejectedValue(new Error('403'));

            mountStepper();
            await flushPromises();

            expect(routerReplace).not.toHaveBeenCalled();
        });

        it('does not check when no cert key exists in sessionStorage', async () => {
            routeQuery.value = {
                permitId: 'permit-1',
                requirementId: 'rc-req-1',
            };

            mountStepper();
            await flushPromises();

            expect(fetchRequirementDetails).not.toHaveBeenCalled();
            expect(routerReplace).not.toHaveBeenCalled();
        });
    });
});
