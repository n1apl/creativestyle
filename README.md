# creativestyle

Live: https://n1apl.github.io/creativestyle/

## What this is

A scrollytelling demo that takes a messy Magento product-data export and runs it
through a 7-stage cleaning and enrichment pipeline. The page walks through each
stage with real rows before and after, lets you toggle one product between raw
and cleaned, and offers both the raw input and the cleaned output as CSV
downloads. Built as part of an application to creativestyle. Site copy is German.

## The problem

Real Magento exports have attributes trapped in product names and SKUs
(`MH01-XS-Black`), inconsistent price, weight and boolean formats, empty or
missing SEO fields, and duplicate or conflicting rows. The basis here is
Magento's Luma sample data (men's hoodies and jackets: 16 configurable products
and their variants).

## The pipeline

`pipeline/run.ts` reads `data/input/magento_messy_input_100.csv` and writes
`src/data/results.json` with, for every row, the raw state, each change per
stage (with the rule that made it) and the final state. Ordering principle:
deterministic and cheap first, fuzzy and AI last; no text is generated from
uncleaned data.

0. **Profiling**: empties and inconsistent formats per column. No changes.
1. **Syntactic**: trim whitespace, collapse double spaces, decode HTML entities.
2. **Format/type**: price to decimal, weight to number + unit, `product_online` to boolean.
3. **Value standardization**: color/size variants to a canonical vocabulary (`blk` -> `Black`, `x-small` -> `XS`); leftovers via AI.
4. **Attribute extraction**: color/size from the SKU by rule; material from the description via AI, accepted only with a verbatim quote.
5. **Relationships + duplicates**: link variants to their configurable parent, unify category paths and match typos via AI, drop exact duplicates, flag conflicting ones.
6. **Enrichment**: German `meta_title`, `meta_description`, `meta_keywords`, `short_description` per parent via AI; variants inherit and get their own title.
7. **Validation**: required fields, allowed values, variant links, value-in-wrong-column fixes; anything unresolved is flagged for review.

Result on the current input: 116 rows -> 91 without findings, 22 flagged for
review, 3 exact duplicates dropped.

## Tech stack

- Astro (static build) + Tailwind CSS v4
- One vanilla-TypeScript island (the raw/cleaned toggle, ~350 bytes); no UI framework
- Native IntersectionObserver for scroll reveals
- Deployed to GitHub Pages by GitHub Actions (`.github/workflows/deploy.yml`) on push to `main`
- Pipeline: TypeScript on Node, no npm dependencies

## Honest scope (what's real, what's mocked)

**Input data.** The products, names, descriptions and SKUs are real Luma sample
data. The errors were injected on purpose: realistic, controlled defects such as
padded whitespace, HTML entities, mixed price/weight/boolean formats, attributes
only in the name or SKU, a size in the material column, German and misspelled
category paths, empty SEO fields, missing prices, and 6 added duplicate rows
(exact, conflicting, and one with a SKU typo).

**Generative stages.** These were run once, offline, by Claude Code, not via live
API calls. Their output is committed as static JSON in `data/generated/`, which
the pipeline reads and checks before applying anything. The site makes zero
LLM/API calls at runtime, and no API key is needed anywhere. Changes from these
files carry rule ids starting with `ai-`. If the input changes and an answer is
missing, the pipeline writes the open requests to `data/generated/pending.json`
and flags the product.

**Grounded enrichment.** The German meta fields and `short_description` are
based on the existing product descriptions; no product features were invented.
Each generated text lists the description passages it is based on, and stage 6
rejects the copy (and flags the product family) if any passage is not found
verbatim in the cleaned description. The check covers those passages, not every
German sentence; the passages make a human check quick. `meta_keywords` is
filled because Magento carries the field, though search engines ignore it.

**Output.** `magento_clean_output.csv` (built from `results.json`, downloadable
on the site) is a clean, validated intermediate plus a review queue: rows with
`pipeline_status=review` and a `review_reason` for a human (missing price,
material not named in the description, conflicting duplicates, SKU typo). It is
not a drop-in Magento import file. Turning it into one would require resolving
the review queue and mapping to the shop's import schema: adding
`attribute_set_code`, `product_websites` and `visibility`, moving color/size/
material into `additional_attributes`, and converting `parent_sku` into
Magento's native `configurable_variations` linkage on the parent rows.

## Run it locally

Requires Node 22.23.4 or later (see `engines`); the pipeline runs `.ts` files
directly, without a build step.

```sh
npm install
npm run dev        # http://localhost:4321/creativestyle/
npm run build      # static site in ./dist/
npm run preview    # serve the build locally
npm run pipeline   # re-run all stages: data/input -> src/data/results.json
npm run typecheck  # type-check the pipeline
```

## Built with

The site and the pipeline were built with Claude Code, which also produced the
committed generative outputs in `data/generated/`.
