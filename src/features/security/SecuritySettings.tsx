import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { sinceLabel } from '@/features/settings/since-label';
import { useSettings } from '@/features/settings/use-settings';
import { authenticate, canAuthenticate } from '@/services/local-auth';
import { Card, Hint, SectionLabel } from '@/ui/Card';
import { SwitchRow } from '@/ui/fields';
import { ListRow } from '@/ui/ListRow';
import { space } from '@/ui/theme';

/** Ajustes (engranaje en Inicio) › Seguridad y datos: bloqueo con huella o PIN y backup cifrado (fase 8). */
export function SecuritySettings() {
  const router = useRouter();
  const [settings, set] = useSettings();
  const [message, setMessage] = useState<string | null>(null);

  const toggleLock = async (value: boolean) => {
    setMessage(null);
    if (!value) return set('lockEnabled', false);
    if (!(await canAuthenticate())) {
      setMessage('Configura primero un bloqueo de pantalla (huella o PIN) en el celular.');
      return;
    }
    // se activa solo si la persona logra autenticarse: así no queda por fuera
    if (await authenticate('Confirma para activar el bloqueo')) set('lockEnabled', true);
    else setMessage('No se pudo verificar. El bloqueo sigue apagado.');
  };

  return (
    <View style={{ gap: space.md }}>
      <SectionLabel>Seguridad y datos</SectionLabel>
      <Card>
        <SwitchRow
          label="Pedir huella o PIN al abrir"
          hint="También al volver después de un minuto fuera de la app."
          value={settings.lockEnabled}
          onValueChange={(v) => void toggleLock(v)}
        />
        {message ? <Hint tone="danger">{message}</Hint> : null}
      </Card>
      <Card padded={false}>
        <ListRow
          label="Backup cifrado"
          detail="Guárdalo en Google Drive o donde prefieras"
          value={sinceLabel(settings.lastBackupAt)}
          onPress={() => router.push('/datos/backup')}
          last
        />
      </Card>
    </View>
  );
}
