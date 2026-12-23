<script setup lang="ts">
import { computed } from 'vue';
import { Form } from '@primevue/forms';
import GenericWidget from '@/arches_vue_components/generics/GenericWidget/GenericWidget.vue';
import { EDIT } from '@/arches_vue_components/widgets/constants.ts';
import { useDraftStep } from '@/bcap/composables/useDraftStep.ts';
import type { HcaPermitApplicationResourceAliasedData } from '@/bcap/client/types.gen.ts';

const emit = defineEmits(['update:step-is-valid']);

const { draftData, typedDraftData, isValid, updateValue } =
    useDraftStep<HcaPermitApplicationResourceAliasedData>(
        undefined,
        'methodology',
        emit,
    );

const machineAssistedFieldsVisible = computed(
    () =>
        typedDraftData.value?.methodology?.aliased_data
            ?.has_machine_assisted_methods?.node_value === true,
);

defineExpose({ isValid });
</script>

<template>
    <Form
        :validate-on-blur="true"
        :validate-on-value-update="true"
        :validate-on-mount="false"
    >
        <GenericWidget
            :mode="EDIT"
            :aliased-node-data="
                draftData?.methodology?.aliased_data
                    ?.has_machine_assisted_methods
            "
            graph-slug="hca_permit_application"
            node-alias="has_machine_assisted_methods"
            @update:aliased-node-data="
                updateValue(
                    $event,
                    'has_machine_assisted_methods',
                    'methodology',
                )
            "
        />
        <GenericWidget
            v-if="machineAssistedFieldsVisible"
            :mode="EDIT"
            :aliased-node-data="
                draftData?.methodology?.aliased_data?.machine_assisted_methods
            "
            graph-slug="hca_permit_application"
            node-alias="machine_assisted_methods"
            @update:aliased-node-data="
                updateValue($event, 'machine_assisted_methods', 'methodology')
            "
        />
        <GenericWidget
            v-if="machineAssistedFieldsVisible"
            :mode="EDIT"
            :aliased-node-data="
                draftData?.methodology?.aliased_data?.machine_assisted_approach
            "
            graph-slug="hca_permit_application"
            node-alias="machine_assisted_approach"
            @update:aliased-node-data="
                updateValue($event, 'machine_assisted_approach', 'methodology')
            "
        />
        <GenericWidget
            v-if="machineAssistedFieldsVisible"
            :mode="EDIT"
            :aliased-node-data="
                draftData?.methodology?.aliased_data
                    ?.machine_assested_methods_align_with_appendix_a
            "
            graph-slug="hca_permit_application"
            node-alias="machine_assested_methods_align_with_appendix_a"
            @update:aliased-node-data="
                updateValue(
                    $event,
                    'machine_assested_methods_align_with_appendix_a',
                    'methodology',
                )
            "
        />
        <GenericWidget
            v-if="machineAssistedFieldsVisible"
            :mode="EDIT"
            :aliased-node-data="
                draftData?.methodology?.aliased_data
                    ?.intact_site_sediment_approach
            "
            graph-slug="hca_permit_application"
            node-alias="intact_site_sediment_approach"
            @update:aliased-node-data="
                updateValue(
                    $event,
                    'intact_site_sediment_approach',
                    'methodology',
                )
            "
        />
        <GenericWidget
            v-if="machineAssistedFieldsVisible"
            :mode="EDIT"
            :aliased-node-data="
                draftData?.methodology?.aliased_data
                    ?.disturbed_site_sediment_approach
            "
            graph-slug="hca_permit_application"
            node-alias="disturbed_site_sediment_approach"
            @update:aliased-node-data="
                updateValue(
                    $event,
                    'disturbed_site_sediment_approach',
                    'methodology',
                )
            "
        />
        <GenericWidget
            v-if="machineAssistedFieldsVisible"
            :mode="EDIT"
            :aliased-node-data="
                draftData?.methodology?.aliased_data
                    ?.site_sediment_with_potential_approach
            "
            graph-slug="hca_permit_application"
            node-alias="site_sediment_with_potential_approach"
            @update:aliased-node-data="
                updateValue(
                    $event,
                    'site_sediment_with_potential_approach',
                    'methodology',
                )
            "
        />
        <GenericWidget
            v-if="machineAssistedFieldsVisible"
            :mode="EDIT"
            :aliased-node-data="
                draftData?.methodology?.aliased_data
                    ?.intact_deposits_communication_approach
            "
            graph-slug="hca_permit_application"
            node-alias="intact_deposits_communication_approach"
            @update:aliased-node-data="
                updateValue(
                    $event,
                    'intact_deposits_communication_approach',
                    'methodology',
                )
            "
        />
        <GenericWidget
            v-if="machineAssistedFieldsVisible"
            :mode="EDIT"
            :aliased-node-data="
                draftData?.methodology?.aliased_data
                    ?.other_machine_methods_approach
            "
            graph-slug="hca_permit_application"
            node-alias="other_machine_methods_approach"
            @update:aliased-node-data="
                updateValue(
                    $event,
                    'other_machine_methods_approach',
                    'methodology',
                )
            "
        />
    </Form>
</template>
