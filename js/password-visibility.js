/* Shared show/hide control for every password input in HIMEX-PMP. */
document.addEventListener("DOMContentLoaded", () => {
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

    document.querySelectorAll('input[type="password"]').forEach(input => {
        if (input.dataset.visibilityControl === "ready") return;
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
    });
});
