<script setup lang="ts">
import { useRoute } from 'vue-router';
import SectionSummaryPanel from '../SectionSummaryPanel.vue';
import type { ArchesDraftData } from '@/bcap/types.ts';

defineProps<{
    isSubmittedView?: boolean;
    resourceData?: ArchesDraftData | null;
}>();

const route = useRoute();
const permitId =
    (route.query.permit as string | undefined) ??
    (route.query.permitId as string | undefined) ??
    '';

const isValid = () => true;
defineExpose({ isValid });
</script>

<template>
    <div class="submit-review">
        <SectionSummaryPanel :permit-id="permitId" />

        <p
            v-if="isSubmittedView"
            class="submit-review-message"
        >
            Your HCA Permit Application has been submitted. The Branch will be
            in touch regarding next steps.
        </p>
        <p
            v-else
            class="submit-review-message"
        >
            Review the section summary above, then click
            <strong>Submit Application</strong>
            to submit your application.
        </p>
    </div>
</template>

<style scoped>
.submit-review {
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
}

.submit-review-message {
    font-size: 14px;
    color: #374151;
}
</style>
