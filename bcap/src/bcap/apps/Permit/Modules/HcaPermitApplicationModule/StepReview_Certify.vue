<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import type { ArchesDraftData } from '@/bcap/types.ts';

defineProps<{
    isSubmittedView?: boolean;
    resourceData?: ArchesDraftData | null;
}>();

const route = useRoute();

type SectionSummaryItem = { name: string; status: string };
const sectionSummary = ref<SectionSummaryItem[]>([]);

onMounted(() => {
    const permitId =
        (route.query.permit as string | undefined) ??
        (route.query.permitId as string | undefined);
    if (!permitId) return;
    try {
        const raw = localStorage.getItem(`bcap_sections_${permitId}`);
        if (raw) sectionSummary.value = JSON.parse(raw);
    } catch {
        // Ignore parse errors — summary is display-only.
    }
});

const isValid = () => true;
defineExpose({ isValid });
</script>

<template>
    <div class="cert-review">
        <section
            v-if="sectionSummary.length"
            class="cert-section-summary"
        >
            <h3>Application section summary</h3>
            <ul class="cert-summary-list">
                <li
                    v-for="item in sectionSummary"
                    :key="item.name"
                    class="cert-summary-item"
                >
                    <span class="cert-summary-name">{{ item.name }}</span>
                    <span class="cert-summary-status">{{ item.status }}</span>
                </li>
            </ul>
        </section>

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

.cert-section-summary h3 {
    font-size: 1rem;
    font-weight: 700;
    margin-bottom: 0.75rem;
    color: var(--bc-navy, #003366);
}

.cert-summary-list {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
}

.cert-summary-item {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.4rem 0.75rem;
    background: #f8fafc;
    border-radius: 4px;
    font-size: 14px;
}

.cert-summary-name {
    font-weight: 600;
    color: #1f2937;
}

.cert-summary-status {
    color: #64748b;
    white-space: nowrap;
}

.cert-review-message {
    font-size: 14px;
    color: #374151;
}
</style>
