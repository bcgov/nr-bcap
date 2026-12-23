import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ref } from 'vue';
import type { Ref } from 'vue';
import { shallowMount, config } from '@vue/test-utils';

import Step1 from './Step1_About.vue';
import Step2 from './Step2_RepositoryDetails.vue';
import Step3 from './Step3_AdditionalRepositories.vue';
import Step4 from './Step4_MaterialsDisposition.vue';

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

const steps = { Step1, Step2, Step3, Step4 };

describe('RepositoryCuration steps', () => {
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

    describe('Step3 AdditionalRepositories conditionals', () => {
        it('shows additional repository fields when has_multiple_repositories is true', () => {
            draftStepContainer.typedDraftData.value = {
                repository_curation: {
                    aliased_data: {
                        has_multiple_repositories: { node_value: true },
                    },
                },
            };
            const wrapper = shallowMount(Step3, globalMountOptions);
            const aliases = widgetAliases(wrapper);
            expect(aliases).toContain('additional_repository_rationale');
            expect(aliases).toContain('additional_repository');
        });

        it('hides additional repository fields when has_multiple_repositories is false', () => {
            draftStepContainer.typedDraftData.value = {
                repository_curation: {
                    aliased_data: {
                        has_multiple_repositories: { node_value: false },
                    },
                },
            };
            const wrapper = shallowMount(Step3, globalMountOptions);
            const aliases = widgetAliases(wrapper);
            expect(aliases).not.toContain('additional_repository_rationale');
            expect(aliases).not.toContain('additional_repository');
        });
    });

    describe('Step4 MaterialsDisposition conditionals', () => {
        it('shows repository_materials_non_alignment when does_repository_materials_align is false', () => {
            draftStepContainer.typedDraftData.value = {
                repository_curation: {
                    aliased_data: {
                        does_repository_materials_align: { node_value: false },
                    },
                },
            };
            const wrapper = shallowMount(Step4, globalMountOptions);
            expect(widgetAliases(wrapper)).toContain(
                'repository_materials_non_alignment',
            );
        });

        it('hides repository_materials_non_alignment when does_repository_materials_align is true', () => {
            draftStepContainer.typedDraftData.value = {
                repository_curation: {
                    aliased_data: {
                        does_repository_materials_align: { node_value: true },
                    },
                },
            };
            const wrapper = shallowMount(Step4, globalMountOptions);
            expect(widgetAliases(wrapper)).not.toContain(
                'repository_materials_non_alignment',
            );
        });
    });
});
