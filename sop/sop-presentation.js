/**
 * SOP-only document detail presentation.
 * Shared HTML/date/status helpers are injected from DocumentUI.
 */
window.SopPresentation = (() => {
            function render(sop, context = {}) {
        const {
            escapeHtml,
            formatDate,
            statusKey,
            statusLabel,
            renderStatusBadge,
            renderRevisionBadge,
            can
        } = context;
            const modalBody = document.querySelector("#sop-modal .sop-modal-body");
            const revisions = [...(sop.document_revisions || [])].sort((a,b) => (Number(b.revision_number) || 0) - (Number(a.revision_number) || 0));
            const releasedRevision = revisions.find(revision => String(revision.status || "").toLowerCase() === "released");
            const latestRevision = revisions[0];
            const draftCandidate = 
                latestRevision && 
                String(latestRevision.status || "").toLowerCase() === "draft" && 
                (!releasedRevision || Number(latestRevision.revision_number) > Number(releasedRevision.revision_number)) ? latestRevision 
                : null;
            const currentRevision = revisions.find(revision =>
                ["released", "obsolete"].includes(String(revision.status || "").toLowerCase())
            ) || latestRevision;
            const revisionHistoryHtml = revisions.length > 1 ? 
                `<details class="sop-revision-history">
                    <summary>
                        Revision History (${revisions.length})
                    </summary>
                    <div class="sop-revision-history-list>
                    ${revisions.map(revision => 
                        `<details class="sop-revision-history-item">
                            <summary>
                                <strong> ${renderRevisionBadge(revision.revision_code, revision.status)} </strong>
                                <span 
                                    class="status-badge 
                                    status-${statusKey(revision.status)}"> 
                                    ${escapeHtml(statusLabel(revision.status))}
                                </span>
                                <small>
                                    ${escapeHtml(formatDate(revision.released_at || revision.created_at))}
                                </small>
                            </summary>
                            <div class="sop-revision-history-details">
                                <p>
                                    <strong>
                                        Change Summary
                                    </strong>
                                </p>
                                <p>
                                    ${escapeHtml(revision.description || "No change summary recorded.")}
                                </p>
                                <p>
                                    <strong>
                                        Status: 
                                    </strong>
                                    ${renderStatusBadge(revision.status)} 
                                </p>
                                <p>
                                    <strong>
                                        Created: 
                                    </strong>
                                    ${escapeHtml(formatDate(revision.created_at))} 
                                </p>
                                ${(revision.released_at? 
                                `<p>
                                    <strong>
                                        Released: 
                                    </strong>
                                    ${escapeHtml(formatDate(revision.released_at))}
                                </p>`
                                : "")}
                            </div>
                        </details>`
                    ).join("")}
                    </div>
                </details>` 
                : "";
            const candidateHtml = draftCandidate && releasedRevision ? 
                `<section class="sop-draft-candidate">
                    <h3>
                        Revision in Progress · ${renderRevisionBadge(draftCandidate.revision_code, draftCandidate.status)}
                    </h3>
                    <p>
                        ${escapeHtml(draftCandidate.description || "No change summary recorded.")}
                    </p>
                    <p>
                        The released revision remains ${escapeHtml(releasedRevision.revision_code)} until this candidate completes the workflow.
                    </p>
                    <div class="sop-modal-actions">
    
                        <button 
                        type="button" 
                        class="secondary-button 
                        edit-draft-button" 
                        data-sop-id="${sop.id}">
                            Edit Draft
                        </button>
    
                        <button 
                        type="button" 
                        class="danger-button discard-revision-button" 
                        data-sop-id="${sop.id}" 
                        data-revision-id="${draftCandidate.id}" 
                        data-revision-code="${escapeHtml(draftCandidate.revision_code || "")}">
                            Discard Revision
                        </button>
    
                        <button 
                        type="button" 
                        class="primary-button draft-submit-button" 
                        data-sop-id="${sop.id}" 
                        data-revision-id="${draftCandidate.id}" 
                        data-sop-code="${escapeHtml(sop.sop_code || "Unassigned")}" 
                        data-revision-code="${escapeHtml(draftCandidate.revision_code||"")}">
                            Submit for Validation
                        </button>
    
                    </div>
                </section>` 
                : "";
            const initialDraftActions = 
                currentRevision && 
                String(currentRevision.status || "").toLowerCase() === "draft" && 
                !releasedRevision ? 
                `<div class="sop-modal-actions">
    
                    <button 
                    type="button" 
                    class="secondary-button edit-draft-button" 
                    data-sop-id="${sop.id}">
                        Edit Draft
                    </button>
    
                    <button 
                    type="button" 
                    class="danger-button delete-draft-button" 
                    data-sop-id="${sop.id}">
                        Delete Draft
                    </button>
    
                    <button 
                    type="button" 
                    class="primary-button draft-submit-button" 
                    data-sop-id="${sop.id}" 
                    data-revision-id="${currentRevision.id}" 
                    data-sop-code="${escapeHtml(sop.sop_code || "Unassigned")}" 
                    data-revision-code="${escapeHtml(currentRevision.revision_code || "")}">
                        Submit for Validation
                    </button>
    
                </div>` 
                : "";
    
            const obsoleteDetails = String(sop.status || "").toLowerCase() === "obsolete"
                ? `<section class="sop-draft-candidate">
                    <h3>Obsolete SOP</h3>
                    <p><strong>Reason:</strong> ${escapeHtml(sop.obsolete_reason || "No reason recorded.")}</p>
                    <p><strong>Date:</strong> ${escapeHtml(formatDate(sop.obsolete_at))}</p>
                </section>`
                : "";
            const obsoleteActions = String(sop.status || "").toLowerCase() === "released" && can("obsolete")
                ? `<div class="sop-modal-actions">
                    <button type="button" class="danger-button obsolete-sop-button" data-sop-id="${sop.id}">
                        Mark as Obsolete
                    </button>
                </div>`
                : "";
    
            modalBody.innerHTML = 
                revisionHistoryHtml +
                `<div class="sop-modal-grid">
                    <div class="sop-modal-field">
                        <span>
                            SOP Code
                        </span>
                        <strong>
                            ${escapeHtml(sop.sop_code || "Unassigned")}
                        </strong>
                    </div>
                    <div class="sop-modal-field">
                        <span>
                            Released Revision
                        </span>
                        <strong>
                            ${renderRevisionBadge(currentRevision?.revision_code,currentRevision?.status)}
                        </strong>
                    </div>
                    <div class="sop-modal-field">
                        <span>
                            Workshop
                        </span>
                        <strong>
                            ${escapeHtml(sop.workshops?.name || "")}
                        </strong>
                    </div>
                    <div class="sop-modal-field">
                        <span>
                            Process Area
                        </span>
                        <strong>
                            ${escapeHtml(sop.process_areas?.name || "")}
                        </strong>
                    </div>
                    <div class="sop-modal-field">
                        <span>
                            Model Series
                        </span>
                        <strong>
                            ${escapeHtml(sop.models?.model_series?.name || "")}
                        </strong>
                    </div>
                    <div class="sop-modal-field">
                        <span>
                            Model
                        </span>
                        <strong>
                            ${escapeHtml(sop.models?.size_model || "")}
                        </strong>
                    </div>
                    <div class="sop-modal-field">
                        <span>
                            Part Name
                        </span>
                        <strong>
                            ${escapeHtml(sop.part_names?.name || "")}
                        </strong>
                    </div>
                    <div class="sop-modal-field">
                        <span>
                            Part Number
                        </span>
                        <strong>
                            ${escapeHtml(sop.part_number || "")}
                        </strong>
                    </div>
                    <div class="sop-modal-field">
                        <span>
                            Document Name
                        </span>
                        <strong>
                            ${escapeHtml(sop.document_name || "")}
                        </strong>
                    </div>
                    <div class="sop-modal-field">
                        <span>
                            Drive ID
                        </span>
                        <strong>
                            ${escapeHtml(currentRevision?.drive_id || currentRevision?.drive_file_id || "Not linked")}
                        </strong>
                    </div>
                    <div class="sop-modal-field">
                        <span>
                            Document Status
                        </span>
                        <strong>
                            ${renderStatusBadge(sop.status || "Unreleased")}
                        </strong>
                    </div>
                    <div class="sop-modal-field">
                        <span>
                            Revision Status
                        </span>
                        <strong>
                            ${renderStatusBadge(currentRevision?.status || "Unknown")}
                        </strong>
                    </div>
                    <div class="sop-modal-field sop-modal-field-full">
                        <span>
                            Description
                        </span>
                        <p>
                            ${escapeHtml(currentRevision?.description || "")}
                        </p>
                    </div>
                    ${initialDraftActions + (String(sop.status || "").toLowerCase() === "released" && String(currentRevision?.status || "").toLowerCase() === "released"?
                    `<div class="sop-modal-actions">
                        <button 
                        type="button" 
                        class="remark-button modal-revision-button" 
                        data-sop-id="${sop.id}">
                            Revision
                        </button>
                    </div>`
                    :"")}
                </div>` 
                + candidateHtml
                + obsoleteDetails
                + obsoleteActions;
        }
            async function renderWorkflowHistory(sopId, { formatDate } = {}) {
            const modalBody = document.querySelector(".sop-modal-body");
            try {
                const { data: instances, error: instanceError } = await WorkflowService.listInstances({
                    sourceDocumentId: Number(sopId),
                    orderBy: "started_at",
                    ascending: false,
                    select: "id,status,started_at,completed_at"
                });
                if (instanceError) throw instanceError;
                const instanceIds = (instances || []).map(item => item.id);
                let history = [];
                if (instanceIds.length) {
                    const { data, error } = await WorkflowService.listHistory({
                        instanceIds,
                        orderBy: "created_at",
                        ascending: true,
                        select: "instance_id,task_id,event_type,from_status,to_status,created_at,details"
                    });
                    if (error) throw error;
                    history = data || [];
                }
                const taskIds = [...new Set(history.map(item => item.task_id).filter(Boolean))];
                let taskNodeMap = new Map();
                if (taskIds.length) {
                    const { data: tasks, error: taskError } = await WorkflowService.listTasks({taskIds, orderBy: null, select: "id,node_id"});
                    if (taskError) throw taskError;
                    const nodeIds = [...new Set((tasks || []).map(task => task.node_id).filter(Boolean))];
                    const { data: nodes, error: nodeError } = await WorkflowService.listNodes({ids: nodeIds, select: "id,label,node_type"});
                    if (nodeError) throw nodeError;
                    const nodeMap = new Map((nodes || []).map(node => [String(node.id), node]));
                    taskNodeMap = new Map((tasks || []).map(task => [String(task.id), nodeMap.get(String(task.node_id)) || {}]));
                }
                const events = history.map(item => {
                    const node = taskNodeMap.get(String(item.task_id)) || {};
                    const raw = [node.label, item.event_type, item.to_status].filter(Boolean).join(" ").toLowerCase().replace(/[_-]+/g, " ");
                    const label = raw.includes("validat") ? "Validated" : raw.includes("reject") ? "Rejected" : raw.includes("approv") ? "Approved" : raw.includes("complet") || raw.includes("finish") || raw.includes("release") ? "Completed" : raw.replace(/\b\w/g, char => char.toUpperCase());
                    return { label: label || "Workflow update", date: item.created_at, details: item.details || {} };
                });
                (instances || []).forEach(item => {
                    const status = String(item.status || "").toLowerCase();
                    if (status === "completed" || status === "rejected") events.push({
                        label: status === "completed" ? "Completed" : "Rejected",
                        date: item.completed_at || item.started_at,
                        details: {}
                    });
                });
                const uniqueEvents = [...new Map(events.map(item => [String(item.label)+"|"+String(item.date), item])).values()]
                    .sort((a,b) => new Date(a.date || 0) - new Date(b.date || 0));
                const section = document.createElement("section");
                section.className = "sop-workflow-detail";
                section.innerHTML = '<h3>Workflow History</h3>';
                if (!uniqueEvents.length) {
                    section.insertAdjacentHTML("beforeend", '<p>No validation, rejection, or completion events recorded yet.</p>');
                } else {
                    const list = document.createElement("ol");
                    list.className = "workflow-history-list";
                    uniqueEvents.forEach(item => {
                        const li = document.createElement("li");
                        const title = document.createElement("strong");
                        title.textContent = item.label || "Workflow update";
                        li.appendChild(title);
                        if (item.date) {
                            const date = document.createElement("small");
                            date.textContent = " · " + formatDate(item.date);
                            li.appendChild(date);
                        }
                        const comment = item.details?.comments || item.details?.comment || item.details?.reason;
                        if (comment) {
                            const p = document.createElement("p");
                            p.textContent = String(comment);
                            li.appendChild(p);
                        }
                        list.appendChild(li);
                    });
                    section.appendChild(list);
                }
                modalBody.appendChild(section);
            } catch (error) {
                console.warn("Unable to load SOP workflow history:", error);
                const section = document.createElement("section");
                section.className = "sop-workflow-detail";
                section.innerHTML = '<h3>Workflow History</h3><p>Workflow history is unavailable for this SOP.</p>';
                modalBody.appendChild(section);
            }
        }

    return Object.freeze({ render, renderWorkflowHistory });
})();
