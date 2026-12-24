"use strict";
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const fs = require("node:fs");
const calc = require("../tools.js");
const base = process.env.PIIK_TEST_URL || "http://127.0.0.1:3000";
const output = process.env.PIIK_TEST_OUTPUT || "/tmp/piik-tools-evidence";
let checks = 0;
function check(condition, message) {
  assert.ok(condition, message);
  checks++;
}
const fixed = calc.mortgage({principal:1200000, term:12, rate:0});
check(fixed["Monthly payment"] === "KSh 100,000" && fixed["Total interest"] === "KSh 0", "interest free");
const loan = calc.mortgage({principal:1200000, term:12, rate:12});
check(loan["Monthly payment"] === "KSh 106,618.55" && loan.schedule.at(-1)[3] === "KSh 0", "amortisation");
check(calc.rent({rent:100, utilities:20, service:5, income:500})["Income left"] === "KSh 375", "rent");
check(calc.area({area:1,unit:"hectares"})["m²"] === "10,000", "hectare");
check(calc.area({area:1,unit:"acres"})["m²"] === "4,046.8564224", "acre");
check(calc.purchase({price:800, duty:10, registration:20, legal:0, valuation:0, other:0, deposit:50})["Remaining cash"] === "KSh 780", "purchase");
check(calc.construction({area:50, rate:200, fees:0, site:0, permits:0, reserve:10})["Including contingency"] === "KSh 11,000", "building");
const rental = calc.yield({rent:25000,value:5000000});
check(rental["Gross annual yield"] === "6%" && rental["Net annual yield"] === "Unknown", "yield");
check(calc.yield({rent:25000,value:5000000,vacancy:2,expenses:50000})["Net annual yield"] === "4%", "net");

(async () => {
  fs.mkdirSync(output,{recursive:true});
  const browser = await chromium.launch({executablePath:process.env.PIIK_CHROMIUM || "/usr/bin/chromium"});
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("request", r=>{
      const url=new URL(r.url());
      if (r.method() !== "GET" || url.origin !== new URL(base).origin || url.search) errors.push(url.pathname);
    });
    const go = name => page.goto(base+"/"+name+".html");
    const fill = async (data, side="A") => {
      for(const [key,v] of Object.entries(data)) await page.fill("#"+side+"-"+key,String(v));
    };
    const submit = () => page.click("form button:first-child");
    const report = () => page.innerText("#report");
    for (const name of ["index","directory","updates","tools",...Object.keys(calc)]) {
      await go(name);
      for(const width of [320,360,390,768,1440]){
        await page.setViewportSize({width,height:900});
        check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+" overflow "+width);
        if(["premises","tools","index","directory"].includes(name) && [390,1440].includes(width))
          await page.screenshot({path:output+"/"+name+"-"+width+".png",fullPage:true});
      }
      if(process.env.PIIK_AXE_PATH){
        await page.evaluate(fs.readFileSync(process.env.PIIK_AXE_PATH,"utf8"));
        const failures=await page.evaluate(async()=> (await axe.run()).violations.map(v=>[v.id,v.nodes[0].target]));
        check(!failures.length, name+" "+JSON.stringify(failures));
      }
    }
    await go("directory");
    await page.fill("#roles","I need an estate agent for commercial space in Nairobi");
    check(await page.locator("#roles-results article:visible").count()===1 && await page.locator("#roles-results a[href*=earb]").isVisible(),"finder");
    await go("mortgage");
    await fill({principal:0,term:0,rate:0});
    await submit();
    check(Boolean(await page.innerText("#issue")) && !(await report()), "invalid principal");
    await fill({principal:1200000,term:1.5});
    await submit();
    check(Boolean(await page.innerText("#issue")), "invalid term");
    await fill({term:12});
    await page.press("#A-term","Enter");
    check((await report()).includes("KSh 100,000"), "keyboard calculation");
    await fill({rate:12});
    check(!(await report()),"never leave stale answers");
    await submit();
    check((await report()).includes("106,618.55"),"rate recalculation");
    await go("premises");
    await page.setViewportSize({width:360,height:800});
    await page.context().setOffline(true);
    await fill({rent:40000,months:2,service:5000,fit:60000,agency:0,bills:0,goodwill:0,permits:0,utilities:0,other:0});
    await submit();
    check((await report()).includes("KSh 185,000") && (await report()).includes("KSh 45,000"),"commercial");
    await fill({goodwill:"",source:"<img src=x>",checked:"2020-01-01"});
    await fill({rent:30000,locality:"Unit B"},"B");
    await submit();
    check((await report()).includes("known subtotal, additional amount unknown") && (await report()).includes("Recheck"),"unknowns and expiry");
    const [download] = await Promise.all([page.waitForEvent("download"),page.click("#save")]);
    const path = await download.path();
    const data=JSON.parse(fs.readFileSync(path));
    check(data.inputs[0].goodwill==="" && data.inputs[0].checked==="2020-01-01" && data.inputs.length===2, "export");
    await page.click("[type=reset]");
    check(!(await report()) && !await page.inputValue("#A-rent"), "reset");
    await page.setInputFiles("#file",path);
    await page.waitForSelector("#report table");
    check((await report()).includes("<img src=x>") && !await page.locator("#report img").count(),"safe import");
    data.inputs[1].rent="-4";
    await page.setInputFiles("#file",{name:"bad.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
    await page.waitForSelector("#issue:not(:empty)");
    check(await page.inputValue("#B-rent")==="30000","bad import leaves state intact");
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && !localStorage.length && !sessionStorage.length),"private mobile report");
    await page.emulateMedia({media:"print"});
    check(await page.locator("#report table").isVisible() && !await page.locator("form").isVisible(),"print");
    check(!errors.length, JSON.stringify(errors));
    console.log(checks+" worksheet and discovery checks passed");
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
