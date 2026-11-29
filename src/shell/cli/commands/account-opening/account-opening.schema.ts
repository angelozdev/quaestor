import {
  amountText,
  dateText,
  dryRun,
  fields,
  requiredText,
} from '../../invocation/input/input.schema.ts'

export const accountOpeningSchema = fields({
  code: requiredText,
  amount: amountText,
  date: dateText,
  dryRun,
})
