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
        'material_collection',
        emit,
    );

const sampleAnalysisNonAlignmentVisible = computed(
    () =>
        typedDraftData.value?.material_collection?.aliased_data
            ?.does_sample_analysis_align?.node_value === false,
);

const materialAnalysisNonAlignmentVisible = computed(
    () =>
        typedDraftData.value?.material_collection?.aliased_data
            ?.does_material_analysis_align?.node_value === false,
);

defineExpose({ isValid });
</script>

<template>
    <Form
        :validate-on-blur="true"
        :validate-on-value-update="true"
        :validate-on-mount="false"
    >
        <FieldSet legend="Sample & Material Analysis">
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.material_collection?.aliased_data
                        ?.does_sample_analysis_align
                "
                graph-slug="hca_permit_application"
                node-alias="does_sample_analysis_align"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'does_sample_analysis_align',
                        'material_collection',
                    )
                "
            />
            <GenericWidget
                v-if="sampleAnalysisNonAlignmentVisible"
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.material_collection?.aliased_data
                        ?.sample_analysis_non_alignment
                "
                graph-slug="hca_permit_application"
                node-alias="sample_analysis_non_alignment"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'sample_analysis_non_alignment',
                        'material_collection',
                    )
                "
            />
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.material_collection?.aliased_data
                        ?.does_material_analysis_align
                "
                graph-slug="hca_permit_application"
                node-alias="does_material_analysis_align"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'does_material_analysis_align',
                        'material_collection',
                    )
                "
            />
            <GenericWidget
                v-if="materialAnalysisNonAlignmentVisible"
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.material_collection?.aliased_data
                        ?.material_analysis_non_alignment
                "
                graph-slug="hca_permit_application"
                node-alias="material_analysis_non_alignment"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'material_analysis_non_alignment',
                        'material_collection',
                    )
                "
            />
        </FieldSet>
    </Form>
</template>
