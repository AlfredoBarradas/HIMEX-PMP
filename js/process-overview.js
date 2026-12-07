/**
 * Dynamic document totals for the Process Overview dashboard.
 * Counts parent documents by document_type_code. RLS remains authoritative:
 * if the current user cannot read a type, the tile displays an unavailable marker.
 */
(() => {
    const MODULES = Object.freeze([
        { code: "sop", selectors: ['[data-document-count="sop"]'] },
        { code: "layout", selectors: ['[data-document-count="layout"]'] },
        { code: "mdr", selectors: ['[data-document-count="mdr"]'] },
        { code: "ti", selectors: ['[data-document-count="ti"]'] },
        { code: "fc", selectors: ['[data-document-count="fc"]'] }
    ]);

    async function countDocuments(documentTypeCode) {
        const { count, error } = await supabaseClient
            .from("documents")
            .select("id", { count: "exact", head: true })
            .eq("document_type_code", documentTypeCode);

        if (error) throw error;
        return Number(count || 0);
    }

    async function initialize() {
        if (typeof supabaseClient === "undefined" || !supabaseClient) return;
        if (typeof requireAuth === "function") {
            const authData = await requireAuth();
            if (!authData?.user) return;
        }

        await Promise.all(MODULES.map(async module => {
            const targets = module.selectors.flatMap(selector =>
                [...document.querySelectorAll(selector)]
            );
            if (!targets.length) return;

            try {
                const count = await countDocuments(module.code);
                targets.forEach(target => {
                    target.textContent = count.toLocaleString();
                    target.setAttribute("aria-label", count + " documents");
                });
            } catch (error) {
                console.error("Unable to count " + module.code + " documents:", error);
                targets.forEach(target => {
                    target.textContent = "—";
                    target.setAttribute("aria-label", "Document count unavailable");
                });
            }
        }));
    }

    document.addEventListener("DOMContentLoaded", initialize);
})();
