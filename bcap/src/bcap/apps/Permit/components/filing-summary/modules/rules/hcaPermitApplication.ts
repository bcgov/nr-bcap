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
    referencesSchedule: 'submissions/hcaPermitApplication/referencesSchedule',
    archaeologistCertification:
        'submissions/hcaPermitApplication/archaeologistCertification',
    proponentCertification:
        'submissions/hcaPermitApplication/proponentCertification',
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

/** True when the Submit Application step is Completed or Submitted. */
function lockedBySubmission({ flatRequirements }: RuleContext): boolean {
    return isStepComplete(HCA_STEP.submitApplication, flatRequirements);
}

/** True when either certification is complete and this step appears before the
 *  first cert. The two certifications are independent — completing one is
 *  enough to lock the application for editing. */
function lockedByCertification({
    self,
    flatRequirements,
}: RuleContext): boolean {
    const certs = [
        findStep(HCA_STEP.archaeologistCertification, flatRequirements),
        findStep(HCA_STEP.proponentCertification, flatRequirements),
    ].filter((c): c is RequirementItem => c !== undefined);
    if (!certs.some((c) => isComplete(c.processStatus))) return false;
    const firstCertIdx = Math.min(
        ...certs.map((c) => flatRequirements.indexOf(c)),
    );
    return flatRequirements.indexOf(self) < firstCertIdx;
}

/** Common shape for steps that are gated by Permit Info and locked by either
 *  certification completing or submission. */
function standardStep(): RequirementRule {
    return {
        completeDisabled: gatedByPermitInfo,
        editLocked: (ctx) =>
            lockedByCertification(ctx) || lockedBySubmission(ctx),
        actionsHidden: lockedBySubmission,
    };
}

/** True when any preceding non-certification, Required step is not yet complete.
 *  Steps whose statusOverride resolves to 'Optional' or 'N/A' are excluded. */
function certGatedByPriorSteps({
    self,
    flatRequirements,
    context,
}: RuleContext): boolean {
    const idx = flatRequirements.indexOf(self);
    if (idx < 0) return false;
    return flatRequirements
        .slice(0, idx)
        .filter(
            (r) =>
                r.workflowSlug !== HCA_STEP.archaeologistCertification &&
                r.workflowSlug !== HCA_STEP.proponentCertification,
        )
        .filter((r) => {
            const override = hcaPermitApplicationRules[
                r.workflowSlug
            ]?.statusOverride?.({
                self: r,
                flatRequirements,
                context,
            });
            return override !== 'N/A' && override !== 'Optional';
        })
        .some((r) => !isComplete(r.processStatus));
}

// ── Rule definitions ─────────────────────────────────────────────────────────

export const hcaPermitApplicationRules: Record<string, RequirementRule> = {
    // Permit Info is the gate; it has no gates itself.
    [HCA_STEP.permitInfo]: {
        actionsHidden: lockedBySubmission,
    },

    [HCA_STEP.hipScope]: {
        // HIP Scope is not applicable for Alteration-only applications.
        statusOverride: ({ context }) =>
            isAlterationOnly(
                (context.permitTypes as string[] | undefined) ?? [],
            )
                ? 'N/A'
                : null,
        completeDisabled: gatedByPermitInfo,
        editLocked: (ctx) =>
            lockedByCertification(ctx) || lockedBySubmission(ctx),
        actionsHidden: lockedBySubmission,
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
        editLocked: (ctx) =>
            lockedByCertification(ctx) || lockedBySubmission(ctx),
        actionsHidden: lockedBySubmission,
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
        editLocked: (ctx) =>
            lockedByCertification(ctx) || lockedBySubmission(ctx),
        actionsHidden: lockedBySubmission,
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
        editLocked: (ctx) =>
            lockedByCertification(ctx) || lockedBySubmission(ctx),
        actionsHidden: lockedBySubmission,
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
        editLocked: (ctx) =>
            lockedByCertification(ctx) || lockedBySubmission(ctx),
        actionsHidden: lockedBySubmission,
    },

    [HCA_STEP.referencesSchedule]: standardStep(),

    [HCA_STEP.archaeologistCertification]: {
        // Unavailable while any preceding non-certification step is incomplete.
        completeDisabled: certGatedByPriorSteps,
        editIsApplication: () => true,
        // Fresh status is fetched before allowing prior steps to be edited,
        // to catch either certification having been completed concurrently.
        prefetchStatusBeforeEdit: true,
        editLocked: lockedBySubmission,
        actionsHidden: lockedBySubmission,
    },

    [HCA_STEP.proponentCertification]: {
        // Unavailable while any preceding non-certification step is incomplete.
        completeDisabled: certGatedByPriorSteps,
        editIsApplication: () => true,
        // Fresh status is fetched before allowing prior steps to be edited.
        prefetchStatusBeforeEdit: true,
        editLocked: lockedBySubmission,
        actionsHidden: lockedBySubmission,
    },

    [HCA_STEP.submitApplication]: {
        // Submit is only available once BOTH certifications are complete.
        completeDisabled: ({ flatRequirements }) =>
            !isStepComplete(
                HCA_STEP.archaeologistCertification,
                flatRequirements,
            ) ||
            !isStepComplete(HCA_STEP.proponentCertification, flatRequirements),
        actionsHidden: lockedBySubmission,
    },
};
