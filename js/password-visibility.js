/* Shared, dynamically-safe password visibility control for HIMEX-PMP. */
(() => {
    const eyeIcon = `
        <svg class="password-icon-eye" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"></path>
            <circle cx="12" cy="12" r="3"></circle>
        </svg>`;
    const eyeOffIcon = `
        <svg class="password-icon-eye-off" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 3l18 18"></path>
            <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"></path>
            <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a15.8 15.8 0 0 1-3.1 3.8"></path>
            <path d="M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7a10.6 10.6 0 0 0 4-.8"></path>
        </svg>`;

    function resolvedBackground(element) {
        let current = element;
        while (current && current !== document.documentElement) {
            const color = getComputedStyle(current).backgroundColor;
            const match = color.match(/rgba?\(([^)]+)\)/);
            if (match) {
                const values = match[1].split(",").map(value => Number.parseFloat(value.trim()));
                const alpha = values.length > 3 ? values[3] : 1;
                if (alpha > 0.08) return values.slice(0, 3);
            }
            current = current.parentElement;
        }
        return [255, 255, 255];
    }

    function applyContrast(input, toggle) {
        const [r, g, b] = resolvedBackground(input);
        const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        toggle.style.color = luminance > 0.58
            ? "var(--color-secondary, #263B49)"
            : "var(--color-text-on-dark, #D5E2E7)";
    }

    function enhancePasswordInput(input) {
        if (!(input instanceof HTMLInputElement) || input.type !== "password" ||
            input.dataset.visibilityControl === "ready") return;
        input.dataset.visibilityControl = "ready";

        const wrapper = document.createElement("div");
        wrapper.className = "password-input-wrapper";
        input.parentNode.insertBefore(wrapper, input);
        wrapper.appendChild(input);

        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "password-visibility-toggle";
        toggle.setAttribute("aria-label", "Show password");
        toggle.setAttribute("aria-pressed", "false");
        toggle.title = "Show password";
        toggle.innerHTML = eyeIcon + eyeOffIcon;
        applyContrast(input, toggle);

        toggle.addEventListener("click", () => {
            const reveal = input.type === "password";
            input.type = reveal ? "text" : "password";
            toggle.classList.toggle("is-visible", reveal);
            toggle.setAttribute("aria-pressed", String(reveal));
            toggle.setAttribute("aria-label", reveal ? "Hide password" : "Show password");
            toggle.title = reveal ? "Hide password" : "Show password";
            input.focus({ preventScroll: true });
        });

        wrapper.appendChild(toggle);
    }

    function scan(root = document) {
        if (root.matches?.('input[type="password"]')) enhancePasswordInput(root);
        root.querySelectorAll?.('input[type="password"]').forEach(enhancePasswordInput);
    }

    function initialize() {
        scan();
        const observer = new MutationObserver(records => {
            records.forEach(record => record.addedNodes.forEach(node => {
                if (node.nodeType === Node.ELEMENT_NODE) scan(node);
            }));
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initialize, { once: true });
    } else {
        initialize();
    }
})();
