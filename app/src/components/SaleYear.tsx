import { View } from 'react-native';
import { biggestSeen, discountNumeral, saleSeasonMonths, type CalendarEvent, type Shop } from '@whensale/core';
import { currentLanguage, t } from '@/i18n';
import { dayMonthYear, monthInitials, monthName } from '@/lib/format';
import { brand, useTheme } from '@/theme';
import { Text } from './Text';

/** The room the bars have. */
const CHART_HEIGHT = 68;
/** A sale of this depth or more fills the chart to the top. */
const FULL_BAR_AT = 70;

interface SaleYearProps {
  shop: Shop;
  /** The country's big sale dates, for the seasons behind the shop's own bars. */
  events: readonly CalendarEvent[];
  now: Date;
}

function Swatch({ seen }: { seen: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: seen ? brand.action : colors.blush,
        borderWidth: seen ? 0 : 1.5,
        borderStyle: 'dashed',
        borderColor: colors.deepPink,
      }}
    />
  );
}

/**
 * A shop's year of sales: one bar per month for the biggest percentage that
 * was really seen there, over the country's usual sale seasons. It starts
 * nearly empty and says so, since nothing in it is made up.
 */
export function SaleYear({ shop, events, now }: SaleYearProps) {
  const { colors } = useTheme();
  const seen = shop.history?.biggest ?? [];
  const seasons = saleSeasonMonths(events);
  const letters = monthInitials();
  const thisMonth = now.getMonth();
  const numeral = (value: number) =>
    discountNumeral({ kind: 'percent', value, upTo: false, extra: false }, currentLanguage()) ?? `${value}%`;
  const top = biggestSeen(shop.history);
  const caption =
    shop.history && top > 0
      ? t('shopHistoryBiggest', { discount: numeral(top), date: dayMonthYear(shop.history.since) })
      : t('shopHistoryEmpty', { shop: shop.name });
  const spoken = letters
    .map((_, month) => ((seen[month] ?? 0) > 0 ? `${monthName(month)} ${numeral(seen[month] ?? 0)}` : null))
    .filter(Boolean)
    .join(', ');

  return (
    <View
      accessible
      accessibilityLabel={[t('shopHistoryTitle', { shop: shop.name }), spoken, caption].filter(Boolean).join('. ')}
      style={{
        marginTop: 24,
        marginHorizontal: 16,
        paddingTop: 18,
        paddingBottom: 16,
        paddingHorizontal: 18,
        borderRadius: 28,
        backgroundColor: colors.card,
        boxShadow: `0 10px 24px ${colors.shadow}`,
      }}
    >
      <Text weight="extrabold" size={17} tracking={-0.4}>
        {t('shopHistoryTitle', { shop: shop.name })}
      </Text>

      <View style={{ flexDirection: 'row', marginTop: 14 }}>
        {letters.map((letter, month) => {
          const value = seen[month] ?? 0;
          const season = seasons[month] === true;
          const current = month === thisMonth;
          return (
            <View key={month} style={{ flex: 1, alignItems: 'center' }}>
              <View style={{ height: CHART_HEIGHT, justifyContent: 'flex-end' }}>
                {value > 0 ? (
                  <View
                    style={{
                      width: 14,
                      height: 16 + ((CHART_HEIGHT - 16) * Math.min(value, FULL_BAR_AT)) / FULL_BAR_AT,
                      borderRadius: 7,
                      backgroundColor: brand.action,
                    }}
                  />
                ) : season ? (
                  <View
                    style={{
                      width: 14,
                      height: 30,
                      borderRadius: 7,
                      backgroundColor: colors.blush,
                      borderWidth: 1.5,
                      borderStyle: 'dashed',
                      borderColor: colors.deepPink,
                    }}
                  />
                ) : (
                  <View style={{ width: 6, height: 6, borderRadius: 3, marginBottom: 2, backgroundColor: colors.blush }} />
                )}
              </View>
              <Text
                weight={current ? 'extrabold' : 'semibold'}
                size={11.5}
                color={current ? colors.deepPink : colors.secondary}
                maxFontSizeMultiplier={1}
                style={{ marginTop: 6 }}
              >
                {letter}
              </Text>
            </View>
          );
        })}
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4, marginTop: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Swatch seen />
          <Text weight="semibold" size={12.5} color={colors.secondary}>
            {t('shopHistorySeen')}
          </Text>
        </View>
        {seasons.some(Boolean) && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Swatch seen={false} />
            <Text weight="semibold" size={12.5} color={colors.secondary}>
              {t('shopHistorySeason')}
            </Text>
          </View>
        )}
      </View>
      <Text size={13} lineHeight={19} color={colors.secondary} style={{ marginTop: 10 }}>
        {caption}
      </Text>
    </View>
  );
}
