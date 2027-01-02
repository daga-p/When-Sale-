import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useState, type ReactNode } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { t } from '@/i18n';
import { LOGO_HEADERS, logoFor, logoIsMissing, noteMissingLogo } from '@/lib/logo';
import { avatarTints, brand, sizes, TAP, useTheme } from '@/theme';
import { Icon, Star, type IconName } from './Icon';
import { Glitter, Sweep } from './Sparkle';
import { Text } from './Text';

/** A light tap on the phone. Does nothing on the web. */
export function tap(): void {
  if (Platform.OS !== 'web') void Haptics.selectionAsync();
}

const pressed = ({ pressed: down }: { pressed: boolean }): ViewStyle => ({
  opacity: down ? 0.85 : 1,
  transform: [{ scale: down ? 0.97 : 1 }],
});

interface PrimaryButtonProps {
  label: string;
  onPress: () => void;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}

/** The one main action of a screen: hot pink, glittered, with a star after the label. */
export function PrimaryButton({ label, onPress, icon, style, disabled }: PrimaryButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        tap();
        onPress();
      }}
      style={(state) => [
        {
          height: 58,
          borderRadius: 29,
          boxShadow:
            '0 14px 28px rgba(224,5,122,0.38), inset 0 1.5px 0 rgba(255,255,255,0.35), inset 0 -2px 0 rgba(120,0,60,0.25)',
        },
        pressed(state),
        disabled && { opacity: 0.5 },
        style,
      ]}
    >
      <View style={[StyleSheet.absoluteFill, { borderRadius: 29, overflow: 'hidden' }]}>
        <LinearGradient colors={[...brand.button]} style={StyleSheet.absoluteFill} />
        <Glitter dense opacity={0.8} />
        <Sweep left="60%" width="28%" strength={0.35} />
      </View>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 }}>
        {icon && <Icon name={icon} size={20} color={brand.white} strokeWidth={2.1} />}
        <Text weight="bold" size={17} tracking={-0.2} color={brand.white} numberOfLines={1}>
          {label}
        </Text>
        <Star size={14} color={brand.white} />
      </View>
    </Pressable>
  );
}

interface TextButtonProps {
  label: string;
  onPress: () => void;
  color?: string;
}

/** The quiet second action under a main button. */
export function TextButton({ label, onPress, color }: TextButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={(state) => [{ height: 46, alignItems: 'center', justifyContent: 'center' }, pressed(state)]}
    >
      <Text weight="bold" size={15} color={color}>
        {label}
      </Text>
    </Pressable>
  );
}

interface IconButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  icon: IconName;
  label: string;
  size?: number;
  /** "solid" sits on the ground. "glass" sits on a hot pink surface. */
  tone?: 'solid' | 'glass';
  iconColor?: string;
  iconFill?: string;
  /** A small dot in the corner: something new. */
  badge?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** A round button with one icon. 44 points, the smallest comfortable tap target. */
export function IconButton({
  icon,
  label,
  size = 44,
  tone = 'solid',
  iconColor,
  iconFill,
  badge,
  style,
  onPress,
  ...rest
}: IconButtonProps) {
  const { colors } = useTheme();
  const glass = tone === 'glass';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      onPress={(event) => {
        tap();
        onPress?.(event);
      }}
      {...rest}
      style={(state) => [
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: glass ? 'rgba(255,255,255,0.9)' : colors.control,
          borderWidth: glass ? 1 : 0,
          borderColor: 'rgba(255,255,255,0.75)',
          boxShadow: `0 6px 16px ${colors.shadow}`,
        },
        pressed(state),
        style,
      ]}
    >
      <Icon
        name={icon}
        size={size >= 56 ? 22 : 20}
        color={iconColor ?? (glass ? brand.ink : colors.ink)}
        fill={iconFill}
      />
      {badge && (
        <View
          style={{
            position: 'absolute',
            right: 2,
            top: 2,
            width: 11,
            height: 11,
            borderRadius: 6,
            backgroundColor: brand.hotPink,
            borderWidth: 2,
            borderColor: colors.control,
          }}
        />
      )}
    </Pressable>
  );
}

function hash(text: string): number {
  let value = 0;
  for (let index = 0; index < text.length; index += 1) value = (value * 31 + text.charCodeAt(index)) >>> 0;
  return value;
}

interface ShopAvatarProps {
  /** The shop's id picks its tint, so a shop looks the same everywhere. */
  id: string;
  name: string;
  size?: number;
  /** On a hot pink surface the avatar is plain white. On a candy card it is ink. */
  tone?: 'auto' | 'white' | 'ink' | 'blush';
}

/** The shop's logo once it has loaded. Until then, and for a shop without one, nothing: the initial shows. */
function ShopLogo({ url, zoom, size }: { url: string; zoom: number; size: number }) {
  const [state, setState] = useState<'loading' | 'loaded' | 'missing'>(logoIsMissing(url) ? 'missing' : 'loading');
  if (state === 'missing') return null;
  return (
    <View
      style={{
        position: 'absolute',
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        // A logo with a clear background needs a ground of its own, so the initial does not show through.
        backgroundColor: brand.white,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: 'rgba(42,15,32,0.12)',
        opacity: state === 'loaded' ? 1 : 0,
      }}
    >
      <Image
        source={{ uri: url, headers: LOGO_HEADERS }}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
        onLoad={() => setState('loaded')}
        onError={() => {
          noteMissingLogo(url);
          setState('missing');
        }}
        // An icon is a square made to fill the circle. A small mark on a white square is drawn larger, from its middle.
        style={{ width: '100%', height: '100%', transform: [{ scale: zoom }] }}
      />
    </View>
  );
}

/** A shop's logo in a circle. A shop without a logo shows its initial on a tinted circle. */
export function ShopAvatar({ id, name, size = 44, tone = 'auto' }: ShopAvatarProps) {
  const { dark } = useTheme();
  const logo = logoFor(id, size);
  let tint: { background: string; text: string } =
    tone === 'white'
      ? { background: brand.white, text: brand.deep }
      : tone === 'ink'
        ? avatarTints[0]
        : tone === 'blush'
          ? avatarTints[2]
          : avatarTints[hash(id) % avatarTints.length]!;
  // Ink disappears on the dark ground, so there it turns into its opposite.
  if (dark && tone === 'auto' && tint === avatarTints[0]) tint = { background: '#FFF1F7', text: brand.ink };
  const initial = name.replace(/^[^\p{L}\p{N}]+/u, '').charAt(0).toUpperCase() || '?';
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: tint.background,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text weight="extrabold" size={Math.round(size * 0.41)} color={tint.text} maxFontSizeMultiplier={1}>
        {initial}
      </Text>
      {/* The key starts the logo afresh when a recycled row gets another shop. */}
      {logo && <ShopLogo key={logo.url} url={logo.url} zoom={logo.zoom} size={size} />}
    </View>
  );
}

export interface ChipOption<Value extends string> {
  value: Value;
  label: string;
}

interface ChipsProps<Value extends string> {
  options: ChipOption<Value>[];
  selected: Value;
  onSelect: (value: Value) => void;
}

/**
 * A row of filters that scrolls sideways. The chosen one is ink with a pink
 * star. While more of the row lies to the right, its right edge fades into the
 * page, which says that the row goes on.
 */
export function Chips<Value extends string>({ options, selected, onSelect }: ChipsProps<Value>) {
  const { colors } = useTheme();
  const [row, setRow] = useState(0);
  const [content, setContent] = useState(0);
  const [offset, setOffset] = useState(0);
  const more = content - row - offset > 8;
  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}
        style={{ flexGrow: 0 }}
        scrollEventThrottle={32}
        onLayout={(event) => setRow(event.nativeEvent.layout.width)}
        onContentSizeChange={(width) => setContent(width)}
        onScroll={(event) => setOffset(event.nativeEvent.contentOffset.x)}
      >
        {options.map((option) => {
          const active = option.value === selected;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                tap();
                onSelect(option.value);
              }}
              style={{
                height: TAP,
                paddingHorizontal: 16,
                borderRadius: TAP / 2,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: active ? colors.chipSelected : colors.control,
              }}
            >
              {active && <Star size={11} color={colors.chipSelected === brand.ink ? brand.bubblegum : brand.action} />}
              <Text weight="bold" size={sizes.small} color={active ? colors.chipSelectedText : colors.ink}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {more && (
        <LinearGradient
          pointerEvents="none"
          colors={[`${colors.groundTop}00`, colors.groundTop]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 44 }}
        />
      )}
    </View>
  );
}

interface ToggleProps {
  value: boolean;
  onChange: (value: boolean) => void;
  label: string;
}

export function Toggle({ value, onChange, label }: ToggleProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      hitSlop={8}
      onPress={() => {
        tap();
        onChange(!value);
      }}
      style={{
        width: 52,
        height: 32,
        borderRadius: 16,
        backgroundColor: value ? brand.action : colors.toggleOff,
      }}
    >
      <View
        style={{
          position: 'absolute',
          top: 3,
          left: value ? 23 : 3,
          width: 26,
          height: 26,
          borderRadius: 13,
          backgroundColor: brand.white,
          boxShadow: '0 2px 5px rgba(120,0,60,0.3)',
        }}
      />
    </Pressable>
  );
}

interface LogoProps {
  size?: number;
  textSize?: number;
  /** On a hot pink surface the name is white and the mark is the light tile. */
  onPink?: boolean;
}

/** The unicorn mark with the name beside it. */
export function Logo({ size = 26, textSize = 16, onPink }: LogoProps) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="header" accessibilityLabel={t('appName')} style={{ flexDirection: 'row', alignItems: 'center', gap: Math.round(size * 0.3) }}>
      <View style={{ borderRadius: size * 0.27, boxShadow: '0 4px 10px rgba(120,0,60,0.28)' }}>
        <Image
          source={onPink ? require('@/assets/images/logo-mark-light.png') : require('@/assets/images/logo-mark.png')}
          style={{ width: size, height: size, borderRadius: size * 0.27 }}
        />
      </View>
      <Text weight="extrabold" size={textSize} tracking={-0.5} color={onPink ? brand.white : colors.ink}>
        When Sale
        <Text weight="extrabold" size={textSize} color={onPink ? brand.white : brand.action}>
          ?
        </Text>
      </Text>
    </View>
  );
}

interface PillProps {
  children: ReactNode;
  icon?: IconName;
  /** "holo" is for promo codes only. */
  tone: 'holo' | 'ink' | 'blush';
  holo?: ReactNode;
}

/** A small label on a card: a code, a countdown, an end date. */
export function Pill({ children, icon, tone, holo }: PillProps) {
  const { colors } = useTheme();
  const text = tone === 'ink' ? brand.white : tone === 'holo' ? brand.ink : colors.deepPink;
  return (
    <View
      style={{
        height: 26,
        // A very long code ends in an ellipsis inside its row. The offer's own page shows it whole.
        maxWidth: '100%',
        paddingHorizontal: 10,
        borderRadius: 13,
        overflow: 'hidden',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: tone === 'ink' ? brand.ink : tone === 'blush' ? colors.blush : brand.holo[0],
      }}
    >
      {holo}
      {icon && <Icon name={icon} size={13} color={text} strokeWidth={2.1} />}
      <Text weight="bold" size={12} color={text} tabular numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ flexShrink: 1 }}>
        {children}
      </Text>
    </View>
  );
}

interface StepHeaderProps {
  step: 1 | 2 | 3;
  onBack: () => void;
  onSkip: () => void;
  /** On the alerts step the header sits on hot pink. */
  onPink?: boolean;
}

/** The top of each onboarding step: back, three progress bars, skip. */
export function StepHeader({ step, onBack, onSkip, onPink }: StepHeaderProps) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 }}>
      <IconButton
        icon="back"
        label={t('back')}
        onPress={onBack}
        tone={onPink ? 'glass' : 'solid'}
        style={onPink ? { backgroundColor: 'rgba(255,255,255,0.6)' } : undefined}
      />
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('stepOf', { step, total: 3 })}
        style={{ flexDirection: 'row', gap: 6 }}
      >
        {[1, 2, 3].map((bar) => (
          <View
            key={bar}
            style={{
              width: 34,
              height: 5,
              borderRadius: 3,
              backgroundColor: onPink ? brand.white : bar <= step ? brand.action : 'rgba(184,0,95,0.2)',
            }}
          />
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={onSkip}
        hitSlop={6}
        style={[
          { minWidth: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
          onPink && { paddingHorizontal: 16, borderRadius: 22, backgroundColor: brand.white, alignItems: 'center' },
        ]}
      >
        <Text weight="bold" size={15} color={onPink ? brand.deep : colors.ink}>
          {t('skip')}
        </Text>
      </Pressable>
    </View>
  );
}
