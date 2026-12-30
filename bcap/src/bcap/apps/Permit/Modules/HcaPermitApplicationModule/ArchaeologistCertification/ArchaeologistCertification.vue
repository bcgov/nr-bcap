<script setup lang="ts">
import WorkflowStepper from '@/bcap/apps/Permit/Modules/WorkflowStepper.vue';
import { GraphSlug } from '@/bcap/apps/Permit/graphSlug.ts';
import { useDraftStore } from '@/bcap/stores/draft.ts';
import {
    createSectionDraft,
    fetchCurrentContributor,
    fetchWorkflowSession,
    setRequirementStatus,
} from '@/bcap/apps/Permit/api.ts';
import { useRoute, useRouter } from 'vue-router';
import type { ArchesDraftData } from '@/bcap/types.ts';

import Step1_About from './steps/Step1_About.vue';
import Step2_Certify from './steps/Step2_Certify.vue';
import StepReview_Certify from '../StepReview_Certify.vue';

const SECTION = 'references_certification';

const steps = [
    { label: 'About This Section', component: Step1_About },
    { label: 'Certification Statement', component: Step2_Certify },
];

const draft = useDraftStore();
const route = useRoute();
const router = useRouter();

const beforeRender = async () => {
    const isViewOnly = !!route.query.view;
    const requirementId = route.query.requirementId as string | undefined;
    const sessionId =
        (route.query.sessionId as string | undefined) ??
        (route.query.permit as string | undefined) ??
        requirementId ??
        crypto.randomUUID();
    try {
        let sectionDraft = null;
        try {
            const session = await fetchWorkflowSession(
                GraphSlug.HcaPermitApplication,
                sessionId,
            );
            sectionDraft =
                session.drafts.find((d) => d.section === SECTION) ?? null;
        } catch {
            // No session yet — fall through to create (or bail in view mode).
        }
        if (sectionDraft === null) {
            if (isViewOnly) return;
            sectionDraft = await createSectionDraft(
                GraphSlug.HcaPermitApplication,
                SECTION,
                sessionId,
                route.query.permit as string | undefined,
            );
        }
        draft.loadDraft(
            sectionDraft.id,
            (sectionDraft.data || {}) as ArchesDraftData,
            sectionDraft.current_step || '',
        );
        if (!isViewOnly && !route.query.sessionId) {
            router.replace({ query: { ...route.query, sessionId } });
        }
    } catch {
        // The stepper's saveError banner will surface any subsequent save failure.
    }
};

const submit = async () => {
    // Auto-populate name and date from the authenticated user's Contributor record.
    try {
        const contributor = await fetchCurrentContributor();
        const name = contributor.descriptors?.en?.name ?? '';
        const today = new Date().toISOString().split('T')[0];
        draft.updateValue(
            {
                node_value: { en: { value: name, direction: 'ltr' } },
                display_value: name,
                details: [],
            },
            'archaeologist_certification_name',
            'references_certification',
        );
        draft.updateValue(
            {
                node_value: { en: { value: today, direction: 'ltr' } },
                display_value: today,
                details: [],
            },
            'archaeologist_certification_date',
            'references_certification',
        );
    } catch {
        // Non-fatal: proceed even if the contributor lookup fails.
    }
    await draft.saveNow();
    const requirementId = route.query.requirementId as string | undefined;
    if (requirementId) {
        await setRequirementStatus(requirementId, 'Completed');
    }
    return null;
};
</script>

<template>
    <WorkflowStepper
        :graph-slug="GraphSlug.HcaPermitApplication"
        title="HCA Permit Application — Archaeologist Certification"
        :steps="steps"
        submit-label="Certify"
        :submit="submit"
        :review-component="StepReview_Certify"
        :view-only="!!route.query.view"
        :before-render="beforeRender"
    />
</template>
