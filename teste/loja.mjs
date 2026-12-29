// Prepara a pasta para o pacote da loja da Zepp: só Balance 2 (o relógio que vamos testar), sem a tela de teste.
import { cpSync, readFileSync, writeFileSync } from 'node:fs'

writeFileSync('lib/variante.js', 'export const LOJA = true\n')
const a = JSON.parse(readFileSync('app.json', 'utf8'))
const t = a.targets.common
t.platforms = [9568512, 9568513, 9568515].map((deviceSource) => ({ name: 'balance2', deviceSource }))
a.app.version = { code: 11, name: '1.1.0' }
a.app.description = 'Treinos do iPhone, tiros e prova hibrida dentro do treino'
writeFileSync('app.json', JSON.stringify(a, null, 2))
cpSync('assets/common.r', 'assets/common', { recursive: true }) // pacote de um relógio só usa a pasta sem sufixo
