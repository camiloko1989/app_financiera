import { useRouter } from 'expo-router';

import { db } from '@/data/db';
import { listAccounts, setCountsAsLiquidity } from '@/data/repositories';
import { useDbQuery } from '@/data/use-query';
import { Card, Hint } from '@/ui/Card';
import { SwitchRow } from '@/ui/fields';
import { Screen } from '@/ui/Screen';

/** "Cuentas que cuentan" como liquidez (pantallas.md §4.7). Solo aplica a las de liquidez inmediata. */
export default function LiquidezScreen() {
  const router = useRouter();
  const accounts = useDbQuery((d) => listAccounts(d).filter((a) => a.liquidity === 'inmediata'));
  return (
    <Screen title="Cuentas que cuentan" onBack={() => router.back()}>
      <Hint>
        La liquidez disponible suma estas cuentas y les resta las tarjetas de crédito. Por defecto cuentan las
        tuyas y las compartidas.
      </Hint>
      {accounts.length ? (
        <Card>
          {accounts.map((a) => (
            <SwitchRow
              key={a.id}
              label={a.name}
              value={a.countsAsLiquidity}
              onValueChange={(v) => setCountsAsLiquidity(db, a.id, v)}
            />
          ))}
        </Card>
      ) : (
        <Hint>No hay cuentas de liquidez inmediata.</Hint>
      )}
    </Screen>
  );
}
