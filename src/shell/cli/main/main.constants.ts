export const ExitCode = { Success: 0, Refused: 1, Failed: 2 } as const

export const JSON_FLAG = '--json'

export const HELP_FLAG = '--help'

export const COMMAND_GROUPS = {
  account: 'accounts and their balances',
  group: 'groups of categories and their kind',
  category: 'categories a movement can take',
  tag: 'tags a movement can carry',
  title: 'titles an account can hold, such as VTI',
  movement: 'movements and transfers',
  holding: 'the titles each account holds',
  rate: 'rates from a foreign currency to COP',
  plan: 'charges, occasions and income that repeat',
} as const
