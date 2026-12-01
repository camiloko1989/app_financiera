import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, space, touch, typography } from './theme';

type Props = {
  title?: string;
  /** muestra el botón de volver y usa el título de pantalla (18/700) */
  onBack?: () => void;
  /** texto bajo el título */
  subtitle?: string;
  children?: ReactNode;
  footer?: ReactNode;
};

/** Contenedor base de pantalla (docs/pantallas.md §2). */
export function Screen({ title, onBack, subtitle, children, footer }: Props) {
  return (
    <SafeAreaView style={styles.safe} edges={footer ? ['top', 'left', 'right', 'bottom'] : ['top', 'left', 'right']}>
      {/* Expo es edge-to-edge en Android: sin `behavior` el teclado tapa los campos. */}
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        {onBack ? (
          <View style={styles.header}>
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel="Volver"
              hitSlop={8}
              style={styles.back}>
              <ChevronLeft color={colors.text} size={22} strokeWidth={2} />
            </Pressable>
            {title ? (
              <Text style={styles.screenTitle} accessibilityRole="header" numberOfLines={1}>
                {title}
              </Text>
            ) : null}
          </View>
        ) : null}
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic">
          {!onBack && title ? (
            <Text style={styles.title} accessibilityRole="header">
              {title}
            </Text>
          ) : null}
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          {children}
        </ScrollView>
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingTop: space.sm,
  },
  back: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center' },
  screenTitle: { ...typography.screenTitle, color: colors.text, flex: 1 },
  content: { paddingHorizontal: space.xl, paddingVertical: space.lg, gap: space.lg },
  title: { ...typography.title, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: -space.sm },
  footer: {
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
    gap: space.sm,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
