(function () {
    "use strict";

    var EMPTY = {
        duyuru: "Yayında duyuru bulunmamaktadır.",
        etkinlik: "Planlanmış konvoy bulunmamaktadır."
    };

    var data = null;
    var modalEl = null;

    function t(s) {
        return window.I18N ? window.I18N.t(s) : s;
    }

    function locale() {
        return window.I18N ? window.I18N.locale : "tr-TR";
    }

    function el(tag, className, text) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function safeHref(url) {
        try {
            var parsed = new URL(url);
            if (parsed.protocol === "https:" || parsed.protocol === "http:") {
                return parsed.href;
            }
            return "";
        } catch (err) {
            return "";
        }
    }

    function link(href, label, className) {
        var anchor = el("a", className, t(label));
        anchor.href = href;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        return anchor;
    }

    function fmt(date, opts) {
        return date.toLocaleDateString(locale(), opts);
    }

    function formatDateTime(item, longMonth) {
        var rawDate = item.eventDate || item.createdAt;
        var dateObj = new Date(rawDate);
        var dateText = fmt(dateObj, {
            day: "2-digit",
            month: longMonth ? "long" : "2-digit",
            year: "numeric"
        });
        if (item.eventDate) {
            var timeText = dateObj.toLocaleTimeString(locale(), {
                hour: "2-digit",
                minute: "2-digit"
            });
            dateText = dateText + " · " + timeText;
        }
        return dateText;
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
        var locationBox = el("div", "cal-card-loc");
        var body = el("div", "news-modal-body");
        var foot = el("div", "news-modal-foot");

        content.appendChild(meta);
        content.appendChild(title);
        content.appendChild(locationBox);
        content.appendChild(body);
        content.appendChild(foot);

        dialog.appendChild(closeBtn);
        dialog.appendChild(cover);
        dialog.appendChild(content);
        backdrop.appendChild(dialog);
        document.body.appendChild(backdrop);

        backdrop.addEventListener("click", function (event) {
            if (event.target === backdrop) closeModal();
        });

        document.addEventListener("keydown", function (event) {
            if (event.key === "Escape" && !backdrop.hidden) closeModal();
        });

        modalEl = {
            backdrop: backdrop,
            cover: cover,
            meta: meta,
            title: title,
            locationBox: locationBox,
            body: body,
            foot: foot
        };

        return modalEl;
    }
    function openModal(item, isEvent) {
        var modal = ensureModal();

        modal.cover.hidden = !item.cover;
        if (item.cover) {
            modal.cover.style.backgroundImage = "url('" + item.cover + "')";
        }

        modal.meta.textContent = "";
        if (isEvent) {
            modal.meta.appendChild(el("span", "notice-tag", formatDateTime(item, true)));
        } else {
            var tagText = t(item.pinned ? "Öne çıkan" : "Duyuru");
            modal.meta.appendChild(el("span", "notice-tag", tagText));
            modal.meta.appendChild(el("time", "notice-date", formatDateTime(item, false)));
        }

        modal.title.textContent = item.title;
        modal.locationBox.hidden = !item.location;
        modal.locationBox.textContent = item.location || "";
        modal.body.textContent = item.body || "";

        modal.foot.textContent = "";
        var href = item.link ? safeHref(item.link) : "";
        modal.foot.hidden = !href;
        if (href) {
            var btnLabel = isEvent ? "Etkinlik Sayfası" : "Ayrıntılar";
            modal.foot.appendChild(link(href, btnLabel, "cal-btn"));
        }

        modal.backdrop.hidden = false;
        document.body.style.overflow = "hidden";
    }

    function isLongText(text) {
        if (!text) return false;
        return text.length > 100 || text.split("\n").length > 3;
    }

    function buildNoticeCard(item) {
        var card = el("article", "notice-card");
        card.addEventListener("click", function (event) {
            if (!event.target.closest("a")) {
                openModal(item, false);
            }
        });

        var cover = el("div", "notice-cover" + (item.cover ? "" : " is-empty"));
        cover.style.backgroundImage = "url('" + (item.cover || "images/cakir_logo1.webp") + "')";
        card.appendChild(cover);

        var body = el("div", "notice-body");
        var meta = el("div", "notice-meta");
        meta.appendChild(el("span", "notice-tag", t(item.pinned ? "Öne çıkan" : "Duyuru")));
        meta.appendChild(el("time", "notice-date", formatDateTime(item, false)));
        body.appendChild(meta);

        body.appendChild(el("h4", "notice-title", item.title));
        if (item.location) {
            body.appendChild(el("div", "cal-card-loc", item.location));
        }
        if (item.body) {
            body.appendChild(el("p", "notice-text", item.body));
        }

        var href = item.link ? safeHref(item.link) : "";
        var foot = el("div", "notice-foot");

        if (isLongText(item.body)) {
            var readBtn = el("button", "notice-read-btn", t("Devamını Oku"));
            readBtn.type = "button";
            readBtn.addEventListener("click", function (event) {
                event.stopPropagation();
                openModal(item, false);
            });
            foot.appendChild(readBtn);
        }

        if (href) {
            foot.appendChild(link(href, "Ayrıntılar", "notice-link"));
        }

        if (foot.childNodes.length) {
            body.appendChild(foot);
        }

        card.appendChild(body);
        return card;
    }

    function buildEventCard(item, past) {
        var card = el("article", "notice-card cal-card" + (past ? " is-past" : ""));
        card.addEventListener("click", function (event) {
            if (!event.target.closest("a")) {
                openModal(item, true);
            }
        });

        var cover = el("div", "notice-cover" + (item.cover ? "" : " is-empty"));
        cover.style.backgroundImage = "url('" + (item.cover || "images/cakir_logo1.webp") + "')";
        card.appendChild(cover);

        var body = el("div", "notice-body");
        var meta = el("div", "notice-meta");
        meta.appendChild(el("span", "notice-tag", formatDateTime(item, false)));
        body.appendChild(meta);

        body.appendChild(el("h4", "notice-title", item.title));
        if (item.location) {
            body.appendChild(el("div", "cal-card-loc", item.location));
        }
        if (item.body) {
            body.appendChild(el("p", "notice-text", item.body));
        }

        var href = item.link ? safeHref(item.link) : "";
        var foot = el("div", "notice-foot");

        if (isLongText(item.body)) {
            var readBtn = el("button", "notice-read-btn", t("Devamını Oku"));
            readBtn.type = "button";
            readBtn.addEventListener("click", function (event) {
                event.stopPropagation();
                openModal(item, true);
            });
            foot.appendChild(readBtn);
        }

        if (past) {
            foot.appendChild(el("span", "cal-status", t("Tamamlandı")));
        } else if (href) {
            foot.appendChild(link(href, "Etkinlik Sayfası", "cal-btn"));
        } else {
            foot.appendChild(el("span", "cal-status", t("Bağlantı yakında")));
        }

        body.appendChild(foot);
        card.appendChild(body);
        return card;
    }
    function buildMonth(label, items, past) {
        var group = el("section", "cal-month-group");
        group.appendChild(el("h4", "cal-month-title", label));
        var grid = el("div", "notice-grid");
        items.forEach(function (item) {
            grid.appendChild(buildEventCard(item, past));
        });
        group.appendChild(grid);
        return group;
    }

    function groupByMonth(items) {
        var groups = [];
        items.forEach(function (item) {
            var dateObj = new Date(item.eventDate || item.createdAt);
            var label = fmt(dateObj, { month: "long", year: "numeric" });
            var last = groups[groups.length - 1];
            if (last && last.label === label) {
                last.items.push(item);
            } else {
                groups.push({ label: label, items: [item] });
            }
        });
        return groups;
    }

    function renderCalendar(box) {
        if (!box) return;
        box.textContent = "";

        var upcoming = data.etkinlik || [];
        var past = data.gecmis || [];

        if (!upcoming.length) {
            var emptyText = data.error ? "Takvim şu an yüklenemiyor." : EMPTY.etkinlik;
            box.appendChild(el("div", "news-empty", t(emptyText)));
        }

        groupByMonth(upcoming).forEach(function (group) {
            box.appendChild(buildMonth(group.label, group.items, false));
        });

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
            if (!notices.length) {
                var emptyText = data.error ? "Duyurular şu an yüklenemiyor." : EMPTY.duyuru;
                grid.appendChild(el("div", "news-empty", t(emptyText)));
            }
            notices.forEach(function (item) {
                grid.appendChild(buildNoticeCard(item));
            });
        }

        renderCalendar(document.querySelector('[data-list="etkinlik"]'));
    }

    if (!document.getElementById("duyurular")) return;

    fetch("/api/announcements")
        .then(function (res) {
            if (!res.ok) throw new Error("HTTP " + res.status);
            return res.json();
        })
        .then(function (json) {
            data = json || {};
            render();
        })
        .catch(function (err) {
            console.warn("[Duyurular] Yüklenemedi:", err.message);
            data = { error: true };
            render();
        });

    document.addEventListener("i18n:change", render);
})();
