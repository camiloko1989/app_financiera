import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, typography, type Tone } from './theme';

/** Píldora 11/700 en mayúsculas (docs/pantallas.md §2). El texto siempre acompaña al color. */
export function Badge({ tone, label }: { tone: Tone; label: string }) {
  const c = colors[tone];
  return (
    <View style={[styles.pill, { backgroundColor: c.bg }]}>
      <Text style={[styles.text, { color: c.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 2, alignSelf: 'flex-start' },
  text: { ...typography.badge },
});
