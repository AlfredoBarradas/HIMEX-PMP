/**
 * Dynamic record totals for the main dashboard.
 * Document modules are counted by document_type_code; engineering catalogs by table.
 * RLS remains authoritative for all queries.
 */
(() => {
    const COUNTS = Object.freeze([
        { label: "SOP", table: "documents", column: "document_type_code", value: "sop", selectors: ['[data-document-count="sop"]'] },
        { label: "Layout", table: "documents", column: "document_type_code", value: "layout", selectors: ['[data-document-count="layout"]'] },
        { label: "MDR", table: "documents", column: "document_type_code", value: "mdr", selectors: ['[data-document-count="mdr"]'] },
        { label: "TI", table: "documents", column: "document_type_code", value: "ti", selectors: ['[data-document-count="ti"]'] },
        { label: "FC", table: "documents", column: "document_type_code", value: "fc", selectors: ['[data-document-count="fc"]'] },
        { label: "Part Numbers", table: "part_numbers", selectors: ['[data-table-count="part-numbers"]'] },
        { label: "Internal Model Parts", table: "internal_model_parts", selectors: ['[data-table-count="internal-model-parts"]'] }
    ]);

    async function countRecords({ table, column, value }) {
        let query = supabaseClient.from(table).select("id", { count: "exact", head: true });
        if (column) query = query.eq(column, value);
        const { count, error } = await query;
        if (error) throw error;
        return Number(count || 0);
    }

    async function initialize() {
        if (typeof supabaseClient === "undefined" || !supabaseClient) return;
        if (typeof requireAuth === "function") {
            const authData = await requireAuth();
            if (!authData?.user) return;
        }

        await Promise.all(COUNTS.map(async item => {
            const targets = item.selectors.flatMap(selector =>
                [...document.querySelectorAll(selector)]
            );
            if (!targets.length) return;

            try {
                const count = await countRecords(item);
                targets.forEach(target => {
                    target.textContent = count.toLocaleString();
                    target.setAttribute("aria-label", count + " records");
                });
            } catch (error) {
                console.error("Unable to count " + item.label + ":", error);
                targets.forEach(target => {
                    target.textContent = "—";
                    target.setAttribute("aria-label", "Record count unavailable");
                });
            }
        }));
    }

    document.addEventListener("DOMContentLoaded", initialize);
})();
