<script setup lang="ts">
import { computed, reactive, ref, onMounted, watch } from 'vue';
import type { Component, Ref } from 'vue';
import { useDraftStore } from '@/bcap/stores/draft.ts';
import { useRoute, useRouter } from 'vue-router';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import Stepper from 'primevue/stepper';
import Step from 'primevue/step';
import StepPanel from 'primevue/steppanel';
import StepList from 'primevue/steplist';
import StepPanels from 'primevue/steppanels';
import ProgressSpinner from 'primevue/progressspinner';
import StepperNavigation from '@/bcgov_arches_common/components/Stepper/components/StepperNavigation/StepperNavigation.vue';
import Panel from 'primevue/panel';
import type { StepperProps, StepperState } from 'primevue/stepper';
import Step99_Review from '@/bcap/apps/Permit/Modules/Step99_Review.vue';
import { inlineMessage, notifyError } from '@/bcap/notify.ts';
import InlineError from '@/bcap/components/InlineError.vue';
import type { ArchesDraftData } from '@/bcap/types.ts';
import type {
    BcapServiceRequest,
    DraftPayloadWritable,
    HcaPermitApplication,
    PermitApplication,
} from '@/bcap/client/types.gen.ts';
import {
    submitModule,
    fetchDraft,
    fetchRequirementDetails,
    setRequirementStatus,
} from '@/bcap/apps/Permit/api.ts';
import { ProcessStatus } from '@/bcap/apps/Permit/processStatus.ts';
import { routeNames } from '@/bcap/apps/Permit/routes.ts';
import { GraphSlug } from '@/bcap/apps/Permit/graphSlug.ts';
import { UserFacingError } from '@/bcap/api.ts';

// One content step: a nav-rail label, the component to render, and an optional
// panel heading (defaults to the label; pass '' to render no heading).
interface WorkflowStep {
    label: string;
    component: Component;
    heading?: string;
}

// A rendered step exposes isValid() so the shell can gate navigation.
interface StepInstance {
    isValid?: () => boolean;
}

const props = withDefaults(
    defineProps<{
        graphSlug: GraphSlug;
        title: string;
        steps: WorkflowStep[];
        submitLabel?: string;
        // How to persist on the final step. Defaults to the module-filing flow
        // (submitModule against the parent permit). The base permit application
        // has no parent, so it passes its own that calls submitApplication.
        submit?: () => Promise<
            PermitApplication | BcapServiceRequest | HcaPermitApplication | null
        >;
        // The Review/Submitted step body. Defaults to the generic summary of
        // every filled node; the base permit passes a curated version.
        reviewComponent?: Component;
        // Open directly on the review step, hiding the submit button, so a
        // completed section can be browsed without re-submitting.
        viewOnly?: boolean;
        // Optional async hook for multi-section workflows (e.g. HCA). Called
        // in onMounted after initDraft resets the store but before
        // isDataLoaded=true causes step components to mount, so the draft store
        // is populated before any widget initialises its local state.
        // Not called when resuming via ?draftId= (WorkflowStepper handles that).
        beforeRender?: () => Promise<void>;
    }>(),
    {
        submitLabel: 'Create Request',
        reviewComponent: Step99_Review,
        submit: undefined,
        viewOnly: false,
        beforeRender: undefined,
    },
);

const defaultSubmit = async (): Promise<PermitApplication | null> => {
    if (!draft.draftId) throw new UserFacingError('No active draft found.');
    if (!draft.parentPermitId)
        throw new UserFacingError('No permit associated with this filing.');
    return submitModule(
        draft.parentPermitId,
        draft.draftId,
        props.graphSlug,
        // The store holds the draft loosely; the submit spec is one graph's
        // aliased data, which is what the steps have been writing into it.
        draft.draftData as DraftPayloadWritable['data'],
    );
};

const route = useRoute();
const router = useRouter();
const draft = useDraftStore();
// The permit this filing was started from. From the URL when starting fresh, or
// the loaded draft's parent_resource_id when resuming.
// Module-filing links pass the parent as ?permit=; direct-to-workflow links use
// ?permitId=. Accept both so section-only workflows (HCA) get the back link.
draft.initDraft(
    props.graphSlug,
    (route.query.permitId as string) ?? (route.query.permit as string) ?? null,
);

const state = reactive({
    submitted: false,
    submitting: false,
    savingDraft: false,
    confirmingExit: false,
    isDataLoaded: false,
    finalizedResourceData: null as
        PermitApplication | BcapServiceRequest | HcaPermitApplication | null,
    // Shown under the header, beside the button that failed, until the next try.
    submissionError: '',
    loadError: '',
});

// The rail's steps: the caller's, then the two this shell always appends.
const stepNames = computed(() => [
    ...props.steps.map((step) => step.label),
    'Review Submission',
    'Submission Complete',
]);

const reviewStepNumber = computed(() => stepNames.value.length - 1);
const totalSteps = computed(() => stepNames.value.length);

// The filing summary to return to: the parent permit while filing a module, or
// the just-created permit on the base application's completion step.
const permitBackLink = computed(() => {
    const id =
        draft.parentPermitId ?? state.finalizedResourceData?.resourceinstanceid;
    return id ? { name: routeNames.permitDetails, params: { id } } : null;
});

// In view-only mode the user arrives from either the internal or external
// dashboard. Use the route guard flag to send them back to the right one.
const viewOnlyBackLink = computed(() => {
    const id = draft.parentPermitId;
    if (!id) return null;
    const name = route.meta.requiresInternal
        ? routeNames.internalPermitDetails
        : routeNames.permitDetails;
    return { name, params: { id } };
});

const finalizedDataForReview = computed<ArchesDraftData | null>(() => {
    if (!state.finalizedResourceData?.aliased_data) return null;
    return state.finalizedResourceData.aliased_data as ArchesDraftData;
});

// Rendered step instances, indexed 0-based, for calling their isValid().
const stepEls = ref<StepInstance[]>([]);
const setStepRef = (index: number, el: unknown) => {
    stepEls.value[index] = (el as StepInstance) ?? {};
};

const stepStatuses: Ref<boolean[]> = ref([]);
const setCurrentStepValid = (isValid: boolean, stepNumber: number) => {
    stepStatuses.value[stepNumber - 1] = isValid;
};

const stepperProps: Ref<StepperProps | null> = ref(null);
const stepperState: Ref<StepperState | null> = ref(null);
const myStepper = ref();
const resumeStep = ref(1);
let lastStep = 1;

const currentStep = computed(() => myStepper.value?.d_value);
const currentStepIsValid = computed(
    () => stepStatuses.value[currentStep.value - 1],
);

const stepIsValid = (step: number): boolean => {
    const el = stepEls.value[step - 1];
    let valid = true;
    if (typeof el?.isValid === 'function') valid = el.isValid();
    if (step === totalSteps.value) state.submitted = true;
    return valid;
};

const submitFiling = async (): Promise<boolean> => {
    state.submitting = true;
    state.submissionError = '';
    try {
        const response = await (props.submit ?? defaultSubmit)();
        if (response) state.finalizedResourceData = response;
        return true;
    } catch (error) {
        state.submissionError = inlineMessage(error);
        return false;
    } finally {
        state.submitting = false;
    }
};

const print = () => window.print();

// Leave the form with the draft written: flush the pending autosave, then go
// back to the filing summary this was started from, or the dashboard when the
// filing has no parent permit yet.
const saveAndExit = async () => {
    state.savingDraft = true;
    try {
        await draft.saveNow();
    } catch (error) {
        notifyError('Failed to save draft before exit', error);
    } finally {
        state.savingDraft = false;
        state.confirmingExit = false;
    }
    router.push(permitBackLink.value ?? { name: routeNames.home });
};

const activateNextStep = async () => {
    if (currentStep.value === totalSteps.value) {
        print();
    } else if (currentStep.value === totalSteps.value - 1) {
        const success = await submitFiling();
        if (success) {
            myStepper.value.d_value++;
            setCurrentStepValid(true, myStepper.value.d_value);
        }
    } else {
        myStepper.value.d_value++;
        setCurrentStepValid(
            stepIsValid(myStepper.value.d_value),
            myStepper.value.d_value,
        );
    }
};

const activatePreviousStep = () => {
    setCurrentStepValid(
        stepIsValid(myStepper.value.d_value - 1),
        myStepper.value.d_value - 1,
    );
    myStepper.value.d_value--;
};

const activateStep = (step: number) => {
    if (step > lastStep && !stepIsValid(lastStep)) {
        myStepper.value.d_value = lastStep;
    } else {
        lastStep = step;
        setCurrentStepValid(stepIsValid(step), step);
    }
};

const nextLabel = computed(() => {
    if (currentStep.value === totalSteps.value) return 'Print';
    return currentStep.value < totalSteps.value - 1
        ? 'Next'
        : props.submitLabel;
});

const showPrevious = computed(
    () => !(currentStep.value === totalSteps.value || currentStep.value === 1),
);

// In viewOnly mode, hide the Next/Submit button once the user reaches the
// review step — they can still navigate backwards through the form steps.
const showNextButton = computed(
    () => !props.viewOnly || currentStep.value < reviewStepNumber.value,
);

const headingFor = (step: WorkflowStep) => step.heading ?? step.label;

// The last step only follows a submission, so a draft is never left on it.
const resumableStepNames = computed(() => stepNames.value.slice(0, -1));

const currentStepName = computed(
    () => resumableStepNames.value[currentStep.value - 1] ?? '',
);

watch(currentStepName, (name) => name && draft.setCurrentStep(name));

// Mark the linked requirement as In Progress the first time the user saves
// data. Fires once per session (savedOnce resets on initDraft/loadDraft).
// Skipped in view-only mode and when no requirementId is present.
watch(
    () => draft.savedOnce,
    async (fired) => {
        if (!fired) return;
        const requirementId = route.query.requirementId as string | undefined;
        if (!requirementId || props.viewOnly || route.query.view) return;
        try {
            await setRequirementStatus(requirementId, ProcessStatus.InProgress);
        } catch {
            // Non-fatal: status update failure should not block the workflow.
        }
    },
);

const stepNumberOf = (name: string) =>
    Math.max(1, resumableStepNames.value.indexOf(name) + 1);

onMounted(async () => {
    try {
        // URL gate: if this workflow is a certification step and it has already
        // been completed, redirect to view-only so a stale bookmark or direct
        // URL cannot trigger a re-submission.
        // ProcessModules stores the cert requirement IDs in sessionStorage; if
        // this workflow's requirementId is among them, fetch its own status and
        // lock it when complete. Other certs being complete does not lock this
        // one — both certs must be independently fillable.
        let wasRedirectedToView = false;
        if (!route.query.view) {
            const permitId =
                (route.query.permitId as string | undefined) ??
                (route.query.permit as string | undefined);
            const thisReqId = route.query.requirementId as string | undefined;
            const rawIds = permitId
                ? sessionStorage.getItem(`bcap_cert_reqs_${permitId}`)
                : null;
            const certReqIds: string[] = rawIds ? JSON.parse(rawIds) : [];
            // Only apply the gate when this workflow is itself a cert step.
            if (thisReqId && certReqIds.includes(thisReqId)) {
                try {
                    const details = await fetchRequirementDetails([thisReqId]);
                    const isComplete = details.some((d) => {
                        const status =
                            d.aliased_data?.sub_requirement_assessment_n1
                                ?.aliased_data?.process_status?.display_value ??
                            '';
                        return (
                            status === ProcessStatus.Completed ||
                            status === ProcessStatus.Submitted
                        );
                    });
                    if (isComplete) {
                        await router.replace({
                            query: { ...route.query, view: '1' },
                        });
                        wasRedirectedToView = true;
                    }
                } catch {
                    // Fail open: if the server check fails, allow edit access.
                }
            }
        }

        // Only load an existing draft. A new one isn't created until the first
        // edit (store.ensureDraftId), so an abandoned form leaves no empty draft.
        const targetDraftId = route.query.draftId;
        if (targetDraftId) {
            const loaded = await fetchDraft(
                props.graphSlug,
                targetDraftId as string,
            );
            draft.loadDraft(
                loaded.id,
                (loaded.data || {}) as ArchesDraftData,
                loaded.current_step || '',
            );
            draft.parentPermitId =
                loaded.parent_resource_id || draft.parentPermitId;
            resumeStep.value = stepNumberOf(loaded.current_step || '');
            lastStep = resumeStep.value;
        } else if (props.beforeRender) {
            // Multi-section workflows load their draft here so the store is
            // populated before isDataLoaded=true causes step components to
            // mount — preventing widgets from initialising with stale state.
            await props.beforeRender();
        }
        // View-only mode opens directly on the review step so the user can
        // read their submitted answers without being able to re-submit.
        if (props.viewOnly || wasRedirectedToView) {
            resumeStep.value = reviewStepNumber.value;
            lastStep = reviewStepNumber.value;
        }
        document.title = props.title;
        state.isDataLoaded = true;
    } catch (error) {
        state.loadError = inlineMessage(error);
        state.isDataLoaded = true;
    }
});
</script>

<template>
    <div
        v-if="state.submitting"
        class="submit-overlay"
    >
        <ProgressSpinner />
    </div>
    <Panel class="full-height">
        <div
            v-if="!state.isDataLoaded"
            style="display: flex; justify-content: center; padding: 3rem"
        >
            <ProgressSpinner />
        </div>

        <InlineError
            v-else-if="state.loadError"
            title="Your draft could not be loaded."
            :detail="state.loadError"
            class="submission-error"
        />

        <!-- View-only: render just the review content, no stepper chrome. -->
        <div v-else-if="viewOnly">
            <RouterLink
                v-if="viewOnlyBackLink"
                :to="viewOnlyBackLink"
                class="back-to-permit"
            >
                <i class="fa-solid fa-chevron-left"></i>
                Back to Summary
            </RouterLink>
            <component :is="reviewComponent" />
        </div>

        <Stepper
            v-if="state.isDataLoaded && !state.loadError && !viewOnly"
            ref="myStepper"
            :state="stepperState"
            :props="stepperProps"
            :value="resumeStep"
            linear
            @update:value="activateStep"
        >
            <div class="bc-stepper-layout">
                <aside class="bc-stepper-nav">
                    <p class="bc-stepper-nav-label">Your progress</p>
                    <StepList>
                        <Step
                            v-for="(name, i) in stepNames"
                            :key="i"
                            :value="i + 1"
                        >
                            {{ name }}
                        </Step>
                    </StepList>
                </aside>
                <div class="bc-stepper-main">
                    <RouterLink
                        v-if="permitBackLink && currentStep === 1"
                        :to="permitBackLink"
                        class="back-to-permit"
                    >
                        <i class="fa-solid fa-chevron-left"></i>
                        Back to Summary
                    </RouterLink>
                    <header class="bc-step-header">
                        <div>
                            <p class="bc-step-eyebrow">
                                Step {{ currentStep }} of {{ totalSteps }}
                            </p>
                            <h1 class="bc-step-title">{{ title }}</h1>
                        </div>
                        <div class="bc-step-actions">
                            <Button
                                v-if="
                                    currentStep > 1 && currentStep < totalSteps
                                "
                                type="button"
                                class="save-exit"
                                severity="secondary"
                                outlined
                                :disabled="state.savingDraft"
                                @click="state.confirmingExit = true"
                            >
                                <i
                                    class="fa-solid"
                                    :class="
                                        state.savingDraft
                                            ? 'fa-circle-notch fa-spin'
                                            : 'fa-floppy-disk'
                                    "
                                ></i>
                                Save &amp; exit
                            </Button>
                            <StepperNavigation
                                :step-number="currentStep"
                                :is-valid="currentStepIsValid"
                                :show-previous="showPrevious"
                                :show-next="showNextButton"
                                :next-label="nextLabel"
                                @next-click="activateNextStep"
                                @previous-click="activatePreviousStep"
                            ></StepperNavigation>
                        </div>
                    </header>
                    <InlineError
                        v-if="state.submissionError"
                        title="Your filing could not be submitted."
                        :detail="state.submissionError"
                        class="submission-error"
                    />

                    <InlineError
                        v-else-if="draft.saveError"
                        title="Your draft could not be saved."
                        :detail="draft.saveError"
                        class="submission-error"
                    />
                    <StepPanels class="bc-step-card">
                        <StepPanel
                            v-for="(step, i) in steps"
                            :key="i"
                            :value="i + 1"
                        >
                            <h3
                                v-if="headingFor(step)"
                                class="heading-margin-bottom"
                            >
                                {{ headingFor(step) }}
                            </h3>
                            <component
                                :is="step.component"
                                :ref="(el: unknown) => setStepRef(i, el)"
                                @update:step-is-valid="
                                    setCurrentStepValid($event, i + 1)
                                "
                            ></component>
                        </StepPanel>
                        <StepPanel :value="reviewStepNumber">
                            <h3 class="heading-margin-bottom">
                                Review Submission
                            </h3>
                            <component
                                :is="reviewComponent"
                                :ref="
                                    (el: unknown) =>
                                        setStepRef(reviewStepNumber - 1, el)
                                "
                                @update:step-is-valid="
                                    setCurrentStepValid(
                                        $event,
                                        reviewStepNumber,
                                    )
                                "
                            ></component>
                        </StepPanel>
                        <StepPanel :value="totalSteps">
                            <h3 class="heading-margin-bottom">Submitted</h3>
                            <component
                                :is="reviewComponent"
                                :ref="
                                    (el: unknown) =>
                                        setStepRef(totalSteps - 1, el)
                                "
                                :is-submitted-view="true"
                                :resource-data="finalizedDataForReview"
                                @update:step-is-valid="
                                    setCurrentStepValid($event, totalSteps)
                                "
                            ></component>
                            <RouterLink
                                v-if="permitBackLink"
                                :to="permitBackLink"
                                class="back-to-permit mt-4"
                            >
                                <i class="fa-solid fa-chevron-left"></i>
                                Back to Summary
                            </RouterLink>
                        </StepPanel>
                        <div class="bc-step-actions">
                            <StepperNavigation
                                :step-number="currentStep"
                                :is-valid="currentStepIsValid"
                                :show-previous="showPrevious"
                                :show-next="showNextButton"
                                :next-label="nextLabel"
                                @next-click="activateNextStep"
                                @previous-click="activatePreviousStep"
                            ></StepperNavigation>
                        </div>
                    </StepPanels>
                </div>
            </div>
        </Stepper>
    </Panel>

    <Dialog
        v-model:visible="state.confirmingExit"
        modal
        :closable="false"
        header="Save and exit?"
        :style="{ width: '30rem' }"
    >
        <p>
            Your answers are saved as a draft and this filing stays unsubmitted.
            You can pick it up again from the Draft modules list.
        </p>
        <template #footer>
            <Button
                label="Keep editing"
                text
                :disabled="state.savingDraft"
                @click="state.confirmingExit = false"
            />
            <Button
                label="Save & exit"
                :loading="state.savingDraft"
                @click="saveAndExit"
            />
        </template>
    </Dialog>
    <br />
    <br />
    <br />
</template>

<style>
@import url('@/bcgov_arches_common/css/arches_common.css');
@import url('@/bcap/styles/bc-stepper.css');
.language-selector {
    display: none;
}
/* The shared nav is laid out by .bc-step-actions now; just drop the empty
   spacer it inserts when Previous is hidden. */
.stepper-nav-panel {
    display: flex;
    align-items: center;
    gap: 1rem;
}
.stepper-nav-panel > div {
    display: none;
}
@media print {
    aside,
    .bc-stepper-nav,
    .stepper-nav-panel,
    .sidenav {
        display: none !important;
    }
}
/* Spaced off the gold rule like the step card, which then closes up under it. */
.submission-error {
    margin-top: 2rem;
}
.submission-error + .bc-step-card {
    margin-top: 1rem;
}
.back-to-permit {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    /* Same fixed line box as the rail's "Your progress" label so the two center
       on the same line on step 1, where this is the header's first line. */
    min-height: 1.75rem;
    margin-bottom: 1rem;
    line-height: 1;
    color: var(--bc-navy, #003366);
    font-weight: 700;
    text-decoration: none;
}
.back-to-permit .fa-chevron-left {
    font-size: 0.85em;
    line-height: 1;
    position: relative;
    top: 1px;
}
.back-to-permit:hover {
    color: #1a5a96;
    text-decoration: none;
}
</style>
<style scoped>
.submit-overlay {
    display: flex;
    justify-content: center;
    align-items: center;
    opacity: 0.7;
    position: absolute;
    width: 100vw;
    height: 100vh;
    background: white;
    z-index: 500;
    left: 0;
    top: 0;
}
</style>
