// Yönetim paneli: duyuru ve konvoy takvimi yönetimi
(function () {
    "use strict";

    var LABELS = { duyuru: "Duyuru", etkinlik: "Konvoy" };
    var MAX_BYTES = 8 * 1024 * 1024;
    var ALLOWED = ["image/jpeg", "image/png", "image/webp"];
    var items = [];
    var editingId = null;
    var pendingFile = null;
    var currentCover = "";
    var previewUrl = null;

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

    // ---------- Kapak görseli ----------
    function updateCover() {
        if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }
        var url = "";
        if (pendingFile) url = previewUrl = URL.createObjectURL(pendingFile);
        else if (currentCover && !$("newsCoverRemove").checked) url = currentCover;
        var box = $("newsCoverPreview");
        box.hidden = !url;
        box.style.backgroundImage = url ? "url('" + url + "')" : "";
        $("newsDropTitle").textContent = pendingFile ? pendingFile.name.toUpperCase() : url ? "GÖRSELİ DEĞİŞTİR" : "GÖRSEL SEÇİN";
        $("newsDropNote").textContent = pendingFile ? "Kaydedince WebP olarak yüklenecek" : "Otomatik WebP formatına çevrilir";
        $("newsCoverRemoveWrap").hidden = !currentCover || Boolean(pendingFile);
    }

    function setCoverFile(file) {
        if (!file) return;
        if (ALLOWED.indexOf(file.type) === -1) return core().toast("Desteklenmeyen dosya türü.", "error");
        if (file.size > MAX_BYTES) return core().toast("Dosya 8 MB sınırını aşıyor.", "error");
        pendingFile = file;
        $("newsCoverRemove").checked = false;
        updateCover();
    }

    function resetCover(cover) {
        pendingFile = null;
        currentCover = cover || "";
        $("newsCoverFile").value = "";
        $("newsCoverRemove").checked = false;
        updateCover();
    }

    // ---------- Form ----------
    function resetForm() {
        editingId = null;
        ["newsTitle", "newsBody", "newsDate", "newsLocation", "newsLink"].forEach(function (id) { $(id).value = ""; });
        $("newsType").value = "duyuru";
        $("newsPinned").checked = false;
        $("newsPublished").checked = true;
        $("newsFormTitle").textContent = "YENİ KAYIT EKLE";
        $("newsCancel").hidden = true;
        resetCover("");
        updateCounters();
        syncType();
    }

    function fillForm(item) {
        editingId = item.id;
        $("newsType").value = item.type;
        $("newsTitle").value = item.title;
        $("newsBody").value = item.body || "";
        $("newsDate").value = toLocalInput(item.eventDate);
        $("newsLocation").value = item.location || "";
        $("newsLink").value = item.link || "";
        $("newsPinned").checked = item.pinned;
        $("newsPublished").checked = item.published;
        $("newsFormTitle").textContent = "KAYDI DÜZENLE";
        $("newsCancel").hidden = false;
        resetCover(item.cover);
        updateCounters();
        syncType();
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

    // ---------- Liste ----------
    function buildRow(item) {
        var el = core().el;
        var row = el("div", "media-list-item");
        var preview = el("div", "item-preview");
        if (item.cover) preview.style.backgroundImage = "url('" + item.cover + "')";
        row.appendChild(preview);

        var details = el("div", "item-details");
        details.appendChild(el("div", "item-title", item.title));
        var meta = el("div", "item-meta");
        meta.appendChild(el("span", "badge", LABELS[item.type] || item.type));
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

    // ---------- Kaydet ----------
    $("newsSave").addEventListener("click", function () {
        var title = $("newsTitle").value.trim();
        if (!title) return core().toast("Başlık boş bırakılamaz.", "error");
        var date = $("newsDate").value;
        if ($("newsType").value === "etkinlik" && !date) return core().toast("Konvoy için tarih ve saat zorunludur.", "error");
        var body = {
            type: $("newsType").value,
            title: title,
            body: $("newsBody").value.trim(),
            eventDate: date ? new Date(date).toISOString() : null,
            location: $("newsLocation").value.trim(),
            link: $("newsLink").value.trim(),
            pinned: $("newsPinned").checked,
            published: $("newsPublished").checked
        };
        var btn = $("newsSave");
        var wasEditing = Boolean(editingId);
        var file = pendingFile;
        var removeCover = $("newsCoverRemove").checked;
        var path = "/api/announcements" + (wasEditing ? "/" + encodeURIComponent(editingId) : "");
        btn.disabled = true;

        core().api(path, { method: wasEditing ? "PATCH" : "POST", body: body })
            .then(function (saved) {
                var coverPath = "/api/announcements/" + encodeURIComponent(saved.id) + "/cover";
                if (file) {
                    var form = new FormData();
                    form.append("image", file);
                    return core().upload(coverPath, "PUT", form).catch(function (err) {
                        core().toast("Kayıt kaydedildi ancak görsel yüklenemedi: " + err.message, "error");
                        return saved;
                    });
                }
                if (removeCover && wasEditing) return core().api(coverPath, { method: "DELETE" });
                return saved;
            })
            .then(function (saved) {
                items = wasEditing ? items.map(function (i) { return i.id === saved.id ? saved : i; }) : [saved].concat(items);
                resetForm();
                render();
                core().toast("Kayıt kaydedildi.");
            })
            .catch(function (err) { core().toast(err.message, "error"); })
            .then(function () { btn.disabled = false; });
    });

    $("newsCancel").addEventListener("click", resetForm);
    $("newsType").addEventListener("change", syncType);
    $("newsFilter").addEventListener("change", render);
    $("newsTitle").addEventListener("input", updateCounters);
    $("newsBody").addEventListener("input", updateCounters);
    $("newsCoverFile").addEventListener("change", function (e) { setCoverFile(e.target.files[0]); });
    $("newsCoverRemove").addEventListener("change", updateCover);

    // ---------- Silme ----------
    function openDelete(item) {
        core().askDelete("\u201c" + item.title + "\u201d kalıcı olarak silinecek. Bu işlem geri alınamaz.", function () {
            return core().api("/api/announcements/" + encodeURIComponent(item.id), { method: "DELETE" }).then(function () {
                items = items.filter(function (i) { return i.id !== item.id; });
                if (editingId === item.id) resetForm();
                render();
                core().toast("Kayıt silindi.");
            });
        });
    }

    // ---------- Tür bazlı form düzeni ----------
    function syncType() {
        var event = $("newsType").value === "etkinlik";
        $("newsDateLabel").firstChild.nodeValue = event ? "KONVOY TARİHİ VE SAATİ " : "TARİH VE SAAT ";
        $("newsDateHint").textContent = event ? "ZORUNLU" : "İSTEĞE BAĞLI";
        $("newsLinkLabel").firstChild.nodeValue = event ? "VTC ETKİNLİK BAĞLANTISI " : "BAĞLANTI ";
        $("newsLink").placeholder = event ? "https://truckersmp.com/events/..." : "https://";
    }

    document.addEventListener("admin:ready", function () { resetForm(); load(); });
})();
