// Yönetim paneli: genel bakış, sayfa başlığı ve hızlı işlemler
(function () {
    "use strict";

    var DAYS = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
    var TYPE_LABELS = { duyuru: "Duyuru", konvoy: "Konvoy", etkinlik: "Etkinlik" };

    function $(id) { return document.getElementById(id); }
    function core() { return window.cakirAdmin; }
    function nf(n) { return Number(n || 0).toLocaleString("tr-TR"); }
    function ago(value) {
        var sec = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
        if (sec < 60) return "az önce";
        if (sec < 3600) return Math.floor(sec / 60) + " dk önce";
        if (sec < 86400) return Math.floor(sec / 3600) + " sa önce";
        return Math.floor(sec / 86400) + " gün önce";
    }
    function safe(promise) { return promise.catch(function () { return null; }); }

    function clear(node) { node.textContent = ""; return node; }

    function statusRow(list, label, value, dot) {
        var li = core().el("li");
        var left = core().el("span");
        left.appendChild(core().el("i", "dot" + (dot ? " dot-" + dot : "")));
        left.appendChild(document.createTextNode(label));
        li.appendChild(left);
        li.appendChild(core().el("strong", "", value));
        list.appendChild(li);
    }

    function miniRow(list, title, sub, badgeText, badgeClass) {
        var row = core().el("div", "mini-row");
        var main = core().el("div", "mini-row-main");
        main.appendChild(core().el("div", "mini-row-title", title));
        main.appendChild(core().el("div", "mini-row-sub", sub));
        row.appendChild(main);
        if (badgeText) row.appendChild(core().el("span", "badge " + (badgeClass || ""), badgeText));
        list.appendChild(row);
    }

    function emptyMini(list, text) { list.appendChild(core().el("div", "mini-empty", text)); }

    function renderChart(points) {
        var box = clear($("ovChart"));
        var last = (points || []).slice(-7);
        if (!last.length) return box.appendChild(core().el("div", "mini-empty", "Veri yok"));
        var max = Math.max.apply(null, last.map(function (p) { return p.views; }).concat([1]));
        last.forEach(function (p) {
            var col = core().el("div", "mini-bar");
            col.appendChild(core().el("span", "mini-bar-val", nf(p.views)));
            var fill = core().el("div", "mini-bar-fill");
            fill.style.height = Math.max(2, Math.round((p.views / max) * 100)) + "%";
            col.appendChild(fill);
            var d = new Date(String(p.key).slice(0, 10) + "T12:00:00");
            col.appendChild(core().el("span", "mini-bar-label", isNaN(d) ? String(p.key) : DAYS[d.getDay()]));
            col.title = nf(p.views) + " ziyaret · " + nf(p.uniques) + " tekil";
            box.appendChild(col);
        });
    }

    function load() {
        var api = core().api;
        Promise.all([
            safe(api("/api/analytics/overview?range=week")),
            safe(api("/api/media")),
            safe(api("/api/team/admin")),
            safe(api("/api/announcements/admin")),
            safe(api("/api/analytics/logins?limit=5"))
        ]).then(function (r) {
            var stats = r[0], media = r[1], team = r[2], news = r[3], logins = r[4];

            if (stats) {
                $("ovVisits").textContent = nf(stats.totals.day.views);
                $("ovVisitsSub").textContent = nf(stats.totals.day.uniques) + " tekil ziyaretçi";
                $("ovWeek").textContent = nf(stats.totals.week.views);
                $("ovWeekSub").textContent = nf(stats.totals.week.uniques) + " tekil ziyaretçi";
                renderChart(stats.points);
            }
            if (media) {
                var bytes = media.reduce(function (s, i) { return s + (i.size || 0); }, 0);
                $("ovMedia").textContent = nf(media.length);
                $("ovMediaSub").textContent = (bytes / (1024 * 1024)).toFixed(1) + " MB depolama";
            }
            if (team) {
                $("ovTeam").textContent = nf(team.items.length);
                $("ovTeamSub").textContent = team.items.filter(function (m) { return m.discordId; }).length + " Discord bağlantılı";
            }

            var sys = clear($("ovStatus"));
            statusRow(sys, "Veritabanı", stats || media ? "Bağlı" : "Erişilemiyor", stats || media ? "ok" : "bad");
            statusRow(sys, "Discord entegrasyonu", team ? (team.discordConfigured ? "Yapılandırıldı" : "Yapılandırılmadı") : "—", team && team.discordConfigured ? "ok" : "warn");
            if (logins) {
                statusRow(sys, "Başarısız giriş (24 sa)", nf(logins.summary.failed24h), logins.summary.failed24h > 5 ? "bad" : logins.summary.failed24h ? "warn" : "ok");
                statusRow(sys, "Başarılı giriş (24 sa)", nf(logins.summary.success24h), "ok");
            }
            if (stats) statusRow(sys, "Kayıtlı ziyaret", nf(stats.recordedVisits), "");

            var content = clear($("ovContent"));
            if (news) {
                Object.keys(TYPE_LABELS).forEach(function (t) {
                    var all = news.filter(function (i) { return i.type === t; });
                    var live = all.filter(function (i) { return i.published; }).length;
                    statusRow(content, TYPE_LABELS[t], live + " yayında / " + all.length + " toplam", live ? "ok" : "");
                });
                statusRow(content, "Sabitlenmiş", nf(news.filter(function (i) { return i.pinned && i.published; }).length), "");
            } else {
                emptyMini(content, "Veri alınamadı");
            }

            var rn = clear($("ovRecentNews"));
            if (news && news.length) {
                news.slice(0, 5).forEach(function (i) {
                    miniRow(rn, i.title, TYPE_LABELS[i.type] + " · " + ago(i.createdAt), i.published ? "Yayında" : "Taslak", i.published ? "result-ok" : "result-block");
                });
            } else emptyMini(rn, "Henüz kayıt yok");

            var rl = clear($("ovRecentLogins"));
            if (logins && logins.items.length) {
                logins.items.slice(0, 5).forEach(function (a) {
                    miniRow(rl, a.ip, (a.username || "—") + " · " + ago(a.createdAt), a.success ? "Başarılı" : "Başarısız", a.success ? "result-ok" : "result-fail");
                });
            } else emptyMini(rl, "Kayıt yok");
        });
    }

    function setHeader(name) {
        var tab = document.querySelector('.admin-tab[data-tab="' + name + '"]');
        if (!tab) return;
        $("pageTitle").textContent = tab.getAttribute("data-title") || "";
        $("pageDesc").textContent = tab.getAttribute("data-desc") || "";
    }

    document.querySelectorAll("[data-goto]").forEach(function (b) {
        b.addEventListener("click", function () {
            var tab = document.querySelector('.admin-tab[data-tab="' + b.getAttribute("data-goto") + '"]');
            if (tab) tab.click();
        });
    });

    document.addEventListener("admin:tab", function (e) {
        setHeader(e.detail);
        window.scrollTo({ top: 0 });
        if (e.detail === "overview") load();
    });

    document.addEventListener("admin:ready", function () {
        var name = $("userChip").textContent || "";
        $("userAvatar").textContent = name.charAt(0);
        $("ovHello").textContent = "Merhaba, " + name.charAt(0) + name.slice(1).toLocaleLowerCase("tr-TR");
        $("ovDate").textContent = new Date().toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    });
})();
