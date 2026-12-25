"use strict";
const $ = (s) => document.querySelector(s);
const finder = $(".finder");
if (finder) {
  finder.onchange = (event) => {
    const { category, mode } = finder.elements;
    if (event.target.name === "mode") {
      category.value = ["Commercial", "Land"].includes(mode.value)
        ? mode.value
        : "";
    } else if (
      event.target.name === "category" &&
      ["Commercial", "Land"].includes(mode.value)
    )
      mode.value =
        category.value === "Land" || category.value === "Commercial"
          ? category.value
          : "Sale";
  };
}
const cat = $('form[action="/post"] select[name=category]');
if (cat) {
  const update = () =>
    document.querySelectorAll("[data-types]").forEach((el) => {
      el.hidden = !el.dataset.types.split(" ").includes(cat.value);
      el.querySelectorAll("input").forEach((i) => (i.disabled = el.hidden));
    });
  cat.onchange = update;
  update();
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape")
    for (const el of document.querySelectorAll(".drop[open]")) {
      el.open = false;
      el.querySelector("summary").focus();
    }
});
document.addEventListener("click", (e) => {
  for (const menu of document.querySelectorAll(".drop[open]"))
    if (!menu.contains(e.target)) menu.open = false;
});
document.querySelectorAll("[data-share]").forEach(
  (el) =>
    (el.onclick = async () => {
      const url = el.dataset.share;
      try {
        if (navigator.share) await navigator.share({ url });
        else {
          await navigator.clipboard.writeText(url);
          el.textContent = "Copied";
        }
      } catch {
        el.textContent = url;
      }
    }),
);
if ($("[data-back]")) $("[data-back]").onclick = () => history.back();
if ($("[data-template]"))
  $("[data-template]").onclick = (e) =>
    ($("textarea[name=body]").value = e.target.dataset.template);
if ($("[data-compare]"))
  $("[data-compare]").onsubmit = (e) => {
    e.preventDefault();
    const { ids, item } = e.currentTarget.elements;
    const path = new URL(item.value);
    if (
      path.origin !== location.origin ||
      !/^\/property\/[a-f0-9-]{36}$/.test(path.pathname)
    ) {
      item.setCustomValidity("Enter a property link from this site.");
      item.reportValidity();
      item.oninput = () => item.setCustomValidity("");
      return;
    }
    location.href =
      "/compare?ids=" +
      [
        ...new Set([
          ...ids.value.split(",").filter(Boolean),
          path.pathname.split("/")[2],
        ]),
      ]
        .slice(-4)
        .join(",");
  };
if ($("[data-cookies]")) {
  const output = $("[data-cookies]");
  function preference() {
    try {
      output.textContent =
        "Optional preferences · " +
        (localStorage.getItem("piik-choice") || "off");
    } catch {
      output.textContent =
        "Browser storage unavailable. Optional preferences are off.";
    }
  }
  preference();
  for (const el of document.querySelectorAll("[data-choice]"))
    el.onclick = () => {
      try {
        localStorage.setItem("piik-choice", el.dataset.choice);
        if (el.dataset.choice === "off") {
          localStorage.removeItem("piik-unit");
          localStorage.removeItem("piik-language");
          localStorage.removeItem("piik-drafts");
        }
      } catch {}
      preference();
    };
}
if (location.pathname === "/index.html" || location.pathname === "/") {
  const anchor = location.hash.slice(1);
  const previous = {
    "piik-check": "verify",
    "official-hub": "verify",
    knowledge: "knowledge",
    diaspora: "guide-diaspora",
    about: "about",
    network: "professionals",
    feedback: "help",
    "professional-form": "professionals",
  };
  const target = Object.hasOwn(previous, anchor)
    ? previous[anchor]
    : anchor.startsWith("resource-")
      ? "verify"
      : anchor.startsWith("guide-")
        ? "knowledge"
        : "";
  if (target)
    location.replace(
      "/" +
        target +
        (["help", "professionals"].includes(target) ? "" : ".html") +
        location.hash,
    );
}
document
  .querySelectorAll("[data-print]")
  .forEach((el) => (el.onclick = () => window.print()));
// Only translate application-owned navigation and search strings. Never
// translate user content, policy text, stored values or currency codes.
(() => {
  const picker = $("#piik-language");
  if (!picker) return;
  picker.parentElement.hidden = false;
  const here = new URL(location.href);
  const langs = ["en", "sw", "so", "am"];
  let lang = here.searchParams.get("lang");
  try {
    if (!lang && localStorage.getItem("piik-choice") === "on")
      lang = localStorage.getItem("piik-language");
  } catch {}
  if (!langs.includes(lang)) lang = "en";
  picker.value = lang;
  picker.onchange = () => {
    try {
      if (localStorage.getItem("piik-choice") === "on")
        localStorage.setItem("piik-language", picker.value);
    } catch {}
    here.searchParams.set("lang", picker.value);
    location.replace(here);
  };
  const filter = $("form.panel.filters");
  if (filter) {
    const params = here.searchParams;
    for (const el of filter.elements) {
      if (
        !el.name ||
        !["SELECT", "INPUT"].includes(el.tagName) ||
        el.name === "market"
      )
        continue;
      let value = params.get(el.name);
      if (el.name === "deal" && ["Rent", "Sale"].includes(params.get("mode")))
        value = params.get("mode");
      if (
        el.name === "category" &&
        ["Land", "Commercial"].includes(params.get("mode"))
      )
        value = params.get("mode");
      if (
        value !== null &&
        (el.tagName === "INPUT" ||
          [...el.options].some((o) => o.value === value))
      )
        el.value = value.slice(0, 150);
    }
  }
  if (lang === "en") return;
  const words = {
    Buy: ["Nunua", "Iibso", "ይግዙ"],
    Rent: ["Panga", "Kireyso", "ይከራዩ"],
    Land: ["Ardhi", "Dhul", "መሬት"],
    Commercial: ["Biashara", "Ganacsi", "የንግድ"],
    Professionals: ["Wataalamu", "Xirfadlayaal", "ባለሙያዎች"],
    Requests: ["Maombi", "Codsiyo", "ጥያቄዎች"],
    Tools: ["Zana", "Qalab", "መሣሪያዎች"],
    Explore: ["Vinjari", "Sahami", "ያስሱ"],
    Help: ["Msaada", "Caawin", "እገዛ"],
    "Create poster": ["Tengeneza bango", "Samee boorar", "ፖስተር ይስሩ"],
    "Property marketplace": [
      "Soko la mali isiyohamishika",
      "Suuqa guryaha iyo dhulka",
      "የቤትና የመሬት ገበያ",
    ],
    "Homes, land and commercial spaces, all in one place.": [
      "Nyumba, ardhi na maeneo ya biashara mahali pamoja.",
      "Guryo, dhul iyo goobo ganacsi oo hal meel ah.",
      "ቤቶች፣ መሬትና የንግድ ቦታዎች በአንድ ቦታ።",
    ],
    Location: ["Mahali", "Goobta", "ቦታ"],
    "City or neighbourhood": [
      "Jiji au mtaa",
      "Magaalo ama xaafad",
      "ከተማ ወይም ሰፈር",
    ],
    "Property type": ["Aina ya mali", "Nooca hantida", "የንብረት ዓይነት"],
    "All types": ["Aina zote", "Dhammaan noocyada", "ሁሉም ዓይነቶች"],
    Apartment: ["Fleti", "Guri dabaq ah", "አፓርታማ"],
    House: ["Nyumba", "Guri", "ቤት"],
    Development: ["Mradi", "Mashruuc", "ፕሮጀክት"],
    "Max budget": ["Kiwango cha juu", "Miisaaniyadda ugu badan", "ከፍተኛ በጀት"],
    "Any price": ["Bei yoyote", "Qiime kasta", "ማንኛውም ዋጋ"],
    Search: ["Tafuta", "Raadi", "ፈልግ"],
    "Popular areas": ["Maeneo maarufu", "Goobaha caanka ah", "ታዋቂ ቦታዎች"],
    Properties: ["Nyumba na ardhi", "Guryo iyo dhul", "ቤቶችና መሬት"],
    Country: ["Nchi", "Dalka", "አገር"],
    "City or area": ["Jiji au eneo", "Magaalo ama deegaan", "ከተማ ወይም አካባቢ"],
    Transaction: ["Muamala", "Heshiis", "ግብይት"],
    "Buy or rent": ["Nunua au panga", "Iibso ama kireyso", "ይግዙ ወይም ይከራዩ"],
    Currency: ["Sarafu", "Lacagta", "ምንዛሬ"],
    "More filters": ["Vichujio zaidi", "Shaandhooyin kale", "ተጨማሪ ማጣሪያዎች"],
    "Use or features": [
      "Matumizi au sifa",
      "Isticmaal ama astaamo",
      "አገልግሎት ወይም ባህሪያት",
    ],
    "Clear filters": ["Futa vichujio", "Ka saar shaandhooyinka", "ማጣሪያዎችን አጽዳ"],
    "No matching properties": [
      "Hakuna mali inayolingana",
      "Hanti ku habboon lama helin",
      "የሚዛመድ ንብረት የለም",
    ],
    "There are no public records in this market right now.": [
      "Hakuna matangazo katika soko hili kwa sasa.",
      "Hadda wax xayeysiis ah kuma jiraan suuqan.",
      "በዚህ ገበያ በአሁኑ ጊዜ ማስታወቂያ የለም።",
    ],
    "Try another area or broaden the filters.": [
      "Jaribu eneo lingine au punguza vichujio.",
      "Isku day deegaan kale ama yaree shaandhooyinka.",
      "ሌላ አካባቢ ይሞክሩ ወይም ማጣሪያዎችን ይቀንሱ።",
    ],
  };
  const tr = (s) =>
    Object.hasOwn(words, s) ? words[s][langs.indexOf(lang) - 1] : s;
  const heading = $(".hero h1");
  if (heading) {
    const country = heading.querySelector("em");
    heading.replaceChildren(
      ["Tafuta mahali pako", "Raadi goobtaada", "ቦታዎን ያግኙ"][
        langs.indexOf(lang) - 1
      ],
      document.createElement("br"),
      country,
    );
  }
  const scope = ".top,.hero,form.panel.filters";
  for (const root of document.querySelectorAll(scope)) {
    root.lang = lang;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const n = walk.currentNode;
      if (n.parentElement.closest(".country, .brand, .lang-picker")) continue;
      n.nodeValue = n.nodeValue.replace(/[^\s].*?(?= \([A-Z]{3}\)|\s*$)/u, tr);
    }
    for (const el of root.querySelectorAll("[placeholder]"))
      el.placeholder = tr(el.placeholder);
  }
  if (filter) {
    for (const el of document.querySelectorAll(
      "main .heading h1, main > .panel.stack > h2, main > .panel.stack > p, main > .panel.stack .row a",
    )) {
      const t = el.textContent;
      if (tr(t) !== t) {
        el.textContent = tr(t);
        el.lang = lang;
      }
    }
  }
  for (const a of document.querySelectorAll(
    ".top a,.hero a,.photos a,main a[href^='/properties'],main a[href^='/requests'],main a[href^='/professionals']",
  )) {
    const u = new URL(a.href);
    if (u.origin !== location.origin) continue;
    u.searchParams.set("lang", lang);
    a.href = u.href;
  }
  for (const form of document.querySelectorAll(".finder,form.panel.filters")) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = "lang";
    input.value = lang;
    form.append(input);
  }
})();
(() => {
  const wrap = document.querySelector("#local-draft");
  if (!wrap) return;
  const items = [...wrap.querySelectorAll("[name]")],
    msg = wrap.querySelector("[role=status]");
  wrap.querySelector("[data-save-draft]").onclick = () => {
    for (const item of items) if (!item.reportValidity()) return;
    const draft = {
      ...wrap.dataset,
      fields: Object.fromEntries(items.map((item) => [item.name, item.value])),
    };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(draft)], { type: "application/json" }),
    );
    a.download = "piik-" + draft.kind + "-" + draft.market + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    msg.textContent =
      "Draft prepared on this device. It has not been submitted.";
  };
  wrap.querySelector("#open-draft").onchange = async (e) => {
    try {
      const f = e.target.files[0];
      if (!f || f.size > 25000) throw Error();
      const draft = JSON.parse(await f.text());
      if (
        draft.kind !== wrap.dataset.kind ||
        draft.market !== wrap.dataset.market
      )
        throw Error();
      for (const el of items) {
        const v = draft.fields[el.name];
        if (
          typeof v !== "string" ||
          v.length > 1600 ||
          (el.options && ![...el.options].some((o) => o.value === v))
        )
          throw Error();
      }
      for (const el of items) el.value = draft.fields[el.name];
      msg.textContent = "Draft opened on this device.";
    } catch {
      msg.textContent = "Choose a valid PIIK draft for this market and page.";
    }
  };
})();
