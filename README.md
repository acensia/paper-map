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

The map uses canvas for edges and accessible HTML buttons for nodes. No third-party paper API is required. PDF parsing, DOI lookup, citation graphs, multiple users, and automatic taxonomy assignment are outside this first version.
