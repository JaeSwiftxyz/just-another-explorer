import { useEffect } from 'react';
import pages from '../../../lib/pages.json';

/** Each public page's title, description and questions, shared with the server so both always say the same. */
export const PAGES = pages as unknown as Record<keyof typeof pages, { title: string; description: string; heading: string; about: [string, string][] }>;
export type PagePath = keyof typeof pages;

export const usePage = (path: PagePath) => usePageMeta(PAGES[path].title, PAGES[path].description);

export function usePageMeta(title: string, description?: string): void {
  useEffect(() => {
    document.title = title;
    if (!description) return;
    let el = document.querySelector('meta[name="description"]');
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute('name', 'description');
      document.head.appendChild(el);
    }
    el.setAttribute('content', description);
  }, [title, description]);
}
