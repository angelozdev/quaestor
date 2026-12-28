import { execFileSync } from 'node:child_process'

const TIME_LIMIT_MS = 10_000
const OVERDUE = ['plan', 'due', '--overdue', '--json']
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

function overdueRows(): Row[] {
  const stdout = execFileSync('quaestor', OVERDUE, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    timeout: TIME_LIMIT_MS,
    killSignal: 'SIGKILL',
  })
  const { dates } = JSON.parse(stdout)
  if (!Array.isArray(dates) || !dates.every(isRow)) throw new Error('unexpected output')

  return dates
}

function lineFor(rows: Row[]): string | null {
  const [first, ...others] = rows.filter((row) => row.kind === 'charge' && !row.automatic)
  if (first === undefined) return null
  if (others.length === 0)
    return `Quaestor: no veo el pago de ${first.name}, vencía el ${first.due}.`

  const unseen = [first, ...others].map((row) => `${row.name} (${row.due})`)

  return `Quaestor: no veo ${unseen.length} pagos vencidos: ${unseen.join(', ')}.`
}

function reminder(): string | null {
  try {
    return lineFor(overdueRows())
  } catch {
    return BROKEN
  }
}

const line = reminder()

if (line !== null) {
  const hookSpecificOutput = { hookEventName: 'SessionStart', additionalContext: line }
  process.stdout.write(JSON.stringify({ systemMessage: line, hookSpecificOutput }))
}
