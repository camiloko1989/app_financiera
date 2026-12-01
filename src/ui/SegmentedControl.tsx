import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, space, touch, typography } from './theme';

type Option<T> = { value: T; label: string };

type Props<T> = {
  label?: string;
  options: readonly Option<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
};

/** Selector de opciones excluyentes (docs/pantallas.md §2). Con más de 3 opciones hace salto de línea. */
export function SegmentedControl<T extends string | number | boolean>({ label, options, value, onChange }: Props<T>) {
  return (
    <View style={styles.wrap}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <Pressable
              key={String(o.value)}
              onPress={() => onChange(o.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              style={[styles.option, selected && styles.selected]}>
              <Text style={[styles.text, selected && styles.selectedText]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  label: { ...typography.label, color: colors.textMuted },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  option: {
    flexGrow: 1,
    minHeight: touch.min,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { backgroundColor: colors.accent, borderColor: colors.accent },
  text: { fontFamily: fonts.semibold, fontSize: 14, color: colors.textBody },
  selectedText: { color: colors.onAccent },
});
