import arches from 'arches';
import { apiFetch, apiFetchJson, HttpMethod } from '@/bcap/api.ts';
import { localized, formatTimestamp, dropFiles } from '@/bcap/util.ts';
import type {
    DashboardStatus,
    MessageThread,
    ArchesDraftData,
    DraftNode,
    FormattedMessage,
    NewBcapMessage,
    RecipientOption,
    WorkflowDraft,
} from '@/bcap/types.ts';
export type { DashboardStatus };
import type {
    ApiContributorsAssignableListResponse,
    Contributor,
    ApiDashboardExternalRetrieveData,
    ApiWorkflowDraftListAllData,
    BcapMessage,
    WorkflowSession,
    BcapMessageWritable,
    BcapServiceRequest,
    BcapServiceRequestResourceAliasedData,
    ChecklistStep,
    ContributorSummary,
    ExternalDashboardCard,
    ExternalDashboardPage,
    HcaPermitApplication,
    InternalDashboardCard,
    PatchedRequirementAssignee,
    DraftPayloadWritable,
    DraftRecord,
    PatchedBcapMessagePatch,
    PatchedPermitApplicationWritable,
    PermitApplication,
    PermitApplicationResourceAliasedData,
    PermitApplicationApplicationAdminTileWritable,
    PermitApplicationProcessModuleTileWritable,
    ProcessRequirement,
    ModuleUnresolved,
    ThreadMessage,
    ThreadRoot,
} from '@/bcap/client/types.gen.ts';
import {
    zApiDashboardExternalRetrieveQuery,
    zInternalDashboardPage,
    zProcessRequirement,
} from '@/bcap/client/zod.gen.ts';
import { GraphSlug } from '@/bcap/apps/Permit/graphSlug.ts';
import { ThreadSide } from '@/bcap/types.ts';

export const fetchDraft = async (
    graphSlug: string,
    draftId: string,
): Promise<DraftRecord> => {
    return apiFetchJson<DraftRecord>(
        `${arches.urls.api_workflow_draft(graphSlug)}/${draftId}`,
    );
};

// parentResourceId links the draft to a parent so its page can filter its own
// drafts. The backend checks access before saving.
export const createDraft = async (
    graphSlug: string,
    parentResourceId?: string,
): Promise<DraftRecord> => {
    return apiFetchJson<DraftRecord>(
        arches.urls.api_workflow_draft(graphSlug),
        {
            method: HttpMethod.Post,
            body: {
                data: {},
                ...(parentResourceId
                    ? { parent_resource_id: parentResourceId }
                    : {}),
            },
        },
    );
};

// Create a draft scoped to one section of a multi-section workflow. The
// draft_session_id groups all section drafts toward the same target resource.
// The backend enforces one draft per (session_id, section, graph_slug).
export const createSectionDraft = async (
    graphSlug: string,
    section: string,
    draftSessionId: string,
    parentResourceId?: string,
): Promise<DraftRecord> => {
    return apiFetchJson<DraftRecord>(
        arches.urls.api_workflow_draft(graphSlug),
        {
            method: HttpMethod.Post,
            body: {
                data: {},
                section,
                draft_session_id: draftSessionId,
                ...(parentResourceId
                    ? { parent_resource_id: parentResourceId }
                    : {}),
            },
        },
    );
};

// Fetch all section drafts for a multi-section workflow session.
export const fetchWorkflowSession = async (
    graphSlug: string,
    sessionId: string,
): Promise<WorkflowSession> => {
    const _urls = arches.urls as Record<
        string,
        (a: string, b: string) => string
    >;
    return apiFetchJson<WorkflowSession>(
        _urls.api_workflow_session(graphSlug, sessionId),
    );
};

export const fetchDrafts = async (
    parentResourceId?: string,
): Promise<WorkflowDraft[]> => {
    let url = arches.urls.api_workflow_draft_all;
    if (parentResourceId) {
        const query: ApiWorkflowDraftListAllData['query'] = {
            parent: parentResourceId,
        };
        url += `?${new URLSearchParams(query as Record<string, string>)}`;
    }
    return apiFetchJson<WorkflowDraft[]>(url);
};

export const deleteDraft = async (
    graphSlug: string,
    draftId: string,
): Promise<void> => {
    await apiFetch(`${arches.urls.api_workflow_draft(graphSlug)}/${draftId}`, {
        method: HttpMethod.Delete,
    });
};

export const saveDraftFieldToBackend = async (
    draftId: string,
    graphSlug: string,
    fullDraftData: ArchesDraftData,
    currentStep?: string,
): Promise<void> => {
    const payload: { data: ArchesDraftData; current_step?: string } = {
        data: JSON.parse(JSON.stringify(fullDraftData, dropFiles)),
    };
    if (currentStep) payload.current_step = currentStep;
    await apiFetch(`${arches.urls.api_workflow_draft(graphSlug)}/${draftId}`, {
        method: HttpMethod.Patch,
        body: payload,
    });
};

type ExternalDashboardStatus = NonNullable<
    ApiDashboardExternalRetrieveData['query']
>['status'];

export const dashboardScope =
    zApiDashboardExternalRetrieveQuery.shape.status.unwrap().enum;

export const fetchMyProjects = async () =>
    fetchExternalDashboardCards(dashboardScope.FILINGS_CREATED_BY_ME);
export const fetchCompanyProjects = async () =>
    fetchExternalDashboardCards(
        dashboardScope.FILINGS_BY_ASSOCIATED_ORGANIZATIONS,
    );
export const fetchDraftCards = async () =>
    fetchExternalDashboardCards(dashboardScope.DRAFTS_CREATED_BY_ME);
export const fetchCompanyDraftCards = async () =>
    fetchExternalDashboardCards(
        dashboardScope.DRAFTS_BY_ASSOCIATED_ORGANIZATIONS,
    );

const fetchExternalDashboardCards = async (
    status: ExternalDashboardStatus,
): Promise<ExternalDashboardCard[]> => {
    const url = `${arches.urls.dashboard_external}?status=${status}`;

    const page = await apiFetchJson<ExternalDashboardPage>(url);
    return page.results || [];
};

export const getInternalDashboardData = async (
    status?: DashboardStatus,
    page: number = 1,
    limit: number = 100,
): Promise<InternalDashboardCard[]> => {
    // no status means all results -- omit the param entirely
    const statusParam = status ? `&status=${status}` : '';
    const apiUrl = `${arches.urls.dashboard}?limit=${limit}&page=${page}${statusParam}`;
    const result = zInternalDashboardPage.safeParse(await apiFetchJson(apiUrl));
    if (!result.success) {
        console.warn('InternalDashboardPage failed validation:', result.error);
        return [];
    }
    return result.data.results ?? [];
};

export const getProcessRequirementData = async (
    resource_id: string,
): Promise<ProcessRequirement> => {
    const json = await apiFetchJson<ProcessRequirement>(
        arches.urls.api_process_requirements(resource_id),
    );
    const result = zProcessRequirement.safeParse(json);
    if (!result.success) {
        console.warn('ProcessRequirement failed validation:', result.error);
    }
    return json;
};

export const submitHcaPermitApplication = async (
    permitId: string,
    sessionId: string,
    requirementId: string,
): Promise<HcaPermitApplication> => {
    const _urls = arches.urls as Record<string, (a: string) => string>;
    return apiFetchJson<HcaPermitApplication>(
        _urls.submit_hca_permit_application(permitId),
        {
            method: HttpMethod.Post,
            body: { session_id: sessionId, requirement_id: requirementId },
        },
    );
};

export const submitApplication = async (
    draftId: string,
    payload: ArchesDraftData,
    graphSlug: string = GraphSlug.PermitApplication,
): Promise<PermitApplication> => {
    const submitUrl = arches.urls.permit_application_create;
    const cleanPayload = JSON.parse(JSON.stringify(payload)) as ArchesDraftData;
    // dummy application ID for POST
    cleanPayload.application_identification ??= {};
    cleanPayload.application_identification.aliased_data ??= {};
    cleanPayload.application_identification.aliased_data.application_id = {
        node_value: {
            en: {
                value: 'DUMMY-APP-0000',
                direction: 'ltr',
            },
        },
    } as DraftNode;

    const finalResource = await apiFetchJson<PermitApplication>(submitUrl, {
        method: HttpMethod.Post,
        body: {
            draft_id: draftId,
            aliased_data: cleanPayload,
        },
    });

    const deleteUrl = `${arches.urls.api_workflow_draft(graphSlug)}/${draftId}`;
    await apiFetch(deleteUrl, { method: HttpMethod.Delete });

    return finalResource;
};

export const submitServiceRequest = async (
    draftId: string,
    payload: ArchesDraftData,
    graphSlug: string = GraphSlug.BcapServiceRequest,
): Promise<BcapServiceRequest> => {
    const submitUrl = arches.urls.bcap_service_request_create;
    const finalResource = await apiFetchJson<BcapServiceRequest>(submitUrl, {
        method: HttpMethod.Post,
        body: {
            draft_id: draftId,
            aliased_data: payload,
        },
    });

    const deleteUrl = `${arches.urls.api_workflow_draft(graphSlug)}/${draftId}`;
    await apiFetch(deleteUrl, { method: HttpMethod.Delete });

    return finalResource;
};

// Submit a permit module: the route creates the module's host resource from the
// payload, clones the module's process requirements onto the permit, links the
// workflow requirement to the host, and returns the created host resource. Pass
// a draftId to submit from a draft, which is deleted once the module lands.
// Files the user picked ride along as multipart, with the payload as the "json"
// part; without them the payload goes as plain JSON.
export const submitModule = async (
    permitId: string,
    draftId: string | undefined,
    moduleSlug: GraphSlug,
    payload: DraftPayloadWritable['data'],
    files: Array<[string, File]> = [],
): Promise<PermitApplication> => {
    const url = arches.urls.seed_process_requirements(permitId, moduleSlug);
    const json = { aliased_data: payload };
    let body: FormData | typeof json = json;
    if (files.length) {
        body = new FormData();
        // MultiPartJSONParser reads the body from the part named "json";
        // the Files in it go as their own parts, rebound by filename.
        body.append('json', JSON.stringify(json, dropFiles));
        for (const [key, file] of files) {
            body.append(key, file);
        }
    }
    const result = await apiFetchJson<PermitApplication>(url, {
        method: HttpMethod.Post,
        body,
    });
    if (draftId) {
        await deleteDraft(moduleSlug, draftId);
    }
    return result;
};

export const fetchRequirementDetails = async (
    ids: string[],
): Promise<ProcessRequirement[]> => {
    if (!ids.length) return [];
    const { results } = await apiFetchJson<{ results: ProcessRequirement[] }>(
        `${arches.urls.api_process_requirement_list}?resource_ids=${ids.join(',')}`,
    );
    return results;
};

export const fetchPermitDetails = async (
    permitId: string,
): Promise<PermitApplicationResourceAliasedData | null> => {
    const url = arches.urls.api_resource(GraphSlug.PermitApplication, permitId);

    const rawJson = await apiFetchJson<PermitApplication>(url);

    if (!rawJson || !rawJson.aliased_data) {
        console.warn('API payload did not contain aliased_data');
        return null;
    }

    return rawJson.aliased_data;
};

export const fetchServiceRequestDetails = async (
    resourceId: string,
): Promise<BcapServiceRequestResourceAliasedData | null> => {
    const url = arches.urls.api_resource(
        GraphSlug.BcapServiceRequest,
        resourceId,
    );
    const rawJson = await apiFetchJson<BcapServiceRequest>(url);
    if (!rawJson || !rawJson.aliased_data) {
        console.warn('API payload did not contain aliased_data');
        return null;
    }
    return rawJson.aliased_data;
};

export const fetchResourceData = async (
    graphSlug: string,
    resourceId: string,
): Promise<ArchesDraftData | null> => {
    const url = arches.urls.api_resource(graphSlug, resourceId);
    const rawJson = await apiFetchJson<{ aliased_data?: ArchesDraftData }>(url);
    return rawJson?.aliased_data ?? null;
};

export const patchPermitSubmissionDate = async (
    permitId: string,
    adminPayload: {
        tileid?: string;
        aliased_data: { application_submission_date: string };
    },
): Promise<void> => {
    const url = arches.urls.api_resource(GraphSlug.PermitApplication, permitId);

    await apiFetch(url, {
        method: HttpMethod.Patch,
        body: { aliased_data: { application_admin: adminPayload } },
    });
};

export interface ModuleOrderPatch {
    tileid: string;
    order: number;
    name: string;
    moduleId: string;
}

// Persist a drag-reordered module list: patch each tile's module_order and a
// matching sortorder (arches' native row order) under application_admin. Send
// module_name and module_id too so the partial write keeps them, else the tile
// fails card validation or the save hook mints a fresh id.
export const patchModuleOrder = async (
    permitId: string,
    adminTileId: string,
    modules: ModuleOrderPatch[],
): Promise<void> => {
    const url = arches.urls.api_resource(GraphSlug.PermitApplication, permitId);

    const toModuleTile = (
        module: ModuleOrderPatch,
    ): PermitApplicationProcessModuleTileWritable => {
        const aliasedData: NonNullable<
            PermitApplicationProcessModuleTileWritable['aliased_data']
        > = {
            module_order: { node_value: module.order },
            module_name: { node_value: localized(module.name) },
        };
        // A blank tile has no id yet; send it only when present so the save hook
        // does not mint a fresh one.
        if (module.moduleId) {
            aliasedData.module_id = { node_value: module.moduleId };
        }
        return {
            tileid: module.tileid,
            sortorder: module.order,
            aliased_data: aliasedData,
        };
    };

    const applicationAdmin: PermitApplicationApplicationAdminTileWritable = {
        aliased_data: { process_module: modules.map(toModuleTile) },
    };
    if (adminTileId) {
        applicationAdmin.tileid = adminTileId;
    }

    const body: PatchedPermitApplicationWritable = {
        aliased_data: { application_admin: applicationAdmin },
    };

    await apiFetch(url, { method: HttpMethod.Patch, body });
};

// Mark a submitted module completed/incomplete. The dedicated route flips the
// completion flag and stamps or clears the completed date server-side, touching
// only those nodes so the module's order/name/id are left intact.
export const setModuleCompleted = async (
    permitId: string,
    moduleTileId: string,
    completed: boolean,
): Promise<void> => {
    await apiFetch(arches.urls.permit_module(permitId, moduleTileId), {
        method: HttpMethod.Patch,
        body: { completed },
    });
};

// Set a non-checklist requirement's process status. The dedicated route writes
// the assessment tile server-side; the client sends the status label string.
export const setRequirementStatus = async (
    requirementResourceId: string,
    processStatus: string,
): Promise<void> => {
    await apiFetch(arches.urls.requirement_status(requirementResourceId), {
        method: HttpMethod.Patch,
        body: { process_status: processStatus },
    });
};

export const removeModuleAndRequirements = async (
    permitId: string,
    moduleTileId: string,
): Promise<void> => {
    await apiFetch(arches.urls.permit_module(permitId, moduleTileId), {
        method: HttpMethod.Delete,
    });
};

export const reorderModuleRequirements = async (
    permitId: string,
    moduleTileId: string,
    requirementIds: string[],
): Promise<void> => {
    await apiFetch(arches.urls.module_requirements(permitId, moduleTileId), {
        method: HttpMethod.Patch,
        body: { order: requirementIds },
    });
};

export const addBlankRequirement = async (
    permitId: string,
    moduleTileId: string,
    name?: string,
): Promise<void> => {
    await apiFetch(arches.urls.module_requirements(permitId, moduleTileId), {
        method: HttpMethod.Post,
        body: name ? { name } : {},
    });
};

export const removeRequirement = async (
    permitId: string,
    moduleTileId: string,
    requirementId: string,
): Promise<void> => {
    await apiFetch(
        arches.urls.module_requirement(permitId, moduleTileId, requirementId),
        { method: HttpMethod.Delete },
    );
};

export const setRequirementAssignee = async (
    permitId: string,
    moduleTileId: string,
    requirementId: string,
    contributorId: string | null,
): Promise<void> => {
    const body: PatchedRequirementAssignee = { contributor_id: contributorId };
    await apiFetch(
        arches.urls.module_requirement(permitId, moduleTileId, requirementId),
        { method: HttpMethod.Patch, body },
    );
};

export const fetchAssignableContributors = async (): Promise<
    ContributorSummary[]
> =>
    (await apiFetchJson<ApiContributorsAssignableListResponse>(
        arches.urls.assignable_contributors,
    )) ?? [];

/** Return the full Contributor resource linked to the authenticated user. */
export const fetchCurrentContributor = async (): Promise<Contributor> =>
    apiFetchJson<Contributor>(arches.urls.contributor_me);

// Patch a process requirement's aliased data (the checklist page's save).
export const patchProcessRequirement = async (
    requirementId: string,
    aliasedData: ProcessRequirement['aliased_data'],
): Promise<void> => {
    await apiFetch(arches.urls.api_process_requirements(requirementId), {
        method: HttpMethod.Patch,
        body: { aliased_data: aliasedData },
    });
};

// Save a requirement's checklist: its name and the full ordered step list. The
// backend reconciles creates, edits, deletes, and reorders, so just send the
// current steps.
const CERT_FIELDS = [
    'archaeologist_certification_name',
    'archaeologist_certification_date',
    'proponent_certification_name',
    'proponent_certification_date',
    'proponent_certification_affiliation',
] as const;

// Clear the certification name/date/organization fields from the references
// section draft so the applicant must re-certify after editing. The draft
// session is keyed by the permit id. Silently does nothing when no session
// exists yet.
export const clearCertificationDrafts = async (
    sessionId: string,
): Promise<void> => {
    let session;
    try {
        session = await fetchWorkflowSession(
            GraphSlug.HcaPermitApplication,
            sessionId,
        );
    } catch {
        return;
    }
    const draft = session.drafts.find(
        (d) => d.section === 'references_certification',
    );
    if (!draft) return;

    const data = (draft.data || {}) as ArchesDraftData;
    const rc = data.references_certification as
        { aliased_data?: Record<string, unknown> } | undefined;
    if (rc?.aliased_data) {
        for (const field of CERT_FIELDS) {
            rc.aliased_data[field] = null;
        }
    }
    await saveDraftFieldToBackend(
        draft.id,
        GraphSlug.HcaPermitApplication,
        data,
    );
};

export const saveChecklist = async (
    requirementId: string,
    name: string,
    steps: ChecklistStep[],
): Promise<void> => {
    await apiFetch(arches.urls.requirement_checklist(requirementId), {
        method: HttpMethod.Patch,
        body: { name, steps },
    });
};

// ----- PMBC Parcel Lookup -----

export interface PmbcFeature {
    id?: string;
    type: 'Feature';
    properties: {
        PARCEL_FABRIC_POLY_ID?: number;
        PARCEL_NAME?: string;
        PLAN_NUMBER?: string;
        PIN?: number;
        PID?: string;
        PID_FORMATTED?: string;
        PID_NUMBER?: number;
        PARCEL_STATUS?: string;
        PARCEL_CLASS?: string;
        OWNER_TYPE?: string;
        PARCEL_START_DATE?: string;
        MUNICIPALITY?: string;
        REGIONAL_DISTRICT?: string;
        WHEN_UPDATED?: string;
        FEATURE_AREA_SQM?: number;
        FEATURE_LENGTH_M?: number;
        OBJECTID?: number;
        SE_ANNO_CAD_DATA?: string | null;
    };
    geometry: object;
}

const _pmbcUrls = arches.urls as Record<string, (p: string) => string>;

export const fetchPmbcParcel = async (pid: string): Promise<PmbcFeature[]> => {
    const result = await apiFetchJson<{ data: { features?: PmbcFeature[] } }>(
        _pmbcUrls.pmbc_parcel(pid),
    );
    return result.data?.features ?? [];
};

export const fetchPmbcParcelByPin = async (
    pin: string,
): Promise<PmbcFeature[]> => {
    const result = await apiFetchJson<{ data: { features?: PmbcFeature[] } }>(
        _pmbcUrls.pmbc_parcel_by_pin(pin),
    );
    return result.data?.features ?? [];
};

// ----- WFS Intersects -----

export interface CrownTenureFeature {
    type: 'Feature';
    properties: {
        INTRID_SID?: number;
        TENURE_STAGE?: string;
        TENURE_STATUS?: string;
        TENURE_TYPE?: string;
        TENURE_SUBTYPE?: string;
        TENURE_PURPOSE?: string;
        TENURE_SUBPURPOSE?: string;
        CROWN_LANDS_FILE?: string;
        APPLICATION_TYPE_CDE?: string;
        TENURE_DOCUMENT?: string;
        TENURE_EXPIRY?: string;
        TENURE_LOCATION?: string;
        TENURE_LEGAL_DESCRIPTION?: string;
        TENURE_AREA_DERIVATION?: string;
        TENURE_AREA_IN_HECTARES?: number;
        RESPONSIBLE_BUSINESS_UNIT?: string;
        DISPOSITION_TRANSACTION_SID?: number;
        CODE_CHR_STAGE?: string;
        FEATURE_CODE?: string;
        FEATURE_AREA_SQM?: number;
        FEATURE_LENGTH_M?: number;
        OBJECTID?: number;
        SE_ANNO_CAD_DATA?: string | null;
    };
    geometry: object;
}

/**
 * POST a GeoJSON geometry to the WFS Intersects proxy and receive back the
 * features from `layer` that intersect it.
 */
export const fetchWfsIntersect = async (
    layer: string,
    geometry: object,
    geometryProperty = 'geometry',
): Promise<CrownTenureFeature[]> => {
    const result = await apiFetchJson<{ features?: CrownTenureFeature[] }>(
        arches.urls.wfs_intersect,
        {
            method: HttpMethod.Post,
            body: { layer, geometry, geometry_property: geometryProperty },
        },
    );
    return result.features ?? [];
};

export const createBcapMessage = async ({
    messageText,
    recipientId,
    resourceId,
    threadId,
    topic,
    messageType,
    files,
}: NewBcapMessage) => {
    // A reply carries no subject, type or recipient: the service copies the
    // thread's onto it, and stamps the author on every message. The nodes are
    // required by the generated writable type, so they travel as null rather
    // than being left out.
    const aliasedData: NonNullable<BcapMessageWritable['aliased_data']> = {
        message_content: {
            aliased_data: {
                message_content: {
                    node_value: localized(messageText),
                },
                message_author: null,
                message_creation_date: { node_value: new Date().toISOString() },
                resource_context: {
                    node_value: [{ resourceId }],
                },
                message_subject: topic
                    ? { node_value: localized(topic) }
                    : null,
                message_type: messageType?.length
                    ? { node_value: messageType }
                    : null,
                recipient: recipientId
                    ? { node_value: [{ resourceId: recipientId }] }
                    : null,
                thread: threadId
                    ? { node_value: [{ resourceId: threadId }] }
                    : null,
            },
        },
    };

    if (files?.length) {
        aliasedData.message_content!.aliased_data!.attachments = {
            node_value: files.map((file) => ({
                name: file.name,
                url: null,
                size: file.size,
            })),
        };
        // Multipart: the payload rides as a "json" part; each file under the
        // "attachments" key, matched to its node_value by name. The create view
        // resolves the alias to the file-list node so no node id lives here.
        const form = new FormData();
        form.append('json', JSON.stringify({ aliased_data: aliasedData }));
        for (const file of files) {
            form.append('attachments', file);
        }
        return apiFetchJson<BcapMessage>(arches.urls.bcap_message_list_create, {
            method: HttpMethod.Post,
            body: form,
        });
    }

    return apiFetchJson<BcapMessage>(arches.urls.bcap_message_list_create, {
        method: HttpMethod.Post,
        body: { aliased_data: aliasedData },
    });
};

// Archive is the viewer's own; resolve is their side's, for everyone on it.
export const patchThread = async (
    messageId: string,
    body: PatchedBcapMessagePatch,
) =>
    apiFetch(arches.urls.bcap_message_detail(messageId), {
        method: HttpMethod.Patch,
        body,
    });

// The resources' threads, newest first and grouped by resource; a resource with
// no threads gets an empty list.
export const getThreadsForResources = async (
    resourceIds: string[],
    archived = false,
): Promise<Map<string, MessageThread[]>> => {
    const params = new URLSearchParams([
        ...resourceIds.map((id) => ['resource_ids', id]),
        ['archived', String(archived)],
    ]);
    const roots = await apiFetchJson<ThreadRoot[]>(
        `${arches.urls.bcap_message_threads}?${params}`,
    );
    const byResource = new Map(
        resourceIds.map((id) => [id, [] as MessageThread[]]),
    );
    for (const root of roots) {
        const content = root.aliased_data?.message_content?.aliased_data;
        const context = content?.resource_context?.node_value?.[0]?.resourceId;
        byResource.get(context ?? '')?.push(toThread(root));
    }
    return byResource;
};

const toThread = (root: ThreadRoot): MessageThread => {
    const content = root.aliased_data?.message_content?.aliased_data;
    const subject = content?.message_subject;
    // Older threads carry the type inside the subject text and have no
    // message_type of their own, so an absent type just drops the prefix.
    const subjectText =
        subject?.display_value || subject?.node_value?.en?.value || '';
    const typeLabel = content?.message_type?.display_value || '';
    const side = root.viewer_side;
    const author = content?.message_author?.display_value || 'Unknown';
    const recipient = content?.recipient?.display_value || '';
    // The viewer's own side's resolution; none when on neither side.
    const [resolvedDate, resolvedBy] =
        {
            [ThreadSide.Author]: [
                content?.thread_author_resolved_date,
                content?.thread_author_resolved_by,
            ] as const,
            [ThreadSide.Recipient]: [
                content?.thread_recipient_resolved_date,
                content?.thread_recipient_resolved_by,
            ] as const,
        }[side as ThreadSide] ?? [];
    return {
        id: root.resourceinstanceid ?? '',
        topic:
            [typeLabel, subjectText].filter(Boolean).join(' - ') ||
            'General Question',
        startedBy: author,
        lastMessageDate: content?.thread_last_message_date?.node_value || '',
        isResolved: Boolean(resolvedDate?.node_value),
        onSide: Boolean(side),
        needsAction: Boolean(root.viewer_needs_action),
        resolvedBy: resolvedBy?.display_value || '',
        resolvedDate: resolvedDate?.node_value || '',
        isInternal: Boolean(content?.is_internal?.node_value),
        to: recipient,
    };
};

export const getSubmissionModulesUnresolvedCounts = async (
    submissionId: string,
): Promise<ModuleUnresolved[]> => {
    return apiFetchJson<ModuleUnresolved[]>(
        arches.urls.bcap_message_module_unresolved(submissionId),
    );
};

export const MESSAGE_PAGE_SIZE = 50;

// One page of a thread's messages, counting back from the newest: offset 0 is
// the latest page. Returned oldest-first for display.
export const getMessagesForThread = async (
    threadId: string,
    offset = 0,
): Promise<{ messages: FormattedMessage[]; hasMore: boolean }> => {
    const { results, count } = await apiFetchJson<{
        results: ThreadMessage[];
        count: number;
    }>(
        `${arches.urls.bcap_message_thread_messages(threadId)}?limit=${MESSAGE_PAGE_SIZE}&offset=${offset}`,
    );
    return {
        messages: formatMessages(results),
        hasMore: offset + results.length < count,
    };
};

const formatMessages = (results: ThreadMessage[]): FormattedMessage[] =>
    results
        .map((message) => {
            const content = message.aliased_data?.message_content?.aliased_data;
            return {
                id: message.resourceinstanceid ?? '',
                author: content?.message_author?.display_value || 'Unknown',
                authorIsStaff: Boolean(message.author_is_staff),
                text:
                    content?.message_content?.node_value?.en?.value ||
                    content?.message_content?.display_value ||
                    '',
                // ISO timestamps, so string order is chronological order.
                date: content?.message_creation_date?.node_value ?? '',
                attachments: (content?.attachments?.node_value ?? [])
                    .filter((file) => file.url)
                    .map((file) => ({
                        name: file.name ?? 'attachment',
                        url: file.url as string,
                        size: file.size,
                    })),
            };
        })
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((message) => ({
            ...message,
            date: formatTimestamp(message.date),
        }));

// The contributors you can address a message to for a resource: its
// login-linked contributors (ministry assignees included), from the backend.
export const getContributorsForResources = async (
    resourceId: string,
): Promise<RecipientOption[]> => {
    const data = await apiFetchJson<ContributorSummary[]>(
        arches.urls.bcap_message_resource_contributors(resourceId),
    );

    return (data ?? []).map((item) => ({
        label:
            (item.name || 'Unknown Contributor') +
            (item.is_proponent ? ' (Proponent)' : ''),
        value: item.id,
        isInternal: Boolean(item.is_internal),
    }));
};
