(() => {
    const form = document.getElementById("campaign-form");
    if (!form) return;

    const audienceSelect = document.getElementById("campaign-audience");
    const deliverySelect = document.getElementById("campaign-delivery");
    const customField = document.getElementById("campaign-custom-field");
    const usersField = document.getElementById("campaign-users-field");
    const groupsSelect = document.getElementById("campaign-groups");
    const sourceSelect = document.getElementById("audience-source");
    const selectedList = document.getElementById("audience-selected-list");
    const selectedRoleIds = new Set(), selectedUserIds = new Set(), selectedGroupIds = new Set();
    const roleCache = new Map(), userCache = new Map();
    let savedGroups = [];
    const scheduleField = document.getElementById("campaign-schedule-field");
    const rolesSelect = document.getElementById("campaign-roles");
    const usersSelect = document.getElementById("campaign-users");
    const submitButton = document.getElementById("campaign-submit");
    const message = document.getElementById("campaign-form-message");
    const tableBody = document.getElementById("campaign-table-body");
    const scheduleInput = document.getElementById("campaign-scheduled-at");
    const messageInput = document.getElementById("campaign-message");
    const messageCounter = document.getElementById("campaign-message-counter");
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
        await loadRoles();
        await Promise.all([loadUsers(), loadGroups(), loadCampaigns()]);
        document.body.classList.remove("auth-pending");
    }

    function bindEvents() {
        audienceSelect.addEventListener("change", () => {
            syncChoiceButtons("audience", audienceSelect.value);
            updateAudienceFields();
        });
        document.getElementById("campaign-type").addEventListener("change", event => syncChoiceButtons("type", event.target.value));
        document.querySelectorAll("[data-choice-group]").forEach(button => button.addEventListener("click", () => {
            const group = button.dataset.choiceGroup;
            const value = button.dataset.choiceValue;
            if (group === "audience") {
                audienceSelect.value = value;
                audienceSelect.dispatchEvent(new Event("change"));
            } else if (group === "type") {
                const typeSelect = document.getElementById("campaign-type");
                typeSelect.value = value;
                typeSelect.dispatchEvent(new Event("change"));
            } else if (group === "delivery") {
                deliverySelect.value = value;
                deliverySelect.dispatchEvent(new Event("change"));
                if (value === "scheduled" && typeof scheduleInput.showPicker === "function") {
                    try { scheduleInput.showPicker(); } catch (_) { scheduleInput.focus(); }
                }
            }
        }));
        messageInput.addEventListener("input", enforceMessageLimit);
        deliverySelect.addEventListener("change", () => {
            syncChoiceButtons("delivery", deliverySelect.value);
            updateDeliveryFields();
        });
        document.querySelectorAll("[data-audience-source]").forEach(button => button.addEventListener("click", () => {
            sourceSelect.value = button.dataset.audienceSource;
            updateAudienceSource();
        }));
        sourceSelect.addEventListener("change", updateAudienceSource);
        document.getElementById("audience-add").addEventListener("click", addAudienceSelection);
        document.getElementById("audience-remove").addEventListener("click", removeAudienceSelection);
        document.getElementById("save-audience-group").addEventListener("click", saveAudienceGroup);
        form.addEventListener("submit", submitCampaign);
        form.addEventListener("reset", () => window.setTimeout(() => {
            selectedRoleIds.clear();
            selectedUserIds.clear();
            selectedGroupIds.clear();
            renderSelectedAudience();
            syncChoiceButtons("audience", audienceSelect.value);
            syncChoiceButtons("type", document.getElementById("campaign-type").value);
            syncChoiceButtons("delivery", deliverySelect.value);
            updateAudienceFields();
            updateDeliveryFields();
            enforceMessageLimit();
            clearMessage();
        }, 0));
        document.getElementById("campaign-refresh").addEventListener("click", loadCampaigns);
        tableBody.addEventListener("click", handleCampaignAction);
        updateAudienceFields();
        updateDeliveryFields();
    }

    function syncChoiceButtons(group, value) {
        document.querySelectorAll(`[data-choice-group="${group}"]`).forEach(button => {
            const active = button.dataset.choiceValue === value;
            button.classList.toggle("is-active", active);
            button.setAttribute("aria-pressed", String(active));
        });
    }

    function updateAudienceFields() {
        const custom = audienceSelect.value === "custom";
        customField.hidden = !custom;
        usersField.hidden = !custom;
        if (custom) { updateAudienceSource(); renderSelectedAudience(); }
    }

    function updateDeliveryFields() {
        const scheduled = deliverySelect.value === "scheduled";
        scheduleField.hidden = !scheduled;
        scheduleInput.required = scheduled;
        submitButton.textContent = scheduled ? "Schedule notification" : "Publish notification";
    }


    function enforceMessageLimit() {
        const maxWords = 40;
        const maxCharacters = 280;
        let value = messageInput.value;
        if (value.length > maxCharacters) value = value.slice(0, maxCharacters);
        const words = value.trim().match(/\S+/g) || [];
        if (words.length > maxWords) {
            const match = [...value.matchAll(/\S+/g)][maxWords];
            value = value.slice(0, match.index).trimEnd();
        }
        if (messageInput.value !== value) messageInput.value = value;
        const count = (value.trim().match(/\S+/g) || []).length;
        messageCounter.textContent = `${count} / 40 words · ${value.length} / 280 characters`;
        messageCounter.classList.toggle("is-limit", count >= maxWords || value.length >= maxCharacters);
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
        const {data,error}=await supabaseClient.from("notification_audience_groups") .select("id,name,role_ids,user_ids").eq("active",true).order("name");
        if(error) throw error;
        savedGroups=data||[]; groupsSelect.replaceChildren();
        savedGroups.forEach(g=>groupsSelect.add(new Option(g.name,g.id)));
        const host=document.getElementById("saved-groups-list");host.replaceChildren();
        savedGroups.forEach(g=>{const p=document.createElement("p");p.className="notification-saved-group";p.textContent=g.name+" · "+g.role_ids.map(id=>roleCache.get(String(id))||"Inactive role").join(", ");host.appendChild(p);});
    }
    function updateAudienceSource() {
        const type=sourceSelect.value;
        rolesSelect.hidden=type!=="roles"; usersSelect.hidden=type!=="users"; groupsSelect.hidden=type!=="groups";
        document.getElementById("audience-source-title").textContent=type==="roles"?"Available roles":type==="users"?"Available users":"Saved groups";
        document.querySelectorAll("[data-audience-source]").forEach(button=>{
            const active=button.dataset.audienceSource===type;
            button.classList.toggle("is-active",active);
            button.setAttribute("aria-pressed",String(active));
        });
    }
    function addAudienceSelection() {
        const type=sourceSelect.value;
        const select=type==="roles"?rolesSelect:type==="users"?usersSelect:groupsSelect;
        [...select.selectedOptions].forEach(option=>{
            if(type==="roles") selectedRoleIds.add(option.value);
            else if(type==="users") selectedUserIds.add(option.value);
            else selectedGroupIds.add(option.value);
            option.selected=false;
        });
        renderSelectedAudience();
    }
    function removeAudienceSelection() {
        selectedList.querySelectorAll(".notification-builder-item input:checked").forEach(input=>{
            if(input.dataset.type==="role") selectedRoleIds.delete(input.dataset.id);
            if(input.dataset.type==="user") selectedUserIds.delete(input.dataset.id);
            if(input.dataset.type==="group") selectedGroupIds.delete(input.dataset.id);
        });
        renderSelectedAudience();
    }
    function renderSelectedAudience() {
        selectedList.replaceChildren();
        const entries=[
            ...[...selectedRoleIds].map(id=>({type:"role",id,label:roleCache.get(id)||"Inactive role"})),
            ...[...selectedGroupIds].map(id=>({type:"group",id,label:savedGroups.find(g=>g.id===id)?.name||"Unavailable group"})),
            ...[...selectedUserIds].map(id=>({type:"user",id,label:userCache.has(id)?[userCache.get(id).employee_number,userCache.get(id).full_name].filter(Boolean).join(" · "):"Unavailable user"}))
        ];
        entries.forEach(entry=>{
            const row=document.createElement("label");row.className="notification-builder-item";
            const check=document.createElement("input");check.type="checkbox";check.dataset.type=entry.type;check.dataset.id=entry.id;
            const name=document.createElement("span");name.textContent=entry.label;
            const kind=document.createElement("small");kind.textContent=entry.type==="role"?"ROLE":entry.type==="group"?"GROUP":"USER";
            row.append(check,name,kind);selectedList.appendChild(row);
        });
        const count=resolveRecipients().length;
        document.getElementById("recipient-total").textContent=entries.length+" selections · "+count+" users";
        renderRecipientPreview();
        const groupButton=document.getElementById("save-audience-group");
        groupButton.disabled=selectedRoleIds.size===0 && selectedUserIds.size===0;
    }
    async function saveAudienceGroup() {
        const name=document.getElementById("audience-group-name").value.trim();
        const roleIds=[...selectedRoleIds].map(Number);
        const userIds=[...selectedUserIds];
        if(!name||(!roleIds.length&&!userIds.length)){showMessage("Enter a name and add at least one role or user to the selected list.","error");return;}
        try{const {error}=await supabaseClient.rpc("save_notification_audience_group",{p_id:null,p_name:name,p_role_ids:roleIds,p_user_ids:userIds});if(error)throw error;
        document.getElementById("audience-group-name").value="";await loadGroups();showMessage("Dynamic group saved.","success");}
        catch(e){showMessage(e.message||"Unable to save group.","error");}
    }
    function resolveRecipients(){
        const selectedRoles=new Set([...selectedRoleIds]);
        const groupIds=[...selectedGroupIds];
        const groupUsers=new Set();
        savedGroups.filter(g=>groupIds.includes(g.id)).forEach(g=>{
            (g.role_ids||[]).forEach(id=>selectedRoles.add(String(id)));
            (g.user_ids||[]).forEach(id=>groupUsers.add(id));
        });
        const direct=[...selectedUserIds,...groupUsers];
        const out=new Map();
        userCache.forEach(user=>{
            const byRole=selectedRoles.has(String(user.role_id));
            if(byRole||direct.includes(user.id)) out.set(user.id,{user,source:byRole&&direct.includes(user.id)?"Role/group + individual":byRole?"Dynamic role/group":"Individual"});
        });
        return [...out.values()];
    }
    function renderRecipientPreview(){
        const host=document.getElementById("audience-recipient-preview");
        const recipients=resolveRecipients();
        host.replaceChildren();
        document.getElementById("recipient-preview-total").textContent=recipients.length+" users";
        if(!recipients.length){
            const empty=document.createElement("div");empty.className="notification-recipient-empty";empty.textContent="Final users will appear here";host.appendChild(empty);return;
        }
        recipients.forEach(({user,source})=>{
            const item=document.createElement("div");item.className="notification-recipient-preview-item";
            const name=document.createElement("span");name.textContent=user.full_name||"Unnamed user";
            const role=document.createElement("small");role.textContent=user.roles?.name||"No role";
            item.append(name,role);host.appendChild(item);
        });
    }
    async function submitCampaign(event) {
        event.preventDefault();
        clearMessage();

        enforceMessageLimit();
        const wordCount = (messageInput.value.trim().match(/\S+/g) || []).length;
        if (wordCount > 40 || messageInput.value.length > 280) {
            showMessage("The message cannot exceed 40 words or 280 characters.", "error");
            return;
        }

        const audience = audienceSelect.value;
        const roleIds = [...selectedRoleIds].map(Number);
        const recipientIds = [...selectedUserIds];
        const groupIds=[...selectedGroupIds];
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
            selectedRoleIds.clear(); selectedUserIds.clear(); selectedGroupIds.clear();
            renderSelectedAudience();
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
            .select("id, title, message, audience_type, role_ids, recipient_ids, group_ids, status, recipient_count, scheduled_at, sent_at, created_at, failure_message")
            .order("created_at", { ascending: false }).limit(100);
        if (error) {
            console.error("Unable to load notification campaigns:", error);
            tableBody.innerHTML = '<tr><td colspan="6" class="notification-campaign-empty">Unable to load campaign history.</td></tr>';
            return;
        }
        campaigns = data ?? [];
        const campaignIds=campaigns.map(c=>c.id);
        if(campaignIds.length){
            const {data: snapshots,error:snapshotError}=await supabaseClient.from("notification_campaign_recipients")
                .select("campaign_id,user_id,snapshot_full_name,snapshot_employee_number,snapshot_role_id,snapshot_role_name,source_details")
                .in("campaign_id",campaignIds).order("snapshot_employee_number");
            if(snapshotError) console.error("Unable to load campaign recipient snapshots:",snapshotError);
            const byCampaign=new Map();
            (snapshots||[]).forEach(item=>{if(!byCampaign.has(item.campaign_id))byCampaign.set(item.campaign_id,[]);byCampaign.get(item.campaign_id).push(item);});
            campaigns.forEach(c=>c.snapshotRecipients=byCampaign.get(c.id)||[]);
        }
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
            const groupNames=(campaign.group_ids||[]).map(id=>savedGroups.find(g=>g.id===id)?.name||"Saved group");
            const snapshotRoles=[...new Set((campaign.snapshotRecipients||[]).map(x=>x.snapshot_role_name).filter(Boolean))];
            audienceCell.textContent = campaign.audience_type === "all"
                ? "All active users"
                : [...selectedRoleNames,...groupNames,...snapshotRoles.filter(name=>!selectedRoleNames.includes(name)),individualCount ? `${individualCount} individual user(s)` : ""].filter(Boolean).join(" + ") || "Custom audience";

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
            } else if (
                campaign.status === "sent" &&
                campaign.sent_at &&
                Date.now() - new Date(campaign.sent_at).getTime() <= 24 * 60 * 60 * 1000 &&
                Date.now() >= new Date(campaign.sent_at).getTime()
            ) {
                const remove = document.createElement("button");
                remove.type = "button";
                remove.className = "notification-delete-campaign-button";
                remove.dataset.action = "delete";
                remove.dataset.id = campaign.id;
                remove.textContent = "Delete";
                remove.title = "Delete this campaign and remove its delivered notifications (available for 24 hours)";
                actionsCell.appendChild(remove);
            } else {
                actionsCell.textContent = "—";
            }
            row.append(notificationCell, audienceCell, statusCell, countCell, dateCell, actionsCell);
            tableBody.appendChild(row);
            if(campaign.snapshotRecipients?.length){
                const detailRow=document.createElement("tr");detailRow.className="notification-campaign-recipient-row";
                const detailCell=document.createElement("td");detailCell.colSpan=6;
                const details=document.createElement("details");details.className="notification-campaign-recipient-details";
                const summary=document.createElement("summary");summary.textContent="View sent recipients ("+campaign.snapshotRecipients.length+")";
                const list=document.createElement("div");list.className="notification-campaign-recipient-list";
                campaign.snapshotRecipients.forEach(recipient=>{
                    const item=document.createElement("div");item.className="notification-campaign-recipient-item";
                    const person=document.createElement("span");person.textContent=recipient.snapshot_full_name||recipient.user_id;
                    const role=document.createElement("small");role.textContent=recipient.snapshot_role_name||"Role snapshot unavailable";
                    item.append(person,role);list.appendChild(item);
                });
                details.append(summary,list);detailCell.appendChild(details);detailRow.appendChild(detailCell);tableBody.appendChild(detailRow);
            }
        });
    }

    async function handleCampaignAction(event) {
        const button = event.target.closest('[data-action="cancel"], [data-action="delete"]');
        if (!button) return;
        const action = button.dataset.action;
        const confirmation = action === "delete"
            ? "Delete this campaign and remove the notification from every recipient? This is only allowed within 24 hours of sending and cannot be undone."
            : "Cancel this scheduled notification?";
        if (!window.confirm(confirmation)) return;
        button.disabled = true;
        try {
            const functionName = action === "delete" ? "delete_notification_campaign" : "cancel_notification_campaign";
            const { data, error } = await supabaseClient.rpc(functionName, { p_campaign_id: button.dataset.id });
            if (error) throw error;
            if (!data) throw new Error(action === "delete"
                ? "This campaign is older than 24 hours or can no longer be deleted."
                : "This campaign can no longer be cancelled.");
            await loadCampaigns();
            showMessage(action === "delete"
                ? "Campaign deleted and delivered notifications removed from recipients."
                : "Scheduled notification cancelled.", "success");
        } catch (error) {
            console.error("Unable to process notification campaign action:", error);
            showMessage(error.message || "Unable to process this campaign.", "error");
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
