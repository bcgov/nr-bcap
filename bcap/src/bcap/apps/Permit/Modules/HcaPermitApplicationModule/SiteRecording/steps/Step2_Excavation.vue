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

const excavationAlternateVisible = computed(
    () =>
        typedDraftData.value?.site_recording?.aliased_data
            ?.does_excavation_align?.node_value === false,
);

defineExpose({ isValid });
</script>

<template>
    <Form
        :validate-on-blur="true"
        :validate-on-value-update="true"
        :validate-on-mount="false"
    >
        <FieldSet legend="Excavation">
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.site_recording?.aliased_data
                        ?.excavation_description
                "
                graph-slug="hca_permit_application"
                node-alias="excavation_description"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'excavation_description',
                        'site_recording',
                    )
                "
            />
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.site_recording?.aliased_data
                        ?.does_excavation_align
                "
                graph-slug="hca_permit_application"
                node-alias="does_excavation_align"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'does_excavation_align',
                        'site_recording',
                    )
                "
            />
            <GenericWidget
                v-if="excavationAlternateVisible"
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.site_recording?.aliased_data
                        ?.excavation_alternate_approach
                "
                graph-slug="hca_permit_application"
                node-alias="excavation_alternate_approach"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'excavation_alternate_approach',
                        'site_recording',
                    )
                "
            />
            <GenericWidget
                v-if="excavationAlternateVisible"
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.site_recording?.aliased_data
                        ?.excavation_alternate_approach_rationale
                "
                graph-slug="hca_permit_application"
                node-alias="excavation_alternate_approach_rationale"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'excavation_alternate_approach_rationale',
                        'site_recording',
                    )
                "
            />
        </FieldSet>
    </Form>
</template>
