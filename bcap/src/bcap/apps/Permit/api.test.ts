import {
    dashboardScope,
    fetchDraft,
    createDraft,
    fetchDrafts,
    fetchCompanyProjects,
    fetchDraftCards,
    fetchMyProjects,
    fetchAssignableContributors,
    fetchRequirementDetails,
    getContributorsForResources,
    patchProcessRequirement,
    setRequirementAssignee,
    submitApplication,
    submitModule,
    deleteDraft,
    getThreadsForResources,
    getMessagesForThread,
    patchThread,
    createBcapMessage,
    getSubmissionModulesUnresolvedCounts,
    clearReferencesCertificationDraft,
} from './api';
import { GraphSlug } from './graphSlug.ts';
import { ThreadSide } from '@/bcap/types.ts';

// apiFetch returns a Response-like object (callers read
// .json() themselves); apiFetchJson returns the parsed body directly. HttpMethod
// mirrors the real string enum so method assertions stay readable.
const { apiFetch, apiFetchJson } = vi.hoisted(() => ({
    apiFetch: vi.fn(),
    apiFetchJson: vi.fn(),
}));
vi.mock('@/bcap/api.ts', () => ({
    apiFetch,
    apiFetchJson,
    HttpMethod: {
        Get: 'GET',
        Post: 'POST',
        Patch: 'PATCH',
        Put: 'PUT',
        Delete: 'DELETE',
    },
}));

// Resolve apiFetch to a Response-like object whose json() yields body
function okResponse(body: unknown) {
    return { json: vi.fn().mockResolvedValue(body) };
}

describe('Permit API', () => {
    beforeEach(() => {
        apiFetch.mockReset();
        apiFetchJson.mockReset();
        // Hide expected console.errors from cluttering test output
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('fetchDrafts', () => {
        it('fetches every graph in one call', async () => {
            const drafts = [
                { id: 'permit-1', graph_slug: GraphSlug.PermitApplication },
                {
                    id: 'document-1',
                    graph_slug: GraphSlug.DocumentSubmission,
                },
            ];
            apiFetchJson.mockResolvedValue(drafts);

            const result = await fetchDrafts();

            expect(apiFetchJson).toHaveBeenCalledWith(
                '/bcap/api/workflow_draft',
            );
            expect(result).toEqual(drafts);
        });

        it('narrows to one permit when given a parent', async () => {
            apiFetchJson.mockResolvedValue([]);

            await fetchDrafts('permit-1');

            expect(apiFetchJson).toHaveBeenCalledWith(
                '/bcap/api/workflow_draft?parent=permit-1',
            );
        });

        it('throws when the request fails, for the page to report inline', async () => {
            apiFetchJson.mockRejectedValue(new Error('Server Error'));

            await expect(fetchDrafts()).rejects.toThrow('Server Error');
        });
    });

    describe('fetchDraft', () => {
        it('GETs the draft by graph and id', async () => {
            const draft = { id: 'draft-1', data: {} };
            apiFetchJson.mockResolvedValue(draft);

            const result = await fetchDraft('document_submission', 'draft-1');

            expect(apiFetchJson).toHaveBeenCalledWith(
                '/bcap/api/workflow_draft/document_submission/draft-1',
            );
            expect(result).toEqual(draft);
        });
    });

    describe('createDraft', () => {
        it('POSTs an empty draft for the graph', async () => {
            const draft = { id: 'draft-new', data: {} };
            apiFetchJson.mockResolvedValue(draft);

            const result = await createDraft('document_submission');

            expect(apiFetchJson).toHaveBeenCalledWith(
                '/bcap/api/workflow_draft/document_submission',
                {
                    method: 'POST',
                    body: { data: {} },
                },
            );
            expect(result).toEqual(draft);
        });

        it('sends the parent resource id alongside the blob when given', async () => {
            apiFetchJson.mockResolvedValue({ id: 'draft-new', data: {} });

            await createDraft('document_submission', 'permit-1');

            expect(apiFetchJson).toHaveBeenCalledWith(
                '/bcap/api/workflow_draft/document_submission',
                {
                    method: 'POST',
                    body: { data: {}, parent_resource_id: 'permit-1' },
                },
            );
        });
    });

    describe('fetchCompanyProjects', () => {
        it('asks for the associated-companies scope', async () => {
            apiFetchJson.mockResolvedValue({ results: [{ id: 'theirs' }] });

            const result = await fetchCompanyProjects();

            expect(apiFetchJson).toHaveBeenCalledWith(
                `/bcap/api/dashboard/external?status=${dashboardScope.FILINGS_BY_ASSOCIATED_ORGANIZATIONS}`,
            );
            expect(result).toEqual([{ id: 'theirs' }]);
        });
    });

    describe('fetchDraftCards', () => {
        it('asks the external dashboard for the drafts scope', async () => {
            apiFetchJson.mockResolvedValue({
                results: [{ id: 'draft-1', is_draft: true }],
            });

            const result = await fetchDraftCards();

            expect(apiFetchJson).toHaveBeenCalledWith(
                `/bcap/api/dashboard/external?status=${dashboardScope.DRAFTS_CREATED_BY_ME}`,
            );
            expect(result).toEqual([{ id: 'draft-1', is_draft: true }]);
        });
    });

    describe('setRequirementAssignee', () => {
        it('PATCHes the contributor onto the module requirement', async () => {
            apiFetch.mockResolvedValue(okResponse(null));

            await setRequirementAssignee(
                'permit-1',
                'module-tile-1',
                'req-1',
                'contributor-1',
            );

            expect(apiFetch).toHaveBeenCalledWith(
                '/bcap/api/permit_application/permit-1/module/module-tile-1/requirement/req-1',
                { method: 'PATCH', body: { contributor_id: 'contributor-1' } },
            );

            // A null contributor is how the assignment is cleared.
            await setRequirementAssignee(
                'permit-1',
                'module-tile-1',
                'req-1',
                null,
            );

            expect(apiFetch).toHaveBeenLastCalledWith(
                '/bcap/api/permit_application/permit-1/module/module-tile-1/requirement/req-1',
                { method: 'PATCH', body: { contributor_id: null } },
            );
        });
    });

    describe('fetchAssignableContributors', () => {
        it('returns the assignable list, or an empty one', async () => {
            const contributors = [{ id: 'c-1', name: 'Hopper, Grace' }];
            apiFetchJson.mockResolvedValue(contributors);

            expect(await fetchAssignableContributors()).toEqual(contributors);
            expect(apiFetchJson).toHaveBeenCalledWith(
                '/bcap/api/contributors/assignable',
            );

            apiFetchJson.mockResolvedValue(null);
            expect(await fetchAssignableContributors()).toEqual([]);
        });
    });

    describe('getContributorsForResources', () => {
        it('labels the proponent and flags internal recipients', async () => {
            apiFetchJson.mockResolvedValue([
                { id: 'c-1', name: 'Applicant, Amy', is_proponent: true },
                { id: 'c-2', name: 'Staff, Sam', is_internal: true },
            ]);

            expect(await getContributorsForResources('permit-1')).toEqual([
                {
                    label: 'Applicant, Amy (Proponent)',
                    value: 'c-1',
                    isInternal: false,
                },
                { label: 'Staff, Sam', value: 'c-2', isInternal: true },
            ]);
        });
    });

    describe('patchProcessRequirement', () => {
        it('PATCHes the aliased data under an aliased_data envelope', async () => {
            apiFetch.mockResolvedValue(okResponse(null));
            const aliasedData = { requirement_data: {} };

            await patchProcessRequirement('req-1', aliasedData as never);

            expect(apiFetch).toHaveBeenCalledWith(
                '/bcap/api/process_requirement/req-1',
                { method: 'PATCH', body: { aliased_data: aliasedData } },
            );
        });
    });

    describe('fetchRequirementDetails', () => {
        it('reads them all in one call on the graph route, not the generic one', async () => {
            // The generic resource route answers to the graph policy, which has
            // nothing for an applicant; this one lets their permit decide.
            apiFetchJson.mockResolvedValue({
                results: [
                    { resourceinstanceid: 'req-1' },
                    { resourceinstanceid: 'req-2' },
                ],
            });

            const result = await fetchRequirementDetails(['req-1', 'req-2']);

            expect(apiFetchJson).toHaveBeenCalledTimes(1);
            expect(apiFetchJson).toHaveBeenCalledWith(
                '/bcap/api/process_requirement?resource_ids=req-1,req-2',
            );
            expect(result).toEqual([
                { resourceinstanceid: 'req-1' },
                { resourceinstanceid: 'req-2' },
            ]);
        });

        // Without ids the route would list every requirement.
        it('asks for nothing when given no ids', async () => {
            expect(await fetchRequirementDetails([])).toEqual([]);
            expect(apiFetchJson).not.toHaveBeenCalled();
        });
        it('throws when a requirement fails to load, for the page to report inline', async () => {
            apiFetchJson.mockRejectedValue(new Error('403'));

            await expect(fetchRequirementDetails(['req-1'])).rejects.toThrow(
                '403',
            );
        });
    });

    describe('fetchMyProjects', () => {
        it('returns the page results', async () => {
            apiFetchJson.mockResolvedValue({ results: [{ id: 'proj-1' }] });
            const result = await fetchMyProjects();
            expect(apiFetchJson).toHaveBeenCalledWith(
                `/bcap/api/dashboard/external?status=${dashboardScope.FILINGS_CREATED_BY_ME}`,
            );
            expect(result).toEqual([{ id: 'proj-1' }]);
        });

        it('returns empty array when the page carries no results', async () => {
            apiFetchJson.mockResolvedValue({ count: 0 });
            expect(await fetchMyProjects()).toEqual([]);
        });

        it('throws on error, for the page to report inline', async () => {
            apiFetchJson.mockRejectedValue(new Error('Forbidden'));
            await expect(fetchMyProjects()).rejects.toThrow('Forbidden');
        });
    });

    describe('deleteDraft', () => {
        it('DELETEs the draft for its graph', async () => {
            apiFetch.mockResolvedValue(okResponse(undefined));

            await deleteDraft('document_submission', 'draft-9');

            expect(apiFetch).toHaveBeenCalledWith(
                '/bcap/api/workflow_draft/document_submission/draft-9',
                { method: 'DELETE' },
            );
        });
    });

    describe('submitModule', () => {
        it('POSTs the module host then DELETEs its draft', async () => {
            const finalResource = { resourceinstanceid: 'inv-1' };
            apiFetchJson.mockResolvedValue(finalResource);
            apiFetch.mockResolvedValue(okResponse(undefined));

            const result = await submitModule(
                'permit-1',
                'draft-7',
                GraphSlug.DocumentSubmission,
                { a: 1 } as never,
            );

            expect(apiFetchJson).toHaveBeenCalledWith(
                '/bcap/api/permit_application/permit-1/process_requirement/document_submission',
                {
                    method: 'POST',
                    body: { aliased_data: { a: 1 } },
                },
            );
            expect(apiFetch).toHaveBeenCalledWith(
                '/bcap/api/workflow_draft/document_submission/draft-7',
                { method: 'DELETE' },
            );
            expect(result).toEqual(finalResource);
        });

        it('skips the draft delete for a staff quick-add (no draft id)', async () => {
            apiFetchJson.mockResolvedValue({ resourceinstanceid: 'inv-1' });

            await submitModule(
                'permit-1',
                undefined,
                GraphSlug.DocumentSubmission,
                {
                    a: 1,
                } as never,
            );

            expect(apiFetchJson).toHaveBeenCalledOnce();
            expect(apiFetch).not.toHaveBeenCalled();
        });

        it('re-throws when the POST fails, for the page to report inline', async () => {
            const failure = new Error('POST document_submission failed');
            apiFetchJson.mockRejectedValue(failure);

            await expect(
                submitModule(
                    'permit-1',
                    'draft-7',
                    GraphSlug.DocumentSubmission,
                    {} as never,
                ),
            ).rejects.toThrow('POST document_submission failed');
            // The draft is only deleted once the module has landed.
            expect(apiFetch).not.toHaveBeenCalled();
        });
    });

    describe('submitApplication', () => {
        it('POSTs the final resource and DELETEs the draft on success', async () => {
            const finalResource = { resourceinstanceid: 'final-123' };
            const payload = { test: 'data' };

            apiFetchJson.mockResolvedValue(finalResource);
            apiFetch.mockResolvedValue(okResponse(undefined));

            const result = await submitApplication('draft-123', payload);

            expect(apiFetchJson).toHaveBeenCalledWith(
                '/bcap/api/permit_application',
                {
                    method: 'POST',
                    body: {
                        draft_id: 'draft-123',
                        aliased_data: {
                            test: 'data',
                            application_identification: {
                                aliased_data: {
                                    application_id: {
                                        node_value: {
                                            en: {
                                                value: 'DUMMY-APP-0000',
                                                direction: 'ltr',
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            );

            expect(apiFetch).toHaveBeenCalledWith(
                '/bcap/api/workflow_draft/permit_application/draft-123',
                { method: 'DELETE' },
            );

            expect(result).toEqual(finalResource);
        });

        it('re-throws when a request fails, for the page to report inline', async () => {
            apiFetchJson.mockRejectedValue(
                new Error('POST .../create failed (400)'),
            );

            await expect(submitApplication('draft-123', {})).rejects.toThrow(
                'POST .../create failed (400)',
            );
            // The draft survives a failed submission.
            expect(apiFetch).not.toHaveBeenCalled();
        });
    });

    describe('getThreadsForResources', () => {
        const on = (resourceId: string) => ({
            resource_context: { node_value: [{ resourceId }] },
        });
        const root = (
            id: string,
            subject: string,
            extra: Record<string, unknown> = {},
        ) => ({
            resourceinstanceid: id,
            aliased_data: {
                message_content: {
                    aliased_data: {
                        ...on('res-1'),
                        message_subject: { display_value: subject },
                        message_author: { display_value: 'Jane Doe' },
                        ...extra,
                    },
                },
            },
        });
        const threadsOn = async (...roots: object[]) => {
            apiFetchJson.mockResolvedValue(roots);
            return (await getThreadsForResources(['res-1'])).get('res-1')!;
        };

        it('lists several resources in one request, grouped by resource', async () => {
            apiFetchJson.mockResolvedValue([
                root('t1', 'A', on('r-1')),
                root('t2', 'B', on('r-2')),
            ]);

            const byResource = await getThreadsForResources([
                'r-1',
                'r-2',
                'r-3',
            ]);

            expect(apiFetchJson).toHaveBeenCalledWith(
                '/bcap/api/bcap_message/threads?resource_ids=r-1&resource_ids=r-2&resource_ids=r-3&archived=false',
            );
            expect(byResource.get('r-1')?.map((t) => t.id)).toEqual(['t1']);
            expect(byResource.get('r-2')?.map((t) => t.id)).toEqual(['t2']);
            // Asked for but threadless: empty rather than missing.
            expect(byResource.get('r-3')).toEqual([]);
        });

        it('builds thread stubs from roots without fetching messages', async () => {
            const threads = await threadsOn(root('t1', 'A question'));

            expect(threads).toEqual([
                {
                    id: 't1',
                    topic: 'A question',
                    startedBy: 'Jane Doe',
                    lastMessageDate: '',
                    isResolved: false,
                    onSide: false,
                    needsAction: false,
                    resolvedBy: '',
                    resolvedDate: '',
                    isInternal: false,
                    to: '',
                },
            ]);
        });

        it("dates a thread by the root's latest message", async () => {
            const [thread] = await threadsOn(
                root('t1', 'A question', {
                    thread_last_message_date: {
                        node_value: '2026-03-05 12:00:00+00:00',
                    },
                }),
            );

            expect(thread.lastMessageDate).toBe('2026-03-05 12:00:00+00:00');
        });

        it.each(['author', 'recipient', ''])(
            'names the original recipient to a %s viewer',
            async (viewer_side) => {
                const [thread] = await threadsOn({
                    ...root('t1', 'A question', {
                        recipient: { display_value: 'Acme Corp' },
                    }),
                    viewer_side,
                });

                expect(thread.to).toBe('Acme Corp');
            },
        );

        // The author side resolved, the recipient side has not: each viewer
        // sees their own side's.
        const resolvedByAuthor = (viewerSide: string) => ({
            ...root('t1', 'Closed', {
                thread_author_resolved_date: {
                    node_value: '2026-02-01 12:00:00+00:00',
                },
                thread_author_resolved_by: { display_value: 'Sam Staff' },
                is_internal: { node_value: true },
            }),
            viewer_side: viewerSide,
        });

        it('shows the recipient their own side, still open', async () => {
            const [thread] = await threadsOn(
                resolvedByAuthor(ThreadSide.Recipient),
            );

            expect(thread).toMatchObject({
                onSide: true,
                isResolved: false,
                resolvedBy: '',
            });
        });

        it('leaves a viewer on neither side nothing to resolve', async () => {
            const [thread] = await threadsOn(resolvedByAuthor(''));

            expect(thread).toMatchObject({ onSide: false, isResolved: false });
        });

        it("reads the viewer's side's resolution and the internal flag", async () => {
            const [thread] = await threadsOn(
                resolvedByAuthor(ThreadSide.Author),
            );

            expect(thread).toMatchObject({
                isResolved: true,
                resolvedBy: 'Sam Staff',
                resolvedDate: '2026-02-01 12:00:00+00:00',
                isInternal: true,
            });
        });

        // The server decides what awaits the viewer, so a thread they started
        // and nobody has answered is open but not flagged.
        it.each([true, false])(
            'takes needsAction from the server (%s)',
            async (awaits) => {
                const [thread] = await threadsOn({
                    ...root('t1', 'Started'),
                    viewer_side: ThreadSide.Author,
                    viewer_needs_action: awaits,
                });

                expect(thread).toMatchObject({
                    isResolved: false,
                    needsAction: awaits,
                });
            },
        );

        it('requests the archived list when asked', async () => {
            apiFetchJson.mockResolvedValue([]);

            await getThreadsForResources(['res-1'], true);

            expect(apiFetchJson).toHaveBeenCalledWith(
                '/bcap/api/bcap_message/threads?resource_ids=res-1&archived=true',
            );
        });

        it('treats a root without those nodes as open and shared', async () => {
            const [thread] = await threadsOn({
                resourceinstanceid: 't2',
                aliased_data: {
                    message_content: { aliased_data: on('res-1') },
                },
            });

            expect(thread.isResolved).toBe(false);
            expect(thread.isInternal).toBe(false);
            expect(thread.topic).toBe('General Question');
        });
    });

    describe('getSubmissionModulesUnresolvedCounts', () => {
        it('reads the per-module unresolved counts', async () => {
            const rows = [{ module_id: 'mod-a', unresolved_count: 2 }];
            apiFetchJson.mockResolvedValue(rows);

            await expect(
                getSubmissionModulesUnresolvedCounts('sub-1'),
            ).resolves.toEqual(rows);
            expect(apiFetchJson).toHaveBeenCalledWith(
                '/bcap/api/bcap_message/submission/sub-1/unresolved-by-module',
            );
        });
    });

    describe('getMessagesForThread', () => {
        const message = (
            id: string,
            author: string,
            text: string,
            date: string,
            authorIsStaff = false,
        ) => ({
            resourceinstanceid: id,
            author_is_staff: authorIsStaff,
            aliased_data: {
                message_content: {
                    aliased_data: {
                        message_author: { display_value: author },
                        message_content: {
                            node_value: { en: { value: text } },
                        },
                        message_creation_date: { node_value: date },
                    },
                },
            },
        });

        it('returns the latest page oldest-first', async () => {
            apiFetchJson.mockResolvedValue({
                results: [
                    message('m2', 'Sam', 'Later', '2026-01-02T00:00:00Z', true),
                    message('m1', 'Amy', 'Earlier', '2026-01-01T00:00:00Z'),
                ],
                count: 2,
            });

            const { messages, hasMore } = await getMessagesForThread('t1');

            expect(apiFetchJson).toHaveBeenCalledWith(
                '/bcap/api/bcap_message/thread/t1?limit=50&offset=0',
            );
            expect(hasMore).toBe(false);
            expect(messages.map((m) => m.id)).toEqual(['m1', 'm2']);
            expect(messages[0]).toMatchObject({
                author: 'Amy',
                text: 'Earlier',
            });
            expect(messages[0].authorIsStaff).toBe(false);
            expect(messages[1]).toMatchObject({
                author: 'Sam',
                authorIsStaff: true,
                text: 'Later',
            });
        });

        it('asks for the page before and says whether more remain', async () => {
            apiFetchJson.mockResolvedValue({
                results: [message('m1', 'Amy', 'hi', '2026-01-01T00:00:00Z')],
                count: 120,
            });

            const { hasMore } = await getMessagesForThread('t1', 50);

            expect(apiFetchJson).toHaveBeenCalledWith(
                '/bcap/api/bcap_message/thread/t1?limit=50&offset=50',
            );
            expect(hasMore).toBe(true);
        });
    });

    it('files a reply under its thread, inside the message content', async () => {
        apiFetchJson.mockResolvedValue({});

        await createBcapMessage({
            messageText: 'hi',
            recipientId: '',
            resourceId: 'res-1',
            threadId: 't1',
        });

        expect(apiFetchJson).toHaveBeenCalledWith('/bcap/api/bcap_message', {
            method: 'POST',
            body: {
                aliased_data: {
                    message_content: {
                        aliased_data: expect.objectContaining({
                            thread: { node_value: [{ resourceId: 't1' }] },
                        }),
                    },
                },
            },
        });
    });

    it('PATCHes the thread change onto the message', async () => {
        apiFetch.mockResolvedValue(okResponse({}));

        await patchThread('m1', { resolved: false });

        expect(apiFetch).toHaveBeenCalledWith('/bcap/api/bcap_message/m1', {
            method: 'PATCH',
            body: { resolved: false },
        });
    });

    describe('clearReferencesCertificationDraft', () => {
        const rcDraft = (aliasedData?: Record<string, unknown>) => ({
            id: 'draft-rc-1',
            section: 'references_certification',
            data: {
                references_certification: {
                    aliased_data: aliasedData ?? {
                        archaeologist_certification_name: 'Alice',
                        archaeologist_certification_date: '2026-01-01',
                        proponent_certification_name: 'Bob',
                        proponent_certification_date: '2026-01-02',
                        proponent_certification_affiliation: 'Acme',
                    },
                },
            },
        });

        const session = (drafts: object[]) => ({ drafts });

        it('silently returns when the session fetch fails', async () => {
            apiFetchJson.mockRejectedValue(new Error('403'));
            await expect(
                clearReferencesCertificationDraft('session-1'),
            ).resolves.toBeUndefined();
            expect(apiFetch).not.toHaveBeenCalled();
        });

        it('does nothing when no references_certification draft exists', async () => {
            apiFetchJson.mockResolvedValue(
                session([
                    { id: 'draft-other', section: 'site_recording', data: {} },
                ]),
            );
            await clearReferencesCertificationDraft('session-1');
            expect(apiFetch).not.toHaveBeenCalled();
        });

        it('nulls out the five certification fields and PATCHes the draft', async () => {
            apiFetchJson.mockResolvedValue(session([rcDraft()]));
            apiFetch.mockResolvedValue(okResponse(undefined));

            await clearReferencesCertificationDraft('session-1');

            expect(apiFetchJson).toHaveBeenCalledWith(
                '/bcap/api/workflow_session/hca_permit_application/session-1',
            );
            expect(apiFetch).toHaveBeenCalledOnce();
            const [url, opts] = apiFetch.mock.calls[0];
            expect(url).toBe(
                '/bcap/api/workflow_draft/hca_permit_application/draft-rc-1',
            );
            expect(opts.method).toBe('PATCH');
            const patchedData =
                opts.body.data.references_certification.aliased_data;
            expect(patchedData.archaeologist_certification_name).toBeNull();
            expect(patchedData.archaeologist_certification_date).toBeNull();
            expect(patchedData.proponent_certification_name).toBeNull();
            expect(patchedData.proponent_certification_date).toBeNull();
            expect(patchedData.proponent_certification_affiliation).toBeNull();
        });

        it('does nothing when the draft has no aliased_data to clear', async () => {
            apiFetchJson.mockResolvedValue(
                session([
                    {
                        id: 'draft-rc-1',
                        section: 'references_certification',
                        data: { references_certification: {} },
                    },
                ]),
            );
            apiFetch.mockResolvedValue(okResponse(undefined));

            await clearReferencesCertificationDraft('session-1');

            // saveDraftFieldToBackend is still called — there is a draft to PATCH,
            // the fields just happen to already be absent.
            expect(apiFetch).toHaveBeenCalledOnce();
        });
    });
});
