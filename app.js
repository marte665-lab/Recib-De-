(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const cfg = window.APP_CONFIG || {};

  // ---------- Utilidades ----------
  function money(v) {
    return Number(v || 0).toLocaleString("es-DO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatDate(iso) {
    if (!iso) return "";
    const d = new Date(iso + "T00:00:00");
    return d.toLocaleDateString("es-DO", { day: "numeric", month: "long", year: "numeric" });
  }

  function setStatus(msg, kind) {
    const s = $("status");
    s.textContent = msg || "";
    s.className = "status" + (kind ? " " + kind : "");
  }

  // ---------- Vista previa ----------
  function txt(v, fallback) {
    const t = (v || "").trim();
    return t ? t : fallback;
  }

  function updateReceipt() {
    $("vNegocio").textContent = txt($("negocio").value, "Mi Negocio");
    $("vNumero").textContent = txt($("numero").value, "000001");
    $("vCliente").textContent = txt($("cliente").value, " ");
    $("vLetras").textContent = txt($("letras").value, " ");
    $("vConcepto").textContent = txt($("concepto").value, " ");
    $("vMonto").textContent = "RD$ " + money($("monto").value);
    $("vFecha").textContent = formatDate($("fecha").value);
  }

  // ---------- Imagen ----------
  async function captureReceipt() {
    if (typeof html2canvas !== "function") throw new Error("No se cargó html2canvas. Revisa tu conexión.");
    const canvas = await html2canvas($("receipt"), { scale: 2, backgroundColor: null });
    return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  }

  function fileName() {
    return "recibo-" + txt($("numero").value, "000001") + ".png";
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

  function requireBasics() {
    if (!$("cliente").value.trim()) { setStatus("Escribe el nombre de quien paga.", "err"); return false; }
    if (!(parseFloat($("monto").value) > 0)) { setStatus("Escribe el monto.", "err"); return false; }
    return true;
  }

  function buildMessage() {
    return (
      "*" + txt($("negocio").value, "Recibo") + "*\n" +
      "Recibo No. " + txt($("numero").value, "000001") + "\n" +
      "Recibí de: " + txt($("cliente").value, "") + "\n" +
      "La cantidad de: " + txt($("letras").value, "RD$ " + money($("monto").value)) + "\n" +
      "Por concepto de: " + txt($("concepto").value, "") + "\n" +
      "Monto: RD$ " + money($("monto").value) + "\n" +
      "Fecha: " + formatDate($("fecha").value)
    );
  }

  // ---------- Acciones ----------
  async function downloadImage() {
    if (!requireBasics()) return;
    try {
      setStatus("Generando imagen...");
      downloadBlob(await captureReceipt());
      setStatus("Imagen descargada.", "ok");
    } catch (e) {
      setStatus(e.message, "err");
    }
  }

  async function sendWhatsApp() {
    if (!requireBasics()) return;
    const phone = $("telefono").value.replace(/\D/g, "");
    const text = buildMessage();

    // En celulares con soporte, se comparte la imagen directamente.
    try {
      const blob = await captureReceipt();
      const file = new File([blob], fileName(), { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text: text, title: "Recibo de Pago" });
        setStatus("Recibo compartido.", "ok");
        return;
      }
    } catch (e) {
      // Si se cancela o no hay soporte, seguimos con el enlace de WhatsApp.
    }

    // Alternativa: abre WhatsApp con el texto y descarga la imagen para adjuntarla.
    window.open("https://wa.me/" + phone + "?text=" + encodeURIComponent(text), "_blank");
    try {
      downloadBlob(await captureReceipt());
      setStatus("WhatsApp abierto. Adjunta la imagen descargada en el chat.", "ok");
    } catch (e) {
      setStatus("WhatsApp abierto, pero no se pudo generar la imagen.", "err");
    }
  }

  // ---------- Supabase ----------
  let client = null;

  function getSupabase() {
    if (client) return client;
    const configured =
      cfg.SUPABASE_URL && cfg.SUPABASE_URL.indexOf("TU-PROYECTO") === -1 &&
      cfg.SUPABASE_ANON_KEY && cfg.SUPABASE_ANON_KEY.indexOf("TU_CLAVE") === -1;
    if (!configured) throw new Error("Falta configurar Supabase en config.js.");
    if (!window.supabase) throw new Error("No se cargó la librería de Supabase.");
    client = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    return client;
  }

  async function saveReceipt() {
    if (!requireBasics()) return;
    const btn = $("btnSave");
    btn.disabled = true;
    try {
      const { error } = await getSupabase().from(cfg.TABLE || "recibos").insert({
        numero: txt($("numero").value, "000001"),
        negocio: txt($("negocio").value, ""),
        cliente: txt($("cliente").value, ""),
        telefono: $("telefono").value.replace(/\D/g, ""),
        moneda: "RD$",
        total: Number(parseFloat($("monto").value).toFixed(2)),
        articulos: [{ concepto: txt($("concepto").value, ""), cantidad_letras: txt($("letras").value, "") }],
        nota: $("fecha").value
      });
      if (error) throw error;
      setStatus("Recibo guardado en la nube.", "ok");
    } catch (e) {
      setStatus("No se pudo guardar: " + (e.message || e), "err");
    } finally {
      btn.disabled = false;
    }
  }

  // ---------- Inicio ----------
  function init() {
    const today = new Date();
    $("fecha").value = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

    ["negocio", "numero", "cliente", "monto", "fecha", "letras", "concepto"].forEach((id) =>
      $(id).addEventListener("input", updateReceipt)
    );
    $("fecha").addEventListener("change", updateReceipt);

    $("btnWa").addEventListener("click", sendWhatsApp);
    $("btnDl").addEventListener("click", downloadImage);
    $("btnSave").addEventListener("click", saveReceipt);

    const ok = cfg.SUPABASE_URL && cfg.SUPABASE_URL.indexOf("TU-PROYECTO") === -1;
    $("note").textContent = ok ? "Conectado a Supabase." : "Supabase no configurado: revisa config.js.";

    updateReceipt();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
