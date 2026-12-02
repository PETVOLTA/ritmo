// Revoga os certificados de DESENVOLVIMENTO da conta Apple antes de cada build
// (autorizado pelo Paulo). Cada máquina do GitHub cria um certificado novo e leva
// a chave embora; o próximo build encontra o certificado "órfão" e falha.
// Os certificados de distribuição (App Store/TestFlight) não são tocados.
import { api } from './asc.mjs';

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
