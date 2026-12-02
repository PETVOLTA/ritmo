// Revoga os certificados de DESENVOLVIMENTO da conta Apple antes de cada build.
// Cada máquina do GitHub cria um certificado novo e leva a chave embora quando é
// apagada; o próximo build encontra o certificado "órfão" e o arquivamento falha.
// Os certificados de distribuição (App Store/TestFlight) não são tocados.
import crypto from 'node:crypto';
import fs from 'node:fs';

const { ASC_KEY_ID, ASC_ISSUER_ID, KEY_PATH } = process.env;
const key = fs.readFileSync(KEY_PATH, 'utf8');

const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const head = b64({ alg: 'ES256', kid: ASC_KEY_ID, typ: 'JWT' });
const body = b64({ iss: ASC_ISSUER_ID, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' });
const sig = crypto.sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
const token = `${head}.${body}.${sig}`;

const api = (path, init = {}) =>
  fetch(`https://api.appstoreconnect.apple.com${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
  });

const res = await api('/v1/certificates?filter[certificateType]=DEVELOPMENT,IOS_DEVELOPMENT&limit=200');
if (!res.ok) {
  console.log(`::warning::Não consegui listar certificados (${res.status}): ${await res.text()}`);
  process.exit(0);
}
const { data } = await res.json();
console.log(`Certificados de desenvolvimento encontrados: ${data.length}`);
for (const c of data) {
  const r = await api(`/v1/certificates/${c.id}`, { method: 'DELETE' });
  console.log(`- ${c.attributes.name} (${c.attributes.certificateType}) → ${r.status === 204 ? 'revogado' : `falhou ${r.status}`}`);
}
