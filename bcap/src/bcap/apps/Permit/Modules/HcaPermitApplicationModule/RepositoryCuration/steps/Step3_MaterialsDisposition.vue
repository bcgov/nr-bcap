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
        'repository_curation',
        emit,
    );

const materialsNonAlignmentVisible = computed(
    () =>
        typedDraftData.value?.repository_curation?.aliased_data
            ?.does_repository_materials_align?.node_value === false,
);

defineExpose({ isValid });
</script>

<template>
    <Form
        :validate-on-blur="true"
        :validate-on-value-update="true"
        :validate-on-mount="false"
    >
        <FieldSet legend="Materials & Disposition">
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.repository_curation?.aliased_data
                        ?.does_repository_materials_align
                "
                graph-slug="hca_permit_application"
                node-alias="does_repository_materials_align"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'does_repository_materials_align',
                        'repository_curation',
                    )
                "
            />
            <GenericWidget
                v-if="materialsNonAlignmentVisible"
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.repository_curation?.aliased_data
                        ?.repository_materials_non_alignment
                "
                graph-slug="hca_permit_application"
                node-alias="repository_materials_non_alignment"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'repository_materials_non_alignment',
                        'repository_curation',
                    )
                "
            />
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.repository_curation?.aliased_data
                        ?.alternate_disposition
                "
                graph-slug="hca_permit_application"
                node-alias="alternate_disposition"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'alternate_disposition',
                        'repository_curation',
                    )
                "
            />
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.repository_curation?.aliased_data
                        ?.repository_additional_comments
                "
                graph-slug="hca_permit_application"
                node-alias="repository_additional_comments"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'repository_additional_comments',
                        'repository_curation',
                    )
                "
            />
        </FieldSet>
    </Form>
</template>
