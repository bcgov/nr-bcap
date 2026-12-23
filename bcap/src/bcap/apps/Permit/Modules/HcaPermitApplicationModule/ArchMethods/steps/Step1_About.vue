<script setup lang="ts">
const isValid = () => true;
defineExpose({ isValid });
</script>

<template>
    <h2 class="bc-step-heading">Methods</h2>
    <p class="bc-step-lede">
        Describe the archaeological field methods to be employed during the
        permitted work.
    </p>

    <div class="bc-callout">
        <i class="fa-solid fa-circle-info bc-callout-icon"></i>
        <div>
            <p class="bc-callout-title">What you will need</p>
            <ul>
                <li>
                    Appendix A: Supplemental Information, to confirm alignment
                    with standard methods.
                </li>
                <li>
                    Details of the research design, survey coverage approach,
                    and archaeological potential assessment.
                </li>
                <li>
                    Information on any subsurface testing, machine-assisted
                    methods, or winter field methods planned.
                </li>
            </ul>
        </div>
    </div>

    <h2 class="bc-step-heading">Section Overview</h2>

    <ol class="bc-numbered-list">
        <li>
            <strong>Research Design &amp; Field Methods</strong>
            — Confirm alignment with Appendix A and describe the research
            design.
        </li>
        <li>
            <strong>Survey Coverage &amp; Archaeological Potential</strong>
            — Confirm survey coverage and archaeological potential approaches.
        </li>
        <li>
            <strong>Subsurface Testing</strong>
            — Describe subsurface testing approaches and sediment management.
        </li>
        <li>
            <strong>Machine-Assisted Methods</strong>
            — Detail any machine-assisted methods anticipated.
        </li>
        <li>
            <strong>Winter Methods</strong>
            — Describe any planned winter field methods.
        </li>
        <li>
            <strong>Other Field Methods</strong>
            — Provide any additional field method details.
        </li>
    </ol>
</template>

<style>
li {
    color: unset;
    font-size: unset;
}
</style>
