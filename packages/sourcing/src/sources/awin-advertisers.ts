/**
 * Awin's number for each shop's affiliate programme, so that an offer from the
 * partner feed lands on the right shop whatever Awin calls the programme
 * ("Douglas_ES", "boohoo.com UK & IE", "ETAM - affiliation FR").
 *
 * Read from Awin's advertiser directory on 23, 25 and 28 December 2026. A programme only
 * sends offers once it has been joined. A shop missing here is still matched
 * by name, and `awinAdvertiserId` in a shop's stored settings wins over both.
 */
export const AWIN_ADVERTISERS: Readonly<Record<number, string>> = {
  // ES
  15694: 'sephora-es', // Sephora ES
  19470: 'pandora-es', // Pandora ES
  16265: 'druni-es', // Druni ES
  25464: 'primor-es', // Primor ES
  9357: 'douglas-es', // Douglas_ES
  10486: 'lookfantastic-es', // LOOKFANTASTIC ES
  10699: 'kiko-milano-es', // Kiko ES
  23842: 'freshly-cosmetics-es', // Freshly Cosmetics ES
  25103: 'lefties-es', // Lefties ES
  129495: 'bimba-y-lola-es', // Bimbaylola_ES
  19686: 'hawkers-es', // Hawkers ES
  23554: 'marypaz-es', // Marypaz ES
  11125: 'conforama-es', // Conforama ES
  10497: 'la-redoute-es', // La Redoute ES
  25309: 'kenay-home-es', // Kenay ES
  25307: 'banak-importa-es', // Banak ES
  30301: 'sezane-es', // Sézane - ES
  7976: 'michael-kors-es', // Michael Kors ES
  // FR
  6964: 'sephora-fr', // Sephora FR
  122702: 'nocibe-fr', // Nocibé
  7496: 'lookfantastic-fr', // LOOKFANTASTIC FR
  7468: 'kiko-milano-fr', // Kiko FR
  20156: 'typology-fr', // Typology FR
  30303: 'sezane-fr', // Sézane - FR
  13390: 'etam-fr', // ETAM - affiliation FR
  106273: 'pandora-fr', // Pandora FR
  116169: 'cleor-fr', // CLEOR FR
  13301: 'camif-fr', // Camif FR
  20473: 'nature-and-decouvertes-fr', // Nature & Decouvertes FR
  85961: 'kenay-home-fr', // Kenay Home FR
  86293: 'banak-importa-fr', // Banak FR
  73187: 'calzedonia-fr', // Calzedonia FR
  73189: 'intimissimi-fr', // Intimissimi FR
  7725: 'michael-kors-fr', // Michael Kors FR
  // IT
  9556: 'sephora-it', // Sephora IT
  9449: 'douglas-it', // Douglas_IT
  9496: 'lookfantastic-it', // LOOKFANTASTIC IT
  9744: 'kiko-milano-it', // Kiko IT
  16713: 'pinalli-it', // Pinalli IT
  37020: 'ovs-it', // OVS IT
  73041: 'calzedonia-it', // Calzedonia IT
  73037: 'intimissimi-it', // Intimissimi IT
  73043: 'tezenis-it', // Tezenis IT
  27105: 'motivi-it', // Motivi IT
  66258: 'pandora-it', // Pandora IT
  31481: 'stroili-it', // Stroili IT
  128763: 'bluespirit-it', // Bluespirit IT
  17198: 'kasanova-it', // Kasanova IT
  128685: 'caleffi-it', // Caleffi
  85963: 'kenay-home-it', // Kenay Home IT
  31607: 'dalfilo-it', // Dalfilo
  9788: 'michael-kors-it', // Michael Kors IT
  83633: 'sezane-it', // Sézane - IT
  // GB
  1402: 'marks-and-spencer-gb', // Marks and Spencer UK
  3090: 'very-gb', // very.co.uk
  22735: 'debenhams-gb', // Debenhams UK
  103217: 'river-island-gb', // River Island UK & IE
  1946: 'new-look-gb', // New Look UK
  2319: 'boohoo-gb', // boohoo.com UK & IE
  5577: 'prettylittlething-gb', // PrettyLittleThing UK
  2082: 'lookfantastic-gb', // LOOKFANTASTIC UK
  29063: 'cult-beauty-gb', // Cult Beauty Global
  2041: 'boots-gb', // Boots.com
  59805: 'space-nk-gb', // Space NK - UK
  127687: 'superdrug-gb', // Superdrug UK
  15526: 'beauty-bay-gb', // Beauty Bay
  127757: 'the-perfume-shop-gb', // The Perfume Shop UK
  7899: 'the-body-shop-gb', // The Body Shop UK
  72171: 'missoma-gb', // Missoma
  7166: 'michael-kors-gb', // Michael Kors UK
  2044: 'schuh-gb', // Schuh
  72067: 'wayfair-gb', // Wayfair UK
  5238: 'the-range-gb', // The Range
  30297: 'sezane-gb', // Sézane - UK
  1496: 'la-redoute-gb', // La Redoute UK
  20873: 'dusk-gb', // Dusk
  4746: 'cox-and-cox-gb', // Cox and Cox
  1751: 'lakeland-gb', // Lakeland
  21044: 'rockett-st-george-gb', // Rockett St George
  // US
  30347: 'lululemon-us', // lululemon (US)
};
