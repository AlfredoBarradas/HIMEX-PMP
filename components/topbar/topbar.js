(() => {
    async function loadTopbar() {
        const container = document.getElementById("topbar-container");
        if (!container) return;

        try {
            const response = await fetch("/components/topbar/topbar.html");
            if (!response.ok) throw new Error(`Topbar request failed: ${response.status}`);
            container.innerHTML = await response.text();

            initializeSidebarToggle();
            initializeUserMenu();

            const pageName = document.body.dataset.page;
            const pageTitle = document.getElementById("page-title");
            const description = document.getElementById("page-description");
            if (pageTitle) pageTitle.textContent = document.body.dataset.pageTitle ?? pageName ?? "";
            if (description) description.textContent = document.body.dataset.pageDescription ?? "";
            updateBreadcrumb();

            const authData = await initializeSupabaseAuth();
            if (!authData?.user || !authData.profile || !authData.roleData) return;

            const fullName = authData.profile.full_name || "User";
            const nameElement = document.getElementById("current-user-name");
            const roleElement = document.getElementById("current-user-role");
            const avatarElement = document.getElementById("current-user-avatar");
            if (nameElement) nameElement.textContent = fullName;
            if (roleElement) roleElement.textContent = authData.roleData.name ?? "";
            if (avatarElement) {
                const initials = fullName.trim().split(/\s+/).filter(Boolean).slice(0, 2)
                    .map(part => Array.from(part)[0]).join("").toLocaleUpperCase();
                avatarElement.textContent = initials || "U";
                avatarElement.setAttribute("aria-label", `User avatar: ${initials || "U"}`);
            }

            await loadNotificationService();
            initializeNotifications(authData);
        } catch (error) {
            console.error("Error loading topbar:", error);
        }
    }

    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "/components/topbar/topbar.css";
    document.head.appendChild(link);

    function initializeSidebarToggle() {
        const toggle = document.getElementById("sidebar-toggle");
        if (!toggle) return;
        toggle.addEventListener("click", () => {
            const isOpen = document.body.classList.toggle("sidebar-open");
            toggle.setAttribute("aria-expanded", String(isOpen));
            toggle.setAttribute("aria-label", isOpen ? "Close menu" : "Open menu");
        });
    }

    function initializeUserMenu() {
        const root = document.getElementById("user-menu");
        const trigger = document.getElementById("user-menu-trigger");
        const dropdown = document.getElementById("user-menu-dropdown");
        const logout = document.getElementById("user-logout-button");
        if (!root || !trigger || !dropdown) return;

        const setOpen = open => {
            dropdown.hidden = !open;
            trigger.setAttribute("aria-expanded", String(open));
            root.classList.toggle("is-open", open);
        };

        trigger.addEventListener("click", () => setOpen(dropdown.hidden));
        document.addEventListener("click", event => {
            if (!root.contains(event.target)) setOpen(false);
        });
        document.addEventListener("keydown", event => {
            if (event.key === "Escape" && !dropdown.hidden) {
                setOpen(false);
                trigger.focus();
            }
        });
        dropdown.querySelectorAll("a, button").forEach(item => {
            item.addEventListener("click", event => {
                if (item.id === "language-button") return;
                setOpen(false);
            });
        });

        logout?.addEventListener("click", async () => {
            logout.disabled = true;
            try {
                const success = await signOutUser();
                if (success) window.location.replace("/auth/");
                else logout.disabled = false;
            } catch (error) {
                console.error("Logout failed:", error);
                logout.disabled = false;
            }
        });
    }

    function loadNotificationService() {
        if (window.NotificationService) return Promise.resolve();

        return new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = "/js/notification-service.js";
            script.onload = resolve;
            script.onerror = () => reject(new Error("Unable to load notification service."));
            document.head.appendChild(script);
        });
    }

    function initializeNotifications(authData) {
        const getLocale = () => ({
            en: "en-US",
            es: "es-MX",
            zh: "zh-CN"
        }[window.i18n?.getLanguage?.()] || "en-US");
        const button = document.getElementById("notifications-button");
        if (!button || !window.NotificationService) return;

        button.setAttribute("aria-expanded", "false");
        button.setAttribute("aria-haspopup", "true");
        button.setAttribute("aria-controls", "notifications-panel");

        const panel = document.createElement("section");
        panel.id = "notifications-panel";
        panel.className = "notifications-panel";
        panel.hidden = true;
        panel.setAttribute("aria-label", "Notifications");
        panel.innerHTML = `
            <div class="notifications-panel-header">
                <div>
                    <h2>Notifications</h2>
                    <span class="notifications-subtitle">Your latest updates</span>
                </div>
                <button type="button" class="notifications-mark-all">Mark all as read</button>
            </div>
            <div class="notifications-list" aria-live="polite">
                <p class="notifications-state">Loading notifications...</p>
            </div>
        `;
        document.getElementById("notifications-menu")?.appendChild(panel) ?? button.insertAdjacentElement("afterend", panel);

        const list = panel.querySelector(".notifications-list");
        const markAllButton = panel.querySelector(".notifications-mark-all");
        const profileNotificationsButton = document.getElementById("user-menu-notifications-link");
        let notifications = [];
        let refreshInProgress = false;
        let reminderPollInProgress = false;

        function updateUnreadCount() {
            const unread = notifications.filter(item => !item.is_read).length;
            button.dataset.unread = String(unread);
            button.classList.toggle("has-unread", unread > 0);
            if (profileNotificationsButton) {
                const count = profileNotificationsButton.querySelector(".user-menu-notification-count");
                if (count) {
                    count.textContent = unread ? String(unread) : "";
                    count.hidden = unread === 0;
                }
                profileNotificationsButton.classList.toggle("has-unread", unread > 0);
            }
            button.setAttribute("aria-label", unread
                ? `Notifications, ${unread} unread`
                : "Notifications");
        }

        function render() {
            list.replaceChildren();
            if (!notifications.length) {
                const empty = document.createElement("p");
                empty.className = "notifications-state";
                empty.textContent = "You're all caught up. No notifications yet.";
                list.appendChild(empty);
                updateUnreadCount();
                return;
            }

            notifications.forEach(item => {
                const entry = document.createElement("article");
                entry.className = `notification-item${item.is_read ? " is-read" : " is-unread"}`;

                const content = document.createElement("div");
                content.className = "notification-content";

                const title = document.createElement("strong");
                title.textContent = item.title;

                const message = document.createElement("p");
                message.textContent = item.message;

                const date = document.createElement("time");
                date.className = "notification-date";
                date.dateTime = item.created_at;
                date.textContent = new Date(item.created_at).toLocaleString(getLocale());

                content.append(title, message, date);
                entry.appendChild(content);

                if (item.reference_url) {
                    const link = document.createElement("a");
                    link.className = "notification-link";
                    link.href = safeNotificationUrl(item.reference_url);
                    link.textContent = "Open →";
                    link.addEventListener("click", async event => {
                        event.preventDefault();
                        if (!item.is_read) {
                            try {
                                await NotificationService.markAsRead(item.id);
                                notifications = notifications.filter(notification => notification.id !== item.id);
                                render();
                            } catch (error) { console.error("Unable to mark notification as read:", error); }
                        }
                        window.location.assign(link.href);
                    });
                    entry.appendChild(link);
                } else if (!item.is_read) {
                    const readButton = document.createElement("button");
                    readButton.type = "button";
                    readButton.className = "notification-link";
                    readButton.textContent = "Mark as read";
                    readButton.addEventListener("click", async () => {
                        try {
                            await NotificationService.markAsRead(item.id);
                            notifications = notifications.filter(notification => notification.id !== item.id);
                            render();
                        } catch (error) {
                            console.error("Unable to mark notification as read:", error);
                        }
                    });
                    entry.appendChild(readButton);
                }

                list.appendChild(entry);
            });
            updateUnreadCount();
        }

        function safeNotificationUrl(url) {
            if (typeof url !== "string") return "/";
            if (url.startsWith("/") && !url.startsWith("//")) return url;
            if (url.startsWith("https://")) return url;
            return "/";
        }

        async function refresh({ showLoading = false, checkReminders = true } = {}) {
            if (refreshInProgress) return;
            refreshInProgress = true;
            if (showLoading) list.innerHTML = '<p class="notifications-state">Loading notifications...</p>';
            try {
                if (checkReminders) {
                    try {
                        await NotificationService.processDueCampaigns();
                    } catch (campaignError) {
                        console.error("Unable to dispatch scheduled notification campaigns:", campaignError);
                    }
                }
                if (checkReminders && !reminderPollInProgress) {
                    reminderPollInProgress = true;
                    try {
                        const surfacedIds = await NotificationService.processDueReminders();
                        if (surfacedIds.length) {
                            button.classList.remove("has-reminder-arrival");
                            void button.offsetWidth;
                            button.classList.add("has-reminder-arrival");
                            window.setTimeout(() => button.classList.remove("has-reminder-arrival"), 5200);
                        }
                    } finally {
                        reminderPollInProgress = false;
                    }
                }
                notifications = await NotificationService.listMine({ limit: 20, unreadOnly: true });
                render();
            } catch (error) {
                console.error("Unable to load notifications:", error);
                if (showLoading) {
                    list.innerHTML = '<p class="notifications-state">Notifications are temporarily unavailable. Check that the notifications table has been created in Supabase.</p>';
                }
                updateUnreadCount();
            } finally {
                refreshInProgress = false;
            }
        }

        async function closePanel() {
            panel.hidden = true;
            button.setAttribute("aria-expanded", "false");
        }

        button.addEventListener("click", async event => {
            event.stopPropagation();
            const opening = panel.hidden;
            document.getElementById("notifications-menu")?.appendChild(panel);
            panel.hidden = !opening;
            button.setAttribute("aria-expanded", String(opening));
            if (opening) await refresh();
        });

        panel.addEventListener("click", event => event.stopPropagation());
        document.addEventListener("click", closePanel);
        document.addEventListener("keydown", event => {
            if (event.key === "Escape" && !panel.hidden) closePanel();
        });

        markAllButton.addEventListener("click", async () => {
            markAllButton.disabled = true;
            try {
                await NotificationService.markAllAsRead();
                notifications = [];
                render();
            } catch (error) {
                console.error("Unable to mark notifications as read:", error);
            } finally {
                markAllButton.disabled = false;
            }
        });

        window.addEventListener("i18n:ready", () => window.i18n?.translatePage(panel));
        window.addEventListener("i18n:change", () => {
            window.i18n?.translatePage(panel);
            panel.querySelectorAll("time.notification-date").forEach(time => {
                time.textContent = new Date(time.dateTime).toLocaleString(getLocale());
            });
        });

        // Realtime keeps the bell and open panel synchronized for this user.
        supabaseClient
            .channel(`notifications-${authData.user.id}`)
            .on("postgres_changes", {
                event: "*",
                schema: "public",
                table: "notifications",
                filter: `user_id=eq.${authData.user.id}`
            }, () => refresh())
            .subscribe();

        // Process overdue reminders on entry and periodically while the app remains open.
        refresh({ showLoading: true });
        window.setInterval(() => refresh({ checkReminders: true }), 30000);
    }

    function updateBreadcrumb() {
        const breadcrumb = document.getElementById("breadcrumb");
        if (!breadcrumb) return;

        const path = window.location.pathname.replace(/\/+$/, "").split("/").filter(Boolean);
        const routes = {
            main: "Management Center", production: "Production", efficiency: "Efficiency", notifications: "Notifications",
            losstime: "Loss Time", scrap: "Scrap", engineering: "Engineering",
            new_models: "NPI", settings: "Settings", profile: "Profile"
        };
        const items = [];
        let currentPath = "";

        path.forEach((segment, index) => {
            currentPath += `/${segment}`;
            items.push({
                label: routes[segment] ?? segment.replace(/_/g, " "),
                href: index === 0 && segment === "main" ? "/" : `${currentPath}/`
            });
        });

        breadcrumb.replaceChildren();
        items.forEach((item, index) => {
            if (index > 0) {
                const separator = document.createElement("span");
                separator.className = "separator";
                separator.textContent = ">";
                breadcrumb.appendChild(separator);
            }
            if (index === items.length - 1) {
                const current = document.createElement("span");
                current.className = "current";
                current.textContent = item.label;
                current.setAttribute("aria-current", "page");
                breadcrumb.appendChild(current);
            } else {
                const link = document.createElement("a");
                link.href = item.href;
                link.textContent = item.label;
                breadcrumb.appendChild(link);
            }
        });
    }

    loadTopbar().catch(error => console.error("Topbar initialization failed:", error));
})();
