/**
 * Layout document module configuration.
 * Layout-specific behavior belongs in the Layout module, shared behavior in js/.
 */
window.LayoutConfig = DocumentModule.create({
    documentTypeCode: "layout",
    permissions: Object.freeze({
        view: "documents.layout.view",
        create: "documents.layout.create"
    }),
    sections: Object.freeze({
        catalog: "layout-catalog",
        editor: "layout-editor"
    })
});
