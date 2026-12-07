// Ana sayfa: duyuru, konvoy ve etkinlik listeleri
(function () {
    "use strict";

    var EMPTY = { duyuru: "Şu an duyuru yok.", konvoy: "Planlanmış konvoy yok.", etkinlik: "Yaklaşan etkinlik yok." };
    var data = null;

    function t(s) { return window.I18N ? window.I18N.t(s) : s; }
    function locale() { return window.I18N ? window.I18N.locale : "tr-TR"; }

    function el(tag, className, text) {
        var n = document.createElement(tag);
        if (className) n.className = className;
        if (text !== undefined) n.textContent = text;
        return n;
    }

    function fmt(value, withTime) {
        var opts = { day: "2-digit", month: "long", year: "numeric" };
        if (withTime) { opts.hour = "2-digit"; opts.minute = "2-digit"; }
        return new Date(value).toLocaleString(locale(), opts);
    }

    function safeHref(url) {
        try {
            var u = new URL(url);
            return u.protocol === "https:" || u.protocol === "http:" ? u.href : "";
        } catch (e) { return ""; }
    }

    function buildCard(item) {
        var card = el("article", "news-card");
        var meta = el("div", "news-meta");
        if (item.pinned) meta.appendChild(el("span", "news-pin", t("SABİT")));
        if (item.eventDate) meta.appendChild(el("span", "", fmt(item.eventDate, true)));
        else meta.appendChild(el("span", "", fmt(item.createdAt, false)));
        if (item.location) meta.appendChild(el("span", "", item.location));
        card.appendChild(meta);
        card.appendChild(el("h4", "news-title", item.title));
        if (item.body) card.appendChild(el("p", "news-body", item.body));
        var href = item.link ? safeHref(item.link) : "";
        if (href) {
            var a = el("a", "news-link", t("DETAYLAR"));
            a.href = href;
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            card.appendChild(a);
        }
        return card;
    }

    function render() {
        if (!data) return;
        Object.keys(EMPTY).forEach(function (type) {
            var list = document.querySelector('[data-list="' + type + '"]');
            if (!list) return;
            list.textContent = "";
            var items = data[type] || [];
            if (!items.length) return list.appendChild(el("div", "news-empty", t(EMPTY[type])));
            items.forEach(function (item) { list.appendChild(buildCard(item)); });
        });
    }

    if (!document.getElementById("duyurular")) return;
    fetch("/api/announcements")
        .then(function (res) { return res.ok ? res.json() : null; })
        .then(function (json) { data = json || {}; render(); })
        .catch(function () { data = {}; render(); });
    document.addEventListener("i18n:change", render);
})();
