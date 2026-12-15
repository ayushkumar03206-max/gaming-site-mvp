# Approval requests

## #1 Deploy branch `adsense-readiness` to production (merge into main) — APPROVED & DEPLOYED 2026-12-11 (merge 33b9a8b; owner condition: AdSense code untouched, verified identical on all pages)
Changes: category guides, noindex for search + 3 single-game categories, new /updates/ page, expanded About. Risk: low (static pages, all tests + link check pass; reversible by revert). Expected: fewer thin indexed pages, visible curation.

## #6 Deploy mobile touch-target fixes (bugs #3–#6) — APPROVED & DEPLOYED 2026-12-12 (owner: "Haan, live karo"; commit e28272c; AdSense code and ads.txt verified unchanged on live site)

## #7 Deploy Guides section, 4 articles and the premium Chess board — APPROVED & DEPLOYED 2026-12-14 (owner: "Haan, live karo"; main fast-forwarded to 45e8540; live check: /guides/ and article pages 200, sitemap has 5 guide URLs, AdSense client and ads.txt unchanged on all checked pages)

## #8 Deploy boards 2–8, PNG share images, homepage dedupe, sitemap lastmod, audit draft — APPROVED & DEPLOYED 2026-12-14 (owner: "live karte hai"; main fast-forwarded to ca7adec; live check: 7 pages 200 with AdSense tag, ads.txt unchanged, og.png served, 38 sitemap URLs with lastmod)

## #9 Deploy two new guides, Bubble Shooter look, heading-order fix — APPROVED & DEPLOYED 2026-12-15 (owner: "Haan, live karo", twice: 3882f30, then c35323e; live check: 11 pages 200 with AdSense tag, ads.txt unchanged)
Changes since the last deploy (43c62eb): heading order and larger rights link (3882f30), Car Parking and Bubble Shooter guides, new Bubble Shooter drawing code. AdSense code and ads.txt unchanged. Risk: low; can be reverted.

## #2 Publish owner identity on About page — APPROVED & DEPLOYED 2026-12-15 (owner gave the text and said "Haan, live karo"; 40ef48e; name, email, Brand Banao services and 2 links live; never publish the phone number)
Proposal: one line, e.g. "Gridlight Arcade is made by Ayush Kumar (Brand Banao), India." Reason: AdSense/Google quality reviewers look for who is responsible for a site. Risk: personal name becomes public.

## #4 Replace personal Gmail on Contact/Privacy/Terms with a domain address — PENDING
e.g. contact@gridlightarcade.games via the domain registrar's free email forwarding. Reason: trust signal; keeps the personal address off the public site. Risk: none if forwarding is tested first. Needs owner: registrar login.

## #5 Confirm the EEA/UK consent message is published in AdSense — PENDING
AdSense → Privacy & messaging → European regulations message. The Privacy page already says it is used; if it is not published, that statement is false and personalised ads in the EEA/UK need it. Needs owner: AdSense login.

## #3 AdSense resubmission — NOT YET (after final audit)
