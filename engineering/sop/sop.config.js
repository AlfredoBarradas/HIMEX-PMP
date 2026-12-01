/**
 * SOP module configuration.
 * Keep document identity and workflow settings here, not in shared services.
 */
window.SopConfig = Object.freeze({
    documentTypeCode: "sop",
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
