import { shopsForCountry } from '@whensale/core';
import { ClaudeBatchExtractor } from './extract/claude';

/**
 * A one-off check of the batch readers against the real service: two readings
 * of one made-up page. It prints states and counts only.
 */
const shop = shopsForCountry('ES')[0]!;
const request = {
  shop,
  url: `https://${shop.website}`,
  text: 'Rebajas de invierno. 20% de descuento en todo hasta el 31 de diciembre de 2026. Devoluciones gratis.',
  today: '2026-12-26',
};
// A clock that runs ahead, so that every question about the batch is really asked.
let clock = 0;
const batch = new ClaudeBatchExtractor({ now: () => (clock += 10 * 60_000) });

const reckoned = batch.estimateUsd({ ...request, pass: 'first' }) + batch.estimateUsd({ ...request, pass: 'second' });
const id = await batch.submit([
  { id: 'check-1', request: { ...request, pass: 'first' } },
  { id: 'check-2', request: { ...request, pass: 'second' } },
]);
console.log(`handed over 2 readings, reckoned at $${reckoned.toFixed(5)}`);

const started = Date.now();
for (;;) {
  const outcomes = await batch.collect(id);
  const minutes = ((Date.now() - started) / 60_000).toFixed(1);
  if (!outcomes) {
    console.log(`${minutes} min: still in the works`);
    if (Date.now() - started > 24 * 60_000) {
      console.log('not back within the time of this check');
      process.exit(2);
    }
    await new Promise((resolve) => setTimeout(resolve, 30_000));
    continue;
  }
  console.log(`${minutes} min: back with ${outcomes.size} reading(s)`);
  let good = 0;
  let billed = 0;
  for (const [name, outcome] of outcomes) {
    billed += outcome.costUsd;
    if (outcome.ok) {
      const values = outcome.promotions.map((promotion) => promotion.discountValue).join(',');
      console.log(`${name}: ok, ${outcome.promotions.length} promotion(s), discount value(s) ${values}`);
      if (outcome.promotions.some((promotion) => promotion.discountValue === 20)) good += 1;
    } else {
      console.log(`${name}: no reading (${outcome.reason})`);
    }
  }
  console.log(`billed $${billed.toFixed(5)}`);
  process.exit(good === 2 ? 0 : 1);
}
