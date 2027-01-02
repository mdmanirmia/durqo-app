// 1 Jan 2027 (owner: "sob guloi banano akta akta kore"): income sources a
// seller connects by pasting one read-only key or token. Client-safe: only
// names, instructions and format checks live here; the readers are in
// income-providers.ts (server-only), and keys are encrypted before storage
// and never sent back to the browser.
//
// Each reader only READS sales/transactions. Where the provider lets the
// seller limit the key (Paddle permissions, Envato token permissions), the
// instructions ask for read-only access. Lemon Squeezy and Gumroad tokens
// can't be limited, which the instructions say plainly.

export type TokenProvider = "paddle" | "lemonsqueezy" | "gumroad" | "envato";

export const TOKEN_PROVIDERS: Record<
  TokenProvider,
  { name: string; placeholder: string; steps: string; note?: string; pattern: RegExp; formatError: string }
> = {
  paddle: {
    name: "Paddle",
    placeholder: "pdl_live_apikey_...",
    steps: "In Paddle: Developer tools → Authentication → API keys → New API key. Give it only the Transactions: Read permission, then paste it here.",
    pattern: /^pdl_(live|sdbx)_apikey_[A-Za-z0-9_]{20,}$/,
    formatError: "Paste a Paddle API key (it starts with pdl_live_apikey_). Give it only the Transactions: Read permission.",
  },
  lemonsqueezy: {
    name: "Lemon Squeezy",
    placeholder: "eyJ0eXAiOiJKV1Qi...",
    steps: "In Lemon Squeezy: Settings → API → Add API key. Name it Durqo and paste it here.",
    note: "Lemon Squeezy keys can't be limited to read-only, but Durqo only reads your orders and never changes anything. You can delete the key in Lemon Squeezy at any time.",
    pattern: /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/,
    formatError: "Paste the whole Lemon Squeezy API key (a long key that starts with eyJ).",
  },
  gumroad: {
    name: "Gumroad",
    placeholder: "Gumroad access token",
    steps: "In Gumroad: Settings → Advanced → Applications → Create application (any name, redirect URL https://www.durqo.com), then Generate access token and paste it here.",
    note: "Durqo only reads your sales and never changes anything. You can delete the application in Gumroad at any time.",
    pattern: /^[A-Za-z0-9_-]{20,200}$/,
    formatError: "Paste the Gumroad access token (letters and numbers, no spaces).",
  },
  envato: {
    name: "Envato",
    placeholder: "Envato personal token",
    steps: "At build.envato.com: Create a personal token and tick only View your Envato Account username, View your items' sales history and View your account financial history. Paste it here.",
    pattern: /^[A-Za-z0-9]{20,100}$/,
    formatError: "Paste the Envato personal token (letters and numbers, no spaces).",
  },
};

export const TOKEN_PROVIDER_IDS = Object.keys(TOKEN_PROVIDERS) as TokenProvider[];

export function isTokenProvider(p: string): p is TokenProvider {
  return p in TOKEN_PROVIDERS;
}
