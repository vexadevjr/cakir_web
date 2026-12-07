// Ana sayfa: yana kaydırılabilir duyuru ve etkinlik şeritleri
(function () {
    "use strict";

    var EMPTY = { duyuru: "Şu an yayında duyuru yok.", etkinlik: "Yaklaşan etkinlik yok." };
    var FALLBACK_COVER = "images/cakir_banner1.webp";
    var ICON_TIME = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
    var ICON_PIN = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>';
    var data = null;

    function t(s) { return window.I18N ? window.I18N.t(s) : s; }
    function locale() { return window.I18N ? window.I18N.locale : "tr-TR"; }

    function el(tag, className, text) {
        var n = document.createElement(tag);
        if (className) n.className = className;
        if (text !== undefined) n.textContent = text;
        return n;
    }

    function metaRow(icon, text) {
        var row = el("div", "news-meta-row");
        var i = el("span");
        i.innerHTML = icon; // yalnızca sabit SVG
        row.appendChild(i);
        row.appendChild(el("span", "", text));
        return row;
    }

    function safeHref(url) {
        try {
            var u = new URL(url);
            return u.protocol === "https:" || u.protocol === "http:" ? u.href : "";
        } catch (e) { return ""; }
    }

    function buildCard(item) {
        var when = new Date(item.eventDate || item.createdAt);
        var isEvent = item.type === "etkinlik";
        var past = isEvent && item.eventDate && when.getTime() < Date.now();

        var card = el("article", "news-card" + (past ? " is-past" : ""));

        var cover = el("div", "news-cover");
        cover.style.backgroundImage = "url('" + (item.cover || FALLBACK_COVER) + "')";
        var badges = el("div", "news-badges");
        badges.appendChild(el("span", "news-badge is-strong", t(isEvent ? "ETKİNLİK" : "DUYURU")));
        if (item.pinned) badges.appendChild(el("span", "news-badge", t("SABİT")));
        if (past) badges.appendChild(el("span", "news-badge", t("TAMAMLANDI")));
        cover.appendChild(badges);

        var date = el("div", "news-date");
        date.appendChild(el("b", "", String(when.getDate())));
        date.appendChild(el("span", "", when.toLocaleDateString(locale(), { month: "short" })));
        cover.appendChild(date);
        card.appendChild(cover);

        var body = el("div", "news-card-body");
        body.appendChild(el("h4", "news-title", item.title));
        if (item.body) body.appendChild(el("p", "news-body", item.body));

        var meta = el("div", "news-meta");
        var opts = isEvent && item.eventDate
            ? { weekday: "short", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }
            : { day: "numeric", month: "long", year: "numeric" };
        meta.appendChild(metaRow(ICON_TIME, when.toLocaleString(locale(), opts)));
        if (item.location) meta.appendChild(metaRow(ICON_PIN, item.location));
        body.appendChild(meta);

        var href = item.link ? safeHref(item.link) : "";
        if (href) {
            var a = el("a", "news-link", t("DETAYLARI GÖRÜNTÜLE"));
            a.href = href;
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            body.appendChild(a);
        }
        card.appendChild(body);
        return card;
    }

    function updateArrows(block) {
        var track = block.querySelector(".news-track");
        var prev = block.querySelector('[data-dir="-1"]');
        var next = block.querySelector('[data-dir="1"]');
        var max = track.scrollWidth - track.clientWidth - 2;
        prev.disabled = track.scrollLeft <= 2;
        next.disabled = track.scrollLeft >= max;
    }

    function render() {
        if (!data) return;
        document.querySelectorAll(".news-block").forEach(function (block) {
            var type = block.getAttribute("data-type");
            var track = block.querySelector(".news-track");
            track.textContent = "";
            var items = data[type] || [];
            if (!items.length) track.appendChild(el("div", "news-empty", t(EMPTY[type])));
            items.forEach(function (item) { track.appendChild(buildCard(item)); });
            updateArrows(block);
        });
    }

    document.querySelectorAll(".news-block").forEach(function (block) {
        var track = block.querySelector(".news-track");
        block.querySelectorAll(".news-arrow").forEach(function (btn) {
            btn.addEventListener("click", function () {
                track.scrollBy({ left: Number(btn.getAttribute("data-dir")) * Math.max(280, track.clientWidth * 0.8) });
            });
        });
        track.addEventListener("scroll", function () { updateArrows(block); }, { passive: true });
        track.addEventListener("keydown", function (e) {
            if (e.key === "ArrowRight") track.scrollBy({ left: 300 });
            if (e.key === "ArrowLeft") track.scrollBy({ left: -300 });
        });
    });
    window.addEventListener("resize", function () {
        document.querySelectorAll(".news-block").forEach(updateArrows);
    });

    if (!document.getElementById("duyurular")) return;
    fetch("/api/announcements")
        .then(function (res) { return res.ok ? res.json() : null; })
        .then(function (json) { data = json || {}; render(); })
        .catch(function () { data = {}; render(); });
    document.addEventListener("i18n:change", render);
})();
