/* HIMEX-PMP internationalization engine */
(() => {
    "use strict";

    const SUPPORTED_LANGUAGES = ["en", "es", "zh"];
    const STORAGE_KEY = "himex-pmp-language";
    const dictionaries = [];
    const translationCache = new Map();
    const originalText = new WeakMap();
    const originalAttributes = new WeakMap();
    let currentLanguage = "es";
    let manualSelection = false;
    let initialized = false;

    function detectLanguage() {
        const candidates = navigator.languages?.length
            ? navigator.languages
            : [navigator.language || "es"];

        for (const candidate of candidates) {
            const base = String(candidate).toLowerCase().split("-")[0];
            if (SUPPORTED_LANGUAGES.includes(base)) return base;
        }
        return "es";
    }

    function readPreference() {
        try {
            const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
            if (saved?.manual && SUPPORTED_LANGUAGES.includes(saved.language)) {
                manualSelection = true;
                return saved.language;
            }
        } catch (error) {
            console.warn("[i18n] Could not read saved language preference.", error);
        }
        manualSelection = false;
        return detectLanguage();
    }

    function registerTranslations(moduleName, payload) {
        if (!payload || dictionaries.some(item => item.name === moduleName)) return;
        const compiledPatterns = {};
        for (const language of SUPPORTED_LANGUAGES) {
            compiledPatterns[language] = (payload.patterns?.[language] || []).map(item => ({
                regex: new RegExp(item.pattern),
                replacement: item.replacement
            }));
        }

        dictionaries.push({ name: moduleName, ...payload, compiledPatterns });
        translationCache.clear();
        translatePage();
    }

    function lookupPhrase(source, language) {
        const cacheKey = `${language}\u0000${source}`;
        if (translationCache.has(cacheKey)) return translationCache.get(cacheKey);

        let result = source;
        for (let index = dictionaries.length - 1; index >= 0; index--) {
            const dictionary = dictionaries[index];
            const translated = dictionary.phrases?.[language]?.[source];

            if (typeof translated === "string") {
                result = translated;
                break;
            }

            const patterns = dictionary.compiledPatterns?.[language] || [];
            const match = patterns.find(item => item.regex.test(source));
            if (match) {
                result = source.replace(match.regex, match.replacement);
                break;
            }
        }

        translationCache.set(cacheKey, result);
        return result;
    }

    function t(key, params = {}) {
        let value = key;
        for (const dictionary of dictionaries) {
            const candidate = dictionary.keys?.[currentLanguage]?.[key];
            if (typeof candidate === "string") {
                value = candidate;
                break;
            }
        }
        return value.replace(/\{(\w+)\}/g, (_, name) =>
            params[name] === undefined ? "" : String(params[name])
        );
    }

    function translateTextNode(node) {
        if (!node || !node.parentElement) return;
        const parent = node.parentElement;
        if (parent.closest("script,style,noscript,textarea,[contenteditable='true'],[data-i18n-ignore]")) return;

        const source = originalText.has(node) ? originalText.get(node) : node.data;
        if (!originalText.has(node)) originalText.set(node, source);
        const trimmed = source.trim();
        if (!trimmed) return;

        const leading = source.match(/^\s*/)?.[0] || "";
        const trailing = source.match(/\s*$/)?.[0] || "";
        const translated = lookupPhrase(trimmed, currentLanguage);
        const result = leading + translated + trailing;
        if (node.data !== result) node.data = result;
    }

    function translateAttribute(element, attribute) {
        if (!element.hasAttribute(attribute)) return;
        let saved = originalAttributes.get(element);
        if (!saved) {
            saved = {};
            originalAttributes.set(element, saved);
        }
        if (!(attribute in saved)) saved[attribute] = element.getAttribute(attribute);
        const source = saved[attribute];
        const translated = lookupPhrase(source, currentLanguage);
        if (element.getAttribute(attribute) !== translated) {
            element.setAttribute(attribute, translated);
        }
    }

    function translateElement(element) {
        if (!(element instanceof Element)) return;
        ["placeholder", "title", "aria-label"].forEach(attribute =>
            translateAttribute(element, attribute)
        );
        if (element.matches("input[type='button'],input[type='submit']")) {
            translateAttribute(element, "value");
        }
        if (element.matches("[data-i18n]")) {
            const key = element.dataset.i18n;
            element.textContent = t(key);
        }
        if (element.matches("[data-i18n-placeholder]")) {
            element.setAttribute("placeholder", t(element.dataset.i18nPlaceholder));
        }
    }

    function translatePage(root = document.body, updateDocumentMetadata = true) {
        if (!root) return;
        if (root instanceof Element) translateElement(root);
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) translateTextNode(node);
        if (root.querySelectorAll) {
            root.querySelectorAll("*").forEach(translateElement);
        }
        if (updateDocumentMetadata) {
            document.documentElement.lang = currentLanguage === "zh"
                ? "zh-CN"
                : currentLanguage === "es" ? "es-MX" : "en";
            const titleSource = document.documentElement.dataset.originalTitle;
            if (titleSource) document.title = lookupPhrase(titleSource, currentLanguage);
        }
    }

    function updateLanguageControl() {
        const control = document.getElementById("language-button");
        if (!control) return;
        const labels = { en: "EN", es: "ES", zh: "中文" };
        const label = control.querySelector(".i18n-language-code");
        if (label) label.textContent = labels[currentLanguage];
        control.setAttribute("aria-label", `Change language. Current language: ${labels[currentLanguage]}`);
        control.setAttribute("title", labels[currentLanguage]);
    }

    function cycleLanguage() {
        const currentIndex = SUPPORTED_LANGUAGES.indexOf(currentLanguage);
        const nextLanguage = SUPPORTED_LANGUAGES[(currentIndex + 1) % SUPPORTED_LANGUAGES.length];
        setLanguage(nextLanguage);
    }

    function setLanguage(language) {
        if (language === "auto") {
            manualSelection = false;
            try { localStorage.removeItem(STORAGE_KEY); } catch {}
            currentLanguage = detectLanguage();
        } else {
            if (!SUPPORTED_LANGUAGES.includes(language)) {
                console.warn("[i18n] Unsupported language:", language);
                return;
            }
            currentLanguage = language;
            manualSelection = true;
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify({
                    language,
                    manual: true
                }));
            } catch (error) {
                console.warn("[i18n] Could not save language preference.", error);
            }
        }

        translatePage();
        updateLanguageControl();
        window.dispatchEvent(new CustomEvent("i18n:change", {
            detail: { language: currentLanguage, manual: manualSelection }
        }));
    }

    function installDialogTranslation() {
        if (window.__himexI18nDialogsInstalled) return;
        window.__himexI18nDialogsInstalled = true;
        const nativeAlert = window.alert.bind(window);
        const nativeConfirm = window.confirm.bind(window);
        const nativePrompt = window.prompt.bind(window);
        window.alert = message => nativeAlert(lookupPhrase(String(message ?? ""), currentLanguage));
        window.confirm = message => nativeConfirm(lookupPhrase(String(message ?? ""), currentLanguage));
        window.prompt = (message, defaultValue) => nativePrompt(
            lookupPhrase(String(message ?? ""), currentLanguage),
            defaultValue === undefined ? undefined : lookupPhrase(String(defaultValue), currentLanguage)
        );
    }

    function mountAuthLanguageControl() {
        if (document.getElementById("language-button") ||
            document.getElementById("topbar-container")) return;

        const wrapper = document.createElement("div");
        wrapper.className = "i18n-selector i18n-auth-selector";
        wrapper.innerHTML = `
            <button type="button" id="language-button" class="i18n-trigger"
                aria-label="Change language">
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <circle cx="12" cy="12" r="9"></circle>
                    <path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"></path>
                </svg>
                <span class="i18n-language-code" aria-hidden="true">ES</span>
            </button>`;
        document.body.appendChild(wrapper);
    }

    function bindLanguageControl() {
        document.addEventListener("click", event => {
            if (event.target.closest("#language-button")) cycleLanguage();
        });
    }

    async function initialize() {
        if (initialized) return;
        initialized = true;
        currentLanguage = readPreference();

        // The page self-declares its i18n module in <body data-i18n-module="...">.
        // Adding a module no longer requires editing this central engine.
        const declaredModule = document.body?.dataset.i18nModule || "dashboard";
        const moduleName = /^[a-z0-9-]+$/.test(declaredModule)
            ? declaredModule
            : "dashboard";

        const dictionaryVersion = "20261210-2";
        const imports = [
            import(`/js/i18n/locales/common.translations.js?v=${dictionaryVersion}`),
            import(`/js/i18n/locales/${moduleName}.translations.js?v=${dictionaryVersion}`).catch(error => {
                console.error(`[i18n] Failed to load translation dictionary for module "${moduleName}".`, error);
                return null;
            })
        ];

        const [common, page] = await Promise.all(imports);
        registerTranslations("common", common.default);
        if (page?.default) registerTranslations(moduleName, page.default);

        document.documentElement.dataset.originalTitle = document.title;
        mountAuthLanguageControl();
        installDialogTranslation();
        translatePage();
        updateLanguageControl();
        bindLanguageControl();

        const observer = new MutationObserver(records => {
            const addedElements = new Set();
            const addedTextNodes = new Set();

            for (const record of records) {
                if (record.type === "characterData") {
                    addedTextNodes.add(record.target);
                    continue;
                }

                record.addedNodes.forEach(node => {
                    if (node.nodeType === Node.TEXT_NODE) addedTextNodes.add(node);
                    else if (node.nodeType === Node.ELEMENT_NODE) addedElements.add(node);
                });
            }

            // Translate only the highest newly-added roots. Descendants are handled
            // by one traversal of their parent subtree instead of repeated rescans.
            const roots = [];
            for (const node of addedElements) {
                let parent = node.parentElement;
                let nested = false;

                while (parent) {
                    if (addedElements.has(parent)) {
                        nested = true;
                        break;
                    }
                    parent = parent.parentElement;
                }

                if (!nested && node.isConnected) roots.push(node);
            }

            const rootSet = new Set(roots);
            let languageControlChanged = false;

            for (const root of roots) {
                translatePage(root, false);
                if (root.id === "language-button" || root.querySelector("#language-button")) {
                    languageControlChanged = true;
                }
            }

            for (const node of addedTextNodes) {
                if (!node.isConnected || !node.parentElement) continue;

                let coveredByRoot = false;
                let parent = node.parentElement;
                while (parent) {
                    if (rootSet.has(parent)) {
                        coveredByRoot = true;
                        break;
                    }
                    parent = parent.parentElement;
                }

                if (!coveredByRoot) translateTextNode(node);
            }

            if (languageControlChanged) updateLanguageControl();
        });
        observer.observe(document.body, { childList: true, subtree: true, characterData: true });

        window.i18n = {
            t,
            setLanguage,
            getLanguage: () => currentLanguage,
            getAvailableLanguages: () => [...SUPPORTED_LANGUAGES],
            resetLanguage: () => setLanguage("auto"),
            registerTranslations,
            translatePage,
            isManualSelection: () => manualSelection
        };
        window.t = t;
        window.dispatchEvent(new CustomEvent("i18n:ready", {
            detail: { language: currentLanguage, manual: manualSelection }
        }));
    }

    const style = document.createElement("link");
    style.rel = "stylesheet";
    style.href = "/js/i18n/i18n.css";
    document.head.appendChild(style);

    initialize().catch(error => console.error("[i18n] Initialization failed:", error));
})();