// Backup cifrado (fase 8): exportar a un archivo que el usuario guarda donde quiera
// (Google Drive, correo) y restaurar desde ese archivo.
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';

import { backupFileName, exportBackup, importBackup } from '@/application/backup';
import { db } from '@/data/db';
import { sinceLabel } from '@/features/settings/since-label';
import { useSettings } from '@/features/settings/use-settings';
import { BackupError, MIN_PASSPHRASE_LENGTH } from '@/services/backup-crypto';
import {
  forgetPassphrase,
  getSavedPassphrase,
  pickBackupFile,
  randomBytes,
  savePassphrase,
  shareBackupFile,
} from '@/services/backup-files';
import { PrimaryButton, SecondaryButton, TextButton } from '@/ui/Button';
import { Card, Hint, SectionLabel } from '@/ui/Card';
import { SwitchRow, TextField } from '@/ui/fields';
import { Screen } from '@/ui/Screen';
import { colors, typography } from '@/ui/theme';

type Status = { tone: 'muted' | 'danger'; text: string } | null;

export default function BackupScreen() {
  const router = useRouter();
  const [settings] = useSettings();
  const [saved, setSaved] = useState<string | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [confirm, setConfirm] = useState('');
  const [remember, setRemember] = useState(true);
  const [useOther, setUseOther] = useState(false);
  const [restorePass, setRestorePass] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);
  const [status, setStatus] = useState<Status>(null);

  useEffect(() => {
    void getSavedPassphrase().then(setSaved);
  }, []);

  const useSaved = !!saved && !useOther;

  const doExport = async () => {
    const phrase = useSaved ? saved! : passphrase;
    if (!useSaved) {
      if (phrase.length < MIN_PASSPHRASE_LENGTH) {
        return setStatus({ tone: 'danger', text: `La frase debe tener al menos ${MIN_PASSPHRASE_LENGTH} caracteres` });
      }
      if (phrase !== confirm) return setStatus({ tone: 'danger', text: 'Las frases no coinciden' });
    }
    setBusy('export');
    setStatus({ tone: 'muted', text: 'Cifrando… puede tardar unos segundos.' });
    try {
      const contents = await exportBackup(db, phrase, randomBytes);
      if (!useSaved) {
        if (remember) {
          await savePassphrase(phrase);
          setSaved(phrase);
        } else {
          await forgetPassphrase();
          setSaved(null);
        }
        setPassphrase('');
        setConfirm('');
        setUseOther(false);
      }
      await shareBackupFile(backupFileName(), contents);
      setStatus({ tone: 'muted', text: 'Backup listo. Guárdalo en Google Drive o en otro lugar fuera del celular.' });
    } catch (e) {
      setStatus({ tone: 'danger', text: e instanceof Error ? e.message : 'No se pudo crear el backup' });
    } finally {
      setBusy(null);
    }
  };

  const choose = async () => {
    setStatus(null);
    try {
      const text = await pickBackupFile();
      if (text === null) return;
      setPending(text);
      setRestorePass(saved ?? '');
    } catch {
      setStatus({ tone: 'danger', text: 'No se pudo leer el archivo' });
    }
  };

  const doImport = () => {
    if (!pending) return;
    Alert.alert(
      '¿Restaurar el backup?',
      'Todos los datos de este celular se reemplazan por los del archivo. No se puede deshacer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Restaurar',
          style: 'destructive',
          onPress: async () => {
            setBusy('import');
            setStatus({ tone: 'muted', text: 'Descifrando…' });
            try {
              await importBackup(db, pending, restorePass);
              setPending(null);
              setStatus({ tone: 'muted', text: 'Datos restaurados.' });
            } catch (e) {
              const text = e instanceof BackupError ? e.message : 'No se pudo restaurar el backup';
              setStatus({ tone: 'danger', text });
            } finally {
              setBusy(null);
            }
          },
        },
      ],
    );
  };

  return (
    <Screen
      title="Backup"
      onBack={() => router.back()}
      footer={status ? <Hint tone={status.tone}>{status.text}</Hint> : undefined}>
      <Text style={styles.body}>
        Tus datos viven solo en este celular. El backup es un archivo cifrado con una frase que solo tú
        conoces: guárdalo en Google Drive, en tu correo o donde prefieras. Sin la frase no se puede abrir.
      </Text>
      <Text style={styles.last}>Último backup: {sinceLabel(settings.lastBackupAt)}</Text>

      <SectionLabel>Crear backup</SectionLabel>
      <Card>
        {useSaved ? (
          <>
            <Hint>Se usará la frase guardada en este celular.</Hint>
            <TextButton label="Usar otra frase" onPress={() => setUseOther(true)} />
          </>
        ) : (
          <>
            <TextField
              label="Frase de cifrado"
              value={passphrase}
              onChangeText={setPassphrase}
              secureTextEntry
              autoCapitalize="none"
              hint={`Mínimo ${MIN_PASSPHRASE_LENGTH} caracteres. Anótala: sin ella no se puede restaurar.`}
            />
            <TextField label="Repite la frase" value={confirm} onChangeText={setConfirm} secureTextEntry autoCapitalize="none" />
            <SwitchRow
              label="Recordar la frase en este celular"
              hint="Queda en el almacenamiento seguro del sistema."
              value={remember}
              onValueChange={setRemember}
            />
          </>
        )}
        <PrimaryButton
          label={busy === 'export' ? 'Creando…' : 'Crear y compartir backup'}
          onPress={doExport}
          disabled={busy !== null}
        />
      </Card>

      <SectionLabel>Restaurar</SectionLabel>
      <Card>
        {pending ? (
          <>
            <Hint>Archivo listo. Escribe la frase con la que se creó.</Hint>
            <TextField label="Frase de cifrado" value={restorePass} onChangeText={setRestorePass} secureTextEntry autoCapitalize="none" />
            <PrimaryButton
              label={busy === 'import' ? 'Restaurando…' : 'Restaurar datos'}
              onPress={doImport}
              disabled={busy !== null || !restorePass}
            />
            <TextButton label="Cancelar" onPress={() => setPending(null)} />
          </>
        ) : (
          <SecondaryButton label="Elegir archivo de backup" onPress={choose} disabled={busy !== null} />
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { ...typography.body, color: colors.textBody },
  last: { ...typography.label, color: colors.text },
});
