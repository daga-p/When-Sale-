import { router } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Logo } from '@/components/Controls';
import { ShopPicker } from '@/components/ShopPicker';
import { BottomFade, Screen } from '@/components/Surface';
import { TAB_BAR_SPACE } from '@/components/TabBar';
import { Text } from '@/components/Text';
import { useFeed } from '@/data/feed';
import { t } from '@/i18n';
import { useNow } from '@/lib/now';

/** Every shop in the chosen country, to follow or unfollow. */
export default function ShopsScreen() {
  const insets = useSafeAreaInsets();
  const { feed } = useFeed();
  const now = useNow();
  return (
    <Screen>
      <View style={{ paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 14 }}>
        <Logo />
        <Text accessibilityRole="header" weight="extrabold" size={42} tracking={-1.5} lineHeight={46} style={{ marginTop: 3 }}>
          {t('tabShops')}
        </Text>
      </View>
      <ShopPicker
        shops={feed.shops}
        promotions={feed.promotions}
        now={now}
        bottomSpace={TAB_BAR_SPACE + insets.bottom}
        followingFilter
        onOpenShop={(shop) => router.push({ pathname: '/shop/[id]', params: { id: shop.id } })}
      />
      <BottomFade />
    </Screen>
  );
}
