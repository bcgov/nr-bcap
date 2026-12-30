import type { RequirementItem } from '@/bcap/apps/Permit/components/filing-summary/modules/moduleRows.ts';
import { isComplete } from '@/bcap/apps/Permit/components/filing-summary/modules/moduleRows.ts';
import type {
    RequirementRule,
    RuleContext,
} from '@/bcap/apps/Permit/components/filing-summary/modules/rules/types.ts';

// Stable workflow-slug identifiers for every step in the HCA Permit Application
// module. Update permit.json and here together if a slug ever changes.
export const HCA_STEP = {
    permitInfo: 'submissions/hcaPermitApplication/permitInfo',
    hipScope: 'submissions/hcaPermitApplication/permitScopeHip',
    alterationScope: 'submissions/hcaPermitApplication/permitScopeAlteration',
    personnel: 'submissions/hcaPermitApplication/personnel',
    methods: 'submissions/hcaPermitApplication/methods',
    siteRecording: 'submissions/hcaPermitApplication/siteRecording',
    materialCollection: 'submissions/hcaPermitApplication/materialCollection',
    ancestralRemains: 'submissions/hcaPermitApplication/ancestralRemains',
    repositoryCuration: 'submissions/hcaPermitApplication/repositoryCuration',
    referencesCertification:
        'submissions/hcaPermitApplication/referencesCertification',
    // TODO: create the submitApplication workflow route.
    submitApplication: 'submissions/hcaPermitApplication/submitApplication',
} as const;

// ── Permit-type predicates ────────────────────────────────────────────────────

// HCA permit applications may carry any combination of three permit types:
//   'Alteration', 'Inspection', 'Investigation'
// 'Inspection' and 'Investigation' are both Heritage Inspection Permit variants.

const hasHip = (permitTypes: string[]): boolean =>
    permitTypes.includes('Inspection') || permitTypes.includes('Investigation');

/** True when the application carries Alteration but no HIP component. */
const isAlterationOnly = (permitTypes: string[]): boolean =>
    permitTypes.length > 0 &&
    permitTypes.includes('Alteration') &&
    !hasHip(permitTypes);

// ── Shared gate helpers ──────────────────────────────────────────────────────

function findStep(
    slug: string,
    flatReqs: RequirementItem[],
): RequirementItem | undefined {
    return flatReqs.find((r) => r.workflowSlug === slug);
}

function isStepComplete(slug: string, flatReqs: RequirementItem[]): boolean {
    const req = findStep(slug, flatReqs);
    return !!req && isComplete(req.processStatus);
}

/** True when the Permit Info step has not yet been submitted. */
function gatedByPermitInfo({ flatRequirements }: RuleContext): boolean {
    return !isStepComplete(HCA_STEP.permitInfo, flatRequirements);
}

/** True when R&C is complete and this step appears before it. */
function lockedByRC({ self, flatRequirements }: RuleContext): boolean {
    const rc = findStep(HCA_STEP.referencesCertification, flatRequirements);
    if (!rc || !isComplete(rc.processStatus)) return false;
    const rcIdx = flatRequirements.indexOf(rc);
    return flatRequirements.indexOf(self) < rcIdx;
}

/** Common shape for steps that are gated by Permit Info and locked by R&C. */
function standardStep(): RequirementRule {
    return {
        completeDisabled: gatedByPermitInfo,
        editLocked: lockedByRC,
    };
}

// ── Rule definitions ─────────────────────────────────────────────────────────

export const hcaPermitApplicationRules: Record<string, RequirementRule> = {
    // Permit Info is the gate; it has no gates itself.
    [HCA_STEP.permitInfo]: {},

    [HCA_STEP.hipScope]: {
        // HIP Scope is not applicable for Alteration-only applications.
        statusOverride: ({ context }) =>
            isAlterationOnly(
                (context.permitTypes as string[] | undefined) ?? [],
            )
                ? 'N/A'
                : null,
        completeDisabled: gatedByPermitInfo,
        editLocked: lockedByRC,
    },

    [HCA_STEP.alterationScope]: {
        // Alteration Scope is not applicable for HIP-only applications.
        statusOverride: ({ context }) =>
            !isAlterationOnly(
                (context.permitTypes as string[] | undefined) ?? [],
            )
                ? 'N/A'
                : null,
        completeDisabled: gatedByPermitInfo,
        editLocked: lockedByRC,
    },

    [HCA_STEP.personnel]: standardStep(),
    [HCA_STEP.methods]: standardStep(),
    [HCA_STEP.materialCollection]: standardStep(),

    [HCA_STEP.siteRecording]: {
        // Site Recording is not applicable for Alteration-only applications.
        statusOverride: ({ context }) =>
            isAlterationOnly(
                (context.permitTypes as string[] | undefined) ?? [],
            )
                ? 'N/A'
                : null,
        completeDisabled: gatedByPermitInfo,
        editLocked: lockedByRC,
    },

    [HCA_STEP.ancestralRemains]: {
        // Ancestral Remains is optional for Alteration-only applications.
        statusOverride: ({ context }) =>
            isAlterationOnly(
                (context.permitTypes as string[] | undefined) ?? [],
            )
                ? 'Optional'
                : null,
        completeDisabled: gatedByPermitInfo,
        editLocked: lockedByRC,
    },

    [HCA_STEP.repositoryCuration]: {
        // Repository & Curation is optional for Alteration-only applications.
        statusOverride: ({ context }) =>
            isAlterationOnly(
                (context.permitTypes as string[] | undefined) ?? [],
            )
                ? 'Optional'
                : null,
        completeDisabled: gatedByPermitInfo,
        editLocked: lockedByRC,
    },

    [HCA_STEP.referencesCertification]: {
        // R&C is unavailable while any preceding step is incomplete.
        completeDisabled: ({ self, flatRequirements }) => {
            const idx = flatRequirements.indexOf(self);
            return (
                idx >= 0 &&
                flatRequirements
                    .slice(0, idx)
                    .some((r) => !isComplete(r.processStatus))
            );
        },
        editIsApplication: () => true,
        // Fresh status is fetched before allowing prior steps to be edited,
        // to catch R&C having been completed concurrently.
        prefetchStatusBeforeEdit: true,
    },

    [HCA_STEP.submitApplication]: {
        // Submit is only available once R&C is complete.
        completeDisabled: ({ flatRequirements }) =>
            !isStepComplete(HCA_STEP.referencesCertification, flatRequirements),
    },
};
