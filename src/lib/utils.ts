/** Joins truthy class names. Deliberately not tailwind-merge — this codebase
 *  doesn't yet have conflicting-class call sites that need it, and adding a
 *  merge step you don't need is its own source of bugs. Revisit if/when a
 *  component starts overriding variant classes from a caller. */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}
