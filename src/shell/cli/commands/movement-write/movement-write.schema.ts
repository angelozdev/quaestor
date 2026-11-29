import { z } from 'zod'
import {
  ARRIVING_AMOUNT_MESSAGE,
  CATEGORY_OR_TITLE_MESSAGE,
  LEAVING_AMOUNT_MESSAGE,
  NOTHING_TO_WRITE_MESSAGE,
  OPPOSITE_SIGN_MESSAGE,
  REPEATED_MESSAGE,
  REQUIRED_MESSAGE,
  ZERO_AMOUNT_MESSAGE,
} from '../../invocation/input/input.constants.ts'
import {
  amountText,
  dateText,
  fields,
  requiredText,
  tagText,
  titleText,
  unitsText,
} from '../../invocation/input/input.schema.ts'

const movementAmount = amountText.refine((cents) => cents !== 0, {
  error: ZERO_AMOUNT_MESSAGE,
  abort: true,
})

const tagList = z
  .array(tagText)
  .check((ctx) => {
    for (const [index, tag] of ctx.value.entries())
      if (ctx.value.indexOf(tag) !== index)
        ctx.issues.push({
          code: 'custom',
          message: REPEATED_MESSAGE,
          input: ctx.value,
          path: [index],
        })
  })
  .default([])

function orNull<T extends z.ZodType>(schema: T) {
  return schema.nullish().transform((value) => value ?? null)
}

const KIND_FIELDS = ['category', 'title', 'units']

function validFields(...names: string[]) {
  return ({ issues }: z.core.ParsePayload): boolean =>
    issues.every(({ path }) => !names.includes(String(path?.[0])))
}

const kindFieldsAreValid = validFields(...KIND_FIELDS)

const signFieldsAreValid = validFields(...KIND_FIELDS, 'amount')

const base = {
  account: requiredText,
  date: dateText,
  payee: requiredText,
  amount: movementAmount,
  currency: requiredText,
  tags: tagList,
  note: orNull(z.string()),
}

const movement = fields({
  ...base,
  category: orNull(requiredText),
  title: orNull(titleText),
  units: orNull(unitsText),
})
  .refine(({ category, title }) => category === null || title === null, {
    error: CATEGORY_OR_TITLE_MESSAGE,
    path: ['title'],
    when: kindFieldsAreValid,
  })
  .refine(({ category, title }) => category !== null || title !== null, {
    error: REQUIRED_MESSAGE,
    path: ['category'],
    when: kindFieldsAreValid,
  })
  .refine(({ title, units }) => title === null || units !== null, {
    error: REQUIRED_MESSAGE,
    path: ['units'],
    when: kindFieldsAreValid,
  })
  .refine(({ title, units }) => units === null || title !== null, {
    error: REQUIRED_MESSAGE,
    path: ['title'],
    when: kindFieldsAreValid,
  })
  .refine(({ units, amount }) => units === null || units > 0 === amount < 0, {
    error: OPPOSITE_SIGN_MESSAGE,
    path: ['units'],
    when: signFieldsAreValid,
  })

const half = fields(base)

const transfer = fields({
  from: half.extend({
    amount: movementAmount.refine((cents) => cents < 0, LEAVING_AMOUNT_MESSAGE),
  }),
  to: half.extend({ amount: movementAmount.refine((cents) => cents > 0, ARRIVING_AMOUNT_MESSAGE) }),
})

export const movementWriteSchema = fields({
  delete: z.array(requiredText).default([]),
  movements: z.array(movement).default([]),
  transfers: z.array(transfer).default([]),
}).check((ctx) => {
  const { delete: deleted, movements, transfers } = ctx.value
  if (deleted.length + movements.length + transfers.length === 0)
    ctx.issues.push({ code: 'custom', message: NOTHING_TO_WRITE_MESSAGE, input: ctx.value })
})
