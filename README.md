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
| `stage6-enrichment.json` | 6 | German `meta_title`, `meta_description`, `meta_keywords`, `short_description` per configurable product |

The pipeline script only reads these files and checks every value before using
it. Values must be allowed options, material evidence must appear word for word
in the description, and SEO texts must stay within length limits. Anything that
fails a check is flagged for review, not applied. Changes that come from these
files carry rule ids starting with `ai-`.

If the input changes and a value is missing, the script writes the cleaned
input it needs to `data/generated/pending.json` and flags the product. The
missing answers are then added to the matching file, and the pipeline is run
again.
