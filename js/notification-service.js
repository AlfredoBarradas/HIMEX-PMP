/**
 * User notification data access.
 * The active Supabase session identifies the user; RLS remains the data boundary.
 */
window.NotificationService = (() => {
    function client() {
        if (typeof supabaseClient === "undefined" || !supabaseClient) {
            throw new Error("Supabase client is not initialized.");
        }
        return supabaseClient;
    }

    async function getAuthenticatedUser() {
        const { data, error } = await client().auth.getSession();
        if (error) throw error;

        // A missing session is an expected state during logout or before login.
        // Do not call auth.getUser() here: it throws AuthSessionMissingError.
        return data.session?.user ?? null;
    }

    async function listMine({ limit = 20, offset = 0, unreadOnly = false } = {}) {
        const user = await getAuthenticatedUser();
        if (!user) return [];

        let query = client()
            .from("notifications")
            .select("id, type, title, message, source_module, reference_id, reference_url, metadata, is_read, read_at, remind_at, reminder_sent_at, created_at, campaign:notification_campaigns!notifications_campaign_id_fkey(title,message,reference_url)")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .range(offset, offset + limit - 1);
        if (unreadOnly) query = query.eq("is_read", false);
        const { data, error } = await query;

        if (error) throw error;
        return (data ?? []).map(item => ({
            ...item,
            title: item.title ?? item.campaign?.title ?? "Notification",
            message: item.message ?? item.campaign?.message ?? "",
            reference_url: item.reference_url ?? item.campaign?.reference_url ?? null
        }));
    }

    async function create(notification) {
        const user = await getAuthenticatedUser();
        if (!user) throw new Error("An authenticated user is required.");

        const payload = {
            ...notification,
            user_id: user.id,
            actor_id: user.id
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
        const user = await getAuthenticatedUser();
        if (!user) throw new Error("An authenticated user is required.");

        const { error } = await client()
            .from("notifications")
            .update({ is_read: true, read_at: new Date().toISOString() })
            .eq("id", notificationId)
            .eq("user_id", user.id);

        if (error) throw error;
    }

    async function markAsUnread(notificationId) {
        const user = await getAuthenticatedUser();
        if (!user) throw new Error("An authenticated user is required.");

        const { error } = await client()
            .from("notifications")
            .update({ is_read: false, read_at: null })
            .eq("id", notificationId)
            .eq("user_id", user.id);

        if (error) throw error;
    }

    async function setReminder(notificationId, remindAt) {
        const user = await getAuthenticatedUser();
        if (!user) throw new Error("An authenticated user is required.");

        const date = new Date(remindAt);
        if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) {
            throw new Error("Reminder time must be in the future.");
        }

        const { error } = await client()
            .from("notifications")
            .update({ remind_at: date.toISOString(), reminder_sent_at: null })
            .eq("id", notificationId)
            .eq("user_id", user.id);

        if (error) throw error;
    }

    async function clearReminder(notificationId) {
        const user = await getAuthenticatedUser();
        if (!user) throw new Error("An authenticated user is required.");

        const { error } = await client()
            .from("notifications")
            .update({ remind_at: null, reminder_sent_at: null })
            .eq("id", notificationId)
            .eq("user_id", user.id);

        if (error) throw error;
    }

    async function processDueReminders() {
        const user = await getAuthenticatedUser();
        if (!user) return [];

        const now = new Date().toISOString();
        const { data, error } = await client()
            .from("notifications")
            .update({
                is_read: false,
                read_at: null,
                reminder_sent_at: now
            })
            .eq("user_id", user.id)
            .not("remind_at", "is", null)
            .is("reminder_sent_at", null)
            .lte("remind_at", now)
            .select("id");

        if (error) throw error;
        return (data ?? []).map(item => item.id);
    }

    async function processDueCampaigns() {
        const { data, error } = await client().rpc("dispatch_due_notification_campaigns");
        if (error) throw error;
        return Number(data ?? 0);
    }

    async function markAllAsRead() {
        const user = await getAuthenticatedUser();
        if (!user) throw new Error("An authenticated user is required.");

        const { error } = await client()
            .from("notifications")
            .update({ is_read: true, read_at: new Date().toISOString() })
            .eq("user_id", user.id)
            .eq("is_read", false);

        if (error) throw error;
    }

    return Object.freeze({ listMine, create, markAsRead, markAsUnread, setReminder, clearReminder, processDueReminders, processDueCampaigns, markAllAsRead });
})();
