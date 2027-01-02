import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans/800ExtraBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useSyncExternalStore } from 'react';
import { countryForRegion, type CountryCode, type Language } from '@whensale/core';
import { deviceLanguage, deviceRegion } from '@/i18n';
import { useAlertsSync, useAlertTaps } from '@/lib/push';
import { useSettings } from '@/state/store';
import { AppThemeProvider, useTheme } from '@/theme';
import { useDealsWidget } from '@/widget/sync';

void SplashScreen.preventAutoHideAsync();

const COUNTRY_BY_LANGUAGE: Record<Language, CountryCode> = { en: 'GB', es: 'ES', fr: 'FR', it: 'IT', de: 'DE' };

/** True once the saved choices have been read from the phone. */
function useSettingsReady(): boolean {
  return useSyncExternalStore(
    (notify) => useSettings.persist.onFinishHydration(notify),
    () => useSettings.persist.hasHydrated(),
    () => false,
  );
}

function Screens() {
  const { colors, dark } = useTheme();
  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.groundBottom } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
        <Stack.Screen name="promo/[id]" />
        <Stack.Screen name="shop/[id]" />
        <Stack.Screen name="search" options={{ animation: 'fade' }} />
        <Stack.Screen name="settings" />
        <Stack.Screen name="alerts" options={{ presentation: 'modal' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  const settingsReady = useSettingsReady();
  const chosenLanguage = useSettings((state) => state.language);
  // A font that fails to load must not leave the app on its splash screen.
  const ready = settingsReady && (fontsLoaded || fontError !== null);
  useAlertsSync(settingsReady);
  useAlertTaps(ready);

  useEffect(() => {
    if (!settingsReady) return;
    // First launch: start in the phone's own country when it is one the app covers.
    if (useSettings.getState().country === null) {
      useSettings.getState().setCountry(countryForRegion(deviceRegion) ?? COUNTRY_BY_LANGUAGE[deviceLanguage]);
    }
  }, [settingsReady]);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  useDealsWidget(settingsReady);

  if (!ready) return null;

  // A new language draws every screen again, so no word of the old one is left behind.
  return (
    <AppThemeProvider key={chosenLanguage ?? 'phone'}>
      <Screens />
    </AppThemeProvider>
  );
}
