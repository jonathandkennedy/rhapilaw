#!/usr/bin/env node
/* QA for dist/: Spanish checklist (§7.15), locked facts, hreflang/canonical integrity, footer, legal pages. Exit 1 on failure. */
"use strict";
const fs = require("fs");
const path = require("path");
const DIST = path.resolve(__dirname, process.argv[2] || "dist");
const site = JSON.parse(fs.readFileSync(path.join(__dirname, "src/site.json"), "utf8"));
const cities = JSON.parse(fs.readFileSync(path.join(__dirname, "src/cities.json"), "utf8"));
const ES = JSON.parse(fs.readFileSync(path.join(__dirname, "src/strings/es.json"), "utf8"));
const EN = JSON.parse(fs.readFileSync(path.join(__dirname, "src/strings/en.json"), "utf8"));
const KW = JSON.parse(fs.readFileSync(path.join(__dirname, "src/keywords.json"), "utf8"));
const SITELINKS = JSON.parse(fs.readFileSync(path.join(__dirname, "src/sitelinks.json"), "utf8"));
const BEN = JSON.parse(fs.readFileSync(path.join(__dirname, "src/strings/b.en.json"), "utf8"));
const BOVR = JSON.parse(fs.readFileSync(path.join(__dirname, "src/strings/b.overrides.json"), "utf8"));
const BES = JSON.parse(fs.readFileSync(path.join(__dirname, "src/strings/b.es.json"), "utf8"));
const LP = JSON.parse(fs.readFileSync(path.join(__dirname, "src/localproof.json"), "utf8"));
const ALL_CASES = JSON.parse(fs.readFileSync(path.join(__dirname, "src/cases.json"), "utf8")).cases;
const CASES = ALL_CASES.filter(k => !k.off), CASES_OFF = ALL_CASES.filter(k => k.off);
const TR = lang => site.totalRecovered[lang];
const words = t => t.trim().split(/\s+/).filter(Boolean);
/** Visible text of <main>, for the "first 150 words" keyword checks. */
function mainText(html) { const m = html.match(/<main[^>]*>([\s\S]*?)<\/main>/); return strip(m ? m[1] : html).trim(); }
function first150(html) { return words(mainText(html)).slice(0, 150).join(" "); }
function section(html, cls) { const m = html.match(new RegExp(`<section class="${cls}">([\\s\\S]*?)</section>`)); return m ? m[1] : ""; }
function headings(html) {
  return [...html.matchAll(/<(h[123])[^>]*>([\s\S]*?)<\/\1>/g)].map(m => m[1] + " " + m[2].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim());
}
const PHONE = "(310) 564-7911";
const BASE = site.baseUrl.replace(/\/$/, "");
let fails = 0, checks = 0;
function ok(cond, msg) { checks++; if (!cond) { fails++; console.log("  FAIL  " + msg); } }
function strip(html) { return html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " "); }
function flat(o) { return Object.keys(o).filter(k => typeof o[k] === "string").map(k => [k, o[k]]); }
function read(p) { return fs.readFileSync(path.join(DIST, p.replace(/^\//, ""), "index.html"), "utf8"); }
const TU = /\b(tú|ti|contigo|tuyo|tuya|tuyos|tuyas|tu|tus|te)\b/i;

console.log("Spanish strings");
{
  for (const [k, v] of flat(ES)) ok(!TU.test(v.replace(/<[^>]+>/g, " ")), `es.${k} uses tú-register: "${(v.match(TU) || [])[0]}"`);
  // 24/7 phrasing was banned while the office was Mon–Fri; the firm has since confirmed round-the-clock intake.
  const BAD = [/\bevaluaci[oó]n\b/i, /\bbufete\b/i, /sin cargos hasta ganar/i, /Comptonía/i, /Parque Huntington/i];
  for (const [k, v] of flat(ES)) for (const re of BAD) ok(!re.test(v), `es.${k} matches banned phrase ${re}`);
  ok((flat(ES).map(([, v]) => v).join(" ").match(/compañía de seguros/gi) || []).length <= 1, `"compañía de seguros" over limit`);
  ok(!/Lesionado en un accidente de auto en/i.test(ES.hero_h1), "hero_h1 is the Goldberg H1");
  ok(/en \{City\}\./.test(ES.hero_h1), "hero_h1 must end its first line with 'en {City}.'");
  for (const k of ["form_tcpa", "hero_call", "form_orcall", "footer_office", "final_p", "ty_body"]) ok(ES[k].includes(PHONE), `es.${k} missing phone`);
  ok(/Robert Hindin/.test(ES.footer_ad) && /Publicidad de abogados/.test(ES.footer_ad), "footer_ad: responsible attorney");
  ok(/Ismael/.test(ES.ismael) && /Ismael/.test(ES.faq_5_a), "Ismael missing");
  ok(/papeles/.test(ES.faq_5_q) && /emergencia/.test(ES.faq_5_q) && /ingl[eé]s/.test(ES.faq_5_q), "FAQ 5 coverage");
  for (const [L, S] of [["en", EN], ["es", ES]])
    for (const k of ["call_sub", "form_note", "hours", "footer_hours", "ty_hours"])
      ok(!/8am–5pm|Monday–Friday|lunes a viernes|Mon–Fri|Lun–Vie/i.test(S[k]), `${L}.${k} still states Mon–Fri hours while open24 is on`);
  // Intake works 24/7, so nothing may promise a call back only "during business hours".
  for (const [L, S] of [["en", EN], ["es", ES]]) for (const [k, v] of flat(S)) ok(!/business hours|horario de oficina/i.test(v), `${L}.${k} limits call-backs to business hours, but intake is 24/7`);
  ok(site.open24 === true, "site.open24 must be set while the copy claims 24/7 intake");
  ok(ES.res_offer === "$85,000" && ES.res_result === "$375,000" && EN.res_offer === "$85,000" && EN.res_result === "$375,000", "results must be the one released case");
  const ek = Object.keys(EN).filter(k => typeof EN[k] === "string"), sk = Object.keys(ES).filter(k => typeof ES[k] === "string");
  ok(ek.every(k => k in ES) && sk.every(k => k in EN), "EN/ES key parity: " + ek.filter(k => !(k in ES)).concat(sk.filter(k => !(k in EN))).join(","));
  for (const f of ["privacy.es.html", "terms.es.html"]) {
    const txt = fs.readFileSync(path.join(__dirname, "src/legal", f), "utf8").replace(/<[^>]+>/g, " ");
    ok(!TU.test(txt), `legal/${f} uses tú-register: "${(txt.match(TU) || [])[0]}"`);
  }
  for (const e of SITELINKS) {
    const txt = fs.readFileSync(path.join(__dirname, "src/sitelinks", `${e.slug}.es.html`), "utf8").replace(/<[^>]+>/g, " ");
    ok(!TU.test(txt), `sitelinks/${e.slug}.es.html uses tú-register: "${(txt.match(TU) || [])[0]}"`);
  }
  for (const [k, v] of Object.entries(BES)) {
    if (k[0] === "_" || typeof v !== "string") continue;
    ok(!TU.test(v.replace(/<[^>]+>/g, " ")), `b.es.${k} uses tú-register`);
  }
  for (const [S, B, L] of [[EN, BEN, "en"], [ES, BES, "es"]]) {
    const first = S.hero_kw.replace(/[.!?]$/, "").toLowerCase();
    ok(!B.b_hero_sub.toLowerCase().startsWith(first), `b.${L}.b_hero_sub repeats the hero_kw sentence that precedes it`);
    ok(!S.hero_sub.toLowerCase().startsWith(first), `${L}.hero_sub repeats the hero_kw sentence that precedes it`);
  }
  const bek = Object.keys(BEN).filter(k => k[0] !== "_"), bsk = Object.keys(BES).filter(k => k[0] !== "_");
  ok(bek.every(k => k in BES) && bsk.every(k => k in BEN), "variant B EN/ES key parity");
}

console.log("Keyword allowlist");
for (const k of Object.keys(KW)) {
  if (k === "_note") continue;
  ok(/^[a-z0-9-]+$/.test(k), `keywords.${k}: token charset`);
  ok(typeof KW[k].en === "string" && typeof KW[k].es === "string", `keywords.${k}: needs en + es`);
  ok(!TU.test(KW[k].es || ""), `keywords.${k}: tú-register`);
  ok(/\.$/.test(KW[k].en) && /\.$/.test(KW[k].es), `keywords.${k}: must end with a period`);
}

console.log("Built pages");
const spanishDefault = cities.filter(c => c.defaultLang === "es").map(c => c.name);
ok(spanishDefault.length === 2 && spanishDefault.includes("Huntington Park") && spanishDefault.includes("Lynwood"), "Spanish-default cities: " + spanishDefault.join(", "));

/** Checks shared by every page: canonical self, hreflang triplet, footer, no ?lang in internal links, phone, no 24/7. */
function common(label, html, lang, logical, xDefaultLang, indexable, allow24) {
  const text = strip(html);
  const en = `${BASE}${logical}`, es = `${BASE}/es${logical}`, self = lang === "es" ? es : en, xd = xDefaultLang === "es" ? es : en;
  ok(html.includes(`<html lang="${lang}"`), `${label}: html lang`);
  ok(html.includes(`<link rel="canonical" href="${self}">`), `${label}: canonical must be self (${self})`);
  ok(html.includes(`<link rel="alternate" hreflang="en" href="${en}">`), `${label}: hreflang en`);
  ok(html.includes(`<link rel="alternate" hreflang="es" href="${es}">`), `${label}: hreflang es`);
  ok(html.includes(`<link rel="alternate" hreflang="x-default" href="${xd}">`), `${label}: hreflang x-default -> ${xd}`);
  ok(!/href="[^"]*[?&]lang=/.test(html), `${label}: internal link still uses ?lang=`);
  ok(html.includes(indexable ? 'content="index, follow"' : 'content="noindex, nofollow"'), `${label}: robots`);
  ok(html.includes(`href="${lang === "es" ? "/es" : ""}/privacy/"`) && html.includes(`href="${lang === "es" ? "/es" : ""}/terms/"`), `${label}: footer privacy/terms links`);
  for (const c of cities) ok(html.includes(`href="${lang === "es" ? "/es" : ""}/attorneys/${c.slug}/"`), `${label}: footer cross-link to ${c.name}`);
  const ftr = (html.match(/<p class="ftr__cities">[\s\S]*?<\/p>/) || [""])[0];
  ok(!/href="(\/es)?\/(?!attorneys\/)[a-z-]+\/"/.test(ftr), `${label}: footer city links must point at /attorneys/ (set A is retired)`);
  // --- handoff 8 Dec 2026, P5: nothing sends a visitor to the hub (the PPC team's URL picker) ---
  if (logical !== "/") {
    ok(!/href="(https:\/\/results\.rhapilaw\.com)?(\/es)?\/"/.test(html), `${label}: links to the hub`);
    ok(!html.includes(EN.hub_h1) && !/All cities|Todas las ciudades|See all city pages/.test(html), `${label}: hub link text`);
  }
  ok(/<a class="logo" href="#top"/.test(html) && /<body id="top"/.test(html), `${label}: header logo goes to the top of this page`);
  // --- P6: the "Website" field is the honeypot: hidden at every breakpoint, out of the tab order, never autofilled ---
  for (const f of (html.match(/<form [^>]*class="lead-form"[\s\S]*?<\/form>/g) || [])) {
    ok(f.includes('<div class="hp" aria-hidden="true"><label>Website<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>'), `${label}: honeypot markup`);
    ok((f.match(/<label class="field">/g) || []).length === 2 && f.includes('name="name"') && f.includes('name="phone"'), `${label}: the form stays at two visible fields`);
  }
  if (html.includes('class="hp"')) {
    const css = (html.match(/<style>([^<]*)<\/style>/) || [])[1] || "";
    ok(/(^|[}\n])\.hp\{position:absolute;left:-9999px;[^}]*\}/.test(css), `${label}: .hp must be positioned off-screen outside any media query`);
    ok(!/@media[^{]*\{[^@]*\.hp\{/.test(css), `${label}: no breakpoint may restyle .hp`);
  }
  ok(html.includes(`href="${lang === "es" ? "" : "/es"}${logical}"`), `${label}: footer/header link to other language`);
  ok(text.includes("11400 W Olympic Blvd, Suite 200"), `${label}: office address`);
  ok((text.match(/\(310\) 564-7911/g) || []).length >= 3, `${label}: phone`);
  ok(!/\b512\b/.test(text) && !/473-0337/.test(text), `${label}: wrong number (512 or office line) on page`);
  ok(!/8am.?5pm|Monday.?Friday|lunes a viernes/i.test(text), `${label}: states Mon–Fri hours while the site claims 24/7`);
  ok(/00:00/.test(html) ? true : !/"opens":"08:00"/.test(html), `${label}: structured data still says 08:00–17:00`);
  ok(!/\{City\}|\{serve\}|\{local\}|\{year\}|\{\{/.test(html), `${label}: unsubstituted token`);
  ok(!/data-i18n/.test(html), `${label}: runtime i18n hooks leaked into output`);
  // --- call-first layout (reported added on 24 Sep; actually added here) ---
  ok(html.includes("hdr__callbtn"), `${label}: header call button (calls are the primary conversion)`);
  ok((html.match(/href="tel:/g) || []).length >= 4, `${label}: fewer than 4 click-to-call links`);
  ok(!html.includes("lead-form") || html.indexOf('href="tel:') < html.indexOf('class="lead-form"'), `${label}: a call link must come before the first form`);
  // --- cache-busted assets (reported added on 25 Sep; actually added here) ---
  ok(/<style>[^<]{10000,}<\/style>/.test(html) && !/rel="stylesheet"/.test(html), `${label}: CSS must be inlined (no render-blocking stylesheet request)`);
  ok(html.indexOf("<style>") < html.indexOf("gtag/js"), `${label}: inline CSS must come before third-party scripts`);
  ok(/src="\/assets\/lander\.[a-f0-9]{8}\.js"/.test(html), `${label}: script must be content-hashed`);
  ok(!/\/assets\/(styles\.css|lander\.js)"/.test(html), `${label}: unhashed asset reference`);
  ok(html.includes('<link rel="preconnect" href="https://formspree.io" crossorigin>'), `${label}: Formspree preconnect`);
  ok(html.includes('srcset="/assets/logo-white-210.png 1x, /assets/logo-white-420.png 2x"') && !/src="\/assets\/logo-white\.png"/.test(html), `${label}: header logo must be the resized PNG`);
  for (const f of (html.match(/<form [^>]*class="lead-form"[\s\S]*?<\/form>/g) || []))
    ok(f.includes('<input type="hidden" name="gclid" value="">') && f.includes('<input type="hidden" name="keyword" value="">'), `${label}: lead form needs gclid + keyword fields`);
  if (lang === "es") ok(!/\$500 million\b/.test(text), `${label}: English "million" in Spanish copy`);
  // --- third-party script inventory: each loads at most once ---
  const cnt = re => (html.match(re) || []).length;
  ok(cnt(/googletagmanager\.com\/gtm\.js/g) === 0, `${label}: GTM must not load on the landers`);
  ok(cnt(/googletagmanager\.com\/gtag\/js/g) === 1, `${label}: the Google tag must load exactly once`);
  ok(cnt(/gtag\('config'/g) === 1 && html.includes(`gtag('config','${site.googleTagId}')`), `${label}: exactly one config call, on the Google tag id`);
  for (const id of site.blockedTagIds) ok(!html.includes(id), `${label}: blocked main-site tag ${id} is on the page`);
  ok(!/belvionetta|clickcease/i.test(html), `${label}: ClickCease was removed and must not return`);
  ok((html.match(/clarity\.ms\/tag\//g) || []).length === 1 && html.includes(`"${site.clarityId}"`), `${label}: Microsoft Clarity must load exactly once`);
  ok(site.claritySampleRate > 0 && site.claritySampleRate <= 0.2 && html.includes(`Math.random()<${site.claritySampleRate}?"1":"0"`) && html.includes('if(v!=="1")return;'), `${label}: Clarity must be sampled at <= 20% of sessions`);
  ok((html.match(/<form /g) || []).length === (html.match(/<form [^>]*data-clarity-mask="True"/g) || []).length, `${label}: every form must be masked from Clarity recordings`);
  ok(html.includes("navigator.globalPrivacyControl"), `${label}: Global Privacy Control must switch off ad personalization`);
  ok(cnt(/calltrk\.com\/companies/g) <= 1, `${label}: CallRail loaded more than once`);
  ok(html.includes('rel="preconnect" href="https://www.googletagmanager.com"'), `${label}: GTM preconnect`);
  ok(html.includes(`gtag/js?id=${site.googleTagId}`), `${label}: analytics tag`);
  ok(html.includes('src="//cdn.calltrk.com/companies/929322410/22fcab48a6ebb6eff8c0/12/swap.js"'), `${label}: CallRail swap script`);
  if (lang === "es") ok(!TU.test(text.replace(/Kyle, Abby, and Ismael[\s\S]*?recover\./g, "")), `${label}: tú-register on ES page`);
}

console.log("Set A retired (handoff 8 Dec 2026, P1)");
{
  // The 15 cities that had a set A page at /<slug>/. Each must 301 to /attorneys/<slug>/, both languages.
  const LEGACY = ["compton", "huntington-park", "van-nuys", "pomona", "palmdale", "hawthorne", "downey", "inglewood", "paramount", "baldwin-park", "bellflower", "lynwood", "norwalk", "pico-rivera", "los-angeles"];
  const v = JSON.parse(fs.readFileSync(path.join(__dirname, "vercel.json"), "utf8"));
  const R = v.redirects || [];
  /** Vercel's routing as @vercel/routing-utils compiles it (checked against v6.6.1, 9 Dec 2026):
   *  1. trailingSlash: true runs FIRST. A path with no trailing slash (last segment without a dot) gets a 308 to path + "/".
   *  2. Then the redirects, in order, first match wins. Sources match strictly: "/van-nuys" does NOT match "/van-nuys/".
   *  An earlier version of this check stripped the slash before matching; it passed while every old URL 404'd live. */
  function srcToRe(s) {
    let out = "", i = 0;
    while (i < s.length) {
      if (s[i] === ":") {
        const name = /^:(\w+)/.exec(s.slice(i))[1]; i += name.length + 1;
        if (s[i] !== "(") throw new Error(`vercel.json: unsupported source syntax in ${s} (use :name(regex))`);
        let depth = 0, j = i;
        do { if (s[j] === "(") depth++; else if (s[j] === ")") depth--; j++; } while (depth && j < s.length);
        out += `(?<${name}>${s.slice(i + 1, j - 1)})`; i = j;
      } else if (/[*?+{}()]/.test(s[i])) throw new Error(`vercel.json: unsupported source syntax in ${s} (use :name(regex))`);
      else { out += s[i].replace(/[.\\^$|[\]]/g, "\\$&"); i++; }
    }
    return new RegExp("^" + out + "$");
  }
  function hop(p, query) {
    if (v.trailingSlash && /^\/((?:[^/]+\/)*[^/.]+)$/.test(p)) return { to: p + "/", status: 308 };
    for (const r of R) {
      const m = p.match(srcToRe(r.source));
      if (!m) continue;
      if ((r.has || []).some(h => h.type !== "query" || query[h.key] !== h.value)) continue;
      let d = r.destination;
      for (const [k, val] of Object.entries(m.groups || {})) d = d.replace(new RegExp(`:${k}\\b`), val);
      return { to: d, status: r.statusCode || (r.permanent ? 308 : 307) };
    }
    return null;
  }
  /** Follow the whole chain. Returns the final path, the first hop's status and every hop, or null if nothing redirects. */
  function resolve(p, query) {
    const hops = []; let h;
    while ((h = hop(p, query)) && hops.length < 5) { hops.push(h); p = h.to; }
    return hops.length ? { to: p, status: hops[0].status, hops } : null;
  }
  const built = p => fs.existsSync(path.join(DIST, p, "index.html"));
  ok(v.trailingSlash === true, "vercel.json: trailingSlash stays true (the redirect sources below assume it)");
  for (const r of R) ok(r.source.endsWith("/") || /\/:path\(/.test(r.source), `vercel.json: ${r.source} must end in "/" (trailingSlash adds the slash before redirects run, so a source without one never matches)`);
  for (const slug of LEGACY) {
    ok(cities.some(c => c.slug === slug), `legacy slug ${slug} has a set B page`);
    for (const lang of ["en", "es"]) {
      const pre = lang === "es" ? "/es" : "";
      ok(!fs.existsSync(path.join(DIST, pre.slice(1), slug, "index.html")), `${pre}/${slug}/: set A page must not be built (it redirects)`);
      const want = `${pre}/attorneys/${slug}/`, show = r => r ? r.hops.map(h => h.status + " " + h.to).join(" → ") : "no redirect";
      const r = resolve(`${pre}/${slug}/`, {});
      ok(r && r.to === want && r.hops.length === 1 && r.status === 301 && built(want), `${pre}/${slug}/: must be one 301 to ${want} — got ${show(r)}`);
      const rn = resolve(`${pre}/${slug}`, {});
      ok(rn && rn.to === want && rn.hops.map(h => h.status).join() === "308,301", `${pre}/${slug}: must 308 to the slash URL, then 301 to ${want} — got ${show(rn)}`);
      // ?lang= on an old URL goes straight to the right language, in one hop.
      const other = lang === "es" ? "en" : "es";
      const r2 = resolve(`${pre}/${slug}/`, { lang: other });
      ok(r2 && r2.to === `${other === "es" ? "/es" : ""}/attorneys/${slug}/` && r2.hops.length === 1 && r2.status === 301, `${pre}/${slug}/?lang=${other}: one 301 to the other language`);
    }
  }
  // ?lang= on a current page switches language in one hop and lands on a built page.
  for (const [p, q, want] of [["/es/reviews/", "en", "/reviews/"], ["/reviews/", "es", "/es/reviews/"], ["/es/attorneys/compton/", "en", "/attorneys/compton/"], ["/attorneys/compton/", "es", "/es/attorneys/compton/"], ["/es/", "en", "/"]]) {
    const r = resolve(p, { lang: q });
    ok(r && r.to === want && r.hops.length === 1 && built(want), `${p}?lang=${q}: one hop to ${want} — got ${r ? r.hops.map(h => h.status + " " + h.to).join(" → ") : "no redirect"}`);
  }
  for (const r of R) ok(!/[?]/.test(r.destination), `vercel.json: ${r.source} destination must not set its own query (Vercel then passes the visitor's gclid/UTM/kw through)`);
  // The only /attorneys/ URLs allowed to redirect are switched-off case pages, and they go to the Los Angeles lander.
  const offSlugs = CASES_OFF.map(k => k.slug);
  ok(R.filter(r => /attorneys/.test(r.source)).every(r => offSlugs.some(s => r.source.endsWith(`/attorneys/${s}/`))), "vercel.json: only switched-off case pages may redirect away from /attorneys/");
  for (const k of CASES_OFF) for (const pre of ["", "/es"]) {
    ok(!fs.existsSync(path.join(DIST, pre.slice(1), "attorneys", k.slug, "index.html")), `${pre}/attorneys/${k.slug}/: switched off, must not be built`);
    const r = resolve(`${pre}/attorneys/${k.slug}/`, {});
    ok(r && r.to === `${pre}/attorneys/los-angeles/` && r.hops.length === 1 && r.status === 301, `${pre}/attorneys/${k.slug}/: must 301 to ${pre}/attorneys/los-angeles/ — got ${r ? r.status + " " + r.to : "none"}`);
  }
  ok(!fs.existsSync(path.join(__dirname, "src/template.html")), "src/template.html (set A) is retired");
}

console.log("Set B landers (cities + case types)");
const BPAGES = [];
for (const c of cities) BPAGES.push({ c, slug: c.slug });
const LA = cities.find(c => c.isDefault);
for (const k of CASES) BPAGES.push({ c: LA, slug: k.slug, kase: k });
ok(new Set(BPAGES.map(b => b.slug)).size === BPAGES.length, "set B slugs are unique (a case slug must not collide with a city)");
for (const { c, slug, kase } of BPAGES) for (const lang of ["en", "es"]) {
  const logical = `/attorneys/${slug}/`;
  const label = (lang === "es" ? "/es" : "") + logical;
  const html = read((lang === "es" ? "/es" : "") + logical);
  const B = lang === "es" ? BES : BEN, S = lang === "es" ? ES : EN, K = kase ? kase[lang] : null;
  common(label, html, lang, logical, c.defaultLang, true, true);
  const sub = v => v.replace(/\{City\}/g, c.name).replace(/\{totalRecovered\}/g, TR(lang)).replace(/&amp;/g, "&");
  const O = kase ? {} : (BOVR[c.slug] || {})[lang] || {};
  const want = [
    "h1 " + sub(K ? K.b_h1 : O.b_h1 || B.b_h1),
    ...(K ? ["h2 " + K.h2] : []),
    "h2 " + sub(S.lp_h2), ...(O.b_sections || []).map(s => "h2 " + s.h), "h2 " + S.rental_h2,
    "h2 " + sub(B.b_h2_cases),
    "h3 " + sub(B.b_case_1_t), "h3 " + sub(B.b_case_2_t), "h3 " + sub(B.b_case_3_t), "h3 " + sub(B.b_case_4_t), "h3 " + sub(B.b_case_5_t), "h3 " + sub(B.b_case_6_t), "h3 " + sub(B.b_case_7_t),
    "h2 " + sub(B.b_h2_24h),
    "h2 " + sub(B.b_h2_why),
    "h3 " + sub(B.b_why_1_t), "h3 " + sub(B.b_why_2_t), "h3 " + sub(B.b_why_3_t), "h3 " + sub(B.b_why_4_t), "h3 " + sub(B.b_why_5_t),
    // Ported from set A (handoff 8 Dec 2026, P1), below "Why turn to…": FAQ, the three steps, the adjuster's tactics.
    "h2 " + S.faq_h2,
    "h2 " + S.steps_h2, "h3 " + S.step_1_t, "h3 " + S.step_2_t, "h3 " + S.step_3_t,
    "h2 " + sub(S.ins_h2), "h3 " + S.tactic_1_t, "h3 " + S.tactic_2_t, "h3 " + S.tactic_3_t, "h3 " + S.tactic_4_t,
    "h2 " + sub(B.b_h2_schedule),
  ].map(x => x.replace(/&amp;/g, "&").replace(/<[^>]+>/g, ""));
  const got = headings(html);
  for (let i = 0; i < want.length; i++) ok(got[i] === want[i], `${label}: heading ${i + 1} must be "${want[i]}" — got "${got[i]}"`);
  const text = strip(html), low = text.toLowerCase();
  ok(html.includes('id="faq-5"') && !/<details/.test(html) && text.includes(lang === "es" ? "No tengo papeles" : "I don't have papers"), `${label}: all five FAQs, not an accordion`);
  for (let i = 1; i <= 5; i++) ok(text.includes(strip(S[`faq_${i}_q`]).trim()), `${label}: FAQ ${i}`);
  ok(html.indexOf('class="b-why"') < html.indexOf('class="faq"') && html.indexOf('class="faq"') < html.indexOf('class="steps"') && html.indexOf('class="steps"') < html.indexOf('class="ins"') && html.indexOf('class="ins"') < html.indexOf('class="b-schedule"'), `${label}: FAQ, steps and tactics sit between "Why turn to…" and the schedule section`);
  ok((html.match(/class="lead-form"/g) || []).length === 2, `${label}: two lead forms (hero + schedule)`);
  ok((html.match(/id="lead"/g) || []).length === 1 && html.includes('id="lead-bottom"'), `${label}: unique form ids`);
  ok((html.match(/<h1/g) || []).length === 1, `${label}: exactly one H1`);
  ok(html.includes(`<input type="hidden" name="lang" value="${lang}">`), `${label}: form lang`);
  ok(html.includes(`data-thankyou="${lang === "es" ? "/es" : ""}/attorneys/thank-you/"`), `${label}: set B thank-you`);
  ok(html.includes('<input type="hidden" name="variant" value="b">') && html.includes('data-variant="b"'), `${label}: variant flag on the lead and the page`);
  ok(html.includes(`data-city="${c.name}"`) && html.includes(`<input type="hidden" name="city" value="${c.name}">`), `${label}: city on the page and the lead`);
  ok(html.includes('window.__RHA_KW=') && html.includes('<input type="hidden" name="kw" value="">') && html.includes('class="kw"'), `${label}: keyword swap wired`);
  ok(html.includes(TR(lang)), `${label}: recovered total`);
  ok(!/Google Guaranteed/i.test(text) && !/130\+/.test(text), `${label}: fake badge or stale review count`);
  ok(html.includes('"@type":"LegalService"') && html.includes(`"inLanguage":"${lang}"`), `${label}: JSON-LD`);
  ok(/srcset="\/assets\/img\/hindin-team-480\.webp 480w, \/assets\/img\/hindin-team-640\.webp 640w, \/assets\/img\/hindin-team\.webp 1080w"/.test(html), `${label}: hero image srcset`);
  ok(html.includes(`<h2>${S.rental_h2}</h2>`) && html.includes('class="rental"'), `${label}: rental car H2`);
  if (lang === "es") {
    ok(/<p class="ismael" ><img class="ismael__img"/.test(html), `${label}: Ismael line and face visible on ES`);
    ok(text.includes("Publicidad de abogados") && text.includes("Abogado responsable: Robert Hindin"), `${label}: ES footer advertising`);
  } else ok(/<p class="ismael" hidden>/.test(html), `${label}: Ismael line hidden on EN`);
  // --- P2: the first screen is H1, tagline, the four trust bullets, then the call button. The photo and the long paragraph follow.
  const hero = (html.match(/<div class="hero__copy">([\s\S]*?)<div class="hero__side">/) || [])[1] || "";
  const at = s => hero.indexOf(s);
  ok(at("<h1") >= 0 && at("<h1") < at('class="hero__tagline"') && at('class="hero__tagline"') < at('<ul class="checks">') && at('<ul class="checks">') < at('class="hero__cta"') && at('class="hero__cta"') < at('class="hero__photo"') && at('class="hero__photo"') < at('class="lead hero__sub"'), `${label}: hero order is H1, tagline, bullets, call button, then photo and paragraph`);
  ok((hero.match(/<ul class="checks">([\s\S]*?)<\/ul>/) || ["", ""])[1].split("<li>").length - 1 >= 4, `${label}: four trust bullets`);
  const cta = (hero.match(/<div class="hero__cta">([\s\S]*?)<\/div>/) || [])[1] || "";
  ok(cta.includes(`<span class="btn__lab">${S.cta_call}</span><span class="btn__num">${PHONE}</span>`), `${label}: hero button keeps the number`);
  ok(lang === "es" ? /consulta gratis/i.test(S.cta_call) : S.cta_call === "Call now — free consultation", `${label}: button says free consultation`);
  ok(!/case review|revisi[oó]n de(l)? caso/i.test(text.replace(/24\/7 case review|24\/7 Case Review/g, "")), `${label}: "case review" wording left (the offer is a free consultation)`);
  ok(!/personal injury/i.test(hero) && !/personal injury/i.test((html.match(/<title>[^<]*/) || [""])[0]), `${label}: no "personal injury" in the title or hero (no longer targeted)`);
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || "";
  const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "";
  const h1 = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || "";
  const tag = (html.match(/<p class="hero__tagline">([\s\S]*?)<\/p>/) || [])[1] || "";
  ok(lang === "es" ? /consulta gratis/i.test(tag) : /free consultation, 24\/7\.$/i.test(tag) && /near you/i.test(tag), `${label}: tagline says ${lang === "es" ? "consulta gratis" : "near you + free consultation, 24/7"}`);
  ok(!/\(310\)/.test(desc) && desc.includes(TR(lang)), `${label}: meta description has the total and no phone`);
  ok(low.includes(lang === "es" ? "choque y fuga" : "hit and run"), `${label}: hit and run phrase`);
  ok(lang === "es" ? /cami[oó]n/.test(low) && /\bmoto\b/.test(low) && low.includes("bicicleta") && low.includes("peat") : low.includes("truck") && low.includes("motorcycle") && low.includes("pedestrian") && low.includes("bicycle"), `${label}: truck, motorcycle, pedestrian and bicycle coverage`);
  ok((html.match(/class="callband/g) || []).length >= 2 && html.includes('class="hero__cta"'), `${label}: hero CTA and two call bands`);
  ok(!/\bTravis\b|\bAustin\b|\bTexas\b|, TX\b/.test(text), `${label}: Texas copy leaked in`);
  const f150 = first150(html).toLowerCase(), t = title.toLowerCase(), hh = h1.replace(/&amp;/g, "&").toLowerCase(), cn = c.name.toLowerCase();
  if (kase) {
    // --- P3: case-type pages ---
    const want1 = kase[lang].b_h1;
    ok(h1 === want1, `${label}: H1 must be "${want1}" — got "${h1}"`);
    ok(title === kase[lang].meta_title.replace(/&/g, "&amp;"), `${label}: title`);
    ok(html.includes(`data-case-type="${kase.case_type}"`) && (html.match(new RegExp(`<input type="hidden" name="case_type" value="${kase.case_type}">`, "g")) || []).length === 2, `${label}: case_type on the page and on both lead forms`);
    ok(["truck", "rideshare", "hit_and_run"].includes(kase.case_type), `${label}: case_type value`);
    const intro = section(html, "b-extra b-caseintro");
    ok(html.indexOf('class="b-extra b-caseintro"') > html.indexOf('class="hero"') && html.indexOf('class="b-extra b-caseintro"') < html.indexOf('class="stats"'), `${label}: the case block opens the page, right under the hero`);
    ok((intro.match(/<p/g) || []).length >= 3 && (intro.match(/<p/g) || []).length <= 4, `${label}: case block is 3–4 paragraphs`);
    const it = strip(intro).toLowerCase();
    const need = {
      truck: lang === "es" ? ["empleador", "aseguradora de flotilla", "registros de horas", "datos del motor", "seis meses"] : ["employer", "fleet insurer", "hours-of-service logs", "engine data", "six months"],
      rideshare: lang === "es" ? ["$1,000,000", "aplicación apagada", "esperando un viaje", "pasajero", "conductor de la aplicación", "otro carro"] : ["$1,000,000", "app is off", "waiting for a request", "passenger", "rideshare driver", "other car"],
      hit_and_run: lang === "es" ? ["motorista sin seguro", "24 horas", "30 días", "nunca encuentran al conductor"] : ["uninsured motorist", "24 hours", "30 days", "never found"],
    }[kase.case_type];
    for (const k of need) ok(it.includes(k.toLowerCase()), `${label}: case block covers "${k}"`);
    const kw = { truck: lang === "es" ? "accidentes de camión" : "truck accident lawyer", rideshare: lang === "es" ? "uber y lyft" : "uber and lyft accident", hit_and_run: lang === "es" ? "choque y fuga" : "hit and run accident lawyer" }[kase.case_type];
    ok(t.includes(kw.split(" ")[0]) && f150.includes(kw), `${label}: "${kw}" in the first 150 words`);
    ok(!html.includes('class="b-extra"'), `${label}: no city override sections on a case page`);
  } else {
    // --- Quality Score spec (12 Oct 2026) and handoff P2 (8 Dec 2026) ---
    if (O.meta_title) ok(title === O.meta_title.replace(/&/g, "&amp;"), `${label}: override title`);
    if (O.b_hero_tagline) ok(tag === O.b_hero_tagline, `${label}: hero tagline override`);
    for (const n of (O.areaServed || [])) ok(html.includes(`{"@type":"City","name":"${n}"}`) && text.includes(n), `${label}: serves ${n} (page copy and JSON-LD)`);
    for (const x of (O.b_trust_more || [])) ok(html.includes(`<li>${x}</li>`), `${label}: hero bullet "${x}"`);
    for (const sec of (O.b_sections || [])) for (const x of (sec.li || [])) ok(html.includes(`<li>${x}</li>`), `${label}: section item "${x.replace(/<[^>]+>/g, "").slice(0, 40)}…"`);
    ok(!html.includes("data-case-type") && !html.includes('name="case_type"'), `${label}: no case_type on a city page`);
    const wantH1 = lang === "es" ? `Abogado de Accidentes de Auto en ${c.name}` : `${c.name} Car Accident Lawyers &amp; Attorneys`;
    ok(h1 === wantH1, `${label}: H1 must be "${wantH1}" — got "${h1}"`);
    const wantTitle = lang === "es" ? `Abogado de Accidentes de Auto en ${c.name} | Consulta Gratis 24/7 | Robert Hindin &amp; Associates`
      : c.slug === "huntington-park" ? `${c.name} Car Accident Lawyer | Robert Hindin &amp; Associates` : `${c.name} Car Accident Lawyer | Free Consultation 24/7 | Robert Hindin &amp; Associates`;
    ok(title === wantTitle, `${label}: title must be "${wantTitle}" — got "${title}"`);
    ok(desc.startsWith(lang === "es" ? `Abogado de accidentes de auto en ${c.name}. No paga si no ganamos` : `${c.name} car accident lawyer. No fee unless we win`), `${label}: meta description leads with the keyword and the offer`);
    if (lang === "en") {
      ok(t.includes(`${cn} car accident lawyer`) && hh.includes(`${cn} car accident lawyers`) && hh.includes("attorneys"), `${label}: matrix — "${c.name} car accident lawyer" in title and H1`);
      for (const k of [`${cn} car accident lawyer`, "car accident attorney", "auto accident", "free consultation"]) ok(f150.includes(k), `${label}: matrix — "${k}" in the first 150 words`);
      if (c.slug === "los-angeles") {
        for (const k of ["truck", "motorcycle", "pedestrian", "uber/lyft", "near you"]) ok(f150.includes(k), `${label}: matrix (core) — "${k}" in the first 150 words`);
        ok(tag === "Car accident lawyers near you in Los Angeles County. Free consultation, 24/7.", `${label}: P2 subhead, word for word`);
        ok(title === "Los Angeles Car Accident Lawyer | Free Consultation 24/7 | Robert Hindin &amp; Associates", `${label}: P2 title, word for word`);
        for (const [k, n] of [["lawyer", 5], ["auto accident", 3], ["car wreck", 2], ["car crash", 2]]) ok(low.split(k).length - 1 >= n, `${label}: "${k}" should appear at least ${n}x (keyword review, 30 Sep)`);
      }
    } else {
      ok(t.includes(`abogado de accidentes de auto en ${cn}`) && hh.includes(`abogado de accidentes de auto en ${cn}`), `${label}: matrix — keyword in title and H1`);
      for (const k of [`abogado de accidentes en ${cn}`, "abogado de choque", "consulta gratis"]) ok(f150.includes(k), `${label}: matrix — "${k}" in the first 150 words`);
      if (c.slug === "los-angeles") for (const k of ["abogado de accidente de carro", "los ángeles", "uber", "camión", "moto", "abogados de accidentes"]) ok(f150.includes(k), `${label}: matrix (core) — "${k}" in the first 150 words`);
    }
    if (c.slug === "van-nuys" && lang === "en") {
      for (const [k, n] of [["car accident lawyer", 4], ["near you", 2], ["next-day doctor", 2], ["rental car", 2]]) ok(low.split(k).length - 1 >= n, `${label}: "${k}" should appear at least ${n}x (keyword review, 30 Sep)`);
      for (const n of ["Sherman Oaks", "North Hollywood", "Panorama City", "Encino", "Reseda", "Lake Balboa", "Sepulveda", "Van Nuys Boulevard", "405/101"]) ok(text.includes(n), `${label}: local detail "${n}"`);
      ok(!/Los Angeles, CA open 24 hours/.test(text) && /Van Nuys, CA open 24 hours/.test(text), `${label}: headings must be about Van Nuys`);
    }
  }
}

console.log("Local proof (§3)");
{
  const seen = new Map();
  for (const c of cities) for (const lang of ["en", "es"]) for (const set of ["/attorneys"]) {
    const label = (lang === "es" ? "/es" : "") + set + `/${c.slug}/`;
    const html = read(label);
    const sec = section(html, "localproof"), d = (LP[c.slug] || {})[lang];
    ok(!!sec && !!d, `${label}: local-proof section`);
    if (!sec || !d) continue;
    const txt = strip(sec).trim(), n = words(txt).length;
    const max = d.extra ? 260 : 180;
    ok(n >= 120 && n <= max, `${label}: local proof should be 120–${max} words — ${n}`);
    ok((sec.match(/<li>/g) || []).length >= 4 && (sec.match(/<strong>/g) || []).length >= 4, `${label}: hotspots, report, ERs, why it matters`);
    ok(html.indexOf('class="localproof"') > html.indexOf('class="stats"') && html.indexOf('class="localproof"') < html.indexOf('class="rental"'), `${label}: local proof sits under the stats bar and above the rental section`);
    ok(txt.includes(c.name) || c.slug === "los-angeles", `${label}: local proof names the city`);
    const key = lang + "|" + d.hot;
    ok(!seen.has(key) || seen.get(key) === c.slug, `${label}: hotspots duplicated from ${seen.get(key)}`);
    seen.set(key, c.slug);
    ok(!/Beverly Hospital|Antelope Valley Hospital\b|47th St/.test(txt), `${label}: outdated place name`);
  }
}

console.log("Sitelink pages");
for (const e of SITELINKS) for (const lang of ["en", "es"]) {
  const logical = `/${e.slug}/`;
  const label = (lang === "es" ? "/es" : "") + logical;
  const html = read((lang === "es" ? "/es" : "") + logical);
  common(label, html, lang, logical, "en", true, true);
  ok(html.includes(`<h1>${e[lang].h1.replace(/&/g, "&amp;")}</h1>`) || html.includes(`<h1>${e[lang].h1}</h1>`), `${label}: H1`);
  ok((html.match(/<h1/g) || []).length === 1, `${label}: exactly one H1`);
  ok(/class="lead-form"/.test(html), `${label}: lead form`);
  ok(html.includes('class="sl__trust"') && html.includes('class="sl__midcta"') && html.includes('class="sl__related"'), `${label}: trust row, mid CTA and related links`);
  ok(html.indexOf('class="sl__side"') < html.indexOf('class="sl__body"'), `${label}: form must precede the article in DOM order (mobile)`);
  ok(html.includes('class="callband'), `${label}: closing call band`);
  ok(strip(html).length > 2500, `${label}: body too thin`);
  ok(!/\{totalRecovered\}|\{reviewCount\}/.test(html), `${label}: unsubstituted token`);
  {
    const lead = ((html.match(/<p class="lead">([\s\S]*?)<\/p>/) || [])[1] || "") + " " + ((html.match(/<h1>([\s\S]*?)<\/h1>/) || [])[1] || "");
    ok(lang === "es" ? /abogados? de accidentes de auto/i.test(lead) : /car accident lawyers?/i.test(lead), `${label}: "car accident lawyer" in the H1 or first paragraph (§2.3)`);
  }
}
{
  const STAFF = ["Robert Hindin", "Kyle Hindin", "Abigail Noriega", "Ismael Noriega", "Felix Trauernicht", "Jesimiel Trauernicht"];
  for (const lang of ["en", "es"]) {
    const html = read((lang === "es" ? "/es" : "") + "/our-team/");
    for (const n of STAFF) ok(strip(html).includes(n), `our-team ${lang}: ${n}`);
    for (const s of ["robert-hindin", "kyle-hindin", "abigail-noriega", "ismael-noriega", "felix-trauernicht", "jesimiel-trauernicht"])
      ok(html.includes(`/assets/img/team/${s}.webp`) && fs.existsSync(path.join(DIST, "assets/img/team", `${s}.webp`)), `our-team ${lang}: headshot ${s}`);
    ok(!/\bCorbin\b/.test(strip(html)), `our-team ${lang}: Corbin is not current staff`);
  }
}
for (const kind of ["settlements", "reviews"]) {
  for (const lang of ["en", "es"]) {
    const html = read((lang === "es" ? "/es" : "") + `/${kind}/`);
    ok(/result|guarantee|garantizan/i.test(strip(html)), `${kind} ${lang}: prior-results disclaimer`);
  }
}
const REVIEWERS = ["Hans Helmudt", "Karina Sodre", "Julio Barberena", "Geovanny Moreno", "Matt Benson", "Kathleen Francis", "Rob Cruize", "Chelsea Israelsky", "Matt Fenster"];
for (const lang of ["en", "es"]) {
  const html = read((lang === "es" ? "/es" : "") + "/reviews/");
  for (const n of REVIEWERS) ok(strip(html).includes(n), `reviews ${lang}: real reviewer ${n}`);
  ok((html.match(/class="revcard"/g) || []).length === REVIEWERS.length, `reviews ${lang}: one card per review`);
  ok(html.includes('class="ratecard"'), `reviews ${lang}: rating card`);
  ok(strip(html).includes("144"), `reviews ${lang}: review count`);
  ok(!/130\+/.test(strip(html)), `reviews ${lang}: stale 130+ count`);
}

for (const lang of ["en", "es"]) {
  const pre = lang === "es" ? "/es" : "";
  const hub = read(pre + "/");
  // P5: the hub stays (the PPC team picks URLs from it) but is out of search.
  common(pre + "/", hub, lang, "/", "en", false, true);
  ok(/class="city-grid"/.test(hub) && !/<form/.test(hub), "hub: grid, no form");
  ok(!hub.includes('id="cities"') && hub.includes('id="attorneys"') && hub.includes('id="cases"') && hub.includes('id="pages"'), `${pre}/ hub: city, case-type and sitelink sections (set A gone)`);
  for (const c of cities) ok(hub.includes(`href="/attorneys/${c.slug}/"`) && hub.includes(`href="/es/attorneys/${c.slug}/"`), `${pre}/ hub: links to ${c.name}`);
  for (const k of CASES) ok(hub.includes(`href="/attorneys/${k.slug}/"`) && hub.includes(`href="/es/attorneys/${k.slug}/"`), `${pre}/ hub: links to ${k.slug}`);
  for (const e of SITELINKS) ok(hub.includes(`href="/${e.slug}/"`) && hub.includes(`href="/es/${e.slug}/"`), `${pre}/ hub: sitelink ${e.slug}`);
  ok(!/href="(\/es)?\/(?!attorneys\/)(compton|van-nuys|los-angeles)\/"/.test(hub), `${pre}/ hub: no set A links`);
  ok(!/\b14 (LA County )?cities|14 ciudades|same 14|mismas 14/i.test(strip(hub.replace(/<style>[\s\S]*?<\/style>/, ""))), `${pre}/ hub: stale "14 cities" copy`);
  const ty = read(pre + "/thank-you/");
  common(pre + "/thank-you/", ty, lang, "/thank-you/", "en", false, false);
  ok(/class="qual-form"/.test(ty) && ty.includes(`<input type="hidden" name="lang" value="${lang}">`), `${pre}/thank-you/: qualifying form`);
  ok(/href="https:\/\/www\.rhapilaw\.com\?utm_source=lander[^"]*" target="_blank" rel="noopener"/.test(ty), `${pre}/thank-you/: corporate link`);
  ok(ty.includes('href="/assets/rha.vcf"') && fs.existsSync(path.join(DIST, "assets/rha.vcf")), `${pre}/thank-you/: vCard`);
  ok(/<p class="ty__urgent">[^<]*<a href="tel:\+13105647911"[^>]*>\(310\) 564-7911<\/a>/.test(ty), `${pre}/thank-you/: urgent call line with the number`);
  ok(!/already dialing/i.test(ty), `${pre}/thank-you/: no "already dialing" claim (intake can't promise it)`);
  for (const kind of ["privacy", "terms"]) {
    const html = read(`${pre}/${kind}/`), text = strip(html);
    common(`${pre}/${kind}/`, html, lang, `/${kind}/`, "en", true, true);
    ok(text.length > 4000, `${pre}/${kind}/: body too short (${text.length})`);
    ok(/STOP/.test(text) && /Formspree/.test(text) && /GT-WVG5SWDZ/.test(text) && /G-BBKS7FGRKP/.test(text) && /AW-18388471482/.test(text) && !/G-K9CNL0LV5B|ClickCease/.test(text) && (kind === "terms" || /Microsoft Clarity/.test(text)) || kind === "terms", `${pre}/${kind}/: privacy specifics`);
    ok(/Robert Hindin/.test(text) && text.includes("11400 W Olympic Blvd"), `${pre}/${kind}/: responsible attorney + address`);
    if (kind === "terms") ok(html.includes(`href="${pre}/privacy/"`), `${pre}/terms/: links privacy`);
  }
}

{
  const sm = fs.readFileSync(path.join(DIST, "sitemap.xml"), "utf8");
  const locs = (sm.match(/<loc>[^<]+<\/loc>/g) || []).length;
  const expect = (cities.length + CASES.length + SITELINKS.length + 2) * 2; // set B cities, case pages, sitelinks, privacy, terms; not the hub
  ok(!sm.includes(`<loc>${BASE}/</loc>`) && !sm.includes(`<loc>${BASE}/es/</loc>`), "sitemap: the hub (noindex) must not be listed");
  for (const c of cities) ok(sm.includes(`<loc>${BASE}/attorneys/${c.slug}/</loc>`) && !sm.includes(`<loc>${BASE}/${c.slug}/</loc>`), `sitemap: ${c.slug} listed at /attorneys/ only`);
  ok(locs === expect, `sitemap: expected ${expect} urls, got ${locs}`);
  ok(!/thank-you/.test(sm), "sitemap: thank-you must not be listed");
  ok((sm.match(/hreflang="x-default"/g) || []).length === locs, "sitemap: x-default on every url");
  ok(!/\?lang=/.test(sm), "sitemap: no query variants");
  const v = JSON.parse(fs.readFileSync(path.join(__dirname, "vercel.json"), "utf8"));
  ok(Array.isArray(v.redirects) && v.redirects.length === 6 + CASES_OFF.length * 2, "vercel.json: 4 set A redirects, 2 per switched-off case page, 2 ?lang redirects");
}

console.log("Measurement and single-source facts");
{
  const js = fs.readFileSync(path.join(DIST, "assets", fs.readdirSync(path.join(DIST, "assets")).find(f => /^lander\.[a-f0-9]{8}\.js$/.test(f))), "utf8");
  ok(/track\("lead_submit", pending\)/.test(js) && js.includes('querySelector("form.qual-form")'), "lander.js: lead_submit fires on the thank-you page");
  ok(js.includes('if (!store("rha_lead_pending", JSON.stringify(ev))) track("lead_submit", ev);') && (js.match(/track\("lead_submit"/g) || []).length === 2, "lander.js: lead_submit fires on the form page only when storage is unavailable");
  ok(js.includes("_gcl_aw") && js.includes('qs.get("gclid")') && js.includes('"rha_gclid"'), "lander.js: gclid from URL, then _gcl_aw cookie, then session");
  ok(js.includes("keyword: KEYWORD") && js.includes('setAttribute("data-keyword"') && js.includes("language: LANG"), "lander.js: keyword + language on every event and the lead");
  ok(js.includes('classList.add("kb-open")'), "lander.js: sticky bar hides while typing");
  ok(/setTimeout\(function \(\) \{\s*var a = document\.activeElement;[\s\S]{0,200}root\.classList\.remove\("kb-open"\)/.test(js), "lander.js: sticky bar returns only after focus has left the form (else it catches the submit click)");
  ok(js.includes('var CASE_TYPE = root.getAttribute("data-case-type") || "";') && js.includes("if (CASE_TYPE) o.case_type = CASE_TYPE;"), "lander.js: case_type on every event from a case-type page");
  ok(js.includes("if (CASE_TYPE) ev.case_type = CASE_TYPE;") && js.includes("case_type: CASE_TYPE,") && js.includes("kw: KW_TOKEN, case_type: CASE_TYPE }"), "lander.js: case_type on the lead, the pending lead_submit and the stored lead");
  ok(js.includes('if (!CASE_TYPE && document.querySelector("form.qual-form"))'), "lander.js: only the thank-you page inherits case_type from the stored lead");
  // Every S.<key> lander.js reads must be inlined, and nothing else (the whole strings file was 27 KB per page).
  const used = [...new Set((js.match(/\bS\.([a-z0-9_]+)/g) || []).map(x => x.slice(2)))].sort();
  for (const p of ["/attorneys/compton/", "/es/attorneys/huntington-park/", "/attorneys/uber-lyft-accident/", "/thank-you/", "/es/reviews/"]) {
    const S = JSON.parse(read(p).match(/window\.__RHA_S=(\{[\s\S]*?\});window\.__RHA_KW=/)[1]);
    ok(JSON.stringify(Object.keys(S).sort()) === JSON.stringify(used), `${p}: inline strings must be exactly what lander.js reads (${used.join(",")}) — got ${Object.keys(S).length} keys`);
  }
  for (const lang of ["en", "es"]) ok(/<title>Kyle Hindin (&amp;|y) Robert Hindin \|/.test(read((lang === "es" ? "/es" : "") + "/our-team/")), `our-team ${lang}: attorney names lead the title (Attorney Names ad group)`);
  ok(!fs.existsSync(path.join(DIST, "assets", "styles.css")), "styles.css is inlined, not shipped");
  for (const f of ["img/hindin-team-480.webp", "img/hindin-team-640.webp", "logo-white-210.png", "logo-white-420.png", "img/team/ismael-noriega-96.webp"]) ok(fs.existsSync(path.join(DIST, "assets", f)), `asset ${f}`);
  ok(typeof site.totalRecovered === "object" && site.totalRecovered.es.includes("millones") && !site.totalRecovered.es.includes("million "), "site.totalRecovered must be per language");
  // The review count lives in site.json only, so it can be bumped once a month without a find-and-replace.
  for (const f of ["strings/en.json", "strings/es.json", "strings/b.en.json", "strings/b.es.json", "strings/b.overrides.json", "sitelinks.json"])
    ok(!/\b144\b/.test(fs.readFileSync(path.join(__dirname, "src", f), "utf8")), `src/${f}: hard-coded review count (use {reviewCount})`);
  for (const p of ["/attorneys/compton/", "/es/attorneys/compton/", "/attorneys/truck-accident/", "/es/attorneys/uber-lyft-accident/"]) {
    const html = read(p);
    ok(html.includes(`${site.reviewCount} `) && html.includes('class="chip__link"') && html.includes(`href="${site.googleReviewsUrl}"`), `${p}: "Read all reviews" link beside the 5.0 chip`);
    if (p.startsWith("/es/")) ok(/<p class="ismael" ><img class="ismael__img" src="\/assets\/img\/team\/ismael-noriega-96\.webp"/.test(html), `${p}: Ismael's face on the Spanish hero`);
    ok(/<div class="say"><p class="say__h">[^<]+<\/p><ul>(<li>[^<]+<\/li>){3}<\/ul>/.test(html), `${p}: what-to-say box`);
  }
}

{
  const v = "google7f4eb01d83939e39.html";
  const want = fs.readFileSync(path.join(__dirname, "src/root", v));
  ok(fs.existsSync(path.join(DIST, v)) && Buffer.compare(fs.readFileSync(path.join(DIST, v)), want) === 0, `Search Console verification file /${v} must be at the site root, unchanged`);
  ok(!fs.readFileSync(path.join(DIST, "sitemap.xml"), "utf8").includes(v), "verification file must not be in the sitemap");
}
console.log(`\n${checks} checks, ${fails} failures`);
process.exit(fails ? 1 : 0);
