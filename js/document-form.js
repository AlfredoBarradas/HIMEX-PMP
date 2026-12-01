/**
 * Shared document form validation and invalid-field feedback.
 * Module-specific required fields and CSS classes are supplied by configuration.
 */
window.DocumentForm = (() => {
    function bindInputValidation(form, {
        invalidClass = "field-invalid",
        errorClass = "field-error",
        alertId
    } = {}) {
        if (!form) return;
        form.addEventListener("input", event => {
            if (!event.target.matches("input, textarea, select")) return;
            const group = event.target.closest(".form-group");
            if (group && String(event.target.value || "").trim()) {
                group.classList.remove(invalidClass);
                event.target.setAttribute("aria-invalid", "false");
                group.querySelector("." + errorClass)?.remove();
            }
            if (!form.querySelector("." + invalidClass)) {
                const alertBox = document.getElementById(alertId);
                alertBox?.classList.add("hidden");
                if (alertBox) alertBox.innerHTML = "";
            }
        });
    }

    function validateRequiredFields({
        form,
        fields = [],
        alertId,
        invalidClass = "field-invalid",
        errorClass = "field-error",
        escapeHtml = value => String(value ?? "")
    } = {}) {
        const alertBox = document.getElementById(alertId);
        if (!form || !alertBox) return false;

        const missing = [];
        fields.forEach(field => {
            const input = document.getElementById(field.id);
            if (!input) {
                missing.push(field.label);
                return;
            }

            const group = input.closest(".form-group");
            const empty = !String(input.value || "").trim();
            group?.classList.toggle(invalidClass, empty);
            input.setAttribute("aria-invalid", empty ? "true" : "false");
            group?.querySelector("." + errorClass)?.remove();

            if (empty) {
                missing.push(field.label);
                const message = document.createElement("small");
                message.className = errorClass;
                message.textContent = "This field is required.";
                group?.appendChild(message);
            }
        });

        if (missing.length) {
            alertBox.innerHTML = "<h3>Please complete all required fields.</h3><p>The following fields are missing:</p><ul>" +
                missing.map(label => "<li>" + escapeHtml(label) + "</li>").join("") + "</ul>";
            alertBox.classList.remove("hidden");
            form.querySelector(".form-actions")?.insertAdjacentElement("beforebegin", alertBox);
            const firstMissing = fields.find(field => missing.includes(field.label));
            if (firstMissing) document.getElementById(firstMissing.id)?.focus();
            alertBox.scrollIntoView({ behavior: "smooth", block: "center" });
            return false;
        }

        alertBox.classList.add("hidden");
        alertBox.innerHTML = "";
        const originalPosition = form.querySelector(".form-section");
        if (originalPosition && alertBox.parentElement !== form) {
            originalPosition.insertAdjacentElement("beforebegin", alertBox);
        }
        return true;
    }

    return Object.freeze({ bindInputValidation, validateRequiredFields });
})();
