/**
 * Shared workflow labels and time formatting for document modules.
 */
window.WorkflowUI = (() => {
    const pendingStatuses = Object.freeze(["pending", "assigned", "in_progress"]);

    function dateText(value) {
        return value
            ? new Date(value).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })
            : "—";
    }

    function labelText(value) {
        const key = String(value || "").toLowerCase();
        const labels = {
            in_progress: "In Progress",
            active: "In Progress",
            pending: "Pending",
            completed: "Completed",
            rejected: "Rejected",
            obsolete: "Obsolete",
            validation: "Validation",
            approval: "Approval",
            released: "Released",
            draft: "Draft",
            task_created: "Task created",
            task_completed: "Task completed",
            task_rejected: "Task rejected",
            workflow_started: "Workflow submitted",
            workflow_completed: "Workflow released",
            workflow_rejected: "Workflow rejected",
            sop_returned_to_draft: "Returned to Draft",
            workflow_cancelled: "Workflow cancelled",
            sop_status_changed: "SOP status changed"
        };
        return labels[key] || String(value || "")
            .replaceAll("_", " ")
            .replaceAll("-", " ")
            .replace(/\b\w/g, char => char.toUpperCase());
    }

    function dateDuration(start, end) {
        if (!start) return "—";
        const ms = Math.max(0, new Date(end || Date.now()) - new Date(start));
        const days = Math.floor(ms / 86400000);
        const hours = Math.floor(ms % 86400000 / 3600000);
        const minutes = Math.floor(ms % 3600000 / 60000);
        return days ? days + "d " + hours + "h" :
            hours ? hours + "h " + minutes + "m" :
            minutes + "m";
    }

    return Object.freeze({ dateText, labelText, dateDuration, pendingStatuses });
})();
