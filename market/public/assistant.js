(() => {
  const root = document.querySelector("#guide-query"),
    input = root.querySelector("input"),
    country = root.querySelector("select"),
    out = document.querySelector("#guide-answer");
  const sources = {
    KE: [
      ["BuyRentKenya", "https://www.buyrentkenya.com/"],
      ["Property24 Kenya", "https://www.property24.co.ke/"],
    ],
    SO: [
      [
        "Google search · property in Somalia",
        "https://www.google.com/search?q=property+Somalia+rent+sale",
      ],
    ],
    ET: [
      [
        "Google search · property in Ethiopia",
        "https://www.google.com/search?q=property+Ethiopia+rent+sale",
      ],
    ],
  };
  const cities = {
    KE: [
      "Nairobi",
      "Nakuru",
      "Eldoret",
      "Mombasa",
      "Kisumu",
      "Westlands",
      "Kilimani",
      "Karen",
      "Kiambu",
      "Ruiru",
      "Thika",
      "Malindi",
    ],
    ET: ["Addis Ababa", "Dire Dawa", "Hawassa"],
    SO: ["Mogadishu", "Kismayo", "Baidoa"],
  };
  function link(parent, label, url, external = false) {
    const a = document.createElement("a");
    a.textContent = label;
    a.href = url;
    if (external) {
      a.target = "_blank";
      a.rel = "noopener noreferrer external";
      a.referrerPolicy = "no-referrer";
    }
    parent.append(a);
  }
  function update() {
    const other = document.querySelector("#guide-external");
    other.replaceChildren();
    for (const [label, url] of sources[country.value])
      link(other, label + " (external)", url, true);
    out.replaceChildren();
  }
  function answer() {
    update();
    const text = input.value.toLowerCase().trim().replaceAll(",", "");
    const say = (message) => {
      const el = document.createElement("p");
      el.textContent = message;
      out.append(el);
    };
    if (!text) return say("Enter a location, property type or question.");
    if (/@|https?:|\+?\d[\d -]{9,}/.test(text))
      return say("Remove links, phone numbers or personal details first.");
    const m = country.value,
      route = (label, path) =>
        link(
          out,
          label,
          path + (path.includes("?") ? "&" : "?") + "market=" + m,
        );
    for (const [pattern, body, label, path] of [
      [
        /fraud|scam|agent|verify|ownership|title deed|land search/,
        "Check the advertiser’s authority, visit the property and consult the relevant official register before paying. A listing alone does not prove ownership.",
        "Open PIIK Check",
        "/verify.html",
      ],
      [
        /mortgage|loan|repayment/,
        "Use the lender’s annual rate, amount borrowed and loan term. Check fees separately.",
        "Estimate monthly repayments",
        "/mortgage.html",
      ],
      [
        /commercial.*cost|goodwill|fit.out|premises cost/,
        "Compare the deposit, rent, service charge, goodwill and fit-out together. Leave unknown costs blank.",
        "Compare premises",
        "/premises.html",
      ],
      [
        /yield|cash flow|renovat/,
        "Include recurring expenses and vacancy in the figures you compare.",
        "Explore investment tools",
        "/investment",
      ],
      [
        /list my|advertis|post a property|sell my/,
        "Prepare a description and price. Only advertise a property you have permission to represent.",
        "List Property",
        "/new/listing",
      ],
      [
        /request|looking for help/,
        "Describe your requirements, including area, property type and budget.",
        "Request a property",
        "/request",
      ],
    ])
      if (pattern.test(text)) {
        say(body);
        return route(label, path);
      }
    const q = new URLSearchParams({ market: m });
    const match = Object.entries(cities)
      .flatMap(([code, names]) => names.map((city) => ({ code, city })))
      .find(({ city }) => text.includes(city.toLowerCase()));
    if (match && match.code !== m)
      return say(
        "Choose the market for " + match.city + " above and ask again.",
      );
    if (match) q.set("location", match.city);
    const category = [
      [/flat|apartment|fleti/, "Apartment"],
      [/house|villa|nyumba/, "House"],
      [/plot|\bland\b|ardhi/, "Land"],
      [/office|shop|warehouse|commercial/, "Commercial"],
    ].find(([pattern]) => pattern.test(text));
    if (category) q.set("category", category[1]);
    if (/rent|lease|panga/.test(text)) q.set("deal", "Rent");
    else if (/buy|sale|nunua/.test(text)) q.set("deal", "Sale");
    const beds = text.match(/\b(\d{1,2})[ -]*(?:bed|br\b)/);
    if (beds) q.set("beds", beds[1]);
    const money = text.match(
      /(?:under|budget|up to|max|below|kes|ksh|usd|sos|etb)\s*(?:of |is )?(?:kes|ksh|usd|sos|etb)?\s*(\d+(?:\.\d+)?)\s*(k\b|m\b|million|thousand)?/,
    );
    const unit = { KE: "KES", ET: "ETB", SO: "SOS" }[m],
      currency = text.includes("usd") ? "USD" : unit;
    if (money) {
      if (
        ["kes", "etb", "sos", "ksh"].some(
          (c) =>
            text.includes(c) &&
            (c === "ksh" ? "KES" : c.toUpperCase()) !== unit,
        )
      )
        return say(
          "Select the market that uses this currency. No exchange rate is applied.",
        );
      const amount =
        Number(money[1]) *
        ({ k: 1000, thousand: 1000, m: 1000000, million: 1000000 }[money[2]] ||
          1);
      if (amount > 0 && amount < 1e12) {
        q.set("budget", amount.toFixed(2));
        q.set("currency", currency);
      }
    }
    if (q.size === 1)
      say(
        "I can help with property searches, mortgages, costs and agent checks. Try a city or use the search filters.",
      );
    else
      say(
        "Suggested filters · " +
          [
            match?.city,
            category?.[1],
            q.get("deal"),
            beds && beds[1] + "+ bedrooms",
            q.has("budget") && currency + " " + q.get("budget") + " maximum",
          ]
            .filter(Boolean)
            .join(" · ") +
          ". Check the filters and price period before comparing results.",
      );
    link(out, "Search PIIK properties", "/properties?" + q);
    route("Request a property", "/request");
  }
  root.querySelector("#guide-run").onclick = answer;
  input.onkeydown = (e) => {
    if (e.key === "Enter") answer();
  };
  country.onchange = update;
  for (const b of root.querySelectorAll("[data-prompt]"))
    b.onclick = () => {
      input.value = b.dataset.prompt;
      answer();
    };
  update();
})();
