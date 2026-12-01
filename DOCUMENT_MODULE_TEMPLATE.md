# Document Module Template

This template defines the first reusable structure for document modules in HIMEX-PMP.

## Shared services

Use the services in `/js` instead of duplicating their responsibilities:

- `DocumentModule`: authenticated module bootstrap, permission checks and configuration factory.
- `DocumentService`: generic reads from `documents` and `document_revisions`.
- `DocumentReferenceService`: workshops, process areas, model series, models and part names.
- `DocumentForm`: generic required-field validation and invalid-field feedback.
- `DocumentUI`: safe HTML output, date formatting, status labels and badges.
- `DocumentRevisionUI`: revision numbering and ordering helpers.
- `WorkflowService`: workflow instances, tasks, history and workflow RPC actions.
- `WorkflowUI`: workflow labels and date/duration formatting.

## Module structure

```text
engineering/
├── sop/
│   ├── index.html
│   ├── sop.config.js
│   ├── sop.js
│   ├── sop-catalog.js
│   ├── sop-presentation.js
│   ├── sop-revision.js
│   └── workflow.js
├── layouts/
│   ├── index.html
│   ├── layout.config.js
│   └── layout.js
└── <document-module>/
    ├── index.html
    ├── <module>.config.js
    ├── <module>.js
    ├── <module>-catalog.js
    ├── <module>-presentation.js
    └── <module>-adapter.js
```

## Configuration pattern

```js
window.ExampleConfig = DocumentModule.create({
    documentTypeCode: "example",
    permissions: Object.freeze({
        view: "documents.example.view",
        create: "documents.example.create"
    }),
    sections: Object.freeze({
        catalog: "example-catalog",
        editor: "example-editor"
    })
});
```

## Bootstrap pattern

```js
document.addEventListener("DOMContentLoaded", () => {
    DocumentModule.bootstrap({
        onReady: initializeExampleModule,
        loginPath: "/auth/"
    });
});
```

## Module boundaries

1. Shared services own reusable Supabase queries, workflow operations, formatting and common form behavior.
2. Each module config owns its document type, permissions, workflow definition and DOM section identifiers.
3. Each module adapter translates the common document schema into the fields required by that module.
4. Each module controller owns only its own business rules and interactions.
5. HTML loads shared services first, then module configuration, adapters, UI components and the module controller.
6. A new module must not copy the implementation of an existing shared service.

## First-iteration limits

- SOP remains the reference module and still contains module-specific create/edit lifecycle orchestration.
- Layout currently demonstrates authenticated bootstrap and read-only catalog access through `DocumentService`.
- MDR has not been scaffolded because no MDR module directory or page was present in the inspected `features` branch.
- Google Drive upload and image retrieval remain outside this refactor and will be added later through a dedicated storage service.
