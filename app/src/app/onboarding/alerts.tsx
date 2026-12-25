import { router } from 'expo-router';
import { Image, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PrimaryButton, StepHeader, TextButton, Toggle } from '@/components/Controls';
import { Icon, type IconName } from '@/components/Icon';
import { Floaty, Twinkle } from '@/components/Sparkle';
import { PinkFill } from '@/components/Surface';
import { Text } from '@/components/Text';
import { t } from '@/i18n';
import type { StringKey } from '@/i18n/en';
import { askForAlerts } from '@/lib/reminders';
import { useSettings, type AlertPreferences } from '@/state/store';
import { brand, useTheme } from '@/theme';

const KINDS: { key: keyof AlertPreferences; icon: IconName; title: StringKey; hint: StringKey }[] = [
  { key: 'saleStarts', icon: 'sparkle', title: 'alertSaleStarts', hint: 'alertSaleStartsHint' },
  { key: 'endingSoon', icon: 'clock', title: 'alertEndingSoon', hint: 'alertEndingSoonHint' },
  { key: 'newCode', icon: 'tag', title: 'alertNewCode', hint: 'alertNewCodeHint' },
];

/**
 * What an alert will look like, before the phone asks for permission. The card
 * may grow by a line or two in the longer languages: there is room under it.
 */
function ExampleAlert() {
  return (
    <View style={{ height: 150, marginTop: 14 }}>
      <Twinkle left={24} top={0} size={22} phase={0.3} />
      <Twinkle right={18} top={-4} size={28} phase={1.2} />
      <Twinkle left={190} top={-12} size={10} phase={2} />
      <View style={{ position: 'absolute', left: 54, right: 54, top: 16, height: 60, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.35)' }} />
      <View style={{ position: 'absolute', left: 40, right: 40, top: 28, height: 70, borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.6)' }} />
      <Floaty style={{ position: 'absolute', left: 24, right: 24, top: 44 }}>
        <View
          style={{
            borderRadius: 28,
            backgroundColor: brand.white,
            paddingVertical: 14,
            paddingHorizontal: 16,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            boxShadow: '0 24px 48px rgba(80,0,40,0.35)',
          }}
        >
          <Image source={require('@/assets/images/logo-mark.png')} style={{ width: 44, height: 44, borderRadius: 12 }} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
              <Text weight="extrabold" size={14.5} tracking={-0.2} color={brand.ink} numberOfLines={2} style={{ flex: 1 }} maxFontSizeMultiplier={1.1}>
                {t('sampleAlertTitle')}
              </Text>
              <Text weight="semibold" size={12} color={brand.secondary} maxFontSizeMultiplier={1.1}>
                {t('now')}
              </Text>
            </View>
            <Text size={13.5} lineHeight={18} color={brand.secondary} numberOfLines={3} style={{ marginTop: 2 }} maxFontSizeMultiplier={1.1}>
              {t('sampleAlertBody')}
            </Text>
          </View>
        </View>
      </Floaty>
    </View>
  );
}

export default function AlertsStep() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const alerts = useSettings((state) => state.alerts);
  const setAlert = useSettings((state) => state.setAlert);
  const finish = useSettings((state) => state.finishOnboarding);

  const done = () => {
    finish();
    router.dismissTo('/');
  };

  const turnOn = async () => {
    // The phone's own permission question comes only after alerts were asked for here.
    await askForAlerts().catch(() => false);
    done();
  };

  return (
    <View style={{ flex: 1, backgroundColor: brand.surface[1] }}>
      <PinkFill />
      <ScrollView
        bounces={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 20 }}
      >
        <StepHeader step={3} onBack={() => router.back()} onSkip={done} onPink />
        <ExampleAlert />
        <View
          style={{
            flexGrow: 1,
            marginTop: 30,
            backgroundColor: colors.card,
            borderTopLeftRadius: 40,
            borderTopRightRadius: 40,
            paddingTop: 30,
            paddingHorizontal: 24,
            paddingBottom: Math.max(insets.bottom, 22),
            boxShadow: '0 -16px 40px rgba(120,0,60,0.22)',
          }}
        >
          <Text accessibilityRole="header" weight="extrabold" size={38} tracking={-1.3} lineHeight={40} style={{ paddingHorizontal: 4 }} maxFontSizeMultiplier={1.1}>
            {t('alertsTitleStart')}
            <Text weight="extrabold" size={38} tracking={-1.3} color={brand.action} maxFontSizeMultiplier={1.1}>
              {t('alertsTitleAccent')}
            </Text>
            {t('alertsTitleEnd')}
          </Text>
          <Text size={15.5} lineHeight={22} color={colors.secondary} style={{ marginTop: 12, paddingHorizontal: 4 }}>
            {t('alertsBody')}
          </Text>

          <View style={{ marginTop: 16, borderRadius: 26, borderWidth: 1.5, borderColor: colors.hairline, paddingHorizontal: 14, paddingVertical: 2 }}>
            {KINDS.map((kind, index) => (
              <View
                key={kind.key}
                style={{
                  height: 62,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 13,
                  borderBottomWidth: index === KINDS.length - 1 ? 0 : 1,
                  borderBottomColor: colors.hairline,
                }}
              >
                <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: colors.blush, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={kind.icon} color={colors.deepPink} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text weight="bold" size={15.5} tracking={-0.2} numberOfLines={1}>
                    {t(kind.title)}
                  </Text>
                  <Text size={13} lineHeight={17} color={colors.secondary} numberOfLines={2} style={{ marginTop: 1 }}>
                    {t(kind.hint)}
                  </Text>
                </View>
                <Toggle value={alerts[kind.key]} onChange={(value) => setAlert(kind.key, value)} label={t(kind.title)} />
              </View>
            ))}
          </View>

          <View style={{ flexGrow: 1, minHeight: 20 }} />
          <PrimaryButton label={t('turnOnAlerts')} icon="bell" onPress={() => void turnOn()} />
          <TextButton label={t('maybeLater')} onPress={done} />
        </View>
      </ScrollView>
    </View>
  );
}
