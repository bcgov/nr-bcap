<script setup lang="ts">
const isValid = () => true;
defineExpose({ isValid });
</script>

<template>
    <h2 class="bc-step-heading">Archaeologist Certification</h2>
    <p class="bc-step-lede">
        Review the complete permit application and certify that the information
        is accurate and complete.
    </p>

    <div class="bc-callout">
        <i class="fa-solid fa-circle-info bc-callout-icon"></i>
        <div>
            <p class="bc-callout-title">What you will need</p>
            <ul>
                <li>
                    Sufficient time to review all sections of the permit
                    application before certifying.
                </li>
                <li>
                    Your certification will be recorded with your name and
                    today's date, drawn from your account profile.
                </li>
            </ul>
        </div>
    </div>

    <h2 class="bc-step-heading">Section Overview</h2>

    <ol class="bc-numbered-list">
        <li>
            <strong>Certification Statement</strong>
            — Review the application summary and certify as the responsible
            archaeologist.
        </li>
    </ol>
</template>

<style>
li {
    color: unset;
    font-size: unset;
}
</style>
