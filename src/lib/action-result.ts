// Dec 28, 2026: in production, React hides the message of an error thrown
// inside a Server Action ("Minified React error #441"), so admins saw that
// instead of e.g. "Confirm the property matches". Actions wrapped with
// safeAction() return { actionError } instead, and the client turns it back
// into a normal Error with unwrapAction().
export type ActionError = { actionError: string };

export function isActionError(v: unknown): v is ActionError {
  return typeof v === "object" && v !== null && typeof (v as ActionError).actionError === "string";
}

export function unwrapAction<T>(v: T | ActionError): T {
  if (isActionError(v)) throw new Error(v.actionError);
  return v as T;
}
