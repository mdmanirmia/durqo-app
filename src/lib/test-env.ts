// Test environment (26 Dec 2026, owner: "test environment baniye felo jeno
// sob kisu valo kore test korte pari"). The develop preview runs against a
// separate Supabase project, "Durqo 2.0 Test". Set in Vercel, Preview only:
//   DURQO_ENV=test, NEXT_PUBLIC_DURQO_ENV=test, TEST_EMAIL_TO=<owner inbox>
// In test mode every email goes only to TEST_EMAIL_TO (else support@durqo.com),
// with "[TEST]" in the subject and the original recipient shown at the top,
// so no real person can ever receive a test email.

export function isTestEnv(env: Record<string, string | undefined> = process.env) {
  return env.DURQO_ENV === "test" || env.NEXT_PUBLIC_DURQO_ENV === "test";
}

export function testRecipient(env: Record<string, string | undefined> = process.env) {
  const t = (env.TEST_EMAIL_TO ?? "").trim();
  return /^\S+@\S+\.\S+$/.test(t) ? t : "support@durqo.com";
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Rewrite one email for test mode. Outside test mode it is returned unchanged. */
export function redirectForTest<T extends { to: string | string[]; subject: string; html: string }>(
  mail: T,
  env: Record<string, string | undefined> = process.env
): T {
  if (!isTestEnv(env)) return mail;
  const original = Array.isArray(mail.to) ? mail.to.join(", ") : mail.to;
  const note = `<div style="background:#FEF3C7;border:1px solid #F59E0B;color:#78350F;padding:10px 14px;font-family:Arial,sans-serif;font-size:13px">TEST ENVIRONMENT: this email would have gone to <b>${escapeHtml(original)}</b>.</div>`;
  return { ...mail, to: testRecipient(env), subject: mail.subject.startsWith("[TEST]") ? mail.subject : `[TEST] ${mail.subject}`, html: note + mail.html };
}
