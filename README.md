# Paper Atlas

A personal research library that maps papers by shared feature tags. Built with React, vinext, and Cloudflare D1.

## Run

```sh
npm install
npm run dev
```

The development server prints its local URL. D1 runs locally through the Cloudflare Vite plugin; saved papers persist in the local `.wrangler` directory. Hosted deployment uses the Sites D1 database. This version is a single-owner library; deploy with private access.

## Workflow

- The empty library opens a clearly labeled fictional example map. Examples are never saved automatically.
- Add papers with title, authors, year, research area, reading status, URL, custom tags, and notes.
- Research areas determine node colors and initial grouping. Tags determine edges; the connection threshold sets the minimum shared tags. Connections do not imply citation or scientific similarity beyond your annotations.
- Search title, authors, tags, and notes. Multiple tag filters use AND semantics.
- Select a node or list row to inspect its notes and shared tags with connected papers. Drag the map to pan; use controls to zoom or reset.
- Edit or delete papers; export a JSON backup. Import uses the same format and merges by ID. Maximum 500 papers per import.

Suggested tag dimensions: representation (`geometric`, `3D representation`), capability (`reasoning`, `memory`, `planning`), conditioning (`language-conditioned`), and output (`action generation`, `video prediction`). These are editable annotations, not a claim that the taxonomy is complete.

## arXiv autofill and AI tags

In **Add paper**, paste an arXiv abstract, PDF, or HTML URL and click **Autofill from arXiv**. The app fetches the title, full author list, original submission year, and abstract from arXiv. Versioned and legacy URLs are supported. Imported fields remain editable and nothing is saved until **Save paper**.

AI tagging is optional. Copy `.dev.vars.example` to `.dev.vars`, set `OPENAI_API_KEY` there, and restart `npm run dev`. `OPENAI_MODEL` defaults to `gpt-4.1-mini`. The key remains on the server; never commit `.dev.vars`. For a hosted version, configure these same values through Sites runtime settings.

The AI receives only the title, abstract, and tag vocabulary, using the [OpenAI Responses API with structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs). It suggests a research area and feature tags, with exact evidence excerpts you can inspect. Suggestions are based on the abstract, not the full paper; review them before saving. Unsupported evidence is discarded. Missing credentials or AI errors still allow metadata import and manual tagging. Existing notes, reading status, and edits made during a request are preserved.

The metadata source is the [arXiv API](https://info.arxiv.org/help/api/user-manual.html). Metadata is cached briefly; requests for different papers are spaced at least three seconds apart per running server instance.

## Data format

```json
[{
  "id": "my-paper-1",
  "title": "Paper title",
  "authors": "Author names",
  "year": 2025,
  "area": "VLA",
  "tags": ["geometric", "planning"],
  "status": "Read",
  "url": "https://example.org/paper",
  "notes": "Key insight and limitations"
}]
```

Areas: `VLA`, `World model`, `Embodied AI`. Statuses: `Read`, `Reading`, `To read`. URL may be empty. Import validates fields before saving atomically. Save errors retain the editor contents.

## Validation

```sh
npm run build
npm run lint
npm run db:generate
```

The map uses canvas for edges and accessible HTML buttons for nodes. Manual entry works without external APIs. PDF full-text parsing, DOI lookup, citation graphs, and multiple users are outside this version.
