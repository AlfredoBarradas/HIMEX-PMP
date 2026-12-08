/**
 * SOP-specific revision form and modal presentation.
 * Revision numbering is delegated to the shared DocumentRevisionUI service.
 */
window.SopRevision = (() => {
    function renderCreateModal(sop) {
        const modalBody = document.querySelector(".sop-modal-body");
        const revisions = DocumentRevisionUI.newestFirst(sop.document_revisions || []);
        const currentRevision = revisions[0];
        const currentRevisionNumber = DocumentRevisionUI.number(currentRevision);
        const currentRevisionCode = currentRevision?.revision_code ||
            (currentRevision ? DocumentRevisionUI.nextCode({ revision_number: currentRevisionNumber - 1 }) : "Not assigned");
        const nextRevisionCode = DocumentRevisionUI.nextCode(currentRevision || null);

        modalBody.innerHTML = `
            <div class="sop-revision-header">
                <h3>Revision Information</h3>
                <p>Create a new revision for this SOP.</p>
            </div>
            <div class="sop-modal-grid">
                <div class="sop-modal-field"><span>SOP Code</span><strong>${sop.sop_code || ""}</strong></div>
                <div class="sop-modal-field"><span>Current Revision</span><strong>${currentRevisionCode}</strong></div>
                <div class="sop-modal-field"><span>New Revision</span><strong>${nextRevisionCode}</strong></div>
                <div class="sop-modal-field"><span>Workshop</span><strong>${sop.workshops?.name || ""}</strong></div>
                <div class="sop-modal-field"><span>Process Area</span><strong>${sop.process_areas?.name || ""}</strong></div>
                <div class="sop-modal-field"><span>Model Series</span><strong>${sop.models?.model_series?.name || ""}</strong></div>
                <div class="sop-modal-field"><span>Model</span><strong>${sop.models?.name || ""}</strong></div>
                <div class="sop-modal-field"><span>Part Name</span><strong>${sop.part_names?.name || ""}</strong></div>
                <div class="sop-modal-field"><span>Part Number</span><strong>${sop.part_number || ""}</strong></div>
                <div class="sop-modal-field"><span>Document Name</span><strong>${sop.document_name || ""}</strong></div>
            </div>
            <div class="sop-revision-section">
                <label for="revision-change-summary">Change Summary</label>
                <textarea id="revision-change-summary" rows="5" placeholder="Describe what changed in this revision."></textarea>
            </div>
            <div class="sop-revision-section">
                <label for="revision-file">New SOP File</label>
                <input type="file" id="revision-file" accept=".pdf,.xlsx,.xls,.docx,.doc">
                <small>Upload the updated SOP document.</small>
            </div>
            <div class="sop-modal-actions">
                <button type="button" class="secondary-button" id="revision-cancel-button">Cancel</button>
                <button type="button" class="primary-button" id="create-revision-button" data-sop-id="${sop.id}">Create Revision</button>
            </div>`;
    }

    function configureForm(sop, { setFormEditable } = {}) {
        const sopMode = document.getElementById("sop-mode");
        const sopId = document.getElementById("sop-id");
        const editorTitle = document.getElementById("sop-editor-title");
        const editorDescription = document.getElementById("sop-editor-description");
        const revisionInfo = document.getElementById("revision-info");
        const revisionSopCode = document.getElementById("revision-sop-code");
        const revisionCurrent = document.getElementById("revision-current");
        const revisionNew = document.getElementById("revision-new");
        const descriptionTitle = document.getElementById("sop-description-title");
        const descriptionLabel = document.getElementById("sop-description-label");
        const descriptionInput = document.getElementById("sop-description");
        const fileInput = document.getElementById("sop-file");

        const currentRevision = sop.currentRevision || "";
        sopMode.value = "revision";
        sopId.value = sop.id;
        editorTitle.textContent = "SOP Revision";
        editorDescription.textContent = "Create a new revision of an existing SOP.";
        revisionInfo.classList.remove("hidden");
        revisionSopCode.value = sop.sopCode;
        revisionCurrent.value = currentRevision;
        revisionNew.value = DocumentRevisionUI.nextCode(currentRevision);
        descriptionTitle.textContent = "Change Summary";
        if (descriptionLabel) descriptionLabel.textContent = "Change Summary";
        descriptionInput.placeholder = "Describe what changed in this revision.";
        fileInput.value = "";

        document.getElementById("sop-workshop").value = sop.workshopId;
        document.getElementById("sop-process").value = sop.processAreaId;
        document.getElementById("sop-model-series").value = sop.modelSeriesId;
        document.getElementById("sop-model").value = sop.modelId;
        document.getElementById("sop-part-name").value = sop.partNameId;
        document.getElementById("sop-part-number").value = sop.partNumber || "";
        document.getElementById("sop-operation").value = sop.operationName || "";
        descriptionInput.value = "";
        setFormEditable?.(false);
    }

    return Object.freeze({ renderCreateModal, configureForm });
})();
