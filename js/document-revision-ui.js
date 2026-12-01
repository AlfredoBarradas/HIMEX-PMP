/**
 * Shared revision presentation helpers.
 */
window.DocumentRevisionUI = (() => {
    function number(revision) {
        return Number(revision?.revision_number) ||
            parseInt(String(revision?.revision_code || "").replace(/\D/g, ""), 10) || 0;
    }

    function nextCode(revision, prefix = "R", width = 2) {
        const current = typeof revision === "object" ? number(revision) : parseInt(String(revision || "").replace(/\D/g, ""), 10) || 0;
        return prefix + String(current + 1).padStart(width, "0");
    }

    function newestFirst(revisions = []) {
        return [...revisions].sort((a, b) => number(b) - number(a));
    }

    return Object.freeze({ number, nextCode, newestFirst });
})();
