import writeExcelFile from 'write-excel-file/browser'
import { supabase } from './supabase'

// tudo o que a igreja tem no banco; o RLS já deixa só os dados desta igreja
const TABELAS = [
  'igrejas', 'pessoas', 'dados_sensiveis', 'equipe', 'convites', 'contatos', 'agenda', 'avisos', 'confirmacoes',
  'pedidos', 'intercessoes', 'cultos', 'presencas', 'lancamentos', 'despesas_fixas', 'fechamentos',
  'contribuintes', 'contribuicoes', 'sete_turmas', 'sete_alunos', 'sete_pagamentos',
] as const

type Linha = Record<string, unknown>

async function lerTabela(t: string): Promise<Linha[] | null> {
  const todas: Linha[] = []
  for (let i = 0; ; i += 1000) {
    const { data, error } = await supabase.from(t).select('*').range(i, i + 999)
    if (error) return todas.length ? todas : null
    todas.push(...((data as Linha[]) ?? []))
    if (!data || data.length < 1000) return todas
  }
}

export async function lerTudo(aoAvancar?: (feitas: number, total: number) => void) {
  const dados: Record<string, Linha[]> = {}
  let n = 0
  for (const t of TABELAS) {
    const ls = await lerTabela(t)
    if (ls) dados[t] = ls
    aoAvancar?.(++n, TABELAS.length)
  }
  return dados
}

const hoje = () => new Date().toISOString().slice(0, 10)

function baixar(blob: Blob, nome: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = nome
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

// arquivo completo (.json): é o que serve pra restaurar se algo der errado
export function baixarJson(dados: Record<string, Linha[]>) {
  const doc = { app: 'Pastoreio', gerado_em: new Date().toISOString(), tabelas: dados }
  baixar(new Blob([JSON.stringify(doc)], { type: 'application/json' }), `copia-de-seguranca-${hoje()}.json`)
}

// planilha (.xlsx): uma aba por tabela, pra abrir e conferir no Excel
export async function baixarPlanilha(dados: Record<string, Linha[]>) {
  const celula = (v: unknown) => {
    if (v === null || v === undefined) return null
    if (typeof v === 'number') return { value: v, type: Number }
    if (typeof v === 'boolean') return { value: v ? 'sim' : 'não' }
    const s = typeof v === 'object' ? JSON.stringify(v) : String(v)
    return { value: s.length > 30000 ? s.slice(0, 30000) + '…' : s }
  }
  const folhas = Object.entries(dados).filter(([, ls]) => ls.length).map(([t, ls]) => {
    const cols = [...new Set(ls.flatMap((l) => Object.keys(l)))]
    return {
      sheet: t.slice(0, 31),
      data: [cols.map((c) => ({ value: c, fontWeight: 'bold' as const })), ...ls.map((l) => cols.map((c) => celula(l[c])))],
      stickyRowsCount: 1,
    }
  })
  await writeExcelFile(folhas).toFile(`copia-de-seguranca-${hoje()}.xlsx`)
}
