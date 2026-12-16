/**
 * The local data behind the starter site (docs/editor/starter.json, docs/editor/starter.md) and the helpers its
 * pages are built with. Every picture is a subject scene (theme/pictureSubjects.ts) with a seed fixed by its id.
 */
import starterJson from '../../../../docs/editor/starter.json';
import { pictureFor, pictureSrc, type SubjectScene } from '../theme/pictures';
import type { DocBlock, EditorDoc, SectionTone } from './doc';
import type { SocialLink } from './footerSocial';

/** The starter's footer: the info text, Help links and copyright line, and its branding (footerBrand.ts). */
export interface StarterFooter {
  text: string;
  help: { page: string; label?: string }[];
  note: string;
  mark: boolean;
  tagline: string;
  social: SocialLink[];
}

export interface Product {
  id: string;
  name: string;
  price: string;
  size: string;
  scene: SubjectScene;
  notes: string[];
  about: string;
}

export interface Gear {
  id: string;
  name: string;
  price: string;
  scene: SubjectScene;
  about: string;
}

export interface Method {
  id: string;
  name: string;
  scene: SubjectScene;
  ratio: string;
  steps: string[];
}

export interface StarterData {
  site: { name: string; footer: StarterFooter; theme: string };
  products: Product[];
  club: { plan: string; price: string; period: string; features: string[] };
  featured: { product: string; grinds: string[]; buy: string[]; details: string[]; rating: string; reviews: string; quotes: { text: string; cite: string }[] };
  gifts: { cards: { amount: string; note: string; features: string[] }[]; gear: Gear[] };
  faq: { group: string; items: { q: string; a: string }[] }[];
  shipping: { rates: string[]; returns: string[] };
  guide: Method[];
}

export const DATA = starterJson as StarterData;

export function picture(id: string, scene: SubjectScene, alt: string, aspect: [number, number], beside?: boolean): DocBlock {
  const block: DocBlock = { id, kind: 'image', src: pictureSrc(scene, pictureFor(`fernwood-${id}`).seed), alt, aspect };
  return beside ? { ...block, beside } : block;
}

export function page(id: string, title: string, blocks: DocBlock[], tones?: Record<string, SectionTone>): EditorDoc {
  const doc: EditorDoc = { id, title, heuristic: { kind: 'golden' }, theme: DATA.site.theme, blocks };
  return tones ? { ...doc, tones } : doc;
}

/** A picture and a card beside it for each product: its name and price, and a line about it. */
export function productCards(prefix: string, products: readonly Product[] = DATA.products, aspect: [number, number] = [1, 1]): DocBlock[] {
  return products.flatMap((p): DocBlock[] => [
    picture(`${prefix}-${p.id}-pic`, p.scene, `A bag of ${p.name}`, aspect),
    { id: `${prefix}-${p.id}`, kind: 'card', title: `${p.name}, ${p.price}`, text: p.about, beside: true },
  ]);
}
