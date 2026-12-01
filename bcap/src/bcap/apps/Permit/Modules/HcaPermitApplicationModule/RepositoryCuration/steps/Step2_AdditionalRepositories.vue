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

const additionalRepositoryVisible = computed(
    () =>
        typedDraftData.value?.repository_curation?.aliased_data
            ?.has_multiple_repositories?.node_value === true,
);

defineExpose({ isValid });
</script>

<template>
    <Form
        :validate-on-blur="true"
        :validate-on-value-update="true"
        :validate-on-mount="false"
    >
        <FieldSet legend="Additional Repositories">
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.repository_curation?.aliased_data
                        ?.has_multiple_repositories
                "
                graph-slug="hca_permit_application"
                node-alias="has_multiple_repositories"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'has_multiple_repositories',
                        'repository_curation',
                    )
                "
            />
            <GenericWidget
                v-if="additionalRepositoryVisible"
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.repository_curation?.aliased_data
                        ?.additional_repository_rationale
                "
                graph-slug="hca_permit_application"
                node-alias="additional_repository_rationale"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'additional_repository_rationale',
                        'repository_curation',
                    )
                "
            />
            <GenericWidget
                v-if="additionalRepositoryVisible"
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.repository_curation?.aliased_data
                        ?.additional_repository
                "
                graph-slug="hca_permit_application"
                node-alias="additional_repository"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'additional_repository',
                        'repository_curation',
                    )
                "
            />
        </FieldSet>
    </Form>
</template>
