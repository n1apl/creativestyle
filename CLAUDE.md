# CLAUDE.md

## Project
A single-page scrollytelling demo that takes a messy Magento product
data export and cleans + enriches it in 7 stages. Built as a job
application artifact for creativestyle (e-commerce agency, Magento).
The point is to SHOW a working data-cleaning + AI-enrichment tool,
not to describe one.

## Tech stack (fixed — do not swap)
- Astro + Tailwind CSS. Static build, deployed to GitHub Pages.
- Interactivity: ONE small vanilla-TypeScript island (the before/after
  toggle). No React, no UI framework.
- Scroll reveals: native IntersectionObserver. No heavy animation lib.
- Data pipeline script: TypeScript/Node (same language as the site).

## Hard rules
- Leanest possible. Zero JS shipped except the one interactive island.
- Mobile-first and fully responsive. Test narrow viewport, not just desktop.
- Static build only. NO live AI/API calls from the website. The AI
  enrichment runs ONCE locally in the pipeline script; its output is
  committed as static JSON that the site reads.
- GitHub Pages is a PROJECT page (served under /creativestyle/). Set
  `base` in astro.config accordingly, or assets break after deploy.
- Generative stages run OFFLINE via Claude Code itself, not via API calls.
  No API key, no .env. Their outputs are committed as static JSON that the
  site reads. The site never calls any LLM at runtime.

## Site content language
- All user-facing copy is GERMAN (their customers are DACH).
- Code, comments, commit messages, this file: English.

## Data pipeline (script, runs locally, writes JSON)
Input: data/input/magento_messy_input_100.csv (110 real Luma products
with injected realistic errors).
Run 7 stages IN ORDER. Principle: deterministic + cheap first, fuzzy +
AI last; never generate text from uncleaned data.
0. Profiling — report empties/inconsistencies per column. No changes.
1. Syntactic — trim whitespace, collapse double spaces, decode HTML
   entities (&amp; etc). [rules]
2. Format/type — price to plain decimal (strip €, "EUR", comma-decimal),
   weight to number+unit, product_online to boolean. [rules]
3. Value standardization — map color/size variants to a canonical
   vocabulary (blk/black -> Black; xs/x-small -> XS). Unmatched values
   go to the AI step. [rules + AI for leftovers]
4. Attribute extraction — pull color/size out of name/SKU ("...-XS-Black")
   into real fields [rules]; extract material from free-text description
   [AI].
5. Relationships + duplicates — group variants under configurable parent
   by SKU prefix; unify category paths and fuzzy-match typos
   ("Sweatshits" -> correct category) [AI]; drop exact duplicates [rule],
   flag conflicting duplicates for stage 7.
6. Enrichment — generate the empty meta_title, meta_description,
   meta_keywords, short_description from name + clean category +
   existing long description. [AI, on clean data only]
7. Validation + output — check required fields, allowed values, variant
   links; detect value-in-wrong-column (size in material) and fix;
   flag anything unresolved for human review.
Output: for EACH product write raw state, the change made at each stage,
and the final state, so the website can show the data getting cleaner
stage by stage. Write to src/data/results.json.

## Website structure (single page, scroller)
- Intro: where messy product data comes from, why it matters.
- One section per stage: explanation (source of the error, why this fix),
  shown with REAL rows from results.json before/after.
- One interactive island: toggle raw vs cleaned on a real product, with
  changed fields highlighted.
- Closing: a short, light personal profile (a few lines, with character).
- Memes allowed but sparing — punctuation, not the main act.

## Working style
- Small, meaningful commits: one per pipeline stage, one per site section.
  No single "initial commit" dump.
- Build a deployable walking skeleton FIRST (empty page live on Pages),
  so hosting/base-path is proven early, then fill in.