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
        'ancestral_remains',
        emit,
    );

const nonAlignmentVisible = computed(
    () =>
        typedDraftData.value?.ancestral_remains?.aliased_data
            ?.does_ancestral_remains_protocol_align?.node_value === false,
);

defineExpose({ isValid });
</script>

<template>
    <Form
        :validate-on-blur="true"
        :validate-on-value-update="true"
        :validate-on-mount="false"
    >
        <FieldSet legend="Ancestral Remains">
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.ancestral_remains?.aliased_data
                        ?.ancestral_remains_management
                "
                graph-slug="hca_permit_application"
                node-alias="ancestral_remains_management"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'ancestral_remains_management',
                        'ancestral_remains',
                    )
                "
            />
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.ancestral_remains?.aliased_data
                        ?.does_ancestral_remains_protocol_align
                "
                graph-slug="hca_permit_application"
                node-alias="does_ancestral_remains_protocol_align"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'does_ancestral_remains_protocol_align',
                        'ancestral_remains',
                    )
                "
            />
            <GenericWidget
                v-if="nonAlignmentVisible"
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.ancestral_remains?.aliased_data
                        ?.ancestral_remains_non_alignment
                "
                graph-slug="hca_permit_application"
                node-alias="ancestral_remains_non_alignment"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'ancestral_remains_non_alignment',
                        'ancestral_remains',
                    )
                "
            />
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.ancestral_remains?.aliased_data
                        ?.ancestral_remains_additional_comments
                "
                graph-slug="hca_permit_application"
                node-alias="ancestral_remains_additional_comments"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'ancestral_remains_additional_comments',
                        'ancestral_remains',
                    )
                "
            />
        </FieldSet>
    </Form>
</template>
