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
        'material_collection',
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
        <FieldSet legend="Collection of Materials">
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.material_collection?.aliased_data
                        ?.collection_approach
                "
                graph-slug="hca_permit_application"
                node-alias="collection_approach"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'collection_approach',
                        'material_collection',
                    )
                "
            />
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.material_collection?.aliased_data
                        ?.collection_approach_details
                "
                graph-slug="hca_permit_application"
                node-alias="collection_approach_details"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'collection_approach_details',
                        'material_collection',
                    )
                "
            />
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.material_collection?.aliased_data
                        ?.collection_additional_comments
                "
                graph-slug="hca_permit_application"
                node-alias="collection_additional_comments"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'collection_additional_comments',
                        'material_collection',
                    )
                "
            />
        </FieldSet>
    </Form>
</template>
