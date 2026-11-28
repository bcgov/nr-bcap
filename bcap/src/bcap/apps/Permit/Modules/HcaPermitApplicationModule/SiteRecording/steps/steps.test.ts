import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ref } from 'vue';
import type { Ref } from 'vue';
import { shallowMount, config } from '@vue/test-utils';

import Step1 from './Step1_SiteRecording.vue';
import Step2 from './Step2_Excavation.vue';
import Step3 from './Step3_CmtRockArt.vue';
import Step4 from './Step4_WetSitesHistoricalSites.vue';
import Step5 from './Step5_SiteFlagging.vue';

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

describe('SiteRecording steps', () => {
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

    describe('Step1 SiteRecording conditionals', () => {
        it('shows site_recording_alternate_approach when does_site_recording_align is false', () => {
            draftStepContainer.typedDraftData.value = {
                site_recording: {
                    aliased_data: {
                        does_site_recording_align: { node_value: false },
                    },
                },
            };
            const wrapper = shallowMount(Step1, globalMountOptions);
            expect(widgetAliases(wrapper)).toContain(
                'site_recording_alternate_approach',
            );
        });

        it('hides site_recording_alternate_approach when does_site_recording_align is true', () => {
            draftStepContainer.typedDraftData.value = {
                site_recording: {
                    aliased_data: {
                        does_site_recording_align: { node_value: true },
                    },
                },
            };
            const wrapper = shallowMount(Step1, globalMountOptions);
            expect(widgetAliases(wrapper)).not.toContain(
                'site_recording_alternate_approach',
            );
        });
    });

    describe('Step2 Excavation conditionals', () => {
        it('shows excavation alternate fields when does_excavation_align is false', () => {
            draftStepContainer.typedDraftData.value = {
                site_recording: {
                    aliased_data: {
                        does_excavation_align: { node_value: false },
                    },
                },
            };
            const wrapper = shallowMount(Step2, globalMountOptions);
            const aliases = widgetAliases(wrapper);
            expect(aliases).toContain('excavation_alternate_approach');
            expect(aliases).toContain(
                'excavation_alternate_approach_rationale',
            );
        });

        it('hides excavation alternate fields when does_excavation_align is true', () => {
            draftStepContainer.typedDraftData.value = {
                site_recording: {
                    aliased_data: {
                        does_excavation_align: { node_value: true },
                    },
                },
            };
            const wrapper = shallowMount(Step2, globalMountOptions);
            const aliases = widgetAliases(wrapper);
            expect(aliases).not.toContain('excavation_alternate_approach');
            expect(aliases).not.toContain(
                'excavation_alternate_approach_rationale',
            );
        });
    });

    describe('Step3 CmtRockArt conditionals', () => {
        it('shows cmt_non_alignment when has_cmt_survey is false', () => {
            draftStepContainer.typedDraftData.value = {
                site_recording: {
                    aliased_data: {
                        has_cmt_survey: { node_value: false },
                    },
                },
            };
            const wrapper = shallowMount(Step3, globalMountOptions);
            expect(widgetAliases(wrapper)).toContain('cmt_non_alignment');
        });

        it('hides cmt_non_alignment when has_cmt_survey is true', () => {
            draftStepContainer.typedDraftData.value = {
                site_recording: {
                    aliased_data: {
                        has_cmt_survey: { node_value: true },
                    },
                },
            };
            const wrapper = shallowMount(Step3, globalMountOptions);
            expect(widgetAliases(wrapper)).not.toContain('cmt_non_alignment');
        });

        it('shows rock_art_alternate_approach when does_rock_art_align is false', () => {
            draftStepContainer.typedDraftData.value = {
                site_recording: {
                    aliased_data: {
                        does_rock_art_align: { node_value: false },
                    },
                },
            };
            const wrapper = shallowMount(Step3, globalMountOptions);
            expect(widgetAliases(wrapper)).toContain(
                'rock_art_alternate_approach',
            );
        });

        it('hides rock_art_alternate_approach when does_rock_art_align is true', () => {
            draftStepContainer.typedDraftData.value = {
                site_recording: {
                    aliased_data: {
                        does_rock_art_align: { node_value: true },
                    },
                },
            };
            const wrapper = shallowMount(Step3, globalMountOptions);
            expect(widgetAliases(wrapper)).not.toContain(
                'rock_art_alternate_approach',
            );
        });
    });

    describe('Step4 WetSitesHistoricalSites conditionals', () => {
        it('shows wet_sites_alternate_approach when does_wet_site_approach_align is false', () => {
            draftStepContainer.typedDraftData.value = {
                site_recording: {
                    aliased_data: {
                        does_wet_site_approach_align: { node_value: false },
                    },
                },
            };
            const wrapper = shallowMount(Step4, globalMountOptions);
            expect(widgetAliases(wrapper)).toContain(
                'wet_sites_alternate_approach',
            );
        });

        it('hides wet_sites_alternate_approach when does_wet_site_approach_align is true', () => {
            draftStepContainer.typedDraftData.value = {
                site_recording: {
                    aliased_data: {
                        does_wet_site_approach_align: { node_value: true },
                    },
                },
            };
            const wrapper = shallowMount(Step4, globalMountOptions);
            expect(widgetAliases(wrapper)).not.toContain(
                'wet_sites_alternate_approach',
            );
        });

        it('shows historical_site_approach when has_historical_site is true', () => {
            draftStepContainer.typedDraftData.value = {
                site_recording: {
                    aliased_data: {
                        has_historical_site: { node_value: true },
                    },
                },
            };
            const wrapper = shallowMount(Step4, globalMountOptions);
            expect(widgetAliases(wrapper)).toContain(
                'historical_site_approach',
            );
        });

        it('hides historical_site_approach when has_historical_site is false', () => {
            draftStepContainer.typedDraftData.value = {
                site_recording: {
                    aliased_data: {
                        has_historical_site: { node_value: false },
                    },
                },
            };
            const wrapper = shallowMount(Step4, globalMountOptions);
            expect(widgetAliases(wrapper)).not.toContain(
                'historical_site_approach',
            );
        });
    });

    describe('Step5 SiteFlagging conditionals', () => {
        it('shows site_flagging_approach when has_site_flagging is true', () => {
            draftStepContainer.typedDraftData.value = {
                site_recording: {
                    aliased_data: {
                        has_site_flagging: { node_value: true },
                    },
                },
            };
            const wrapper = shallowMount(Step5, globalMountOptions);
            expect(widgetAliases(wrapper)).toContain('site_flagging_approach');
        });

        it('hides site_flagging_approach when has_site_flagging is false', () => {
            draftStepContainer.typedDraftData.value = {
                site_recording: {
                    aliased_data: {
                        has_site_flagging: { node_value: false },
                    },
                },
            };
            const wrapper = shallowMount(Step5, globalMountOptions);
            expect(widgetAliases(wrapper)).not.toContain(
                'site_flagging_approach',
            );
        });
    });
});
