export function integerNumberPath({
  min = 0,
  max,
  required = true,
}: {
  min?: number;
  max?: number;
  required?: boolean;
} = {}) {
  return {
    type: Number,
    min,
    ...(max === undefined ? {} : { max }),
    required,
    validate: {
      validator: (value: number) => Number.isSafeInteger(value),
      message: "Value must be a whole number",
    },
  };
}
