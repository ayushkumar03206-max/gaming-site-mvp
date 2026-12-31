# Approval requests

## #1 Deploy branch `adsense-readiness` to production (merge into main) — APPROVED & DEPLOYED 2026-12-11 (merge 33b9a8b; owner condition: AdSense code untouched, verified identical on all pages)
Changes: category guides, noindex for search + 3 single-game categories, new /updates/ page, expanded About. Risk: low (static pages, all tests + link check pass; reversible by revert). Expected: fewer thin indexed pages, visible curation.

## #6 Deploy mobile touch-target fixes (bugs #3–#6) — APPROVED & DEPLOYED 2026-12-12 (owner: "Haan, live karo"; commit e28272c; AdSense code and ads.txt verified unchanged on live site)

## #7 Deploy Guides section, 4 articles and the premium Chess board — APPROVED & DEPLOYED 2026-12-14 (owner: "Haan, live karo"; main fast-forwarded to 45e8540; live check: /guides/ and article pages 200, sitemap has 5 guide URLs, AdSense client and ads.txt unchanged on all checked pages)

## #8 Deploy boards 2–8, PNG share images, homepage dedupe, sitemap lastmod, audit draft — APPROVED & DEPLOYED 2026-12-14 (owner: "live karte hai"; main fast-forwarded to ca7adec; live check: 7 pages 200 with AdSense tag, ads.txt unchanged, og.png served, 38 sitemap URLs with lastmod)

## #9 Deploy two new guides, Bubble Shooter look, heading-order fix — APPROVED & DEPLOYED 2026-12-15 (owner: "Haan, live karo", twice: 3882f30, then c35323e; live check: 11 pages 200 with AdSense tag, ads.txt unchanged)
Changes since the last deploy (43c62eb): heading order and larger rights link (3882f30), Car Parking and Bubble Shooter guides, new Bubble Shooter drawing code. AdSense code and ads.txt unchanged. Risk: low; can be reverted.

## #10 Deploy longer short pages, All games filter fix, Fruit Slice and Brick Breaker look — DEPLOYED 2026-12-16, together with the new covers (cb6e00d) (recorded 2026-12-17 from git: main was pushed at 09:50, 10:09 and 15:44 IST; the 2026-12-17 daily report says the owner approved with "Haan, live karo"; live check 2026-12-17: 40 sitemap pages 200 with AdSense tag and one h1, ads.txt unchanged)
Changes since the last deploy: longer category, Contact and Terms pages and a corrected Memory Match claim (441965a), All games filter fix (9921995), new Fruit Slice and Brick Breaker drawing code. AdSense code and ads.txt unchanged. Risk: low; can be reverted. Best as one deploy, because the recrawl wait before submitting starts again.

## #11 Deploy the new game looks (all 15 games, tower, covers) — APPROVED & DEPLOYED 2026-12-22 (owner: "Abhi live karo"; 0bfb84e; live check: 40/40 pages with the AdSense tag, ads.txt unchanged, 15/15 games start, 15/15 new covers)
Changes since the last deploy (cb6e00d): drawing code/CSS of the two games, their covers and share images, one Updates entry. AdSense code and ads.txt unchanged. Risk: low; can be reverted. Timing is the owner's choice: the last content deploy was 2026-12-16, so ~7 days of recrawl end on 2026-12-23. Recommendation: hold this until after the AdSense submission, because it only changes how two games look.
Added 2026-12-22: Car Parking look (drawing code only, cover, share image, one Updates entry) is now part of the same deploy. Same advice: hold until after the AdSense submission.
Also added 2026-12-22 (afternoon): Rush Arena look (drawing code only, cover, share image, one Updates entry).
Also added 2026-12-22 (evening): new tower and sticker style in all 15 games, all covers and share images, two Updates entries. This is a big visual change, so the recrawl wait starts again after it goes live.

## #2 Publish owner identity on About page — APPROVED & DEPLOYED 2026-12-15 (owner gave the text and said "Haan, live karo"; 40ef48e; name, email, Brand Banao services and 2 links live; never publish the phone number)
Proposal: one line, e.g. "Gridlight Arcade is made by Ayush Kumar (Brand Banao), India." Reason: AdSense/Google quality reviewers look for who is responsible for a site. Risk: personal name becomes public.

## #4 Replace personal Gmail on Contact/Privacy/Terms with a domain address — PENDING
e.g. contact@gridlightarcade.games via the domain registrar's free email forwarding. Reason: trust signal; keeps the personal address off the public site. Risk: none if forwarding is tested first. Needs owner: registrar login.

## #5 Confirm the EEA/UK consent message is published in AdSense — DONE (owner's AdSense report of 2026-12-25 in chat: message status Published, 19 Nov)
AdSense → Privacy & messaging → European regulations message. The Privacy page already says it is used; if it is not published, that statement is false and personalised ads in the EEA/UK need it. Needs owner: AdSense login.

## #3 AdSense resubmission — APPROVED by the owner 2026-12-30 for the morning of 2027-01-01 ("1 JAN KO SUBHA APPLY KAR DENA OK"); not submitted yet. Done by the one-time task gridlight-adsense-submit (09:30 IST); no other task may press it

## #12 Add Gummy Grid and rename 13 games — APPROVED & DEPLOYED 2026-12-22 (owner asked in chat for the new game and new names to be put live; 31beb6c; live check: 41/41 pages with the AdSense tag, ads.txt unchanged, 16/16 games start at phone size)

## #13 Deploy the Gummy Grid strategy guide and the corrected jelly tip — APPROVED & DEPLOYED 2026-12-25 (121fefc, see below)
Changes: one new guide page, one corrected tip, one Updates entry. No game code, AdSense code or ads.txt change. Risk: low; can be reverted. It is a small text change, so it can go live now without moving the suggested submission date (on or after 2026-12-29); the new page itself may not be crawled by then.

### #13 now covers more (2026-12-24) — APPROVED & DEPLOYED 2026-12-25
Deploying the branch would also put live: new page titles for the 16 games, one address per page in all site links, the longer Categories and Two Player pages, and a search page heading fix. The Google login code is in the repository but switched off: nothing of it is in the built site. Turning it on needs its own approval.
Timing: this changes titles and links on every page, so it is more than the small text change described on 2026-12-23. Recommended: deploy on 2026-12-24, so Google has up to 7 days before the 2026-12-31 deadline; otherwise wait until after the AdSense submission. Risk: low; can be reverted. Google may not have recrawled everything by the submission date.

## #14 Bigger games, search titles, one address per page, optional login (switched off) — APPROVED & DEPLOYED 2026-12-25
Owner approved in chat to put everything live with the login kept off. main = 121fefc. Live check: 42/42 pages with the AdSense tag, ads.txt unchanged, 16/16 games fill a phone screen, no links to index.html, 404 page OK, no trace of the login.

## #15 Switch on the optional Google login — APPROVED & DEPLOYED 2026-12-27 (8ece5d2; owner's real login test passed on the practice site; live check: 42/42 pages with the AdSense tag, ads.txt unchanged, login opens Google, 16/16 games start as a guest)
Needs the owner's real login test on the practice site first, then a separate yes. To switch on: data/account.json enabled = true.

## #17 Deploy the replay video fix (bug #13) - APPROVED & DEPLOYED 2026-12-26 (b33ef8a; live check: 42/42 pages with the AdSense tag, ads.txt unchanged, 16/16 games start and celebrate at phone size)
Changes: the shared replay recorder in games/_kit/gl-kit.js and one Updates entry. No game rule, page text, AdSense code or ads.txt change. Risk: low, but the file is used by all games; can be reverted. Recommendation: put it live after the AdSense submission, because it does not affect the review.

## #16 Deploy the master-audit fixes — APPROVED & DEPLOYED 2026-12-25 (66edbe7; live check: 42/42 pages with the AdSense tag, ads.txt unchanged)
Noodle Snek arena size, privacy details about shared videos, home page title, fuller search descriptions. No game or AdSense change.

## #18 Deploy the party effects in all 16 games — APPROVED & DEPLOYED 2026-12-26 (b33ef8a; live check: 42/42 pages with the AdSense tag, ads.txt unchanged, 16/16 games start and celebrate at phone size)
Owner asked for it in chat. Fireworks, confetti, win banner with a short stop, combo words and new synthesised sounds (no audio files, nothing downloaded). Changes games/_kit/gl-kit.js and every game's own moments; no game rule, page text (except one Updates entry), AdSense code or ads.txt change. Would go live together with #17.

## #19 Deploy: guests start from zero on every visit — WITHDRAWN by the owner 2026-12-27 (code reverted, never live; do not deploy or ask again)
Owner asked for it in chat. Scores, stars, levels, unfinished games and play counts of a guest last until the tab is closed (sessionStorage); settings stay; a logged-in player keeps everything. Login is still off, so for now this applies to every player. On the first visit after the deploy, progress stored by older versions is removed from the player's device and cannot be brought back. Page texts, privacy, terms and FAQ updated to match. No AdSense code or ads.txt change.

### #19 now covers more (2026-12-27) - WITHDRAWN 2026-12-27
Checked before the deploy and corrected: Wayblocker's chosen opponent and board size now really stay between visits (bug #18), and two sentences on the Puzzle and Categories pages that still promised saved progress (bug #19). The permanent removal of players' old progress on their first visit is unchanged.
Recommendation: deploy after the AdSense submission. It does not help the review, and it changes texts on many pages.

### Owner's rule for scores (2026-12-27)
Every device keeps its own scores, stars and levels; nobody sees another person's. Login stays optional; a player who logs in sees the same progress on all their devices. Checked on the live site: a device at level 4 and a brand-new device do not share anything (Mood Tiles, Gummy Grid; new device: only level 1 open). Bay Boss has no locked levels, so all 9 can be opened on any device, with empty stars.

## #20 Deploy the pre-audit fixes — APPROVED & DEPLOYED 2026-12-27 (9aa35ed; live check: 42/42 pages with the AdSense tag, 88 internal links OK, ads.txt unchanged, every page fine at phone and computer size, login opens Google)
Bug #21: Terms date, Privacy and Privacy settings wording after the login release, shorter guide titles, fuller descriptions. No game, AdSense code or ads.txt change. The rest of the change is tests only (bug #22).

## #21 Deploy the share video fix (bug #16, first part) — PENDING
Changes: the move-by-move video code in games/_kit/gl-kit.js. No game rule, page text, AdSense code or ads.txt change. Risk: low, but every game loads this file; can be reverted.
Recommendation: after the AdSense submission on 2027-01-01. It does not help the review.
