# Google Ads changes, 8 Dec 2026

For the PPC team. These are the Ads-side items (§5) from the 8 Dec lander handoff. The lander work they depend on is live once this branch is deployed.

## What changed on the landers

- **Set A is retired.** Every `/<city>/` URL now returns a **301** to `/attorneys/<city>/`, and every `/es/<city>/` URL to `/es/attorneys/<city>/`. The query string passes through unchanged (`gclid`, `gbraid`, `wbraid`, UTM, `kw`), so tracking survives the redirect. `?lang=es` on an old English URL goes straight to the Spanish set B page in one hop.
- **New case-type pages**, English and Spanish:
  - `/attorneys/truck-accident/` (H1 "Los Angeles Truck Accident Lawyers")
  - `/attorneys/uber-lyft-accident/` (H1 "Los Angeles Uber & Lyft Accident Lawyers")
  - `/attorneys/hit-and-run/` (H1 "Los Angeles Hit and Run Accident Lawyers")
  - Each event and lead from these pages carries `case_type` = `truck`, `rideshare` or `hit_and_run`.
- **New city pages**, English and Spanish: `/attorneys/santa-clarita/`, `/attorneys/santa-monica/`, `/attorneys/burbank/`, `/attorneys/encino/`, `/attorneys/sherman-oaks/`, `/attorneys/beverly-hills/`, `/attorneys/whittier/`, `/attorneys/diamond-bar/` (Spanish at `/es/attorneys/<slug>/`).
- **"Free consultation" everywhere.** The English call button reads "Call now — free consultation". Set B titles read "{City} Car Accident Lawyer | Free Consultation 24/7 | Robert Hindin & Associates". Ad copy that says "Free Case Review" still matches, but "Free Consultation" now matches the page word for word.
- **The hub (`results.rhapilaw.com/`) is now `noindex, nofollow`** and no lander links to it. It still works as the URL picker. Do not use it as a final URL.

## Changes to make in the account

| When | Change |
|---|---|
| Now | **Van Nuys ad group:** change final URLs from `/van-nuys/` to `https://results.rhapilaw.com/attorneys/van-nuys/`. The old URL still works through the 301, but Google scores the page it lands on and the redirect splits history. |
| Now | **Any other final URL on a set A page** (`/<city>/` or `/es/<city>/`, including the Spanish branded campaign's `/es/los-angeles/` from the 14 Oct file): point it at the `/attorneys/` equivalent. |
| Now | **Move the generic keywords out of Van Nuys** ("car accident lawyers", "car accident lawyer", "car accident lawyer los angeles") into the Core (Los Angeles) group, which lands on `/attorneys/los-angeles/`. |
| Now | **The ad still pointing at** `rhapilaw.com/personal-injury-attorneys-in-los-angeles/car-accident-lawyers-in-los-angeles/`: change its final URL to `https://results.rhapilaw.com/attorneys/los-angeles/`. |
| Now | **New ad groups for the case-type pages:** Truck → `/attorneys/truck-accident/` (move [truck accident lawyer los angeles] here); Rideshare → `/attorneys/uber-lyft-accident/` (uber attorney los angeles, uber lawyer); Hit and Run → `/attorneys/hit-and-run/` (move "hit and run lawyer" here). This depends on the firm's answer to the handoff's open question 1: if they won't take these cases at the same priority, add the terms as negatives instead and leave the pages unlinked. |
| Now | **City ad groups** for the eight new cities, each pointing at its own `/attorneys/<slug>/` page. |
| Optional | **Conversion reporting:** add `case_type` as a GA4 custom dimension (event scope) to split leads and calls from the three case pages. |

## Measuring (handoff §6)

Record before and 14 days after deploy: PageSpeed Insights mobile (LCP < 2.5 s, INP < 200 ms, CLS < 0.1) for `/attorneys/los-angeles/`, `/attorneys/van-nuys/` and `/es/attorneys/los-angeles/`; Quality Score and its three components for the five keywords in handoff §1; the landing page report by URL; and GA4 engagement rate plus `lead_submit` and `phone_click` rate by landing page. The before numbers we could take from the build environment are in the repo README ("Lander handoff, 8 Dec 2026"). Quality Score moves slowly at this click volume, so expect two to four weeks.
