import writeExcelFile, { type SheetData } from 'write-excel-file/browser'

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

export interface AbaRelacao {
  tipo: 'dizimo' | 'oferta'
  fim: number
  totMes: number[]
  linhas: { nome: string; cod: string; vals: (number | null)[]; total: number; nivel: string; faltando: number[] }[]
}

const situacao = (l: AbaRelacao['linhas'][number]) =>
  l.nivel === 'nunca' ? 'sem dízimo' : l.nivel === 'emdia' ? 'em dia'
    : l.nivel === 'atencao' ? `faltou ${MESES[l.faltando[0] - 1]}`
      : `inadimplente (${l.faltando.map((m) => MESES[m - 1]).join(', ')})`

const COR = { emdia: '#DCF2E3', atencao: '#FCEFD2', afastados: '#F9DADA', nunca: '#EEEEEE' } as Record<string, string>

// relação de dizimistas e ofertantes em Excel, igual à do app; com códigos no lugar dos nomes pra divulgar
export async function baixarRelacao({ igreja, ano, comCodigo, abas }: { igreja: string; ano: number; comCodigo: boolean; abas: AbaRelacao[] }) {
  const folhas = abas.map((a) => {
    const diz = a.tipo === 'dizimo'
    const linhas = [...a.linhas].sort((x, y) => comCodigo ? x.cod.localeCompare(y.cod) : y.total - x.total || x.nome.localeCompare(y.nome))
    const dinheiro = (v: number | null) => (v ? { value: v, type: Number, format: '#,##0.00' } : { value: '·', align: 'center' as const, color: '#AAAAAA' })
    const cab = (v: string) => ({ value: v, fontWeight: 'bold' as const, backgroundColor: '#E8EEF6', align: 'center' as const })
    const dados: SheetData = [
      [{ value: `${igreja} · Relação de ${diz ? 'dizimistas' : 'ofertantes'} · ${ano}`, fontWeight: 'bold', fontSize: 13 }],
      [],
      [cab(comCodigo ? 'Código' : 'Contribuinte'), ...(diz ? [cab('Situação')] : []), ...MESES.map(cab), cab('Total')],
      ...linhas.map((l) => [
        { value: l.nome },
        ...(diz ? [{ value: situacao(l), backgroundColor: COR[l.nivel] }] : []),
        ...l.vals.map(dinheiro),
        { value: l.total, type: Number, format: '#,##0.00', fontWeight: 'bold' as const },
      ]),
      [{ value: 'Total', fontWeight: 'bold' }, ...(diz ? [null] : []),
        ...a.totMes.map((v) => ({ value: v, type: Number, format: '#,##0.00', fontWeight: 'bold' as const })),
        { value: a.totMes.reduce((s, v) => s + v, 0), type: Number, format: '#,##0.00', fontWeight: 'bold' as const }],
      [],
      ...(diz ? [[{ value: `Situação contada do primeiro dízimo do ano até ${MESES[Math.max(0, a.fim - 1)]}: em dia = todos os meses; faltou = 1 mês; inadimplente = 2 meses ou mais.`, color: '#666666' }]] : []),
    ]
    return { data: dados, sheet: diz ? 'Dizimistas' : 'Ofertantes', columns: [{ width: comCodigo ? 10 : 34 }, ...(diz ? [{ width: 26 }] : []), ...MESES.map(() => ({ width: 10 })), { width: 12 }], stickyRowsCount: 3 }
  })
  await writeExcelFile(folhas).toFile(`relacao-${ano}${comCodigo ? '-codigos' : ''}.xlsx`)
}
