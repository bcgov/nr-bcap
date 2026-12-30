<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import { useRoute } from 'vue-router';
import Checkbox from 'primevue/checkbox';
import { useDraftStep } from '@/bcap/composables/useDraftStep.ts';
import type { HcaPermitApplicationResourceAliasedData } from '@/bcap/client/types.gen.ts';

const emit = defineEmits(['update:step-is-valid']);

useDraftStep<HcaPermitApplicationResourceAliasedData>(
    undefined,
    'references_certification',
    emit,
);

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

const certified = ref(false);

const isValid = () => certified.value;

defineExpose({ isValid });

watch(certified, (val) => emit('update:step-is-valid', val));

const certLabel = computed(() => (certified.value ? 'Certified' : 'I certify'));
</script>

<template>
    <div class="cert-step">
        <section class="cert-section-summary">
            <h3>Application section summary</h3>
            <ul
                v-if="sectionSummary.length"
                class="cert-summary-list"
            >
                <li
                    v-for="item in sectionSummary"
                    :key="item.name"
                    class="cert-summary-item"
                >
                    <span class="cert-summary-name">{{ item.name }}</span>
                    <span class="cert-summary-status">{{ item.status }}</span>
                </li>
            </ul>
            <p
                v-else
                class="cert-summary-placeholder"
            >
                Section summary will appear here once available.
            </p>
        </section>

        <section class="cert-declaration">
            <h3>Proponent Certification</h3>
            <p>
                I, the proponent or authorized representative, hereby certify
                that the information provided in this Heritage Conservation Act
                Permit Application is accurate and complete to the best of my
                knowledge. I certify that I have reviewed the proposed work
                described herein and that it will be conducted in accordance
                with the requirements of the Heritage Conservation Act and
                applicable standards and guidelines. I understand that providing
                false or misleading information may result in permit revocation
                and other consequences under applicable legislation.
            </p>
            <div class="cert-checkbox-row">
                <Checkbox
                    v-model="certified"
                    :binary="true"
                    input-id="proponent-certify"
                />
                <label for="proponent-certify">
                    {{ certLabel }} that the information in this application is
                    accurate and complete.
                </label>
            </div>
        </section>
    </div>
</template>

<style scoped>
.cert-step {
    display: flex;
    flex-direction: column;
    gap: 2rem;
}

.cert-section-summary {
    max-height: 320px;
    overflow-y: auto;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    padding: 1rem;
}

.cert-section-summary h3,
.cert-declaration h3 {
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

.cert-declaration p {
    font-size: 14px;
    line-height: 1.6;
    color: #374151;
    margin-bottom: 1.25rem;
}

.cert-summary-placeholder {
    font-size: 14px;
    color: #94a3b8;
    font-style: italic;
    margin: 0;
}

.cert-checkbox-row {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    font-size: 14px;
    font-weight: 600;
    color: #1f2937;
}
</style>
