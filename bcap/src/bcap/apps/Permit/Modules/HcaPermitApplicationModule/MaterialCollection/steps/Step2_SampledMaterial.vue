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

const samplingNonAlignmentVisible = computed(
    () =>
        typedDraftData.value?.material_collection?.aliased_data
            ?.does_sampling_align?.node_value === false,
);

defineExpose({ isValid });
</script>

<template>
    <Form
        :validate-on-blur="true"
        :validate-on-value-update="true"
        :validate-on-mount="false"
    >
        <FieldSet legend="Sampled Material">
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.material_collection?.aliased_data
                        ?.sampled_material_type
                "
                graph-slug="hca_permit_application"
                node-alias="sampled_material_type"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'sampled_material_type',
                        'material_collection',
                    )
                "
            />
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.material_collection?.aliased_data
                        ?.sampled_material_approach
                "
                graph-slug="hca_permit_application"
                node-alias="sampled_material_approach"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'sampled_material_approach',
                        'material_collection',
                    )
                "
            />
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.material_collection?.aliased_data
                        ?.does_sampling_align
                "
                graph-slug="hca_permit_application"
                node-alias="does_sampling_align"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'does_sampling_align',
                        'material_collection',
                    )
                "
            />
            <GenericWidget
                v-if="samplingNonAlignmentVisible"
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.material_collection?.aliased_data
                        ?.sampling_non_alignment
                "
                graph-slug="hca_permit_application"
                node-alias="sampling_non_alignment"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'sampling_non_alignment',
                        'material_collection',
                    )
                "
            />
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.material_collection?.aliased_data
                        ?.sampled_material_additional_comments
                "
                graph-slug="hca_permit_application"
                node-alias="sampled_material_additional_comments"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'sampled_material_additional_comments',
                        'material_collection',
                    )
                "
            />
        </FieldSet>
    </Form>
</template>
