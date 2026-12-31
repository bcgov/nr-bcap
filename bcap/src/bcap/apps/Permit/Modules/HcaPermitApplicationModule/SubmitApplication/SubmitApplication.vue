<script setup lang="ts">
import { useRoute } from 'vue-router';
import WorkflowStepper from '@/bcap/apps/Permit/Modules/WorkflowStepper.vue';
import { GraphSlug } from '@/bcap/apps/Permit/graphSlug.ts';
import { submitHcaPermitApplication } from '@/bcap/apps/Permit/api.ts';
import { UserFacingError } from '@/bcap/api.ts';

import Step1_About from './steps/Step1_About.vue';
import Step2_Submit from './steps/Step2_Submit.vue';
import StepReview_Submit from './StepReview_Submit.vue';

const steps = [
    { label: 'About This Section', component: Step1_About },
    { label: 'Submission Confirmation', component: Step2_Submit },
];

const route = useRoute();

const submit = async () => {
    const permitId =
        (route.query.permit as string | undefined) ??
        (route.query.permitId as string | undefined) ??
        '';
    const sessionId = (route.query.sessionId as string | undefined) ?? permitId;
    const requirementId =
        (route.query.requirementId as string | undefined) ?? '';
    if (!permitId || !sessionId || !requirementId) {
        throw new UserFacingError(
            'Missing permit, session, or requirement context.',
        );
    }
    return submitHcaPermitApplication(permitId, sessionId, requirementId);
};
</script>

<template>
    <WorkflowStepper
        :graph-slug="GraphSlug.HcaPermitApplication"
        title="HCA Permit Application — Submit"
        :steps="steps"
        submit-label="Submit Application"
        :submit="submit"
        :review-component="StepReview_Submit"
        :view-only="!!route.query.view"
    />
</template>
