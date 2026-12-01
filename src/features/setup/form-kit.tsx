// Piezas comunes de los formularios de alta y edición.
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';

import { listMembers } from '@/data/repositories';
import { useDbQuery } from '@/data/use-query';
import { PrimaryButton, SecondaryButton } from '@/ui/Button';
import { Hint } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { SegmentedControl } from '@/ui/SegmentedControl';

/** `?id=3` → 3; sin id (o inválido) → undefined, que significa "nuevo". */
export function useIdParam(name = 'id'): number | undefined {
  const params = useLocalSearchParams<Record<string, string>>();
  const n = Number(params[name]);
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

export function FormScreen({
  title,
  children,
  onSave,
  onDelete,
  deleteLabel = 'Eliminar',
  error,
}: {
  title: string;
  children: ReactNode;
  /** devuelve true si guardó y hay que volver */
  onSave: () => boolean;
  onDelete?: () => void;
  deleteLabel?: string;
  error?: string | null;
}) {
  const router = useRouter();
  return (
    <Screen
      title={title}
      onBack={() => router.back()}
      footer={
        <>
          {error ? <Hint tone="danger">{error}</Hint> : null}
          <PrimaryButton label="Guardar" onPress={() => onSave() && router.back()} />
          {onDelete ? <SecondaryButton label={deleteLabel} tone="danger" onPress={onDelete} /> : null}
        </>
      }>
      {children}
    </Screen>
  );
}

export function confirmDelete(what: string, onConfirm: () => void, detail?: string) {
  Alert.alert(`¿Eliminar ${what}?`, detail, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Eliminar', style: 'destructive', onPress: onConfirm },
  ]);
}

/** Selector de miembro; con `allowShared` agrega la opción "Compartida" (null). */
export function MemberPicker({
  label,
  value,
  onChange,
  allowShared = false,
  sharedLabel = 'Compartida',
}: {
  label: string;
  value: number | null | undefined;
  onChange: (id: number | null) => void;
  allowShared?: boolean;
  sharedLabel?: string;
}) {
  const members = useDbQuery(listMembers);
  // SegmentedControl no admite null: la opción compartida usa 0.
  const options = [
    ...members.map((m) => ({ value: m.id, label: m.name })),
    ...(allowShared ? [{ value: 0, label: sharedLabel }] : []),
  ];
  if (options.length <= 1 && !allowShared) return null;
  return (
    <SegmentedControl
      label={label}
      options={options}
      value={value ?? (allowShared ? 0 : undefined)}
      onChange={(v) => onChange(v === 0 ? null : v)}
    />
  );
}

/** Ejecuta un guardado y convierte las excepciones en un mensaje para el formulario. */
export function trySave(setError: (e: string | null) => void, fn: () => void): boolean {
  try {
    fn();
    setError(null);
    return true;
  } catch (e) {
    setError(e instanceof Error ? e.message : 'No se pudo guardar');
    return false;
  }
}
