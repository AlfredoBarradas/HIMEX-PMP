/**
 * Shared reference-data queries used by document forms.
 * Document-type-specific workshop availability is configured by the caller.
 */
window.DocumentReferenceService = (() => {
    const client = () => {
        if (typeof supabaseClient === "undefined" || !supabaseClient) {
            throw new Error("Supabase client is not initialized.");
        }
        return supabaseClient;
    };

    const empty = () => ({ data: [], error: null });

    async function listDocumentWorkshops(documentTypeCode) {
        return client()
            .from("workshops")
            .select("id,name,document_workshop_codes!inner(id)")
            .eq("active", true)
            .eq("document_workshop_codes.document_type_code", documentTypeCode)
            .eq("document_workshop_codes.active", true)
            .order("name");
    }

    async function listProcessAreasByWorkshop(workshopName) {
        if (!workshopName) return empty();
        const { data: relations, error: relationError } = await client()
            .from("workshop_process_areas")
            .select("process_area")
            .eq("workshop", workshopName);
        if (relationError) return { data: null, error: relationError };

        const names = [...new Set((relations || []).map(item => item.process_area).filter(Boolean))];
        if (!names.length) return empty();

        return client()
            .from("process_areas")
            .select("id,name,code")
            .in("name", names)
            .eq("active", true)
            .order("name");
    }

    async function listModelSeries() {
        return client()
            .from("model_series")
            .select("id,name,char")
            .eq("active", true)
            .order("name");
    }

    async function listModelsBySeries(seriesName) {
        if (!seriesName) return empty();
        return client()
            .from("models")
            .select("id,size_model")
            .eq("model_series", seriesName)
            .eq("active", true)
            .order("size_model");
    }

    async function listPartNamesByWorkshop(workshopName) {
        if (!workshopName) return empty();
        const { data: relations, error: relationError } = await client()
            .from("workshop_part_names")
            .select("part_name_id")
            .eq("workshop", workshopName);
        if (relationError) return { data: null, error: relationError };

        const ids = [...new Set((relations || []).map(item => item.part_name_id).filter(Boolean))];
        if (!ids.length) return empty();

        return client()
            .from("part_names")
            .select("id,name,code")
            .in("id", ids)
            .eq("active", true)
            .order("name");
    }


    async function listProcessAreasByNames(names = []) {
        const values = [...new Set(names.filter(Boolean).map(String))];
        if (!values.length) return empty();
        return client().from("process_areas").select("id,name,code").in("name", values);
    }

    async function listModelsBySizes(sizes = []) {
        const values = [...new Set(sizes.filter(Boolean).map(String))];
        if (!values.length) return empty();
        return client().from("models").select("id,size_model,model_series").in("size_model", values);
    }

    async function listPartNamesByValues(values = []) {
        const names = [...new Set(values.filter(Boolean).map(String))];
        if (!names.length) return {
            byName: empty(),
            byCode: empty(),
            byPartName: empty()
        };
        const [byName, byCode, byPartName] = await Promise.all([
            client().from("part_names").select("id,name,code,part_name").in("name", names),
            client().from("part_names").select("id,name,code,part_name").in("code", names),
            client().from("part_names").select("id,name,code,part_name").in("part_name", names)
        ]);
        return { byName, byCode, byPartName };
    }

    async function listModelSeriesByNames(names = []) {
        const values = [...new Set(names.filter(Boolean).map(String))];
        if (!values.length) return empty();
        return client().from("model_series").select("id,name,char").in("name", values);
    }

    return Object.freeze({
        listDocumentWorkshops,
        listProcessAreasByWorkshop,
        listModelSeries,
        listModelsBySeries,
        listPartNamesByWorkshop,
        listProcessAreasByNames,
        listModelsBySizes,
        listPartNamesByValues,
        listModelSeriesByNames
    });
})();
