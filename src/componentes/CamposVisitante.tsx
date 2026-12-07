import type { Pessoa } from '../lib/tipos'
import { dataBR } from '../lib/util'

// as perguntas do cartão "Prezado visitante", iguais no cadastro pelo link e na secretaria
export type Cartao = Pick<Pessoa, 'nascimento' | 'estado_civil' | 'email' | 'instagram' | 'primeira_visita' | 'convidado_por'
  | 'faixa_etaria' | 'frequenta_igreja' | 'outra_igreja' | 'interesses' | 'visita_dia' | 'visita_horario'>

export const ESTADOS_CIVIS = ['Solteiro(a)', 'Casado(a)', 'Divorciado(a)', 'Viúvo(a)']
export const FAIXAS = { crianca: 'Criança', adolescente: 'Adolescente', jovem: 'Jovem', adulto: 'Adulto', idoso: 'Idoso' } as const
export const INTERESSES = {
  primeira_vez: 'Visita a igreja pela primeira vez',
  unir: 'Quero me unir à igreja',
  conhecer: 'Quero conhecer mais sobre a igreja',
  visita: 'Quero receber uma visita',
} as const

export const cartaoVazio = (): Cartao => ({
  nascimento: null, estado_civil: null, email: null, instagram: null, primeira_visita: new Date().toLocaleDateString('sv-SE'),
  convidado_por: null, faixa_etaria: null, frequenta_igreja: null, outra_igreja: null, interesses: [], visita_dia: null, visita_horario: null,
})

export function CamposVisitante({ v, mudar, semEmail }: { v: Cartao; mudar: (v: Cartao) => void; semEmail?: boolean }) {
  const txt = (k: keyof Cartao) => ({
    value: (v[k] as string) ?? '',
    onChange: (e: { target: { value: string } }) => mudar({ ...v, [k]: e.target.value || null }),
  })
  const marcados = v.interesses ?? []
  const alternar = (k: string) => mudar({ ...v, interesses: marcados.includes(k) ? marcados.filter((x) => x !== k) : [...marcados, k] })
  return (
    <>
      <div className="linha-2">
        <label>Data de nascimento<input type="date" {...txt('nascimento')} /></label>
        <label>Estado civil
          <select {...txt('estado_civil')}>
            <option value="">Escolha</option>
            {ESTADOS_CIVIS.map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
      </div>
      {!semEmail && <label>E-mail<input type="email" {...txt('email')} autoComplete="email" /></label>}
      <label>Instagram<input {...txt('instagram')} placeholder="@seuperfil" autoCapitalize="off" /></label>
      <div className="linha-2">
        <label>Data da visita<input type="date" {...txt('primeira_visita')} /></label>
        <label>Convidado(a) por<input {...txt('convidado_por')} placeholder="Nome de quem convidou" /></label>
      </div>

      <fieldset className="pergunta">
        <legend>Você é</legend>
        <div className="seg seg-quebra">
          {(Object.keys(FAIXAS) as (keyof typeof FAIXAS)[]).map((k) => (
            <button type="button" key={k} className={v.faixa_etaria === k ? 'ativo' : ''}
              onClick={() => mudar({ ...v, faixa_etaria: v.faixa_etaria === k ? null : k })}>{FAIXAS[k]}</button>
          ))}
        </div>
      </fieldset>

      <fieldset className="pergunta">
        <legend>Frequenta alguma igreja?</legend>
        <div className="seg">
          <button type="button" className={v.frequenta_igreja === true ? 'ativo' : ''} onClick={() => mudar({ ...v, frequenta_igreja: true })}>Sim</button>
          <button type="button" className={v.frequenta_igreja === false ? 'ativo' : ''} onClick={() => mudar({ ...v, frequenta_igreja: false, outra_igreja: null })}>Não</button>
        </div>
      </fieldset>
      {v.frequenta_igreja && <label>Qual o nome da igreja?<input {...txt('outra_igreja')} /></label>}

      <fieldset className="pergunta">
        <legend>Você… <small>(pode marcar mais de um)</small></legend>
        <div className="marcar">
          {(Object.keys(INTERESSES) as (keyof typeof INTERESSES)[]).map((k) => (
            <label key={k} className="marcar-item">
              <input type="checkbox" checked={marcados.includes(k)} onChange={() => alternar(k)} /> {INTERESSES[k]}
            </label>
          ))}
        </div>
      </fieldset>
      {marcados.includes('visita') && (
        <div className="linha-2">
          <label>Melhor dia pra visita<input type="date" {...txt('visita_dia')} /></label>
          <label>Horário<input {...txt('visita_horario')} placeholder="Ex.: 19h" /></label>
        </div>
      )}
    </>
  )
}

// respostas do cartão pra mostrar na ficha
export function RespostasVisitante({ p }: { p: Pessoa }) {
  const ints = (p.interesses ?? []).map((k) => INTERESSES[k as keyof typeof INTERESSES]).filter(Boolean)
  const linhas: [string, string | null | undefined][] = [
    ['Data da visita', p.primeira_visita ? dataBR(p.primeira_visita) : null],
    ['Convidado(a) por', p.convidado_por],
    ['Estado civil', p.estado_civil],
    ['Faixa', p.faixa_etaria ? FAIXAS[p.faixa_etaria] : null],
    ['Instagram', p.instagram],
    ['Frequenta igreja', p.frequenta_igreja == null ? null : p.frequenta_igreja ? `Sim${p.outra_igreja ? ` · ${p.outra_igreja}` : ''}` : 'Não'],
    ['Quer receber visita', (p.interesses ?? []).includes('visita') ? [p.visita_dia && dataBR(p.visita_dia), p.visita_horario].filter(Boolean).join(' às ') || 'Sim' : null],
  ]
  const tem = linhas.some(([, x]) => x) || ints.length
  if (!tem) return null
  return (
    <>
      <h2 className="secao">Cartão do visitante</h2>
      {ints.length > 0 && <div className="tags-cartao">{ints.map((x) => <span key={x} className="tag">{x}</span>)}</div>}
      <dl className="dados">
        {linhas.filter(([, x]) => x).map(([k, x]) => <div key={k}><dt>{k}</dt><dd>{x}</dd></div>)}
      </dl>
    </>
  )
}
