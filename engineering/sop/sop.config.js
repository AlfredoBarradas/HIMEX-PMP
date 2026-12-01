/**
 * SOP module configuration.
 * Keep document identity and workflow settings here, not in shared services.
 */
window.SopConfig = DocumentModule.create({
    documentTypeCode: "sop",
    requiredFields: Object.freeze([
        Object.freeze({ id: "sop-workshop", label: "Workshop area" }),
        Object.freeze({ id: "sop-process", label: "Process area" }),
        Object.freeze({ id: "sop-model-series", label: "Model series" }),
        Object.freeze({ id: "sop-model", label: "Model size" }),
        Object.freeze({ id: "sop-part-name", label: "Part Name" }),
        Object.freeze({ id: "sop-part-number", label: "Part Number" }),
        Object.freeze({ id: "sop-operation", label: "Document Name" }),
        Object.freeze({ id: "sop-description", label: "Description" })
    ]),
    workflowDefinitionId: 1,
    permissions: Object.freeze({
        view: "documents.sop.view",
        create: "documents.sop.create",
        obsolete: "documents.sop.obsolete",
        workflowAct: "workflow.tasks.act"
    }),
    sections: Object.freeze({
        control: "sop-control",
        catalog: "sop-catalog",
        drafts: "sop-drafts",
        workflow: "sop-workflow"
    })
});
