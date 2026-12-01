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

    function create(config = {}) {
        if (!config.documentTypeCode || typeof config.documentTypeCode !== "string") {
            throw new TypeError("A document module requires documentTypeCode.");
        }
        const permissions = Object.freeze({ ...(config.permissions || {}) });
        const moduleConfig = {
            ...config,
            permissions,
            can(permissionKey) {
                return hasAccess(permissions[permissionKey] || permissionKey);
            }
        };
        return Object.freeze(moduleConfig);
    }

    return Object.freeze({ bootstrap, hasAccess, create });
})();
