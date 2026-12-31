import arches from 'arches';
import { fetchRequirementDetails } from '@/bcap/apps/Permit/api.ts';
import { ProcessStatus } from '@/bcap/apps/Permit/processStatus.ts';
import type {
    ProcessRequirement,
    PermitApplicationProcessModuleTile,
} from '@/bcap/client/types.gen.ts';

export interface RequirementItem {
    name: string;
    title: string;
    resourceId: string;
    type: string;
    ministryAssignee: string;
    ministryAssigneeId: string;
    processStatus: string | null;
    internal: boolean | null;
    href: string;
    hostResourceId: string;
    hostGraphSlug: string;
    workflowUrl: string;
    workflowSlug: string;
    graphSlug: string;
    completeLabel: string;
}

export interface ModuleRow {
    tileid: string;
    name: string;
    moduleId: string;
    completedDate: string;
    isCompleted: boolean;
    order: number;
    requirements: RequirementItem[];
    hostResourceId: string;
}

// Status glyphs, defined once so the legend, module pills, and requirement rows
// stay in sync. The app loads only Font Awesome solid, so every class is solid.
export const STATUS_ICON = {
    future: 'fa-solid fa-circle-notch',
    inProgress: 'fa-solid fa-clock',
    complete: 'fa-solid fa-check',
    unknown: 'fa-solid fa-circle-notch',
} as const;

// Requirement types whose submission can be viewed.
const SUBMISSION_TYPES = ['workflow', 'document submission'];

export const hasSubmission = (type: string): boolean =>
    SUBMISSION_TYPES.includes(type.toLowerCase());

export const isChecklist = (type: string): boolean =>
    type.toLowerCase().includes('checklist');

export const isDirectEntry = (type: string): boolean =>
    type.toLowerCase() === 'direct resource entry';

export const isComplete = (s: string | null): boolean =>
    s === ProcessStatus.Completed || s === ProcessStatus.Submitted;

export const checklistHref = (id: string): string =>
    `${arches.urls.plugin('internal-permit-dashboard')}/checklist?id=${id}`;

export const editChecklistHref = (id: string): string =>
    `${arches.urls.plugin('internal-permit-dashboard')}/EditChecklist?id=${id}`;

// The checklist pages open in their own tab, so they need the permit on the URL
// to breadcrumb back to it.
export const withPermitContext = (href: string, permitId: string): string =>
    `${href}&permit=${permitId}`;

const hrefFor = (type: string, id: string): string => {
    if (!id) return '';
    return isChecklist(type) ? checklistHref(id) : `/bcap/resource/${id}`;
};

// resourceId -> type/satisfied/internal/host, so rows rebuilt after a reorder keep
// their type/link/status without a fetch-driven flash.
interface RequirementMeta {
    name: string;
    type: string;
    processStatus: string;
    internal: boolean;
    hostResourceId: string;
    hostGraphSlug: string;
    workflowUrl: string;
    workflowSlug: string;
    graphSlug: string;
    completeLabel: string;
}
const detailCache = new Map<string, RequirementMeta>();

const requirementName = (requirement: ProcessRequirement): string =>
    requirement.aliased_data?.requirement_identification?.aliased_data
        ?.requirement_name?.display_value || '';

const requirementType = (requirement: ProcessRequirement): string =>
    requirement.aliased_data?.requirement_identification?.aliased_data
        ?.is_template_requirement?.aliased_data?.process_requirement_type
        ?.display_value || '';

const requirementProcessStatus = (requirement: ProcessRequirement): string => {
    const subs =
        requirement.aliased_data?.requirement_data?.aliased_data
            ?.sub_requirement_n1 || [];
    if (
        subs.length > 0 &&
        subs.every(
            (sub) => sub.aliased_data?.checklist_item_completed?.node_value,
        )
    ) {
        return 'Completed';
    }
    return (
        requirement.aliased_data?.sub_requirement_assessment_n1?.aliased_data
            ?.process_status?.display_value || ''
    );
};

const requirementInternal = (requirement: ProcessRequirement): boolean =>
    requirement.aliased_data?.requirement_identification?.aliased_data
        ?.is_template_requirement?.aliased_data?.is_internal_requirement
        ?.node_value === true;

const requirementHost = (requirement: ProcessRequirement): string =>
    requirement.aliased_data?.requirement_data?.aliased_data?.submission_data
        ?.aliased_data?.submission_data?.node_value?.[0]?.resourceId ?? '';

// host_graph_slug is added by the API view (not part of the generated schema),
// so we widen the type locally rather than touching the auto-generated types.
type EnrichedProcessRequirement = ProcessRequirement & {
    host_graph_slug?: string | null;
};
const requirementHostGraph = (requirement: ProcessRequirement): string =>
    (requirement as EnrichedProcessRequirement).host_graph_slug ?? '';

const requirementGraphSlug = (requirement: ProcessRequirement): string =>
    requirement.aliased_data?.requirement_identification?.aliased_data
        ?.is_template_requirement?.aliased_data?.graph_slug?.node_value ?? '';

const requirementCompleteLabel = (requirement: ProcessRequirement): string =>
    requirement.aliased_data?.requirement_identification?.aliased_data
        ?.is_template_requirement?.aliased_data?.complete_label?.node_value ??
    '';

const requirementWorkflowSlug = (requirement: ProcessRequirement): string =>
    requirement.aliased_data?.requirement_identification?.aliased_data
        ?.is_template_requirement?.aliased_data?.workflow_slug?.node_value ??
    '';

const requirementWorkflowUrl = (requirement: ProcessRequirement): string => {
    // workflow_slug stores a route slug (e.g. "submissions/baseModule"); build
    // the full path via arches.urls.plugin so host/prefix are always correct.
    const slug = requirementWorkflowSlug(requirement);
    return slug ? arches.urls.plugin(slug) : '';
};

const moduleHost = (requirements: RequirementItem[]): string =>
    requirements
        .map(
            (requirement) =>
                detailCache.get(requirement.resourceId)?.hostResourceId,
        )
        .find(Boolean) ?? '';

const requirementItems = (
    tile: PermitApplicationProcessModuleTile,
): RequirementItem[] =>
    (tile.aliased_data?.process_requirement || [])
        .map((child) => ({
            order:
                child.aliased_data?.process_requirement_order?.node_value ?? 0,
            name:
                child.aliased_data?.process_requirement?.display_value ||
                'Requirement',
            resourceId:
                child.aliased_data?.process_requirement?.node_value?.[0]
                    ?.resourceId || '',
            ministryAssignee:
                child.aliased_data?.ministry_assignee?.display_value || '',
            ministryAssigneeId:
                child.aliased_data?.ministry_assignee?.node_value?.[0]
                    ?.resourceId || '',
        }))
        .sort((a, b) => a.order - b.order)
        .map(({ name, resourceId, ministryAssignee, ministryAssigneeId }) => {
            // Seed name/type/status from the cache so a rebuild (e.g. after
            // reorder) doesn't flash empty while the fetch re-runs.
            const meta = detailCache.get(resourceId);
            const type = meta?.type ?? '';
            return {
                name,
                title: meta?.name || name,
                resourceId,
                type,
                ministryAssignee,
                ministryAssigneeId,
                processStatus: meta?.processStatus ?? null,
                internal: meta?.internal ?? null,
                href: hrefFor(type, resourceId),
                hostResourceId: meta?.hostResourceId ?? '',
                hostGraphSlug: meta?.hostGraphSlug ?? '',
                workflowUrl: meta?.workflowUrl ?? '',
                workflowSlug: meta?.workflowSlug ?? '',
                graphSlug: meta?.graphSlug ?? '',
                completeLabel: meta?.completeLabel || 'Start Section',
            };
        });

export const toRow = (tile: PermitApplicationProcessModuleTile): ModuleRow => {
    const requirements = requirementItems(tile);
    return {
        tileid: tile.tileid ?? '',
        name:
            tile.aliased_data?.module_name?.display_value || 'Untitled module',
        moduleId:
            tile.aliased_data?.module_id?.display_value ||
            String(tile.aliased_data?.module_id?.node_value ?? ''),
        completedDate:
            tile.aliased_data?.module_completed_date?.display_value || '',
        isCompleted: Boolean(
            tile.aliased_data?.is_module_completed?.node_value,
        ),
        order: tile.aliased_data?.module_order?.node_value ?? 0,
        requirements,
        hostResourceId: moduleHost(requirements),
    };
};

// Rows with at least one requirement we haven't cached; the rest are already
// hydrated, so they neither fetch nor show a loader.
export const rowsNeedingDetails = (rows: ModuleRow[]): ModuleRow[] =>
    rows.filter((row) =>
        row.requirements.some(
            (requirement) =>
                requirement.resourceId &&
                !detailCache.has(requirement.resourceId),
        ),
    );

// Fetch the missing requirement details and fill the rows in place.
export const hydrateRows = async (rows: ModuleRow[]) => {
    const ids = [
        ...new Set(
            rows
                .flatMap((row) => row.requirements)
                .map((requirement) => requirement.resourceId)
                .filter((id) => id && !detailCache.has(id)),
        ),
    ];
    for (const detail of await fetchRequirementDetails(ids)) {
        detailCache.set(detail.resourceinstanceid ?? '', {
            name: requirementName(detail),
            type: requirementType(detail),
            processStatus: requirementProcessStatus(detail),
            internal: requirementInternal(detail),
            hostResourceId: requirementHost(detail),
            hostGraphSlug: requirementHostGraph(detail),
            workflowUrl: requirementWorkflowUrl(detail),
            workflowSlug: requirementWorkflowSlug(detail),
            graphSlug: requirementGraphSlug(detail),
            completeLabel: requirementCompleteLabel(detail),
        });
    }
    for (const row of rows) {
        for (const requirement of row.requirements) {
            const meta = detailCache.get(requirement.resourceId);
            if (meta === undefined) continue;
            requirement.title = meta.name || requirement.name;
            requirement.type = meta.type;
            requirement.href = hrefFor(meta.type, requirement.resourceId);
            requirement.processStatus = meta.processStatus;
            requirement.internal = meta.internal;
            requirement.hostResourceId = meta.hostResourceId;
            requirement.hostGraphSlug = meta.hostGraphSlug;
            requirement.workflowUrl = meta.workflowUrl;
            requirement.workflowSlug = meta.workflowSlug;
            requirement.graphSlug = meta.graphSlug;
            requirement.completeLabel = meta.completeLabel || 'Start Section';
        }
        row.hostResourceId = moduleHost(row.requirements);
    }
};

// Keeps the cached status in step with an optimistic row update.
export const cacheProcessStatus = (
    resourceId: string,
    processStatus: string,
) => {
    const meta = detailCache.get(resourceId);
    if (meta) meta.processStatus = processStatus;
};

export const clearRequirementCache = () => detailCache.clear();
