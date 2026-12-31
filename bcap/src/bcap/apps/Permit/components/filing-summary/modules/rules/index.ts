// Central registry for per-requirement rules. Each workflow module contributes
// its own rules file; add new imports and spread them into REGISTRY here.
import { hcaPermitApplicationRules } from '@/bcap/apps/Permit/components/filing-summary/modules/rules/hcaPermitApplication.ts';
import type {
    RequirementRule,
    RuleContext,
    StatusOverride,
} from '@/bcap/apps/Permit/components/filing-summary/modules/rules/types.ts';

export type {
    RuleContext,
    StatusOverride,
} from '@/bcap/apps/Permit/components/filing-summary/modules/rules/types.ts';

const REGISTRY: Record<string, RequirementRule> = {
    ...hcaPermitApplicationRules,
};

function getRule(workflowSlug: string): RequirementRule {
    return REGISTRY[workflowSlug] ?? {};
}

export function statusOverrideFor(ctx: RuleContext): StatusOverride | null {
    return getRule(ctx.self.workflowSlug).statusOverride?.(ctx) ?? null;
}

export function completeDisabledFor(ctx: RuleContext): boolean {
    return getRule(ctx.self.workflowSlug).completeDisabled?.(ctx) ?? false;
}

export function editLockedFor(ctx: RuleContext): boolean {
    return getRule(ctx.self.workflowSlug).editLocked?.(ctx) ?? false;
}

export function editIsApplicationFor(ctx: RuleContext): boolean {
    return getRule(ctx.self.workflowSlug).editIsApplication?.(ctx) ?? false;
}

export function actionsHiddenFor(ctx: RuleContext): boolean {
    return getRule(ctx.self.workflowSlug).actionsHidden?.(ctx) ?? false;
}

/** True when fresh status should be fetched from the server before allowing
 *  prior steps to be edited (see RequirementRule.prefetchStatusBeforeEdit). */
export function requiresFreshStatusCheck(workflowSlug: string): boolean {
    return getRule(workflowSlug).prefetchStatusBeforeEdit === true;
}
