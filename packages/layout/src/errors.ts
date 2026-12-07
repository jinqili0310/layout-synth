/** Typed errors of the solver. Every error carries a stable code; page errors also list each issue found. */

export type LayoutErrorCode =
  | 'layout.not-implemented'
  | 'layout.invalid-page'
  | 'layout.invalid-width'
  | 'layout.data'
  | 'layout.infeasible';

/** One broken rule of SPEC 2.4, naming the block when one is responsible. */
export interface PageIssue {
  block?: string;
  rule: string;
  message: string;
}

export class LayoutError extends Error {
  readonly code: LayoutErrorCode;
  readonly issues: readonly PageIssue[];

  constructor(code: LayoutErrorCode, message: string, issues: readonly PageIssue[] = []) {
    super(message);
    this.name = 'LayoutError';
    this.code = code;
    this.issues = issues;
  }
}
