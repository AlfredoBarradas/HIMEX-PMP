(() => {
    const PAGE_SIZE = 20;
    const timeline = document.getElementById("notifications-timeline");
    if (!timeline || !window.NotificationService) return;

    const summary = document.getElementById("notifications-summary");
    const loadMoreButton = document.getElementById("notifications-load-more");
    const markAllButton = document.getElementById("notifications-mark-all");
    const message = document.getElementById("notifications-page-message");
    let rows = [];
    let offset = 0;
    let hasMore = true;
    let activeFilter = "all";
    let loading = false;

    const safeUrl = value => {
        if (typeof value !== "string") return null;
        if (value.startsWith("/") && !value.startsWith("//")) return value;
        if (value.startsWith("https://")) return value;
        return null;
    };

    const dateKey = value => {
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? "unknown" : date.toLocaleDateString(undefined, {year:"numeric", month:"long", day:"numeric"});
    };

    function render() {
        const visible = rows.filter(item => activeFilter === "all" || (activeFilter === "unread" ? !item.is_read : item.is_read));
        timeline.replaceChildren();

        if (!visible.length) {
            const empty = document.createElement("p");
            empty.className = "notifications-page-state";
            empty.textContent = rows.length ? "No notifications match this filter." : "You're all caught up. No notifications yet.";
            timeline.appendChild(empty);
        } else {
            const groups = new Map();
            visible.forEach(item => {
                const key = dateKey(item.created_at);
                if (!groups.has(key)) groups.set(key, []);
                groups.get(key).push(item);
            });

            groups.forEach((items, date) => {
                const section = document.createElement("section");
                section.className = "notifications-day";
                const heading = document.createElement("h3");
                heading.className = "notifications-day-date";
                heading.textContent = date;
                const list = document.createElement("div");
                list.className = "notifications-day-items";

                items.forEach(item => {
                    const card = document.createElement("article");
                    card.className = `notification-timeline-item ${item.is_read ? "is-read" : "is-unread"}`;
                    const top = document.createElement("div");
                    top.className = "notification-timeline-top";
                    const title = document.createElement("h4");
                    title.className = "notification-timeline-title";
                    title.textContent = item.title;
                    const status = document.createElement("span");
                    status.className = "notification-status";
                    status.textContent = item.is_read ? "Read" : "Unread";
                    top.append(title, status);

                    const body = document.createElement("p");
                    body.className = "notification-timeline-message";
                    body.textContent = item.message;

                    const meta = document.createElement("div");
                    meta.className = "notification-timeline-meta";
                    const time = document.createElement("time");
                    time.dateTime = item.created_at;
                    time.textContent = new Date(item.created_at).toLocaleTimeString([], {hour:"2-digit", minute:"2-digit"});
                    const source = document.createElement("span");
                    source.textContent = item.source_module || "System";
                    meta.append(time, source);
                    card.append(top, body, meta);

                    const actions = document.createElement("div");
                    actions.className = "notification-timeline-actions";
                    if (!item.is_read) {
                        const read = document.createElement("button");
                        read.type = "button";
                        read.textContent = "Mark as read";
                        read.addEventListener("click", () => markOne(item));
                        actions.appendChild(read);
                    }
                    const url = safeUrl(item.reference_url);
                    if (url) {
                        const link = document.createElement("a");
                        link.className = "notification-timeline-link";
                        link.href = url;
                        link.textContent = "Open";
                        link.addEventListener("click", async event => {
                            if (!item.is_read) {
                                event.preventDefault();
                                await markOne(item);
                                window.location.assign(url);
                            }
                        });
                        actions.appendChild(link);
                    }
                    if (actions.childElementCount) card.appendChild(actions);
                    list.appendChild(card);
                });
                section.append(heading, list);
                timeline.appendChild(section);
            });
        }

        const unread = rows.filter(item => !item.is_read).length;
        summary.textContent = `${rows.length} notifications · ${unread} unread`;

        const unreadCount = document.getElementById("notifications-unread-count");
        const overviewTitle = document.getElementById("notifications-overview-title");
        const overviewDescription = document.getElementById("notifications-overview-description");
        if (unreadCount) unreadCount.textContent = String(unread);
        if (overviewTitle) overviewTitle.textContent = unread
            ? "You have pending notifications"
            : "You're all caught up!";
        if (overviewDescription) overviewDescription.textContent = unread
            ? `You have ${unread} unread notification${unread === 1 ? "" : "s"} to review.`
            : "There are no pending notifications. Enjoy the rest of your day!";
        loadMoreButton.hidden = !hasMore;
    }

    async function loadNextPage() {
        if (loading || !hasMore) return;
        loading = true;
        loadMoreButton.disabled = true;
        try {
            const page = await NotificationService.listMine({limit: PAGE_SIZE, offset});
            rows = rows.concat(page);
            offset += page.length;
            hasMore = page.length === PAGE_SIZE;
            render();
        } catch (error) {
            console.error("Unable to load notification history:", error);
            message.textContent = "Unable to load notification history. Please try again.";
        } finally {
            loading = false;
            loadMoreButton.disabled = false;
        }
    }

    async function markOne(item) {
        try {
            await NotificationService.markAsRead(item.id);
            item.is_read = true;
            item.read_at = new Date().toISOString();
            render();
        } catch (error) {
            console.error("Unable to mark notification as read:", error);
            message.textContent = "Unable to update this notification.";
        }
    }

    document.querySelectorAll(".notifications-filter").forEach(button => {
        button.addEventListener("click", () => {
            activeFilter = button.dataset.filter;
            document.querySelectorAll(".notifications-filter").forEach(option => {
                const active = option === button;
                option.classList.toggle("is-active", active);
                option.setAttribute("aria-pressed", String(active));
            });
            render();
        });
    });

    loadMoreButton.addEventListener("click", loadNextPage);
    markAllButton.addEventListener("click", async () => {
        markAllButton.disabled = true;
        try {
            await NotificationService.markAllAsRead();
            rows = rows.map(item => ({...item, is_read:true, read_at:new Date().toISOString()}));
            render();
            message.textContent = "All notifications marked as read.";
        } catch (error) {
            console.error("Unable to mark all notifications as read:", error);
            message.textContent = "Unable to update notifications.";
        } finally {
            markAllButton.disabled = false;
        }
    });

    (async () => {
        const auth = await initializeSupabaseAuth();
        if (!auth?.user) return;
        await loadNextPage();
        supabaseClient.channel(`notification-history-${auth.user.id}`)
            .on("postgres_changes", {event:"*", schema:"public", table:"notifications", filter:`user_id=eq.${auth.user.id}`}, async () => {
                rows = [];
                offset = 0;
                hasMore = true;
                await loadNextPage();
            })
            .subscribe();
    })();
})();