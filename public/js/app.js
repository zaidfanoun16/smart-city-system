/**
 * Shared frontend library for the Smart City Platform.
 * Every page includes this file and uses `App.*` instead of duplicating
 * fetch/auth logic inline (which is what the old version did in every
 * single HTML file).
 */
const App = (() => {
    const TOKEN_KEY = "sc_token";
    const USER_KEY = "sc_user";

    // ---------- Session ----------

    function setSession(token, user) {
        localStorage.setItem(TOKEN_KEY, token);
        localStorage.setItem(USER_KEY, JSON.stringify(user));
    }

    function getToken() {
        return localStorage.getItem(TOKEN_KEY);
    }

    function getUser() {
        const raw = localStorage.getItem(USER_KEY);
        return raw ? JSON.parse(raw) : null;
    }

    function clearSession() {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
    }

    function logout() {
        clearSession();
        window.location.href = "login.html";
    }

    // Call at the top of a page that requires a citizen session.
    function requireCitizen() {
        const user = getUser();
        if (!getToken() || !user || user.role !== "citizen") {
            window.location.href = "login.html";
            return null;
        }
        return user;
    }

    // Call at the top of a page that requires an admin session.
    function requireAdmin() {
        const user = getUser();
        if (!getToken() || !user || user.role !== "admin") {
            window.location.href = "login.html";
            return null;
        }
        return user;
    }

    // ---------- API ----------

    async function apiFetch(url, options = {}) {
        const headers = Object.assign(
            { "Content-Type": "application/json" },
            options.headers || {}
        );

        const token = getToken();
        if (token) {
            headers.Authorization = `Bearer ${token}`;
        }

        const response = await fetch(url, { ...options, headers });

        if (response.status === 401) {
            // Token missing/expired - send back to login instead of
            // silently failing.
            clearSession();
            window.location.href = "login.html";
            throw new Error("Session expired");
        }

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || "Request failed");
        }

        return data;
    }

    // ---------- UI helpers ----------

    // Inline message banner instead of alert() popups.
    function showMessage(el, message, type = "error") {
        if (!el) return;
        el.textContent = message;
        el.className = `message message-${type}`;
        el.style.display = "block";
    }

    function hideMessage(el) {
        if (!el) return;
        el.style.display = "none";
    }

    function formatDate(value) {
        if (!value) return "-";
        const d = new Date(value);
        return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    }

    function statusBadgeClass(status) {
        if (status === "Resolved") return "badge badge-resolved";
        if (status === "In Progress") return "badge badge-progress";
        return "badge badge-pending";
    }

    function escapeHtml(str) {
        const div = document.createElement("div");
        div.textContent = str ?? "";
        return div.innerHTML;
    }

    // Highlights the current page's link in the sidebar nav.
    function highlightActiveNav() {
        const current = window.location.pathname.split("/").pop();
        document.querySelectorAll(".sidebar a[data-nav]").forEach(link => {
            if (link.getAttribute("href") === current) {
                link.classList.add("active");
            }
        });
    }

    return {
        setSession,
        getToken,
        getUser,
        clearSession,
        logout,
        requireCitizen,
        requireAdmin,
        apiFetch,
        showMessage,
        hideMessage,
        formatDate,
        statusBadgeClass,
        escapeHtml,
        highlightActiveNav
    };
})();
