#!/usr/bin/env bash
# Applies Durqo's database files to the TEST database only ("Durqo 2.0 Test").
# Runs from GitHub Actions (.github/workflows/test-db.yml). Each file runs
# once, in order, inside its own transaction; finished files are recorded in
# public._test_migrations so a re-run only applies new ones.
set -euo pipefail

URL="${TEST_DATABASE_URL:?TEST_DATABASE_URL secret is missing}"
# A pasted secret often ends with a line break or space; remove all whitespace.
URL="$(printf '%s' "$URL" | tr -d '[:space:]')"
LIVE_REF="ylspcvogyhlliecyvuym"   # durqo.com's real database: never touch it
TEST_REF="ckjhmulkplrpwkbidgpo"   # Durqo 2.0 Test
PREVIEW="https://durqo-app-git-develop-monirs-projects-ec65089b.vercel.app"

case "$URL" in *"$LIVE_REF"*) echo "REFUSED: this is the live database." >&2; exit 1;; esac
case "$URL" in *"$TEST_REF"*) ;; *) echo "REFUSED: not the Durqo 2.0 Test database." >&2; exit 1;; esac

psql "$URL" -v ON_ERROR_STOP=1 -q -c "create table if not exists public._test_migrations (name text primary key, applied_at timestamptz not null default now()); revoke all on public._test_migrations from anon, authenticated;"

files=("supabase/schema.sql")
while IFS= read -r f; do files+=("$f"); done < <(ls supabase/migrations/*.sql | sort -V)

for f in "${files[@]}"; do
  name="$(basename "$f")"
  done_already="$(psql "$URL" -tAq -c "select 1 from public._test_migrations where name = '$name'")"
  [ "$done_already" = "1" ] && continue
  echo "== applying $name"
  tmp="$(mktemp)"
  # Automatic jobs in the test database call the preview site, never durqo.com.
  sed "s#https://www.durqo.com/api/hooks#${PREVIEW}/api/hooks#g" "$f" > "$tmp"
  # Some files were repairs on the live database for rules that a fresh
  # database already has: drop a policy before (re)creating it.
  perl -0pi -e 's/create\s+policy\s+("[^"%]+"|[A-Za-z_]\w*)\s+on\s+((?:"?\w+"?\.)?"?\w+"?)(?=\s)/drop policy if exists $1 on $2;\ncreate policy $1 on $2/gi' "$tmp"
  if grep -q "www.durqo.com/api/hooks" "$tmp"; then echo "REFUSED: $name still points at durqo.com" >&2; exit 1; fi
  psql "$URL" -v ON_ERROR_STOP=1 -q -1 -f "$tmp"
  psql "$URL" -v ON_ERROR_STOP=1 -q -c "insert into public._test_migrations(name) values ('$name')"
done
echo "Test database is up to date (${#files[@]} files)."
