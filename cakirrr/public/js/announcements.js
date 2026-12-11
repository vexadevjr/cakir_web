// Ana sayfa: resmi duyurular ve konvoy takvimi (eşit dikey kart ızgarası)
(function () {
    "use strict";

    var EMPTY = { duyuru: "Yayında duyuru bulunmamaktadır.", etkinlik: "Planlanmış konvoy bulunmamaktadır." };
    var data = null;

    function t(s) { return window.I18N ? window.I18N.t(s) : s; }
    function locale() { return window.I18N ? window.I18N.locale : "tr-TR"; }

    function el(tag, className, text) {
        var n = document.createElement(tag);
        if (className) n.className = className;
        if (text !== undefined) n.textContent = text;
        return n;
    }

    function safeHref(url) {
        try {
            var u = new URL(url);
            return u.protocol === "https:" || u.protocol === "http:" ? u.href : "";
        } catch (e) { return ""; }
    }

    function link(href, label, className) {
        var a = el("a", className, t(label));
        a.href = href;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        return a;
    }

    function fmt(date, opts) { return date.toLocaleDateString(locale(), opts); }

    // ---------- Duyurular ----------
    function buildNotice(item) {
        var card = el("article", "notice-card");
        var cover = el("div", "notice-cover" + (item.cover ? "" : " is-empty"));
        cover.style.backgroundImage = "url('" + (item.cover || "images/cakir_logo1.webp") + "')";
        card.appendChild(cover);

        var body = el("div", "notice-body");
        var meta = el("div", "notice-meta");
        meta.appendChild(el("span", "notice-tag", t(item.pinned ? "Öne çıkan" : "Duyuru")));
        meta.appendChild(el("time", "notice-date", fmt(new Date(item.createdAt), { day: "2-digit", month: "2-digit", year: "numeric" })));
        body.appendChild(meta);
        body.appendChild(el("h4", "notice-title", item.title));
        if (item.body) body.appendChild(el("p", "notice-text", item.body));

        var href = item.link ? safeHref(item.link) : "";
        var foot = el("div", "notice-foot");
        if (href) foot.appendChild(link(href, "Ayrıntılar", "notice-link"));
        body.appendChild(foot);
        card.appendChild(body);
        return card;
    }

    // ---------- Konvoy takvimi (Dikey Kart) ----------
    function buildEventCard(item, past) {
        var when = new Date(item.eventDate || item.createdAt);
        var card = el("article", "notice-card cal-card" + (past ? " is-past" : ""));

        var cover = el("div", "notice-cover" + (item.cover ? "" : " is-empty"));
        cover.style.backgroundImage = "url('" + (item.cover || "images/cakir_logo1.webp") + "')";
        card.appendChild(cover);

        var body = el("div", "notice-body");
        var meta = el("div", "notice-meta");
        var dateStr = fmt(when, { day: "2-digit", month: "short", year: "numeric" });
        if (item.eventDate) {
            dateStr += " · " + when.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
        }
        meta.appendChild(el("span", "notice-tag", dateStr));
        body.appendChild(meta);

        body.appendChild(el("h4", "notice-title", item.title));

        if (item.location) {
            body.appendChild(el("div", "cal-card-loc", item.location));
        }

        if (item.body) body.appendChild(el("p", "notice-text", item.body));

        var href = item.link ? safeHref(item.link) : "";
        var foot = el("div", "notice-foot");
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

    function groupByMonth(items) {
        var groups = [];
        items.forEach(function (item) {
            var d = new Date(item.eventDate || item.createdAt);
            var label = fmt(d, { month: "long", year: "numeric" });
            var last = groups[groups.length - 1];
            if (last && last.label === label) last.items.push(item);
            else groups.push({ label: label, items: [item] });
        });
        return groups;
    }

    function renderCalendar(box) {
        box.textContent = "";
        var upcoming = data.etkinlik || [];
        var past = data.gecmis || [];
        if (!upcoming.length) box.appendChild(el("div", "news-empty", t(data.error ? "Takvim şu an yüklenemiyor." : EMPTY.etkinlik)));
        groupByMonth(upcoming).forEach(function (g) { box.appendChild(buildMonth(g.label, g.items, false)); });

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
        grid.textContent = "";
        var notices = data.duyuru || [];
        if (!notices.length) grid.appendChild(el("div", "news-empty", t(data.error ? "Duyurular şu an yüklenemiyor." : EMPTY.duyuru)));
        notices.forEach(function (item) { grid.appendChild(buildNotice(item)); });
        renderCalendar(document.querySelector('[data-list="etkinlik"]'));
    }

    if (!document.getElementById("duyurular")) return;
    fetch("/api/announcements")
        .then(function (res) {
            if (!res.ok) throw new Error("HTTP " + res.status);
            return res.json();
        })
        .then(function (json) { data = json || {}; render(); })
        .catch(function (err) {
            console.warn("[Duyurular] Yüklenemedi:", err.message);
            data = { error: true };
            render();
        });
    document.addEventListener("i18n:change", render);
})();
