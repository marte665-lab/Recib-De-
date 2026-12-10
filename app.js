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

  function txt(v, fallback) {
    const t = (v || "").trim();
    return t ? t : fallback;
  }

  function setStatus(msg, kind) {
    const s = $("status");
    s.textContent = msg || "";
    s.className = "status" + (kind ? " " + kind : "");
  }

  // ---------- Monto en letras (español) ----------
  const UNITS = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve",
    "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve"];
  const TENS = ["", "", "veinte", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
  const HUNDREDS = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos",
    "seiscientos", "setecientos", "ochocientos", "novecientos"];

  function below100(n) {
    if (n < 20) return UNITS[n];
    if (n < 30) {
      if (n === 20) return "veinte";
      const special = { 22: "veintidós", 23: "veintitrés", 26: "veintiséis" };
      return special[n] || "veinti" + UNITS[n - 20];
    }
    const t = Math.floor(n / 10), u = n % 10;
    return TENS[t] + (u ? " y " + UNITS[u] : "");
  }

  function below1000(n) {
    if (n === 0) return "";
    if (n === 100) return "cien";
    const h = Math.floor(n / 100), r = n % 100;
    return HUNDREDS[h] + (r ? (h ? " " : "") + below100(r) : "");
  }

  // "uno" se acorta a "ún" cuando va antes de mil o millones (veintiún mil)
  function apocope(s) {
    return s.replace(/uno$/, "ún");
  }

  function intToWords(n) {
    if (n === 0) return "cero";
    const parts = [];
    const millones = Math.floor(n / 1000000);
    const resto = n % 1000000;
    const miles = Math.floor(resto / 1000);
    const unidades = resto % 1000;

    if (millones) {
      if (millones === 1) parts.push("un millón");
      else {
        const m = millones >= 1000 ? intToWords(millones) : below1000(millones);
        parts.push(apocope(m) + " millones");
      }
    }
    if (miles) {
      if (miles === 1) parts.push("mil");
      else {
        const m = miles >= 1000 ? intToWords(miles) : below1000(miles);
        parts.push(apocope(m) + " mil");
      }
    }
    if (unidades) parts.push(below1000(unidades));
    return parts.join(" ");
  }

  function amountInWords(value) {
    const cents = Math.round(value * 100);
    const enteros = Math.floor(cents / 100);
    const centavos = cents % 100;
    let words = intToWords(enteros);
    if (/veintiuno$/.test(words)) words = words.replace(/uno$/, "ún");
    else words = words.replace(/uno$/, "un");
    words = words.charAt(0).toUpperCase() + words.slice(1);
    const moneda = /mill(ón|ones)$/.test(words) ? " de pesos" : (enteros === 1 ? " peso" : " pesos");
    return words + moneda + " con " + String(centavos).padStart(2, "0") + "/100";
  }

  // ---------- Firma ----------
  const sig = $("sig");
  const sigCtx = sig.getContext("2d");
  let sigDrawing = false;
  let sigHasInk = false;
  let sigErase = false;
  let penSeen = false;

  // Ajusta el canvas a la resolución de la pantalla. Conserva la firma si ya existe.
  function setupSigCanvas(keepInk) {
    const rect = sig.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = window.devicePixelRatio || 1;
    const saved = keepInk && sigHasInk ? sig.toDataURL("image/png") : null;
    sig.width = Math.round(rect.width * ratio);
    sig.height = Math.round(rect.height * ratio);
    sigCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
    sigCtx.lineCap = "round";
    sigCtx.lineJoin = "round";
    applyPenStyle();
    if (saved) {
      const img = new Image();
      img.onload = () => sigCtx.drawImage(img, 0, 0, rect.width, rect.height);
      img.src = saved;
    }
  }

  function applyPenStyle() {
    sigCtx.globalCompositeOperation = sigErase ? "destination-out" : "source-over";
    sigCtx.strokeStyle = "#1e3a6e";
    sigCtx.lineWidth = sigErase ? 24 : 2.4;
  }

  function setMode(erase) {
    sigErase = erase;
    $("btnPen").classList.toggle("active", !erase);
    $("btnEraser").classList.toggle("active", erase);
    applyPenStyle();
  }

  function sigPos(e) {
    const r = sig.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function sigStart(e) {
    if (e.pointerType === "pen") penSeen = true;
    // Ignora la palma de la mano mientras se usa el S Pen.
    if (e.pointerType === "touch" && penSeen) return;

    // Cierra el teclado si estaba abierto para escribir en otro campo.
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();

    sigDrawing = true;
    applyPenStyle();
    const p = sigPos(e);
    sigCtx.beginPath();
    sigCtx.moveTo(p.x, p.y);
    sig.setPointerCapture(e.pointerId);
    e.preventDefault();
  }

  function sigMove(e) {
    if (!sigDrawing) return;
    // Con el S Pen el trazo se engrosa según la presión.
    if (e.pointerType === "pen" && !sigErase) {
      sigCtx.lineWidth = 1.2 + (e.pressure || 0.5) * 2.8;
    }
    const p = sigPos(e);
    sigCtx.lineTo(p.x, p.y);
    sigCtx.stroke();
    e.preventDefault();
  }

  function sigEnd() {
    if (!sigDrawing) return;
    sigDrawing = false;
    sigHasInk = inkExists();
    updateSignatureInReceipt();
  }

  function inkExists() {
    const d = sigCtx.getImageData(0, 0, sig.width, sig.height).data;
    for (let i = 3; i < d.length; i += 4) {
      if (d[i]) return true;
    }
    return false;
  }

  function clearSig() {
    sigCtx.save();
    sigCtx.setTransform(1, 0, 0, 1, 0, 0);
    sigCtx.clearRect(0, 0, sig.width, sig.height);
    sigCtx.restore();
    sigHasInk = false;
    updateSignatureInReceipt();
  }

  function updateSignatureInReceipt() {
    const img = $("vFirma");
    if (sigHasInk) {
      img.src = sig.toDataURL("image/png");
      img.style.display = "block";
    } else {
      img.removeAttribute("src");
      img.style.display = "none";
    }
  }

  // ---------- Vista previa ----------
  function updateReceipt() {
    $("vNegocio").textContent = txt($("negocio").value, "Mi Negocio");
    $("vNumero").textContent = txt($("numero").value, "000001");
    $("vCliente").textContent = txt($("cliente").value, " ");
    $("vLetras").textContent = txt($("letras").value, " ");
    $("vConcepto").textContent = txt($("concepto").value, " ");
    $("vForma").textContent = $("forma").value;
    $("vMonto").textContent = "RD$ " + money($("monto").value);
    $("vFecha").textContent = formatDate($("fecha").value);
  }

  let letrasEditadas = false;

  function onMontoChange() {
    const value = parseFloat($("monto").value);
    if (!letrasEditadas) {
      $("letras").value = value > 0 ? amountInWords(value) : "";
    }
    updateReceipt();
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
      "Recibo de Pago No. " + txt($("numero").value, "000001") + "\n" +
      "Recibí de: " + txt($("cliente").value, "") + "\n" +
      "La cantidad de: " + txt($("letras").value, "") + "\n" +
      "Por concepto de: " + txt($("concepto").value, "") + "\n" +
      "Forma de pago: " + $("forma").value + "\n" +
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
        await navigator.share({ files: [file], text: text, title: "Recibo Digital Héctor" });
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
        articulos: [{ concepto: txt($("concepto").value, ""), cantidad_letras: txt($("letras").value, ""), forma_pago: $("forma").value }],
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

    ["negocio", "numero", "cliente", "fecha", "concepto", "forma"].forEach((id) =>
      $(id).addEventListener("input", updateReceipt)
    );
    $("fecha").addEventListener("change", updateReceipt);

    $("monto").addEventListener("input", onMontoChange);
    $("letras").addEventListener("input", () => {
      letrasEditadas = $("letras").value.trim() !== "";
      updateReceipt();
    });

    sig.addEventListener("pointerdown", sigStart);
    sig.addEventListener("pointermove", sigMove);
    sig.addEventListener("pointerup", sigEnd);
    sig.addEventListener("pointercancel", sigEnd);
    $("btnPen").addEventListener("click", () => setMode(false));
    $("btnEraser").addEventListener("click", () => setMode(true));
    $("btnSigClear").addEventListener("click", clearSig);
    window.addEventListener("resize", () => setupSigCanvas(true));
    setupSigCanvas(false);

    $("btnWa").addEventListener("click", sendWhatsApp);
    $("btnDl").addEventListener("click", downloadImage);
    $("btnSave").addEventListener("click", saveReceipt);

    const ok = cfg.SUPABASE_URL && cfg.SUPABASE_URL.indexOf("TU-PROYECTO") === -1;
    $("note").textContent = ok ? "Conectado a Supabase." : "Supabase no configurado: revisa config.js.";

    updateReceipt();
  }

  document.addEventListener("DOMContentLoaded", init);

  // Registra el service worker para poder instalar la app.
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    });
  }
})();
