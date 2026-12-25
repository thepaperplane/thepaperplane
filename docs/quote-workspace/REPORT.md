# Quote workspace — review report

Branch `claude/quote-workspace-review`, from `main` at the PR #20 merge (18b6f43). **Not merged, deployed or pushed to production. No migration. The live Supabase project was not touched. No message was sent.**

## 1. Audit (what the code actually does today)

- **/get-quote** (`app/api/quotes/request`) saves a `pending_review` estimate; nothing is sent. Screening is advice only. The team approves from `/admin/quotes`.
- **Lifecycle:** `draft → pending_review → sent → viewed → final_requested → (final) sent → viewed → accepted` (+ declined / expired / void). `kind` is `indicative` (starting prices) or `final`. The link is `/q/<token>`; the token is the credential, `noindex`/`no-store`.
- **Money:** one place, `quotes.items` + `discount`, totalled by `computeTotals`. **There is no GST calculation and no AMC formula in the repo.** GST is a settings text (`taxNote`); AMC is simply the Care Plan lines (recurring, yearly). Both are preserved as they are. I did not invent either.
- **Terms in the code:** the tax note, validity date, government pass-through fees. There was no payment-schedule or milestone structure; those are new and optional, and only what the team enters is printed.
- **Timeline:** `quote_events`. Unchanged; the workspace adds `proposal_saved` and `pdf_downloaded` events.
- **Schema:** read from `supabase/migrations` and `lib/supabase` types in this repo. I did **not** inspect production in this task. This work needs **no schema change**: the proposal is stored in the existing `quotes.answers` jsonb under `_proposal` (schema version 1).
- **Revisions:** `quotes.revision` exists; the proposal adds its own `history` (who, when, what; last 50).

## 2. What was built

| Area | Where |
|---|---|
| Versioned proposal model, defaults, validation, reconciliation | `lib/quotes/proposal.ts` |
| One block list for the A4 document | `lib/quotes/document.ts` |
| Real A4 PDF (pdfkit, selectable text, ₹, page x of y, repeated headers, two blank signature boxes) | `lib/quotes/pdf.ts`, `fonts/` |
| Client Download PDF (same gating as the page, rate-limited, not counted as a view); admin PDF | `app/api/quotes/[token]/pdf`, `app/api/admin/quotes/[id]/pdf` |
| Web proposal + A4 HTML view, switchable from the same record | `components/quote/proposal-*.tsx`, `app/q/[token]/page.tsx` |
| Stepwise workspace (client → scope → price/AMC/milestones → review), live preview, validation, save/reopen, local recovery, locked when accepted | `components/admin/workspace/*`, `app/admin/quotes/new`, `[id]/workspace` |
| Save action (same engine functions; never sends) | `app/admin/_actions/workspace.ts`, `lib/quotes/workspace-schema.ts` |
| Shared pure line builder (preview = what is saved) | `lib/quotes/items.ts`, `combo.ts` |

The classic builder is kept at `/admin/quotes/new/classic` and `/admin/quotes/[id]/edit`.

**Launch, Search Visibility & Handover** (defaults v`2026.12`, frozen per version) is added to every *new* quote containing landing / booking / store / custom website development, and is fully editable on that quote. A quote keeps its own copy, so changing the defaults later changes nothing already made. Care plans, domains and Business Profile alone do not trigger it. Old quotes get nothing; opening one in the workspace adds nothing; a blank proposal is never written to an old quote. Rankings and indexing are explicitly not guaranteed; Search Console, GBP and GA4 are stated as client-owned and client-authorised.

## 3. Verification (actual results)

- **Unit/PDF tests:** `node --conditions=react-server --import tsx --test scripts/qa/unit.test.mts` → **17/17**. Covers launch trigger and wording, frozen defaults, legacy untouched, totals equal `computeTotals`/`statement` for 8 fixtures, payment stages reconcile exactly (rounding), automated = "from" everywhere, AMC/third-party separation, care-plan token, validation, A4 block order, blank signatures, and real PDFs (A4 size, selectable text, ₹ totals, every page numbered, no blank page, signature boxes on the last page, headers repeated on a 12-page quote).
- **Browser:** `scripts/qa/browser.mjs` against a production build → **97/97** at 360/390/768/1024/1440: no horizontal scroll, editing a price updates totals and preview, payment ≠ 100% is flagged, email validation, keyboard (Alt+←/→, Enter, Ctrl+S), new-website vs non-website vs legacy vs accepted (locked), print hides chrome, axe (serious/critical = 0) on the workspace and both client views.
- **Old quotes unchanged:** `scripts/qa/legacy-compare.mjs` renders three old-style quotes (final, automated, accepted) on `main` and on this branch: **markup and text identical**.
- **Bugs this found and fixed:** wide tables stretched the client page on phones (fixed with `contain: inline-size`); low-contrast grey on the A4 view; a mislabelled mobile button; the "Add Launch section" button wrongly said "Restore" on non-website quotes.
- `tsc` clean; production `next build` passes; eslint clean for changed code (the only error is the generated `next-env.d.ts`, present before).
- Sample PDFs: `docs/quote-workspace/samples/` (new website final 5 pp, automated 5, non-website 4, legacy 3, long 12, accepted 5). Screenshots: `docs/quote-workspace/screens/` (workspace at all five widths and steps, client web/A4, before/after for old quotes, `browser-results.json`).

## 4. Figma — blocked

A Figma file was created (<https://www.figma.com/design/G4OW65BLZ9oGiAzrxlvoBs>, "Paper Plane — Quote Workspace (review)") but **it is empty**. The account has a View seat on the Starter plan and every write was refused with "tool call limit". Retried at the end: same. **No design was made in Figma.** Instead: `docs/quote-workspace/design/prototype.html` is an editable local prototype (tokens, type, desktop/mobile workspace, A4 first page). I did not upgrade the plan.

## 5. Gaps and decisions for Vikkash

1. **Letterhead is unapproved.** The logo is the site's mark and the address/contact come from `SITE`; I could not verify an official stationery. Admin copies say "preview · letterhead pending brand approval". Set `LETTERHEAD_APPROVED = true` in `lib/quotes/pdf.ts` once approved.
2. **Not tested against the real database, auth or email.** The save action, admin PDF route and the approval/send flows are type-checked and share engine code, but weren't run end to end. The QA pages stub saving (validation only). Please click through one quote in a **non-production** Supabase before release.
3. **Two renderers.** The PDF (pdfkit) and the on-screen A4 view share one block list and one model, but pagination of the screen/print view is the browser's; only the PDF is guaranteed paginated.
4. **PDF is not a tagged (accessible) PDF**; text is selectable. Scanned-signature or e-sign is out of scope: the document never claims to be signed.
5. No GST/AMC engine exists; if you want computed GST or an AMC formula, that is a new, separate decision.
6. Contract wording: only the existing tax note, validity and government-fee note are printed as terms. Nothing was invented. Please have the Launch section wording reviewed (especially the regulated-profession and privacy lines) before it goes live.
7. Editing an old quote in the workspace saves the proposal only if you add something to it; its prices, tax note and terms stay as they were.

## 6. Review locally

```bash
npm ci && npm run build
QUOTE_QA=1 npx next start -p 3100
# /qa/workspace/blank  /qa/workspace/newWebsiteFinal  /qa/client/newWebsiteFinal?style=a4  /qa/pdf/long
```
`/qa/*` is a 404 unless `QUOTE_QA=1`, and always 404 when `VERCEL_ENV=production`.
