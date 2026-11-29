import content from '../data/guides.json';
import catalog from '../data/guide-catalog.json';
export const guideArticles = content.articles;
export const guideCategories = catalog.categories;
export const guideCatalog = catalog.articles;
export const guideSources = content.sources;
export const guideErrorCodes = content.codes;
export const guideBySlug = (slug: string) => guideArticles.find(guide => guide.slug === slug);
export const categoryFor = (id: string) => guideCategories.find(category => category.id === id)!;
export const guidePageUrl = (page: number) => page <= 1 ? '/guides/' : `/guides/page/${page}/`;
export const guidePageSize = 6;
export function readingMinutes(guide: (typeof guideArticles)[number]) {
  const text = [guide.answer, ...guide.sections.map(section => section.body), ...guide.faq.map(item => item.answer)].join(' ').replace(/<[^>]+>/g, ' ');
  return Math.max(1, Math.ceil(text.split(/\s+/).filter(Boolean).length / 200));
}
