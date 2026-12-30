<script setup lang="ts">
import { useRoute } from 'vue-router';
import type { ArchesDraftData } from '@/bcap/types.ts';
import SectionSummaryPanel from './SectionSummaryPanel.vue';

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
    <div class="cert-review">
        <SectionSummaryPanel :permit-id="permitId" />

        <p
            v-if="isSubmittedView"
            class="cert-review-message"
        >
            Your certification has been submitted.
        </p>
        <p
            v-else
            class="cert-review-message"
        >
            Review the section summary above, then click
            <strong>Certify</strong>
            to submit your certification.
        </p>
    </div>
</template>

<style scoped>
.cert-review {
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
}

.cert-review-message {
    font-size: 14px;
    color: #374151;
}
</style>
