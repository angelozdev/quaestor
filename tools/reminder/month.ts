import { remind } from './reminder.ts'

const BROKEN = 'Quaestor: el apartado automático no está funcionando.'
const MONTH_NAME = new Intl.DateTimeFormat('es', { month: 'long', timeZone: 'UTC' })

type Month = { month: string; outcome: string; plans: unknown[] }

function isMonth(value: unknown): value is Month {
  const answer = value as Partial<Month> | null

  return (
    typeof answer?.month === 'string' &&
    typeof answer.outcome === 'string' &&
    Array.isArray(answer.plans)
  )
}

function lineFor(answer: unknown): string | null {
  if (!isMonth(answer)) throw new Error('unexpected output')

  const name = MONTH_NAME.format(new Date(`${answer.month}-01T00:00:00Z`))
  const count = answer.plans.length

  switch (answer.outcome) {
    case 'done':
      return `Quaestor: aparté lo de ${name} para ${count} ${count === 1 ? 'plan' : 'planes'}.`
    case 'short':
      return `Quaestor: no alcanza para apartar lo de ${name}. Dime cuánto apartar.`
    case 'no_accounts':
      return `Quaestor: no aparté lo de ${name}. Falta elegir las cuentas.`
    case 'already':
    case 'nothing':
      return null
    default:
      throw new Error('unexpected outcome')
  }
}

remind(['plan', 'aside', '--pending'], lineFor, BROKEN)
