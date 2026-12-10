(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const cfg = window.APP_CONFIG || {};
  let itemCounter = 0;

  // ---------- Utilidades ----------
  function esc(text) {
    const d = document.createElement("div");
    d.textContent = text == null ? "" : String(text);
    return d.innerHTML;
  }

  function num(v) {
    const n = parseFloat(String(v).replace(",", "."));
    return isNaN(n) ? 0 : n;
  }

  function money(v) {
    return v.toLocaleString("es-DO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function setStatus(msg, kind) {
    const s = $("status");
    s.textContent = msg || "";
    s.className = "status" + (kind ? " " + kind : "");
  }

  // ---------- Artículos ----------
  function addItem(desc, qty, price) {
    const id = ++itemCounter;
    const row = document.createElement("div");
    row.className = "item-row";
    row.dataset.id = id;
    row.innerHTML =
      '<input type="text" placeholder="Descripción" class="i-desc" value="' + esc(desc || "") + '" />' +
      '<input type="number" min="0" step="1" placeholder="Cant." class="i-qty" value="' + (qty ?? 1) + '" />' +
      '<input type="number" min="0" step="0.01" placeholder="Precio" class="i-price" value="' + (price ?? "") + '" />' +
      '<button type="button" class="btn-remove" title="Eliminar">✕</button>';
    row.querySelectorAll("input").forEach((el) => el.addEventListener("input", updateReceipt));
    row.querySelector(".btn-remove").addEventListener("click", () => {
      row.remove();
      updateReceipt();
    });
    $("itemsContainer").appendChild(row);
    updateReceipt();
  }

  function readItems() {
    return Array.from($("itemsContainer").querySelectorAll(".item-row")).map((row) => {
      const qty = num(row.querySelector(".i-qty").value);
      const price = num(row.querySelector(".i-price").value);
      return {
        desc: row.querySelector(".i-desc").value.trim(),
        qty: qty,
        price: price,
        total: qty * price
      };
    });
  }

  // ---------- Vista previa ----------
  function updateColors() {
    const root = document.documentElement.style;
    root.setProperty("--receipt-accent", $("accentColor").value);
    root.setProperty("--receipt-bg", $("bgPreset").value);
  }

  function updateReceipt() {
    const items = readItems().filter((it) => it.desc || it.total);
    const currency = $("currency").value;
    const total = items.reduce((acc, it) => acc + it.total, 0);

    $("viewBusiness").textContent = $("businessName").value || "MI NEGOCIO";
    $("viewSub").textContent = $("businessSub").value;
    $("viewNumber").textContent = $("receiptNumber").value;
    $("viewClient").textContent = $("clientName").value.trim() || "Consumidor Final";
    $("viewFooter").textContent = $("footerNote").value;
    $("viewDate").textContent = new Date().toLocaleDateString("es-DO", {
      day: "2-digit", month: "2-digit", year: "numeric"
    });

    $("viewItems").innerHTML = items.length
      ? items.map((it) =>
          "<tr><td>" + esc(it.desc || "—") + "</td>" +
          '<td class="text-right">' + it.qty + "</td>" +
          '<td class="text-right">' + currency + " " + money(it.total) + "</td></tr>"
        ).join("")
      : '<tr><td colspan="3" class="muted">Agrega artículos para ver el detalle.</td></tr>';

    $("viewTotal").textContent = currency + " " + money(total);
  }

  // ---------- Compartir / descargar ----------
  function buildMessage() {
    const currency = $("currency").value;
    const total = readItems().reduce((acc, it) => acc + it.total, 0);
    return (
      "*" + ($("businessName").value || "Recibo") + "*\n" +
      "Recibo #" + $("receiptNumber").value + "\n" +
      "Cliente: " + ($("clientName").value.trim() || "Consumidor Final") + "\n" +
      "Total pagado: " + currency + " " + money(total) + "\n\n" +
      $("footerNote").value
    );
  }

  async function captureReceipt() {
    if (typeof html2canvas !== "function") throw new Error("No se cargó html2canvas. Revisa tu conexión.");
    const canvas = await html2canvas($("receipt-capture"), { scale: 2, backgroundColor: null });
    return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  }

  function fileName() {
    return "recibo-" + ($("receiptNumber").value || "sin-numero") + ".png";
  }

  function downloadBlob(blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName();
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function downloadImage() {
    try {
      setStatus("Generando imagen...");
      const blob = await captureReceipt();
      downloadBlob(blob);
      setStatus("Imagen descargada.", "ok");
    } catch (e) {
      setStatus(e.message, "err");
    }
  }

  async function sendWhatsApp() {
    const phone = $("clientPhone").value.replace(/\D/g, "");
    const text = buildMessage();

    // En móviles con soporte de compartir archivos, se adjunta la imagen directamente.
    try {
      const blob = await captureReceipt();
      const file = new File([blob], fileName(), { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text: text, title: "Recibo" });
        setStatus("Recibo compartido.", "ok");
        return;
      }
    } catch (e) {
      // Si el usuario cancela o no hay soporte, seguimos con el enlace de WhatsApp.
    }

    // Alternativa: abrir WhatsApp con el texto y descargar la imagen para adjuntarla.
    const url = "https://wa.me/" + (phone || "") + "?text=" + encodeURIComponent(text);
    window.open(url, "_blank");
    try {
      const blob = await captureReceipt();
      downloadBlob(blob);
      setStatus("WhatsApp abierto. Adjunta la imagen descargada en el chat.", "ok");
    } catch (e) {
      setStatus("WhatsApp abierto, pero no se pudo generar la imagen.", "err");
    }
  }

  // ---------- Supabase ----------
  let supabaseClient = null;

  function getSupabase() {
    if (supabaseClient) return supabaseClient;
    const configured =
      cfg.SUPABASE_URL && cfg.SUPABASE_URL.indexOf("TU-PROYECTO") === -1 &&
      cfg.SUPABASE_ANON_KEY && cfg.SUPABASE_ANON_KEY.indexOf("TU_CLAVE") === -1;
    if (!configured) throw new Error("Falta configurar Supabase en config.js.");
    if (!window.supabase) throw new Error("No se cargó la librería de Supabase.");
    supabaseClient = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    return supabaseClient;
  }

  async function saveReceipt() {
    const items = readItems().filter((it) => it.desc || it.total);
    if (!items.length) {
      setStatus("Agrega al menos un artículo antes de guardar.", "err");
      return;
    }
    const btn = $("saveBtn");
    btn.disabled = true;
    try {
      const sb = getSupabase();
      const total = items.reduce((acc, it) => acc + it.total, 0);
      const row = {
        numero: $("receiptNumber").value.trim(),
        negocio: $("businessName").value.trim(),
        subtitulo: $("businessSub").value.trim(),
        cliente: $("clientName").value.trim() || "Consumidor Final",
        telefono: $("clientPhone").value.replace(/\D/g, ""),
        moneda: $("currency").value,
        articulos: items,
        total: Number(total.toFixed(2)),
        nota: $("footerNote").value.trim()
      };
      const { error } = await sb.from(cfg.TABLE || "recibos").insert(row);
      if (error) throw error;
      setStatus("Recibo guardado en la nube.", "ok");
    } catch (e) {
      setStatus("No se pudo guardar: " + (e.message || e), "err");
    } finally {
      btn.disabled = false;
    }
  }

  function showConfigNote() {
    const ok = cfg.SUPABASE_URL && cfg.SUPABASE_URL.indexOf("TU-PROYECTO") === -1;
    $("configNote").textContent = ok
      ? "Conectado a Supabase."
      : "Supabase no configurado: edita config.js para guardar recibos en la nube.";
  }

  // ---------- Inicialización ----------
  function init() {
    $("addItemBtn").addEventListener("click", () => addItem("", 1, ""));
    ["businessName", "businessSub", "clientName", "receiptNumber", "footerNote", "currency"].forEach((id) =>
      $(id).addEventListener("input", updateReceipt)
    );
    $("currency").addEventListener("change", updateReceipt);
    $("accentColor").addEventListener("input", updateColors);
    $("bgPreset").addEventListener("change", updateColors);
    $("whatsappBtn").addEventListener("click", sendWhatsApp);
    $("downloadBtn").addEventListener("click", downloadImage);
    $("saveBtn").addEventListener("click", saveReceipt);

    addItem("Servicio de entrenamiento personal", 1, 1500);
    updateColors();
    updateReceipt();
    showConfigNote();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
