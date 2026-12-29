// Module names (from module_name.display_value) that change their status
// based on the permit types selected in the HCA Permit Application.
const ANCESTRAL_REMAINS = 'Ancestral Remains';
const REPOSITORY_CURATION = 'Repository Curation';
const HIP_SCOPE = 'Heritage Inspection Permit Scope';
const ALTERATION_SCOPE = 'Alteration Permit Scope';

const PERMIT_TYPE_ALTERATION = 'Alteration';
const PERMIT_TYPE_HIP = 'Heritage Inspection Permit';

export type StatusOverride = 'Optional' | 'N/A';

/**
 * Returns a display-side status override for a module based on the selected
 * permit types, or null if no override applies.
 *
 * Rules:
 *  - Only Alteration: Ancestral Remains + Repository Curation → Optional,
 *                     Heritage Inspection Permit Scope → N/A
 *  - Only HIP (no Alteration): Alteration Permit Scope → N/A
 */
export function statusOverrideForModule(
    moduleName: string,
    permitTypes: string[],
): StatusOverride | null {
    if (!permitTypes.length) return null;

    const hasAlteration = permitTypes.includes(PERMIT_TYPE_ALTERATION);
    const hasHIP = permitTypes.includes(PERMIT_TYPE_HIP);

    const onlyAlteration = hasAlteration && !hasHIP;
    const onlyHIP = hasHIP && !hasAlteration;

    if (onlyAlteration) {
        if (
            moduleName === ANCESTRAL_REMAINS ||
            moduleName === REPOSITORY_CURATION
        ) {
            return 'Optional';
        }
        if (moduleName === HIP_SCOPE) {
            return 'N/A';
        }
    }

    if (onlyHIP) {
        if (moduleName === ALTERATION_SCOPE) {
            return 'N/A';
        }
    }

    return null;
}
