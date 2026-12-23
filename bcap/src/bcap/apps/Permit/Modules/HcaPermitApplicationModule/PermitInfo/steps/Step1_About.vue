<script setup lang="ts">
const isValid = () => true;
defineExpose({ isValid });
</script>

<template>
    <h2 class="bc-step-heading">Permit Info</h2>
    <p class="bc-step-lede">
        Provide contact information and an overview of the permit application.
    </p>

    <div class="bc-callout">
        <i class="fa-solid fa-circle-info bc-callout-icon"></i>
        <div>
            <p class="bc-callout-title">What you will need</p>
            <ul>
                <li>
                    The name of the archaeologist applying for the permit and
                    the proponent on whose behalf the application is made.
                </li>
                <li>
                    The permit type, proposed term, project description, and
                    deliverables due date.
                </li>
                <li>Industry sector and cultural area information.</li>
            </ul>
        </div>
    </div>

    <h2 class="bc-step-heading">Section Overview</h2>

    <ol class="bc-numbered-list">
        <li>
            <strong>Application Contacts</strong>
            — Identify the archaeologist and proponent for this permit
            application.
        </li>
        <li>
            <strong>Application Overview</strong>
            — Describe the permit type, project, and scheduling details.
        </li>
    </ol>
</template>

<style>
li {
    color: unset;
    font-size: unset;
}
</style>
