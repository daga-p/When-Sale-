import { router } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PrimaryButton, StepHeader } from '@/components/Controls';
import { ShopPicker } from '@/components/ShopPicker';
import { BottomFade, Screen } from '@/components/Surface';
import { Text } from '@/components/Text';
import { useFeed } from '@/data/feed';
import { t, tn } from '@/i18n';
import { useNow } from '@/lib/now';
import { useSettings } from '@/state/store';

export default function ShopsStep() {
  const insets = useSafeAreaInsets();
  const { feed } = useFeed();
  const now = useNow();
  const followed = useSettings((state) => state.followed.length);
  const finish = useSettings((state) => state.finishOnboarding);
  const bottom = Math.max(insets.bottom, 28);

  const skip = () => {
    finish();
    router.replace('/');
  };

  return (
    <Screen>
      <View style={{ paddingTop: insets.top + 20 }}>
        <StepHeader step={2} onBack={() => router.back()} onSkip={skip} />
      </View>
      <Text
        accessibilityRole="header"
        weight="extrabold"
        size={36}
        tracking={-1.3}
        lineHeight={38}
        maxFontSizeMultiplier={1.1}
        style={{ paddingHorizontal: 24, marginTop: 26, marginBottom: 20 }}
      >
        {t('shopsTitle')}
      </Text>
      <ShopPicker shops={feed.shops} promotions={feed.promotions} now={now} bottomSpace={bottom + 90} quickFollow={10} />
      <BottomFade height={bottom + 100} />
      <View style={{ position: 'absolute', left: 24, right: 24, bottom }}>
        <PrimaryButton
          label={followed > 0 ? tn('followShops', followed) : t('continue')}
          onPress={() => router.push('/onboarding/alerts')}
        />
      </View>
    </Screen>
  );
}
