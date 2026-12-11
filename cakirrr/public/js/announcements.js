// Ana sayfa: resmi duyurular (eşit kart ızgarası) ve konvoy takvimi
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

    // ---------- Konvoy takvimi ----------
    function buildRow(item, past) {
        var when = new Date(item.eventDate || item.createdAt);
        var row = el("li", "cal-row" + (past ? " is-past" : ""));

        var date = el("div", "cal-date");
        date.appendChild(el("span", "cal-month", fmt(when, { month: "short" })));
        date.appendChild(el("span", "cal-day", String(when.getDate())));
        date.appendChild(el("span", "cal-weekday", fmt(when, { weekday: "short" })));
        row.appendChild(date);

        var info = el("div", "cal-info");
        info.appendChild(el("h4", "cal-title", item.title));
        var meta = el("div", "cal-meta");
        if (item.eventDate) meta.appendChild(el("span", "", when.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" })));
        if (item.location) meta.appendChild(el("span", "", item.location));
        if (meta.childNodes.length) info.appendChild(meta);
        if (item.body) info.appendChild(el("p", "cal-text", item.body));
        row.appendChild(info);

        var action = el("div", "cal-action");
        var href = item.link ? safeHref(item.link) : "";
        if (past) action.appendChild(el("span", "cal-status", t("Tamamlandı")));
        else if (href) action.appendChild(link(href, "Etkinlik Sayfası", "cal-btn"));
        else action.appendChild(el("span", "cal-status", t("Bağlantı yakında")));
        row.appendChild(action);
        return row;
    }

    function buildMonth(label, items, past) {
        var group = el("section", "cal-month-group");
        group.appendChild(el("h4", "cal-month-title", label));
        var list = el("ul", "cal-list");
        items.forEach(function (i) { list.appendChild(buildRow(i, past)); });
        group.appendChild(list);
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
