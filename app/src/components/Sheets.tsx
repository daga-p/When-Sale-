import type { ReactNode } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '@/i18n';
import { brand, useTheme } from '@/theme';
import { tap } from './Controls';
import { Icon } from './Icon';
import { Text } from './Text';

interface SheetProps {
  visible: boolean;
  title: string;
  /** A line under the title, for a choice with a consequence. */
  note?: string;
  onClose: () => void;
  children: ReactNode;
}

/** A panel that rises from the bottom for one small choice. A tap outside closes it. */
export function Sheet({ visible, title, note, onClose, children }: SheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        accessibilityLabel={t('back')}
        onPress={onClose}
        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(29,9,20,0.45)' }}
      >
        <Pressable
          accessible={false}
          onPress={() => undefined}
          style={{
            backgroundColor: colors.card,
            borderTopLeftRadius: 36,
            borderTopRightRadius: 36,
            paddingHorizontal: 24,
            paddingTop: 26,
            paddingBottom: Math.max(34, insets.bottom + 14),
          }}
        >
          <Text accessibilityRole="header" weight="extrabold" size={24} tracking={-0.8}>
            {title}
          </Text>
          {note && (
            <Text size={14} lineHeight={20} color={colors.secondary} style={{ marginTop: 6 }}>
              {note}
            </Text>
          )}
          <View style={{ marginTop: 10 }}>{children}</View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

interface SheetRowProps {
  label: string;
  last: boolean;
  children: ReactNode;
}

/** One line of a sheet: a label with a check mark or a switch at its end. */
export function SheetRow({ label, last, children }: SheetRowProps) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        minHeight: 56,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.hairline,
      }}
    >
      <Text weight="bold" size={16} style={{ flexShrink: 1 }}>
        {label}
      </Text>
      {children}
    </View>
  );
}

export interface SheetOption<Value> {
  value: Value;
  label: string;
}

interface OptionSheetProps<Value> {
  visible: boolean;
  title: string;
  note?: string;
  options: readonly SheetOption<Value>[];
  selected: Value;
  onSelect: (value: Value) => void;
  onClose: () => void;
}

/** Pick one of a few: the chosen one has a check mark, and a tap picks and closes. */
export function OptionSheet<Value extends string | null>({
  visible,
  title,
  note,
  options,
  selected,
  onSelect,
  onClose,
}: OptionSheetProps<Value>) {
  const { colors } = useTheme();
  return (
    <Sheet visible={visible} title={title} note={note} onClose={onClose}>
      {options.map((option, index) => (
        <Pressable
          key={option.value ?? ''}
          accessibilityRole="radio"
          accessibilityLabel={option.label}
          accessibilityState={{ checked: option.value === selected }}
          onPress={() => {
            tap();
            onSelect(option.value);
            onClose();
          }}
          style={{
            height: 56,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottomWidth: index === options.length - 1 ? 0 : 1,
            borderBottomColor: colors.hairline,
          }}
        >
          <Text weight="bold" size={16}>
            {option.label}
          </Text>
          {option.value === selected && <Icon name="check" color={brand.action} strokeWidth={2.6} />}
        </Pressable>
      ))}
    </Sheet>
  );
}
