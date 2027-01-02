import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '@/i18n';
import { brand, useTheme } from '@/theme';
import { Logo } from './Controls';
import { Icon, type IconName } from './Icon';
import { Floaty, Sweep, Twinkle } from './Sparkle';
import { PinkFill, Screen } from './Surface';
import { Text } from './Text';
import { Unicorn } from './Unicorn';

interface OrbProps {
  icon: IconName;
}

/** The glitter ball of an empty state: the unicorn stands in it, and a small badge carries the state's icon. */
export function Orb({ icon }: OrbProps) {
  return (
    <View style={{ height: 170, alignItems: 'center' }}>
      <View style={{ width: 240, height: 170 }}>
        <Floaty
          style={{
            position: 'absolute',
            left: 40,
            top: 0,
            width: 160,
            height: 160,
            borderRadius: 80,
            boxShadow: '0 24px 48px rgba(224,5,122,0.35), inset 0 2px 0 rgba(255,255,255,0.35)',
          }}
        >
          <View style={{ flex: 1, borderRadius: 80, overflow: 'hidden' }}>
            <PinkFill />
            <Sweep left="66%" width="22%" strength={0.25} />
          </View>
          <Unicorn size={150} style={{ position: 'absolute', left: 4, top: 12 }} />
          <View
            style={{
              position: 'absolute',
              right: -6,
              bottom: 2,
              width: 50,
              height: 50,
              borderRadius: 25,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: brand.white,
              boxShadow: '0 8px 18px rgba(120,0,60,0.28)',
            }}
          >
            <Icon name={icon} size={24} color={brand.action} strokeWidth={2.2} />
          </View>
        </Floaty>
        <Twinkle left={9} top={14} size={22} phase={0.4} color={brand.hotPink} />
        <Twinkle left={217} top={36} size={30} phase={1.5} color={brand.hotPink} />
        <Twinkle left={-5} top={118} size={14} phase={0.9} color={brand.hotPink} />
        <Twinkle left={225} top={128} size={16} phase={2} color={brand.hotPink} />
        <Twinkle left={187} top={-8} size={12} phase={2.1} color={brand.hotPink} />
      </View>
    </View>
  );
}

interface ComingSoonProps {
  title: string;
  body: string;
  icon: IconName;
}

/** An honest placeholder for a tab that has not been built yet. */
export function ComingSoon({ title, body, icon }: ComingSoonProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Screen>
      <View style={{ paddingTop: insets.top + 16, paddingHorizontal: 20 }}>
        <Logo />
        <Text accessibilityRole="header" weight="extrabold" size={42} tracking={-1.5} lineHeight={46} style={{ marginTop: 3 }}>
          {title}
        </Text>
      </View>
      <View style={{ flex: 1, justifyContent: 'center', paddingBottom: 140 }}>
        <Orb icon={icon} />
        <View style={{ paddingHorizontal: 36, marginTop: 20 }}>
          <Text weight="extrabold" size={28} tracking={-1.1} align="center">
            {t('comingTitle')}
          </Text>
          <Text size={15} lineHeight={24} color={colors.secondary} align="center" style={{ marginTop: 12 }}>
            {body}
          </Text>
        </View>
      </View>
    </Screen>
  );
}
