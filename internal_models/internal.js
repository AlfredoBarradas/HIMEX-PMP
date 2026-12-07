async function loadPartIndex() {
    const tableBody = document.getElementById("index-body-pn");
    tableBody.innerHTML = `<tr><td colspan="13">Loading...</td></tr>`;
    
    const { data, error } = await supabaseClient
        .from("internal_model_parts")
        .select(`
            id,
            active,
            internal_models!inner(
                internal_model,
                module,
                model,
                model_series(
                    id,
                    name
                ),
                size,
                model_status,
                model_updated_at,
                model_version
            ),
            source,
            part_numbers(
                id,
                part_number,
                structure,
                status
            ),
            part_names(
                id,
                part_name
            ),
            updated_at
        `)
        .neq("internal_models.model_status", "Obsolete")
        .order("id", { ascending: false });
        
    if (error) { 
        console.error("Error loading internal model catalog:", error); 
        tableBody.innerHTML = 
            `<tr>
                <td colspan="13">Error loading internal model catalog.</td>
            </tr>
        `; 
        return; 
    }
    if (!data || data.length === 0) { 
        tableBody.innerHTML = 
            `<tr>
                <td colspan="13">No internal models found.</td>
            </tr>
        `; 
        // populateSopCatalogFilters(); 
        return; 
    }
    renderPartIndex(data);
    // populateSopCatalogFilters();
    // applySopCatalogFilters();
    
}


// Index section
function renderPartIndex(models) {
    const body = document.getElementById("index-body-pn"); 
    body.innerHTML = "";
    models.forEach(model => {
        const row = document.createElement("tr"); 
        const model_active = model.active === true ? "Active" : "Inactive";
        const model_status = model.internal_models?.model_status ?? "";
        const internal_model = model.internal_models?.internal_model ?? "";
        const model_module = model.internal_models?.module ?? "";
        const model_source = model.source ?? "-";
        const part_name = model.part_names?.part_name ?? "";
        const part_num = model.part_numbers?.part_number ?? "-";
        const part_status = model.part_numbers?.status ?? "-";
        const part_structure = model.part_numbers?.structure ?? "-";
        const model_size = model.internal_models?.size ?? "";
        const model_series = model.internal_models?.model_series?.name ?? "";
        const model_update = model.internal_models?.model_updated_at
            ? (() => {
                const date = new Date(model.internal_models?.model_updated_at);
                const year = date.getFullYear();
                const month = date.toLocaleString("en-US", { month: "short" });
                const day = String(date.getDate()).padStart(2, "0");

                return `${year}-${month}-${day}`;
            })()
            : "Undefined";
        const model_version = model.internal_models?.model_version ?? "";

        row.tabIndex = 0; 
        row.dataset.model_active = model_active;
        row.dataset.model_status = model_status;
        row.dataset.internal_model = internal_model;
        row.dataset.model_module = model_module;
        row.dataset.model_source = model_source;
        row.dataset.part_name = part_name;
        row.dataset.part_num = part_num;
        row.dataset.part_status = part_status;
        row.dataset.part_structure = part_structure;
        row.dataset.model_size = model_size;
        row.dataset.model_series = model_series;
        row.dataset.model_update = model_update;
        row.dataset.model_version = model_version;
        
        row.innerHTML = 
            `
            <td>${escapeHtml(model_active)}</td>
            <td>${escapeHtml(model_status)}</td>
            <td>${escapeHtml(internal_model)}</td>
            <td>${escapeHtml(model_module)}</td>
            <td>${escapeHtml(model_source)}</td>
            <td>${escapeHtml(part_name)}</td>
            <td>${escapeHtml(part_num)}</td>
            <td>${escapeHtml(part_status)}</td>
            <td>${escapeHtml(part_structure)}</td>
            <td>${escapeHtml(model_size)}</td>
            <td>${escapeHtml(model_series)}</td>
            <td>${escapeHtml(model_update)}</td>
            <td>${escapeHtml(model_version)}</td>
        `;
        body.appendChild(row);
    });
}



// ============================================
// INITIALIZATION
// ============================================

async function initializePartInfoPage() {
    const authData = await requireAuth();

    if (!authData?.user) {
        window.location.replace("/auth/");
        console.log("test de partinfo")
        return;
    }

    // ==== Add functions here ====

    loadPartIndex()

    // ============================

    document.body.classList.remove("auth-pending");
}

(async () => {
    await initializePartInfoPage();
})();