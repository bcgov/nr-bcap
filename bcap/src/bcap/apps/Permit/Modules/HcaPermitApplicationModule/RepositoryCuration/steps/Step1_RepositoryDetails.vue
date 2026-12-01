<script setup lang="ts">
import { Form } from '@primevue/forms';
import GenericWidget from '@/arches_vue_components/generics/GenericWidget/GenericWidget.vue';
import { EDIT } from '@/arches_vue_components/widgets/constants.ts';
import FieldSet from 'primevue/fieldset';
import { useDraftStep } from '@/bcap/composables/useDraftStep.ts';
import type { HcaPermitApplicationResourceAliasedData } from '@/bcap/client/types.gen.ts';

const emit = defineEmits(['update:step-is-valid']);

const { draftData, isValid, updateValue } =
    useDraftStep<HcaPermitApplicationResourceAliasedData>(
        undefined,
        'repository_curation',
        emit,
    );

defineExpose({ isValid });
</script>

<template>
    <Form
        :validate-on-blur="true"
        :validate-on-value-update="true"
        :validate-on-mount="false"
    >
        <FieldSet legend="Repository Details">
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.repository_curation?.aliased_data
                        ?.repository_contacted
                "
                graph-slug="hca_permit_application"
                node-alias="repository_contacted"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'repository_contacted',
                        'repository_curation',
                    )
                "
            />
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.repository_curation?.aliased_data
                        ?.repository_written_confirmation
                "
                graph-slug="hca_permit_application"
                node-alias="repository_written_confirmation"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'repository_written_confirmation',
                        'repository_curation',
                    )
                "
            />
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.repository_curation?.aliased_data?.repository
                "
                graph-slug="hca_permit_application"
                node-alias="repository"
                @update:aliased-node-data="
                    updateValue($event, 'repository', 'repository_curation')
                "
            />
        </FieldSet>
    </Form>
</template>
