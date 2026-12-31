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

const wetSitesAlternateVisible = computed(
    () =>
        typedDraftData.value?.site_recording?.aliased_data
            ?.does_wet_site_approach_align?.node_value === false,
);

const historicalSiteApproachVisible = computed(
    () =>
        typedDraftData.value?.site_recording?.aliased_data?.has_historical_site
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
        <FieldSet legend="Wet Sites">
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.site_recording?.aliased_data
                        ?.does_wet_site_approach_align
                "
                graph-slug="hca_permit_application"
                node-alias="does_wet_site_approach_align"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'does_wet_site_approach_align',
                        'site_recording',
                    )
                "
            />
            <GenericWidget
                v-if="wetSitesAlternateVisible"
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.site_recording?.aliased_data
                        ?.wet_sites_alternate_approach
                "
                graph-slug="hca_permit_application"
                node-alias="wet_sites_alternate_approach"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'wet_sites_alternate_approach',
                        'site_recording',
                    )
                "
            />
        </FieldSet>
        <FieldSet legend="Historical Sites">
            <GenericWidget
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.site_recording?.aliased_data?.has_historical_site
                "
                graph-slug="hca_permit_application"
                node-alias="has_historical_site"
                @update:aliased-node-data="
                    updateValue($event, 'has_historical_site', 'site_recording')
                "
            />
            <GenericWidget
                v-if="historicalSiteApproachVisible"
                :mode="EDIT"
                :aliased-node-data="
                    draftData?.site_recording?.aliased_data
                        ?.historical_site_approach
                "
                graph-slug="hca_permit_application"
                node-alias="historical_site_approach"
                @update:aliased-node-data="
                    updateValue(
                        $event,
                        'historical_site_approach',
                        'site_recording',
                    )
                "
            />
        </FieldSet>
    </Form>
</template>
