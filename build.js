#!/usr/bin/env node
/* Builds dist/ from src/. Zero dependencies.
 * Every page is rendered twice: English at /<path>/ and Spanish at /es/<path>/.
 * No runtime language swapping; hreflang en / es / x-default on every page.
 */
"use strict";
const fs = require("fs");
const crypto = require("crypto");
const path = require("path");

const ROOT = __dirname;
const SRC = path.join(ROOT, "src");
const argOut = (process.argv.find(a => a.startsWith("--out=")) || "").slice(6);
const OUT = path.resolve(ROOT, argOut || "dist");

const site = JSON.parse(fs.readFileSync(path.join(SRC, "site.json"), "utf8"));
const cities = JSON.parse(fs.readFileSync(path.join(SRC, "cities.json"), "utf8"));
const STR = {
  en: JSON.parse(fs.readFileSync(path.join(SRC, "strings/en.json"), "utf8")),
  es: JSON.parse(fs.readFileSync(path.join(SRC, "strings/es.json"), "utf8")),
};
const KW = JSON.parse(fs.readFileSync(path.join(SRC, "keywords.json"), "utf8"));
const REVIEWS = JSON.parse(fs.readFileSync(path.join(SRC, "reviews.json"), "utf8"));
const BOVR = JSON.parse(fs.readFileSync(path.join(SRC, "strings/b.overrides.json"), "utf8"));
const SITELINKS = JSON.parse(fs.readFileSync(path.join(SRC, "sitelinks.json"), "utf8"));
const LOCALPROOF = JSON.parse(fs.readFileSync(path.join(SRC, "localproof.json"), "utf8"));
/** Case-type pages. An entry with "off" is kept in the file but not built (see its note). */
const CASES = JSON.parse(fs.readFileSync(path.join(SRC, "cases.json"), "utf8")).cases.filter(k => !k.off);
const BSTR = {
  en: JSON.parse(fs.readFileSync(path.join(SRC, "strings/b.en.json"), "utf8")),
  es: JSON.parse(fs.readFileSync(path.join(SRC, "strings/b.es.json"), "utf8")),
};
delete KW._note;
const T = {
  thanks: fs.readFileSync(path.join(SRC, "thankyou.html"), "utf8"),
  hub: fs.readFileSync(path.join(SRC, "hub.html"), "utf8"),
  legal: fs.readFileSync(path.join(SRC, "legal.html"), "utf8"),
  variantB: fs.readFileSync(path.join(SRC, "variant-b.html"), "utf8"),
  sitelink: fs.readFileSync(path.join(SRC, "sitelink.html"), "utf8"),
};
const YEAR = String(new Date().getFullYear());
const prefix = (site.pathPrefix || "").replace(/\/$/, "");
const LANGS = ["en", "es"];
const RUNTIME_STRINGS = ["form_err_name", "form_err_phone", "form_err_send", "form_sending", "form_tcpa", "ty_q_err"];

// ---------- helpers ----------
function esc(v) { return String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function jsonForScript(o) { return JSON.stringify(o).replace(/<\//g, "<\\/").replace(/<!--/g, "<\\!--"); }
function absUrl(p) { return site.baseUrl.replace(/\/$/, "") + prefix + p; }
function langPath(lang, p) { return (lang === "es" ? "/es" : "") + p; }
/** Every city lander lives at /attorneys/<slug>/. The old /<slug>/ URLs (set A) 301 there (vercel.json). */
function cityPath(city) { return `/attorneys/${city.slug}/`; }
/** "$500 million" / "$500 millones": the figure is per language so Spanish copy never says "million". */
function totalRecovered(lang) { const t = site.totalRecovered; return t && typeof t === "object" ? t[lang] : (t || ""); }
/** Site-wide tokens. The review count lives once in site.json so it can be bumped without a find-and-replace. */
function siteTokens(v, lang) { return v.replace(/\{year\}/g, YEAR).replace(/\{totalRecovered\}/g, totalRecovered(lang)).replace(/\{reviewCount\}/g, site.reviewCount); }
function cityTokens(v, lang, city) { return siteTokens(v.replace(/\{City\}/g, city.name).replace(/\{serve\}/g, city["serve_" + lang] || "").replace(/\{local\}/g, city["local_" + lang] || ""), lang); }
/** A sitelink entry's strings for one language, tokens substituted. */
function slMeta(entry, lang) { return Object.fromEntries(Object.entries(entry[lang]).map(([k, v]) => [k, siteTokens(v, lang)])); }

function stringsFor(lang, city) {
  const out = {}, s = STR[lang];
  for (const k of Object.keys(s)) {
    if (typeof s[k] !== "string") continue;
    out[k] = cityTokens(s[k], lang, city);
  }
  return out;
}

/** Variant B strings: strings/<lang>.json with strings/b.<lang>.json merged over the top,
 *  then the city's overrides, then (case-type pages) the case entry's own strings. */
function stringsForB(lang, city, kase) {
  const base = stringsFor(lang, city), b = BSTR[lang];
  for (const k of Object.keys(b)) {
    if (k[0] === "_" || typeof b[k] !== "string") continue;
    base[k] = cityTokens(b[k], lang, city);
  }
  const o = (BOVR[city.slug] || {})[lang] || {};
  for (const k of Object.keys(o)) if (typeof o[k] === "string") base[k] = cityTokens(o[k], lang, city);
  if (kase) for (const [k, v] of Object.entries(kase[lang])) if (typeof v === "string") base[k] = cityTokens(v, lang, city);
  if (base.b_hero_tagline == null) base.b_hero_tagline = "";
  return base;
}

/** "2026-08" -> "August 2026". Review dates are shown in English because the quotes are. */
function reviewMonth(d) {
  const [y, m] = String(d).split("-");
  const M = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return m ? `${M[Number(m) - 1]} ${y}` : y;
}

/** Real Google reviews, rendered as review cards. Quotes are verbatim in English in both languages. */
function reviewCards() {
  return `<div class="revlist">` + REVIEWS.map(r => `
  <blockquote class="revcard" lang="en">
    <div class="revcard__head">
      <span class="revcard__av" aria-hidden="true">${esc(r.name[0])}</span>
      <div class="revcard__who">
        <cite>${esc(r.name)}</cite>
        <p class="revcard__meta"><span class="revcard__stars" aria-label="5 out of 5">★★★★★</span> Google${r.badge ? ` · ${esc(r.badge)}` : ""}${r.date ? ` · <time datetime="${esc(r.date)}">${esc(reviewMonth(r.date))}</time>` : ""}</p>
      </div>
    </div>
    <p class="revcard__q">${r.quote}</p>
  </blockquote>`).join("") + `\n</div>`;
}

/** Primary call-to-action: the phone call. Used in every hero, band and card. */
function callBtn(s, cls, label) {
  return `<a class="btn btn--call ${cls || ""}" href="tel:${site.phoneTel}" data-track="phone_click"><span class="btn__ico" aria-hidden="true">\u260E</span><span class="btn__lab">${label || s.cta_call}</span><span class="btn__num">${site.phoneDisplay}</span></a>`;
}

/** "What to say when you call": three bullets beside the first call button, to take the anxiety out of dialing. */
function sayBox(s) {
  return `<div class="say"><p class="say__h">${s.say_h}</p><ul><li>${s.say_1}</li><li>${s.say_2}</li><li>${s.say_3}</li></ul><p class="say__p">${s.say_p}</p></div>`;
}

/** City-specific local proof: crash hotspots, who took the report, nearest ERs, why it matters. Both sets, both languages. */
function localProof(city, lang, s) {
  const d = (LOCALPROOF[city.slug] || {})[lang];
  if (!d) throw new Error(`localproof.json: missing ${city.slug}/${lang}`);
  const li = [[s.lp_hot, d.hot], [s.lp_report, d.report], [s.lp_er, d.er], [s.lp_why, d.why]].map(([k, v]) => `<li><strong>${k}</strong> ${v}</li>`);
  for (const x of d.extra || []) li.push(`<li>${x}</li>`);
  return `<section class="localproof">
  <div class="wrap">
    <h2>${s.lp_h2}</h2>
    <ul class="localproof__list">${li.join("")}</ul>
  </div>
</section>`;
}

/** Spanish pages put Ismael's face next to the hero call button. */
function ismaelImg(lang) {
  return lang === "es" ? `<img class="ismael__img" src="${prefix}/assets/img/team/ismael-noriega-96.webp" alt="Ismael Noriega" width="48" height="48" decoding="async">` : "";
}

/** "Ask us about our rental car" H2 section, on every city lander in both sets. */
function rentalSection(s) {
  return `<section class="rental">
  <div class="wrap rental__in">
    <div>
      <h2>${s.rental_h2}</h2>
      <p>${s.rental_p}</p>
    </div>
    ${callBtn(s, "btn--big", s.rental_cta)}
  </div>
</section>`;
}

/** Full-width band whose only job is to get the phone ringing. */
function callBand(s, tone) {
  return `<section class="callband callband--${tone || "navy"}">
  <div class="wrap callband__in">
    <div><p class="callband__h">${s.band_h}</p><p class="callband__p">${s.band_p}</p></div>
    ${callBtn(s, "btn--big")}
  </div>
</section>`;
}

/** The lead-capture card, rendered wherever a page needs one. id must be unique per page. */
function formCard(s, page, id) {
  return `<div class="card form-card" id="${id}">
        <p class="form-card__h">${s.form_h2}</p>
        <p class="form-card__sub">${s.form_sub}</p>
        <p class="chip-row"><span class="chip">${s.form_chip}</span>${site.googleReviewsUrl ? ` <a class="chip__link" href="${site.googleReviewsUrl}" target="_blank" rel="noopener" data-track="reviews_click">${s.rev_link}</a>` : ""}</p>
        ${callBtn(s, "btn--wide btn--card")}
        <p class="form-card__or"><span>${s.form_or}</span></p>
        <form class="lead-form" data-clarity-mask="True" method="post" action="${page.formAction}" data-endpoint="${site.formEndpoint}" data-thankyou="${page.thankYouUrl}" novalidate>
          <input type="hidden" name="lang" value="${page.lang}">
          <input type="hidden" name="city" value="${page.name || ""}">
          <input type="hidden" name="city_slug" value="${page.slug || ""}">
          <input type="hidden" name="practice" value="car">${page.caseType ? `\n          <input type="hidden" name="case_type" value="${page.caseType}">` : ""}
          <input type="hidden" name="variant" value="${page.variant || "a"}">
          <input type="hidden" name="page" value="${page.canonical}">
          <input type="hidden" name="source" value="">
          <input type="hidden" name="kw" value="">
          <input type="hidden" name="keyword" value="">
          <input type="hidden" name="gclid" value="">
          <div class="hp" aria-hidden="true"><label>Website<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
          <label class="field"><span>${s.form_name}</span><input type="text" name="name" autocomplete="name" required minlength="2" placeholder="${esc(s.form_name_ph)}"></label>
          <label class="field"><span>${s.form_phone}</span><input type="tel" name="phone" autocomplete="tel" inputmode="tel" required placeholder="${esc(s.form_phone_ph)}"></label>
          <p class="form-err" role="alert" hidden></p>
          <p class="tcpa">${s.form_tcpa}</p>
          <button type="submit" class="btn btn--accent btn--wide">${s.form_submit}</button>
          <p class="form-note">${s.form_note}</p>
        </form>
        <p class="trust">${s.form_trust}</p>
      </div>`;
}

function render(tpl, ctx) {
  const html = tpl.replace(/\{\{([a-zA-Z0-9_.]+)\}\}/g, (m, key) => {
    let v = ctx;
    for (const p of key.split(".")) v = v == null ? undefined : v[p];
    if (v === undefined) throw new Error("Unresolved template token: " + key);
    return v;
  });
  // No runtime i18n: strip the swap hooks so the output is plain HTML.
  return html.replace(/ data-i18n(?:-attr)?="[^"]*"/g, "").replace(/ data-hide-empty/g, "");
}

function write(p, html) {
  const dir = path.join(OUT, p.replace(/^\//, ""));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), html);
}

function tags() {
  // One Google tag (site.googleTagId) routes to GA4 G-BBKS7FGRKP and Google Ads AW-18388471482.
  // Load it once and configure it once: configuring its destinations as well would double-send page_view.
  let head = "", body = "";
  head += `<link rel="preconnect" href="https://www.googletagmanager.com">`;
  if (site.callrailSwapUrl) head += `<link rel="preconnect" href="https://cdn.calltrk.com">`;
  if (site.formEndpoint) head += `<link rel="preconnect" href="${new URL(site.formEndpoint).origin}" crossorigin>`;
  if (site.clickceaseScriptUrl) head += `<link rel="dns-prefetch" href="https://ob.belvionetta.com">`;
  if (site.googleTagId) {
    const id = site.googleTagId;
    head += `<script async src="https://www.googletagmanager.com/gtag/js?id=${id}"></script>`;
    // Global Privacy Control is honored: ad personalization (remarketing) is switched off for visitors who send it.
    head += `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());if(navigator.globalPrivacyControl){gtag('set','allow_ad_personalization_signals',false);}gtag('config','${id}');</script>`;
  }
  if (site.clarityId) {
    // Session recording on paid landers is capped: a visit is sampled in (claritySampleRate) once and the decision
    // is kept for the rest of the tab session, so a sampled visitor is recorded on every page and an unsampled one on none.
    const rate = typeof site.claritySampleRate === "number" ? site.claritySampleRate : 1;
    head += `<script>(function(){var k="rha_clarity",v=null;try{v=sessionStorage.getItem(k)}catch(e){}if(v!=="1"&&v!=="0"){v=Math.random()<${rate}?"1":"0";try{sessionStorage.setItem(k,v)}catch(e){}}if(v!=="1")return;(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${site.clarityId}");})();</script>`;
  }
  if (site.gtmId) {
    head += `<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${site.gtmId}');</script>`;
    body += `<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${site.gtmId}" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>`;
  }
  if (site.callrailSwapUrl) body += `<script async src="${site.callrailSwapUrl}"></script>`;
  if (site.clickceaseScriptUrl) {
    body += `<script async src="${site.clickceaseScriptUrl}" class="ct_clicktrue"></script>`;
    if (site.clickceaseNoscriptUrl) body += `<noscript><iframe src="${site.clickceaseNoscriptUrl}" width="0" height="0" style="display:none"></iframe></noscript>`;
  }
  return { head, body };
}

/** hreflang triplet + canonical for a logical page path p (e.g. "/compton/"). x-default follows the city's default language. */
function alternates(p, xDefaultLang) {
  const en = absUrl(langPath("en", p)), es = absUrl(langPath("es", p));
  const xd = xDefaultLang === "es" ? es : en;
  return { en, es, xd, links: `<link rel="alternate" hreflang="en" href="${en}">\n<link rel="alternate" hreflang="es" href="${es}">\n<link rel="alternate" hreflang="x-default" href="${xd}">` };
}

/** Shared footer: contact, legal links, language alternate, city cross-links. */
function footer(lang, s, p) {
  const other = lang === "es" ? "en" : "es";
  // No link back to the hub (/): it is the PPC team's URL picker, not a page for visitors.
  const cityLinks = cities.map(c => `<a href="${prefix}${langPath(lang, cityPath(c))}">${esc(c.name)}</a>`).join(" · ");
  const ext = u => u ? u + (u.includes("?") ? "&" : "?") + "utm_source=lander&utm_medium=footer" : "";
  return `<footer class="ftr">
  <div class="wrap">
    <div class="ftr__grid">
      <div>
        <p class="ftr__firm">Robert Hindin &amp; Associates</p>
        <p>${s.footer_office}</p>
        <p>${s.footer_hours}</p>
        <p class="ftr__sms">${s.footer_sms}</p>
      </div>
      <div>
        <p class="ftr__h">${s.footer_legal_h}</p>
        <ul class="ftr__links">
          <li><a href="${prefix}${langPath(lang, "/privacy/")}">${s.footer_privacy}</a></li>
          <li><a href="${prefix}${langPath(lang, "/terms/")}">${s.footer_terms}</a></li>
          <li><a href="${prefix}${langPath(other, p)}" hreflang="${other}" lang="${other}">${s.footer_alt_lang}</a></li>
          ${site.corporateUrl ? `<li><a href="${ext(site.corporateUrl)}" target="_blank" rel="noopener" data-track="corporate_click">${s.footer_site}</a></li>` : ""}
          ${site.googleReviewsUrl ? `<li><a href="${site.googleReviewsUrl}" target="_blank" rel="noopener" data-track="reviews_click">${s.footer_reviews}</a></li>` : ""}
        </ul>
      </div>
    </div>
    <p class="ftr__cities"><strong>${s.footer_cities_h}:</strong> ${cityLinks}</p>
    <p>${s.footer_sol}</p>
    <p class="ftr__ad">${s.footer_ad}</p>
    <p class="ftr__copy">${s.footer_copy}</p>
  </div>
</footer>`;
}

function baseCtx(lang, city, p, xDefaultLang, resolver) {
  const s = (resolver || stringsFor)(lang, city);
  const alt = alternates(p, xDefaultLang);
  const g = tags();
  const other = lang === "es" ? "en" : "es";
  const page = {
    lang, other,
    path: prefix + langPath(lang, p),
    canonical: lang === "es" ? alt.es : alt.en,
    hreflang: alt.links,
    toggleHref: prefix + langPath(other, p),
    toggleLang: other,
    robots: site.index ? "index, follow" : "noindex, nofollow",
    footer: footer(lang, s, p),
    // lander.js needs only these strings; inlining the whole file put ~27 KB of unused JSON on every page.
    strJson: jsonForScript(Object.fromEntries(RUNTIME_STRINGS.filter(k => s[k] != null).map(k => [k, s[k]]))),
    kwJson: jsonForScript(Object.fromEntries(Object.entries(KW).map(([k, v]) => [k, v[lang]]))),
    thankYouUrl: prefix + langPath(lang, site.thankYouPath),
    formAction: site.formEndpoint || (prefix + langPath(lang, site.thankYouPath)),
    privacyHref: prefix + langPath(lang, "/privacy/"),
    termsHref: prefix + langPath(lang, "/terms/"),
    gtmHead: g.head, gtmBody: g.body,
  };
  const ctx = Object.assign({}, s, { page, site });
  for (const k of ["meta_desc", "meta_title", "hero_img_alt", "form_name_ph", "form_phone_ph", "lang_toggle_aria", "ty_q4_ph", "hub_desc"]) if (s[k] != null) ctx[k] = esc(s[k]);
  return { s, page, ctx };
}

function jsonld(city, s, page) {
  return jsonForScript({
    "@context": "https://schema.org",
    "@type": "LegalService",
    "@id": page.canonical + "#firm",
    name: site.firm,
    url: page.canonical,
    inLanguage: page.lang,
    telephone: site.phoneTel,
    priceRange: "Free consultation. No fee unless we recover.",
    image: absUrl("/assets/logo-white.png"),
    address: { "@type": "PostalAddress", streetAddress: site.office.street, addressLocality: site.office.city, addressRegion: site.office.state, postalCode: site.office.zip, addressCountry: "US" },
    areaServed: [{ "@type": "City", name: city.name }, { "@type": "AdministrativeArea", name: "Los Angeles County" }],
    openingHoursSpecification: [site.open24
      ? { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], opens: "00:00", closes: "23:59" }
      : { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], opens: "08:00", closes: "17:00" }],
    founder: { "@type": "Person", name: "Robert Hindin" },
    employee: [{ "@type": "Person", name: "Kyle Hindin", jobTitle: "Attorney" }],
    aggregateRating: { "@type": "AggregateRating", ratingValue: site.rating, reviewCount: site.reviewCount, bestRating: "5" },
    knowsLanguage: ["en", "es"],
    slogan: s.eyebrow,
  });
}

// ---------- pages ----------
const built = []; // { path, url, lang, kind, alt: {en, es} }

function buildThankYou(lang) {
  const la = cities.find(c => c.isDefault) || cities[cities.length - 1];
  const p = site.thankYouPath;
  const { page, ctx } = baseCtx(lang, la, p, "en");
  const link = u => u ? u + (u.includes("?") ? "&" : "?") + "utm_source=lander&utm_medium=thankyou&utm_campaign=city-landers" : "";
  page.corporateHref = link(site.corporateUrl);
  page.reviewsHref = site.googleReviewsUrl || "";
  page.reviewsHidden = site.googleReviewsUrl ? "" : "hidden";
  write(langPath(lang, p), render(T.thanks, ctx));
}

function buildThankYouB(lang) {
  const la = cities.find(c => c.isDefault) || cities[cities.length - 1];
  const p = "/attorneys/thank-you/";
  const { page, ctx } = baseCtx(lang, la, p, "en");
  const link = u => u ? u + (u.includes("?") ? "&" : "?") + "utm_source=lander&utm_medium=thankyou&utm_campaign=variant-b" : "";
  page.corporateHref = link(site.corporateUrl);
  page.reviewsHref = site.googleReviewsUrl || "";
  page.reviewsHidden = site.googleReviewsUrl ? "" : "hidden";
  write(langPath(lang, p), render(T.thanks, ctx));
}

function buildHub(lang) {
  const la = cities.find(c => c.isDefault) || cities[cities.length - 1];
  const { s, page, ctx } = baseCtx(lang, la, "/", "en");
  const card = (href, name, blurb, cls, en, es) => `      <li class="city-card${cls}">
        <h3><a href="${href}">${name}</a></h3>
        <p>${blurb}</p>
        <div class="city-card__links">${en}${es}</div>
      </li>`;
  const pair = (logical, esFirst) => {
    const en = `<a href="${prefix}${langPath("en", logical)}" hreflang="en" lang="en">${esc(s.hub_en)}</a>`;
    const es = `<a href="${prefix}${langPath("es", logical)}" hreflang="es" lang="es">${esc(s.hub_es)}</a>`;
    return esFirst ? es + en : en + es;
  };
  page.variantBCards = cities.map(c => card(prefix + langPath(lang, cityPath(c)), c.isDefault ? esc(s.hub_default) : esc(c.name), esc(c["serve_" + lang]),
    (c.isDefault ? " city-card--default" : "") + (c.defaultLang === "es" ? " city-card--es" : ""), ...[pair(cityPath(c), c.defaultLang === "es"), ""])).join("\n");
  page.caseCards = CASES.map(k => card(prefix + langPath(lang, `/attorneys/${k.slug}/`), k[lang].b_h1, esc(k[lang].b_hero_tagline), " city-card--case", ...[pair(`/attorneys/${k.slug}/`, false), ""])).join("\n");
  // The hub is the PPC team's URL picker: kept out of search and out of the sitemap, and no lander links to it.
  page.robots = "noindex, nofollow";
  page.sitelinkCards = SITELINKS.map(e => card(prefix + langPath(lang, `/${e.slug}/`), esc(slMeta(e, lang).h1), esc(slMeta(e, lang).desc), " city-card--sitelink", ...[pair(`/${e.slug}/`, false), ""])).join("\n");
  write(langPath(lang, "/"), render(T.hub, ctx));
  built.push({ path: page.path, url: page.canonical, lang, kind: "hub", noindex: true, alt: alternates("/", "en") });
}

function buildLegal(kind, lang) {
  const la = cities.find(c => c.isDefault) || cities[cities.length - 1];
  const p = `/${kind}/`;
  const { s, page, ctx } = baseCtx(lang, la, p, "en");
  page.title = s[`${kind}_title`];
  page.h1 = s[`${kind}_h1`];
  page.body = fs.readFileSync(path.join(SRC, "legal", `${kind}.${lang}.html`), "utf8").replace(/\{\{privacyHref\}\}/g, page.privacyHref);
  page.callBand = callBand(ctx, "navy");
  write(langPath(lang, p), render(T.legal, ctx));
  built.push({ path: page.path, url: page.canonical, lang, kind, alt: alternates(p, "en") });
}

/** A set B lander: one per city, plus the case-type pages (kase), which use Los Angeles as their city. */
function buildVariantB(city, lang, kase) {
  const p = kase ? `/attorneys/${kase.slug}/` : cityPath(city);
  const { page, ctx } = baseCtx(lang, city, p, city.defaultLang, (l, c) => stringsForB(l, c, kase));
  const s = ctx;
  page.caseType = kase ? kase.case_type : "";
  page.caseAttr = kase ? ` data-case-type="${kase.case_type}"` : "";
  page.caseSection = kase ? `<section class="b-extra b-caseintro">
  <div class="wrap">
    <h2>${kase[lang].h2}</h2>
    ${kase[lang].p.map((x, i) => `<p${i === 0 ? ' class="lead"' : ""}>${x}</p>`).join("\n    ")}
  </div>
</section>` : "";
  page.name = city.name;
  page.slug = city.slug;
  page.variant = "b";
  page.jsonld = jsonld(city, s, page);
  page.ismaelHidden = s.ismael ? "" : "hidden";
  page.thankYouUrl = prefix + langPath(lang, "/attorneys/thank-you/");
  const ovr = kase ? {} : (BOVR[city.slug] || {})[lang] || {};
  page.trustMore = (ovr.b_trust_more || []).map(x => `<li>${x}</li>`).join("");
  page.heroTagline = s.b_hero_tagline ? `<p class="hero__tagline">${s.b_hero_tagline}</p>` : "";
  page.extraSections = (ovr.b_sections || []).map((sec, i) => `<section class="b-extra${i % 2 ? " b-extra--alt" : ""}">
  <div class="wrap">
    <h2>${sec.h}</h2>
    ${sec.p.map(x => `<p${sec.p.indexOf(x) === 0 ? ' class="lead"' : ""}>${x}</p>`).join("\n    ")}
    ${sec.li ? `<ul class="checks b-extra__list">${sec.li.map(x => `<li>${x}</li>`).join("")}</ul>` : ""}
  </div>
</section>`).join("\n");
  if (ovr.areaServed) page.jsonld = page.jsonld.replace('{"@type":"AdministrativeArea"', ovr.areaServed.map(n => `{"@type":"City","name":"${n}"}`).join(",") + ',{"@type":"AdministrativeArea"');
  page.formCard = formCard(s, page, "lead");
  page.formCardBottom = formCard(s, page, "lead-bottom");
  page.callBand = callBand(s, "red");
  page.rentalSection = rentalSection(s);
  page.localProof = localProof(city, lang, s);
  page.sayBox = sayBox(s);
  page.ismaelImg = ismaelImg(lang);
  page.callBtn = callBtn(s, "btn--big");
  write(langPath(lang, p), render(T.variantB, ctx));
  built.push({ path: page.path, url: page.canonical, lang, kind: kase ? "case" : "variant-b", city: kase ? kase.slug : city.name, alt: alternates(p, city.defaultLang) });
}

function buildSitelink(entry, lang) {
  const la = cities.find(c => c.isDefault) || cities[cities.length - 1];
  const p = `/${entry.slug}/`;
  const { page, ctx } = baseCtx(lang, la, p, "en");
  const meta = slMeta(entry, lang);
  page.title = esc(meta.title);
  page.desc = esc(meta.desc);
  page.eyebrow = esc(meta.eyebrow);
  page.h1 = esc(meta.h1);
  page.slug = entry.slug;
  page.variant = "sitelink";
  page.sub = esc(meta.sub);
  page.ctaH = esc(meta.cta_h);
  page.ctaP = esc(meta.cta_p);
  page.ctaBtn = esc(meta.cta_btn);
  page.body = siteTokens(fs.readFileSync(path.join(SRC, "sitelinks", `${entry.slug}.${lang}.html`), "utf8").replace(/\{reviewCards\}/g, reviewCards()), lang);
  page.formCard = formCard(ctx, page, "lead");
  page.callBtn = callBtn(ctx, "btn--big", meta.cta_btn);
  page.callBtnMid = callBtn(ctx, "btn--big");
  page.midImg = entry.slug === "our-team" ? "" :
    `<div class="facerow facerow--cta"><img src="${prefix}/assets/img/team/kyle-hindin.webp" alt="Kyle Hindin" width="480" height="480" loading="lazy" decoding="async"><img src="${prefix}/assets/img/team/abigail-noriega.webp" alt="Abigail Noriega" width="480" height="480" loading="lazy" decoding="async"><img src="${prefix}/assets/img/team/ismael-noriega.webp" alt="Ismael Noriega" width="480" height="480" loading="lazy" decoding="async"></div>`;
  page.callBand = callBand(ctx, "red");
  page.related = SITELINKS.filter(o => o.slug !== entry.slug).map(o =>
    `<li><a href="${prefix}${langPath(lang, `/${o.slug}/`)}">${esc(slMeta(o, lang).h1)}</a></li>`).join("");
  page.jsonld = jsonld(la, ctx, page);
  write(langPath(lang, p), render(T.sitelink, ctx));
  built.push({ path: page.path, url: page.canonical, lang, kind: "sitelink", city: entry.slug, alt: alternates(p, "en") });
}

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const ent of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, ent.name), b = path.join(to, ent.name);
    if (ent.isDirectory()) copyDir(a, b); else fs.copyFileSync(a, b);
  }
}

/** Inline styles.css into every page (it is small, and a render-blocking request is the main LCP cost on a
 *  first paid visit), then content-hash lander.js and rewrite its references.
 *  Without the hash the long /assets/ cache header serves stale JS to returning visitors. */
function fingerprintAssets() {
  const cssFile = path.join(OUT, "assets", "styles.css");
  const css = fs.readFileSync(cssFile, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\n\s+/g, "\n").trim();
  if (/<\/style/i.test(css)) throw new Error("styles.css must not contain </style");
  fs.rmSync(cssFile);
  const cssLink = `<link rel="stylesheet" href="${prefix}/assets/styles.css">`;
  const map = {};
  for (const name of ["lander.js"]) {
    const file = path.join(OUT, "assets", name);
    const buf = fs.readFileSync(file);
    const hash = crypto.createHash("sha256").update(buf).digest("hex").slice(0, 8);
    const dot = name.lastIndexOf(".");
    const hashed = `${name.slice(0, dot)}.${hash}${name.slice(dot)}`;
    fs.renameSync(file, path.join(OUT, "assets", hashed));
    map[`/assets/${name}`] = `/assets/${hashed}`;
  }
  const walk = dir => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(p);
      else if (ent.name.endsWith(".html")) {
        let html = fs.readFileSync(p, "utf8"), changed = false;
        if (html.includes(cssLink)) { html = html.split(cssLink).join(`<style>${css}</style>`); changed = true; }
        for (const [from, to] of Object.entries(map)) if (html.includes(from)) { html = html.split(from).join(to); changed = true; }
        if (changed) fs.writeFileSync(p, html);
      }
    }
  };
  walk(OUT);
  console.log(`inlined styles.css (${css.length} bytes); fingerprinted:`, Object.values(map).map(v => v.replace("/assets/", "")).join(", "));
}

function main() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  for (const lang of LANGS) {
    buildHub(lang);
    for (const c of cities) buildVariantB(c, lang);
    for (const k of CASES) buildVariantB(cities.find(c => c.isDefault), lang, k);
    for (const e of SITELINKS) buildSitelink(e, lang);
    buildThankYouB(lang);
    buildThankYou(lang);
    buildLegal("privacy", lang);
    buildLegal("terms", lang);
  }
  copyDir(path.join(SRC, "assets"), path.join(OUT, "assets"));
  // Files that must sit at the site root byte-for-byte (search engine verification).
  for (const f of fs.readdirSync(path.join(SRC, "root"))) fs.copyFileSync(path.join(SRC, "root", f), path.join(OUT, f));
  fingerprintAssets();
  fs.writeFileSync(path.join(OUT, "robots.txt"), `User-agent: *\n${site.index ? "Allow" : "Disallow"}: /\nDisallow: ${prefix}${site.thankYouPath}\nDisallow: ${prefix}/es${site.thankYouPath}\nSitemap: ${absUrl("/sitemap.xml")}\n`);
  const sm = built.filter(b => !b.noindex).map(b => `  <url>\n    <loc>${b.url}</loc>\n    <xhtml:link rel="alternate" hreflang="en" href="${b.alt.en}"/>\n    <xhtml:link rel="alternate" hreflang="es" href="${b.alt.es}"/>\n    <xhtml:link rel="alternate" hreflang="x-default" href="${b.alt.xd}"/>\n  </url>`).join("\n");
  fs.writeFileSync(path.join(OUT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${sm}\n</urlset>\n`);
  fs.writeFileSync(path.join(OUT, "pages.json"), JSON.stringify(built.map(b => ({ path: b.path, url: b.url, lang: b.lang, kind: b.kind, city: b.city })), null, 2));
  for (const b of built) console.log(`${b.lang.toUpperCase()}  ${b.path.padEnd(22)} ${b.city || b.kind}`);
  console.log(`\nBuilt ${built.filter(b => !b.noindex).length} indexable pages + hub + 4 thank-you -> ${path.relative(ROOT, OUT) || "."}/`);
}
main();
