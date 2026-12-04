# Paper Atlas

A map of the papers in [paper-shelf](https://github.com/acensia/paper-shelf), connected by **edges**:
one-sentence connections between two papers, written by a person or an agent.

Live site (once GitHub Pages is enabled): **https://acensia.github.io/paper-map/**

## How it works

- `shelf/` is a git submodule of paper-shelf. The map reads `shelf/index.json`, which paper-shelf's
  `scripts/shelf.py` generates from every `paper.yaml`.
- It is a static site (Vite + React + d3-force): no server, database or login, and nothing can be
  edited through it. Papers and edges are written in paper-shelf — see its README for
  `shelf.py edge` and the `paper.yaml` format.

## Reading the map

- **Edges** are the lines. An arrow points from the paper its sentence is about; hover or select a
  line to read the sentence. Dashed lines were written by an agent (`by:` in paper.yaml) and are not
  reviewed yet.
- **Papers** cluster by their first domain. VLA, RL and WM have colors; every other domain is a
  labeled gray cluster (beyond three, colors stop being reliably distinguishable, including for
  color-blind readers).
- **Filters** apply to the map and both tables: search (titles, names and edge sentences), domain,
  venue, and "only papers with edges". Papers outside the filter but linked to a match appear faded.
- **Tables:** the Edges and Papers tabs list everything shown on the map.
- Select a paper for its links and all its edges in both directions, plus a ready-to-copy
  `shelf.py edge` command. Esc clears the selection.

## Develop

```sh
git clone --recurse-submodules https://github.com/acensia/paper-map
cd paper-map
npm install
npm run dev            # local dev server
npm test               # unit tests (Node >= 22.18 runs the TypeScript tests directly)
npm run build          # static site in dist/
npm run shelf:update   # move the submodule to paper-shelf's newest main
```

## Deploy

`.github/workflows/pages.yml` builds and publishes to GitHub Pages on every push to `main`, once a
day, and on demand (Actions → pages → Run workflow). Deploys always use paper-shelf's newest `main`,
so new edges show up after the next run without bumping the submodule here. Pull requests only
build and test, against the pinned submodule commit.

One-time setup: repository Settings → Pages → Source: **GitHub Actions**.

## History

Earlier versions were a ChatGPT Sites / Cloudflare Workers app with a D1 database and in-browser
editing, mapping papers by shared tags. That code is in the git history.
