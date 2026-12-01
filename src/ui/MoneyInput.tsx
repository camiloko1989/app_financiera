import type { ReactNode } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { formatMoney } from '@/domain/money';
import type { Currency } from '@/domain/types';

import { colors, fonts, radius, space, touch, typography } from './theme';

type Props = {
  label: string;
  /** saldo anterior: se muestra como "Antes: $X" */
  previous?: number;
  value: string;
  currency: Currency;
  onChangeText: (text: string) => void;
  /** elemento junto a la etiqueta (p. ej. un Badge) */
  tag?: ReactNode;
  error?: string | null;
  last?: boolean;
};

/** Fila de monto del cierre de mes: etiqueta a la izquierda, campo de 132 px a la derecha (pantallas.md §2). */
export function MoneyInput({ label, previous, value, currency, onChangeText, tag, error, last }: Props) {
  const prefix = currency === 'USD' ? 'US$' : '$';
  const before = previous === undefined ? undefined : `Antes: ${formatMoney({ amount: previous, currency })}`;
  return (
    <View style={[styles.row, !last && styles.divider]}>
      <View style={styles.main}>
        <View style={styles.texts}>
          <View style={styles.labelRow}>
            <Text style={styles.label}>{label}</Text>
            {tag}
          </View>
          {before ? <Text style={styles.before}>{before}</Text> : null}
        </View>
        <View style={[styles.inputBox, error ? styles.inputError : null]}>
          <Text style={styles.prefix}>{prefix}</Text>
          <TextInput
            value={value}
            onChangeText={onChangeText}
            keyboardType={currency === 'USD' ? 'decimal-pad' : 'number-pad'}
            selectTextOnFocus
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel={label}
            accessibilityHint={error ?? before}
            style={styles.input}
          />
        </View>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.xs },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  main: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  texts: { flex: 1, gap: 2 },
  labelRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm },
  label: { ...typography.cardTitle, color: colors.text },
  before: { ...typography.caption, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  inputBox: {
    width: 132,
    minHeight: touch.min,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: space.sm,
    gap: 2,
  },
  inputError: { borderColor: colors.warning.fg },
  prefix: { fontFamily: fonts.medium, fontSize: 14, color: colors.textMuted },
  input: {
    flex: 1,
    textAlign: 'right',
    fontFamily: fonts.medium,
    fontSize: 16,
    color: colors.text,
    paddingVertical: space.sm,
    fontVariant: ['tabular-nums'],
  },
  error: { ...typography.caption, color: colors.warning.fg },
});
