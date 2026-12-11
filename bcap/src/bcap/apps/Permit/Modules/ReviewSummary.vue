<script setup lang="ts">
import GenericWidget from '@/arches_vue_components/generics/GenericWidget/GenericWidget.vue';
import { useMapFrameAutoCentre } from '@/bcgov_arches_common/composables/useMapFrameAutoCentre.ts';
import { VIEW } from '@/arches_vue_components/widgets/constants.ts';
import type {
    AliasedNodeData,
    CardXNodeXWidgetData,
} from '@/arches_vue_components/types.ts';
import type { GeojsonFeatureCollectionAliasedNodeData } from '@/bcap/client/types.gen.ts';

type FieldBase = {
    label: string;
    nodeAlias?: string;
    graphSlug?: string;
};

export type ReviewField =
    | (FieldBase & {
          type: 'map';
          value?: GeojsonFeatureCollectionAliasedNodeData | null;
      })
    | (FieldBase & {
          type: 'table';
          columns: { field: string; header: string }[];
          rows: Record<string, unknown>[];
      })
    | (FieldBase & { type?: 'text' | 'html'; value?: unknown });

defineProps<{
    fields: ReviewField[];
}>();

useMapFrameAutoCentre('mapBoxes');

const mapOverrides = {
    widget: {
        widgetid: '',
        component:
            'bcgov_arches_common/widgets/MapDropZoneWidget/MapDropZoneWidget.vue',
    },
} satisfies Partial<CardXNodeXWidgetData>;

const hasValue = (val: unknown): boolean => {
    if (val === null || val === undefined) return false;
    if (typeof val === 'string' && val.trim() === '') return false;
    if (typeof val === 'object') {
        if (Array.isArray(val) && val.length === 0) return false;
        if (
            !Array.isArray(val) &&
            Object.keys(val as Record<string, unknown>).length === 0
        ) {
            return false;
        }
    }

    return true;
};
const hasGeometry = (
    val: GeojsonFeatureCollectionAliasedNodeData | null | undefined,
): boolean => !!val?.node_value?.features?.length;

const isRow = (field: ReviewField): boolean =>
    field.type === 'map' || field.type === 'table' || hasValue(field.value);
</script>

<template>
    <div class="div-grid-cols">
        <template
            v-for="(field, index) in fields"
            :key="index"
        >
            <template v-if="isRow(field)">
                <dt :class="{ 'full-span': field.type === 'table' }">
                    {{ field.label }}
                </dt>

                <dd v-if="field.type === 'map'">
                    <div
                        v-if="hasGeometry(field.value)"
                        ref="mapBoxes"
                        class="centered-map"
                    >
                        <GenericWidget
                            :mode="VIEW"
                            :should-show-label="false"
                            :aliased-node-data="field.value as AliasedNodeData"
                            :card-x-node-x-widget-data-overrides="mapOverrides"
                            :graph-slug="
                                field.graphSlug || 'permit_application'
                            "
                            :node-alias="field.nodeAlias || 'project_boundary'"
                        />
                    </div>
                    <template v-else>No geometry has been uploaded</template>
                </dd>
                <dd
                    v-else-if="field.type === 'table'"
                    class="full-span"
                >
                    <div class="table-scroll">
                        <table class="review-table">
                            <thead>
                                <tr>
                                    <th
                                        v-for="col in field.columns"
                                        :key="col.field"
                                    >
                                        {{ col.header }}
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr
                                    v-for="(row, ri) in field.rows"
                                    :key="ri"
                                >
                                    <td
                                        v-for="col in field.columns"
                                        :key="col.field"
                                    >
                                        {{ row[col.field] }}
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </dd>
                <dd
                    v-else-if="field.type === 'html'"
                    v-html="String(field.value)"
                />
                <dd v-else>
                    {{ field.value }}
                </dd>
            </template>
        </template>
    </div>
</template>

<style scoped>
.div-grid-cols {
    display: grid;
    grid-template-columns: 210px 1fr;
    gap: 1.3rem 1rem;
    /* Label and value share the row's height, so the dividers the pages draw
       under each cell line up even beside a tall map. */
    align-items: stretch;
    font-size: 13px;
    line-height: 1.5;
}

.div-grid-cols dt {
    font-weight: 600;
    color: #000000;
}

.div-grid-cols dd {
    color: #000000;
    margin: 0;
}

/* Drag the corner to resize; the widget sizes off these vars, so they follow
   the box instead of its 750x500 defaults. */
.centered-map {
    resize: both;
    overflow: hidden;
    width: 100%;
    max-width: 100%;
    height: 20rem;
    min-height: 10rem;
    --map-width: 100%;
    --map-max-width: 100%;
    --map-max-height: 100%;
}

/* The widget's map div only carries a min-height, so it ignored the box being
   dragged; the observer above feeds it the box's pixels instead. */
.centered-map :deep(.map-wrap),
.centered-map :deep(.map) {
    height: 100%;
}

/* The map fills the box, so the readout rides over its bottom edge and the
   maplibre controls step up to clear it. */
.centered-map :deep(.map-wrap) {
    position: relative;
}

/* Table fields span both grid columns: label on its own row, table beneath. */
.div-grid-cols dt.full-span,
.div-grid-cols dd.full-span {
    grid-column: 1 / -1;
}

.div-grid-cols dt.full-span {
    padding-bottom: 0;
}

.table-scroll {
    max-height: 20rem;
    overflow-y: auto;
}

@media print {
    .table-scroll {
        max-height: none;
        overflow: visible;
    }
}

.review-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
}

.review-table th,
.review-table td {
    text-align: left;
    padding: 0.4rem 0.6rem;
    border: 1px solid #e5e7eb;
}

.review-table thead th {
    background: #f8fafc;
    font-weight: 600;
    color: #374151;
}

.centered-map :deep(.map-wrap > .panel) {
    position: absolute;
    inset: auto 0 0 0;
    z-index: 2;
    padding: 0.3rem 0.5rem 0.5rem;
    background-color: rgba(255, 255, 255, 0.85);
    font-size: 12px;
    line-height: 1.4;
}

.centered-map :deep(.maplibregl-ctrl-bottom-left),
.centered-map :deep(.maplibregl-ctrl-bottom-right) {
    bottom: 3.8rem;
}
</style>
