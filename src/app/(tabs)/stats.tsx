import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { Bars } from '@/components/charts';
import { Card, Chip, Label, ListItem, ProgressBar, Row, Stat } from '@/components/ui';
import { listActivities, listGoals, runEffortsWithDates } from '@/lib/db';
import { fmtDuration, fmtHuman, fmtKm, fmtPace, predictWithTrend } from '@/lib/geo';
import { C, F, S } from '@/lib/theme';
import type { Activity } from '@/lib/types';
import { monthName, startOfMonth, startOfWeek, startOfYear, useData } from '@/lib/useData';

type Scope = 'run' | 'ride' | 'all';
const matches = (a: Activity, s: Scope) => (s === 'all' ? true : s === 'run' ? a.type === 'run' || a.type === 'treadmill' : a.type === 'ride');

export default function Stats() {
  const insets = useSafeAreaInsets();
  const [scope, setScope] = useState<Scope>('run');
  const [period, setPeriod] = useState<'week' | 'month' | 'year'>('month');
  const all = useData(() => listActivities());
  const goals = useData(listGoals);
  const efforts = useData(runEffortsWithDates);
  const faro = useMemo(() => predictWithTrend(efforts), [efforts]);
  const list = useMemo(() => all.filter((a) => matches(a, scope)), [all, scope]);

  const periodStart = (period === 'week' ? startOfWeek() : period === 'month' ? startOfMonth() : startOfYear()).getTime();
  const inPeriod = list.filter((a) => a.start_ts >= periodStart);
  const totals = {
    km: inPeriod.reduce((s, a) => s + a.distance, 0),
    time: inPeriod.reduce((s, a) => s + a.moving_time, 0),
    elev: inPeriod.reduce((s, a) => s + a.elev_gain, 0),
    count: inPeriod.length,
    longest: inPeriod.reduce((m, a) => Math.max(m, a.distance), 0),
  };

  // gráfico: 12 semanas ou 12 meses
  const chart = useMemo(() => {
    const values: number[] = [];
    const labels: string[] = [];
    if (period === 'year') {
      const now = new Date();
      for (let i = 11; i >= 0; i--) {
        const from = new Date(now.getFullYear(), now.getMonth() - i, 1).getTime();
        const to = new Date(now.getFullYear(), now.getMonth() - i + 1, 1).getTime();
        values.push(list.filter((a) => a.start_ts >= from && a.start_ts < to).reduce((s, a) => s + a.distance, 0) / 1000);
        labels.push(monthName(new Date(from).getMonth()));
      }
    } else {
      const wk = startOfWeek().getTime();
      for (let i = 11; i >= 0; i--) {
        const from = wk - i * 7 * 86400000;
        const to = from + 7 * 86400000;
        values.push(list.filter((a) => a.start_ts >= from && a.start_ts < to).reduce((s, a) => s + a.distance, 0) / 1000);
        const d = new Date(from);
        labels.push(`${d.getDate()}/${d.getMonth() + 1}`);
      }
    }
    return { values, labels };
  }, [list, period]);

  // sequência de semanas seguidas com pelo menos 1 treino (qualquer modalidade)
  const streak = useMemo(() => {
    const wk = startOfWeek().getTime();
    let n = 0;
    for (let i = 0; i < 520; i++) {
      const from = wk - i * 7 * 86400000;
      const has = all.some((a) => a.start_ts >= from && a.start_ts < from + 7 * 86400000);
      if (has) n++;
      else if (i > 0) break;
    }
    return n;
  }, [all]);

  // calendário do mês
  const cal = useMemo(() => {
    const first = startOfMonth();
    const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const offset = (first.getDay() + 6) % 7;
    const active = new Set(all.filter((a) => a.start_ts >= first.getTime()).map((a) => new Date(a.start_ts).getDate()));
    return { days, offset, active, today: new Date().getDate(), month: first.getMonth() };
  }, [all]);

  const goalProgress = goals.map((g) => {
    const start = (g.period === 'week' ? startOfWeek() : g.period === 'month' ? startOfMonth() : startOfYear()).getTime();
    const done = all.filter((a) => a.start_ts >= start && matches(a, g.scope)).reduce((s, a) => s + a.distance, 0) / 1000;
    return { ...g, done };
  });

  return (
    <ScrollView contentInsetAdjustmentBehavior="never" style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, paddingTop: insets.top + S.md, gap: S.md, paddingBottom: 140 }}>
      <Text style={[F.title, { color: C.white, fontSize: 30 }]}>Progresso</Text>

      <Row style={{ gap: S.sm }}>
        <Chip label="Corrida" icon="figure.run" active={scope === 'run'} onPress={() => setScope('run')} />
        <Chip label="Pedal" icon="bicycle" active={scope === 'ride'} onPress={() => setScope('ride')} />
        <Chip label="Tudo" active={scope === 'all'} onPress={() => setScope('all')} />
      </Row>
      <Row style={{ gap: S.sm }}>
        <Chip label="Semana" active={period === 'week'} onPress={() => setPeriod('week')} />
        <Chip label="Mês" active={period === 'month'} onPress={() => setPeriod('month')} />
        <Chip label="Ano" active={period === 'year'} onPress={() => setPeriod('year')} />
      </Row>

      <Card style={{ gap: S.lg }}>
        <Stat label={period === 'week' ? 'Distância na semana' : period === 'month' ? 'Distância no mês' : 'Distância no ano'} value={fmtKm(totals.km, 1)} unit="km" size="hero" color={C.neon} />
        <Row style={{ justifyContent: 'space-between' }}>
          <Stat label="Tempo" value={fmtHuman(totals.time)} />
          <Stat label="Elevação" value={String(Math.round(totals.elev))} unit="m" />
          <Stat label="Treinos" value={String(totals.count)} />
        </Row>
        {totals.longest > 0 ? <Stat label="Mais longa" value={fmtKm(totals.longest, 1)} unit="km" /> : null}
      </Card>

      <Card>
        <Label>{period === 'year' ? 'Km por mês' : 'Km por semana'}</Label>
        <Bars values={chart.values} labels={chart.labels} format={(v) => v.toFixed(v < 10 ? 1 : 0).replace('.', ',')} />
      </Card>

      <Row style={{ gap: S.md }}>
        <Card style={{ flex: 1 }}>
          <Label>Sequência</Label>
          <Text style={[F.big, { color: C.neon }]}>{streak}</Text>
          <Text style={{ color: C.muted, fontWeight: '700' }}>semana{streak === 1 ? '' : 's'} seguida{streak === 1 ? '' : 's'}</Text>
        </Card>
        <Card style={{ flex: 1 }}>
          <Label>Total geral</Label>
          <Text style={[F.big, { color: C.white }]}>{fmtKm(list.reduce((s, a) => s + a.distance, 0), 0)}</Text>
          <Text style={{ color: C.muted, fontWeight: '700' }}>km em {list.length} treinos</Text>
        </Card>
      </Row>

      <Card>
        <Label>{`${monthName(cal.month)} — dias com treino`}</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((d, i) => (
            <Text key={i} style={{ width: `${100 / 7}%`, textAlign: 'center', color: C.muted, fontWeight: '800', fontSize: 12, paddingVertical: 4 }}>
              {d}
            </Text>
          ))}
          {Array.from({ length: cal.offset }, (_, i) => (
            <View key={`o${i}`} style={{ width: `${100 / 7}%` }} />
          ))}
          {Array.from({ length: cal.days }, (_, i) => i + 1).map((day) => {
            const on = cal.active.has(day);
            return (
              <View key={day} style={{ width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 4 }}>
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: on ? C.neon : 'transparent',
                    borderWidth: day === cal.today ? 1.5 : 0,
                    borderColor: C.white,
                  }}>
                  <Text style={{ color: on ? C.bg : day > cal.today ? C.gray : C.white, fontWeight: '800' }}>{day}</Text>
                </View>
              </View>
            );
          })}
        </View>
      </Card>

      {goalProgress.length ? (
        <Card style={{ gap: S.md }}>
          <Label>Metas</Label>
          {goalProgress.map((g) => (
            <View key={g.id} style={{ gap: 6 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={{ color: C.white, fontWeight: '700' }}>
                  {{ week: 'Semana', month: 'Mês', year: 'Ano' }[g.period]} · {{ run: 'Corrida', ride: 'Pedal', all: 'Tudo' }[g.scope]}
                </Text>
                <Text style={{ color: g.done >= g.target_km ? C.neon : C.white, fontWeight: '800' }}>
                  {g.done.toFixed(1).replace('.', ',')} / {g.target_km} km
                </Text>
              </Row>
              <ProgressBar value={g.done / g.target_km} />
            </View>
          ))}
        </Card>
      ) : null}

      {faro.length ? (
        <Card style={{ gap: S.md }}>
          <View>
            <Label color={C.neon}>Faro · previsão de provas</Label>
            <Text style={{ color: C.muted, fontSize: 12, marginTop: 4, lineHeight: 17 }}>
              Calculada pelos seus melhores esforços dos últimos meses, com mais peso para os recentes.
            </Text>
          </View>
          {faro.map((r) => {
            const diff = r.prev ? r.time - r.prev : null;
            return (
              <Row key={r.label} style={{ justifyContent: 'space-between' }}>
                <View>
                  <Text style={[F.h2, { color: C.white }]}>{r.label}</Text>
                  <Text style={{ color: C.muted, fontSize: 12, fontWeight: '600' }}>{fmtPace(r.time / (r.meters / 1000))} /km</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[F.num, { color: C.white }]}>{fmtDuration(r.time)}</Text>
                  {diff != null && Math.abs(diff) >= 1 ? (
                    <Text style={{ color: diff < 0 ? C.neon : C.warn, fontSize: 12, fontWeight: '800' }}>
                      {diff < 0 ? '▼' : '▲'} {fmtDuration(Math.abs(diff))} em 30 dias
                    </Text>
                  ) : null}
                </View>
              </Row>
            );
          })}
        </Card>
      ) : null}

      <ListItem icon="trophy.fill" title="Recordes pessoais" subtitle="Seus melhores tempos em cada distância" onPress={() => router.push('/records')} />
      <ListItem icon="target" title="Metas" subtitle="Semana, mês e ano" onPress={() => router.push('/goals')} />
    </ScrollView>
  );
}
