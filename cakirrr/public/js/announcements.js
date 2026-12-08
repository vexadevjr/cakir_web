// Ana sayfa: yana kaydırılabilir duyuru ve etkinlik listeleri
(function () {
    "use strict";

    var EMPTY = { duyuru: "Yayında duyuru bulunmamaktadır.", etkinlik: "Planlanmış etkinlik bulunmamaktadır." };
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

    function fact(list, label, value) {
        list.appendChild(el("dt", "", t(label)));
        list.appendChild(el("dd", "", value));
    }

    function buildCard(item) {
        var isEvent = item.type === "etkinlik";
        var when = new Date(item.eventDate || item.createdAt);
        var past = isEvent && item.eventDate && when.getTime() < Date.now();

        var card = el("article", "news-card" + (past ? " is-past" : ""));
        var cover = el("div", "news-cover" + (item.cover ? "" : " is-empty"));
        cover.style.backgroundImage = "url('" + (item.cover || "images/cakir_logo1.webp") + "')";
        if (!item.cover) cover.style.backgroundPosition = "center";
        card.appendChild(cover);

        var body = el("div", "news-card-body");
        var kicker = [t(isEvent ? "Etkinlik" : "Duyuru")];
        if (item.pinned) kicker.push(t("Öne çıkan"));
        if (past) kicker.push(t("Tamamlandı"));
        body.appendChild(el("div", "news-kicker", kicker.join(" · ")));
        body.appendChild(el("h4", "news-title", item.title));
        if (item.body) body.appendChild(el("p", "news-body", item.body));

        var facts = el("dl", "news-facts");
        if (isEvent && item.eventDate) {
            fact(facts, "Tarih", when.toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" }));
            fact(facts, "Saat", when.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }));
        } else {
            fact(facts, "Yayın", when.toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" }));
        }
        if (item.location) fact(facts, "Konum", item.location);
        body.appendChild(facts);

        var href = item.link ? safeHref(item.link) : "";
        if (href) {
            var a = el("a", "news-link", t("Ayrıntılar"));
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
