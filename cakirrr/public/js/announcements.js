(function () {
    "use strict";
    var EMPTY = { duyuru: "Yayında duyuru bulunmamaktadır.", etkinlik: "Planlanmış konvoy bulunmamaktadır." };
    var data = null, modalEl = null;

    function t(s) { return window.I18N ? window.I18N.t(s) : s; }
    function locale() { return window.I18N ? window.I18N.locale : "tr-TR"; }
    function el(tag, cls, txt) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (txt !== undefined) n.textContent = txt;
        return n;
    }
    function safeHref(url) {
        try { var u = new URL(url); return (u.protocol === "https:" || u.protocol === "http:") ? u.href : ""; }
        catch (e) { return ""; }
    }
    function link(href, label, cls) {
        var a = el("a", cls, t(label));
        a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer";
        return a;
    }
    function fmt(d, opts) { return d.toLocaleDateString(locale(), opts); }

    function closeModal() {
        if (!modalEl) return;
        modalEl.backdrop.hidden = true;
        document.body.style.overflow = "";
    }
    function ensureModal() {
        if (modalEl) return modalEl;
        var backdrop = el("div", "news-modal-backdrop"); backdrop.hidden = true;
        var dialog = el("div", "news-modal");
        var closeBtn = el("button", "news-modal-close", "✕"); closeBtn.type = "button";
        closeBtn.addEventListener("click", closeModal);
        var cover = el("div", "news-modal-cover"), content = el("div", "news-modal-content");
        var meta = el("div", "notice-meta"), title = el("h3", "news-modal-title");
        var loc = el("div", "cal-card-loc"), body = el("div", "news-modal-body"), foot = el("div", "news-modal-foot");
        [meta, title, loc, body, foot].forEach(function (x) { content.appendChild(x); });
        [closeBtn, cover, content].forEach(function (x) { dialog.appendChild(x); });
        backdrop.appendChild(dialog); document.body.appendChild(backdrop);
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
            var when = new Date(item.eventDate || item.createdAt);
            var ds = fmt(when, { day: "2-digit", month: "long", year: "numeric" });
            if (item.eventDate) ds += " · " + when.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
            m.meta.appendChild(el("span", "notice-tag", ds));
        } else {
            m.meta.appendChild(el("span", "notice-tag", t(item.pinned ? "Öne çıkan" : "Duyuru")));
            m.meta.appendChild(el("time", "notice-date", fmt(new Date(item.createdAt), { day: "2-digit", month: "2-digit", year: "numeric" })));
        }
        m.title.textContent = item.title;
        m.loc.hidden = !item.location; m.loc.textContent = item.location || "";
        m.body.textContent = item.body || "";
        m.foot.textContent = "";
        var href = item.link ? safeHref(item.link) : "";
        m.foot.hidden = !href;
        if (href) m.foot.appendChild(link(href, isEvent ? "Etkinlik Sayfası" : "Ayrıntılar", "cal-btn"));
        m.backdrop.hidden = false; document.body.style.overflow = "hidden";
    }
    function isLong(txt) { return txt && (txt.length > 110 || txt.split("\n").length > 3); }

    function buildNotice(item) {
        var card = el("article", "notice-card");
        var cover = el("div", "notice-cover" + (item.cover ? "" : " is-empty"));
        cover.style.backgroundImage = "url('" + (item.cover || "images/cakir_logo1.webp") + "')";
        card.appendChild(cover);
        var body = el("div", "notice-body"), meta = el("div", "notice-meta");
        meta.appendChild(el("span", "notice-tag", t(item.pinned ? "Öne çıkan" : "Duyuru")));
        meta.appendChild(el("time", "notice-date", fmt(new Date(item.createdAt), { day: "2-digit", month: "2-digit", year: "numeric" })));
        body.appendChild(meta);
        body.appendChild(el("h4", "notice-title", item.title));
        if (item.body) body.appendChild(el("p", "notice-text", item.body));
        var href = item.link ? safeHref(item.link) : "", foot = el("div", "notice-foot");
        if (isLong(item.body)) {
            var rb = el("button", "notice-link notice-read-btn", t("Devamını Oku")); rb.type = "button";
            rb.addEventListener("click", function () { openModal(item, false); });
            foot.appendChild(rb);
        }
        if (href) foot.appendChild(link(href, "Ayrıntılar", "notice-link"));
        body.appendChild(foot); card.appendChild(body);
        return card;
    }

    function buildEventCard(item, past) {
        var when = new Date(item.eventDate || item.createdAt);
        var card = el("article", "notice-card cal-card" + (past ? " is-past" : ""));
        var cover = el("div", "notice-cover" + (item.cover ? "" : " is-empty"));
        cover.style.backgroundImage = "url('" + (item.cover || "images/cakir_logo1.webp") + "')";
        card.appendChild(cover);
        var body = el("div", "notice-body"), meta = el("div", "notice-meta");
        var ds = fmt(when, { day: "2-digit", month: "short", year: "numeric" });
        if (item.eventDate) ds += " · " + when.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
        meta.appendChild(el("span", "notice-tag", ds));
        body.appendChild(meta);
        body.appendChild(el("h4", "notice-title", item.title));
        if (item.location) body.appendChild(el("div", "cal-card-loc", item.location));
        if (item.body) body.appendChild(el("p", "notice-text", item.body));
        var href = item.link ? safeHref(item.link) : "", foot = el("div", "notice-foot");
        if (isLong(item.body)) {
            var rb = el("button", "notice-link notice-read-btn", t("Devamını Oku")); rb.type = "button";
            rb.addEventListener("click", function () { openModal(item, true); });
            foot.appendChild(rb);
        }
        if (past) foot.appendChild(el("span", "cal-status", t("Tamamlandı")));
        else if (href) foot.appendChild(link(href, "Etkinlik Sayfası", "cal-btn"));
        else foot.appendChild(el("span", "cal-status", t("Bağlantı yakında")));
        body.appendChild(foot); card.appendChild(body);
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
        var upcoming = data.etkinlik || [], past = data.gecmis || [], groups = [];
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
