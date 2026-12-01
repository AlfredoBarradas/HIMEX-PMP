/**
 * Shared bootstrap for authenticated document modules.
 * Keeps authentication and access gating out of module-specific controllers.
 */
window.DocumentModule = (() => {
    async function bootstrap({ onReady, loginPath = "/auth/" } = {}) {
        if (typeof onReady !== "function") {
            throw new TypeError("DocumentModule.bootstrap requires an onReady callback.");
        }

        const authData = await initializeSupabaseAuth();
        if (!authData?.user) {
            window.location.href = loginPath;
            return false;
        }

        await onReady(authData);
        return true;
    }

    function hasAccess(permission) {
        return Boolean(permission && typeof hasPermission === "function" && hasPermission(permission));
    }

    return Object.freeze({ bootstrap, hasAccess });
})();
