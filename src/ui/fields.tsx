// Campos de formulario: texto, monto, número, fecha, interruptor y stepper.
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { CalendarDays, Minus, Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, TextInput, View, type KeyboardTypeOptions } from 'react-native';

import { formatDate, parseDateInput } from '@/domain/dates';
import { formatMoneyTyping } from '@/domain/money';

import { colors, fonts, radius, space, touch, typography } from './theme';

type TextFieldProps = {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  error?: string | null;
  hint?: string;
  keyboardType?: KeyboardTypeOptions;
  /** texto fijo a la izquierda (p. ej. "$") */
  prefix?: string;
  /** texto fijo a la derecha (p. ej. "%", "meses") */
  suffix?: string;
  autoFocus?: boolean;
  align?: 'left' | 'right';
  /** oculta el texto (tokens, frases de cifrado) */
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'sentences';
};

export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  hint,
  keyboardType,
  prefix,
  suffix,
  autoFocus,
  align = 'left',
  secureTextEntry,
  autoCapitalize,
}: TextFieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.inputRow, error ? styles.inputError : null]}>
        {prefix ? <Text style={styles.affix}>{prefix}</Text> : null}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          keyboardType={keyboardType}
          autoFocus={autoFocus}
          secureTextEntry={secureTextEntry}
          autoCapitalize={autoCapitalize}
          autoCorrect={secureTextEntry || autoCapitalize === 'none' ? false : undefined}
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          style={[styles.input, align === 'right' && styles.right]}
        />
        {suffix ? <Text style={styles.affix}>{suffix}</Text> : null}
      </View>
      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
}

/** Campo de monto: teclado numérico, prefijo de moneda y cifras tabulares. */
export function MoneyField(props: Omit<TextFieldProps, 'keyboardType' | 'prefix' | 'align'> & { currency: 'COP' | 'USD' }) {
  return (
    <TextField
      {...props}
      onChangeText={(t) => props.onChangeText(formatMoneyTyping(t, props.currency))}
      prefix={props.currency === 'USD' ? 'US$' : '$'}
      keyboardType={props.currency === 'USD' ? 'decimal-pad' : 'number-pad'}
      placeholder={props.placeholder ?? '0'}
      align="right"
    />
  );
}

type DateFieldProps = {
  label: string;
  /** fecha como "DD/MM/AAAA" (vacío = sin fecha) */
  value: string;
  onChangeText: (text: string) => void;
  hint?: string;
  error?: string | null;
  /** permite quitar la fecha (campos opcionales) */
  clearable?: boolean;
  minimumDate?: Date;
};

const pad2 = (n: number) => String(n).padStart(2, '0');
const toText = (d: Date) => `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;

function fromText(text: string): Date | null {
  const iso = parseDateInput(text);
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Campo de fecha con el selector nativo: diálogo en Android, calendario en línea en iOS.
 * Trabaja con texto "DD/MM/AAAA" para que los formularios lo validen igual que antes.
 */
export function DateField({ label, value, onChangeText, hint, error, clearable, minimumDate }: DateFieldProps) {
  const [iosOpen, setIosOpen] = useState(false);
  const current = fromText(value);
  const iso = current ? parseDateInput(value) : null;

  const open = () => {
    const initial = current ?? new Date();
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: initial,
        mode: 'date',
        minimumDate,
        onValueChange: (_e, date) => onChangeText(toText(date)),
      });
    } else {
      if (!current) onChangeText(toText(initial));
      setIosOpen((v) => !v);
    }
  };

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.dateRow}>
        <Pressable
          onPress={open}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${iso ? formatDate(iso) : 'sin fecha'}`}
          accessibilityHint="Abre el calendario"
          style={[styles.inputRow, styles.flex, error ? styles.inputError : null]}>
          <Text style={[styles.input, !iso && styles.placeholder]}>{iso ? formatDate(iso) : 'Elegir fecha'}</Text>
          <CalendarDays color={colors.textMuted} size={20} strokeWidth={2} />
        </Pressable>
        {clearable && iso ? (
          <Pressable
            onPress={() => {
              setIosOpen(false);
              onChangeText('');
            }}
            accessibilityRole="button"
            accessibilityLabel={`Quitar ${label.toLowerCase()}`}
            style={styles.clear}>
            <X color={colors.textMuted} size={20} strokeWidth={2} />
          </Pressable>
        ) : null}
      </View>
      {Platform.OS === 'ios' && iosOpen && current ? (
        <View style={styles.iosPicker}>
          <DateTimePicker
            value={current}
            mode="date"
            display="inline"
            locale="es-CO"
            accentColor={colors.accent}
            minimumDate={minimumDate}
            onValueChange={(_e, date) => onChangeText(toText(date))}
          />
          <Pressable onPress={() => setIosOpen(false)} accessibilityRole="button" style={styles.done}>
            <Text style={styles.doneText}>Listo</Text>
          </Pressable>
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function SwitchRow({
  label,
  hint,
  value,
  onValueChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.switchRow}>
      <View style={styles.flex}>
        <Text style={styles.switchLabel}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        accessibilityLabel={label}
        trackColor={{ true: colors.accent, false: colors.inputBorder }}
        thumbColor={colors.surface}
      />
    </View>
  );
}

export function Stepper({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format = String,
  unitLabel = '',
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  /** para el lector de pantalla: "Menos {unitLabel}" */
  unitLabel?: string;
}) {
  const dec = () => onChange(Math.max(min, value - step));
  const inc = () => onChange(Math.min(max, value + step));
  return (
    <View style={styles.switchRow}>
      <Text style={[styles.switchLabel, styles.flex]}>{label}</Text>
      <View
        style={styles.stepper}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min, max, now: value, text: format(value) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => (e.nativeEvent.actionName === 'increment' ? inc() : dec())}>
        <Pressable
          onPress={dec}
          disabled={value <= min}
          accessibilityLabel={`Menos ${unitLabel}`.trim()}
          style={[styles.stepBtn, value <= min && styles.disabled]}>
          <Minus color={colors.text} size={18} strokeWidth={2} />
        </Pressable>
        <Text style={styles.stepValue}>{format(value)}</Text>
        <Pressable
          onPress={inc}
          disabled={value >= max}
          accessibilityLabel={`Más ${unitLabel}`.trim()}
          style={[styles.stepBtn, value >= max && styles.disabled]}>
          <Plus color={colors.text} size={18} strokeWidth={2} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  field: { gap: space.xs },
  label: { ...typography.label, color: colors.textMuted },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touch.min + 4,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: space.md,
    gap: space.xs,
  },
  inputError: { borderColor: colors.danger.fg },
  input: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 16,
    color: colors.text,
    paddingVertical: space.sm,
    fontVariant: ['tabular-nums'],
  },
  right: { textAlign: 'right' },
  affix: { fontFamily: fonts.medium, fontSize: 15, color: colors.textMuted },
  error: { ...typography.caption, color: colors.danger.fg },
  hint: { ...typography.caption, color: colors.textMuted },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touch.min },
  switchLabel: { ...typography.cardTitle, color: colors.text },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  stepBtn: {
    width: touch.min,
    height: touch.min,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: { ...typography.metric, color: colors.text, minWidth: 28, textAlign: 'center' },
  disabled: { opacity: 0.4 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  placeholder: { color: colors.textMuted },
  clear: {
    width: touch.min,
    height: touch.min + 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
  },
  iosPicker: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.sm,
  },
  done: { alignSelf: 'flex-end', minHeight: touch.min, justifyContent: 'center', paddingHorizontal: space.md },
  doneText: { fontFamily: fonts.semibold, fontSize: 15, color: colors.accent },
});
