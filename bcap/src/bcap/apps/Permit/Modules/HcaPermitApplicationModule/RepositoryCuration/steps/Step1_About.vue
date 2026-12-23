<script setup lang="ts">
const isValid = () => true;
defineExpose({ isValid });
</script>

<template>
    <h2 class="bc-step-heading">Repository &amp; Curation</h2>
    <p class="bc-step-lede">
        Identify the repository for recovered materials and confirm curation
        arrangements.
    </p>

    <div class="bc-callout">
        <i class="fa-solid fa-circle-info bc-callout-icon"></i>
        <div>
            <p class="bc-callout-title">What you will need</p>
            <ul>
                <li>
                    The name and written confirmation of the primary repository
                    that will receive recovered materials.
                </li>
                <li>
                    Details of any additional repositories required, with
                    rationale.
                </li>
                <li>
                    Confirmation that materials align with repository
                    requirements, or a description of any alternate disposition.
                </li>
            </ul>
        </div>
    </div>

    <h2 class="bc-step-heading">Section Overview</h2>

    <ol class="bc-numbered-list">
        <li>
            <strong>Repository Details</strong>
            — Identify the primary repository and confirm written confirmation.
        </li>
        <li>
            <strong>Additional Repositories</strong>
            — Note any additional repository requirements and provide rationale.
        </li>
        <li>
            <strong>Materials &amp; Disposition</strong>
            — Confirm material alignment and describe any alternate disposition.
        </li>
    </ol>
</template>

<style>
li {
    color: unset;
    font-size: unset;
}
</style>
