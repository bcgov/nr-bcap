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

const impactsNonAlignmentVisible = computed(
    () =>
        typedDraftData.value?.material_collection?.aliased_data
            ?.does_impacts_assessment_align?.node_value === false,
);

const significanceNonAlignmentVisible = computed(
    () =>
        typedDraftData.value?.material_collection?.aliased_data
            ?.does_significance_align?.node_value === false,
);

defineExpose({ isValid });
</script>

<template>
    <Form
        :validate-on-blur="true"
        :validate-on-value-update="true"
        :validate-on-mount="false"
    >
        <FieldSet legend="Significance & Impacts">
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.material_collection?.aliased_data
                        ?.does_impacts_assessment_align
                "
                graph-slug="hca_permit_application"
                node-alias="does_impacts_assessment_align"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'does_impacts_assessment_align',
                        'material_collection',
                    )
                "
            />
            <GenericWidget
                v-if="impactsNonAlignmentVisible"
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.material_collection?.aliased_data
                        ?.impacts_assessment_non_alignment
                "
                graph-slug="hca_permit_application"
                node-alias="impacts_assessment_non_alignment"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'impacts_assessment_non_alignment',
                        'material_collection',
                    )
                "
            />
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.material_collection?.aliased_data
                        ?.does_significance_align
                "
                graph-slug="hca_permit_application"
                node-alias="does_significance_align"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'does_significance_align',
                        'material_collection',
                    )
                "
            />
            <GenericWidget
                v-if="significanceNonAlignmentVisible"
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.material_collection?.aliased_data
                        ?.significance_non_alignment
                "
                graph-slug="hca_permit_application"
                node-alias="significance_non_alignment"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'significance_non_alignment',
                        'material_collection',
                    )
                "
            />
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.material_collection?.aliased_data
                        ?.collection_additional_discussion
                "
                graph-slug="hca_permit_application"
                node-alias="collection_additional_discussion"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'collection_additional_discussion',
                        'material_collection',
                    )
                "
            />
        </FieldSet>
    </Form>
</template>
