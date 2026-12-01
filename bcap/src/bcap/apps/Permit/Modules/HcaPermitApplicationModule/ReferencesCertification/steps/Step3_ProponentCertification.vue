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
        'references_certification',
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
        <FieldSet legend="Proponent Certification">
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.references_certification?.aliased_data
                        ?.proponent_certification_name
                "
                graph-slug="hca_permit_application"
                node-alias="proponent_certification_name"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'proponent_certification_name',
                        'references_certification',
                    )
                "
            />
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.references_certification?.aliased_data
                        ?.proponent_certification_date
                "
                graph-slug="hca_permit_application"
                node-alias="proponent_certification_date"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'proponent_certification_date',
                        'references_certification',
                    )
                "
            />
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.references_certification?.aliased_data
                        ?.proponent_certification_affiliation
                "
                graph-slug="hca_permit_application"
                node-alias="proponent_certification_affiliation"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'proponent_certification_affiliation',
                        'references_certification',
                    )
                "
            />
        </FieldSet>
    </Form>
</template>
