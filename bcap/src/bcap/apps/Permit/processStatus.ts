// Canonical process-status values as stored in the backend.
// Use these constants everywhere instead of inline strings so that renaming
// or adding a status only requires a change here.
export const ProcessStatus = {
    Future: 'Future',
    Required: 'Required',
    InProgress: 'In Progress',
    Incomplete: 'Incomplete',
    Submitted: 'Submitted',
    Completed: 'Completed',
} as const;

export type ProcessStatusValue =
    (typeof ProcessStatus)[keyof typeof ProcessStatus];
