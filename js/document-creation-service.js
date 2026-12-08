/**
 * Shared document creation and revision commands.
 * Type-specific authorization and validation remain enforced by Supabase RPCs.
 */
window.DocumentCreationService = (() => {
    const client = () => {
        if (typeof supabaseClient === "undefined" || !supabaseClient) throw new Error("Supabase client is not initialized.");
        return supabaseClient;
    };

    async function createDraft({ documentTypeCode, workshopId, processArea, model, partNameId, partNumber, documentName, description }) {
        return client().rpc("create_document_draft", {
            p_document_type_code: documentTypeCode,
            p_workshop_id: workshopId,
            p_process_area: processArea,
            p_model: model,
            p_part_name_id: partNameId,
            p_part_number: partNumber,
            p_document_name: documentName,
            p_description: description
        });
    }

    async function updateDraft({ documentId, revisionId, workshopId, processArea, model, partNameId, partNumber, documentName, description }) {
        return client().rpc("update_document_draft", {
            p_document_id: documentId,
            p_revision_id: revisionId,
            p_workshop_id: workshopId,
            p_process_area: processArea,
            p_model: model,
            p_part_name_id: partNameId,
            p_part_number: partNumber,
            p_document_name: documentName,
            p_description: description
        });
    }

    async function createRevision({ documentId, changeSummary }) {
        return client().rpc("create_document_revision", {
            p_document_id: documentId,
            p_change_summary: changeSummary
        });
    }

    return Object.freeze({ createDraft, updateDraft, createRevision });
})();
