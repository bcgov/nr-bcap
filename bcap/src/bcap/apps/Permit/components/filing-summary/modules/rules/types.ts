import type { RequirementItem } from '@/bcap/apps/Permit/components/filing-summary/modules/moduleRows.ts';

export type StatusOverride = 'Optional' | 'N/A';

export interface RuleContext {
    self: RequirementItem;
    flatRequirements: RequirementItem[];
    /** Submission-specific attributes. Each module's rule file declares
     *  and reads its own keys (e.g. 'permitTypes' for HCA PA). */
    context: Record<string, unknown>;
}

export interface RequirementRule {
    /** Display-side status override driven by permit types or other state. */
    statusOverride?: (ctx: RuleContext) => StatusOverride | null;
    /** True when the action button should be disabled (a gate is not yet met). */
    completeDisabled?: (ctx: RuleContext) => boolean;
    /** True when the Edit link should be hidden (step locked by a downstream gate). */
    editLocked?: (ctx: RuleContext) => boolean;
    /** True when the row should show "Edit Application" instead of "Edit". */
    editIsApplication?: (ctx: RuleContext) => boolean;
    /** True when ALL action buttons (View Section, Start Section, Edit, etc.)
     *  should be hidden — used to suppress workflow links after submission. */
    actionsHidden?: (ctx: RuleContext) => boolean;
    /**
     * When true, fresh status is fetched from the server before allowing prior
     * steps to be edited, to guard against this step having been completed since
     * last load (e.g. R&C locking the application).
     */
    prefetchStatusBeforeEdit?: boolean;
}
