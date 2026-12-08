/**
 * Layout module controller.
 * Uses shared document, reference-data, form, revision and workflow services.
 */
document.addEventListener("DOMContentLoaded", () => {
    DocumentModule.bootstrap({ onReady: initializeLayout, loginPath: "/auth/" });
});

async function initializeLayout() {
    const form = document.getElementById("layout-form");
    const feedback = document.getElementById("layout-feedback");
    const catalogBody = document.getElementById("layout-catalog-body");
    const draftsBody = document.getElementById("layout-drafts-body");
    const submitButton = document.getElementById("layout-submit");
    let workflowDefinitionId = null;
    let currentUserId = null;

    const el = id => document.getElementById(id);
    const value = id => String(el(id)?.value || "").trim();
    const escape = DocumentUI.escapeHtml;

    function showMessage(message, isError = false) {
        feedback.textContent = message;
        feedback.dataset.state = isError ? "error" : "info";
    }

    function setOptions(select, rows, getValue, getLabel, placeholder) {
        select.innerHTML = "";
        const first = document.createElement("option");
        first.value = "";
        first.textContent = placeholder;
        select.appendChild(first);
        (rows || []).forEach(row => {
            const option = document.createElement("option");
            option.value = String(getValue(row));
            option.textContent = getLabel(row);
            select.appendChild(option);
        });
        select.disabled = false;
    }

    async function loadWorkshops() {
        const { data, error } = await DocumentReferenceService.listDocumentWorkshops(LayoutConfig.documentTypeCode);
        if (error) throw error;
        setOptions(el("layout-workshop"), data, row => row.id, row => row.name, "Select workshop");
    }

    async function loadProcessAreas(workshopName) {
        setOptions(el("layout-process"), [], row => row.id, row => row.name, "Select process area");
        el("layout-process").disabled = true;
        if (!workshopName) return;
        const { data, error } = await DocumentReferenceService.listProcessAreasByWorkshop(workshopName);
        if (error) throw error;
        setOptions(el("layout-process"), data, row => row.name, row => row.name, "Select process area");
    }

    async function loadSeries() {
        const { data, error } = await DocumentReferenceService.listModelSeries();
        if (error) throw error;
        setOptions(el("layout-model-series"), data, row => row.name, row => row.name, "Select model series");
    }

    async function loadModels(seriesName) {
        setOptions(el("layout-model"), [], row => row.size_model, row => row.size_model, "Select model");
        el("layout-model").disabled = true;
        if (!seriesName) return;
        const { data, error } = await DocumentReferenceService.listModelsBySeries(seriesName);
        if (error) throw error;
        setOptions(el("layout-model"), data, row => row.size_model, row => row.size_model, "Select model");
    }

    async function loadPartNames(workshopName) {
        setOptions(el("layout-part-name"), [], row => row.id, row => row.name, "Select part name");
        el("layout-part-name").disabled = true;
        if (!workshopName) return;
        const { data, error } = await DocumentReferenceService.listPartNamesByWorkshop(workshopName);
        if (error) throw error;
        setOptions(el("layout-part-name"), data, row => row.id, row => row.name, "Select part name");
    }

    async function getWorkflowDefinition() {
        const { data, error } = await supabaseClient
            .from("workflow_definitions")
            .select("id")
            .eq("code", LayoutConfig.workflowCode)
            .eq("document_type_code", LayoutConfig.documentTypeCode)
            .eq("active", true)
            .maybeSingle();
        if (error) throw error;
        if (!data?.id) throw new Error("No active Layout workflow is configured.");
        workflowDefinitionId = data.id;
    }

    async function loadCatalog() {
        catalogBody.innerHTML = '<tr><td colspan="5">Loading Layout documents...</td></tr>';
        const { data, error } = await DocumentService.listDocuments({
            documentTypeCode: LayoutConfig.documentTypeCode,
            select: "id,document_code,document_name,status,created_at,document_revisions(id,revision_number,revision_code,status,description,created_by,created_at,released_at)",
            orderBy: "created_at",
            ascending: false
        });
        if (error) throw error;

        const released = (data || []).map(doc => {
            const revisions = (doc.document_revisions || [])
                .filter(revision => ["released", "obsolete"].includes(String(revision.status).toLowerCase()))
                .sort((a, b) => Number(b.revision_number) - Number(a.revision_number));
            return { ...doc, revision: revisions[0] || null };
        }).filter(doc => doc.revision);

        if (!released.length) {
            catalogBody.innerHTML = '<tr><td colspan="5">No released Layout documents found.</td></tr>';
            return;
        }

        catalogBody.innerHTML = released.map(doc => `
            <tr>
                <td>${escape(doc.document_code || "Unassigned")}</td>
                <td>${escape(doc.document_name || "")}</td>
                <td>${escape(doc.revision?.revision_code || "—")}</td>
                <td>${escape(doc.status || doc.revision?.status || "")}</td>
                <td>${escape(DocumentUI.formatDate(doc.revision?.released_at || doc.revision?.created_at || doc.created_at))}</td>
            </tr>
        `).join("");
    }

    async function loadDrafts() {
        draftsBody.innerHTML = '<tr><td colspan="4">Loading drafts...</td></tr>';
        const { data, error } = await DocumentService.listDocuments({
            documentTypeCode: LayoutConfig.documentTypeCode,
            select: "id,document_code,document_name,created_by,document_revisions(id,revision_code,status,description,created_by,created_at)",
            orderBy: "created_at",
            ascending: false
        });
        if (error) throw error;
        const drafts = [];
        (data || []).forEach(doc => (doc.document_revisions || []).forEach(revision => {
            if (String(revision.status).toLowerCase() === "draft" && String(revision.created_by) === String(currentUserId)) {
                drafts.push({ doc, revision });
            }
        }));
        if (!drafts.length) {
            draftsBody.innerHTML = '<tr><td colspan="4">You have no Layout drafts.</td></tr>';
            return;
        }
        draftsBody.innerHTML = drafts.map(item => `
            <tr>
                <td>${escape(item.doc.document_code || "Unassigned")}</td>
                <td>${escape(item.doc.document_name || "")}</td>
                <td>${escape(item.revision.revision_code || "Draft")}</td>
                <td>${escape(DocumentUI.formatDate(item.revision.created_at))}</td>
            </tr>
        `).join("");
    }

    function validateForm() {
        return DocumentForm.validateRequiredFields({
            form,
            fields: LayoutConfig.requiredFields,
            alertId: "layout-validation-alert",
            escapeHtml: escape
        });
    }

    async function submitLayout(event) {
        event.preventDefault();
        if (!LayoutConfig.can("create") || !validateForm()) return;

        const workshopOption = el("layout-workshop").selectedOptions[0];
        const workshopId = Number(workshopOption?.value);
        const partNameId = Number(value("layout-part-name"));
        if (!Number.isInteger(workshopId) || !Number.isInteger(partNameId)) {
            showMessage("Select a valid workshop and part name.", true);
            return;
        }

        submitButton.disabled = true;
        submitButton.textContent = "Saving...";
        try {
            const { data: created, error } = await DocumentCreationService.createDraft({
                documentTypeCode: LayoutConfig.documentTypeCode,
                workshopId,
                processArea: value("layout-process"),
                model: value("layout-model"),
                partNameId,
                partNumber: value("layout-part-number"),
                documentName: value("layout-document-name"),
                description: value("layout-description")
            });
            if (error) throw error;
            if (!created?.document_id || !created?.revision_id) throw new Error("Unexpected response while creating the Layout draft.");

            const { error: workflowError } = await WorkflowService.startInstance({
                definitionId: workflowDefinitionId,
                sourceDocumentId: Number(created.document_id),
                sourceRevisionId: Number(created.revision_id),
                metadata: { source: "layout_form", submitted_from: "Create Layout" }
            });
            if (workflowError) {
                showMessage("Layout draft was saved, but workflow submission failed: " + workflowError.message, true);
            } else {
                showMessage("Layout draft created and submitted for validation.");
            }
            form.reset();
            await Promise.all([loadCatalog(), loadDrafts()]);
        } catch (error) {
            console.error("Error creating Layout:", error);
            showMessage(error?.message || "Unable to create Layout.", true);
        } finally {
            submitButton.disabled = false;
            submitButton.textContent = "Create and Submit";
        }
    }

    if (!LayoutConfig.can("view")) {
        showMessage("You do not have permission to view Layout documents.", true);
        return;
    }

    const { data: authData, error: authError } = await supabaseClient.auth.getUser();
    if (authError) throw authError;
    currentUserId = authData?.user?.id;
    if (!currentUserId) return;

    try {
        await Promise.all([getWorkflowDefinition(), loadCatalog()]);
        if (LayoutConfig.can("create")) {
            await Promise.all([loadWorkshops(), loadSeries(), loadDrafts()]);
            DocumentForm.bindInputValidation(form, { alertId: "layout-validation-alert" });
            el("layout-workshop").addEventListener("change", async event => {
                try {
                    await Promise.all([loadProcessAreas(event.target.selectedOptions[0]?.text === "Select workshop" ? "" : event.target.selectedOptions[0]?.text), loadPartNames(event.target.value)]);
                } catch (error) { showMessage(error.message, true); }
            });
            el("layout-model-series").addEventListener("change", event => loadModels(event.target.value).catch(error => showMessage(error.message, true)));
            form.addEventListener("submit", submitLayout);
        } else {
            el("layout-editor").classList.add("hidden");
            el("layout-drafts-section").classList.add("hidden");
        }
    } catch (error) {
        console.error("Layout initialization failed:", error);
        showMessage(error?.message || "Unable to initialize Layout.", true);
    }
}
