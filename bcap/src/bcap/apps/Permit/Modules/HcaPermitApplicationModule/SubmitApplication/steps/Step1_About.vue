<script setup lang="ts">
const isValid = () => true;
defineExpose({ isValid });
</script>

<template>
    <h2 class="bc-step-heading">Submit Permit Application</h2>
    <p class="bc-step-lede">
        All completed sections will be assembled and submitted to the Branch for
        review. Make sure both certifications are complete before proceeding.
    </p>

    <div class="bc-callout">
        <i class="fa-solid fa-circle-info bc-callout-icon"></i>
        <div>
            <p class="bc-callout-title">What you will need</p>
            <ul>
                <li>All application sections complete and reviewed.</li>
                <li>
                    Both the archaeologist and proponent certifications
                    complete.
                </li>
            </ul>
        </div>
    </div>

    <h2 class="bc-step-heading">Section Overview</h2>

    <ol class="bc-numbered-list">
        <li>
            <strong>Submission Confirmation</strong>
            — Review the application section summary and confirm you are ready
            to submit.
        </li>
    </ol>
</template>

<style>
li {
    color: unset;
    font-size: unset;
}
</style>
