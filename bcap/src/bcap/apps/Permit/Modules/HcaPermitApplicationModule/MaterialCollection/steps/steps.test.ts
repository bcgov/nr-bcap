import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ref } from 'vue';
import type { Ref } from 'vue';
import { shallowMount, config } from '@vue/test-utils';

import Step1 from './Step1_About.vue';
import Step2 from './Step2_CollectionOfMaterials.vue';
import Step3 from './Step3_SampledMaterial.vue';
import Step4 from './Step4_SampleMaterialAnalysis.vue';
import Step5 from './Step5_SignificanceImpacts.vue';

config.global.renderStubDefaultSlot = true;

vi.mock('@/arches_vue_components/widgets/constants.ts', () => ({
    EDIT: 'edit',
    VIEW: 'view',
}));

const { draftStepContainer } = vi.hoisted(() => ({
    draftStepContainer: {
        typedDraftData: null as Ref<Record<string, unknown>> | null,
    },
}));

draftStepContainer.typedDraftData = ref<Record<string, unknown>>({});

vi.mock('@/bcap/composables/useDraftStep.ts', () => ({
    useDraftStep: () => ({
        draftData: ref({}),
        typedDraftData: draftStepContainer.typedDraftData,
        resolver: vi.fn(),
        isValid: vi.fn(() => true),
        updateValue: vi.fn(),
    }),
}));

const globalMountOptions = {
    global: {
        stubs: {
            FieldSet: { template: '<div><slot/></div>' },
            Fieldset: { template: '<div><slot/></div>' },
            Form: {
                template: '<form><slot/></form>',
                methods: { reset: () => {} },
            },
            GenericWidget: {
                name: 'GenericWidget',
                template: '<div class="mock-widget"></div>',
                props: ['nodeAlias'],
            },
        },
    },
};

const widgetAliases = (wrapper: ReturnType<typeof shallowMount>): string[] =>
    wrapper
        .findAllComponents({ name: 'GenericWidget' })
        .map((w) => w.props('nodeAlias') as string);

const steps = { Step1, Step2, Step3, Step4, Step5 };

describe('MaterialCollection steps', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        draftStepContainer.typedDraftData.value = {};
    });

    for (const [name, component] of Object.entries(steps)) {
        it(`${name} renders and exposes isValid()`, () => {
            const wrapper = shallowMount(component, globalMountOptions);
            expect(wrapper.html()).toBeTruthy();
            expect(
                typeof (
                    wrapper.vm as unknown as { isValid: () => boolean }
                ).isValid(),
            ).toBe('boolean');
        });
    }

    describe('Step3 SampledMaterial conditionals', () => {
        it('shows sampling_non_alignment when does_sampling_align is false', () => {
            draftStepContainer.typedDraftData.value = {
                material_collection: {
                    aliased_data: {
                        does_sampling_align: { node_value: false },
                    },
                },
            };
            const wrapper = shallowMount(Step3, globalMountOptions);
            expect(widgetAliases(wrapper)).toContain('sampling_non_alignment');
        });

        it('hides sampling_non_alignment when does_sampling_align is true', () => {
            draftStepContainer.typedDraftData.value = {
                material_collection: {
                    aliased_data: {
                        does_sampling_align: { node_value: true },
                    },
                },
            };
            const wrapper = shallowMount(Step3, globalMountOptions);
            expect(widgetAliases(wrapper)).not.toContain(
                'sampling_non_alignment',
            );
        });
    });

    describe('Step4 SampleMaterialAnalysis conditionals', () => {
        it('shows sample_analysis_non_alignment when does_sample_analysis_align is false', () => {
            draftStepContainer.typedDraftData.value = {
                material_collection: {
                    aliased_data: {
                        does_sample_analysis_align: { node_value: false },
                    },
                },
            };
            const wrapper = shallowMount(Step4, globalMountOptions);
            expect(widgetAliases(wrapper)).toContain(
                'sample_analysis_non_alignment',
            );
        });

        it('hides sample_analysis_non_alignment when does_sample_analysis_align is true', () => {
            draftStepContainer.typedDraftData.value = {
                material_collection: {
                    aliased_data: {
                        does_sample_analysis_align: { node_value: true },
                    },
                },
            };
            const wrapper = shallowMount(Step4, globalMountOptions);
            expect(widgetAliases(wrapper)).not.toContain(
                'sample_analysis_non_alignment',
            );
        });

        it('shows material_analysis_non_alignment when does_material_analysis_align is false', () => {
            draftStepContainer.typedDraftData.value = {
                material_collection: {
                    aliased_data: {
                        does_material_analysis_align: { node_value: false },
                    },
                },
            };
            const wrapper = shallowMount(Step4, globalMountOptions);
            expect(widgetAliases(wrapper)).toContain(
                'material_analysis_non_alignment',
            );
        });

        it('hides material_analysis_non_alignment when does_material_analysis_align is true', () => {
            draftStepContainer.typedDraftData.value = {
                material_collection: {
                    aliased_data: {
                        does_material_analysis_align: { node_value: true },
                    },
                },
            };
            const wrapper = shallowMount(Step4, globalMountOptions);
            expect(widgetAliases(wrapper)).not.toContain(
                'material_analysis_non_alignment',
            );
        });
    });

    describe('Step5 SignificanceImpacts conditionals', () => {
        it('shows impacts_assessment_non_alignment when does_impacts_assessment_align is false', () => {
            draftStepContainer.typedDraftData.value = {
                material_collection: {
                    aliased_data: {
                        does_impacts_assessment_align: { node_value: false },
                    },
                },
            };
            const wrapper = shallowMount(Step5, globalMountOptions);
            expect(widgetAliases(wrapper)).toContain(
                'impacts_assessment_non_alignment',
            );
        });

        it('hides impacts_assessment_non_alignment when does_impacts_assessment_align is true', () => {
            draftStepContainer.typedDraftData.value = {
                material_collection: {
                    aliased_data: {
                        does_impacts_assessment_align: { node_value: true },
                    },
                },
            };
            const wrapper = shallowMount(Step5, globalMountOptions);
            expect(widgetAliases(wrapper)).not.toContain(
                'impacts_assessment_non_alignment',
            );
        });

        it('shows significance_non_alignment when does_significance_align is false', () => {
            draftStepContainer.typedDraftData.value = {
                material_collection: {
                    aliased_data: {
                        does_significance_align: { node_value: false },
                    },
                },
            };
            const wrapper = shallowMount(Step5, globalMountOptions);
            expect(widgetAliases(wrapper)).toContain(
                'significance_non_alignment',
            );
        });

        it('hides significance_non_alignment when does_significance_align is true', () => {
            draftStepContainer.typedDraftData.value = {
                material_collection: {
                    aliased_data: {
                        does_significance_align: { node_value: true },
                    },
                },
            };
            const wrapper = shallowMount(Step5, globalMountOptions);
            expect(widgetAliases(wrapper)).not.toContain(
                'significance_non_alignment',
            );
        });
    });
});
