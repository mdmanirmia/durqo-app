// Dec 15, 2026: catches email addresses that can never receive our
// verification link: a missing domain ending (e.g. "name@mail") or a common
// typo of a big provider (e.g. "gmaill.com"). Used by the register form
// before signUp().

const KNOWN_DOMAINS = ["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com", "live.com", "ymail.com", "proton.me"];
// Real providers that sit one letter away from a big one; never flagged.
const ALSO_VALID = new Set(["mail.com", "email.com", "gmx.com", "aol.com", "msn.com", "mail.ru", "yahoo.in", "yahoo.co.uk"]);

// Explicit typos seen or very common; checked before the edit-distance guess.
const TYPOS: Record<string, string> = {
  "gmaill.com": "gmail.com",
  "gmial.com": "gmail.com",
  "gamil.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gmal.com": "gmail.com",
  "gnail.com": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.cm": "gmail.com",
  "gmail.con": "gmail.com",
  "gmail.om": "gmail.com",
  "gmail.comm": "gmail.com",
  "gmail": "gmail.com",
  "mail.com.com": "mail.com",
  "yaho.com": "yahoo.com",
  "yahooo.com": "yahoo.com",
  "yahoo.co": "yahoo.com",
  "hotmal.com": "hotmail.com",
  "hotmial.com": "hotmail.com",
  "hotmail.co": "hotmail.com",
  "outlok.com": "outlook.com",
  "outlook.co": "outlook.com",
  "iclod.com": "icloud.com",
};

function editDistance(a: string, b: string) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

export type EmailCheck =
  | { ok: true }
  | { ok: false; reason: "format"; message: string }
  | { ok: false; reason: "typo"; message: string; suggestion: string };

export function checkEmail(raw: string): EmailCheck {
  const email = raw.trim().toLowerCase();
  const m = email.match(/^([^\s@]+)@([^\s@]+)$/);
  if (!m) return { ok: false, reason: "format", message: "Please enter a full email address, like name@gmail.com." };
  const [, local, domain] = m;

  const typoFix = TYPOS[domain];
  if (typoFix) {
    const suggestion = `${local}@${typoFix}`;
    return { ok: false, reason: "typo", message: `Did you mean ${suggestion}?`, suggestion };
  }

  // A domain needs a dot and a real ending (".com", ".bd", ...).
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(domain)) {
    return {
      ok: false,
      reason: "format",
      message: `"${domain}" isn't a complete email domain. Check the part after the @, for example gmail.com.`,
    };
  }

  // One letter off a big provider (e.g. "gmsil.com"), but not the provider itself.
  if (!KNOWN_DOMAINS.includes(domain) && !ALSO_VALID.has(domain)) {
    const near = KNOWN_DOMAINS.find((d) => editDistance(domain, d) === 1);
    if (near) {
      const suggestion = `${local}@${near}`;
      return { ok: false, reason: "typo", message: `Did you mean ${suggestion}?`, suggestion };
    }
  }
  return { ok: true };
}
