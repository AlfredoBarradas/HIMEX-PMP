document.addEventListener("DOMContentLoaded", async () => {
    const authData = await initializeSupabaseAuth();
    if (!authData?.user || !authData.profile || !authData.roleData) return;

    const profile = authData.profile;
    const fullName = profile.full_name || "User";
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
    setText("profile-employee-number", profile.employee_number);
    setText("profile-assigned-role", authData.roleData.name);

    const form = document.getElementById("profile-password-form");
    const newPasswordInput = document.getElementById("profile-new-password");
    const confirmPasswordInput = document.getElementById("profile-confirm-password");
    const message = document.getElementById("profile-password-message");
    const submitButton = document.getElementById("profile-password-submit");
    const passwordModal = document.getElementById("profile-password-modal");
    const openPasswordModalButton = document.getElementById("profile-password-open");
    const closePasswordModalButtons = passwordModal?.querySelectorAll("[data-password-modal-close]") || [];

    const openPasswordModal = () => {
        if (!passwordModal) return;
        passwordModal.hidden = false;
        document.body.classList.add("profile-password-modal-open");
        window.requestAnimationFrame(() => newPasswordInput?.focus());
    };

    const closePasswordModal = () => {
        if (!passwordModal || submitButton?.disabled) return;
        passwordModal.hidden = true;
        document.body.classList.remove("profile-password-modal-open");
        openPasswordModalButton?.focus();
    };

    openPasswordModalButton?.addEventListener("click", openPasswordModal);
    closePasswordModalButtons.forEach(button => {
        button.addEventListener("click", closePasswordModal);
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && passwordModal && !passwordModal.hidden) {
            closePasswordModal();
        }
    });

    const clearPasswordMismatch = () => {
        if (newPasswordInput.value === confirmPasswordInput.value) {
            [newPasswordInput, confirmPasswordInput].forEach(input => {
                input.classList.remove("is-invalid");
                input.removeAttribute("aria-invalid");
            });
            if (message.classList.contains("is-error") && message.textContent === "Passwords do not match.") {
                message.textContent = "";
                message.classList.remove("is-error");
            }
        }
    };

    newPasswordInput?.addEventListener("input", clearPasswordMismatch);
    confirmPasswordInput?.addEventListener("input", clearPasswordMismatch);

    form?.addEventListener("submit", async event => {
        event.preventDefault();
        message.textContent = "";
        message.classList.remove("is-success", "is-error");
        [newPasswordInput, confirmPasswordInput].forEach(input => {
            input.classList.remove("is-invalid");
            input.removeAttribute("aria-invalid");
        });

        const newPassword = newPasswordInput.value;
        const confirmPassword = confirmPasswordInput.value;

        if (newPassword.length < 8) {
            message.textContent = "Password must be at least 8 characters.";
            message.classList.add("is-error");
            newPasswordInput.focus();
            return;
        }

        if (newPassword.length >= 128) {
            message.textContent = "Password must be less than 128 characters.";
            message.classList.add("is-error");
            newPasswordInput.focus();
            return;
        }

        if (newPassword !== confirmPassword) {
            message.textContent = "Passwords do not match.";
            message.classList.add("is-error");
            [newPasswordInput, confirmPasswordInput].forEach(input => {
                input.classList.add("is-invalid");
                input.setAttribute("aria-invalid", "true");
            });
            confirmPasswordInput.focus();
            return;
        }

        submitButton.disabled = true;
        submitButton.textContent = "Updating...";

        try {
            const { data, error } = await supabaseClient.functions.invoke("change-password", {
                body: { new_password: newPassword }
            });

            if (error) {
                let detail = "";
                try {
                    const response = error.context;
                    if (response && typeof response.json === "function") {
                        const body = await response.json();
                        detail = body.error || "";
                    }
                } catch {}
                throw new Error(detail || "Unable to update password. Please try again.");
            }

            if (!data?.success) {
                throw new Error(data?.error || "Unable to update password.");
            }

            form.reset();
            message.textContent = "Password updated successfully.";
            message.classList.add("is-success");
        } catch (error) {
            console.error("Profile password update failed:", error);
            message.textContent = error.message || "An unexpected error occurred.";
            message.classList.add("is-error");
        } finally {
            submitButton.disabled = false;
            submitButton.textContent = "Update Password";
        }
    });
});