import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { buscarTudo } from '../lib/buscarTudo'
import { useSessao } from '../lib/sessao'
import type { Contribuicao, Contribuinte, Pessoa } from '../lib/tipos'
import { dinheiro, podeFinanceiro } from '../lib/util'
import Folha from '../componentes/Folha'
import TesAbas from '../componentes/TesAbas'
import { baixarRelacao } from '../lib/planilhaRelacao'

const MES3 = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
type Tipo = 'dizimo' | 'oferta'

// relação de dizimistas e ofertantes: quem contribuiu em cada mês (igual à aba "Relação" da planilha)
export default function TesRelacao() {
  const { igreja, papel } = useSessao()
  const [contribuintes, setContribuintes] = useState<Contribuinte[] | null>(null)
  const [valores, setValores] = useState<Contribuicao[]>([])
  const [doCaixa, setDoCaixa] = useState<Contribuicao[]>([])
  const [soCampanha, setSoCampanha] = useState<Set<string>>(new Set())
  const todosValores = useMemo(() => [...valores, ...doCaixa], [valores, doCaixa])
  const [pessoas, setPessoas] = useState<Pessoa[]>([])
  const [ano, setAno] = useState(new Date().getFullYear())
  const [tipo, setTipo] = useState<Tipo>('dizimo')
  const [filtro, setFiltro] = useState<'todos' | 'fieis' | 'irregulares' | 'nunca' | 'emdia' | 'atencao' | 'afastados'>('todos')
  const [busca, setBusca] = useState('')
  const [celula, setCelula] = useState<{ c: Contribuinte; mes: number } | null>(null)
  const [ficha, setFicha] = useState<Contribuinte | 'novo' | null>(null)
  // relação pra divulgar: código fixo de cada pessoa no lugar do nome
  const [comCodigo, setComCodigo] = useState(false)
  const [baixar, setBaixar] = useState(false)

  async function carregar() {
    if (!igreja || !podeFinanceiro(papel)) return
    const [c, v, l] = await Promise.all([
      buscarTudo<Contribuinte>((de, ate) => supabase.from('contribuintes').select('*').eq('igreja_id', igreja.id).order('codigo').order('id').range(de, ate)),
      buscarTudo<Contribuicao>((de, ate) => supabase.from('contribuicoes').select('*').eq('igreja_id', igreja.id).order('id').range(de, ate)),
      // dízimos e ofertas lançados no caixa já com o contribuinte
      buscarTudo<{ id: string; contribuinte_id: string; data: string; valor: number; tipo: string; campanha: string | null }>((de, ate) => supabase.from('lancamentos')
        .select('id, contribuinte_id, data, valor, tipo, campanha').eq('igreja_id', igreja.id).not('contribuinte_id', 'is', null).order('id').range(de, ate)),
    ])
    const lancs = (l.data ?? []) as { id: string; contribuinte_id: string; data: string; valor: number; tipo: string; campanha: string | null }[]
    // quem só aparece em lançamento de campanha (ex.: oferta externa) não é dizimista nem ofertante da igreja
    const deCampanha = (x: { campanha: string | null }) => !!x.campanha?.trim()
    const soCamp = new Set(lancs.filter(deCampanha).map((x) => x.contribuinte_id))
    for (const x of lancs) if (!deCampanha(x)) soCamp.delete(x.contribuinte_id)
    setSoCampanha(soCamp)
    setDoCaixa(lancs.filter((x) => !deCampanha(x))
      .filter((x) => x.tipo === 'dizimo' || x.tipo === 'oferta')
      .map((x) => ({ id: 'l:' + x.id, contribuinte_id: x.contribuinte_id, ano: Number(x.data.slice(0, 4)), mes: Number(x.data.slice(5, 7)), tipo: x.tipo as Tipo, valor: Number(x.valor) })))
    setContribuintes((c.data as Contribuinte[]) ?? [])
    setValores((v.data as Contribuicao[]) ?? [])
  }
  useEffect(() => { carregar() }, [igreja?.id, papel])
  useEffect(() => {
    if (!igreja) return
    supabase.from('pessoas').select('id, nome').eq('igreja_id', igreja.id).eq('ativo', true).order('nome')
      .then(({ data }) => setPessoas((data as Pessoa[]) ?? []))
  }, [igreja?.id])

  const anos = useMemo(() => [...new Set([...todosValores.map((v) => v.ano), new Date().getFullYear()])].sort(), [todosValores])

  const calcular = (tp: Tipo) => {
    const doAno = todosValores.filter((v) => v.ano === ano && v.tipo === tp)
    const mapa = new Map<string, (number | null)[]>()
    for (const v of doAno) {
      const linha = mapa.get(v.contribuinte_id) ?? Array(12).fill(null)
      linha[v.mes - 1] = (linha[v.mes - 1] ?? 0) + Number(v.valor)
      mapa.set(v.contribuinte_id, linha)
    }
    // meses que já têm algum valor no ano (pra medir quem é fiel)
    const mesesComDado = [...new Set(doAno.map((v) => v.mes))].sort((a, b) => a - b)
    const ultimoMes = mesesComDado[mesesComDado.length - 1] ?? 0
    // quem é desta relação: tem valor neste tipo em algum ano, ou ainda não tem valor nenhum
    const tiposDe = new Map<string, Set<string>>()
    for (const v of todosValores) tiposDe.set(v.contribuinte_id, (tiposDe.get(v.contribuinte_id) ?? new Set()).add(v.tipo))
    const daRelacao = (contribuintes ?? []).filter((c) => {
      const t = tiposDe.get(c.id)
      if (!t && soCampanha.has(c.id)) return false
      if (t) return t.has(tp) // já contribuiu: aparece na relação do que deu
      if (/\(dízimos\)$/.test(c.codigo)) return tp === 'dizimo'
      if (/\(ofertas\)$/.test(c.codigo)) return tp === 'oferta'
      return true // sem valor nenhum ainda: aparece nas duas
    })
    // situação do dizimista, de janeiro até o último mês com dados da relação (como o tesoureiro conta):
    // em dia = todos os meses; atenção = faltou 1 mês; inadimplente = faltaram 2 meses ou mais
    const hoje = new Date()
    const atual = ano < hoje.getFullYear() ? 12 : ano > hoje.getFullYear() ? 1 : hoje.getMonth() + 1
    const fim = Math.min(ultimoMes || atual, atual)
    const linhas = daRelacao.map((c) => {
      const vals = mapa.get(c.id) ?? Array(12).fill(null)
      const meses = vals.filter((x) => x).length
      const total = vals.reduce((s: number, x) => s + (x ?? 0), 0)
      const situacao = meses === 0 ? 'nunca' : ultimoMes && meses >= Math.ceil(ultimoMes * 0.75) ? 'fieis' : 'irregulares'
      const ultimo = vals.reduce((u: number, x, k) => (x ? k + 1 : u), 0)
      const faltando = meses ? Array.from({ length: fim }, (_, k) => k + 1).filter((m) => !vals[m - 1]) : []
      const nivel = meses === 0 ? 'nunca' : faltando.length === 0 ? 'emdia' : faltando.length === 1 ? 'atencao' : 'afastados'
      return { c, vals, meses, total, situacao, ultimo, nivel, faltando }
    })
    const totMes = Array.from({ length: 12 }, (_, k) => linhas.reduce((s, l) => s + (l.vals[k] ?? 0), 0))
    const conta = (s: string) => linhas.filter((l) => l.situacao === s).length
    const nivel = (n: string) => linhas.filter((l) => l.nivel === n).length
    return { linhas, totMes, total: totMes.reduce((s, x) => s + x, 0), ultimoMes, atual, fim, emDia: nivel('emdia'), atencao: nivel('atencao'), afastados: nivel('afastados'), fieis: conta('fieis'), irregulares: conta('irregulares'), nunca: conta('nunca') }
  }
  const r = useMemo(() => calcular(tipo), [contribuintes, todosValores, ano, tipo, soCampanha])

  if (!podeFinanceiro(papel)) return <p className="vazio">A tesouraria é visível só pra pastor, tesoureiro e administrador.</p>
  if (!contribuintes) return <div className="spinner" />

  const nomeDe = (c: Contribuinte) => pessoas.find((p) => p.id === c.pessoa_id)?.nome ?? c.nome ?? c.codigo
  const codDe = (c: Contribuinte) => c.cod_publico ?? '—'
  const t = busca.trim().toLowerCase()
  const lista = r.linhas
    .filter((l) => filtro === 'todos' || (['emdia', 'atencao', 'afastados'].includes(filtro) ? l.nivel === filtro : l.situacao === filtro))
    .filter((l) => !t || [nomeDe(l.c), l.c.codigo, codDe(l.c)].some((x) => x.toLowerCase().includes(t)))
    .sort((a, b) => comCodigo ? codDe(a.c).localeCompare(codDe(b.c)) : b.total - a.total || nomeDe(a.c).localeCompare(nomeDe(b.c)))
  const maior = Math.max(1, ...r.totMes)
  const comValor = r.fieis + r.irregulares
  const valorCel = celula ? valores.find((v) => v.contribuinte_id === celula.c.id && v.ano === ano && v.mes === celula.mes && v.tipo === tipo) : undefined
  const pct = (n: number) => (r.linhas.length ? Math.round((n / r.linhas.length) * 100) : 0)

  return (
    <div className="tesouraria tes-relacao">
      <div className="cabecalho">
        <h1 className="titulo">Tesouraria</h1>
        <div className="acoes-topo sem-impressao">
          <select className="sel-ano" value={ano} onChange={(e) => setAno(Number(e.target.value))}>
            {anos.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          <Link className="btn" to="/financeiro/importar?volta=relacao" title="A relação da planilha substitui a do ano inteiro">Subir planilha da relação</Link>
          <button className="btn" onClick={() => setBaixar(true)}>Baixar planilha</button>
          <button className="btn" onClick={() => window.print()}>Imprimir / PDF</button>
          <button className="btn btn-primario" onClick={() => setFicha('novo')}>+ Cadastrar dizimista/ofertante</button>
        </div>
      </div>
      <TesAbas />
      <p className="so-impressao">{igreja?.nome} · Relação de {tipo === 'dizimo' ? 'dizimistas' : 'ofertantes'} · {ano}</p>

      <div className="rel-barra sem-impressao">
        <div className="seg">
          <button className={tipo === 'dizimo' ? 'ativo' : ''} onClick={() => { setTipo('dizimo'); setFiltro('todos') }}>Dizimistas</button>
          <button className={tipo === 'oferta' ? 'ativo' : ''} onClick={() => { setTipo('oferta'); setFiltro('todos') }}>Ofertantes</button>
        </div>
        <label className="chave" title="Pra imprimir ou mostrar a relação sem os nomes">
          <input type="checkbox" checked={comCodigo} onChange={(e) => setComCodigo(e.target.checked)} /> Mostrar códigos no lugar dos nomes
        </label>
      </div>

      {contribuintes.length === 0 ? (
        <section className="painel boas-vindas-tes">
          <h2>A relação vem da sua planilha</h2>
          <p className="suave">Se a planilha tem as abas "Relação Dizimista(s)" e "Relação Ofertante(s)", é só trazer ela de novo: o app monta a relação sozinho. Ou adicione os contribuintes à mão.</p>
          <Link className="btn btn-primario btn-grande" to="/financeiro/importar">Trazer planilha</Link>
        </section>
      ) : (
        <>
          <div className="numeros cinco">
            <div className="numero"><span>{tipo === 'dizimo' ? 'Dízimos' : 'Ofertas'} em {ano}</span><strong className="valor">{dinheiro(r.total)}</strong><small>{comValor} {tipo === 'dizimo' ? 'dizimistas' : 'ofertantes'} contribuíram</small></div>
            {tipo === 'dizimo' ? (
              <>
                <button className={'numero' + (filtro === 'emdia' ? ' ativo' : '')} onClick={() => setFiltro(filtro === 'emdia' ? 'todos' : 'emdia')}>
                  <span>🟢 Em dia</span><strong className="pos">{r.emDia}</strong><small>todos os meses, de jan a {MES3[Math.max(0, r.fim - 1)]}</small></button>
                <button className={'numero' + (filtro === 'atencao' ? ' ativo' : '')} onClick={() => setFiltro(filtro === 'atencao' ? 'todos' : 'atencao')}>
                  <span>🟡 Faltou 1 mês</span><strong className="ambar">{r.atencao}</strong><small>deixou de dar em um mês</small></button>
                <button className={'numero' + (filtro === 'afastados' ? ' ativo' : '')} onClick={() => setFiltro(filtro === 'afastados' ? 'todos' : 'afastados')}>
                  <span>🔴 Inadimplentes</span><strong className={r.afastados ? 'neg' : ''}>{r.afastados}</strong><small>2 meses ou mais sem dízimo</small></button>
              </>
            ) : (
              <>
                <button className={'numero' + (filtro === 'fieis' ? ' ativo' : '')} onClick={() => setFiltro(filtro === 'fieis' ? 'todos' : 'fieis')}>
                  <span>Fiéis</span><strong>{r.fieis}</strong><small>{pct(r.fieis)}% · em 3 de cada 4 meses ou mais</small></button>
                <button className={'numero' + (filtro === 'irregulares' ? ' ativo' : '')} onClick={() => setFiltro(filtro === 'irregulares' ? 'todos' : 'irregulares')}>
                  <span>Irregulares</span><strong>{r.irregulares}</strong><small>{pct(r.irregulares)}% · contribuíram às vezes</small></button>
              </>
            )}
            <button className={'numero' + (filtro === 'nunca' ? ' ativo' : '')} onClick={() => setFiltro(filtro === 'nunca' ? 'todos' : 'nunca')}>
              <span>Sem contribuição</span><strong>{r.nunca}</strong><small>{pct(r.nunca)}% · nada em {ano}</small></button>
            <div className="numero"><span>Média por mês</span><strong className="valor">{dinheiro(r.total / Math.max(1, r.ultimoMes))}</strong><small>até {r.ultimoMes ? MES3[r.ultimoMes - 1] : '–'}</small></div>
          </div>

          <section className="painel">
            <h2>{tipo === 'dizimo' ? 'Dízimos' : 'Ofertas'} por mês (R$)</h2>
            <div className="grafico-ano baixo">
              {r.totMes.map((v, i) => (
                <div key={i} className="ga-mes" title={`${MES3[i]}: ${dinheiro(v)}`}>
                  <div className="ga-barras ga-com-valor">
                    {v > 0 && <b className="ga-valor"><span className="ga-cheio">{numero(Math.round(v))}</span><span className="ga-curto">{curto(v)}</span></b>}
                    <i className={'ga-sozinha ' + (tipo === 'dizimo' ? 'ga-diz' : 'ga-ofe')} style={{ height: `calc(${(v / maior) * 100}% - ${(v / maior) * 18}px)` }} /></div>
                  <span>{MES3[i]}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="painel">
            <div className="lista-topo">
              <h2>Relação {filtro !== 'todos' && <small className="suave">· {({ fieis: 'fiéis', nunca: 'sem contribuição', irregulares: 'irregulares', emdia: 'em dia', atencao: 'faltou 1 mês', afastados: 'inadimplentes' } as Record<string, string>)[filtro]}</small>}</h2>
              <input className="busca sem-impressao" type="search" placeholder={comCodigo ? 'Buscar código' : 'Buscar nome ou código'} value={busca} onChange={(e) => setBusca(e.target.value)} />
            </div>
            <p className="dica sem-impressao">Toque num mês pra lançar, corrigir ou tirar um valor. Toque no nome pra ligar à ficha da pessoa.</p>
            <div className="tabela-rolar">
              <table className="tabela-ano tabela-relacao">
                <thead><tr><th>{comCodigo ? 'Código' : 'Contribuinte'}</th>{tipo === 'dizimo' && <th className="esq">Situação</th>}{MES3.map((m, i) => <th key={m} className={faixa(i)}>{m}</th>)}<th>Total</th></tr></thead>
                <tbody>
                  {lista.map((l) => (
                    <tr key={l.c.id}>
                      <th><button className="link-nome" onClick={() => setFicha(l.c)}>{comCodigo ? <span className="cod-pub">{codDe(l.c)}</span>
                        : <>{nomeDe(l.c)}<small>{codDe(l.c)}</small></>}</button></th>
                      {tipo === 'dizimo' && (
                        <td className="esq sit-td">{l.nivel === 'nunca' ? <span className="sit-tag cinza">sem dízimo</span>
                          : l.nivel === 'emdia' ? <span className="sit-tag ok">em dia</span>
                            : <span className={'sit-tag ' + (l.nivel === 'atencao' ? 'aviso' : 'atraso')} title={'Sem dízimo em: ' + l.faltando.map((m) => MES3[m - 1]).join(', ')}>
                            {l.nivel === 'atencao' ? `faltou ${MES3[l.faltando[0] - 1]}` : `faltam ${l.faltando.length} meses`}</span>}</td>
                      )}
                      {l.vals.map((v, k) => (
                        <td key={k} className={faixa(k)}><button className={'cel' + (v ? ' cheia' : '')} onClick={() => setCelula({ c: l.c, mes: k + 1 })}>{v ? numero(v) : '·'}</button></td>
                      ))}
                      <td className="tot">{l.total ? numero(l.total) : '–'}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr><th>Total</th>{tipo === 'dizimo' && <td />}{r.totMes.map((v, k) => <td key={k} className={faixa(k)}>{v ? numero(v) : '–'}</td>)}<td className="tot">{numero(r.total)}</td></tr>
                </tfoot>
              </table>
            </div>
          </section>
        </>
      )}

      <Folha titulo={celula ? `${nomeDe(celula.c)} · ${MES3[celula.mes - 1]}/${ano}` : ''} aberta={!!celula} fechar={() => setCelula(null)}>
        {celula && <FormValor key={celula.c.id + celula.mes} atual={valorCel} tipo={tipo}
          doCaixa={doCaixa.filter((x) => x.contribuinte_id === celula.c.id && x.ano === ano && x.mes === celula.mes && x.tipo === tipo)}
          salvar={async (valor) => {
            if (valorCel && valor) await supabase.from('contribuicoes').update({ valor }).eq('id', valorCel.id)
            else if (valorCel) await supabase.from('contribuicoes').delete().eq('id', valorCel.id)
            else if (valor) await supabase.from('contribuicoes').insert({ igreja_id: igreja!.id, contribuinte_id: celula.c.id, ano, mes: celula.mes, tipo, valor })
            setCelula(null); carregar()
          }} />}
      </Folha>

      <Folha titulo="Baixar planilha da relação" aberta={baixar} fechar={() => setBaixar(false)}>
        {baixar && <div className="form">
          <p className="dica">Sai um arquivo Excel de {ano} com duas abas, Dizimistas e Ofertantes, igual à relação do app: valores por mês, total e situação.</p>
          {[true, false].map((cod) => (
            <button key={String(cod)} className={'btn' + (cod ? ' btn-primario' : '')} onClick={async () => {
              await baixarRelacao({ igreja: igreja?.nome ?? '', ano, comCodigo: cod, abas: (['dizimo', 'oferta'] as Tipo[]).map((tp) => {
                const x = calcular(tp)
                return { tipo: tp, fim: x.fim, totMes: x.totMes, linhas: x.linhas.map((l) => ({ nome: cod ? codDe(l.c) : nomeDe(l.c), cod: codDe(l.c), vals: l.vals, total: l.total, nivel: l.nivel, faltando: l.faltando })) }
              }) })
              setBaixar(false)
            }}>{cod ? 'Com códigos (para divulgar)' : 'Com nomes (só pra tesouraria)'}</button>
          ))}
          <p className="dica">Os códigos são fixos: cada pessoa tem sempre o mesmo. Só admin, pastor e tesoureiro veem quem é quem.</p>
        </div>}
      </Folha>

      <Folha titulo={ficha === 'novo' ? 'Cadastrar dizimista/ofertante' : 'Dizimista/ofertante'} aberta={!!ficha} fechar={() => setFicha(null)}>
        {ficha && <FormContribuinte key={ficha === 'novo' ? 'novo' : ficha.id} inicial={ficha === 'novo' ? null : ficha} pessoas={pessoas}
          salvar={async (x) => {
            const { error } = ficha === 'novo'
              ? await supabase.from('contribuintes').insert({ igreja_id: igreja!.id, ...x })
              : await supabase.from('contribuintes').update(x).eq('id', ficha.id)
            if (error) return /unique|duplicate/.test(error.message) ? 'Já existe alguém com esse nome ou código na relação.' : 'Não deu pra salvar.'
            setFicha(null); carregar(); return null
          }}
          apagar={ficha === 'novo' ? undefined : async () => { await supabase.from('contribuintes').delete().eq('id', ficha.id); setFicha(null); carregar() }} />}
      </Folha>
    </div>
  )
}

function FormValor({ atual, tipo, doCaixa, salvar }: { atual?: Contribuicao; tipo: Tipo; doCaixa: Contribuicao[]; salvar: (v: number | null) => Promise<void> }) {
  const [valor, setValor] = useState(atual ? String(atual.valor).replace('.', ',') : '')
  const [erro, setErro] = useState('')
  function enviar(e: FormEvent) {
    e.preventDefault()
    const v = valor.trim() ? Number(valor.replace(/\./g, '').replace(',', '.')) : null
    if (v !== null && (!v || v < 0)) { setErro('Valor inválido.'); return }
    salvar(v || null)
  }
  return (
    <form className="form" onSubmit={enviar}>
      {doCaixa.length > 0 && (
        <p className="imp-saldo">Lançado no caixa neste mês: <b>{dinheiro(doCaixa.reduce((s, x) => s + x.valor, 0))}</b> ({doCaixa.length} {doCaixa.length === 1 ? 'lançamento' : 'lançamentos'}). Pra mudar, corrija na aba Mês.</p>
      )}
      <label>{doCaixa.length ? 'Valor a mais, fora do caixa (R$)' : `${tipo === 'dizimo' ? 'Dízimo' : 'Oferta'} do mês (R$)`}
        <input inputMode="decimal" autoFocus value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" />
      </label>
      <p className="dica">Valor anotado só na relação (como na planilha). Pra entrar no caixa também, lance na aba Mês com o nome de quem deu.</p>
      {erro && <p className="erro">{erro}</p>}
      <button className="btn btn-primario">Salvar</button>
      {atual && <button type="button" className="btn btn-perigo" onClick={() => salvar(null)}>Tirar este valor</button>}
    </form>
  )
}

const MARCA_REL = /\s*\((dízimos|ofertas)\)$/
function FormContribuinte({ inicial, pessoas, salvar, apagar }: {
  inicial: Contribuinte | null; pessoas: Pessoa[]
  salvar: (x: { codigo: string; nome: string | null; pessoa_id: string | null }) => Promise<string | null>; apagar?: () => void
}) {
  const marca = inicial?.codigo.match(MARCA_REL)?.[1]
  const [nome, setNome] = useState(inicial?.nome ?? '')
  const [codigo, setCodigo] = useState(inicial ? inicial.codigo.replace(MARCA_REL, '') : '')
  const [onde, setOnde] = useState<'ambas' | 'dízimos' | 'ofertas'>(marca === 'dízimos' ? 'dízimos' : marca === 'ofertas' ? 'ofertas' : 'ambas')
  const [pessoaId, setPessoaId] = useState(inicial?.pessoa_id ?? '')
  const [erro, setErro] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  async function enviar(e: FormEvent) {
    e.preventDefault()
    const pessoa = pessoas.find((p) => p.id === pessoaId)
    const base = codigo.trim() || nome.trim() || pessoa?.nome || ''
    if (!base) { setErro('Coloque o nome da pessoa.'); return }
    // quem ainda não deu nada aparece só na relação escolhida (a marca fica no código)
    const cod = onde === 'ambas' ? base : `${base} (${onde})`
    setErro((await salvar({ codigo: cod, nome: nome.trim() || pessoa?.nome || null, pessoa_id: pessoaId || null })) ?? '')
  }
  return (
    <form className="form" onSubmit={enviar}>
      {inicial?.cod_publico && <p className="imp-saldo">Código na relação divulgada: <b>{inicial.cod_publico}</b></p>}
      <label>Nome<input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome como vai aparecer na relação" autoFocus={!inicial} /></label>
      <fieldset className="pergunta">
        <legend>Entra na relação de</legend>
        <div className="seg">
          <button type="button" className={onde === 'dízimos' ? 'ativo' : ''} onClick={() => setOnde('dízimos')}>Dizimistas</button>
          <button type="button" className={onde === 'ofertas' ? 'ativo' : ''} onClick={() => setOnde('ofertas')}>Ofertantes</button>
          <button type="button" className={onde === 'ambas' ? 'ativo' : ''} onClick={() => setOnde('ambas')}>As duas</button>
        </div>
      </fieldset>
      <label>Ficha de membro<select value={pessoaId} onChange={(e) => setPessoaId(e.target.value)}>
          <option value="">Não ligar a uma ficha</option>
          {pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
      </label>
      <label>Código<input value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="Opcional. Ex.: código anonimizado da planilha" /></label>
      {erro && <p className="erro">{erro}</p>}
      <button className="btn btn-primario">Salvar</button>
      {apagar && (!confirmar
        ? <button type="button" className="btn btn-perigo" onClick={() => setConfirmar(true)}>Tirar da relação</button>
        : <div className="cartao"><span>Tirar esta pessoa e todos os valores dela da relação? Não dá pra desfazer.</span>
          <div className="acoes"><button type="button" className="btn btn-perigo" onClick={apagar}>Sim, tirar</button>
            <button type="button" className="btn" onClick={() => setConfirmar(false)}>Cancelar</button></div></div>)}
    </form>
  )
}

// valor curto pra caber em cima da barra no celular (8.718 → 8,7k)
const curto = (v: number) => v >= 1000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'k' : String(Math.round(v))
const numero = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })

// meses alternados com um fundo bem leve, pra separar as colunas
const faixa = (i: number) => (i % 2 ? 'mes-b' : 'mes-a') + (i === new Date().getMonth() ? ' mes-atual' : '')
