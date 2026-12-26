import * as Haptics from 'expo-haptics';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';

import { Text, TextInput } from '@/components/Text';
import { C, F, R, S } from '@/lib/theme';

export function Icon({ name, size = 22, color = C.white }: { name: string; size?: number; color?: string }) {
  return <SymbolView name={name as SFSymbol} size={size} tintColor={color} />;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Label({ children, color = C.muted }: { children: ReactNode; color?: string }) {
  return <Text style={[F.label, { color }]}>{children}</Text>;
}

export function Stat({
  label,
  value,
  unit,
  size = 'num',
  color = C.white,
  align = 'flex-start',
}: {
  label: string;
  value: string;
  unit?: string;
  size?: 'hero' | 'big' | 'num';
  color?: string;
  align?: 'flex-start' | 'center';
}) {
  return (
    <View style={{ alignItems: align, gap: 2 }}>
      <Label>{label}</Label>
      <Text style={[F[size], { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
        {unit ? <Text style={{ fontSize: 15, fontWeight: '700', color: C.muted }}> {unit}</Text> : null}
      </Text>
    </View>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  style,
  disabled,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  icon?: string;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}) {
  const bg = { primary: C.neon, secondary: C.graphite, danger: C.danger, ghost: 'transparent' }[variant];
  const fg = variant === 'primary' ? C.bg : C.white;
  return (
    <Pressable
      disabled={disabled}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
        variant === 'ghost' && { borderWidth: 1, borderColor: C.gray },
        style,
      ]}>
      {icon ? <Icon name={icon} size={20} color={fg} /> : null}
      <Text style={[F.h2, { color: fg, fontWeight: '800' }]}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ label, active, onPress, icon }: { label: string; active?: boolean; onPress: () => void; icon?: string }) {
  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      style={[styles.chip, active && { backgroundColor: C.neon, borderColor: C.neon }]}>
      {icon ? <Icon name={icon} size={16} color={active ? C.bg : C.white} /> : null}
      <Text style={[F.body, { color: active ? C.bg : C.white, fontWeight: '700' }]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Label>{label}</Label>
      <TextInput placeholderTextColor={C.gray} keyboardAppearance="dark" {...props} style={[styles.input, props.style]} />
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center' }, style]}>{children}</View>;
}

export function ListItem({
  icon,
  title,
  subtitle,
  right,
  onPress,
}: {
  icon?: string;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.listItem, pressed && onPress && { backgroundColor: C.graphite }]}>
      {icon ? (
        <View style={styles.listIcon}>
          <Icon name={icon} size={20} color={C.neon} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={[F.h2, { color: C.white }]}>{title}</Text>
        {subtitle ? <Text style={[F.body, { color: C.muted, fontSize: 13 }]}>{subtitle}</Text> : null}
      </View>
      {right ?? (onPress ? <Icon name="chevron.right" size={14} color={C.gray} /> : null)}
    </Pressable>
  );
}

export function Empty({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <View style={{ alignItems: 'center', padding: S.xl, gap: S.sm }}>
      <Icon name={icon} size={48} color={C.gray} />
      <Text style={[F.title, { color: C.white, textAlign: 'center' }]}>{title}</Text>
      <Text style={[F.body, { color: C.muted, textAlign: 'center' }]}>{text}</Text>
    </View>
  );
}

export function ProgressBar({ value, color = C.neon }: { value: number; color?: string }) {
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: C.graphite, overflow: 'hidden' }}>
      <View style={{ width: `${Math.min(100, Math.max(0, value * 100))}%`, height: '100%', backgroundColor: color, borderRadius: 4 }} />
    </View>
  );
}

export const styles = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: R.md, padding: S.md, gap: S.sm },
  button: {
    minHeight: 56,
    borderRadius: R.md,
    paddingHorizontal: S.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: S.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 40,
    borderRadius: R.pill,
    borderWidth: 1,
    borderColor: C.gray,
  },
  input: {
    backgroundColor: C.card,
    borderRadius: R.sm,
    borderWidth: 1,
    borderColor: C.graphite,
    color: C.white,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
    fontWeight: '600',
  },
  listItem: { flexDirection: 'row', alignItems: 'center', gap: S.md, padding: S.md, borderRadius: R.md, backgroundColor: C.card },
  listIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.neonDim, alignItems: 'center', justifyContent: 'center' },
});
