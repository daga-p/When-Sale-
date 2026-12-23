import { Pressable, View } from 'react-native';
import { dayMarks, monthGrid, type Day, type GridDay, type Month, type SaleCalendar } from '@whensale/core';
import { tap } from '@/components/Controls';
import { Icon, Star } from '@/components/Icon';
import { Twinkle } from '@/components/Sparkle';
import { PinkSurface } from '@/components/Surface';
import { Text } from '@/components/Text';
import { t } from '@/i18n';
import { fullDate, monthTitle, weekdayInitials } from '@/lib/format';
import { brand, useTheme } from '@/theme';

/** The violet that marks a promo code, in the month view and its legend. */
export const CODE_DOT = '#8B5CF6';

const CELL = 44;
const DISC = 38;

function usePeriodColour(): string {
  const { dark } = useTheme();
  return dark ? 'rgba(255,92,168,0.22)' : '#FFE0EC';
}

interface DayCellProps {
  cell: GridDay;
  calendar: SaleCalendar;
  selected: boolean;
  today: boolean;
  onSelect: (day: Day) => void;
}

function DayCell({ cell, calendar, selected, today, onSelect }: DayCellProps) {
  const { colors } = useTheme();
  const period = usePeriodColour();
  const marks = dayMarks(calendar, cell.day);
  const number = String(Number(cell.day.slice(8)));
  const label = fullDate(cell.day);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={selected ? t('daySelected', { date: label }) : label}
      accessibilityState={{ selected }}
      onPress={() => {
        tap();
        onSelect(cell.day);
      }}
      style={{ flex: 1, height: CELL, alignItems: 'center' }}
    >
      {marks.inPeriod && (
        <View
          style={{
            position: 'absolute',
            top: 0,
            height: DISC,
            left: marks.periodStarts ? 4 : 0,
            right: marks.periodEnds ? 4 : 0,
            backgroundColor: period,
            borderTopLeftRadius: marks.periodStarts ? DISC / 2 : 0,
            borderBottomLeftRadius: marks.periodStarts ? DISC / 2 : 0,
            borderTopRightRadius: marks.periodEnds ? DISC / 2 : 0,
            borderBottomRightRadius: marks.periodEnds ? DISC / 2 : 0,
          }}
        />
      )}
      {selected ? (
        <>
          <PinkSurface
            radius={DISC / 2}
            glitter={0.8}
            style={{
              width: DISC,
              height: DISC,
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 8px 16px rgba(224,5,122,0.4)',
            }}
          >
            <Text weight="extrabold" size={15} color={brand.white} tabular maxFontSizeMultiplier={1}>
              {number}
            </Text>
          </PinkSurface>
          <Twinkle right={-2} top={-6} size={14} phase={0.3} color={brand.hotPink} />
        </>
      ) : (
        <View
          style={{
            width: DISC,
            height: DISC,
            borderRadius: DISC / 2,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: today ? 1.5 : 0,
            borderColor: brand.action,
          }}
        >
          <Text
            weight={cell.inMonth ? 'bold' : 'medium'}
            size={15}
            color={cell.inMonth ? colors.ink : colors.secondary}
            tabular
            maxFontSizeMultiplier={1}
            style={{ opacity: cell.inMonth ? 1 : 0.75 }}
          >
            {number}
          </Text>
        </View>
      )}
      {!selected && (marks.saleStarts || marks.code) && (
        <View style={{ position: 'absolute', bottom: 0, flexDirection: 'row', gap: 3 }}>
          {marks.saleStarts && <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: brand.hotPink }} />}
          {marks.code && <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: CODE_DOT }} />}
        </View>
      )}
    </Pressable>
  );
}

function StepButton({ icon, label, onPress }: { icon: 'back' | 'chevronRight'; label: string; onPress?: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      hitSlop={4}
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={{
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.blush,
        opacity: onPress ? 1 : 0.4,
      }}
    >
      <Icon name={icon} size={20} color={colors.deepPink} />
    </Pressable>
  );
}

function LegendItem({ label, children }: { label: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {children}
      <Text weight="semibold" size={12.5} color={colors.secondary}>
        {label}
      </Text>
    </View>
  );
}

interface MonthCardProps {
  month: Month;
  calendar: SaleCalendar;
  selected: Day;
  today: Day;
  /** 0 when the week starts on Sunday, 1 for Monday. */
  firstWeekday: 0 | 1;
  onSelect: (day: Day) => void;
  /** Left out when there is no earlier month to show. */
  onPrevious?: () => void;
  onNext?: () => void;
}

/** One month as a grid: sale periods as bands, starts and codes as dots, the chosen day in hot pink. */
export function MonthCard({ month, calendar, selected, today, firstWeekday, onSelect, onPrevious, onNext }: MonthCardProps) {
  const { colors } = useTheme();
  const period = usePeriodColour();
  const weeks = monthGrid(month, firstWeekday);
  return (
    <View
      style={{
        marginHorizontal: 16,
        paddingTop: 14,
        paddingHorizontal: 12,
        paddingBottom: 14,
        borderRadius: 32,
        backgroundColor: colors.card,
        boxShadow: `0 10px 24px ${colors.shadow}`,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 1 }}>
          <Text accessibilityRole="header" weight="extrabold" size={20} tracking={-0.6} numberOfLines={1}>
            {monthTitle(month.year, month.month)}
          </Text>
          <Star size={13} color={brand.hotPink} />
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <StepButton icon="back" label={t('previousMonth')} onPress={onPrevious} />
          <StepButton icon="chevronRight" label={t('nextMonth')} onPress={onNext} />
        </View>
      </View>

      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', marginTop: 12 }}>
        {weekdayInitials(firstWeekday).map((initial, index) => (
          <Text key={index} weight="bold" size={12} color={colors.secondary} align="center" style={{ flex: 1 }}>
            {initial}
          </Text>
        ))}
      </View>

      <View style={{ marginTop: 8, gap: 2 }}>
        {weeks.map((week) => (
          <View key={week[0]!.day} style={{ flexDirection: 'row' }}>
            {week.map((cell) => (
              <DayCell
                key={cell.day}
                cell={cell}
                calendar={calendar}
                selected={cell.day === selected}
                today={cell.day === today}
                onSelect={onSelect}
              />
            ))}
          </View>
        ))}
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4, paddingHorizontal: 6, marginTop: 8 }}>
        <LegendItem label={t('legendSaleStarts')}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: brand.hotPink }} />
        </LegendItem>
        <LegendItem label={t('legendCode')}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: CODE_DOT }} />
        </LegendItem>
        <LegendItem label={t('legendPeriod')}>
          <View style={{ width: 18, height: 8, borderRadius: 4, backgroundColor: period }} />
        </LegendItem>
      </View>
    </View>
  );
}
