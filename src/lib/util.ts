import type { Etapa, Papel } from './tipos'

export const NOME_PRODUTO = 'Pastoreio'

export const ETAPAS: { id: Etapa; nome: string; acao: string }[] = [
  { id: 'novo', nome: 'Novo', acao: 'Fazer o primeiro contato' },
  { id: 'relacionamento', nome: 'Relacionamento', acao: 'Convidar pra um encontro' },
  { id: 'integracao', nome: 'Integração', acao: 'Conversar sobre membresia' },
  { id: 'membresia', nome: 'Membresia', acao: 'Convidar pra um pequeno grupo' },
  { id: 'pequeno_grupo', nome: 'Pequeno grupo', acao: 'Convidar pra servir' },
]

export const PAPEIS: Record<Papel, string> = {
  admin: 'Administrador',
  pastor: 'Pastor',
  tesoureiro: 'Tesoureiro',
  obreiro: 'Obreiro',
  secretario: 'Secretário(a)',
  membro: 'Membro',
}

// "Pastor · Administrador": cargo na igreja + nível de acesso (sem repetir quando é o mesmo)
export const rotuloCargo = (m: { papel: Papel; titulo?: string | null }) => {
  const t = m.titulo?.trim()
  return t && t.toLowerCase() !== PAPEIS[m.papel].toLowerCase() ? `${t} · ${PAPEIS[m.papel]}` : PAPEIS[m.papel]
}

// equipe = quem cuida das pessoas; membro só vê a própria ficha
export const ehEquipe = (p?: Papel) => !!p && p !== 'membro'

export const podeFinanceiro = (p?: Papel) => p === 'admin' || p === 'pastor' || p === 'tesoureiro'
export const podeEquipe = (p?: Papel) => p === 'admin' || p === 'pastor'
export const podeSecretaria = (p?: Papel) => p === 'admin' || p === 'pastor' || p === 'secretario'
// pedidos de oração e de visita/conversa dos membros (a oração "só pros pastores" o banco mostra só pra pastor)
export const podePedidos = (p?: Papel) => p === 'admin' || p === 'pastor' || p === 'obreiro' || p === 'secretario'

export function linkWhats(telefone: string | null, texto = '') {
  if (!telefone) return null
  let n = telefone.replace(/\D/g, '')
  if (n.length <= 11) n = '55' + n
  return `https://wa.me/${n}${texto ? '?text=' + encodeURIComponent(texto) : ''}`
}

// ignora títulos como Pr., Pra., Dr., Dona, Seu
export const primeiroNome = (nome: string) => {
  const partes = nome.trim().split(/\s+/)
  return partes.find((p) => !/^(pr|pra|pastor|pastora|dr|dra|dona|seu|irmã|irmão|ir)\.?$/i.test(p)) ?? partes[0]
}

export const hojeISO = () => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

// início/fim de um dia local em ISO (UTC), pra filtrar timestamptz certo
export const inicioDia = (d = hojeISO()) => new Date(`${d}T00:00:00`).toISOString()
export const fimDia = (d = hojeISO()) => new Date(`${d}T23:59:59`).toISOString()

export const dataBR = (iso: string | null) => {
  if (!iso) return ''
  const [a, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}${a !== String(new Date().getFullYear()) ? '/' + a : ''}`
}

const SEMANA_CURTA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
export const diaDaSemana = (iso: string) => SEMANA_CURTA[new Date(`${iso.slice(0, 10)}T12:00:00`).getDay()]

// próxima data (hoje incluso) de um dia da semana: 0 = domingo ... 6 = sábado
export function proximoDia(dia: number) {
  const d = new Date(`${hojeISO()}T12:00:00`)
  d.setDate(d.getDate() + ((dia - d.getDay() + 7) % 7))
  return d.toLocaleDateString('sv-SE')
}

// "sáb, 05/12 às 19:30"
export const quandoBR = (iso: string) => `${diaDaSemana(new Date(iso).toLocaleDateString('sv-SE'))}, ${dataBR(new Date(iso).toLocaleDateString('sv-SE'))} às ${horaBR(iso)}`

export const horaBR = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

export const dinheiro = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export const iniciais = (nome: string) =>
  nome.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('')

export function situacaoPrazo(prazo: string | null) {
  if (!prazo) return null
  const hoje = hojeISO()
  if (prazo < hoje) return { rotulo: 'Atrasado', classe: 'tag tag-alerta' }
  if (prazo === hoje) return { rotulo: 'Hoje', classe: 'tag tag-hoje' }
  return { rotulo: 'No prazo', classe: 'tag' }
}

// mês/dia do aniversário (ignora o ano)
export const mesDia = (nasc: string) => nasc.slice(5, 10)

export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho',
  'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']

// valor digitado em reais: aceita vírgula OU ponto pros centavos (o teclado numérico de
// alguns celulares Samsung não tem vírgula). "389.04" e "389,04" = 389,04; "1.500" e "1.500,50" = milhar.
export function lerDinheiro(t: string): number {
  const s = t.trim().replace(/[R$\s]/g, '')
  if (!s) return NaN
  const v = s.lastIndexOf(','), p = s.lastIndexOf('.')
  let dec: ',' | '.' | null = null
  if (v >= 0 && p >= 0) dec = v > p ? ',' : '.'
  else if (v >= 0) dec = ','
  else if (p >= 0) dec = s.split('.').length === 2 && s.length - p - 1 !== 3 ? '.' : null
  const mil = dec === ',' ? '.' : dec === '.' ? ',' : /[.,]/
  const limpo = s.split(mil).join('')
  return Number(dec ? limpo.replace(dec, '.') : limpo)
}
