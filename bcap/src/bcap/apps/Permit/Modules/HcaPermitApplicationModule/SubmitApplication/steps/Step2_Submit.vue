<script setup lang="ts">
import { ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import Checkbox from 'primevue/checkbox';
import SectionSummaryPanel from '../../SectionSummaryPanel.vue';

const emit = defineEmits(['update:step-is-valid']);

const route = useRoute();
const permitId =
    (route.query.permit as string | undefined) ??
    (route.query.permitId as string | undefined) ??
    '';

const confirmed = ref(false);

const isValid = () => confirmed.value;
defineExpose({ isValid });

watch(confirmed, (val) => emit('update:step-is-valid', val));
</script>

<template>
    <div class="submit-step">
        <SectionSummaryPanel :permit-id="permitId" />

        <div class="cert-checkbox-row">
            <Checkbox
                v-model="confirmed"
                :binary="true"
                input-id="submit-confirm"
            />
            <label for="submit-confirm">
                I confirm I have reviewed all sections and am ready to submit
                the application.
            </label>
        </div>
    </div>
</template>

<style scoped>
.submit-step {
    display: flex;
    flex-direction: column;
    gap: 2rem;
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
