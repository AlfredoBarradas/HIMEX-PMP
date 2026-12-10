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

            const fullName = authData.profile.full_name || authData.user.email || "User";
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

    function updateBreadcrumb() {
        const breadcrumb = document.getElementById("breadcrumb");
        if (!breadcrumb) return;

        const path = window.location.pathname.replace(/\/+$/, "").split("/").filter(Boolean);
        const routes = {
            main: "Management Center", production: "Production", efficiency: "Efficiency",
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

    loadTopbar();
})();