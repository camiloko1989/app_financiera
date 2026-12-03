// ¿Lo compro? (pantallas.md §4.4): semáforo determinista recalculado en vivo (M8).
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  DEFAULT_INSTALLMENTS,
  evaluate,
  getPurchaseSetup,
  INSTALLMENT_OPTIONS,
  listPurchaseHistory,
  savePurchaseQuery,
  setCreditRate,
  type CreditOption,
  type PurchaseHistoryItem,
} from '@/application/purchase';
import { db } from '@/data/db';
import { clearPurchaseQueries } from '@/data/repositories';
import { useDbQuery } from '@/data/use-query';
import { formatDate } from '@/domain/dates';
import { formatDecimal, formatMoney, formatMoneyInput, parseDecimalInput, parseMoneyInput } from '@/domain/money';
import type { PurchaseEvaluation, PurchaseInput, PurchaseResult, TrafficLight } from '@/domain/purchase';
import { annualRate } from '@/domain/rates';
import type { Currency, PurchaseKind, RateUnit } from '@/domain/types';
import { PurchaseChat } from '@/features/purchase/PurchaseChat';
import { CURRENCY_OPTIONS, RATE_UNIT_OPTIONS, rateLabel } from '@/features/setup/labels';
import { Badge } from '@/ui/Badge';
import { PrimaryButton, SecondaryButton, TextButton } from '@/ui/Button';
import { Card, Hint, SectionLabel } from '@/ui/Card';
import { MoneyField, SwitchRow, TextField } from '@/ui/fields';
import { Screen } from '@/ui/Screen';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { colors, radius, space, typography } from '@/ui/theme';

const KIND_OPTIONS = [
  { value: 'necesidad', label: 'Necesidad' },
  { value: 'gusto', label: 'Gusto' },
] as const;

const LIGHT: Record<TrafficLight, { variant: 'danger' | 'warning' | 'success'; badge: string }> = {
  rojo: { variant: 'danger', badge: 'Rojo' },
  amarillo: { variant: 'warning', badge: 'Amarillo' },
  verde: { variant: 'success', badge: 'Verde' },
};

/** 0 = contado; si no, el id de la tarjeta o crédito. */
type PaymentChoice = number;

export default function LoComproScreen() {
  const router = useRouter();
  const setup = useDbQuery(getPurchaseSetup);
  const history = useDbQuery(listPurchaseHistory);

  const [description, setDescription] = useState('');
  const [currency, setCurrency] = useState<Currency>('COP');
  const [priceText, setPriceText] = useState('');
  const [payment, setPayment] = useState<PaymentChoice>(0);
  const [installments, setInstallments] = useState<number>(DEFAULT_INSTALLMENTS);
  const [interestFree, setInterestFree] = useState(false);
  const [kind, setKind] = useState<PurchaseKind | undefined>(undefined);
  const [savedKey, setSavedKey] = useState<string | null>(null);

  const price = parseMoneyInput(priceText, currency);
  const card = setup.credit.find((c) => c.debtId === payment);

  const input: PurchaseInput | null =
    price !== null && price > 0 && kind
      ? {
          description: description.trim() || undefined,
          price: { amount: price, currency },
          payment: card
            ? { method: 'credito', debtId: card.debtId, installments, interestFree: installments > 1 && interestFree }
            : { method: 'contado' },
          kind,
        }
      : null;

  const ctx = setup.ctx;
  // función pura y rápida: se recalcula en cada render (pantallas.md §4.4)
  const result = ctx && input ? evaluate(ctx, input) : null;
  const inputKey = input ? JSON.stringify(input) : null;

  const load = (item: PurchaseHistoryItem) => {
    const i = item.input;
    setDescription(i.description ?? '');
    setCurrency(i.price.currency);
    setPriceText(formatMoneyInput(i.price.amount, i.price.currency));
    const p = i.payment;
    // si la tarjeta ya no existe, se carga como contado
    const exists = p.method === 'credito' && setup.credit.some((c) => c.debtId === p.debtId);
    setPayment(exists && p.method === 'credito' ? p.debtId : 0);
    if (p.method === 'credito') setInstallments(p.installments);
    setInterestFree(p.method === 'credito' && !!p.interestFree);
    setKind(i.kind);
  };

  const paymentOptions = [{ value: 0, label: 'Contado' }, ...setup.credit.map((c) => ({ value: c.debtId, label: c.name }))];

  return (
    <Screen title="¿Lo compro?" onBack={() => router.back()}>
      {!ctx ? (
        <Hint>Registra tus ingresos y al menos una cuenta para evaluar compras.</Hint>
      ) : (
        <>
          <Card>
            <TextField
              label="¿Qué quieres comprar?"
              value={description}
              onChangeText={setDescription}
              placeholder="Audífonos con cancelación de ruido"
            />
            <MoneyField label="Precio" value={priceText} onChangeText={setPriceText} currency={currency} />
            {setup.hasUsd ? (
              <SegmentedControl label="Moneda" options={CURRENCY_OPTIONS} value={currency} onChange={setCurrency} />
            ) : null}
            <SegmentedControl label="¿Cómo lo pagarías?" options={paymentOptions} value={payment} onChange={setPayment} />
            {card ? (
              <InstallmentsRow
                card={card}
                value={installments}
                onChange={setInstallments}
                interestFree={interestFree}
                onInterestFree={setInterestFree}
              />
            ) : null}
            <SegmentedControl label="Es…" options={KIND_OPTIONS} value={kind} onChange={setKind} />
          </Card>

          <ResultArea
            result={result}
            hasPrice={price !== null && price > 0}
            hasKind={!!kind}
            missingRateCard={result?.status === 'falta_tasa' ? setup.credit.find((c) => c.debtId === result.debtId) : undefined}
          />

          {result?.status === 'ok' && input ? (
            <SecondaryButton
              label={savedKey === inputKey ? 'Consulta guardada' : 'Guardar consulta'}
              disabled={savedKey === inputKey}
              onPress={() => {
                savePurchaseQuery(db, input, result);
                setSavedKey(inputKey);
              }}
            />
          ) : null}

          {result?.status === 'ok' && input ? <PurchaseChat key={inputKey} input={input} result={result} /> : null}

          {history.length ? <History items={history} credit={setup.credit} onLoad={load} /> : null}
        </>
      )}
    </Screen>
  );
}

function InstallmentsRow({
  card,
  value,
  onChange,
  interestFree,
  onInterestFree,
}: {
  card: CreditOption;
  value: number;
  onChange: (n: number) => void;
  interestFree: boolean;
  onInterestFree: (v: boolean) => void;
}) {
  const rate = rateLabel(card.rateBps, card.rateUnit);
  return (
    <View style={styles.installments}>
      <SegmentedControl
        label={`Cuotas${rate ? ` · tasa ${rate}` : ''}`}
        options={INSTALLMENT_OPTIONS.map((n) => ({ value: n, label: String(n) }))}
        value={value}
        onChange={onChange}
      />
      {value === 1 ? (
        <Hint>A 1 cuota la tarjeta no cobra intereses.</Hint>
      ) : (
        <SwitchRow
          label="Sin intereses (0%)"
          hint="Algunas tarjetas tienen compras a plazo sin intereses en ciertos comercios."
          value={interestFree}
          onValueChange={onInterestFree}
        />
      )}
    </View>
  );
}

function ResultArea({
  result,
  hasPrice,
  hasKind,
  missingRateCard,
}: {
  result: PurchaseEvaluation | null;
  hasPrice: boolean;
  hasKind: boolean;
  missingRateCard?: CreditOption;
}) {
  if (!hasPrice) return <Hint>Escribe el precio para evaluar.</Hint>;
  if (!hasKind) return <Hint>Elige si es una necesidad o un gusto.</Hint>;
  if (!result) return null;
  if (result.status === 'falta_tasa') return missingRateCard ? <RateForm card={missingRateCard} /> : null;
  return <ResultCard result={result} />;
}

function ResultCard({ result }: { result: PurchaseResult }) {
  const look = LIGHT[result.light];
  return (
    <Card variant={look.variant}>
      <View style={styles.resultHeader} accessible accessibilityRole="header" accessibilityLabel={`Semáforo ${look.badge}: ${result.texts.title}`}>
        <View style={[styles.dot, { backgroundColor: colors[look.variant].fg }]} />
        <Text style={[styles.resultTitle, { color: colors[look.variant].fg }]}>{result.texts.title}</Text>
        <Badge tone={look.variant} label={look.badge} />
      </View>
      {result.texts.reasons.map((r) => (
        <View key={r} style={styles.reason}>
          <Text style={styles.bullet}>·</Text>
          <Text style={styles.reasonText}>{r}</Text>
        </View>
      ))}
      {result.installmentAmount !== null ? (
        <Text style={styles.caption}>
          Cuota mensual ≈ {formatMoney({ amount: Math.round(result.installmentAmount), currency: 'COP' })}
        </Text>
      ) : null}
      {result.texts.alternative ? (
        <View style={styles.alternative}>
          <Text style={styles.alternativeText}>Alternativa: {result.texts.alternative}</Text>
        </View>
      ) : null}
    </Card>
  );
}

/** "Tarjeta sin tasa configurada → se pide la tasa en línea antes de evaluar." */
function RateForm({ card }: { card: CreditOption }) {
  const [rate, setRate] = useState('');
  const [unit, setUnit] = useState<RateUnit>('EM');
  const [error, setError] = useState<string | null>(null);
  const pct = parseDecimalInput(rate);
  const bps = pct === null ? null : Math.round(pct * 100);
  const hint =
    bps !== null && unit === 'EM' ? `Equivale a ${formatDecimal(annualRate(bps, 'EM') * 100, 2)}% anual` : undefined;
  return (
    <Card variant="warning">
      <Text style={styles.cardTitle}>{card.name} no tiene tasa</Text>
      <Text style={styles.body}>Escríbela para calcular los intereses. Queda guardada para la próxima vez.</Text>
      <TextField label="Tasa" value={rate} onChangeText={setRate} keyboardType="decimal-pad" suffix="%" align="right" hint={hint} />
      <SegmentedControl label="La tasa es" options={RATE_UNIT_OPTIONS} value={unit} onChange={setUnit} />
      {error ? <Hint tone="danger">{error}</Hint> : null}
      <PrimaryButton
        label="Guardar tasa"
        onPress={() => {
          if (bps === null || bps <= 0) return setError('Escribe una tasa válida, por ejemplo 2,1');
          setCreditRate(db, card.debtId, bps, unit);
        }}
      />
    </Card>
  );
}

function History({
  items,
  credit,
  onLoad,
}: {
  items: PurchaseHistoryItem[];
  credit: CreditOption[];
  onLoad: (item: PurchaseHistoryItem) => void;
}) {
  return (
    <View style={styles.history}>
      <SectionLabel>Consultas recientes</SectionLabel>
      <Card padded={false}>
        {items.map((item, i) => {
          const p = item.input.payment;
          const how = p.method === 'contado' ? 'contado' : `${credit.find((c) => c.debtId === p.debtId)?.name ?? 'crédito'} · ${p.installments} cuotas${p.interestFree ? ' sin intereses' : ''}`;
          const look = item.result ? LIGHT[item.result.light] : null;
          return (
            <Pressable
              key={item.id}
              onPress={() => onLoad(item)}
              accessibilityRole="button"
              accessibilityHint="Vuelve a cargar esta compra en el formulario"
              style={({ pressed }) => [styles.historyRow, i < items.length - 1 && styles.divider, pressed && styles.pressed]}>
              <View style={styles.flex}>
                <Text style={styles.cardTitle} numberOfLines={1}>
                  {item.input.description ?? 'Sin descripción'}
                </Text>
                <Text style={styles.caption}>
                  {formatMoney(item.input.price)} · {how} · {formatDate(item.createdAt.slice(0, 10))}
                </Text>
              </View>
              {look ? <Badge tone={look.variant} label={look.badge} /> : null}
            </Pressable>
          );
        })}
      </Card>
      <TextButton label="Borrar historial" tone="danger" onPress={() => clearPurchaseQueries(db)} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  cardTitle: { ...typography.cardTitle, color: colors.text },
  body: { ...typography.body, color: colors.textBody },
  caption: { ...typography.caption, color: colors.textMuted },
  installments: { gap: space.xs },
  resultHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dot: { width: 12, height: 12, borderRadius: 6 },
  resultTitle: { ...typography.section, flex: 1 },
  reason: { flexDirection: 'row', gap: space.sm },
  bullet: { ...typography.body, color: colors.textBody },
  reasonText: { ...typography.body, color: colors.textBody, flex: 1 },
  alternative: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md },
  alternativeText: { ...typography.body, color: colors.text },
  history: { gap: space.md },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, minHeight: 48 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  pressed: { backgroundColor: colors.divider },
});
