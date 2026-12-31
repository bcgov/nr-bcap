<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import Checkbox from 'primevue/checkbox';
import { useDraftStep } from '@/bcap/composables/useDraftStep.ts';
import type { HcaPermitApplicationResourceAliasedData } from '@/bcap/client/types.gen.ts';
import SectionSummaryPanel from '../../SectionSummaryPanel.vue';

const emit = defineEmits(['update:step-is-valid']);

useDraftStep<HcaPermitApplicationResourceAliasedData>(
    undefined,
    'references_certification',
    emit,
);

const route = useRoute();
const permitId =
    (route.query.permit as string | undefined) ??
    (route.query.permitId as string | undefined) ??
    '';

const certified = ref(false);

const isValid = () => certified.value;

defineExpose({ isValid });

watch(certified, (val) => emit('update:step-is-valid', val));

const certLabel = computed(() => (certified.value ? 'Certified' : 'I certify'));
</script>

<template>
    <div class="cert-step">
        <SectionSummaryPanel :permit-id="permitId" />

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

.cert-declaration h3 {
    font-size: 1rem;
    font-weight: 700;
    margin-bottom: 0.75rem;
    color: var(--bc-navy, #003366);
}

.cert-declaration p {
    font-size: 14px;
    line-height: 1.6;
    color: #374151;
    margin-bottom: 1.25rem;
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
