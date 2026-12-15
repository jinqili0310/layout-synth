/**
 * Each block kind's default width (SPEC 3.7): the lane a block takes when it has a row of its own and no span
 * hint (the `default.lane` rule, 6.5), and for kinds meant to sit side by side a default span hint. Headings, menu
 * bars and footers stand alone in the full lane whatever their hints (3.3); their entry here only records it.
 */
import type { LaneName } from './data';
import type { Block } from './types.generated';

type Kind = Block['kind'];

const DEFAULT_LANE: Readonly<Record<Kind, LaneName>> = {
  text: 'text', list: 'text', quote: 'text', qa: 'text', rating: 'text', card: 'text', price: 'text', number: 'text',
  image: 'wide', hero: 'wide', chart: 'wide', form: 'wide', steps: 'wide', buttons: 'wide',
  heading: 'full', menu: 'full', footer: 'full', divider: 'full', banner: 'full',
};

/** Default span hints in twelfths (SPEC 3.7): a third for cards and prices, a quarter for big numbers, half a hero. */
const DEFAULT_SPAN: Readonly<Partial<Record<Kind, number>>> = { card: 4, price: 4, number: 3, hero: 6 };

export function defaultLane(kind: Kind): LaneName {
  return DEFAULT_LANE[kind];
}

export function defaultSpan(kind: Kind): number | undefined {
  return DEFAULT_SPAN[kind];
}
