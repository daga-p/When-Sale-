import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Orb } from '@/components/ComingSoon';
import { IconButton } from '@/components/Controls';
import { Screen } from '@/components/Surface';
import { Text } from '@/components/Text';
import { t } from '@/i18n';
import { useTheme } from '@/theme';

/** The alerts list and Settings are designed but not built yet. Their buttons land here. */
export default function SoonScreen() {
  const { what } = useLocalSearchParams<{ what?: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const alerts = what === 'alerts';
  return (
    <Screen>
      <View style={{ paddingTop: insets.top + 16, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <IconButton icon="close" label={t('back')} onPress={() => router.back()} />
        <Text accessibilityRole="header" weight="extrabold" size={28} tracking={-1}>
          {t(alerts ? 'alerts' : 'settings')}
        </Text>
      </View>
      <View style={{ flex: 1, justifyContent: 'center', paddingBottom: 80 }}>
        <Orb icon={alerts ? 'bell' : 'sliders'} />
        <View style={{ paddingHorizontal: 36, marginTop: 20 }}>
          <Text weight="extrabold" size={30} tracking={-1.1} align="center">
            {t('comingTitle')}
          </Text>
          <Text size={16} lineHeight={24} color={colors.secondary} align="center" style={{ marginTop: 12 }}>
            {t(alerts ? 'comingAlerts' : 'comingSettings')}
          </Text>
        </View>
      </View>
    </Screen>
  );
}
