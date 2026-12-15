/**
 * The starter site a new visitor sees (docs/editor/starter.md): a small coffee roaster with five pages, built from
 * the local product data in docs/editor/starter.json. Ids are fixed, so the site is the same on every load, and
 * every picture is a subject scene (theme/pictureSubjects.ts) with a fixed seed.
 */
import starterJson from '../../../../docs/editor/starter.json';
import { pictureFor, pictureSrc, type SubjectScene } from '../theme/pictures';
import type { DocBlock, EditorDoc, SectionTone } from './doc';
import type { Site } from './site';
import { loadSite, saveSite, SITE_KEY } from './siteStore';
import { PageStore, type KeyValueStorage } from './storage';
import { hideFromMenu, missingTestPages, testPages } from './testPages';

interface Product {
  id: string;
  name: string;
  price: string;
  size: string;
  scene: SubjectScene;
  notes: string[];
  about: string;
}

const DATA = starterJson as { site: { name: string; footer: string; theme: string }; products: Product[]; club: { plan: string; price: string; period: string; features: string[] } };

export const STARTER_HOME = 'home';

function picture(id: string, scene: SubjectScene, alt: string, aspect: [number, number], beside?: boolean): DocBlock {
  const block: DocBlock = { id, kind: 'image', src: pictureSrc(scene, pictureFor(`fernwood-${id}`).seed), alt, aspect };
  return beside ? { ...block, beside } : block;
}

function page(id: string, title: string, blocks: DocBlock[], tones?: Record<string, SectionTone>): EditorDoc {
  const doc: EditorDoc = { id, title, heuristic: { kind: 'golden' }, theme: DATA.site.theme, blocks };
  return tones ? { ...doc, tones } : doc;
}

function productCards(prefix: string): DocBlock[] {
  return DATA.products.flatMap((p): DocBlock[] => [
    picture(`${prefix}-${p.id}-pic`, p.scene, `A bag of ${p.name}`, [1, 1]),
    { id: `${prefix}-${p.id}`, kind: 'card', title: `${p.name}, ${p.price}`, text: p.about, beside: true },
  ]);
}

function home(): EditorDoc {
  return page(STARTER_HOME, 'Home', [
    { id: 'home-hero', kind: 'heading', level: 1, text: 'Small-batch coffee, roasted every Tuesday' },
    { id: 'home-intro', kind: 'text', text: 'We roast a few coffees at a time in our shop on Mill Lane, and send them out the same week, so every bag arrives at its best.' },
    { id: 'home-cta', kind: 'buttons', labels: ['Shop coffee', 'Visit us'] },
    picture('home-cup', 'cup', 'A fresh cup on the counter', [16, 9]),
    { id: 'home-banner', kind: 'banner', items: ['Free delivery', 'Roasted to order', 'Compostable bags'] },
    { id: 'home-week', kind: 'heading', level: 2, text: "This week's coffees" },
    ...productCards('home'),
    { id: 'home-why', kind: 'heading', level: 2, text: 'Why it tastes better' },
    { id: 'home-fresh', kind: 'number', value: '48h', label: 'From our roaster to your door' },
    { id: 'home-farms', kind: 'number', value: '6', label: 'Farms we buy from directly, every year', beside: true },
    { id: 'home-quote', kind: 'quote', text: 'The best coffee on this side of the river, and they remember your order.', cite: 'Priya, a regular since 2019' },
    { id: 'home-visit', kind: 'heading', level: 2, text: 'Visit us' },
    picture('home-shop', 'shopfront', 'The shop on Mill Lane', [3, 2]),
    { id: 'home-where', kind: 'text', text: '14 Mill Lane, Bridgeford. Open every day from 7 to 5, with the roaster running on Tuesdays.', beside: true },
  ], { 'home-hero': 'soft', 'home-visit': 'accent' });
}

function shop(): EditorDoc {
  const club = DATA.club;
  return page('shop', 'Shop', [
    { id: 'shop-title', kind: 'heading', level: 1, text: 'Shop coffee' },
    { id: 'shop-intro', kind: 'text', text: 'Every coffee is roasted on Tuesday and posted by Thursday. Choose whole beans or tell us how you brew and we will grind it for you.' },
    { id: 'shop-beans', kind: 'heading', level: 2, text: 'Beans' },
    ...DATA.products.flatMap((p): DocBlock[] => [
      picture(`shop-${p.id}-pic`, p.scene, p.name, [4, 3]),
      { id: `shop-${p.id}`, kind: 'price', plan: p.name, amount: p.price, period: p.size, features: p.notes, beside: true },
    ]),
    { id: 'shop-club', kind: 'heading', level: 2, text: 'The coffee club' },
    { id: 'shop-club-price', kind: 'price', plan: club.plan, amount: club.price, period: club.period, features: club.features },
    { id: 'shop-club-how', kind: 'list', style: 'numbered', items: ['Pick a coffee, or let us choose', 'We roast it on Tuesday', 'It arrives by Thursday'], beside: true },
    { id: 'shop-grind', kind: 'qa', question: 'Should I buy whole beans or ground coffee?', answer: 'Whole beans keep their flavour for longer. If you do not have a grinder, choose your brewer at checkout and we grind it fresh for you.' },
  ], { 'shop-club': 'soft' });
}

function about(): EditorDoc {
  return page('about', 'About', [
    { id: 'about-title', kind: 'heading', level: 1, text: 'About Fernwood' },
    { id: 'about-intro', kind: 'text', text: 'Fernwood began in 2014 with a secondhand roaster in a garage. Today we roast in the back of our shop, buy green coffee directly from six farms, and still taste every batch.' },
    picture('about-shop', 'shopfront', 'Our shop front', [16, 9]),
    { id: 'about-how', kind: 'heading', level: 2, text: 'How we roast' },
    { id: 'about-steps', kind: 'list', style: 'numbered', items: ['We sample every new harvest', 'We roast small batches of 12 kg', 'We rest the coffee for two days', 'We pack it by hand'] },
    picture('about-beans', 'beans', 'Freshly roasted beans', [1, 1], true),
    { id: 'about-since', kind: 'number', value: '2014', label: 'Roasting on Mill Lane since' },
    { id: 'about-quote', kind: 'quote', text: 'We only sell coffee we would happily drink every morning.', cite: 'Sam and Ines, founders', beside: true },
  ], { 'about-how': 'soft' });
}

function contact(): EditorDoc {
  return page('contact', 'Contact', [
    { id: 'contact-title', kind: 'heading', level: 1, text: 'Contact us' },
    { id: 'contact-intro', kind: 'text', text: 'Questions about an order, wholesale or the coffee club? Send us a note and we will reply within a working day.' },
    { id: 'contact-form', kind: 'form', title: 'Send us a note', fields: ['Name', 'Email', 'Order number', 'Message'], submit: 'Send' },
    { id: 'contact-hours', kind: 'heading', level: 2, text: 'Opening hours' },
    { id: 'contact-times', kind: 'list', style: 'bulleted', items: ['Monday to Friday, 7 to 5', 'Saturday and Sunday, 8 to 4', 'Roasting days are Tuesdays'] },
    { id: 'contact-where', kind: 'qa', question: 'Where can I park?', answer: 'There is free parking for an hour on Mill Lane, and a bike rack by our door.', beside: true },
  ]);
}

function thanks(): EditorDoc {
  return page('thanks', 'Thank you', [
    { id: 'thanks-title', kind: 'heading', level: 1, text: 'Thank you for your order' },
    { id: 'thanks-text', kind: 'text', text: 'We have sent a receipt to your email. Your coffee is roasted on Tuesday and posted by Thursday, and we will email you the tracking number.' },
    picture('thanks-cup', 'cup', 'A cup of coffee', [3, 2], true),
    { id: 'thanks-back', kind: 'buttons', labels: ['Back to the shop', 'Join the club'] },
  ], { 'thanks-title': 'soft' });
}

/** The starter site and its pages, Home first; a fresh copy on every call. */
export function starterSite(): { site: Site; pages: EditorDoc[] } {
  const site: Site = { name: DATA.site.name, top: true, footer: { text: DATA.site.footer }, tones: { 'site-footer': 'inverse' } };
  return { site, pages: [home(), shop(), about(), contact(), thanks()] };
}

/**
 * Stores the starter site and the test pages (testPages.ts, left out of the menu) when the storage has no pages and
 * no site yet, with Home open; true when it did. `?sample=engine` in the query keeps the storage empty, so the
 * editor opens its explainer page instead. `?pages=all` adds any missing test page to a browser that already has
 * pages, keeping its open page.
 */
export function seedStarter(storage: KeyValueStorage, search: string): boolean {
  const query = new URLSearchParams(search);
  if (query.get('sample') === 'engine') return false;
  const store = new PageStore(storage);
  if (store.index().pages.length > 0 || storage.getItem(SITE_KEY) !== null) {
    if (query.get('pages') === 'all') addTestPages(storage);
    return false;
  }
  const { site, pages } = starterSite();
  const tests = testPages();
  for (const doc of [...pages, ...tests]) {
    if (!store.save(doc).ok) return false;
  }
  store.setCurrent(STARTER_HOME);
  return saveSite(storage, hideFromMenu(site, tests.map((d) => d.id)));
}

/** Stores the test pages this browser lacks, left out of the menu, keeping the open page; how many it added. */
export function addTestPages(storage: KeyValueStorage): number {
  const store = new PageStore(storage);
  const index = store.index();
  const missing = missingTestPages(index.pages);
  const added = missing.filter((doc) => store.save(doc).ok);
  if (index.current !== undefined) store.setCurrent(index.current);
  saveSite(storage, hideFromMenu(loadSite(storage, store), added.map((d) => d.id)));
  return added.length;
}
