<script setup lang="ts">
const isValid = () => true;
defineExpose({ isValid });
</script>

<template>
    <h2 class="bc-step-heading">Ancestral Remains</h2>
    <p class="bc-step-lede">
        Describe how ancestral remains will be handled if encountered during the
        permitted work.
    </p>

    <div class="bc-callout">
        <i class="fa-solid fa-circle-info bc-callout-icon"></i>
        <div>
            <p class="bc-callout-title">What you will need</p>
            <ul>
                <li>
                    Appendix A: Supplemental Information, to confirm alignment
                    with the ancestral remains protocol.
                </li>
                <li>
                    Any alternate management approach if the standard protocol
                    will not be followed.
                </li>
            </ul>
        </div>
    </div>

    <h2 class="bc-step-heading">Section Overview</h2>

    <ol class="bc-numbered-list">
        <li>
            <strong>Ancestral Remains</strong>
            — Confirm protocol alignment and provide management details if an
            alternate approach is proposed.
        </li>
    </ol>
</template>

<style>
li {
    color: unset;
    font-size: unset;
}
</style>
