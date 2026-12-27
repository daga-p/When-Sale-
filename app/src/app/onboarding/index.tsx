import { router } from 'expo-router';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Logo, Pill, PrimaryButton } from '@/components/Controls';
import { Icon } from '@/components/Icon';
import { Floaty, Holo, Twinkle } from '@/components/Sparkle';
import { PinkFill } from '@/components/Surface';
import { Text } from '@/components/Text';
import { UnicornPeek, peekRise } from '@/components/Unicorn';
import { t } from '@/i18n';
import { brand, useTheme } from '@/theme';

/** The artwork is drawn for a 390 point wide phone and scaled to fit others. */
const ART = { width: 390, height: 470 };

/**
 * Three example cards, to show what the app does before a word is read.
 * They name a kind of shop and never a real one: the discounts are made up,
 * and an invented offer must not be put in a real shop's mouth.
 */
function Artwork() {
  return (
    <View style={{ width: ART.width, height: ART.height }}>
      <Twinkle left={28} top={52} size={30} phase={0.2} />
      <Twinkle left={334} top={30} size={22} phase={1.1} />
      <Twinkle left={338} top={260} size={34} phase={1.8} />
      <Twinkle left={22} top={332} size={18} phase={0.6} />
      <Twinkle left={176} top={44} size={14} phase={2.2} />
      <Twinkle left={356} top={156} size={14} phase={0.9} />
      <Twinkle left={12} top={186} size={16} phase={1.5} />
      <Twinkle left={250} top={378} size={14} phase={2} />
      <Twinkle left={120} top={390} size={10} phase={1.2} />

      <View
        style={{
          position: 'absolute',
          left: 196,
          top: 52,
          width: 172,
          height: 150,
          borderRadius: 30,
          backgroundColor: brand.ink,
          paddingVertical: 16,
          paddingHorizontal: 18,
          transform: [{ rotate: '7deg' }],
          boxShadow: '0 22px 44px rgba(80,0,40,0.4)',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text weight="bold" size={14} color={brand.white} maxFontSizeMultiplier={1}>
            {t('category_fashion')}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: brand.hotPink }} />
            <Text weight="bold" size={11.5} color={brand.bubblegum} maxFontSizeMultiplier={1}>
              {t('live')}
            </Text>
          </View>
        </View>
        <View style={{ width: 200, marginTop: 12 }}>
          <Text weight="extrabold" size={48} tracking={-2.4} lineHeight={48} color="#FF7DB8" maxFontSizeMultiplier={1}>
            −40%
          </Text>
        </View>
      </View>

      <Floaty style={{ position: 'absolute', left: 22, top: 156, width: 248, height: 204 }}>
        <View
          style={{
            flex: 1,
            borderRadius: 34,
            backgroundColor: brand.white,
            paddingVertical: 20,
            paddingHorizontal: 22,
            transform: [{ rotate: '-5deg' }],
            boxShadow: '0 26px 54px rgba(80,0,40,0.38)',
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: brand.blush,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="sparkle" size={18} color={brand.deep} strokeWidth={2} />
            </View>
            <Text weight="bold" size={15} color={brand.ink} maxFontSizeMultiplier={1}>
              {t('category_beauty')}
            </Text>
          </View>
          <View style={{ width: 300, marginTop: 12 }}>
            <Text weight="extrabold" size={74} tracking={-3.7} lineHeight={74} color={brand.action} maxFontSizeMultiplier={1}>
              −20%
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
            <Pill tone="holo" icon="tag" holo={<Holo />}>
              GLOW20
            </Pill>
            <View style={{ height: 26, paddingHorizontal: 10, borderRadius: 13, justifyContent: 'center', backgroundColor: brand.blush }}>
              <Text weight="bold" size={12} color={brand.deep} maxFontSizeMultiplier={1}>
                {t('endsSunday')}
              </Text>
            </View>
          </View>
        </View>
      </Floaty>

      <View
        style={{
          position: 'absolute',
          left: 212,
          top: 352,
          height: 56,
          borderRadius: 28,
          backgroundColor: '#FFD6E7',
          paddingLeft: 8,
          paddingRight: 18,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          transform: [{ rotate: '-3deg' }],
          boxShadow: '0 16px 32px rgba(80,0,40,0.3)',
        }}
      >
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: brand.action, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="tag" size={18} color={brand.white} strokeWidth={2.2} />
        </View>
        <View>
          <Text weight="bold" size={13} lineHeight={16} color={brand.ink} maxFontSizeMultiplier={1}>
            {t('category_jewellery')} −30%
          </Text>
          <Text weight="semibold" size={13} lineHeight={16} color={brand.secondary} maxFontSizeMultiplier={1}>
            {t('endsTonight')}
          </Text>
        </View>
      </View>
    </View>
  );
}

/** How wide the unicorn that looks over the sheet is at most, and the size under which it is left out. */
const PEEK = 128;
const SMALLEST_PEEK = 72;
/** Where the cards on the artwork's left side end, in the artwork's own points. */
const CARDS_END = 362;

export default function WelcomeScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const sheetHeight = 316 + Math.max(insets.bottom, 22);
  const headerHeight = insets.top + 26 + 40;
  const room = height - sheetHeight - headerHeight;
  const scale = Math.min(1, width / ART.width, Math.max(0.5, room / (ART.height - 40)));
  // The unicorn takes the free band between the cards and the sheet: as large as fits there, and
  // not at all on a phone too short to leave it room.
  const band = room - CARDS_END * scale + 8;
  const peek = Math.min(PEEK, Math.floor((band * 100) / peekRise(100)));
  const peekFits = peek >= SMALLEST_PEEK;

  return (
    <View style={{ flex: 1, backgroundColor: brand.surface[1] }}>
      <PinkFill />
      <View style={{ paddingTop: insets.top + 26, alignItems: 'center' }}>
        <Logo size={40} textSize={21} onPink />
      </View>
      <View style={{ alignItems: 'center' }}>
        <View style={{ width: ART.width * scale, height: ART.height * scale }}>
          <View style={{ transform: [{ scale }], transformOrigin: 'top left' }}>
            <Artwork />
          </View>
        </View>
      </View>

      {/* The unicorn looks over the top of the sheet, on the side the artwork leaves free, and the sheet hides the rest of it. */}
      {peekFits && (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: sheetHeight, height: 0 }}>
          <UnicornPeek size={peek} glow={false} mood="awake" style={{ top: -peekRise(peek), left: 26, right: undefined }} />
        </View>
      )}

      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: sheetHeight,
          backgroundColor: colors.card,
          borderTopLeftRadius: 40,
          borderTopRightRadius: 40,
          paddingTop: 30,
          paddingHorizontal: 28,
          boxShadow: '0 -16px 40px rgba(120,0,60,0.22)',
        }}
      >
        <Text accessibilityRole="header" weight="extrabold" size={36} tracking={-1.3} lineHeight={38} maxFontSizeMultiplier={1.1}>
          {t('welcomeTitleStart')}
          <Text weight="extrabold" size={36} tracking={-1.3} color={brand.action} maxFontSizeMultiplier={1.1}>
            {t('welcomeTitleAccent')}
          </Text>
        </Text>
        <Text size={16} lineHeight={24} color={colors.secondary} style={{ marginTop: 14 }}>
          {t('welcomeBody')}
        </Text>
        <View style={{ position: 'absolute', left: 24, right: 24, bottom: Math.max(insets.bottom, 22) + 14 }}>
          <PrimaryButton label={t('getStarted')} onPress={() => router.push('/onboarding/categories')} />
        </View>
      </View>
    </View>
  );
}
