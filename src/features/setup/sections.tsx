// Listas de datos del hogar. Se usan en los pasos del onboarding y en la pestaña Mis datos.
import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { todayIso } from '@/application/context';
import {
  latestAccountBalances,
  latestDebtBalances,
  listAccounts,
  listDebts,
  listGoals,
  listIncomes,
  listMembers,
  listObligations,
  listProrated,
  listProvisions,
} from '@/data/repositories';
import { useDbQuery } from '@/data/use-query';
import { addMonths, formatDate } from '@/domain/dates';
import { formatMoney } from '@/domain/money';
import { TextButton } from '@/ui/Button';
import { Card, Hint, SectionLabel } from '@/ui/Card';
import { ListRow } from '@/ui/ListRow';

import { DEBT_KIND_LABEL, FREQUENCY_LABEL, LIQUIDITY_LABEL, rateLabel } from './labels';

const memberName = (members: { id: number; name: string }[], id: number | null | undefined) =>
  id == null ? 'Compartida' : (members.find((m) => m.id === id)?.name ?? '—');

function ListCard({ children, empty }: { children: React.ReactNode[]; empty: string }) {
  if (children.length === 0) {
    return (
      <Card>
        <Hint>{empty}</Hint>
      </Card>
    );
  }
  return <Card padded={false}>{children}</Card>;
}

export function MembersSection() {
  const router = useRouter();
  const members = useDbQuery(listMembers);
  const incomes = useDbQuery((db) => listIncomes(db));
  return (
    <View style={{ gap: 12 }}>
      <SectionLabel>Miembros e ingresos</SectionLabel>
      <ListCard empty="Agrega primero a la persona que va a usar la app.">
        {members.map((m, i) => {
          const own = incomes.filter((x) => x.memberId === m.id);
          const detail = [m.isPrimary ? 'Principal' : null, `${own.length} ingreso${own.length === 1 ? '' : 's'}`]
            .filter(Boolean)
            .join(' · ');
          return (
            <ListRow
              key={m.id}
              label={m.name}
              detail={detail}
              last={i === members.length - 1}
              onPress={() => router.push({ pathname: '/editar/miembro', params: { id: String(m.id) } })}
            />
          );
        })}
      </ListCard>
      <TextButton
        label={members.length ? '+ Agregar otro miembro' : '+ Agregar miembro'}
        onPress={() => router.push('/editar/miembro')}
      />
    </View>
  );
}

export function AccountsSection() {
  const router = useRouter();
  const accounts = useDbQuery((db) => listAccounts(db));
  const members = useDbQuery(listMembers);
  const balances = useDbQuery(latestAccountBalances);
  return (
    <View style={{ gap: 12 }}>
      <SectionLabel>Cuentas</SectionLabel>
      <ListCard empty="Aún no hay cuentas. Agrega dónde tienes la plata: Nequi, bancos, CDT, inversiones.">
        {accounts.map((a, i) => {
          const balance = balances.get(a.id);
          return (
            <ListRow
              key={a.id}
              label={a.name}
              detail={`${LIQUIDITY_LABEL[a.liquidity]} · ${memberName(members, a.ownerMemberId)}`}
              value={balance === undefined ? undefined : formatMoney({ amount: balance, currency: a.currency })}
              last={i === accounts.length - 1}
              onPress={() => router.push({ pathname: '/editar/cuenta', params: { id: String(a.id) } })}
            />
          );
        })}
      </ListCard>
      <TextButton label="+ Agregar cuenta" onPress={() => router.push('/editar/cuenta')} />
    </View>
  );
}

export function DebtsSection() {
  const router = useRouter();
  const debts = useDbQuery((db) => listDebts(db));
  const balances = useDbQuery(latestDebtBalances);
  return (
    <View style={{ gap: 12 }}>
      <SectionLabel>Deudas</SectionLabel>
      <ListCard empty="Sin deudas registradas. Incluye tarjetas, créditos, hipoteca y lo que debes o te deben familiares.">
        {debts.map((d, i) => {
          const balance = balances.get(d.id);
          const detail = [
            d.direction === 'me_deben' ? 'Me deben' : DEBT_KIND_LABEL[d.kind],
            rateLabel(d.rateBps, d.rateUnit),
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <ListRow
              key={d.id}
              label={d.name}
              detail={detail}
              value={balance === undefined ? undefined : formatMoney({ amount: balance, currency: d.currency })}
              last={i === debts.length - 1}
              onPress={() => router.push({ pathname: '/editar/deuda', params: { id: String(d.id) } })}
            />
          );
        })}
      </ListCard>
      <TextButton label="+ Agregar deuda" onPress={() => router.push('/editar/deuda')} />
    </View>
  );
}

export function ObligationsSection() {
  const router = useRouter();
  const rows = useDbQuery(listObligations);
  const members = useDbQuery(listMembers);
  return (
    <View style={{ gap: 12 }}>
      <SectionLabel>Obligaciones</SectionLabel>
      <Hint>Pagos que se repiten: arriendo o cuota, administración, servicios, colegio, suscripciones.</Hint>
      <ListCard empty="Sin obligaciones registradas.">
        {rows.map((o, i) => (
          <ListRow
            key={o.id}
            label={o.concept}
            detail={`${o.shared ? 'Compartida' : 'Personal'} · paga ${memberName(members, o.payerMemberId)}`}
            value={`${formatMoney({ amount: o.amount, currency: o.currency })} ${FREQUENCY_LABEL[o.frequency].toLowerCase()}`}
            last={i === rows.length - 1}
            onPress={() => router.push({ pathname: '/editar/obligacion', params: { id: String(o.id) } })}
          />
        ))}
      </ListCard>
      <TextButton label="+ Agregar obligación" onPress={() => router.push('/editar/obligacion')} />
    </View>
  );
}

export function ProratedSection() {
  const router = useRouter();
  const rows = useDbQuery(listProrated);
  return (
    <View style={{ gap: 12 }}>
      <SectionLabel>Gastos prorrateados</SectionLabel>
      <Hint>Algo que pagas de una vez pero dura varios meses: un tratamiento, un seguro anual.</Hint>
      <ListCard empty="Sin gastos prorrateados.">
        {rows.map((p, i) => (
          <ListRow
            key={p.id}
            label={p.concept}
            detail={proratedDetail(p)}
            value={
              proratedEnded(p) ? 'Terminado' : `${formatMoney({ amount: Math.round(p.cost / p.durationMonths), currency: 'COP' })}/mes`
            }
            last={i === rows.length - 1}
            onPress={() => router.push({ pathname: '/editar/prorrateado', params: { id: String(p.id) } })}
          />
        ))}
      </ListCard>
      <TextButton label="+ Agregar gasto prorrateado" onPress={() => router.push('/editar/prorrateado')} />
    </View>
  );
}

type ProratedLike = { cost: number; durationMonths: number; startDate: string | null };

const proratedEnd = (p: ProratedLike) => (p.startDate ? addMonths(p.startDate, p.durationMonths - 1) : null);

/** Ya no cuenta como gasto: pasó el último mes de su duración. */
function proratedEnded(p: ProratedLike) {
  const end = proratedEnd(p);
  return end !== null && todayIso().slice(0, 7) > end.slice(0, 7);
}

function proratedDetail(p: ProratedLike) {
  const base = `${formatMoney({ amount: p.cost, currency: 'COP' })} en ${p.durationMonths} meses`;
  const end = proratedEnd(p);
  if (!end) return base;
  return `${base} · ${proratedEnded(p) ? 'terminó en' : 'hasta'} ${formatDate(end, { day: false })}`;
}

export function ProvisionsSection() {
  const router = useRouter();
  const rows = useDbQuery(listProvisions);
  return (
    <View style={{ gap: 12 }}>
      <SectionLabel>Provisiones</SectionLabel>
      <Hint>Pagos grandes del año para los que vas apartando: renta, planilla, impuesto predial, SOAT.</Hint>
      <ListCard empty="Sin provisiones.">
        {rows.map((p, i) => (
          <ListRow
            key={p.id}
            label={p.concept}
            detail={`Vence el ${formatDate(p.dueDate)} · llevas ${formatMoney({ amount: p.savedAmount, currency: 'COP' })}`}
            value={formatMoney({ amount: p.annualAmount, currency: 'COP' })}
            last={i === rows.length - 1}
            onPress={() => router.push({ pathname: '/editar/provision', params: { id: String(p.id) } })}
          />
        ))}
      </ListCard>
      <TextButton label="+ Agregar provisión" onPress={() => router.push('/editar/provision')} />
    </View>
  );
}

export function GoalsSection() {
  const router = useRouter();
  const goals = useDbQuery(listGoals);
  return (
    <View style={{ gap: 12 }}>
      <SectionLabel>Metas</SectionLabel>
      <ListCard empty="Sin metas todavía. El fondo de emergencia se crea solo al terminar.">
        {goals.map((g, i) => {
          const detail = g.isEmergencyFund
            ? 'El objetivo sale de tus ajustes'
            : [
                g.targetAmount ? formatMoney({ amount: g.targetAmount, currency: 'COP' }) : null,
                g.targetDate ? formatDate(g.targetDate, { day: false }) : null,
                g.monthlyContribution
                  ? `${formatMoney({ amount: g.monthlyContribution, currency: 'COP' })}/mes`
                  : null,
              ]
                .filter(Boolean)
                .join(' · ');
          return (
            <ListRow
              key={g.id}
              label={`${g.priority}. ${g.name}`}
              detail={detail}
              last={i === goals.length - 1}
              onPress={
                g.isEmergencyFund
                  ? undefined
                  : () => router.push({ pathname: '/editar/meta', params: { id: String(g.id) } })
              }
            />
          );
        })}
      </ListCard>
      <TextButton label="+ Agregar meta" onPress={() => router.push('/editar/meta')} />
    </View>
  );
}
