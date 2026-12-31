import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ref } from 'vue';
import type { Ref } from 'vue';
import { shallowMount, config } from '@vue/test-utils';

import Step1 from './Step1_About.vue';
import Step2 from './Step2_AncestralRemains.vue';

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

const steps = { Step1, Step2 };

describe('AncestralRemains steps', () => {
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

    describe('Step2 AncestralRemains conditionals', () => {
        it('shows ancestral_remains_non_alignment when does_ancestral_remains_protocol_align is false', () => {
            draftStepContainer.typedDraftData.value = {
                ancestral_remains: {
                    aliased_data: {
                        does_ancestral_remains_protocol_align: {
                            node_value: false,
                        },
                    },
                },
            };
            const wrapper = shallowMount(Step2, globalMountOptions);
            expect(widgetAliases(wrapper)).toContain(
                'ancestral_remains_non_alignment',
            );
        });

        it('hides ancestral_remains_non_alignment when does_ancestral_remains_protocol_align is true', () => {
            draftStepContainer.typedDraftData.value = {
                ancestral_remains: {
                    aliased_data: {
                        does_ancestral_remains_protocol_align: {
                            node_value: true,
                        },
                    },
                },
            };
            const wrapper = shallowMount(Step2, globalMountOptions);
            expect(widgetAliases(wrapper)).not.toContain(
                'ancestral_remains_non_alignment',
            );
        });
    });
});
