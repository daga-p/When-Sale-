import { z } from 'zod';

const category = z.enum(['fashion', 'beauty', 'jewellery', 'accessories', 'home']);

export const extractedPromotionSchema = z.object({
  title: z
    .string()
    .describe(
      'What the offer applies to, in the page’s own language, at most 60 characters. Leave the discount figure out of it, because the figure is shown beside it: for "Up to 80% off dresses" write "Dresses". For an offer on the whole shop use the page’s own words for that, such as "Everything" or "Todo". Example: "Selected make-up".',
    ),
  type: z.enum(['sale', 'flash', 'code', 'gift', 'free_delivery', 'multi_buy', 'member', 'student', 'outlet']),
  discountKind: z.enum(['percent', 'amount', 'multi_buy', 'free_delivery', 'gift', 'none']),
  discountValue: z
    .number()
    .nullable()
    .describe('The percentage or the money amount exactly as stated. null for other kinds.'),
  upTo: z.boolean().describe('true when the page says "up to", "hasta", "jusqu’à" or "fino a".'),
  extraOnSale: z.boolean().describe('true when the discount is on top of already reduced prices.'),
  multiBuy: z.object({ buy: z.number(), pay: z.number() }).nullable().describe('3 for 2 is { buy: 3, pay: 2 }.'),
  code: z.string().nullable().describe('The promo code exactly as written on the page, or null.'),
  codeRequired: z
    .boolean()
    .nullable()
    .describe('false when the page makes clear no code is needed. null when it does not say.'),
  startsOn: z
    .string()
    .nullable()
    .describe('"YYYY-MM-DD" or "YYYY-MM-DDTHH:mm" in the shop’s local time. null when the page gives no start.'),
  endsOn: z
    .string()
    .nullable()
    .describe('"YYYY-MM-DD" or "YYYY-MM-DDTHH:mm" in the shop’s local time. null when the page gives no end.'),
  minSpend: z.number().nullable(),
  excludes: z.string().nullable().describe('Brands or lines left out, in the page’s own words, or null.'),
  newCustomersOnly: z.boolean(),
  membersOnly: z.boolean(),
  appOnly: z.boolean(),
  alsoInStore: z.boolean(),
  categories: z.array(category).describe('The kinds of goods the offer covers. Empty when it covers the whole shop.'),
  evidence: z
    .string()
    .describe('A short exact quote from the page that states this offer. Copy it character for character.'),
});

export const extractionSchema = z.object({ promotions: z.array(extractedPromotionSchema) });
export type ExtractionOutput = z.infer<typeof extractionSchema>;
