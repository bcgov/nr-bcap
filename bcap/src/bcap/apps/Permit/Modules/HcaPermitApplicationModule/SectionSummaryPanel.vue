<script setup lang="ts">
import { ref, onMounted } from 'vue';

const props = defineProps<{ permitId: string }>();

type SectionSummaryItem = { name: string; status: string };
const items = ref<SectionSummaryItem[]>([]);

onMounted(() => {
    if (!props.permitId) return;
    try {
        const raw = localStorage.getItem(`bcap_sections_${props.permitId}`);
        if (raw) items.value = JSON.parse(raw);
    } catch {
        // Ignore parse errors — summary is display-only.
    }
});
</script>

<template>
    <section class="section-summary-panel">
        <h3>Application section summary</h3>
        <ul
            v-if="items.length"
            class="section-summary-list"
        >
            <li
                v-for="item in items"
                :key="item.name"
                class="section-summary-item"
            >
                <span class="section-summary-name">{{ item.name }}</span>
                <span class="section-summary-status">{{ item.status }}</span>
            </li>
        </ul>
        <p
            v-else
            class="section-summary-placeholder"
        >
            Section summary will appear here once available.
        </p>
    </section>
</template>

<style scoped>
.section-summary-panel {
    max-height: 320px;
    overflow-y: auto;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    padding: 1rem;
}

.section-summary-panel h3 {
    font-size: 1rem;
    font-weight: 700;
    margin-bottom: 0.75rem;
    color: var(--bc-navy, #003366);
}

.section-summary-list {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
}

.section-summary-item {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.4rem 0.75rem;
    background: #f8fafc;
    border-radius: 4px;
    font-size: 14px;
}

.section-summary-name {
    font-weight: 600;
    color: #1f2937;
}

.section-summary-status {
    color: #64748b;
    white-space: nowrap;
}

.section-summary-placeholder {
    font-size: 14px;
    color: #94a3b8;
    font-style: italic;
    margin: 0;
}
</style>
