import type { Paper } from './papers';
import type { ArxivMetadata } from './arxiv';
import type { Classification } from './paper-tagging';

// A late network response must not overwrite edits made while it was loading.
export function mergeAutofill(current: Paper, snapshot: Paper, paper: ArxivMetadata, classification: Classification | null): Paper {
  if (current.id !== snapshot.id || current.url !== snapshot.url) return current;
  return {
    ...current,
    title: current.title === snapshot.title ? paper.title : current.title,
    authors: current.authors === snapshot.authors ? paper.authors : current.authors,
    year: current.year === snapshot.year ? paper.year : current.year,
    url: paper.url,
    area: classification?.area && current.area === snapshot.area ? classification.area : current.area,
    tags: [...new Set([...current.tags.filter(Boolean), ...(classification?.tags.map(t => t.tag) || [])])].slice(0, 30),
  };
}
