(() => {
    const form = document.getElementById("campaign-form");
    if (!form) return;

    const audienceSelect = document.getElementById("campaign-audience");
    const deliverySelect = document.getElementById("campaign-delivery");
    const customField = document.getElementById("campaign-custom-field");
    const usersField = document.getElementById("campaign-users-field");
    const groupsField = document.getElementById("campaign-groups-field");
    const groupsSelect = document.getElementById("campaign-groups");
    const roleCache = new Map(), userCache = new Map();
    let savedGroups = [];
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
        await Promise.all([loadRoles(), loadUsers(), loadGroups(), loadCampaigns()]);
        document.body.classList.remove("auth-pending");
    }

    function bindEvents() {
        audienceSelect.addEventListener("change", updateAudienceFields);
        deliverySelect.addEventListener("change", updateDeliveryFields);
        rolesSelect.addEventListener("change", renderRecipientPreview);
        usersSelect.addEventListener("change", renderRecipientPreview);
        groupsSelect.addEventListener("change", renderRecipientPreview);
        document.getElementById("recipient-search").addEventListener("input", renderRecipientPreview);
        document.getElementById("save-audience-group").addEventListener("click", saveAudienceGroup);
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
        groupsField.hidden = !custom;
        document.getElementById("recipient-preview").hidden = !custom;
        if (custom) renderRecipientPreview();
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
        roleCache.clear();
        (data ?? []).forEach(role => { roleCache.set(String(role.id),role.name); rolesSelect.add(new Option(role.name,String(role.id))); });
    }

    async function loadUsers() {
        const { data, error } = await supabaseClient.from("user_profiles")
            .select("id, employee_number, full_name, role_id, roles(name, active)")
            .eq("active", true).order("employee_number");
        if (error) throw error;
        usersSelect.replaceChildren();
        userCache.clear();
        (data ?? []).filter(user => user.roles?.active !== false).forEach(user => {
            userCache.set(user.id,user);
            const label = [user.employee_number,user.full_name,user.roles?.name].filter(Boolean).join(" · ");
            usersSelect.add(new Option(label,user.id));
        });
    }

    async function loadGroups() {
        const {data,error}=await supabaseClient.from("notification_audience_groups").select("id,name,role_ids").eq("active",true).order("name");
        if(error) throw error;
        savedGroups=data||[]; groupsSelect.replaceChildren();
        savedGroups.forEach(g=>groupsSelect.add(new Option(g.name,g.id)));
        const host=document.getElementById("saved-groups-list");host.replaceChildren();
        savedGroups.forEach(g=>{const p=document.createElement("p");p.className="notification-saved-group";p.textContent=g.name+" · "+g.role_ids.map(id=>roleCache.get(String(id))||"Inactive role").join(", ");host.appendChild(p);});
    }
    async function saveAudienceGroup() {
        const name=document.getElementById("audience-group-name").value.trim();
        const roleIds=[...rolesSelect.selectedOptions].map(o=>Number(o.value));
        if(!name||!roleIds.length){showMessage("Enter a name and select at least one role.","error");return;}
        try{const {error}=await supabaseClient.rpc("save_notification_audience_group",{p_id:null,p_name:name,p_role_ids:roleIds});if(error)throw error;
        document.getElementById("audience-group-name").value="";await loadGroups();showMessage("Dynamic group saved.","success");}
        catch(e){showMessage(e.message||"Unable to save group.","error");}
    }
    function resolveRecipients(){
        const roleIds=[...rolesSelect.selectedOptions].map(o=>String(o.value));
        const groupIds=[...groupsSelect.selectedOptions].map(o=>o.value);
        const selectedRoles=new Set(roleIds);
        savedGroups.filter(g=>groupIds.includes(g.id)).forEach(g=>g.role_ids.forEach(id=>selectedRoles.add(String(id))));
        const direct=[...usersSelect.selectedOptions].map(o=>o.value);
        const out=new Map();
        userCache.forEach(user=>{
            const byRole=selectedRoles.has(String(user.role_id));
            if(byRole||direct.includes(user.id)) out.set(user.id,{user,source:byRole&&direct.includes(user.id)?"Role/group + individual":byRole?"Dynamic role/group":"Individual"});
        });
        return [...out.values()];
    }
    function renderRecipientPreview(){
        if(audienceSelect.value!=="custom")return;
        const q=document.getElementById("recipient-search").value.toLowerCase();
        const recipients=resolveRecipients();
        document.getElementById("recipient-total").textContent=recipients.length+" unique users";
        const body=document.getElementById("recipient-preview-body");body.replaceChildren();
        recipients.filter(x=>[x.user.employee_number,x.user.full_name,x.user.roles?.name].some(v=>String(v||"").toLowerCase().includes(q))).forEach(({user,source})=>{
            const tr=document.createElement("tr");
            [user.employee_number,user.full_name,user.roles?.name,source].forEach(v=>{const td=document.createElement("td");td.textContent=v||"—";tr.appendChild(td);});
            const td=document.createElement("td"),btn=document.createElement("button");btn.type="button";btn.className="notification-cancel-button";btn.textContent="Remove";
            btn.addEventListener("click",()=>{const op=[...usersSelect.options].find(o=>o.value===user.id);if(op)op.selected=false;renderRecipientPreview();});
            td.appendChild(btn);tr.appendChild(td);body.appendChild(tr);
        });
    }
    async function submitCampaign(event) {
        event.preventDefault();
        clearMessage();

        const audience = audienceSelect.value;
        const roleIds = [...rolesSelect.selectedOptions].map(option => Number(option.value));
        const recipientIds = [...usersSelect.selectedOptions].map(option => option.value);
        const groupIds=[...groupsSelect.selectedOptions].map(o=>o.value);
        if (audience === "custom" && !roleIds.length && !recipientIds.length && !groupIds.length) {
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
            p_group_ids: audience === "custom" ? groupIds : [],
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
