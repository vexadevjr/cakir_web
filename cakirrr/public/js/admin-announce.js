// Yönetim paneli: duyuru ve etkinlik yönetimi
(function () {
    "use strict";

    var LABELS = { duyuru: "Duyuru", etkinlik: "Etkinlik" };
    var items = [];
    var editingId = null;

    function $(id) { return document.getElementById(id); }
    function core() { return window.cakirAdmin; }

    function toLocalInput(value) {
        if (!value) return "";
        var d = new Date(value);
        if (isNaN(d)) return "";
        var p = function (n) { return (n < 10 ? "0" : "") + n; };
        return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
    }

    function formatDate(value) {
        return new Date(value).toLocaleString("tr-TR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
    }

    function counts() {
        Object.keys(LABELS).forEach(function (type) {
            var id = "newsCount" + type.charAt(0).toUpperCase() + type.slice(1);
            $(id).textContent = items.filter(function (i) { return i.type === type && i.published; }).length;
        });
        $("newsCountDraft").textContent = items.filter(function (i) { return !i.published; }).length;
    }

    function updateCounters() {
        $("newsTitleCount").textContent = $("newsTitle").value.length + "/100";
        $("newsBodyCount").textContent = $("newsBody").value.length + "/1000";
    }

    function updateCover() {
        var id = $("newsCover").value;
        var box = $("newsCoverPreview");
        box.hidden = !id;
        if (id) box.style.backgroundImage = "url('/api/media/" + encodeURIComponent(id) + "/thumb')";
    }

    function loadCovers() {
        return core().api("/api/media").then(function (media) {
            var select = $("newsCover");
            var current = select.value;
            while (select.options.length > 1) select.remove(1);
            media.forEach(function (m) {
                var o = document.createElement("option");
                o.value = m.id;
                o.textContent = m.title;
                select.appendChild(o);
            });
            select.value = current;
            updateCover();
        }).catch(function () { /* kapak seçimi isteğe bağlıdır */ });
    }

    function resetForm() {
        editingId = null;
        ["newsTitle", "newsBody", "newsDate", "newsLocation", "newsLink"].forEach(function (id) { $(id).value = ""; });
        $("newsType").value = "duyuru";
        $("newsCover").value = "";
        updateCover();
        $("newsPinned").checked = false;
        $("newsPublished").checked = true;
        $("newsFormTitle").textContent = "YENİ KAYIT EKLE";
        $("newsCancel").hidden = true;
        updateCounters();
    }

    function fillForm(item) {
        editingId = item.id;
        $("newsType").value = item.type;
        $("newsCover").value = item.coverId || "";
        updateCover();
        $("newsTitle").value = item.title;
        $("newsBody").value = item.body || "";
        $("newsDate").value = toLocalInput(item.eventDate);
        $("newsLocation").value = item.location || "";
        $("newsLink").value = item.link || "";
        $("newsPinned").checked = item.pinned;
        $("newsPublished").checked = item.published;
        $("newsFormTitle").textContent = "KAYDI DÜZENLE";
        $("newsCancel").hidden = false;
        updateCounters();
        $("newsTitle").focus();
    }

    function patch(id, body, okMessage) {
        return core().api("/api/announcements/" + encodeURIComponent(id), { method: "PATCH", body: body })
            .then(function (updated) {
                items = items.map(function (i) { return i.id === updated.id ? updated : i; });
                render();
                core().toast(okMessage);
            })
            .catch(function (err) { core().toast(err.message, "error"); });
    }

    function buildRow(item) {
        var el = core().el;
        var row = el("div", "media-list-item");
        var details = el("div", "item-details");
        details.appendChild(el("div", "item-title", item.title));
        var meta = el("div", "item-meta");
        meta.appendChild(el("span", "badge", LABELS[item.type]));
        if (item.pinned) meta.appendChild(el("span", "badge", "Sabit"));
        meta.appendChild(el("span", "badge " + (item.published ? "result-ok" : "result-block"), item.published ? "Yayında" : "Taslak"));
        meta.appendChild(el("span", "", formatDate(item.eventDate || item.createdAt)));
        details.appendChild(meta);

        var controls = el("div", "item-controls");
        var toggle = el("button", "ctrl-btn", item.published ? "GİZLE" : "YAYINLA");
        var edit = el("button", "ctrl-btn", "DÜZENLE");
        var del = el("button", "ctrl-btn btn-delete", "SİL");
        [toggle, edit, del].forEach(function (b) { b.type = "button"; controls.appendChild(b); });
        toggle.addEventListener("click", function () {
            patch(item.id, { published: !item.published }, item.published ? "Kayıt gizlendi." : "Kayıt yayınlandı.");
        });
        edit.addEventListener("click", function () { fillForm(item); });
        del.addEventListener("click", function () { openDelete(item); });

        row.appendChild(details);
        row.appendChild(controls);
        return row;
    }

    function render() {
        counts();
        var list = $("newsList");
        var filter = $("newsFilter").value;
        list.textContent = "";
        var shown = items.filter(function (i) { return !filter || i.type === filter; });
        if (!shown.length) return list.appendChild(core().el("div", "empty-state", "KAYIT BULUNAMADI"));
        shown.forEach(function (i) { list.appendChild(buildRow(i)); });
    }

    function load() {
        return core().api("/api/announcements/admin")
            .then(function (data) { items = data; render(); })
            .catch(function (err) { core().toast(err.message, "error"); });
    }

    $("newsSave").addEventListener("click", function () {
        var title = $("newsTitle").value.trim();
        if (!title) return core().toast("Başlık boş bırakılamaz.", "error");
        var date = $("newsDate").value;
        var body = {
            type: $("newsType").value,
            title: title,
            body: $("newsBody").value.trim(),
            eventDate: date ? new Date(date).toISOString() : null,
            location: $("newsLocation").value.trim(),
            link: $("newsLink").value.trim(),
            coverId: $("newsCover").value,
            pinned: $("newsPinned").checked,
            published: $("newsPublished").checked
        };
        var btn = $("newsSave");
        btn.disabled = true;
        var path = "/api/announcements" + (editingId ? "/" + encodeURIComponent(editingId) : "");
        core().api(path, { method: editingId ? "PATCH" : "POST", body: body })
            .then(function (saved) {
                items = editingId ? items.map(function (i) { return i.id === saved.id ? saved : i; }) : [saved].concat(items);
                resetForm();
                render();
                core().toast("Kayıt kaydedildi.");
            })
            .catch(function (err) { core().toast(err.message, "error"); })
            .then(function () { btn.disabled = false; });
    });

    $("newsCancel").addEventListener("click", resetForm);
    $("newsFilter").addEventListener("change", render);
    $("newsCover").addEventListener("change", updateCover);
    document.addEventListener("admin:tab", function (e) { if (e.detail === "news") loadCovers(); });
    $("newsTitle").addEventListener("input", updateCounters);
    $("newsBody").addEventListener("input", updateCounters);

    // Silme onayı: ortak pencere yeniden kullanılır
    var pendingDelete = null;
    function openDelete(item) {
        pendingDelete = item;
        $("deleteText").textContent = "“" + item.title + "” kalıcı olarak silinecek. Bu işlem geri alınamaz.";
        $("deleteModal").hidden = false;
    }

    // Medya modülünün silme düğmesinden önce çalışır; yalnızca duyuru bekliyorsa devralır
    $("deleteConfirm").addEventListener("click", function (e) {
        if (!pendingDelete) return;
        e.stopImmediatePropagation();
        var target = pendingDelete;
        core().api("/api/announcements/" + encodeURIComponent(target.id), { method: "DELETE" })
            .then(function () {
                items = items.filter(function (i) { return i.id !== target.id; });
                if (editingId === target.id) resetForm();
                render();
                core().toast("Kayıt silindi.");
            })
            .catch(function (err) { core().toast(err.message, "error"); })
            .then(function () { pendingDelete = null; $("deleteModal").hidden = true; });
    }, true);

    // Pencere her kapandığında (vazgeç, Esc, dış tıklama) bekleyen silme temizlenir
    new MutationObserver(function () { if ($("deleteModal").hidden) pendingDelete = null; })
        .observe($("deleteModal"), { attributes: true, attributeFilter: ["hidden"] });

    document.addEventListener("admin:ready", function () { resetForm(); load(); });
})();
