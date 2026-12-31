<script setup lang="ts">
import WorkflowStepper from '@/bcap/apps/Permit/Modules/WorkflowStepper.vue';
import { GraphSlug } from '@/bcap/apps/Permit/graphSlug.ts';
import { useDraftStore } from '@/bcap/stores/draft.ts';
import {
    createSectionDraft,
    fetchWorkflowSession,
    setRequirementStatus,
} from '@/bcap/apps/Permit/api.ts';
import { useRoute, useRouter } from 'vue-router';
import type { ArchesDraftData } from '@/bcap/types.ts';

import Step1_About from './steps/Step1_About.vue';
import Step2_SiteRecording from './steps/Step2_SiteRecording.vue';
import Step3_Excavation from './steps/Step3_Excavation.vue';
import Step4_CmtRockArt from './steps/Step4_CmtRockArt.vue';
import Step5_WetSitesHistoricalSites from './steps/Step5_WetSitesHistoricalSites.vue';
import Step6_SiteFlagging from './steps/Step6_SiteFlagging.vue';

const SECTION = 'site_recording';

const steps = [
    { label: 'About This Section', component: Step1_About },
    { label: 'Site Recording', component: Step2_SiteRecording },
    { label: 'Excavation', component: Step3_Excavation },
    { label: 'CMT Survey & Rock Art', component: Step4_CmtRockArt },
    {
        label: 'Wet Sites & Historical Sites',
        component: Step5_WetSitesHistoricalSites,
    },
    {
        label: 'Site Flagging & Additional Discussion',
        component: Step6_SiteFlagging,
    },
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
        title="HCA Permit Application — Site Recording"
        :steps="steps"
        submit-label="Save Section"
        :submit="submit"
        :view-only="!!route.query.view"
        :before-render="beforeRender"
    />
</template>
