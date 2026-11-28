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

const siteFlaggingApproachVisible = computed(
    () =>
        typedDraftData.value?.site_recording?.aliased_data?.has_site_flagging
            ?.node_value === true,
);

defineExpose({ isValid });
</script>

<template>
    <Form
        :validate-on-blur="true"
        :validate-on-value-update="true"
        :validate-on-mount="false"
    >
        <FieldSet legend="Site Flagging">
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.site_recording?.aliased_data?.has_site_flagging
                "
                graph-slug="hca_permit_application"
                node-alias="has_site_flagging"
                @update:aliased-node-data="
                    updateValue($event, 'has_site_flagging', 'site_recording')
                "
            />
            <GenericWidget
                v-if="siteFlaggingApproachVisible"
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.site_recording?.aliased_data
                        ?.site_flagging_approach
                "
                graph-slug="hca_permit_application"
                node-alias="site_flagging_approach"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'site_flagging_approach',
                        'site_recording',
                    )
                "
            />
        </FieldSet>
        <FieldSet legend="Additional Discussion">
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.site_recording?.aliased_data
                        ?.site_recording_additional_discussion
                "
                graph-slug="hca_permit_application"
                node-alias="site_recording_additional_discussion"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'site_recording_additional_discussion',
                        'site_recording',
                    )
                "
            />
        </FieldSet>
    </Form>
</template>
