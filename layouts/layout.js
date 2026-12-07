/**
 * Layout module: first architecture proof using shared document services.
 * The catalog is intentionally read-only in this first iteration.
 */
document.addEventListener("DOMContentLoaded", () => {
    DocumentModule.bootstrap({
        onReady: loadLayoutCatalog,
        loginPath: "/auth/"
    });
});

async function loadLayoutCatalog() {
    const feedback = document.getElementById("layout-feedback");
    const body = document.getElementById("layout-catalog-body");

    if (!LayoutConfig.can("view")) {
        feedback.textContent = "You do not have permission to view Layout documents.";
        body.innerHTML = "";
        return;
    }

    const { data, error } = await DocumentService.listDocuments({
        documentTypeCode: LayoutConfig.documentTypeCode,
        select: "id,document_code,document_name,status,created_at",
        orderBy: "created_at",
        ascending: false
    });

    if (error) {
        console.error("Unable to load Layout catalog:", error);
        feedback.textContent = "Unable to load Layout documents. Check permissions and the browser console.";
        body.innerHTML = "";
        return;
    }

    const rows = data || [];
    if (!rows.length) {
        feedback.textContent = "No Layout documents are currently available.";
        body.innerHTML = "";
        return;
    }

    feedback.textContent = rows.length + " Layout document(s) found.";
    body.innerHTML = rows.map(documentRecord => `
        <tr>
            <td>${DocumentUI.escapeHtml(documentRecord.document_code || "Unassigned")}</td>
            <td>${DocumentUI.escapeHtml(documentRecord.document_name || "")}</td>
            <td>${DocumentUI.escapeHtml(documentRecord.status || "Unreleased")}</td>
            <td>${DocumentUI.escapeHtml(DocumentUI.formatDate(documentRecord.created_at))}</td>
        </tr>
    `).join("");
}
