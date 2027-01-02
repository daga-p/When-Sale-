#!/usr/bin/env node
/**
 * Builds the sale calendar pages of whensale.net from the live country feeds:
 * one page per country the app covers, in that country's language, plus an English
 * overview. Each page shows the next big sale dates and the offers the app
 * found today, and points to the app.
 *
 * Plain Node, no packages. Run from the repository root:
 *
 *   node scripts/site/build-sales-pages.mjs
 *
 * A workflow runs it once a day and commits the pages when they changed. A
 * country whose feed cannot be read keeps the page it already has.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = 'https://whensale.net';
const FEED_BASE = process.env.WHENSALE_FEED_BASE ?? 'https://whensalesourcing-production.up.railway.app/feed';

/**
 * The App Store address of the app, shown as the download button. The app has
 * been in the App Store since 27 December 2026. Setting the variable to a
 * single space brings back the "coming soon" line.
 */
const APP_STORE_URL = (process.env.WHENSALE_APP_STORE_URL || 'https://apps.apple.com/app/id6852205105').trim();

/** The most offers listed under one shop. The rest are counted, not shown. */
const OFFERS_PER_SHOP = 6;
/** The most dates in the calendar table. */
const DATES_SHOWN = 8;

export const COUNTRIES = [
  { code: 'ES', feed: 'es', path: 'es/rebajas', lang: 'es', locale: 'es-ES', timeZone: 'Europe/Madrid', name: 'España' },
  { code: 'FR', feed: 'fr', path: 'fr/soldes', lang: 'fr', locale: 'fr-FR', timeZone: 'Europe/Paris', name: 'France' },
  { code: 'IT', feed: 'it', path: 'it/saldi', lang: 'it', locale: 'it-IT', timeZone: 'Europe/Rome', name: 'Italia' },
  // `soon` shows "coming soon" in place of the download button. Take it off a country once the App Store sells the app there.
  { code: 'DE', feed: 'de', path: 'de/sale', lang: 'de', locale: 'de-DE', timeZone: 'Europe/Berlin', name: 'Deutschland', soon: true },
  // English pages also say how the country is named in a title ("UK sale dates") and in a sentence ("in the UK").
  { code: 'GB', feed: 'gb', path: 'uk/sales', lang: 'en', locale: 'en-GB', timeZone: 'Europe/London', name: 'United Kingdom', adjective: 'UK', short: 'the UK', long: 'the United Kingdom' },
  { code: 'US', feed: 'us', path: 'us/sales', lang: 'en', locale: 'en-US', timeZone: 'America/New_York', name: 'United States', adjective: 'US', short: 'the US', long: 'the United States' },
  { code: 'AU', feed: 'au', path: 'au/sales', lang: 'en', locale: 'en-AU', timeZone: 'Australia/Sydney', name: 'Australia', adjective: 'Australian', short: 'Australia', long: 'Australia', soon: true },
];

const HUB_PATH = 'sales';

/* ---------- Wording ---------- */

const EVENT_NAMES = {
  en: {
    winter_sales: 'Winter sales begin',
    summer_sales: 'Summer sales begin',
    black_friday: 'Black Friday',
    cyber_monday: 'Cyber Monday',
    boxing_day_sales: 'Boxing Day sales',
    singles_day: 'Singles’ Day',
    memorial_day_sales: 'Memorial Day sales',
    fourth_of_july_sales: 'Fourth of July sales',
    labor_day_sales: 'Labor Day sales',
    january_sales: 'January sales',
    eofy_sales: 'End of financial year sales',
    click_frenzy: 'Click Frenzy',
    generic: 'Sale season',
  },
  es: {
    winter_sales: 'Empiezan las rebajas de invierno',
    summer_sales: 'Empiezan las rebajas de verano',
    black_friday: 'Black Friday',
    cyber_monday: 'Cyber Monday',
    boxing_day_sales: 'Rebajas de Boxing Day',
    singles_day: 'Día del Soltero',
    memorial_day_sales: 'Rebajas de Memorial Day',
    fourth_of_july_sales: 'Rebajas del 4 de julio',
    labor_day_sales: 'Rebajas de Labor Day',
    january_sales: 'Rebajas de enero',
    eofy_sales: 'Rebajas de fin de año fiscal',
    click_frenzy: 'Click Frenzy',
    generic: 'Temporada de rebajas',
  },
  fr: {
    winter_sales: 'Début des soldes d’hiver',
    summer_sales: 'Début des soldes d’été',
    black_friday: 'Black Friday',
    cyber_monday: 'Cyber Monday',
    boxing_day_sales: 'Soldes du Boxing Day',
    singles_day: 'Singles’ Day',
    memorial_day_sales: 'Soldes du Memorial Day',
    fourth_of_july_sales: 'Soldes du 4 juillet',
    labor_day_sales: 'Soldes du Labor Day',
    january_sales: 'Soldes de janvier',
    eofy_sales: 'Soldes de fin d’exercice',
    click_frenzy: 'Click Frenzy',
    generic: 'Période de soldes',
  },
  it: {
    winter_sales: 'Iniziano i saldi invernali',
    summer_sales: 'Iniziano i saldi estivi',
    black_friday: 'Black Friday',
    cyber_monday: 'Cyber Monday',
    boxing_day_sales: 'Saldi del Boxing Day',
    singles_day: 'Singles’ Day',
    memorial_day_sales: 'Saldi del Memorial Day',
    fourth_of_july_sales: 'Saldi del 4 luglio',
    labor_day_sales: 'Saldi del Labor Day',
    january_sales: 'Saldi di gennaio',
    eofy_sales: 'Saldi di fine anno fiscale',
    click_frenzy: 'Click Frenzy',
    generic: 'Stagione dei saldi',
  },
  de: {
    winter_sales: 'Winterschlussverkauf beginnt',
    summer_sales: 'Sommerschlussverkauf beginnt',
    black_friday: 'Black Friday',
    cyber_monday: 'Cyber Monday',
    boxing_day_sales: 'Boxing-Day-Sales',
    singles_day: 'Singles’ Day',
    memorial_day_sales: 'Memorial-Day-Sales',
    fourth_of_july_sales: 'Sales zum 4. Juli',
    labor_day_sales: 'Labor-Day-Sales',
    january_sales: 'Januar-Sales',
    eofy_sales: 'Sales zum Ende des Geschäftsjahres',
    click_frenzy: 'Click Frenzy',
    generic: 'Sale-Saison',
  },
};

/** A season that has started no longer begins: its name on the days after the first. */
const RUNNING_NAMES = {
  en: { winter_sales: 'Winter sales', summer_sales: 'Summer sales' },
  es: { winter_sales: 'Rebajas de invierno', summer_sales: 'Rebajas de verano' },
  fr: { winter_sales: 'Soldes d’hiver', summer_sales: 'Soldes d’été' },
  it: { winter_sales: 'Saldi invernali', summer_sales: 'Saldi estivi' },
  de: { winter_sales: 'Winterschlussverkauf', summer_sales: 'Sommerschlussverkauf' },
};

/** What a sale date is called on the given day, in one of the site's languages. */
export function eventName(event, today, lang) {
  const names = EVENT_NAMES[lang];
  const running = today > event.startsOn ? RUNNING_NAMES[lang][event.key] : undefined;
  return running ?? names[event.key] ?? names.generic;
}

/** How each country's dates are known. Shown under the calendar table. */
const DATE_NOTES = {
  ES: 'En España las rebajas no tienen fecha oficial desde 2012. La mayoría de las tiendas mantiene la tradición: el 7 de enero, después de Reyes, y el 1 de julio. Cada tienda decide su fecha y algunas empiezan antes en su web.',
  FR: 'En France, les dates des soldes sont fixées par arrêté. Les soldes d’hiver commencent le deuxième mercredi de janvier, ou le premier quand le deuxième tombe après le 12, et les soldes d’été le dernier mercredi de juin, ou le précédent quand le dernier tombe après le 28. Chaque période dure quatre semaines. Certains départements frontaliers et d’outre-mer ont leurs propres dates, qui ne figurent pas ici.',
  IT: 'In Italia ogni regione fissa le proprie date. Quasi tutte seguono la regola comune: i saldi invernali partono il primo giorno feriale prima dell’Epifania e quelli estivi il primo sabato di luglio. Le date qui sotto sono quelle previste, finché le regioni non le confermano.',
  GB: 'The United Kingdom has no official sale seasons. Shops keep to the retail calendar: Black Friday at the end of November and the Boxing Day sales from 26 December, which many shops open online a day or two earlier.',
  US: 'The United States has no official sale seasons. Stores keep to the retail calendar: Memorial Day, the Fourth of July, Labor Day, then Black Friday and Cyber Monday at the end of November.',
  DE: 'In Deutschland gibt es seit 2004 keine gesetzlich geregelten Schlussverkäufe mehr. Viele Händler halten sich trotzdem an die alten Termine: Der Winterschlussverkauf beginnt am letzten Montag im Januar, der Sommerschlussverkauf am letzten Montag im Juli, jeweils für etwa zwei Wochen. Jeder Shop legt sein Datum selbst fest, und online geht es oft früher los.',
  AU: 'Australia has no official sale seasons. Shops keep to the retail calendar: the end of financial year sales through June, Click Frenzy in November, Black Friday and Cyber Monday, then the Boxing Day sales from 26 December. Click Frenzy picks its days each year, so its date here is the expected one.',
};

const TEXT = {
  en: {
    skip: 'Skip to content',
    home: 'When Sale? home',
    navMain: 'Main',
    navCountries: 'Country',
    navFooter: 'Footer',
    privacy: 'Privacy policy',
    terms: 'Terms of use',
    support: 'Support',
    navPrivacy: 'Privacy',
    navTerms: 'Terms',
    updated: (date) => `Updated ${date}`,
    title: (c, year) => `${c.adjective} sale dates ${year}: when the sales start · When Sale?`,
    h1: (c) => `When do the sales start in ${c.short}?`,
    description: (c) =>
      `The next big sale dates in ${c.long} and the offers on today at fashion, beauty, jewellery, accessories and home ${c.code === 'US' ? 'stores' : 'shops'}. Updated every day.`,
    lede: (c) =>
      `The next big sale dates in ${c.long}, and what is on today at fashion, beauty, ${c.code === 'US' ? 'jewelry' : 'jewellery'}, accessories and home ${c.code === 'US' ? 'stores' : 'shops'}.`,
    datesHeading: 'Next sale dates',
    colDate: 'Date',
    colSale: 'Sale',
    colStatus: 'Status',
    colIn: 'Starts',
    kind: { official: 'Official', fixed: 'Set date', expected: 'Expected' },
    today: 'today',
    tomorrow: 'tomorrow',
    inDays: (n) => `in ${n} days`,
    runningUntil: (date) => `on now, until ${date}`,
    noDates: 'No dates announced yet.',
    offersHeading: (offers, shops, c) =>
      `On today: ${offers} ${offers === 1 ? 'offer' : 'offers'} at ${shops} ${c.code === 'US' ? (shops === 1 ? 'store' : 'stores') : shops === 1 ? 'shop' : 'shops'}`,
    offersIntro: (c) =>
      `Found automatically on the ${c.code === 'US' ? 'stores’' : 'shops’'} own websites and newsletters. ${c.code === 'US' ? 'Stores' : 'Shops'} can change or end an offer without notice, so always check the final price at the ${c.code === 'US' ? 'store' : 'shop'}.`,
    noOffers: 'No offers found today. The next reading is tomorrow.',
    upTo: 'up to',
    extra: 'extra',
    freeDelivery: (c) => (c.code === 'US' ? 'Free shipping' : 'Free delivery'),
    gift: 'Free gift',
    multiBuy: (buy, pay) => `${buy} for ${pay}`,
    offer: 'Offer',
    code: 'Code',
    until: (date) => `Until ${date}`,
    startsOn: (date) => `Starts ${date}`,
    minSpend: (amount) => `Minimum spend ${amount}`,
    newCustomersOnly: 'New customers only',
    membersOnly: 'Members only',
    appOnly: 'App only',
    seeAtShop: (c) => (c.code === 'US' ? 'See at the store' : 'See at the shop'),
    more: (n) => `and ${n} more in the app`,
    getHeading: 'Get an alert when the next one starts',
    getText: (c) =>
      `When Sale? is a free iPhone app. Follow your ${c.code === 'US' ? 'favorite stores' : 'favourite shops'} and it tells you when a sale starts, when it is about to end and when there is a new promo code.`,
    getButton: 'Download on the App Store',
    getSoon: 'Coming soon to iPhone',
    aboutHeading: 'About this page',
    about: (c) =>
      `Some links to ${c.code === 'US' ? 'stores' : 'shops'} are affiliate links: if you buy after following one, the ${c.code === 'US' ? 'store' : 'shop'} may pay us a commission, at no cost to you. It never decides which offers are shown. When Sale? is independent and is not affiliated with or endorsed by the ${c.code === 'US' ? 'stores' : 'shops'} it lists.`,
    rights: (year) =>
      `© ${year} When Sale? Shop names and trademarks belong to their owners. iPhone and App Store are trademarks of Apple Inc.`,
  },
  es: {
    skip: 'Saltar al contenido',
    home: 'Inicio de When Sale?',
    navMain: 'Principal',
    navCountries: 'País',
    navFooter: 'Pie de página',
    privacy: 'Política de privacidad',
    terms: 'Condiciones de uso',
    support: 'Ayuda',
    navPrivacy: 'Privacidad',
    navTerms: 'Condiciones',
    updated: (date) => `Actualizado el ${date}`,
    title: (c, year) => `Rebajas ${year} en España: cuándo empiezan y ofertas de hoy · When Sale?`,
    h1: () => '¿Cuándo empiezan las rebajas en España?',
    description: () =>
      'Las próximas fechas de rebajas en España y las ofertas de hoy en tiendas de moda, belleza, joyería, accesorios y hogar. Se actualiza cada día.',
    lede: () =>
      'Las próximas fechas de rebajas en España y lo que hay hoy en las tiendas de moda, belleza, joyería, accesorios y hogar.',
    datesHeading: 'Próximas fechas de rebajas',
    colDate: 'Fecha',
    colSale: 'Rebajas',
    colStatus: 'Estado',
    colIn: 'Empieza',
    kind: { official: 'Oficial', fixed: 'Fecha fija', expected: 'Prevista' },
    today: 'hoy',
    tomorrow: 'mañana',
    inDays: (n) => `en ${n} días`,
    runningUntil: (date) => `en curso, hasta el ${date}`,
    noDates: 'Todavía no hay fechas anunciadas.',
    offersHeading: (offers, shops) =>
      `Hoy: ${offers} ${offers === 1 ? 'oferta' : 'ofertas'} en ${shops} ${shops === 1 ? 'tienda' : 'tiendas'}`,
    offersIntro: () =>
      'Encontradas de forma automática en las webs y las newsletters de las tiendas. Las tiendas pueden cambiar o retirar una oferta sin aviso, así que confirma siempre el precio final en la tienda.',
    noOffers: 'Hoy no se han encontrado ofertas. La próxima lectura es mañana.',
    upTo: 'hasta',
    extra: 'extra',
    freeDelivery: () => 'Envío gratis',
    gift: 'Regalo',
    multiBuy: (buy, pay) => `${buy}x${pay}`,
    offer: 'Oferta',
    code: 'Código',
    until: (date) => `Hasta el ${date}`,
    startsOn: (date) => `Empieza el ${date}`,
    minSpend: (amount) => `Compra mínima de ${amount}`,
    newCustomersOnly: 'Solo nuevos clientes',
    membersOnly: 'Solo socios',
    appOnly: 'Solo en la app',
    seeAtShop: () => 'Ver en la tienda',
    more: (n) => `y ${n} más en la app`,
    getHeading: 'Recibe un aviso cuando empiecen las próximas',
    getText: () =>
      'When Sale? es una app gratuita para iPhone. Sigue tus tiendas favoritas y te avisa cuando empiezan las rebajas, cuando están a punto de terminar y cuando hay un código nuevo.',
    getButton: 'Descargar en el App Store',
    getSoon: 'Próximamente en iPhone',
    aboutHeading: 'Sobre esta página',
    about: () =>
      'Algunos enlaces a tiendas son enlaces de afiliación: si compras después de seguir uno, la tienda puede pagarnos una comisión, sin coste para ti. Eso nunca decide qué ofertas se muestran. When Sale? es independiente y no está afiliada a las tiendas que aparecen ni cuenta con su patrocinio.',
    rights: (year) =>
      `© ${year} When Sale? Los nombres y las marcas de las tiendas pertenecen a sus propietarios. iPhone y App Store son marcas de Apple Inc.`,
  },
  fr: {
    skip: 'Aller au contenu',
    home: 'Accueil When Sale?',
    navMain: 'Principale',
    navCountries: 'Pays',
    navFooter: 'Pied de page',
    privacy: 'Politique de confidentialité',
    terms: 'Conditions d’utilisation',
    support: 'Aide',
    navPrivacy: 'Confidentialité',
    navTerms: 'Conditions',
    updated: (date) => `Mis à jour le ${date}`,
    title: (c, year) => `Soldes ${year} en France : dates et promos du jour · When Sale?`,
    h1: () => 'Quand commencent les soldes en France ?',
    description: () =>
      'Les prochaines dates des soldes en France et les promos du jour dans les boutiques de mode, beauté, bijoux, accessoires et maison. Mis à jour chaque jour.',
    lede: () =>
      'Les prochaines dates des soldes en France et les promos du jour dans les boutiques de mode, beauté, bijoux, accessoires et maison.',
    datesHeading: 'Prochaines dates des soldes',
    colDate: 'Date',
    colSale: 'Soldes',
    colStatus: 'Statut',
    colIn: 'Début',
    kind: { official: 'Officielle', fixed: 'Date fixe', expected: 'Prévue' },
    today: 'aujourd’hui',
    tomorrow: 'demain',
    inDays: (n) => `dans ${n} jours`,
    runningUntil: (date) => `en cours, jusqu’au ${date}`,
    noDates: 'Aucune date annoncée pour le moment.',
    offersHeading: (offers, shops) =>
      `Aujourd’hui : ${offers} ${offers === 1 ? 'offre' : 'offres'} dans ${shops} ${shops === 1 ? 'boutique' : 'boutiques'}`,
    offersIntro: () =>
      'Trouvées automatiquement sur les sites et dans les newsletters des boutiques. Les boutiques peuvent modifier ou arrêter une offre sans préavis : vérifiez toujours le prix final sur le site de la boutique.',
    noOffers: 'Aucune offre trouvée aujourd’hui. La prochaine lecture a lieu demain.',
    upTo: 'jusqu’à',
    extra: 'en plus',
    freeDelivery: () => 'Livraison offerte',
    gift: 'Cadeau offert',
    multiBuy: (buy, pay) => `${buy} pour ${pay}`,
    offer: 'Offre',
    code: 'Code',
    until: (date) => `Jusqu’au ${date}`,
    startsOn: (date) => `À partir du ${date}`,
    minSpend: (amount) => `Dès ${amount} d’achat`,
    newCustomersOnly: 'Réservé aux nouveaux clients',
    membersOnly: 'Membres uniquement',
    appOnly: 'Appli uniquement',
    seeAtShop: () => 'Voir sur le site de la boutique',
    more: (n) => `et ${n} de plus dans l’appli`,
    getHeading: 'Recevez une alerte au début des prochaines',
    getText: () =>
      'When Sale? est une appli gratuite pour iPhone. Suivez vos boutiques préférées : elle vous prévient quand une promo commence, quand elle se termine bientôt et quand un nouveau code arrive.',
    getButton: 'Télécharger dans l’App Store',
    getSoon: 'Bientôt sur iPhone',
    aboutHeading: 'À propos de cette page',
    about: () =>
      'Certains liens vers les boutiques sont des liens d’affiliation : si vous achetez après avoir suivi l’un d’eux, la boutique peut nous verser une commission, sans frais pour vous. Cela ne détermine jamais les offres affichées. When Sale? est indépendante et n’est ni affiliée aux boutiques présentées ni soutenue par elles.',
    rights: (year) =>
      `© ${year} When Sale? Les noms et les marques des boutiques appartiennent à leurs propriétaires. iPhone et App Store sont des marques d’Apple Inc.`,
  },
  it: {
    skip: 'Vai al contenuto',
    home: 'Home di When Sale?',
    navMain: 'Principale',
    navCountries: 'Paese',
    navFooter: 'Piè di pagina',
    privacy: 'Informativa sulla privacy',
    terms: 'Condizioni d’uso',
    support: 'Assistenza',
    navPrivacy: 'Privacy',
    navTerms: 'Condizioni',
    updated: (date) => `Aggiornato il ${date}`,
    title: (c, year) => `Saldi ${year} in Italia: quando iniziano e offerte di oggi · When Sale?`,
    h1: () => 'Quando iniziano i saldi in Italia?',
    description: () =>
      'Le prossime date dei saldi in Italia e le offerte di oggi nei negozi di moda, bellezza, gioielli, accessori e casa. Aggiornato ogni giorno.',
    lede: () =>
      'Le prossime date dei saldi in Italia e le offerte di oggi nei negozi di moda, bellezza, gioielli, accessori e casa.',
    datesHeading: 'Prossime date dei saldi',
    colDate: 'Data',
    colSale: 'Saldi',
    colStatus: 'Stato',
    colIn: 'Inizio',
    kind: { official: 'Ufficiale', fixed: 'Data fissa', expected: 'Prevista' },
    today: 'oggi',
    tomorrow: 'domani',
    inDays: (n) => `tra ${n} giorni`,
    runningUntil: (date) => `in corso, fino al ${date}`,
    noDates: 'Nessuna data annunciata per ora.',
    offersHeading: (offers, shops) =>
      `Oggi: ${offers} ${offers === 1 ? 'offerta' : 'offerte'} in ${shops} ${shops === 1 ? 'negozio' : 'negozi'}`,
    offersIntro: () =>
      'Trovate in automatico sui siti e nelle newsletter dei negozi. I negozi possono modificare o chiudere un’offerta senza preavviso: controlla sempre il prezzo finale sul sito del negozio.',
    noOffers: 'Oggi non sono state trovate offerte. La prossima lettura è domani.',
    upTo: 'fino a',
    extra: 'extra',
    freeDelivery: () => 'Spedizione gratuita',
    gift: 'Omaggio',
    multiBuy: (buy, pay) => `${buy}x${pay}`,
    offer: 'Offerta',
    code: 'Codice',
    until: (date) => `Fino al ${date}`,
    startsOn: (date) => `Dal ${date}`,
    minSpend: (amount) => `Spesa minima ${amount}`,
    newCustomersOnly: 'Solo nuovi clienti',
    membersOnly: 'Solo iscritti',
    appOnly: 'Solo nell’app',
    seeAtShop: () => 'Vedi sul sito del negozio',
    more: (n) => `e altre ${n} nell’app`,
    getHeading: 'Ricevi un avviso quando iniziano i prossimi',
    getText: () =>
      'When Sale? è un’app gratuita per iPhone. Segui i tuoi negozi preferiti: ti avvisa quando iniziano i saldi, quando stanno per finire e quando arriva un nuovo codice.',
    getButton: 'Scarica dall’App Store',
    getSoon: 'Presto su iPhone',
    aboutHeading: 'Informazioni su questa pagina',
    about: () =>
      'Alcuni link ai negozi sono link di affiliazione: se acquisti dopo averne seguito uno, il negozio può riconoscerci una commissione, senza costi per te. Questo non decide mai quali offerte vengono mostrate. When Sale? è indipendente e non è affiliata ai negozi presenti né sponsorizzata da loro.',
    rights: (year) =>
      `© ${year} When Sale? I nomi e i marchi dei negozi appartengono ai rispettivi proprietari. iPhone e App Store sono marchi di Apple Inc.`,
  },
  de: {
    skip: 'Zum Inhalt springen',
    home: 'Startseite von When Sale?',
    navMain: 'Hauptnavigation',
    navCountries: 'Land',
    navFooter: 'Fußzeile',
    privacy: 'Datenschutzerklärung',
    terms: 'Nutzungsbedingungen',
    support: 'Hilfe',
    navPrivacy: 'Datenschutz',
    navTerms: 'Bedingungen',
    updated: (date) => `Aktualisiert am ${date}`,
    title: (c, year) => `Sale-Termine ${year} in Deutschland: WSV, SSV und Angebote von heute · When Sale?`,
    h1: () => 'Wann beginnt der Sale in Deutschland?',
    description: () =>
      'Die nächsten großen Sale-Termine in Deutschland und die Angebote von heute in Shops für Mode, Beauty, Schmuck, Accessoires und Wohnen. Täglich aktualisiert.',
    lede: () =>
      'Die nächsten großen Sale-Termine in Deutschland und was heute in den Shops für Mode, Beauty, Schmuck, Accessoires und Wohnen läuft.',
    datesHeading: 'Nächste Sale-Termine',
    colDate: 'Datum',
    colSale: 'Sale',
    colStatus: 'Status',
    colIn: 'Beginn',
    kind: { official: 'Offiziell', fixed: 'Fester Termin', expected: 'Erwartet' },
    today: 'heute',
    tomorrow: 'morgen',
    inDays: (n) => `in ${n} Tagen`,
    runningUntil: (date) => `läuft, bis ${date}`,
    noDates: 'Noch keine Termine angekündigt.',
    offersHeading: (offers, shops) =>
      `Heute: ${offers} ${offers === 1 ? 'Angebot' : 'Angebote'} in ${shops} ${shops === 1 ? 'Shop' : 'Shops'}`,
    offersIntro: () =>
      'Automatisch auf den Websites und in den Newslettern der Shops gefunden. Shops können ein Angebot ohne Ankündigung ändern oder beenden, prüfe deshalb immer den Endpreis im Shop.',
    noOffers: 'Heute wurden keine Angebote gefunden. Morgen wird wieder geprüft.',
    upTo: 'bis zu',
    extra: 'zusätzlich',
    freeDelivery: () => 'Gratisversand',
    gift: 'Gratisgeschenk',
    multiBuy: (buy, pay) => `${buy} für ${pay}`,
    offer: 'Angebot',
    code: 'Code',
    until: (date) => `Bis ${date}`,
    startsOn: (date) => `Ab ${date}`,
    minSpend: (amount) => `Mindestbestellwert ${amount}`,
    newCustomersOnly: 'Nur für Neukunden',
    membersOnly: 'Nur für Mitglieder',
    appOnly: 'Nur in der App',
    seeAtShop: () => 'Im Shop ansehen',
    more: (n) => `und ${n} weitere in der App`,
    getHeading: 'Lass dich benachrichtigen, wenn der nächste startet',
    getText: () =>
      'When Sale? ist eine kostenlose iPhone-App. Folge deinen Lieblingsshops, und sie sagt dir, wann ein Sale startet, wann er bald endet und wann es einen neuen Rabattcode gibt.',
    getButton: 'Im App Store laden',
    getSoon: 'Bald für das iPhone',
    aboutHeading: 'Über diese Seite',
    about: () =>
      'Einige Links zu Shops sind Affiliate-Links: Wenn du nach einem Klick darauf einkaufst, zahlt uns der Shop eventuell eine Provision, ohne Mehrkosten für dich. Das entscheidet nie darüber, welche Angebote gezeigt werden. When Sale? ist unabhängig und steht mit den aufgeführten Shops in keiner Verbindung und wird von ihnen nicht unterstützt.',
    rights: (year) =>
      `© ${year} When Sale? Shopnamen und Marken gehören ihren jeweiligen Inhabern. iPhone und App Store sind Marken von Apple Inc.`,
  },
};

/* ---------- Small helpers ---------- */

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Every word that comes from a feed passes through here before it reaches a page. */
export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ESCAPES[character]);
}

/** Only plain https links leave the page. Anything else in a feed is dropped. */
export function safeLink(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

/** Today as YYYY-MM-DD in a country's own time zone. */
export function todayIn(timeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const pick = (type) => parts.find((part) => part.type === type).value;
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}

const utc = (day) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));

export function daysBetween(from, to) {
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

function longDate(day, locale, weekday = false) {
  return new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    ...(weekday ? { weekday: 'long' } : {}),
  }).format(new Date(utc(day)));
}

function shortDate(day, locale) {
  return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(new Date(utc(day)));
}

function money(amount, currency, locale) {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

function slug(value) {
  return String(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/* ---------- What a page shows ---------- */

/** The dates still ahead or running, soonest first. */
export function upcomingEvents(feed, today) {
  return feed.events
    .filter((event) => (event.endsOn ?? event.startsOn) >= today)
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
    .slice(0, DATES_SHOWN);
}

/** The headline of an offer, such as "up to −50%". */
export function discountLabel(discount, country) {
  const t = TEXT[country.lang];
  if (!discount) return t.offer;
  switch (discount.kind) {
    case 'percent': {
      const value = `−${discount.value}%`;
      return [discount.upTo ? t.upTo : '', value, discount.extra ? t.extra : ''].filter(Boolean).join(' ');
    }
    case 'amount': {
      const value = `−${money(discount.value, discount.currency, country.locale)}`;
      return [discount.upTo ? t.upTo : '', value, discount.extra ? t.extra : ''].filter(Boolean).join(' ');
    }
    case 'multi_buy':
      return t.multiBuy(discount.buy, discount.pay);
    case 'free_delivery':
      return t.freeDelivery(country);
    case 'gift':
      return t.gift;
    default:
      return t.offer;
  }
}

/** Bigger percentages first, then the other kinds of offer. */
function offerWeight(promotion) {
  const discount = promotion.discount;
  if (discount?.kind === 'percent') return 1000 + discount.value;
  if (discount?.kind === 'amount') return 500 + discount.value;
  if (discount?.kind === 'multi_buy') return 400;
  if (discount?.kind === 'gift') return 300;
  if (discount?.kind === 'free_delivery') return 100;
  return 200;
}

/** Shops that have something on, most popular first, each with its offers. */
export function shopsWithOffers(feed, today, timeZone) {
  const offers = new Map();
  for (const promotion of feed.promotions) {
    if (promotion.status !== 'live' && promotion.status !== 'upcoming') continue;
    if (promotion.mayNotWork) continue;
    if (promotion.endsAt && todayIn(timeZone, new Date(promotion.endsAt)) < today) continue;
    if (!offers.has(promotion.shopId)) offers.set(promotion.shopId, []);
    offers.get(promotion.shopId).push(promotion);
  }
  return feed.shops
    .filter((shop) => offers.has(shop.id))
    .sort((a, b) => a.rank - b.rank)
    .map((shop) => ({
      shop,
      offers: offers.get(shop.id).sort((a, b) => offerWeight(b) - offerWeight(a)),
    }));
}

/* ---------- HTML ---------- */

const STAR =
  '<path d="M12 0c.9 7.2 4.8 11.1 12 12-7.2.9-11.1 4.8-12 12-.9-7.2-4.8-11.1-12-12 7.2-.9 11.1-4.8 12-12z"/>';

function legalPath(lang, page) {
  return lang === 'en' ? `${page}/` : `${lang}/${page}/`;
}

function head({ lang, title, description, path, root, alternates }) {
  const url = `${SITE}/${path}/`;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<meta name="theme-color" content="#E0057A">
<link rel="canonical" href="${url}">
${alternates.map(({ hreflang, href }) => `<link rel="alternate" hreflang="${hreflang}" href="${href}">`).join('\n')}
<link rel="icon" href="${root}assets/app-icon.svg" type="image/svg+xml">
<link rel="icon" href="${root}assets/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="${root}assets/apple-touch-icon.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="When Sale?">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/assets/share.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="preload" href="${root}assets/fonts/plus-jakarta-sans-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${root}assets/site.css">
</head>`;
}

const ALTERNATES = [
  ...COUNTRIES.map((country) => ({ hreflang: country.locale, href: `${SITE}/${country.path}/` })),
  { hreflang: 'x-default', href: `${SITE}/${HUB_PATH}/` },
];

function countrySwitch(t, root, current) {
  const links = COUNTRIES.map(
    (country) =>
      `        <a href="${root}${country.path}/" lang="${country.locale}" hreflang="${country.locale}"${country.code === current ? ' aria-current="true"' : ''}>${escapeHtml(country.name)}</a>`,
  );
  return `      <nav class="langs" aria-label="${t.navCountries}">\n${links.join('\n')}\n      </nav>`;
}

function header({ t, lang, root, eyebrow, h1, lede, current }) {
  return `<body>
<a class="skip" href="#main">${t.skip}</a>

<header class="glitter band on-hot">
  <svg class="twinkle t3" style="top:30%;right:7%" viewBox="0 0 24 24" aria-hidden="true">${STAR}</svg>
  <svg class="twinkle t2" style="bottom:22%;left:58%" viewBox="0 0 24 24" aria-hidden="true">${STAR}</svg>
  <div class="wrap">
    <div class="top">
      <a class="brand" href="${root}" aria-label="${t.home}"><img src="${root}assets/app-icon-light.svg" alt="" width="44" height="44">When Sale?</a>
      <nav class="nav" aria-label="${t.navMain}">
        <a class="opt" href="${root}${legalPath(lang, 'privacy')}">${t.navPrivacy}</a>
        <a class="opt" href="${root}${legalPath(lang, 'terms')}">${t.navTerms}</a>
        <a href="${root}support/">${t.support}</a>
      </nav>
    </div>
    <div class="page-head">
      <p class="eyebrow">${escapeHtml(eyebrow)}</p>
      <h1>${escapeHtml(h1)}</h1>
      <p>${escapeHtml(lede)}</p>
${countrySwitch(t, root, current)}
    </div>
  </div>
</header>`;
}

function footer({ t, lang, root, year }) {
  return `<footer class="foot">
  <div class="wrap">
    <div class="foot-in">
      <a class="brand" href="${root}" aria-label="${t.home}"><img src="${root}assets/app-icon.svg" alt="" width="44" height="44"><span>When Sale<b>?</b></span></a>
      <nav aria-label="${t.navFooter}">
        <a href="${root}${legalPath(lang, 'privacy')}">${t.privacy}</a>
        <a href="${root}${legalPath(lang, 'terms')}">${t.terms}</a>
        <a href="${root}support/">${t.support}</a>
        <a href="mailto:hello@whensale.net">hello@whensale.net</a>
      </nav>
    </div>
    <p class="small">${t.rights(year)}</p>
  </div>
</footer>
</body>
</html>
`;
}

function whenLabel(event, today, country) {
  const t = TEXT[country.lang];
  const days = daysBetween(today, event.startsOn);
  if (days > 1) return t.inDays(days);
  if (days === 1) return t.tomorrow;
  if (days === 0) return t.today;
  return t.runningUntil(shortDate(event.endsOn ?? event.startsOn, country.locale));
}

function datesTable(feed, today, country) {
  const t = TEXT[country.lang];
  const events = upcomingEvents(feed, today);
  if (events.length === 0) return `<p>${t.noDates}</p>`;
  const rows = events.map((event) => {
    const start = longDate(event.startsOn, country.locale, true);
    const end = event.endsOn && event.endsOn > event.startsOn ? ` – ${longDate(event.endsOn, country.locale)}` : '';
    return `    <tr><td><time datetime="${event.startsOn}">${escapeHtml(start)}</time>${escapeHtml(end)}</td><td>${escapeHtml(eventName(event, today, country.lang))}</td><td>${t.kind[event.kind] ?? ''}</td><td>${escapeHtml(whenLabel(event, today, country))}</td></tr>`;
  });
  return `<div class="table dates">
<table>
  <thead><tr><th scope="col">${t.colDate}</th><th scope="col">${t.colSale}</th><th scope="col">${t.colStatus}</th><th scope="col">${t.colIn}</th></tr></thead>
  <tbody>
${rows.join('\n')}
  </tbody>
</table>
</div>`;
}

function offerItem(promotion, today, country) {
  const t = TEXT[country.lang];
  const details = [];
  if (promotion.code) details.push(`<span class="code">${t.code}: ${escapeHtml(promotion.code)}</span>`);
  if (promotion.status === 'upcoming' && promotion.startsAt) {
    details.push(escapeHtml(t.startsOn(shortDate(todayIn(country.timeZone, new Date(promotion.startsAt)), country.locale))));
  }
  if (promotion.endsAt) {
    details.push(escapeHtml(t.until(shortDate(todayIn(country.timeZone, new Date(promotion.endsAt)), country.locale))));
  }
  const conditions = promotion.conditions ?? {};
  if (conditions.minSpend) {
    details.push(escapeHtml(t.minSpend(money(conditions.minSpend.value, conditions.minSpend.currency, country.locale))));
  }
  if (conditions.newCustomersOnly) details.push(t.newCustomersOnly);
  if (conditions.membersOnly) details.push(t.membersOnly);
  if (conditions.appOnly) details.push(t.appOnly);
  const link = safeLink(promotion.url);
  if (link) {
    details.push(`<a href="${escapeHtml(link)}" rel="sponsored nofollow noopener" target="_blank">${t.seeAtShop(country)}</a>`);
  }
  return `      <li><b class="pct">${escapeHtml(discountLabel(promotion.discount, country))}</b><span>${escapeHtml(promotion.title)}</span>${details.length ? `<span class="meta">${details.join('<i aria-hidden="true">·</i>')}</span>` : ''}</li>`;
}

function offersSection(feed, today, country) {
  const t = TEXT[country.lang];
  const shops = shopsWithOffers(feed, today, country.timeZone);
  const total = shops.reduce((sum, each) => sum + each.offers.length, 0);
  if (total === 0) return `<h2 id="offers">${t.offersHeading(0, 0, country)}</h2>\n<p>${t.noOffers}</p>`;
  const blocks = shops.map(({ shop, offers }) => {
    const shown = offers.slice(0, OFFERS_PER_SHOP);
    const rest = offers.length - shown.length;
    return `  <section class="shop-offers" id="${slug(shop.brandId || shop.name)}">
    <h3>${escapeHtml(shop.name)}</h3>
    <ul class="offers">
${shown.map((promotion) => offerItem(promotion, today, country)).join('\n')}
    </ul>${rest > 0 ? `\n    <p class="more">${t.more(rest)}</p>` : ''}
  </section>`;
  });
  return `<h2 id="offers">${t.offersHeading(total, shops.length, country)}</h2>
<p>${t.offersIntro(country)}</p>
${blocks.join('\n')}`;
}

function getTheApp(t, country) {
  const action = APP_STORE_URL && !country.soon
    ? `<a class="button" href="${escapeHtml(APP_STORE_URL)}">${t.getButton}</a>`
    : `<p class="soon"><span class="dot" aria-hidden="true"></span>${t.getSoon}</p>`;
  return `<aside class="get">
  <h2>${t.getHeading}</h2>
  <p>${t.getText(country)}</p>
  ${action}
</aside>`;
}

/** One country's page, as a whole HTML document. */
export function renderCountryPage(feed, country, today) {
  const t = TEXT[country.lang];
  const root = '../'.repeat(country.path.split('/').length);
  const year = today.slice(0, 4);
  const calendarYear = (upcomingEvents(feed, today)[0]?.startsOn ?? today).slice(0, 4);
  return `${head({
    lang: country.locale,
    title: t.title(country, calendarYear),
    description: t.description(country),
    path: country.path,
    root,
    alternates: ALTERNATES,
  })}
${header({
  t,
  lang: country.lang,
  root,
  eyebrow: t.updated(longDate(today, country.locale)),
  h1: t.h1(country),
  lede: t.lede(country),
  current: country.code,
})}

<main id="main">
  <div class="wrap doc">
    <div class="card">
      <div class="prose sales">

<h2 id="dates">${t.datesHeading}</h2>
${datesTable(feed, today, country)}
<p>${escapeHtml(DATE_NOTES[country.code])}</p>

${getTheApp(t, country)}

${offersSection(feed, today, country)}

<h2 id="about">${t.aboutHeading}</h2>
<p>${t.about(country)}</p>

      </div>
    </div>
  </div>
</main>

${footer({ t, lang: country.lang, root, year })}`;
}

/** The English overview that links to every country page. */
export function renderHub(entries, today) {
  const t = TEXT.en;
  const root = '../';
  const year = today.slice(0, 4);
  const rows = entries.map(({ country, feed, day }) => {
    const next = feed ? upcomingEvents(feed, day)[0] : null;
    const offers = feed ? shopsWithOffers(feed, day, country.timeZone).reduce((sum, each) => sum + each.offers.length, 0) : null;
    return `    <tr><td><a href="${root}${country.path}/" lang="${country.locale}">${escapeHtml(country.name)}</a></td><td>${next ? `${escapeHtml(eventName(next, day, 'en'))}, <time datetime="${next.startsOn}">${escapeHtml(longDate(next.startsOn, 'en-GB'))}</time>` : ''}</td><td>${offers === null ? '' : offers}</td></tr>`;
  });
  const title = `Sale dates ${year} and ${Number(year) + 1}: Spain, France, Italy, Germany, UK, US and Australia · When Sale?`;
  const description =
    'When the big sales start in Spain, France, Italy, Germany, the United Kingdom, the United States and Australia, with the offers on today in each country. Updated every day.';
  return `${head({ lang: 'en-GB', title, description, path: HUB_PATH, root, alternates: ALTERNATES })}
${header({
  t,
  lang: 'en',
  root,
  eyebrow: t.updated(longDate(today, 'en-GB')),
  h1: 'When do the sales start?',
  lede: 'The next big sale dates and today’s offers in the seven countries When Sale? covers.',
  current: null,
})}

<main id="main">
  <div class="wrap doc">
    <div class="card">
      <div class="prose sales">

<h2 id="countries">Sale calendars by country</h2>
<div class="table dates">
<table>
  <thead><tr><th scope="col">Country</th><th scope="col">Next big date</th><th scope="col">Offers on today</th></tr></thead>
  <tbody>
${rows.join('\n')}
  </tbody>
</table>
</div>
<p>Each country page is written in that country’s language and lists its dates and today’s offers shop by shop.</p>

${getTheApp(t, COUNTRIES.find((country) => country.code === 'GB'))}

      </div>
    </div>
  </div>
</main>

${footer({ t, lang: 'en', root, year })}`;
}

/* ---------- Reading feeds and writing files ---------- */

function looksLikeFeed(feed, country) {
  return (
    feed &&
    feed.version === 1 &&
    feed.country === country.code &&
    Array.isArray(feed.shops) &&
    Array.isArray(feed.promotions) &&
    Array.isArray(feed.events) &&
    feed.shops.length > 0
  );
}

async function readFeed(country) {
  const response = await fetch(`${FEED_BASE}/${country.feed}.json`, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const feed = await response.json();
  if (!looksLikeFeed(feed, country)) throw new Error('not a country feed');
  return feed;
}

async function writeIfChanged(file, content) {
  let before = null;
  try {
    before = await readFile(file, 'utf8');
  } catch {
    // A new page.
  }
  if (before === content) return false;
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, content);
  return true;
}

async function main() {
  const docs = resolve(dirname(fileURLToPath(import.meta.url)), '../../docs');
  const now = new Date();
  const entries = [];
  let failed = 0;
  for (const country of COUNTRIES) {
    const day = todayIn(country.timeZone, now);
    try {
      const feed = await readFeed(country);
      const changed = await writeIfChanged(join(docs, country.path, 'index.html'), renderCountryPage(feed, country, day));
      console.log(`${country.code}: ${changed ? 'written' : 'unchanged'}`);
      entries.push({ country, feed, day });
    } catch (error) {
      failed += 1;
      console.error(`${country.code}: feed not read (${error.message}), page left as it was`);
      entries.push({ country, feed: null, day });
    }
  }
  if (failed === COUNTRIES.length) {
    console.error('No feed could be read. Nothing written.');
    process.exitCode = 1;
    return;
  }
  // The overview is only rewritten when every country was read, so a gap never replaces a good row.
  if (failed === 0) {
    const changed = await writeIfChanged(join(docs, HUB_PATH, 'index.html'), renderHub(entries, todayIn('Europe/London', now)));
    console.log(`overview: ${changed ? 'written' : 'unchanged'}`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
