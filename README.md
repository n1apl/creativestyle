# creativestyle

Scrollytelling demo: cleaning and enriching a messy Magento product export in 7 stages.

Live: https://n1apl.github.io/creativestyle/

```sh
npm install
npm run dev     # localhost:4321/creativestyle/
npm run build   # static build to ./dist/
```

Pushes to `main` are built and deployed to GitHub Pages by `.github/workflows/deploy.yml`.

## Data pipeline

```sh
npm run pipeline   # data/input/*.csv -> src/data/results.json
```

The stages run in order: rules first, generative work last, and nothing is
generated from uncleaned data. For every product, `results.json` records the
raw row, each change per stage (with the rule that made it) and the final state.

### Generative parts: created once, offline, by Claude Code

No stage calls an LLM API, and the website never calls one at runtime. There is
no API key. The generative results were **created once, offline, by Claude Code**
and committed as static data in `data/generated/`:

| File | Stage | Content |
|---|---|---|
| `stage3-values.json` | 3 | Size/color spellings no rule knows (`Small` -> `S`) |
| `stage4-material.json` | 4 | Material named in each description, with the quoted source text |
| `stage5-categories.json` | 5 | German paths and typos (`Sweatshits`) matched to the category tree |
| `stage6-enrichment.json` | 6 | German `meta_title`, `meta_description`, `meta_keywords`, `short_description` per configurable product, with the description passages each text is based on |

The pipeline script only reads these files and checks every value before using
it. Values must be allowed options, material evidence and copy sources must
appear word for word in the description, and SEO texts must stay within length
limits. Anything that fails a check is flagged for review, not applied. Changes that come from these
files carry rule ids starting with `ai-`.

### Enrichment is grounded in the existing description

The generated copy is based on each product's existing description and invents
no product features. If the description does not say "waterproof", neither does
the meta text. Material and brand names come only from the description too.

This is checked, not just promised: every text in `stage6-enrichment.json` lists
the passages of the description it is based on, and stage 6 rejects the copy if
a passage is missing or does not occur verbatim in the cleaned description. The
whole product family is then flagged for review instead of published. The check
covers the source passages, not every German sentence; the passages make it a
matter of seconds for a person to confirm that a text says nothing beyond them.

Copy is written once per configurable product. Variants inherit the parent's
meta description and short description unchanged, its keywords plus their own
color, and get their own title with color and size. In Magento, variants of a configurable product are usually "Not
Visible Individually", so search engines only see the parent page.

`meta_keywords` is filled because Magento carries the field, although search
engines have ignored it for years (Google since 2009).

### Output: a validated intermediate, not a Magento import file

The site offers the cleaned catalog as `magento_clean_output.csv`, generated
from `results.json` at build time. It is a cleaned, validated intermediate plus
a review queue (`pipeline_status`, `review_reason`), not a finished Magento
import file. Two steps remain before Magento's importer would accept it:
resolving the flagged rows, and mapping to the shop's import schema
(`attribute_set_code`, `product_websites`, `visibility`,
`additional_attributes` for color/size/material, `configurable_variations`
built from `parent_sku`). Those values depend on the shop, not on the data.

If the input changes and a value is missing, the script writes the cleaned
input it needs to `data/generated/pending.json` and flags the product. The
missing answers are then added to the matching file, and the pipeline is run
again.
