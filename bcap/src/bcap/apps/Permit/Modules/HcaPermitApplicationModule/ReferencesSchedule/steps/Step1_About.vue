<script setup lang="ts">
const isValid = () => true;
defineExpose({ isValid });
</script>

<template>
    <h2 class="bc-step-heading">References &amp; Schedule</h2>
    <p class="bc-step-lede">
        Provide the bibliographic references cited in this application and
        confirm whether the project follows the schedule of deliverables.
    </p>

    <div class="bc-callout">
        <i class="fa-solid fa-circle-info bc-callout-icon"></i>
        <div>
            <p class="bc-callout-title">What you will need</p>
            <ul>
                <li>
                    A list of all references cited in the permit application.
                </li>
                <li>
                    Confirmation of whether the project will follow the standard
                    schedule of deliverables, and if not, the proposed
                    alternative schedule.
                </li>
            </ul>
        </div>
    </div>

    <h2 class="bc-step-heading">Section Overview</h2>

    <ol class="bc-numbered-list">
        <li>
            <strong>References &amp; Schedule</strong>
            — Enter cited references and confirm the deliverables schedule.
        </li>
    </ol>
</template>

<style>
li {
    color: unset;
    font-size: unset;
}
</style>
