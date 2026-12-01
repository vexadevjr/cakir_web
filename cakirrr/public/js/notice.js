// Gizlilik bilgilendirmesi: ilk ziyarette gösterilir, "Anladım" ile kapatılır ve bu tarayıcıda hatırlanır
(function () {
    "use strict";

    var KEY = "cakir_notice";
    var box = document.getElementById("privacyNotice");
    var btn = document.getElementById("privacyNoticeBtn");
    if (!box || !btn) return;

    try {
        if (localStorage.getItem(KEY) === "1") return;
    } catch (e) { /* depolama kapalıysa bildirim her ziyarette gösterilir */ }

    box.hidden = false;
    btn.addEventListener("click", function () {
        box.hidden = true;
        try { localStorage.setItem(KEY, "1"); } catch (e) { /* depolama kapalı */ }
    });
})();
