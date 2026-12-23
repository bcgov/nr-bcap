<script setup lang="ts">
import { computed } from 'vue';
import { Form } from '@primevue/forms';
import GenericWidget from '@/arches_vue_components/generics/GenericWidget/GenericWidget.vue';
import { EDIT } from '@/arches_vue_components/widgets/constants.ts';
import FieldSet from 'primevue/fieldset';
import { useDraftStep } from '@/bcap/composables/useDraftStep.ts';
import type { HcaPermitApplicationResourceAliasedData } from '@/bcap/client/types.gen.ts';

const emit = defineEmits(['update:step-is-valid']);

const { draftData, typedDraftData, isValid, updateValue } =
    useDraftStep<HcaPermitApplicationResourceAliasedData>(
        undefined,
        'site_recording',
        emit,
    );

const alternateApproachVisible = computed(
    () =>
        typedDraftData.value?.site_recording?.aliased_data
            ?.does_site_recording_align?.node_value === false,
);

defineExpose({ isValid });
</script>

<template>
    <Form
        :validate-on-blur="true"
        :validate-on-value-update="true"
        :validate-on-mount="false"
    >
        <FieldSet legend="Site Recording">
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.site_recording?.aliased_data
                        ?.does_site_recording_align
                "
                graph-slug="hca_permit_application"
                node-alias="does_site_recording_align"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'does_site_recording_align',
                        'site_recording',
                    )
                "
            />
            <GenericWidget
                v-if="alternateApproachVisible"
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.site_recording?.aliased_data
                        ?.site_recording_alternate_approach
                "
                graph-slug="hca_permit_application"
                node-alias="site_recording_alternate_approach"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'site_recording_alternate_approach',
                        'site_recording',
                    )
                "
            />
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.site_recording?.aliased_data
                        ?.site_recording_other_approach_rationale
                "
                graph-slug="hca_permit_application"
                node-alias="site_recording_other_approach_rationale"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'site_recording_other_approach_rationale',
                        'site_recording',
                    )
                "
            />
        </FieldSet>
    </Form>
</template>
