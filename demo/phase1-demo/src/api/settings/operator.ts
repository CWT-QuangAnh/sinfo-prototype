/** Comparison operator for a "Mục tiêu" target — mirrors backend ComparisonOperator. Display-only. */
export type ComparisonOp = 'EQ' | 'GT' | 'LT' | 'GTE' | 'LTE';

/** Order shown in the Settings operator dropdown. */
export const OP_ORDER: ComparisonOp[] = ['EQ', 'GT', 'LT', 'GTE', 'LTE'];

/** Symbol for the Settings dropdown (EQ is a real "=" here, unlike the wall caption which hides it). */
export const OP_LABEL: Record<ComparisonOp, string> = {
  EQ: '=', GT: '>', LT: '<', GTE: '≥', LTE: '≤',
};

/** Wall-caption prefix for a value: EQ shows nothing; others show "<symbol> " (trailing space). */
export const operatorCaption = (op: ComparisonOp): string => (op === 'EQ' ? '' : OP_LABEL[op] + ' ');
