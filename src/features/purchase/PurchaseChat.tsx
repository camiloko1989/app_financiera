// "Preguntar algo sobre esta compra" (pantallas.md §4.4, fase 7): chat sobre el resultado ya calculado.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { askAboutPurchase, getLlmConfig, type ChatTurn } from '@/application/llm';
import { db } from '@/data/db';
import { useDbQuery } from '@/data/use-query';
import { getSettings } from '@/data/repositories';
import type { PurchaseInput, PurchaseResult } from '@/domain/purchase';
import type { LlmConfig } from '@/services/llm-client';
import { PrimaryButton, SecondaryButton } from '@/ui/Button';
import { Card, Hint } from '@/ui/Card';
import { TextField } from '@/ui/fields';
import { colors, radius, space, typography } from '@/ui/theme';

const SUGGESTIONS = ['¿Y si espero un mes?', '¿Cuántas cuotas me convienen?', '¿Qué pasa con mi fondo de emergencia?'];

/** Se reinicia al cambiar la compra: el padre lo monta con `key` = la entrada. */
export function PurchaseChat({ input, result }: { input: PurchaseInput; result: PurchaseResult }) {
  const settings = useDbQuery(getSettings);
  const [config, setConfig] = useState<LlmConfig | null>(null);
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void getLlmConfig(db).then((c) => alive && setConfig(c));
    return () => {
      alive = false;
    };
  }, [settings.llmProxyUrl, settings.llmEnabled]);

  // sin proxy configurado, el botón no se muestra (pantallas.md §4.4)
  if (!config) return null;
  if (!open) return <SecondaryButton label="Preguntar algo sobre esta compra" onPress={() => setOpen(true)} />;

  const ask = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    setBusy(true);
    setError(null);
    setQuestion('');
    const history = turns;
    setTurns([...history, { role: 'user', text: q }]);
    try {
      const answer = await askAboutPurchase(config, input, result, q, history);
      setTurns((t) => [...t, { role: 'assistant', text: answer }]);
    } catch {
      setError('El asistente no respondió. Intenta de nuevo en un momento.');
      setTurns(history);
      setQuestion(q);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <Text style={styles.title}>Pregúntale al asistente</Text>
      <Hint>Responde con los números de esta evaluación; no hace cálculos nuevos.</Hint>
      {turns.map((t, i) => (
        <View
          key={i}
          style={[styles.bubble, t.role === 'user' ? styles.user : styles.assistant]}
          accessible
          accessibilityLabel={`${t.role === 'user' ? 'Tú' : 'Asistente'}: ${t.text}`}>
          <Text style={[styles.text, t.role === 'user' && styles.userText]}>{t.text}</Text>
        </View>
      ))}
      {busy ? <Hint>El asistente está escribiendo…</Hint> : null}
      {turns.length === 0 ? (
        <View style={styles.suggestions}>
          {SUGGESTIONS.map((s) => (
            <SecondaryButton key={s} label={s} onPress={() => ask(s)} disabled={busy} />
          ))}
        </View>
      ) : null}
      <TextField label="Tu pregunta" value={question} onChangeText={setQuestion} placeholder="Escribe tu pregunta" />
      {error ? <Hint tone="danger">{error}</Hint> : null}
      <PrimaryButton label="Preguntar" onPress={() => ask(question)} disabled={busy || !question.trim()} />
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.cardTitle, color: colors.text },
  bubble: { borderRadius: radius.lg, padding: space.md, maxWidth: '90%' },
  user: { alignSelf: 'flex-end', backgroundColor: colors.accent },
  assistant: { alignSelf: 'flex-start', backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border },
  text: { ...typography.body, color: colors.text },
  userText: { color: colors.onAccent },
  suggestions: { gap: space.sm },
});
