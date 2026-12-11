(function () {
    "use strict";

    var EMPTY = { duyuru: "Yayında duyuru bulunmamaktadır.", etkinlik: "Planlanmış konvoy bulunmamaktadır." };
    var data = null;
    var modalEl = null;

    function t(s) { return window.I18N ? window.I18N.t(s) : s; }
    function locale() { return window.I18N ? window.I18N.locale : "tr-TR"; }

    function el(tag, cls, txt) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (txt !== undefined) n.textContent = txt;
        return n;
    }

    function safeHref(url) {
        try {
            var u = new URL(url);
            return (u.protocol === "https:" || u.protocol === "http:") ? u.href : "";
        } catch (e) {
            return "";
        }
    }

    function link(href, label, cls) {
        var a = el("a", cls, t(label));
        a.href = href;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        return a;
    }

    function fmt(d, opts) { return d.toLocaleDateString(locale(), opts); }

    function formatItemDate(item, longMonth) {
        var when = new Date(item.eventDate || item.createdAt);
        var dateStr = fmt(when, { day: "2-digit", month: longMonth ? "long" : "2-digit", year: "numeric" });
        if (item.eventDate) {
            dateStr += " · " + when.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
        }
        return dateStr;
    }

    function closeModal() {
        if (!modalEl) return;
        modalEl.backdrop.hidden = true;
        document.body.style.overflow = "";
    }

    function ensureModal() {
        if (modalEl) return modalEl;
        var backdrop = el("div", "news-modal-backdrop");
        backdrop.hidden = true;

        var dialog = el("div", "news-modal");
        dialog.setAttribute("role", "dialog");
        dialog.setAttribute("aria-modal", "true");

        var closeBtn = el("button", "news-modal-close", "✕");
        closeBtn.type = "button";
        closeBtn.setAttribute("aria-label", t("Kapat"));
        closeBtn.addEventListener("click", closeModal);

        var cover = el("div", "news-modal-cover");
        var content = el("div", "news-modal-content");
        var meta = el("div", "notice-meta");
        var title = el("h3", "news-modal-title");
        var loc = el("div", "cal-card-loc");
        var body = el("div", "news-modal-body");
        var foot = el("div", "news-modal-foot");

        content.appendChild(meta);
        content.appendChild(title);
        content.appendChild(loc);
        content.appendChild(body);
        content.appendChild(foot);

        dialog.appendChild(closeBtn);
        dialog.appendChild(cover);
        dialog.appendChild(content);
        backdrop.appendChild(dialog);
        document.body.appendChild(backdrop);

        backdrop.addEventListener("click", function (e) { if (e.target === backdrop) closeModal(); });
        document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !backdrop.hidden) closeModal(); });

        modalEl = { backdrop: backdrop, cover: cover, meta: meta, title: title, loc: loc, body: body, foot: foot };
        return modalEl;
    }

    function openModal(item, isEvent) {
        var m = ensureModal();
        m.cover.hidden = !item.cover;
        if (item.cover) m.cover.style.backgroundImage = "url('" + item.cover + "')";

        m.meta.textContent = "";
        if (isEvent) {
            m.meta.appendChild(el("span", "notice-tag", formatItemDate(item, true)));
        } else {
            m.meta.appendChild(el("span", "notice-tag", t(item.pinned ? "Öne çıkan" : "Duyuru")));
            m.meta.appendChild(el("time", "notice-date", formatItemDate(item, false)));
        }

        m.title.textContent = item.title;
        m.loc.hidden = !item.location;
        m.loc.textContent = item.location || "";
        m.body.textContent = item.body || "";

        m.foot.textContent = "";
        var href = item.link ? safeHref(item.link) : "";
        m.foot.hidden = !href;
        if (href) m.foot.appendChild(link(href, isEvent ? "Etkinlik Sayfası" : "Ayrıntılar", "cal-btn"));

        m.backdrop.hidden = false;
        document.body.style.overflow = "hidden";
    }

    function isLong(txt) {
        return Boolean(txt && (txt.length > 100 || txt.split("\n").length > 3));
    }
    function buildNotice(item) {
        var card = el("article", "notice-card");
        card.addEventListener("click", function (e) { if (!e.target.closest("a")) openModal(item, false); });

        var cover = el("div", "notice-cover" + (item.cover ? "" : " is-empty"));
        cover.style.backgroundImage = "url('" + (item.cover || "images/cakir_logo1.webp") + "')";
        card.appendChild(cover);

        var body = el("div", "notice-body");
        var meta = el("div", "notice-meta");
        meta.appendChild(el("span", "notice-tag", t(item.pinned ? "Öne çıkan" : "Duyuru")));
        meta.appendChild(el("time", "notice-date", formatItemDate(item, false)));
        body.appendChild(meta);

        body.appendChild(el("h4", "notice-title", item.title));
        if (item.location) body.appendChild(el("div", "cal-card-loc", item.location));
        if (item.body) body.appendChild(el("p", "notice-text", item.body));

        var href = item.link ? safeHref(item.link) : "";
        var foot = el("div", "notice-foot");
        if (isLong(item.body)) {
            var rb = el("button", "notice-read-btn", t("Devamını Oku"));
            rb.type = "button";
            rb.addEventListener("click", function (e) { e.stopPropagation(); openModal(item, false); });
            foot.appendChild(rb);
        }
        if (href) foot.appendChild(link(href, "Ayrıntılar", "notice-link"));
        if (foot.childNodes.length) body.appendChild(foot);

        card.appendChild(body);
        return card;
    }

    function buildEventCard(item, past) {
        var card = el("article", "notice-card cal-card" + (past ? " is-past" : ""));
        card.addEventListener("click", function (e) { if (!e.target.closest("a")) openModal(item, true); });

        var cover = el("div", "notice-cover" + (item.cover ? "" : " is-empty"));
        cover.style.backgroundImage = "url('" + (item.cover || "images/cakir_logo1.webp") + "')";
        card.appendChild(cover);

        var body = el("div", "notice-body");
        var meta = el("div", "notice-meta");
        meta.appendChild(el("span", "notice-tag", formatItemDate(item, false)));
        body.appendChild(meta);

        body.appendChild(el("h4", "notice-title", item.title));
        if (item.location) body.appendChild(el("div", "cal-card-loc", item.location));
        if (item.body) body.appendChild(el("p", "notice-text", item.body));

        var href = item.link ? safeHref(item.link) : "";
        var foot = el("div", "notice-foot");
        if (isLong(item.body)) {
            var rb = el("button", "notice-read-btn", t("Devamını Oku"));
            rb.type = "button";
            rb.addEventListener("click", function (e) { e.stopPropagation(); openModal(item, true); });
            foot.appendChild(rb);
        }
        if (past) foot.appendChild(el("span", "cal-status", t("Tamamlandı")));
        else if (href) foot.appendChild(link(href, "Etkinlik Sayfası", "cal-btn"));
        else foot.appendChild(el("span", "cal-status", t("Bağlantı yakında")));

        body.appendChild(foot);
        card.appendChild(body);
        return card;
    }

    function buildMonth(label, items, past) {
        var group = el("section", "cal-month-group");
        group.appendChild(el("h4", "cal-month-title", label));
        var grid = el("div", "notice-grid");
        items.forEach(function (i) { grid.appendChild(buildEventCard(i, past)); });
        group.appendChild(grid);
        return group;
    }

    function renderCalendar(box) {
        if (!box) return;
        box.textContent = "";
        var upcoming = data.etkinlik || [];
        var past = data.gecmis || [];
        var groups = [];

        if (!upcoming.length) box.appendChild(el("div", "news-empty", t(data.error ? "Takvim şu an yüklenemiyor." : EMPTY.etkinlik)));

        upcoming.forEach(function (item) {
            var label = fmt(new Date(item.eventDate || item.createdAt), { month: "long", year: "numeric" });
            var last = groups[groups.length - 1];
            if (last && last.label === label) last.items.push(item);
            else groups.push({ label: label, items: [item] });
        });

        groups.forEach(function (g) { box.appendChild(buildMonth(g.label, g.items, false)); });

        if (past.length) {
            var details = el("details", "cal-past");
            details.appendChild(el("summary", "", t("Geçmiş Konvoylar")));
            details.appendChild(buildMonth(t("Son tamamlananlar"), past, true));
            box.appendChild(details);
        }
    }

    function render() {
        if (!data) return;
        var grid = document.querySelector('[data-list="duyuru"]');
        if (grid) {
            grid.textContent = "";
            var notices = data.duyuru || [];
            if (!notices.length) grid.appendChild(el("div", "news-empty", t(data.error ? "Duyurular şu an yüklenemiyor." : EMPTY.duyuru)));
            notices.forEach(function (item) { grid.appendChild(buildNotice(item)); });
        }
        renderCalendar(document.querySelector('[data-list="etkinlik"]'));
    }

    if (!document.getElementById("duyurular")) return;
    fetch("/api/announcements")
        .then(function (res) { if (!res.ok) throw new Error("HTTP " + res.status); return res.json(); })
        .then(function (json) { data = json || {}; render(); })
        .catch(function (err) { console.warn("[Duyurular] Yüklenemedi:", err.message); data = { error: true }; render(); });

    document.addEventListener("i18n:change", render);
})();
/* Kart etkileşimi, alt hizalama ve tam metin açılır penceresi */
.notice-card { cursor: pointer; transition: transform 0.2s ease, border-color 0.2s ease; }
.notice-card:hover { transform: translateY(-2px); border-color: var(--muted); }

.notice-foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding-top: 14px;
    border-top: 1px solid var(--line-soft);
}
.notice-foot .cal-btn { margin-top: 4px; }

.notice-read-btn {
    background: transparent;
    border: 0;
    border-bottom: 1px solid var(--muted);
    padding: 0 0 2px 0;
    font-family: inherit;
    font-size: 0.85rem;
    font-weight: 700;
    letter-spacing: 1px;
    text-transform: uppercase;
    color: var(--text-0);
    cursor: pointer;
}
.notice-read-btn:hover { border-bottom-color: var(--text-0); }

.news-modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 99999;
    background-color: rgba(0, 0, 0, 0.82);
    backdrop-filter: blur(4px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
}
.news-modal-backdrop[hidden] { display: none !important; }

.news-modal {
    position: relative;
    width: 100%;
    max-width: 620px;
    max-height: 86vh;
    overflow-y: auto;
    background-color: var(--bg-0);
    border: 1px solid var(--line);
    border-top: 3px solid var(--text-0);
    border-radius: 2px;
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
    text-align: left;
}

.news-modal-close {
    position: absolute;
    top: 14px;
    right: 14px;
    z-index: 2;
    width: 36px;
    height: 36px;
    display: flex;
    align-items: center;
    justify-content: center;
    background-color: rgba(0, 0, 0, 0.8);
    color: #ffffff;
    border: 1px solid var(--line);
    border-radius: 2px;
    font-size: 1rem;
    cursor: pointer;
}
.news-modal-close:hover { background-color: var(--text-0); color: var(--bg-0); }

.news-modal-cover {
    aspect-ratio: 16 / 9;
    background-color: var(--bg-2);
    background-size: cover;
    background-position: center;
    border-bottom: 1px solid var(--line);
}
.news-modal-cover[hidden] { display: none !important; }

.news-modal-content { display: flex; flex-direction: column; gap: 14px; padding: 26px 28px 28px; }
.news-modal-title { font-family: 'Montserrat', 'Segoe UI', sans-serif; font-size: 1.3rem; font-weight: 700; line-height: 1.4; color: var(--text-0); margin: 0; }
.news-modal-body { font-size: 1.02rem; line-height: 1.75; color: var(--text-3); white-space: pre-line; overflow-wrap: anywhere; }
.news-modal-foot { padding-top: 12px; border-top: 1px solid var(--line-soft); }
.news-modal-foot[hidden] { display: none !important; }
