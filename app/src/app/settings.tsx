import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CATEGORIES, type Language } from '@whensale/core';
import { IconButton, Toggle, tap } from '@/components/Controls';
import { Icon, type IconName } from '@/components/Icon';
import { CountrySheet } from '@/components/ShopPicker';
import { OptionSheet, Sheet, SheetRow, type SheetOption } from '@/components/Sheets';
import { Screen } from '@/components/Surface';
import { Text } from '@/components/Text';
import { currentLanguage, t } from '@/i18n';
import type { StringKey } from '@/i18n/en';
import { alertsPermission, askForAlerts } from '@/lib/reminders';
import { useSettings, type AlertPreferences, type Appearance } from '@/state/store';
import { useTheme } from '@/theme';

const SITE = 'https://whensale.net';
const CONTACT = 'hello@whensale.net';
/** The app's page in the App Store, opened on its "write a review" sheet. */
const REVIEW_URL = 'https://apps.apple.com/app/id6852205105?action=write-review';

/** Each language under its own name, so it can be found by someone who cannot read the current one. */
const LANGUAGE_NAMES: Record<Language, string> = {
  en: 'English',
  es: 'Español',
  fr: 'Français',
  it: 'Italiano',
  de: 'Deutsch',
};

const ALERTS: { key: keyof AlertPreferences; icon: IconName; title: StringKey }[] = [
  { key: 'saleStarts', icon: 'sparkle', title: 'alertSaleStarts' },
  { key: 'endingSoon', icon: 'clock', title: 'alertEndingSoon' },
  { key: 'newCode', icon: 'tag', title: 'alertNewCode' },
];

/** `legal` pages exist in every language of the app, German included. The help page is in English only. */
const LINKS: { label: StringKey; path: string; legal: boolean }[] = [
  { label: 'howWeCheck', path: '/terms/#accuracy', legal: true },
  { label: 'affiliateLinks', path: '/privacy/#links', legal: true },
  { label: 'privacy', path: '/privacy/', legal: true },
  { label: 'terms', path: '/terms/', legal: true },
];

/** The address of a page of the website, in the language the app is shown in where the page has one. */
function siteUrl(path: string, legal: boolean, language: Language): string {
  return `${SITE}${legal && language !== 'en' ? `/${language}` : ''}${path}`;
}

type Choosing = 'country' | 'language' | 'categories' | 'appearance' | null;

function SectionLabel({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text
      accessibilityRole="header"
      weight="extrabold"
      size={12}
      tracking={1.2}
      uppercase
      color={colors.deepPink}
      style={{ marginTop: 24, marginBottom: 10, paddingHorizontal: 24 }}
    >
      {children}
    </Text>
  );
}

function Card({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        marginHorizontal: 16,
        paddingVertical: 4,
        paddingHorizontal: 16,
        borderRadius: 28,
        backgroundColor: colors.card,
        boxShadow: `0 10px 24px ${colors.shadow}`,
      }}
    >
      {children}
    </View>
  );
}

interface RowProps {
  icon: IconName;
  label: string;
  last?: boolean;
  /** What is chosen now. With it the row is a button that opens the choice. */
  value?: string;
  onPress?: () => void;
  /** A switch, for a row that is not a button. */
  children?: ReactNode;
}

function Row({ icon, label, last, value, onPress, children }: RowProps) {
  const { colors } = useTheme();
  const content = (
    <>
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: 11,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.blush,
        }}
      >
        <Icon name={icon} size={17} color={colors.deepPink} strokeWidth={2} />
      </View>
      <Text weight="bold" size={15} tracking={-0.2} numberOfLines={1} style={{ flex: 1, minWidth: 48 }}>
        {label}
      </Text>
      {value !== undefined && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '66%' }}>
          <Text weight="semibold" size={14} color={colors.secondary} numberOfLines={1} style={{ flexShrink: 1 }}>
            {value}
          </Text>
          <Icon name="chevronRight" size={14} color={colors.secondary} strokeWidth={2.4} />
        </View>
      )}
      {children}
    </>
  );
  const style = {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: last ? 0 : 1,
    borderBottomColor: colors.hairline,
  } as const;
  if (!onPress) return <View style={style}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      onPress={() => {
        tap();
        onPress();
      }}
      style={style}
    >
      {content}
    </Pressable>
  );
}

export default function SettingsScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const country = useSettings((state) => state.country) ?? 'GB';
  const setCountry = useSettings((state) => state.setCountry);
  const followed = useSettings((state) => state.followed);
  const categories = useSettings((state) => state.categories);
  const toggleCategory = useSettings((state) => state.toggleCategory);
  const alerts = useSettings((state) => state.alerts);
  const setAlert = useSettings((state) => state.setAlert);
  const appearance = useSettings((state) => state.appearance);
  const setAppearance = useSettings((state) => state.setAppearance);
  const language = useSettings((state) => state.language);
  const setLanguage = useSettings((state) => state.setLanguage);

  const [choosing, setChoosing] = useState<Choosing>(null);
  const [blocked, setBlocked] = useState(false);
  const close = () => setChoosing(null);

  // Alerts can be switched off for the whole app in the phone's own settings.
  useEffect(() => {
    let current = true;
    alertsPermission()
      .then((permission) => {
        if (current) setBlocked(permission === 'denied');
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, []);

  const changeAlert = (key: keyof AlertPreferences, on: boolean) => {
    setAlert(key, on);
    if (!on) return;
    // The first alert switched on is when the phone asks for permission.
    askForAlerts()
      .then(alertsPermission)
      .then((permission) => setBlocked(permission === 'denied'))
      .catch(() => undefined);
  };

  const appearances: SheetOption<Appearance>[] = [
    { value: 'system', label: t('appearance_system') },
    { value: 'light', label: t('appearance_light') },
    { value: 'dark', label: t('appearance_dark') },
  ];
  const languages: SheetOption<Language | null>[] = [
    { value: null, label: t('languagePhone') },
    ...(Object.keys(LANGUAGE_NAMES) as Language[]).map((code) => ({ value: code, label: LANGUAGE_NAMES[code] })),
  ];
  const anyAlert = alerts.saleStarts || alerts.endingSoon || alerts.newCode;
  // What the phone itself reports, with the build in brackets: "1.0.0 (7)". A browser knows only the app's own number.
  const version = Application.nativeApplicationVersion
    ? `${Application.nativeApplicationVersion}${Application.nativeBuildVersion ? ` (${Application.nativeBuildVersion})` : ''}`
    : Constants.expoConfig?.version;
  const open = (url: string) => {
    Linking.openURL(url).catch(() => undefined);
  };

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }}>
        <View style={{ paddingHorizontal: 16 }}>
          <IconButton icon="back" label={t('back')} onPress={() => router.back()} />
        </View>
        <Text
          accessibilityRole="header"
          weight="extrabold"
          size={38}
          tracking={-1.3}
          lineHeight={42}
          style={{ marginTop: 12, paddingHorizontal: 24 }}
        >
          {t('settings')}
        </Text>

        <SectionLabel>{t('alerts')}</SectionLabel>
        <Card>
          {ALERTS.map((alert, index) => (
            <Row key={alert.key} icon={alert.icon} label={t(alert.title)} last={index === ALERTS.length - 1}>
              <Toggle value={alerts[alert.key]} onChange={(on) => changeAlert(alert.key, on)} label={t(alert.title)} />
            </Row>
          ))}
        </Card>
        {blocked && anyAlert && (
          <View style={{ paddingHorizontal: 24, marginTop: 10 }}>
            <Text size={13} lineHeight={19} color={colors.secondary}>
              {t('alertsOffNote')}
            </Text>
            <Pressable
              accessibilityRole="link"
              hitSlop={8}
              onPress={() => {
                Linking.openSettings().catch(() => undefined);
              }}
              style={{ marginTop: 4, alignSelf: 'flex-start' }}
            >
              <Text weight="bold" size={13} color={colors.deepPink}>
                {t('openPhoneSettings')}
              </Text>
            </Pressable>
          </View>
        )}

        <SectionLabel>{t('sectionShopping')}</SectionLabel>
        <Card>
          <Row icon="globe" label={t('country')} value={t(`country_${country}`)} onPress={() => setChoosing('country')} />
          <Row
            icon="speech"
            label={t('languageLabel')}
            value={language ? LANGUAGE_NAMES[language] : t('languagePhone')}
            onPress={() => setChoosing('language')}
          />
          <Row
            icon="grid"
            label={t('categoriesLabel')}
            value={
              categories.length === 0
                ? t('filterAll')
                : t('countOf', { count: categories.length, total: CATEGORIES.length })
            }
            onPress={() => setChoosing('categories')}
          />
          <Row
            icon="bolt"
            label={t('appearance')}
            value={t(`appearance_${appearance}`)}
            onPress={() => setChoosing('appearance')}
            last
          />
        </Card>

        <SectionLabel>{t('sectionAbout')}</SectionLabel>
        <Card>
          <Row icon="heart" label={t('rateApp')} value="" onPress={() => open(REVIEW_URL)} />
          <Row
            icon="share"
            label={t('shareApp')}
            value=""
            onPress={() => {
              Share.share({ message: `${t('shareAppText')}\n${SITE}` }).catch(() => undefined);
            }}
          />
          <Row icon="shield" label={t('helpPage')} value="" onPress={() => open(siteUrl('/support/', false, currentLanguage()))} />
          <Row
            icon="speech"
            label={t('contactSupport')}
            value=""
            onPress={() => open(`mailto:${CONTACT}`)}
            last={version === undefined}
          />
          {version !== undefined && (
            <Row icon="tag" label={t('version')} last>
              <Text weight="semibold" size={14} color={colors.secondary}>
                {version}
              </Text>
            </Row>
          )}
        </Card>

        <View
          style={{
            marginTop: 22,
            paddingHorizontal: 20,
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'center',
            columnGap: 18,
          }}
        >
          {LINKS.map((link) => (
            <Pressable
              key={link.label}
              accessibilityRole="link"
              onPress={() => {
                Linking.openURL(siteUrl(link.path, link.legal, currentLanguage())).catch(() => undefined);
              }}
              style={{ height: 44, justifyContent: 'center' }}
            >
              <Text weight="bold" size={13}>
                {t(link.label)}
              </Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <CountrySheet
        visible={choosing === 'country'}
        selected={country}
        onSelect={setCountry}
        onClose={close}
        note={followed.length > 0 ? t('countryChangeNote') : undefined}
      />
      <OptionSheet
        visible={choosing === 'language'}
        title={t('languageLabel')}
        options={languages}
        selected={language}
        onSelect={setLanguage}
        onClose={close}
      />
      <OptionSheet
        visible={choosing === 'appearance'}
        title={t('appearance')}
        options={appearances}
        selected={appearance}
        onSelect={setAppearance}
        onClose={close}
      />
      <Sheet visible={choosing === 'categories'} title={t('categoriesLabel')} note={t('categoriesNote')} onClose={close}>
        {CATEGORIES.map((category, index) => (
          <SheetRow key={category} label={t(`category_${category}`)} last={index === CATEGORIES.length - 1}>
            <Toggle
              value={categories.includes(category)}
              onChange={() => toggleCategory(category)}
              label={t(`category_${category}`)}
            />
          </SheetRow>
        ))}
      </Sheet>
    </Screen>
  );
}
