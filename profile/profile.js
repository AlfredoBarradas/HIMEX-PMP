document.addEventListener("DOMContentLoaded", async () => {
    const authData = await initializeSupabaseAuth();
    if (!authData?.user || !authData.profile || !authData.roleData) return;

    const profile = authData.profile;
    const fullName = profile.full_name || authData.user.email || "User";
    const initials = fullName.trim().split(/\s+/).filter(Boolean).slice(0, 2)
        .map(part => Array.from(part)[0]).join("").toLocaleUpperCase() || "U";

    const setText = (id, value) => {
        const element = document.getElementById(id);
        if (element) element.textContent = value || "—";
    };

    setText("profile-avatar", initials);
    setText("profile-name", fullName);
    setText("profile-role", authData.roleData.name);
    setText("profile-full-name", fullName);
    setText("profile-email", authData.user.email);
    setText("profile-employee-number", profile.employee_number);
    setText("profile-assigned-role", authData.roleData.name);
});