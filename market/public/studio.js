"use strict";
const poster = $("#poster"),
  ctx = poster.getContext("2d");
const statusText = $("#status"),
  caption = $("[name=caption]");
const val = (name) =>
  document.querySelector('[name="' + name + '"]').value.trim();
let photo, logo, qr;
const read = async (src) => {
  const image = new Image();
  image.src = src;
  await image.decode();
  if (image.naturalWidth * image.naturalHeight > 25000000)
    throw Error("Use an image under 25 megapixels.");
  return image;
};
function draw() {
  const format = val("format"),
    card = format === "card",
    height = (poster.height = card ? 640 : format === "story" ? 1920 : 1080);
  const brand = val("colour"),
    white = "#fffdf6";
  const put = (text, x, y, size, max, colour, bold = 700) => {
    ctx.fillStyle = colour;
    ctx.font = bold + " " + size + "px Manrope, sans-serif";
    ctx.fillText(text, x, y, max);
  };
  const fill = (colour, x, y, w, h) => {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w, h);
  };
  const frame = val("style") === "Frame" ? 34 : 0;
  fill(brand, 0, 0, 1080, height);
  const y = height - (card ? 640 : 490);
  if (photo && !card) {
    const w = 1080 - frame * 2,
      h = y - frame,
      scale = Math.max(w / photo.width, h / photo.height);
    ctx.drawImage(
      photo,
      (photo.width - w / scale) / 2,
      (photo.height - h / scale) / 2,
      w / scale,
      h / scale,
      frame,
      frame,
      w,
      h,
    );
  }
  if (!card && !photo)
    put(val("brand") || val("title"), 65, y * 0.54, 76, 940, white);
  fill(white, frame, y, 1080 - frame * 2, height - y - frame);
  fill(brand, frame + 50, y + 32, 110, 9);
  if (logo) {
    const scale = Math.min(80 / logo.width, 76 / logo.height);
    ctx.drawImage(
      logo,
      54 + frame,
      y + 54,
      scale * logo.width,
      scale * logo.height,
    );
  }
  const start = frame + 52,
    top = y + (card ? 106 : 92),
    max = 1080 - 2 * start;
  put(
    val("brand"),
    start + (logo ? 98 : 0),
    top,
    36,
    max - (logo ? 98 : 0),
    "#143c31",
  );
  put(
    [val("status"), val("title")].filter(Boolean).join(" · "),
    start,
    top + 90,
    65,
    max,
    "#112c25",
    800,
  );
  const gap = card ? 90 : 67,
    room = max - (qr ? 245 : 0);
  put(val("place"), start, top + gap + 8 + 72, 40, room, "#374f46");
  put(val("price"), start, top + gap * 2 + 64, 48, room, "#112c25", 800);
  put(val("details"), start, top + gap * 2 + 113, 31, room, "#374f46", 500);
  put(val("contact"), start, height - frame - 74, 37, room, "#112c25");
  put("Powered by PIIK", start, height - frame - 24, 24, room, "#52625c");
  if (qr) ctx.drawImage(qr, 1080 - frame - 270, height - frame - 262, 240, 240);
  caption.value = [
    "status",
    "title",
    "place",
    "price",
    "details",
    "brand",
    "contact",
  ]
    .map(val)
    .concat(poster.dataset.url)
    .filter(Boolean)
    .join(" · ");
}
$("#studio").addEventListener("input", async (e) => {
  try {
    if (e.target.type === "file") {
      const f = e.target.files[0];
      if (
        !f ||
        f.size > 8000000 ||
        !["image/jpeg", "image/png", "image/webp"].includes(f.type)
      )
        throw Error("Choose a JPEG, WebP or PNG under 8 MB.");
      const src = URL.createObjectURL(f);
      try {
        const img = await read(src);
        if (e.target.name === "photo") photo = img;
        else logo = img;
      } finally {
        URL.revokeObjectURL(src);
      }
    }
    statusText.textContent = "";
    draw();
  } catch {
    statusText.textContent = "Choose a smaller JPEG, PNG or WebP.";
  }
});
function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
const png = () => new Promise((resolve) => poster.toBlob(resolve, "image/png"));
for (const el of document.querySelectorAll("[data-export]"))
  el.onclick = async () => {
    try {
      switch (el.dataset.export) {
        case "0":
          download(await png(), "piik-" + val("format") + ".png");
          break;
        case "1": {
          if (!window.PDFLib)
            await new Promise((resolve, reject) => {
              const script = document.createElement("script");
              script.src = "/pdf.js";
              script.onload = resolve;
              script.onerror = reject;
              document.head.append(script);
            });
          const pdf = await PDFLib.PDFDocument.create(),
            page = pdf.addPage([595, 842]);
          const image = await pdf.embedPng(await (await png()).arrayBuffer());
          const scale = Math.min(555 / poster.width, 802 / poster.height);
          page.drawImage(image, {
            x: (595 - poster.width * scale) / 2,
            y: (842 - poster.height * scale) / 2,
            width: poster.width * scale,
            height: poster.height * scale,
          });
          download(
            new Blob([await pdf.save()], { type: "application/pdf" }),
            "piik-brochure.pdf",
          );
          break;
        }
        case "2":
          await navigator.clipboard.writeText(caption.value);
          statusText.textContent = "Caption copied.";
          break;
        case "3": {
          const files = [
            new File([await png()], "property.png", { type: "image/png" }),
          ];
          if (navigator.canShare?.({ files }))
            await navigator.share({ files, text: caption.value });
          else if (navigator.share)
            await navigator.share({ text: caption.value });
          else {
            download(files[0], "property.png");
            statusText.textContent =
              "Share the downloaded file from your device.";
          }
          break;
        }
        case "4":
          window.open(
            "https://wa.me/?text=" + encodeURIComponent(caption.value),
            "_blank",
            "noopener,noreferrer",
          );
      }
    } catch {
      statusText.textContent =
        "Action cancelled or unavailable. You can still copy the caption or save the image.";
    }
  };
(async () => {
  await document.fonts.ready;
  try {
    if (poster.dataset.photo) photo = await read(poster.dataset.photo);
    if (poster.dataset.qr) qr = await read(poster.dataset.qr);
  } catch {
    statusText.textContent = "The linked image is unavailable.";
  }
  draw();
})();
// Closed vocabulary. No user-authored text, URLs, photos or numbers enter
// a model prompt. The only accepted output is an ordering of fixed sections.
(() => {
  const copy = {
    en: [
      "For rent",
      "For sale",
      "Sold",
      "Let",
      "Location",
      "Price",
      "Features",
      "Contact",
    ],
    sw: [
      "Inapangishwa",
      "Inauzwa",
      "Imeuzwa",
      "Imepangishwa",
      "Mahali",
      "Bei",
      "Sifa",
      "Mawasiliano",
    ],
    so: [
      "Waa kiro",
      "Waa iib",
      "Waa la iibiyey",
      "Waa la kireeyey",
      "Goobta",
      "Qiimaha",
      "Astaamaha",
      "Xiriir",
    ],
    am: ["ለኪራይ", "ለሽያጭ", "ተሽጧል", "ተከራይቷል", "ቦታ", "ዋጋ", "ባህሪያት", "አድራሻ"],
  };
  const draft = $("#draft-caption"),
    apply = $("#apply-caption"),
    out = $("#suggestion");
  let version = 0;
  function reset() {
    version++;
    out.textContent = "";
    apply.hidden = true;
  }
  for (const el of [
    $("#studio"),
    $("[name=captionLang]"),
    $("[name=captionAI]"),
  ])
    el.addEventListener("input", reset);
  async function arrange() {
    const ai = globalThis.LanguageModel;
    // Optional preference storage permits a five-run UTC daily limit.
    if (
      !ai ||
      localStorage.getItem("piik-choice") !== "on" ||
      navigator.locks === undefined
    )
      return;
    const signal = AbortSignal.timeout(7000);
    if ((await ai.availability()) !== "available") return;
    const allowed = await navigator.locks.request("piik-caption", () => {
      const day = new Date().toISOString().slice(0, 10);
      const [prior, hits] = String(localStorage.getItem("piik-drafts")).split(
        "/",
      );
      const count = day === prior ? Number(hits) : 0;
      if (!Number.isInteger(count) || count < 0 || count >= 5) return false;
      localStorage.setItem("piik-drafts", day + "/" + (count + 1));
      return true;
    });
    if (!allowed) return;
    const model = await ai.create({ signal });
    try {
      const fields = ["title", "place", "price", "details", "brand"].map(
        (k) =>
          k +
          "=" +
          (!val(k) ? "missing" : val(k).length < 28 ? "short" : "long"),
      );
      const format =
        ["square", "story", "card"].find((k) => k === val("format")) ||
        "square";
      const answer = await model.prompt(
        "Choose a clear opening for a " +
          format +
          " property caption given these available fields. " +
          fields.join(", ") +
          ". Reply with exactly one word: headline, price, brand or location.",
        { signal },
      );
      const result = answer.trim().toLowerCase();
      if (["headline", "price", "brand", "location"].includes(result))
        return result;
    } finally {
      model.destroy();
    }
  }
  draft.onclick = async () => {
    reset();
    const revision = version;
    const ai = $("[name=captionAI]").checked;
    if (!["title", "brand", "details", "place", "price"].some(val)) {
      out.textContent = "Enter your headline or property details first.";
      return;
    }
    draft.disabled = true;
    const lang = val("captionLang"),
      labels = copy[lang];
    const labelled = (key, i) => val(key) && labels[i] + " · " + val(key);
    const chunks = {
      headline: [
        labels[copy.en.slice(0, 4).indexOf(val("status"))],
        val("title"),
      ]
        .filter(Boolean)
        .join(" · "),
      location: labelled("place", 4),
      price: labelled("price", 5),
      details: labelled("details", 6),
      brand: val("brand"),
    };
    let order;
    try {
      if (ai) order = await arrange();
    } catch {
    } finally {
      draft.disabled = false;
    }
    if (revision !== version) return;
    const lead = order || (val("format") === "card" ? "brand" : "headline");
    const lines = [
      ...new Set([lead, "headline", "location", "price", "details", "brand"]),
    ].map((k) => chunks[k]);
    const msg = [...lines, labelled("contact", 7), poster.dataset.url]
      .filter(Boolean)
      .join("\n");
    if (msg.length > caption.maxLength) {
      out.textContent = "Shorten your details before suggesting a caption.";
      return;
    }
    out.textContent = msg;
    out.lang = lang;
    statusText.textContent =
      (order
        ? "On-device AI arranged the sections. "
        : ai
          ? "Using the local template. AI needs an installed model and optional preferences, with five uses per day. "
          : "") + "Review every detail before using this caption.";
    apply.hidden = false;
  };
  apply.onclick = () => {
    caption.value = out.textContent;
    caption.lang = out.lang;
    reset();
    caption.focus();
  };
})();
