/**
 * The starter site's first five pages, from G5 (docs/editor/starter.md): Home, Shop, About, Contact and Thank you. The
 * ecommerce pages added with them are in shopPages.ts.
 */
import type { FormBlock, FormRule } from '@layout-synth/layout';
import type { DocBlock, EditorDoc } from './doc';
import { START_SECTION } from './sections';
import { DATA, page, picture, productCards } from './starterData';

export const STARTER_HOME = 'home';

/** Home's opening: a hero with the cup beside it (G3), which starter 3 drew as a title, a paragraph, buttons and a picture. */
export const HOME_HERO: readonly DocBlock[] = [
  { id: 'home-hero', kind: 'hero', title: 'Small-batch coffee, roasted every Tuesday', text: 'We roast a few coffees at a time in our shop on Mill Lane, and send them out the same week, so every bag arrives at its best.', labels: ['Shop coffee', 'Visit us'] },
  picture('home-cup', 'cup', 'A fresh cup on the counter', [4, 3], true),
];

export function home(): EditorDoc {
  return page(STARTER_HOME, 'Home', [
    ...HOME_HERO,
    { id: 'home-banner', kind: 'banner', items: ['Free delivery', 'Roasted to order', 'Plastic-free bags'] },
    { id: 'home-week', kind: 'heading', level: 2, text: "This week's coffees" },
    ...productCards('home'),
    { id: 'home-why', kind: 'heading', level: 2, text: 'Why it tastes better' },
    { id: 'home-fresh', kind: 'number', value: '48h', label: 'From our roaster to your door' },
    { id: 'home-farms', kind: 'number', value: '6', label: 'Farms we buy from directly, every year', beside: true },
    { id: 'home-quote', kind: 'quote', text: 'The best coffee on this side of the river, and they remember your order.', cite: 'Priya, a regular since 2019' },
    { id: 'home-visit', kind: 'heading', level: 2, text: 'Visit us' },
    picture('home-shop', 'shopfront', 'The shop on Mill Lane', [3, 2]),
    { id: 'home-where', kind: 'text', text: '14 Mill Lane, Bridgeford. Open every day from 7 to 5, with the roaster running on Tuesdays.', beside: true },
  ], { [START_SECTION]: 'soft', 'home-visit': 'accent' });
}

export function shop(): EditorDoc {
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

export function about(): EditorDoc {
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

/** The Contact page's form: what the note is about decides whether it asks for an order number or wholesale details. */
export function starterContactForm(): FormBlock {
  const about = (value: string) => ({ rules: [{ field: 'topic', op: 'is' as const, value }] as [FormRule] });
  return {
    id: 'contact-form', kind: 'form', title: 'Send us a note', submit: 'Send',
    fields: [
      { id: 'name', type: 'short', label: 'Name', required: true },
      { id: 'email', type: 'email', label: 'Email', required: true },
      { id: 'topic', type: 'radio', label: "What's it about?", options: ['Order', 'Wholesale', 'Other'], required: true },
      { id: 'order', type: 'short', label: 'Order number', help: 'It is on your receipt.', when: about('Order') },
      { id: 'wholesale', section: 'Wholesale', when: about('Wholesale') },
      { id: 'company', type: 'short', label: 'Company', required: true },
      { id: 'volume', type: 'number', label: 'Kilos a month' },
      { id: 'note', section: 'Your message' },
      { id: 'message', type: 'long', label: 'Message' },
    ],
  };
}

export function contact(): EditorDoc {
  return page('contact', 'Contact', [
    { id: 'contact-title', kind: 'heading', level: 1, text: 'Contact us' },
    { id: 'contact-intro', kind: 'text', text: 'Questions about an order, wholesale or the coffee club? Send us a note and we will reply within a working day.' },
    starterContactForm(),
    { id: 'contact-hours', kind: 'heading', level: 2, text: 'Opening hours' },
    { id: 'contact-times', kind: 'list', style: 'bulleted', items: ['Monday to Friday, 7 to 5', 'Saturday and Sunday, 8 to 4', 'Roasting days are Tuesdays'] },
    { id: 'contact-where', kind: 'qa', question: 'Where can I park?', answer: 'There is free parking for an hour on Mill Lane, and a bike rack by our door.', beside: true },
  ]);
}

export function thanks(): EditorDoc {
  return page('thanks', 'Thank you', [
    { id: 'thanks-title', kind: 'heading', level: 1, text: 'Thank you for your order' },
    { id: 'thanks-text', kind: 'text', text: 'We have sent a receipt to your email. Your coffee is roasted on Tuesday and posted by Thursday, and we will email you the tracking number.' },
    picture('thanks-cup', 'cup', 'A cup of coffee', [3, 2], true),
    { id: 'thanks-back', kind: 'buttons', labels: ['Back to the shop', 'Join the club'] },
  ], { 'thanks-title': 'soft' });
}
