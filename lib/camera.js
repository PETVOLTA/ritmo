// Envio pela câmera do iPhone: os tempos vão dentro de um QR Code e chegam ao servidor pela internet do próprio celular.
// Existe porque o app Zepp do iPhone às vezes para de dar internet para a página até o aparelho ser reiniciado.
// Só contas. Quem lê do outro lado: easytime/lib/amazfit-camera.js (mesmo formato).

export const SITE = 'https://easytime-henna.vercel.app/a#'
export const MAIOR = 640 // acima disso o QR Code fica miúdo demais para a tela do relógio

const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]
const rot = (x, n) => (x >>> n) | (x << (32 - n))

/** SHA-256 de texto simples (sem acento), em hexadecimal. */
export function sha256(s) {
  const b = []
  for (let i = 0; i < s.length; i++) b.push(s.charCodeAt(i) & 255)
  const bits = b.length * 8
  b.push(128)
  while (b.length % 64 !== 56) b.push(0)
  b.push(0, 0, 0, 0, (bits >>> 24) & 255, (bits >>> 16) & 255, (bits >>> 8) & 255, bits & 255)
  const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]
  const w = []
  for (let p = 0; p < b.length; p += 64) {
    const v = h.slice()
    for (let i = 0; i < 64; i++) {
      if (i < 16) w[i] = (b[p + i * 4] << 24) | (b[p + i * 4 + 1] << 16) | (b[p + i * 4 + 2] << 8) | b[p + i * 4 + 3]
      else {
        const a = w[i - 15]
        const c = w[i - 2]
        w[i] = (w[i - 16] + (rot(a, 7) ^ rot(a, 18) ^ (a >>> 3)) + w[i - 7] + (rot(c, 17) ^ rot(c, 19) ^ (c >>> 10))) | 0
      }
      const e = v[4]
      const a = v[0]
      const t1 = (v[7] + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & v[5]) ^ (~e & v[6])) + K[i] + w[i]) | 0
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & v[1]) ^ (a & v[2]) ^ (v[1] & v[2]))) | 0
      v.pop()
      v.unshift((t1 + t2) | 0)
      v[4] = (v[4] + t1) | 0
    }
    for (let i = 0; i < 8; i++) h[i] = (h[i] + v[i]) | 0
  }
  return h.map((x) => ('0000000' + (x >>> 0).toString(16)).slice(-8)).join('')
}

const b36 = (n) => Math.max(0, Math.round(n)).toString(36)

/**
 * versão . relógio . início . duração . terminou . etapas . treino . assinatura
 * O relógio é o começo do hash da chave dele e a assinatura usa o hash inteiro, que só o relógio e o servidor têm:
 * ninguém consegue inventar um código para a conta de outra pessoa. Quanto mais curto, mais fácil da câmera ler:
 * do treino vai só o começo do hash da chave; os nomes das etapas o servidor já tem.
 */
export function codigoCamera(chave, x) {
  const h = sha256(chave)
  const r = x.r
  const etapas = r.l
    .map((e) => {
      const t = r.d ? e[1] : e[3]
      const m = r.d ? e[2] : e[4]
      return b36(t) + (m >= 1 ? '-' + b36(m) : '')
    })
    .join('_')
  const treino = r.d ? 'h:' + r.d + ':' + r.f : 'p:' + sha256(r.k).slice(0, 8)
  const corpo = ['1', h.slice(0, 10), b36(x.inicio), b36((x.fim - x.inicio) / 1000), x.feito ? 1 : 0, etapas, treino].join('.')
  return corpo + '.' + sha256(h + '|' + corpo + '|' + h).slice(0, 16)
}
