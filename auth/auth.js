document.addEventListener("DOMContentLoaded", async () => {
    const loginView = document.getElementById("login-view");
    const changePasswordView = document.getElementById("change-password-view");
    const loginForm = document.getElementById("login-form");
    const changePasswordForm = document.getElementById("change-password-form");
    const loginMessage = document.getElementById("login-message");
    const changeMessage = document.getElementById("change-password-message");
    const loginButton = loginForm.querySelector('button[type="submit"]');
    const changeButton = document.getElementById("change-password-button");
    const backButton = document.getElementById("back-to-login-button");

    function showView(view, updateRoute = true) {
        const changingPassword = view === "change-password";
        loginView.hidden = changingPassword;
        changePasswordView.hidden = !changingPassword;
        document.title = changingPassword
            ? "PMP Management Center - Change Password"
            : "PMP Management Center - Login";
        if (updateRoute) {
            const target = changingPassword ? "/auth/change-password/" : "/auth/";
            if (window.location.pathname !== target) {
                history.pushState({ authView: view }, "", target);
            }
        }
        (changingPassword ? document.getElementById("new-password") :
            document.getElementById("login-employee-number")).focus({ preventScroll: true });
    }

    function showLoginError(message) {
        loginMessage.textContent = message;
    }

    function showChangeError(message) {
        changeMessage.classList.remove("is-success");
        changeMessage.textContent = message;
    }

    async function validateActiveSession() {
        const authData = await initializeSupabaseAuth();
        if (!authData?.user || !authData.profile || !authData.roleData ||
            !authData.profile.active || !authData.roleData.active) {
            if (authData?.user) await signOutUser();
            return null;
        }
        return authData;
    }

    async function submitChangePassword(event) {
        event.preventDefault();
        changeMessage.classList.remove("is-success");
        changeMessage.textContent = "";
        const newPasswordInput = document.getElementById("new-password");
        const confirmInput = document.getElementById("confirm-password");
        const newPassword = newPasswordInput.value;
        const confirmation = confirmInput.value;

        if (newPassword.length < 8 || newPassword.length >= 128) {
            showChangeError("Password must be at least 8 characters and less than 128 characters.");
            newPasswordInput.focus();
            return;
        }
        if (newPassword !== confirmation) {
            showChangeError("Passwords do not match.");
            confirmInput.focus();
            return;
        }

        changeButton.disabled = true;
        changeButton.textContent = "Updating...";
        try {
            // The user may arrive directly at the mandatory-change view with the
            // login form hidden and empty. Capture the authenticated email from
            // the current Supabase session instead of reading the login input.
            const { data: sessionData, error: sessionError } = await supabaseClient.auth.getUser();
            const authenticatedEmail = sessionData?.user?.email;
            if (sessionError || !authenticatedEmail) {
                throw new Error("Your session could not be verified. Sign out and sign in again before changing your password.");
            }

            const { data, error } = await supabaseClient.functions.invoke("change-password", {
                body: { new_password: newPassword }
            });
            if (error) {
                let detail = "";
                try {
                    detail = await error.context?.json().then(body => body.error || "").catch(() => "");
                } catch {}
                throw new Error(detail || "Unable to update password. Please try again.");
            }
            if (!data?.success) throw new Error(data?.error || "Unable to update password.");

            // Updating a password through the Admin API can invalidate the existing
            // refresh session. Authenticate again with the new password before navigating.
            const { error: signInError } = await supabaseClient.auth.signInWithPassword({
                email: authenticatedEmail,
                password: newPassword
            });
            if (signInError) {
                throw new Error("Your password was updated, but automatic sign-in failed. Return to Sign in and use your new password.");
            }

            const refreshedAuthData = await validateActiveSession();
            if (!refreshedAuthData || refreshedAuthData.profile.must_change_password) {
                throw new Error("Your password was updated, but your account session could not be refreshed. Please sign in again with your new password.");
            }

            changePasswordForm.reset();
            changeMessage.classList.add("is-success");
            changeMessage.textContent = "Password updated. Signing you in...";
            console.info("Password updated and a fresh authenticated session was established.");
            window.location.replace("/");
        } catch (error) {
            console.error("Change password error:", error);
            showChangeError(error.message || "An unexpected error occurred.");
            changeButton.disabled = false;
            changeButton.textContent = "Update password and Login";
        }
    }

    loginForm.addEventListener("submit", async event => {
        event.preventDefault();
        showLoginError("");
        const employeeNumber = document.getElementById("login-employee-number").value.trim();
        const password = document.getElementById("login-password").value;
        if (!employeeNumber || !password) {
            showLoginError("Please enter your employee number and password.");
            return;
        }

        loginButton.disabled = true;
        loginButton.textContent = "Signing in...";
        try {
            const { error } = await supabaseClient.auth.signInWithPassword({
                email: `${employeeNumber}@auth.pmp.local`,
                password
            });
            if (error) throw new Error("Invalid employee number or password.");

            const authData = await validateActiveSession();
            if (!authData) {
                await signOutUser();
                throw new Error("Unable to validate this account. Contact an administrator.");
            }

            if (authData.profile.must_change_password) {
                showView("change-password");
                changeMessage.textContent = "";
            } else {
                window.location.replace("/");
            }
        } catch (error) {
            console.error("Login error:", error);
            showLoginError(error.message || "Unable to sign in.");
        } finally {
            loginButton.disabled = false;
            loginButton.textContent = "Sign in";
        }
    });

    changePasswordForm.addEventListener("submit", submitChangePassword);
    backButton.addEventListener("click", async () => {
        backButton.disabled = true;
        backButton.textContent = "Signing out...";
        try { await signOutUser(); }
        catch (error) { console.error("Sign out error:", error); }
        history.replaceState({ authView: "login" }, "", "/auth/");
        changePasswordForm.reset();
        changeMessage.textContent = "";
        showView("login", false);
        backButton.disabled = false;
        backButton.textContent = "Sign out and return to login";
    });

    window.addEventListener("popstate", async () => {
        if (window.location.pathname.startsWith("/auth/change-password")) {
            const authData = await validateActiveSession();
            if (authData?.profile.must_change_password) showView("change-password", false);
            else window.location.replace("/auth/");
        } else {
            const authData = await validateActiveSession();
            if (authData?.profile.must_change_password) {
                showView("change-password", false);
            } else if (authData) {
                window.location.replace("/");
            } else {
                showView("login", false);
            }
        }
    });

    const requestedChangeView = new URLSearchParams(window.location.search).get("view") === "change-password" ||
        window.location.pathname.startsWith("/auth/change-password");
    if (requestedChangeView) {
        const authData = await validateActiveSession();
        if (!authData) {
            history.replaceState({ authView: "login" }, "", "/auth/");
            showView("login", false);
            return;
        }
        if (!authData.profile.must_change_password) {
            window.location.replace("/");
            return;
        }
        showView("change-password", false);
    } else {
        // If an authenticated user opens /auth/, respect the mandatory password-change state.
        const authData = await validateActiveSession();
        if (authData) {
            if (authData.profile.must_change_password) showView("change-password");
            else window.location.replace("/");
        } else {
            showView("login", false);
        }
    }
});
