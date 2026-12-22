(() => {
    const TEST_MODE = false;
    const CACHE_KEY = "rand_repo_cache_v1";
    const RATE_KEY = "rand_repo_rate_v1";
    const HISTORY_KEY = "rand_repo_history_v1";
    const MAX_HISTORY = 25;
    const CACHE_TTL_MS = 60 * 60 * 1000;
    const API_BASE = ["https:", "", ["api", "github", "com"].join("."), "users"].join("/");

    const pad2 = n => (n < 10 ? `0${n}` : String(n));

    function getUser() {
        const meta = document.querySelector('meta[name="user-login"]');
        return meta ? meta.content.trim() : null;
    }

    function loadJson(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch {
            return fallback;
        }
    }

    function saveJson(key, val) {
        try { localStorage.setItem(key, JSON.stringify(val)); } catch { }
    }

    function fmtAgo(ms) {
        const mins = Math.floor(ms / 60000);
        if (mins < 1) return `${Math.max(1, Math.floor(ms / 1000))}s ago`;
        if (mins < 60) return `${mins}m ago`;
        const hours = Math.floor(mins / 60);
        return hours < 24 ? `${hours}h ${mins % 60}m ago` : `${Math.floor(hours / 24)}d ago`;
    }

    function isRateLimited(rate) {
        return Boolean(rate && rate.rem <= 0 && rate.reset * 1000 > Date.now());
    }

    function updateDiceButtons() {
        const btns = document.querySelectorAll("[data-rand-repo]");
        if (!btns.length) return;

        const cache = loadJson(CACHE_KEY, null);
        const rate = loadJson(RATE_KEY, null);
        const hasCache = Boolean(cache && Array.isArray(cache.repos) && cache.repos.length);
        const limited = isRateLimited(rate);
        const blocked = limited && !hasCache;

        let cachePart = "Cache: empty";
        if (hasCache) {
            const age = Date.now() - cache.updatedAt;
            const state = age > CACHE_TTL_MS ? "stale" : "fresh";
            const pageNote = cache.nextPage ? `, p.${cache.nextPage - 1}` : "";
            cachePart = `Cache: ${cache.repos.length} repos (${fmtAgo(age)}, ${state}${pageNote})`;
        }

        let ratePart = "⚡ API: unknown";
        if (rate && typeof rate.rem === "number") {
            if (limited) {
                const left = Math.max(0, rate.reset - Math.floor(Date.now() / 1000));
                ratePart = `⏳ Rate limit reset in ${pad2(Math.floor(left / 60))}:${pad2(left % 60)}`;
            } else {
                ratePart = `⚡ API: ${rate.rem}/${rate.lim}`;
            }
        }

        const hint = TEST_MODE ? "Click: roll | Shift+Click: next page" : "Click: roll | Shift+Click: refresh";
        const title = `${cachePart} | ${ratePart} | ${hint}`;
        const icon = blocked ? "⏳" : "🎲";

        for (const btn of btns) {
            const span = btn.firstElementChild;
            if (span && span.textContent !== icon) span.textContent = icon;
            if (btn.title !== title) btn.title = title;
            btn.style.opacity = blocked ? "0.4" : "1";
            btn.style.cursor = blocked ? "not-allowed" : "pointer";
        }
    }

    function recordRateHeaders(res) {
        const rem = res.headers.get("x-ratelimit-remaining");
        const lim = res.headers.get("x-ratelimit-limit");
        const reset = res.headers.get("x-ratelimit-reset");
        if (rem !== null && lim !== null && reset !== null) {
            saveJson(RATE_KEY, { rem: Number(rem), lim: Number(lim), reset: Number(reset) });
            updateDiceButtons();
        }
    }

    async function fetchRepoPage(user, page) {
        const res = await fetch(`${API_BASE}/${encodeURIComponent(user)}/repos?per_page=100&page=${page}`);
        recordRateHeaders(res);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const batch = await res.json();
        return Array.isArray(batch) ? batch.map(r => r.html_url) : [];
    }

    async function fetchRepos(user, existing, nextPageOnly) {
        if (nextPageOnly && existing) {
            const page = existing.nextPage || 1;
            const urls = await fetchRepoPage(user, page);
            const data = {
                user,
                repos: Array.from(new Set([...existing.repos, ...urls])),
                updatedAt: Date.now(),
                nextPage: urls.length === 100 ? page + 1 : null,
            };
            saveJson(CACHE_KEY, data);
            return data;
        }

        const repos = [];
        let page = 1;
        while (true) {
            const urls = await fetchRepoPage(user, page);
            if (!urls.length) break;
            repos.push(...urls);
            if (TEST_MODE || urls.length < 100) {
                const data = { user, repos, updatedAt: Date.now(), nextPage: urls.length === 100 ? page + 1 : null };
                saveJson(CACHE_KEY, data);
                return data;
            }
            page++;
        }
        const data = { user, repos, updatedAt: Date.now(), nextPage: null };
        saveJson(CACHE_KEY, data);
        return data;
    }

    async function pickAndGo(shiftKey) {
        const user = getUser();
        if (!user) return alert("Not logged into GitHub.");

        let cache = loadJson(CACHE_KEY, null);
        if (cache && cache.user !== user) cache = null;

        const isStale = !cache || (Date.now() - cache.updatedAt > CACHE_TTL_MS);
        const needNext = TEST_MODE && shiftKey && cache && cache.nextPage;
        const forceFull = !TEST_MODE && shiftKey;

        if (forceFull || needNext || isStale) {
            try {
                cache = await fetchRepos(user, cache, Boolean(needNext));
            } catch (err) {
                if (!cache || !cache.repos.length) return alert(`GitHub API error (${err.message}) and no cache.`);
            }
        }

        if (!cache.repos.length) return alert("No public repositories found.");
        const history = loadJson(HISTORY_KEY, []);
        const fresh = cache.repos.filter(u => !history.includes(u));
        const pool = fresh.length ? fresh : cache.repos;
        const target = pool[Math.floor(Math.random() * pool.length)];

        saveJson(HISTORY_KEY, [target, ...history.filter(r => r !== target)].slice(0, MAX_HISTORY));
        window.location.href = target;
    }

    function makeBtn(slot, className, style) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = className;
        btn.dataset.randRepo = slot;
        btn.setAttribute("aria-label", "Random repository");
        Object.assign(btn.style, style);
        const span = document.createElement("span");
        span.textContent = "🎲";
        span.style.display = "inline-block";
        span.style.pointerEvents = "none";
        span.style.lineHeight = "1";
        btn.appendChild(span);
        btn.addEventListener("click", e => {
            e.preventDefault();
            e.stopPropagation();
            span.animate(
                [{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }],
                { duration: 1200, easing: "ease-out" }
            );
            pickAndGo(e.shiftKey);
        });
        return btn;
    }

    function injectAll() {
        if (!document.querySelector('[data-rand-repo="header"]')) {
            const inbox = document.querySelector('a[href="/notifications"]');
            let slot = inbox;
            while (slot && slot.parentElement && slot.parentElement.children.length < 4) slot = slot.parentElement;
            if (slot && slot.parentElement) {
                const btn = makeBtn("header", inbox.className, {
                    width: "32px", height: "32px", minWidth: "32px", padding: "0", margin: "0",
                    display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: "15px",
                    borderRadius: "6px", border: "1px solid var(--borderColor-default, var(--color-border-default, #30363d))",
                    background: "transparent",
                });
                slot.parentElement.insertBefore(btn, slot.nextSibling);
            }
        }

        if (!document.querySelector('[data-rand-repo="sidebar"]')) {
            for (const h of document.querySelectorAll("h2, h3")) {
                if (h.textContent.trim() !== "Top repositories") continue;
                const row = h.closest("div");
                const lupo = row && row.parentElement && row.parentElement.querySelector("button");
                if (lupo) {
                    const btn = makeBtn("sidebar", lupo.className, {
                        width: "28px", height: "28px", padding: "0", marginRight: "4px",
                        display: "inline-flex", alignItems: "center", justifyContent: "center",
                    });
                    lupo.parentElement.insertBefore(btn, lupo);
                }
                break;
            }
        }

        if (!document.querySelector('[data-rand-repo="pinned"]')) {
            for (const el of document.querySelectorAll("button, a, summary")) {
                if (el.textContent.trim() === "Customize your pins") {
                    const btn = makeBtn("pinned", el.className, { marginRight: "12px" });
                    btn.appendChild(document.createTextNode(" Random repo"));
                    el.parentElement.insertBefore(btn, el);
                    break;
                }
            }
        }

        updateDiceButtons();
    }

    let scheduled = false;
    function scheduleInject() {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(() => { scheduled = false; injectAll(); });
    }

    injectAll();
    document.addEventListener("turbo:load", scheduleInject);
    new MutationObserver(scheduleInject).observe(document.body, { childList: true, subtree: true });
    setInterval(updateDiceButtons, 1000);
})();
