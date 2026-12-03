// Espera a Apple processar o build enviado e libera para o grupo interno de teste.
import { api } from './asc.mjs';

const APP_ID = '6842107724';
const GROUP_ID = '79a8020f-e40c-4d97-af26-e606a63658be'; // "Equipe FLOWRITMO"
const BUILD = process.env.BUILD_NUMBER || process.env.GITHUB_RUN_NUMBER;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let build = null;
for (let i = 0; i < 45; i++) {
  const res = await api(`/v1/builds?filter[app]=${APP_ID}&filter[version]=${BUILD}&limit=1`);
  const json = res.ok ? await res.json() : { data: [] };
  build = json.data[0];
  const state = build?.attributes?.processingState ?? 'ainda não apareceu';
  console.log(`Build ${BUILD}: ${state}`);
  if (state === 'VALID') break;
  if (state === 'FAILED' || state === 'INVALID') {
    console.log(`::error::A Apple recusou o build ${BUILD} (${state}).`);
    process.exit(1);
  }
  await sleep(60_000);
}
if (build?.attributes?.processingState !== 'VALID') {
  console.log('::warning::A Apple ainda está processando; libere o build no App Store Connect quando terminar.');
  process.exit(0);
}
const body = (type, id) => JSON.stringify({ data: [{ type, id }] });
const ok = (r) => r.status === 204 || r.status === 201 || r.status === 200;

// O grupo "Equipe FLOWRITMO" foi criado com "distribuição automática", e a Apple não deixa
// pôr builds nele pela API. Então usamos um grupo interno sem automático, com os mesmos testadores.
const NAME = 'FLOWRITMO Testes';
const groups = await (await api(`/v1/apps/${APP_ID}/betaGroups?limit=50`)).json();
let target = (groups.data ?? []).find((g) => g.attributes.name === NAME);
if (!target) {
  const r = await api('/v1/betaGroups', {
    method: 'POST',
    body: JSON.stringify({
      data: {
        type: 'betaGroups',
        attributes: { name: NAME, isInternalGroup: true, hasAccessToAllBuilds: false },
        relationships: { app: { data: { type: 'apps', id: APP_ID } } },
      },
    }),
  });
  const j = await r.json();
  if (!ok(r)) {
    console.log(`::warning::Não consegui criar o grupo de teste (${r.status}): ${JSON.stringify(j)}`);
    process.exit(0);
  }
  target = j.data;
}
// mesmos testadores do grupo principal
const testers = await (await api(`/v1/betaGroups/${GROUP_ID}/betaTesters?limit=100`)).json();
const ids = (testers.data ?? []).map((t) => ({ type: 'betaTesters', id: t.id }));
if (ids.length) await api(`/v1/betaGroups/${target.id}/relationships/betaTesters`, { method: 'POST', body: JSON.stringify({ data: ids }) });

const r = await api(`/v1/betaGroups/${target.id}/relationships/builds`, { method: 'POST', body: body('builds', build.id) });
if (ok(r)) console.log(`Build ${BUILD} liberado para os testadores (${ids.length}) ✅`);
else console.log(`::warning::Não consegui liberar (${r.status}): ${await r.text()}`);
