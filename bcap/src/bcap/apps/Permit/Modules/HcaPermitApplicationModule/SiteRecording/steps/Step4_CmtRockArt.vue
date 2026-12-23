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

const cmtNonAlignmentVisible = computed(
    () =>
        typedDraftData.value?.site_recording?.aliased_data?.has_cmt_survey
            ?.node_value === false,
);

const rockArtAlternateVisible = computed(
    () =>
        typedDraftData.value?.site_recording?.aliased_data?.does_rock_art_align
            ?.node_value === false,
);

defineExpose({ isValid });
</script>

<template>
    <Form
        :validate-on-blur="true"
        :validate-on-value-update="true"
        :validate-on-mount="false"
    >
        <FieldSet legend="CMT Survey">
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.site_recording?.aliased_data?.has_cmt_survey
                "
                graph-slug="hca_permit_application"
                node-alias="has_cmt_survey"
                @update:aliased-node-data="
                    updateValue($event, 'has_cmt_survey', 'site_recording')
                "
            />
            <GenericWidget
                v-if="cmtNonAlignmentVisible"
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.site_recording?.aliased_data?.cmt_non_alignment
                "
                graph-slug="hca_permit_application"
                node-alias="cmt_non_alignment"
                @update:aliased-node-data="
                    updateValue($event, 'cmt_non_alignment', 'site_recording')
                "
            />
        </FieldSet>
        <FieldSet legend="Rock Art">
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.site_recording?.aliased_data?.does_rock_art_align
                "
                graph-slug="hca_permit_application"
                node-alias="does_rock_art_align"
                @update:aliased-node-data="
                    updateValue($event, 'does_rock_art_align', 'site_recording')
                "
            />
            <GenericWidget
                v-if="rockArtAlternateVisible"
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.site_recording?.aliased_data
                        ?.rock_art_alternate_approach
                "
                graph-slug="hca_permit_application"
                node-alias="rock_art_alternate_approach"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'rock_art_alternate_approach',
                        'site_recording',
                    )
                "
            />
        </FieldSet>
    </Form>
</template>
