/**
 * Layout document module configuration.
 */
window.LayoutConfig = DocumentModule.create({
    documentTypeCode: "layout",
    workflowCode: "layout_validation_approval",
    requiredFields: Object.freeze([
        { id: "layout-workshop", label: "Workshop" },
        { id: "layout-process", label: "Process area" },
        { id: "layout-model-series", label: "Model series" },
        { id: "layout-model", label: "Model" },
        { id: "layout-part-name", label: "Part name" },
        { id: "layout-part-number", label: "Part number" },
        { id: "layout-document-name", label: "Document name" },
        { id: "layout-description", label: "Description" }
    ]),
    permissions: Object.freeze({
        view: "documents.layout.view",
        create: "documents.layout.create",
        edit: "documents.layout.edit",
        validate: "documents.layout.validate",
        approve: "documents.layout.approve",
        obsolete: "documents.layout.obsolete",
        workflowAct: "workflow.tasks.act"
    }),
    sections: Object.freeze({
        catalog: "layout-catalog",
        editor: "layout-editor",
        drafts: "layout-drafts"
    })
});
