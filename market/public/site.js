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
        if (el.dataset.choice === "off") localStorage.removeItem("piik-unit");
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
