<script setup lang="ts">
const isValid = () => true;
defineExpose({ isValid });
</script>

<template>
    <h2 class="bc-step-heading">Collection of Materials &amp; Sampling</h2>
    <p class="bc-step-lede">
        Describe the approach to collecting, sampling, and analyzing
        archaeological materials recovered during the permitted work.
    </p>

    <div class="bc-callout">
        <i class="fa-solid fa-circle-info bc-callout-icon"></i>
        <div>
            <p class="bc-callout-title">What you will need</p>
            <ul>
                <li>
                    Details of the collection approach and any materials to be
                    collected.
                </li>
                <li>
                    Information on sampled material types and confirmation of
                    alignment with standard sampling methods.
                </li>
                <li>
                    Analysis plans for samples and materials, and an assessment
                    of significance and potential impacts.
                </li>
            </ul>
        </div>
    </div>

    <h2 class="bc-step-heading">Section Overview</h2>

    <ol class="bc-numbered-list">
        <li>
            <strong>Collection of Materials</strong>
            — Describe the collection approach and confirm alignment.
        </li>
        <li>
            <strong>Sampled Material</strong>
            — Identify sampled material types and confirm sampling alignment.
        </li>
        <li>
            <strong>Sample &amp; Material Analysis</strong>
            — Confirm analysis approaches for samples and materials.
        </li>
        <li>
            <strong>Significance &amp; Impacts</strong>
            — Assess the significance of materials and potential impacts.
        </li>
    </ol>
</template>

<style>
li {
    color: unset;
    font-size: unset;
}
</style>
