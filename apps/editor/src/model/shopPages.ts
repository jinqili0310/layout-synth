/**
 * The starter site's ecommerce pages (docs/editor/starter.md, R27): a product page, a gifts collection, the coffee
 * club, a brewing guide, FAQ and Shipping & returns. Everything they say comes from docs/editor/starter.json; the
 * buy buttons are design only.
 */
import type { DocBlock, EditorDoc } from './doc';
import { DATA, page, picture, productCards, type Product } from './starterData';

/**
 * Three blocks the starter puts side by side ask for a quarter each, so the 8-column tier can keep them in one
 * row (three 2-column boxes of the wide lane): 8 columns do not split into three equal spans, and 3 + 3 + 2 breaks
 * ratio.siblings (SPEC 3.6). On 12 columns they still take a third each.
 */
const THIRD_ROW_SPAN = 3;

function featured(): Product {
  const found = DATA.products.find((p) => p.id === DATA.featured.product);
  if (!found) throw new Error(`starter.json: no product "${DATA.featured.product}"`);
  return found;
}

/** One coffee: a gallery, its price and grind options, the buy buttons, details, reviews and related coffees. */
export function product(): EditorDoc {
  const p = featured();
  const f = DATA.featured;
  const reviews = f.quotes.map((q, i): DocBlock => ({ id: `ridge-review-${i + 1}`, kind: 'quote', text: q.text, cite: q.cite, beside: true, span: THIRD_ROW_SPAN }));
  return page(p.id, p.name, [
    { id: 'ridge-title', kind: 'heading', level: 1, text: p.name },
    picture('ridge-beans', 'beans', `Roasted beans of ${p.name}`, [1, 1]),
    picture('ridge-bag', 'bags', `A bag of ${p.name}`, [1, 1], true),
    picture('ridge-cup', 'cup', `A cup of ${p.name}`, [1, 1], true),
    { id: 'ridge-price', kind: 'price', plan: p.size, amount: p.price, period: 'Free delivery over $30', features: p.notes },
    { id: 'ridge-about', kind: 'text', text: p.about, beside: true },
    { id: 'ridge-grind', kind: 'heading', level: 3, text: 'Choose a grind' },
    { id: 'ridge-grinds', kind: 'buttons', labels: f.grinds },
    { id: 'ridge-buy', kind: 'buttons', labels: f.buy },
    { id: 'ridge-details', kind: 'heading', level: 2, text: 'Details' },
    { id: 'ridge-facts', kind: 'list', style: 'bulleted', items: f.details },
    { id: 'ridge-fresh', kind: 'qa', question: 'How fresh will it be?', answer: 'We roast it on Tuesday and post it by Thursday, so it arrives within a week of roasting.', beside: true },
    { id: 'ridge-reviews', kind: 'heading', level: 2, text: 'Reviews' },
    { id: 'ridge-rating', kind: 'number', value: f.rating, label: f.reviews },
    ...reviews,
    { id: 'ridge-related', kind: 'heading', level: 2, text: 'You may also like' },
    ...productCards('ridge', DATA.products.filter((other) => other.id !== p.id), [4, 3]),
  ], { 'ridge-details': 'soft', 'ridge-related': 'soft' });
}

/** A collection: gift cards with their prices, then brewing gear as cards with prices. */
export function gifts(): EditorDoc {
  const cards = DATA.gifts.cards.map((c, i): DocBlock => ({ id: `gifts-card-${i + 1}`, kind: 'price', plan: c.note, amount: c.amount, period: 'gift card', features: c.features, span: THIRD_ROW_SPAN, ...(i > 0 ? { beside: true } : {}) }));
  const gear = DATA.gifts.gear.flatMap((g): DocBlock[] => [
    picture(`gifts-${g.id}-pic`, g.scene, g.name, [4, 3]),
    { id: `gifts-${g.id}`, kind: 'card', title: `${g.name}, ${g.price}`, text: g.about, beside: true },
  ]);
  return page('gifts', 'Gifts', [
    { id: 'gifts-title', kind: 'heading', level: 1, text: 'Gifts for coffee lovers' },
    { id: 'gifts-intro', kind: 'text', text: 'A gift card, a tasting set or something for their kitchen shelf. Every order can be gift wrapped for free, with a handwritten note.' },
    { id: 'gifts-cards', kind: 'heading', level: 2, text: 'Gift cards' },
    ...cards,
    { id: 'gifts-gear', kind: 'heading', level: 2, text: 'Brewing gear' },
    ...gear,
    { id: 'gifts-wrap', kind: 'banner', items: ['Free gift wrapping', 'A written note', 'Sent any day'] },
  ], { 'gifts-cards': 'soft' });
}

/** The subscription: the plan, how it works, what members say and the questions people ask first. */
export function club(): EditorDoc {
  const c = DATA.club;
  return page('club', 'Coffee club', [
    { id: 'club-title', kind: 'heading', level: 1, text: 'The coffee club' },
    { id: 'club-intro', kind: 'text', text: 'Fresh coffee at your door every month, chosen by our roasters or by you. No contract: change, pause or stop whenever you like.' },
    picture('club-bags', 'bags', 'Two bags of coffee, ready to post', [16, 9]),
    { id: 'club-plan', kind: 'heading', level: 2, text: 'One simple plan' },
    { id: 'club-price', kind: 'price', plan: c.plan, amount: c.price, period: c.period, features: c.features },
    { id: 'club-how', kind: 'list', style: 'numbered', items: ['Choose a coffee, or let us surprise you', 'Tell us how you brew it', 'We roast it on Tuesday', 'It arrives by Thursday'], beside: true },
    { id: 'club-join', kind: 'buttons', labels: ['Join the club', 'Give it as a gift'] },
    { id: 'club-members', kind: 'heading', level: 2, text: 'What members say' },
    { id: 'club-count', kind: 'number', value: '1,200', label: 'Members across the country' },
    { id: 'club-quote', kind: 'quote', text: 'Every month there is something new to try, and it has never once arrived late.', cite: 'Ade, a member since 2021', beside: true },
    { id: 'club-pause', kind: 'qa', question: 'Can I pause while I am away?', answer: 'Yes. Pause for as many months as you like from your account, or reply to any of our emails.' },
    { id: 'club-change', kind: 'qa', question: 'Can I change the coffee?', answer: 'Any time before Tuesday. Choose another coffee or a different grind and the next bag follows it.', beside: true },
  ], { 'club-members': 'soft' });
}

/** The journal's brewing guide: for each brewer, a picture beside its steps, and the ratio to use. */
export function guide(): EditorDoc {
  const methods = DATA.guide.flatMap((m): DocBlock[] => [
    { id: `guide-${m.id}`, kind: 'heading', level: 2, text: m.name },
    picture(`guide-${m.id}-pic`, m.scene, m.name, [16, 9]),
    { id: `guide-${m.id}-steps`, kind: 'list', style: 'numbered', items: m.steps, beside: true },
    { id: `guide-${m.id}-ratio`, kind: 'text', text: `Use ${m.ratio}.` },
  ]);
  return page('guide', 'Brewing guide', [
    { id: 'guide-title', kind: 'heading', level: 1, text: 'How to brew better coffee at home' },
    { id: 'guide-intro', kind: 'text', text: 'Good coffee needs only three things: fresh beans, the right grind and water just off the boil. Here is how we brew it, step by step.' },
    ...methods,
    { id: 'guide-water', kind: 'qa', question: 'Does the water matter?', answer: 'More than most people think. Use filtered water if yours is hard, and let it rest for 30 seconds after boiling.' },
  ], { 'guide-pourover': 'soft' });
}

/** Questions and answers, grouped as a shop's help pages are. */
export function faq(): EditorDoc {
  const groups = DATA.faq.flatMap((g, gi): DocBlock[] => [
    { id: `faq-${gi + 1}`, kind: 'heading', level: 2, text: g.group },
    ...g.items.map((item, i): DocBlock => ({ id: `faq-${gi + 1}-${i + 1}`, kind: 'qa', question: item.q, answer: item.a })),
  ]);
  return page('faq', 'FAQ', [
    { id: 'faq-title', kind: 'heading', level: 1, text: 'Questions and answers' },
    { id: 'faq-intro', kind: 'text', text: 'The questions we hear most, about orders and about coffee. If yours is not here, we are happy to help.' },
    ...groups,
    { id: 'faq-help', kind: 'buttons', labels: ['Contact us', 'Shipping & returns'] },
  ]);
}

/** Delivery rates and how returns work. */
export function shipping(): EditorDoc {
  const s = DATA.shipping;
  return page('shipping', 'Shipping & returns', [
    { id: 'shipping-title', kind: 'heading', level: 1, text: 'Shipping and returns' },
    { id: 'shipping-intro', kind: 'text', text: 'We post from Bridgeford every Thursday, in bags you can put in the compost and boxes you can recycle.' },
    { id: 'shipping-delivery', kind: 'heading', level: 2, text: 'Delivery' },
    { id: 'shipping-rates', kind: 'list', style: 'bulleted', items: s.rates },
    { id: 'shipping-free', kind: 'number', value: '$30', label: 'Free standard delivery on orders over this', beside: true },
    { id: 'shipping-returns', kind: 'heading', level: 2, text: 'Returns' },
    { id: 'shipping-promise', kind: 'text', text: 'If a coffee is not for you, tell us and we will put it right, even if the bag is open.' },
    { id: 'shipping-steps', kind: 'list', style: 'numbered', items: s.returns, beside: true },
    { id: 'shipping-late', kind: 'qa', question: 'What if my parcel is late?', answer: 'Tell us after five working days and we send another bag at once, at no cost to you.' },
  ], { 'shipping-returns': 'soft' });
}
