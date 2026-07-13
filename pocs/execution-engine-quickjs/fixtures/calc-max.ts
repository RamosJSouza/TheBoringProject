export const calc_A1 = (ctx: { values: number[] }) =>
  Math.max(...ctx.values.filter((v) => v > 0));
