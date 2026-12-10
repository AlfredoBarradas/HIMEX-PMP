/**
 * User notification data access.
 * All reads and writes are scoped by Supabase RLS to the authenticated user.
 */
window.NotificationService = (() => {
    function client() {
        if (typeof supabaseClient === "undefined" || !supabaseClient) {
            throw new Error("Supabase client is not initialized.");
        }
        return supabaseClient;
    }

    async function listMine({ limit = 20 } = {}) {
        const { data: authData, error: authError } = await client().auth.getUser();
        if (authError) throw authError;
        if (!authData.user) return [];

        const { data, error } = await client()
            .from("notifications")
            .select("id, type, title, message, source_module, reference_id, reference_url, metadata, is_read, read_at, created_at")
            .eq("user_id", authData.user.id)
            .order("created_at", { ascending: false })
            .limit(limit);

        if (error) throw error;
        return data ?? [];
    }

    async function create(notification) {
        const { data: authData, error: authError } = await client().auth.getUser();
        if (authError) throw authError;
        if (!authData.user) throw new Error("An authenticated user is required.");

        const payload = {
            ...notification,
            user_id: authData.user.id,
            actor_id: authData.user.id
        };

        const { data, error } = await client()
            .from("notifications")
            .insert(payload)
            .select()
            .single();

        if (error) throw error;
        return data;
    }

    async function markAsRead(notificationId) {
        const { data: authData, error: authError } = await client().auth.getUser();
        if (authError) throw authError;
        if (!authData.user) throw new Error("An authenticated user is required.");

        const { error } = await client()
            .from("notifications")
            .update({ is_read: true, read_at: new Date().toISOString() })
            .eq("id", notificationId)
            .eq("user_id", authData.user.id);

        if (error) throw error;
    }

    async function markAllAsRead() {
        const { data: authData, error: authError } = await client().auth.getUser();
        if (authError) throw authError;
        if (!authData.user) throw new Error("An authenticated user is required.");

        const { error } = await client()
            .from("notifications")
            .update({ is_read: true, read_at: new Date().toISOString() })
            .eq("user_id", authData.user.id)
            .eq("is_read", false);

        if (error) throw error;
    }

    return Object.freeze({ listMine, create, markAsRead, markAllAsRead });
})();
