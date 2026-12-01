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
        'references_certification',
        emit,
    );

const scheduleNonAlignmentVisible = computed(
    () =>
        typedDraftData.value?.references_certification?.aliased_data
            ?.follows_schedule_of_deliverables?.node_value === false,
);

defineExpose({ isValid });
</script>

<template>
    <Form
        :validate-on-blur="true"
        :validate-on-value-update="true"
        :validate-on-mount="false"
    >
        <FieldSet legend="References & Schedule">
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.references_certification?.aliased_data
                        ?.references_cited
                "
                graph-slug="hca_permit_application"
                node-alias="references_cited"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'references_cited',
                        'references_certification',
                    )
                "
            />
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.references_certification?.aliased_data
                        ?.follows_schedule_of_deliverables
                "
                graph-slug="hca_permit_application"
                node-alias="follows_schedule_of_deliverables"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'follows_schedule_of_deliverables',
                        'references_certification',
                    )
                "
            />
            <GenericWidget
                v-if="scheduleNonAlignmentVisible"
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.references_certification?.aliased_data
                        ?.schedule_non_alignment
                "
                graph-slug="hca_permit_application"
                node-alias="schedule_non_alignment"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'schedule_non_alignment',
                        'references_certification',
                    )
                "
            />
        </FieldSet>
    </Form>
</template>
