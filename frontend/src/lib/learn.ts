import raw from '../../../lib/learn.json';

export interface FigureMark {
  x: number;
  y: number;
  text: string;
}
export interface Figure {
  src: string;
  alt: string;
  caption?: string;
  marks?: FigureMark[];
}
export type CalculatorKind = 'slippage' | 'fees' | 'stake';
export interface Article {
  slug: string;
  title: string;
  summary: string;
  sections: [string, string][];
  figures?: Figure[];
  diagram?: string;
  live?: { href: string; label: string };
  calculator?: CalculatorKind;
  /** the long history guide, with its own photos, timeline and charts */
  history?: boolean;
  /** reading time, for a guide whose words are not all in its sections */
  minutes?: number;
}
export interface Category {
  category: string;
  slug: string;
  blurb: string;
  articles: Article[];
}

export const CATEGORIES = raw as unknown as Category[];
export const ALL: Article[] = CATEGORIES.flatMap((c) => c.articles);
export const CATEGORY_OF = new Map<string, Category>(CATEGORIES.flatMap((c) => c.articles.map((a) => [a.slug, c] as const)));

/** About 200 words a minute, never less than one. */
export function readingMinutes(article: Article): number {
  if (article.minutes) return article.minutes;
  const words = article.sections.reduce((n, [h, b]) => n + `${h} ${b}`.split(/\s+/).length, 0);
  return Math.max(1, Math.round(words / 200));
}

/** Guides matching a search, across every category. */
export function searchGuides(query: string): Article[] {
  const q = query.trim().toLowerCase();
  if (q === '') return [];
  return ALL.filter((a) => {
    const cat = CATEGORY_OF.get(a.slug)?.category ?? '';
    return `${a.title} ${a.summary} ${cat}`.toLowerCase().includes(q);
  });
}

/** The next guide in reading order, wrapping around at the end. */
export function nextArticle(slug: string): Article | null {
  if (ALL.length < 2) return null;
  const at = ALL.findIndex((a) => a.slug === slug);
  return at < 0 ? null : ALL[(at + 1) % ALL.length];
}

export const figureUrl = (src: string) => `${import.meta.env.BASE_URL}${src}`;
