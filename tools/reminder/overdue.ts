import { remind } from './reminder.ts'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const BROKEN = 'Quaestor: el aviso de pagos vencidos no está funcionando.'

type Row = { kind: string; automatic: boolean; name: string; due: string }

function isRow(value: unknown): value is Row {
  const row = value as Partial<Row> | null

  return (
    typeof row?.kind === 'string' &&
    typeof row.automatic === 'boolean' &&
    typeof row.name === 'string' &&
    typeof row.due === 'string' &&
    ISO_DATE.test(row.due)
  )
}

function overdueRows(answer: unknown): Row[] {
  const { dates } = answer as { dates: unknown }
  if (!Array.isArray(dates) || !dates.every(isRow)) throw new Error('unexpected output')

  return dates
}

function lineFor(answer: unknown): string | null {
  const [first, ...others] = overdueRows(answer).filter(
    (row) => row.kind === 'charge' && !row.automatic,
  )
  if (first === undefined) return null
  if (others.length === 0)
    return `Quaestor: no veo el pago de ${first.name}, vencía el ${first.due}.`

  const unseen = [first, ...others].map((row) => `${row.name} (${row.due})`)

  return `Quaestor: no veo ${unseen.length} pagos vencidos: ${unseen.join(', ')}.`
}

remind(['plan', 'due', '--overdue'], lineFor, BROKEN)
