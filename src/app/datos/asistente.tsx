// Conexión con el proxy del LLM (fase 7). La URL es un ajuste; el token va en Secure Store.
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { resetLlmBackoff, writeAdviceTexts } from '@/application/llm';
import { db } from '@/data/db';
import { useSettings } from '@/features/settings/use-settings';
import { checkProxyHealth, deleteLlmToken, getLlmToken, setLlmToken } from '@/services/llm-client';
import { PrimaryButton, SecondaryButton } from '@/ui/Button';
import { Card, Hint } from '@/ui/Card';
import { SwitchRow, TextField } from '@/ui/fields';
import { Screen } from '@/ui/Screen';
import { colors, typography } from '@/ui/theme';

type Status = { tone: 'muted' | 'danger'; text: string } | null;

export default function AsistenteScreen() {
  const router = useRouter();
  const [settings, set] = useSettings();
  const [url, setUrl] = useState(settings.llmProxyUrl ?? '');
  const [token, setToken] = useState('');
  const [hasToken, setHasToken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  useEffect(() => {
    void getLlmToken().then((t) => setHasToken(!!t));
  }, []);

  const save = async () => {
    const clean = url.trim().replace(/\/+$/, '');
    if (!/^https:\/\/[^\s/]+/.test(clean)) {
      setStatus({ tone: 'danger', text: 'La URL debe empezar por https://' });
      return;
    }
    if (!token.trim() && !hasToken) {
      setStatus({ tone: 'danger', text: 'Escribe el token del proxy' });
      return;
    }
    setBusy(true);
    try {
      if (token.trim()) await setLlmToken(token.trim());
      set('llmProxyUrl', clean);
      setHasToken(true);
      setToken('');
      const ok = await checkProxyHealth(clean);
      if (!ok) {
        setStatus({ tone: 'danger', text: 'Guardado, pero el proxy no respondió. Revisa la URL.' });
        return;
      }
      resetLlmBackoff();
      const written = await writeAdviceTexts(db);
      setStatus({
        tone: 'muted',
        text: written
          ? `Conectado. Se redactaron ${written} ${written === 1 ? 'consejo' : 'consejos'}.`
          : 'Conectado. Los consejos se redactarán la próxima vez que abras Inicio.',
      });
    } catch {
      setStatus({ tone: 'danger', text: 'No se pudo guardar el token en el dispositivo.' });
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    await deleteLlmToken();
    set('llmProxyUrl', null);
    setUrl('');
    setToken('');
    setHasToken(false);
    setStatus({ tone: 'muted', text: 'Desconectado. La app usa los mensajes modelo.' });
  };

  const connected = !!settings.llmProxyUrl && hasToken;

  return (
    <Screen
      title="Asistente con IA"
      onBack={() => router.back()}
      footer={
        <>
          {status ? <Hint tone={status.tone}>{status.text}</Hint> : null}
          <PrimaryButton label={busy ? 'Conectando…' : 'Guardar y probar'} onPress={save} disabled={busy} />
          {connected ? <SecondaryButton label="Desconectar" tone="danger" onPress={disconnect} disabled={busy} /> : null}
        </>
      }>
      <Text style={styles.body}>
        Con el asistente, los consejos se leen más naturales y puedes preguntar sobre una compra. Los números
        siempre los calcula la app: al asistente solo le llegan los valores de cada consejo, sin nombres de
        cuentas ni saldos completos.
      </Text>
      <Text style={styles.body}>
        Necesitas tu propio proxy (un Cloudflare Worker). Las instrucciones están en la carpeta proxy/ del
        proyecto.
      </Text>
      <Card>
        <TextField
          label="URL del proxy"
          value={url}
          onChangeText={setUrl}
          placeholder="https://app-financiera-proxy.tu-cuenta.workers.dev"
          keyboardType="url"
          autoCapitalize="none"
        />
        <TextField
          label="Token"
          value={token}
          onChangeText={setToken}
          placeholder={hasToken ? 'Guardado · escribe uno nuevo para cambiarlo' : 'Uno de los APP_TOKENS del proxy'}
          secureTextEntry
          autoCapitalize="none"
        />
      </Card>
      <Card>
        <SwitchRow
          label="Redactar consejos con IA"
          hint="Apagado, la app usa los mensajes modelo y no llama al proxy."
          value={settings.llmEnabled}
          onValueChange={(v) => set('llmEnabled', v)}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { ...typography.body, color: colors.textBody },
});
