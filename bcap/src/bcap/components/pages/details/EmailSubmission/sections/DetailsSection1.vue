<script setup lang="ts">
import { computed } from 'vue';
import DetailsSection from '@/bcap/components/DetailsSection/DetailsSection.vue';
import EmptyState from '@/bcap/components/EmptyState.vue';
import type { EmailSubmission } from '@/bcap/client/types.gen.ts';

type AttachmentTile = NonNullable<
    NonNullable<EmailSubmission['aliased_data']>['email_attachment']
>[number];

const props = withDefaults(
    defineProps<{
        data: EmailSubmission | undefined;
        forceCollapsed?: boolean;
        loading?: boolean;
    }>(),
    {
        forceCollapsed: undefined,
        loading: false,
    },
);

const meta = computed(
    () => props.data?.aliased_data?.email_metadata?.aliased_data,
);

const attachments = computed(
    () => props.data?.aliased_data?.email_attachment ?? [],
);

const plainAttachments = computed(() =>
    attachments.value.filter(
        (a) => !a.aliased_data?.is_site_update_form?.node_value,
    ),
);

const formAttachments = computed(() =>
    attachments.value.filter(
        (a) => !!a.aliased_data?.is_site_update_form?.node_value,
    ),
);

const recipients = computed(() => meta.value?.email_recipient ?? []);

/** Convert a snake_case or camelCase key to a readable "Title Case" label. */
const toLabel = (key: string): string =>
    key
        .replace(/_/g, ' ')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * Parse the extracted_data JSON string from an attachment. Returns a plain
 * object on success, or null when the value is absent or unparseable.
 */
const parseExtractedData = (
    raw: string | null | undefined,
): Record<string, unknown> | null => {
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
        return null;
    }
};

/** Filename for an attachment tile, or a fallback label. */
const attachmentName = (attachment: AttachmentTile): string => {
    const files = attachment.aliased_data?.email_attachment?.node_value;
    return files?.[0]?.name ?? 'Attachment';
};

/** Render a scalar or simple-object leaf value as a display string. */
const renderValue = (value: unknown): string => {
    if (value === null || value === undefined || value === '') return '';
    if (typeof value === 'object') {
        return Object.entries(value as Record<string, unknown>)
            .filter(([, v]) => v !== null && v !== '')
            .map(([k, v]) => `${toLabel(k)}: ${String(v)}`)
            .join(', ');
    }
    return String(value);
};

/** True when a value has any displayable content. */
const hasContent = (value: unknown): boolean => {
    if (value === null || value === undefined || value === '') return false;
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === 'object')
        return Object.values(value as Record<string, unknown>).some(
            (v) => v !== null && v !== '',
        );
    return true;
};

/**
 * Derive column headers for a table from an array of objects.
 * Uses the union of keys across all items so no column is missed.
 */
const arrayColumns = (arr: unknown[]): string[] => {
    const keys = new Set<string>();
    for (const item of arr) {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
            Object.keys(item as Record<string, unknown>).forEach((k) =>
                keys.add(k),
            );
        }
    }
    return [...keys];
};
</script>

<template>
    <DetailsSection
        section-title="1. Email Submission"
        :force-collapsed="props.forceCollapsed"
        :loading="props.loading"
        :visible="true"
    >
        <template #sectionContent>
            <!-- Email metadata -->
            <DetailsSection
                section-title="Email"
                variant="subsection"
                :visible="true"
            >
                <template #sectionContent>
                    <dl v-if="meta">
                        <template v-if="meta.email_sender?.node_value">
                            <dt>From</dt>
                            <dd>{{ meta.email_sender.node_value }}</dd>
                        </template>
                        <template v-if="recipients.length">
                            <dt>To</dt>
                            <dd>
                                {{
                                    recipients
                                        .map(
                                            (r) =>
                                                r.aliased_data?.email_recipient
                                                    ?.node_value,
                                        )
                                        .filter(Boolean)
                                        .join(', ')
                                }}
                            </dd>
                        </template>
                        <template v-if="meta.email_date?.node_value">
                            <dt>Date</dt>
                            <dd>
                                {{
                                    meta.email_date.node_value
                                        .toString()
                                        .slice(0, 10)
                                }}
                            </dd>
                        </template>
                        <template v-if="meta.email_subject?.node_value">
                            <dt>Subject</dt>
                            <dd>{{ meta.email_subject.node_value }}</dd>
                        </template>
                    </dl>
                    <EmptyState
                        v-else
                        message="No email metadata available."
                    />
                </template>
            </DetailsSection>

            <!-- Attachments -->
            <DetailsSection
                v-if="attachments.length"
                section-title="Attachments"
                variant="subsection"
                :visible="true"
            >
                <template #sectionContent>
                    <!-- Plain files: no form data, just list the name -->
                    <ul
                        v-if="plainAttachments.length"
                        class="file-list"
                    >
                        <li
                            v-for="attachment in plainAttachments"
                            :key="attachment.tileid ?? undefined"
                        >
                            <i class="pi pi-file"></i>
                            {{ attachmentName(attachment) }}
                        </li>
                    </ul>

                    <!-- Form files: filename row + collapsible extracted data -->
                    <div
                        v-for="attachment in formAttachments"
                        :key="attachment.tileid ?? undefined"
                        class="form-attachment"
                    >
                        <div class="form-attachment-header">
                            <i class="pi pi-file"></i>
                            <span class="form-attachment-name">
                                {{ attachmentName(attachment) }}
                            </span>
                            <span class="update-form-badge">
                                Site Update Form
                            </span>
                        </div>

                        <div class="form-attachment-data">
                            <DetailsSection
                                section-title="Extracted Data"
                                variant="subsection"
                                :visible="false"
                            >
                                <template #sectionContent>
                                    <div
                                        v-if="
                                            parseExtractedData(
                                                attachment.aliased_data
                                                    ?.extracted_data
                                                    ?.node_value,
                                            )
                                        "
                                        class="extracted-data"
                                    >
                                        <template
                                            v-for="(
                                                sectionValue, sectionKey
                                            ) in parseExtractedData(
                                                attachment.aliased_data
                                                    ?.extracted_data
                                                    ?.node_value,
                                            )"
                                            :key="sectionKey"
                                        >
                                            <template
                                                v-if="hasContent(sectionValue)"
                                            >
                                                <h4
                                                    class="extracted-section-title"
                                                >
                                                    {{
                                                        toLabel(
                                                            String(sectionKey),
                                                        )
                                                    }}
                                                </h4>
                                                <!-- Object section: key/value grid -->
                                                <dl
                                                    v-if="
                                                        sectionValue &&
                                                        typeof sectionValue ===
                                                            'object' &&
                                                        !Array.isArray(
                                                            sectionValue,
                                                        )
                                                    "
                                                    class="extracted-dl"
                                                >
                                                    <template
                                                        v-for="(
                                                            fieldValue, fieldKey
                                                        ) in sectionValue as Record<
                                                            string,
                                                            unknown
                                                        >"
                                                        :key="fieldKey"
                                                    >
                                                        <template
                                                            v-if="
                                                                hasContent(
                                                                    fieldValue,
                                                                )
                                                            "
                                                        >
                                                            <dt>
                                                                {{
                                                                    toLabel(
                                                                        String(
                                                                            fieldKey,
                                                                        ),
                                                                    )
                                                                }}
                                                            </dt>
                                                            <dd>
                                                                {{
                                                                    renderValue(
                                                                        fieldValue,
                                                                    )
                                                                }}
                                                            </dd>
                                                        </template>
                                                    </template>
                                                </dl>
                                                <!-- Array section: tabular display -->
                                                <div
                                                    v-else-if="
                                                        Array.isArray(
                                                            sectionValue,
                                                        )
                                                    "
                                                    class="table-wrapper"
                                                >
                                                    <table class="data-table">
                                                        <thead>
                                                            <tr>
                                                                <th
                                                                    v-for="col in arrayColumns(
                                                                        sectionValue as unknown[],
                                                                    )"
                                                                    :key="col"
                                                                >
                                                                    {{
                                                                        toLabel(
                                                                            col,
                                                                        )
                                                                    }}
                                                                </th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            <tr
                                                                v-for="(
                                                                    item, idx
                                                                ) in sectionValue as unknown[]"
                                                                :key="idx"
                                                            >
                                                                <td
                                                                    v-for="col in arrayColumns(
                                                                        sectionValue as unknown[],
                                                                    )"
                                                                    :key="col"
                                                                >
                                                                    {{
                                                                        item &&
                                                                        typeof item ===
                                                                            'object'
                                                                            ? String(
                                                                                  (
                                                                                      item as Record<
                                                                                          string,
                                                                                          unknown
                                                                                      >
                                                                                  )[
                                                                                      col
                                                                                  ] ??
                                                                                      '',
                                                                              )
                                                                            : String(
                                                                                  item,
                                                                              )
                                                                    }}
                                                                </td>
                                                            </tr>
                                                        </tbody>
                                                    </table>
                                                </div>
                                                <!-- Scalar section -->
                                                <p
                                                    v-else
                                                    class="extracted-scalar"
                                                >
                                                    {{ String(sectionValue) }}
                                                </p>
                                            </template>
                                        </template>
                                    </div>
                                    <EmptyState
                                        v-else
                                        message="No extracted data available for this attachment."
                                    />
                                </template>
                            </DetailsSection>
                        </div>
                    </div>
                </template>
            </DetailsSection>

            <EmptyState
                v-if="!attachments.length"
                message="No attachments found."
            />
        </template>
    </DetailsSection>
</template>

<style scoped>
dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 0.25rem 1.5rem;
    padding-bottom: 0.5rem;
}

dt {
    font-weight: 600;
    color: #495057;
}

dd {
    margin: 0;
    word-break: break-word;
    white-space: pre-line;
}

/* Plain file list */
.file-list {
    list-style: none;
    margin: 0 0 0.75rem;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
}

.file-list li {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    color: #495057;
}

/* Form attachment: filename row + indented data block */
.form-attachment {
    margin-bottom: 0.75rem;
}

.form-attachment-header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.4rem;
}

.form-attachment-name {
    font-weight: 500;
}

.update-form-badge {
    display: inline-block;
    background: #e3f2fd;
    color: #1565c0;
    border-radius: 4px;
    padding: 0.15rem 0.6rem;
    font-size: 0.8rem;
    font-weight: 600;
}

/* Indent the extracted data under its file row with a left accent bar */
.form-attachment-data {
    margin-left: 1.4rem;
    padding-left: 1rem;
    border-left: 3px solid #dee2e6;
}

.extracted-data {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 0.5rem 0;
}

.extracted-section-title {
    font-size: 0.85rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #6c757d;
    margin: 0.5rem 0 0.25rem;
    border-bottom: 1px solid #dee2e6;
    padding-bottom: 0.2rem;
}

.extracted-dl {
    padding-bottom: 0;
}

.extracted-scalar {
    margin: 0;
    padding: 0.25rem 0;
}
</style>
