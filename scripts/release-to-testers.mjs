// Espera a Apple processar o build enviado e libera para o grupo interno de teste.
import { api } from './asc.mjs';

const APP_ID = '6842107724';
const GROUP_ID = '79a8020f-e40c-4d97-af26-e606a63658be'; // "Equipe FLOWRITMO"
const BUILD = process.env.GITHUB_RUN_NUMBER;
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
let r = await api(`/v1/builds/${build.id}/relationships/betaGroups`, { method: 'POST', body: body('betaGroups', GROUP_ID) });
if (r.status !== 204) {
  const first = await r.text();
  r = await api(`/v1/betaGroups/${GROUP_ID}/relationships/builds`, { method: 'POST', body: body('builds', build.id) });
  if (r.status !== 204) console.log(`::warning::Não consegui liberar (${r.status}): ${first} / ${await r.text()}`);
}
if (r.status === 204) console.log(`Build ${BUILD} liberado para a Equipe FLOWRITMO ✅`);
