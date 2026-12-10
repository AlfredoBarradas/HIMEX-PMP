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

                    const stateButton = document.createElement("button");
                    stateButton.type = "button";
                    stateButton.textContent = item.is_read ? "Mark as unread" : "Mark as read";
                    stateButton.addEventListener("click", () => toggleReadState(item));
                    actions.appendChild(stateButton);

                    const reminder = document.createElement("details");
                    reminder.className = "notification-reminder";
                    const reminderTrigger = document.createElement("summary");
                    reminderTrigger.textContent = item.reminder_sent_at ? "Reminder due" : item.remind_at ? "Reminder set" : "Remind me";
                    reminder.appendChild(reminderTrigger);

                    const reminderPanel = document.createElement("div");
                    reminderPanel.className = "notification-reminder-panel";
                    const reminderLabel = document.createElement("label");
                    reminderLabel.textContent = item.remind_at
                        ? `${item.reminder_sent_at ? "Reminder surfaced" : "Scheduled"}: ${new Date(item.remind_at).toLocaleString()}`
                        : "Remind me in";
                    reminderPanel.appendChild(reminderLabel);

                    const quickRow = document.createElement("div");
                    quickRow.className = "notification-reminder-quick-row";

                    const minutesField = document.createElement("label");
                    minutesField.className = "notification-reminder-field";
                    minutesField.textContent = "Minutes";
                    const minutesSelect = document.createElement("select");
                    minutesSelect.className = "notification-reminder-select";
                    [[0, "0 min"], [5, "5 min"], [10, "10 min"], [20, "20 min"], [30, "30 min"], [45, "45 min"]]
                        .forEach(([value, label]) => {
                            const option = document.createElement("option");
                            option.value = String(value);
                            option.textContent = label;
                            minutesSelect.appendChild(option);
                        });
                    minutesField.appendChild(minutesSelect);

                    const hoursField = document.createElement("label");
                    hoursField.className = "notification-reminder-field";
                    hoursField.textContent = "Hours";
                    const hoursSelect = document.createElement("select");
                    hoursSelect.className = "notification-reminder-select";
                    [[0, "0 hr"], [1, "1 hr"], [4, "4 hr"]]
                        .forEach(([value, label]) => {
                            const option = document.createElement("option");
                            option.value = String(value);
                            option.textContent = label;
                            hoursSelect.appendChild(option);
                        });
                    hoursField.appendChild(hoursSelect);
                    quickRow.append(minutesField, hoursField);

                    const quickButton = document.createElement("button");
                    quickButton.type = "button";
                    quickButton.textContent = "Set reminder";
                    quickButton.addEventListener("click", async () => {
                        const totalMinutes = Number(minutesSelect.value) + Number(hoursSelect.value) * 60;
                        if (totalMinutes === 0) {
                            message.textContent = "Choose a time greater than zero.";
                            return;
                        }
                        await saveReminder(item, new Date(Date.now() + totalMinutes * 60000));
                        reminder.open = false;
                    });
                    reminderPanel.append(quickRow, quickButton);

                    const customLabel = document.createElement("label");
                    customLabel.textContent = "Or choose date and time";
                    const customInput = document.createElement("input");
                    customInput.type = "datetime-local";
                    customInput.className = "notification-reminder-datetime";
                    const localMin = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
                    customInput.min = localMin.toISOString().slice(0, 16);
                    const customButton = document.createElement("button");
                    customButton.type = "button";
                    customButton.textContent = "Save date and time";
                    customButton.addEventListener("click", async () => {
                        if (!customInput.value) {
                            message.textContent = "Choose a reminder date and time.";
                            return;
                        }
                        await saveReminder(item, new Date(customInput.value));
                        reminder.open = false;
                    });
                    reminderPanel.append(customLabel, customInput, customButton);

                    if (item.remind_at) {
                        const clearButton = document.createElement("button");
                        clearButton.type = "button";
                        clearButton.className = "notification-reminder-clear";
                        clearButton.textContent = "Remove reminder";
                        clearButton.addEventListener("click", async () => {
                            try {
                                await NotificationService.clearReminder(item.id);
                                item.remind_at = null;
                                item.reminder_sent_at = null;
                                render();
                            } catch (error) {
                                console.error("Unable to remove reminder:", error);
                                message.textContent = "Unable to remove this reminder.";
                            }
                        });
                        reminderPanel.appendChild(clearButton);
                    }
                    reminder.appendChild(reminderPanel);
                    actions.appendChild(reminder);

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
            ? "There are unread notifications waiting for you."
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

    async function toggleReadState(item) {
        try {
            if (item.is_read) {
                await NotificationService.markAsUnread(item.id);
                item.is_read = false;
                item.read_at = null;
            } else {
                await NotificationService.markAsRead(item.id);
                item.is_read = true;
                item.read_at = new Date().toISOString();
            }
            render();
        } catch (error) {
            console.error("Unable to update notification read state:", error);
            message.textContent = "Unable to update this notification.";
        }
    }

    async function saveReminder(item, remindAt) {
        try {
            await NotificationService.setReminder(item.id, remindAt);
            item.remind_at = remindAt.toISOString();
            item.reminder_sent_at = null;
            message.textContent = "Reminder saved.";
            render();
        } catch (error) {
            console.error("Unable to save notification reminder:", error);
            message.textContent = error.message || "Unable to save this reminder.";
        }
    }

    async function processDueReminders() {
        const now = Date.now();
        const due = rows.filter(item =>
            item.remind_at &&
            !item.reminder_sent_at &&
            new Date(item.remind_at).getTime() <= now
        );
        for (const item of due) {
            try {
                await NotificationService.completeReminder(item.id);
                item.is_read = false;
                item.read_at = null;
                item.reminder_sent_at = new Date().toISOString();
                message.textContent = `Reminder: ${item.title}`;
                render();
            } catch (error) {
                console.error("Unable to surface reminder:", error);
            }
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
        await processDueReminders();
        window.setInterval(processDueReminders, 15000);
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