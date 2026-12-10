(() => {
    const form = document.getElementById("campaign-form");
    if (!form) return;

    const audienceSelect = document.getElementById("campaign-audience");
    const deliverySelect = document.getElementById("campaign-delivery");
    const customField = document.getElementById("campaign-custom-field");
    const usersField = document.getElementById("campaign-users-field");
    const scheduleField = document.getElementById("campaign-schedule-field");
    const rolesSelect = document.getElementById("campaign-roles");
    const usersSelect = document.getElementById("campaign-users");
    const submitButton = document.getElementById("campaign-submit");
    const message = document.getElementById("campaign-form-message");
    const tableBody = document.getElementById("campaign-table-body");
    const scheduleInput = document.getElementById("campaign-scheduled-at");
    let campaigns = [];

    async function initializePage() {
        const authData = await requireAuth();
        if (!authData?.user || !isAdmin()) {
            window.location.replace("/");
            return;
        }

        const localNow = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
        scheduleInput.min = localNow.toISOString().slice(0, 16);
        bindEvents();
        await Promise.all([loadRoles(), loadUsers(), loadCampaigns()]);
        document.body.classList.remove("auth-pending");
    }

    function bindEvents() {
        audienceSelect.addEventListener("change", updateAudienceFields);
        deliverySelect.addEventListener("change", updateDeliveryFields);
        form.addEventListener("submit", submitCampaign);
        form.addEventListener("reset", () => window.setTimeout(() => {
            updateAudienceFields();
            updateDeliveryFields();
            clearMessage();
        }, 0));
        document.getElementById("campaign-refresh").addEventListener("click", loadCampaigns);
        tableBody.addEventListener("click", handleCampaignAction);
        updateAudienceFields();
        updateDeliveryFields();
    }

    function updateAudienceFields() {
        const custom = audienceSelect.value === "custom";
        customField.hidden = !custom;
        usersField.hidden = !custom;
    }

    function updateDeliveryFields() {
        const scheduled = deliverySelect.value === "scheduled";
        scheduleField.hidden = !scheduled;
        scheduleInput.required = scheduled;
        submitButton.textContent = scheduled ? "Schedule notification" : "Publish notification";
    }

    async function loadRoles() {
        const { data, error } = await supabaseClient.from("roles")
            .select("id, name").eq("active", true).order("name");
        if (error) throw error;
        rolesSelect.replaceChildren();
        (data ?? []).forEach(role => rolesSelect.add(new Option(role.name, String(role.id))));
    }

    async function loadUsers() {
        const { data, error } = await supabaseClient.from("user_profiles")
            .select("id, employee_number, full_name, roles(name, active)")
            .eq("active", true).order("employee_number");
        if (error) throw error;
        usersSelect.replaceChildren();
        (data ?? []).filter(user => user.roles?.active !== false).forEach(user => {
            const label = [user.employee_number, user.full_name, user.roles?.name].filter(Boolean).join(" · ");
            usersSelect.add(new Option(label, user.id));
        });
    }

    async function submitCampaign(event) {
        event.preventDefault();
        clearMessage();

        const audience = audienceSelect.value;
        const roleIds = [...rolesSelect.selectedOptions].map(option => Number(option.value));
        const recipientIds = [...usersSelect.selectedOptions].map(option => option.value);
        if (audience === "custom" && !roleIds.length && !recipientIds.length) {
            showMessage("Select at least one role or individual user.", "error");
            return;
        }

        let scheduledAt = null;
        if (deliverySelect.value === "scheduled") {
            if (!scheduleInput.value) {
                showMessage("Choose a publication date and time.", "error");
                return;
            }
            scheduledAt = new Date(scheduleInput.value);
            if (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) {
                showMessage("The publication time must be in the future.", "error");
                return;
            }
            scheduledAt = scheduledAt.toISOString();
        }

        const formData = new FormData(form);
        const referenceUrl = String(formData.get("reference_url") ?? "").trim() || null;
        if (referenceUrl && !(referenceUrl.startsWith("/") && !referenceUrl.startsWith("//")) && !referenceUrl.startsWith("https://")) {
            showMessage("Use a relative path or an HTTPS link.", "error");
            return;
        }

        const payload = {
            p_type: formData.get("type"),
            p_title: String(formData.get("title")).trim(),
            p_message: String(formData.get("message")).trim(),
            p_source_module: String(formData.get("source_module") || "announcement").trim(),
            p_reference_url: referenceUrl,
            p_audience_type: audience,
            p_role_ids: audience === "custom" ? roleIds : [],
            p_recipient_ids: audience === "custom" ? recipientIds : [],
            p_scheduled_at: scheduledAt
        };

        submitButton.disabled = true;
        submitButton.textContent = scheduledAt ? "Scheduling..." : "Publishing...";
        try {
            const { data, error } = await supabaseClient.rpc("create_notification_campaign", payload);
            if (error) throw error;
            const campaign = Array.isArray(data) ? data[0] : data;
            if (!campaign) throw new Error("The campaign was not created.");

            if (campaign.status === "failed") {
                showMessage("The campaign was created but delivery failed. Review the campaign history.", "error");
            } else if (campaign.status === "scheduled") {
                showMessage("Notification scheduled successfully.", "success");
            } else {
                showMessage(`Notification published to ${campaign.recipient_count} active user(s).`, "success");
            }

            form.reset();
            await loadCampaigns();
        } catch (error) {
            console.error("Unable to create notification campaign:", error);
            showMessage(error.message || "Unable to create this notification.", "error");
        } finally {
            submitButton.disabled = false;
            updateDeliveryFields();
        }
    }

    async function loadCampaigns() {
        tableBody.innerHTML = '<tr><td colspan="6">Loading campaigns...</td></tr>';
        const { data, error } = await supabaseClient.from("notification_campaigns")
            .select("id, title, message, audience_type, role_ids, recipient_ids, status, recipient_count, scheduled_at, sent_at, created_at, failure_message")
            .order("created_at", { ascending: false }).limit(100);
        if (error) {
            console.error("Unable to load notification campaigns:", error);
            tableBody.innerHTML = '<tr><td colspan="6" class="notification-campaign-empty">Unable to load campaign history.</td></tr>';
            return;
        }
        campaigns = data ?? [];
        renderCampaigns();
    }

    function renderCampaigns() {
        tableBody.replaceChildren();
        if (!campaigns.length) {
            const row = document.createElement("tr");
            const cell = document.createElement("td");
            cell.colSpan = 6;
            cell.className = "notification-campaign-empty";
            cell.textContent = "No campaigns created yet.";
            row.appendChild(cell);
            tableBody.appendChild(row);
            return;
        }

        campaigns.forEach(campaign => {
            const row = document.createElement("tr");
            const notificationCell = document.createElement("td");
            const title = document.createElement("span");
            title.className = "notification-campaign-title";
            title.textContent = campaign.title;
            const subtitle = document.createElement("span");
            subtitle.className = "notification-campaign-subtitle";
            subtitle.textContent = campaign.message;
            notificationCell.append(title, subtitle);

            const audienceCell = document.createElement("td");
            const selectedRoleNames = (campaign.role_ids ?? [])
                .map(id => rolesSelect.querySelector(`option[value="${id}"]`)?.textContent)
                .filter(Boolean);
            const individualCount = campaign.recipient_ids?.length ?? 0;
            audienceCell.textContent = campaign.audience_type === "all"
                ? "All active users"
                : [
                    ...selectedRoleNames,
                    individualCount ? `${individualCount} individual user(s)` : ""
                ].filter(Boolean).join(" + ") || "Custom audience";

            const statusCell = document.createElement("td");
            const status = document.createElement("span");
            status.className = "notification-campaign-status";
            status.dataset.status = campaign.status;
            status.textContent = campaign.status;
            statusCell.appendChild(status);

            const countCell = document.createElement("td");
            countCell.textContent = String(campaign.recipient_count ?? 0);

            const dateCell = document.createElement("td");
            const dateValue = campaign.sent_at || campaign.scheduled_at || campaign.created_at;
            dateCell.textContent = dateValue ? new Date(dateValue).toLocaleString() : "—";
            if (campaign.failure_message) {
                const failure = document.createElement("span");
                failure.className = "notification-campaign-subtitle";
                failure.textContent = campaign.failure_message;
                dateCell.appendChild(failure);
            }

            const actionsCell = document.createElement("td");
            if (campaign.status === "scheduled") {
                const cancel = document.createElement("button");
                cancel.type = "button";
                cancel.className = "notification-cancel-button";
                cancel.dataset.action = "cancel";
                cancel.dataset.id = campaign.id;
                cancel.textContent = "Cancel";
                actionsCell.appendChild(cancel);
            } else {
                actionsCell.textContent = "—";
            }
            row.append(notificationCell, audienceCell, statusCell, countCell, dateCell, actionsCell);
            tableBody.appendChild(row);
        });
    }

    async function handleCampaignAction(event) {
        const button = event.target.closest('[data-action="cancel"]');
        if (!button) return;
        if (!window.confirm("Cancel this scheduled notification?")) return;
        button.disabled = true;
        try {
            const { data, error } = await supabaseClient.rpc("cancel_notification_campaign", { p_campaign_id: button.dataset.id });
            if (error) throw error;
            if (!data) throw new Error("This campaign can no longer be cancelled.");
            await loadCampaigns();
            showMessage("Scheduled notification cancelled.", "success");
        } catch (error) {
            console.error("Unable to cancel notification campaign:", error);
            showMessage(error.message || "Unable to cancel this campaign.", "error");
            button.disabled = false;
        }
    }

    function showMessage(text, type) {
        message.textContent = text;
        message.className = `notification-manager-message is-${type}`;
    }

    function clearMessage() {
        message.textContent = "";
        message.className = "notification-manager-message";
    }

    initializePage().catch(error => {
        console.error("Notification manager initialization failed:", error);
        showMessage(error.message || "Unable to initialize notification manager.", "error");
        document.body.classList.remove("auth-pending");
    });
})();
