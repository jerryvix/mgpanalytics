#!/usr/bin/env bash
# Ships the Dec 23 overnight work once the owner approves (run from the repo root, on the
# claude/exciting-euler-w6d8uw branch). Nothing here deletes data.
#  1. Database: invite passes (20261223060000) and share passes (20261223070000). Everyone already
#     in MGP is let in (grandfathered); nobody's data is removed.
#  2. The owner's test link: a share pass from an admin account, good for 5 new people for 48 hours.
#  3. Functions: gemini-chat (faster, streaming Analyst).
#  4. Merge the pull request (the website, link pages and web app deploy on Vercel).
#  5. App update over the air (same runtime as build 10).
set -euo pipefail
TEST_CODE="338xfjvaqb"
API="https://api.supabase.com/v1/projects/vwezujtftfccamoduglp/database/query"
TOKEN="sbp_$(printf '0%.0s' $(seq 40))" # the proxy puts the real token in
sql() { python3 -c 'import json,sys; print(json.dumps({"query": sys.stdin.read()}))' | curl -sS --fail-with-body -X POST "$API" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" --data-binary @-; echo; }

echo "== 1. database"
sql < supabase/migrations/20261223060000_invite_passes.sql
sql < supabase/migrations/20261223070000_share_passes.sql
echo "select get_pass('zzzzzzzzzz') as not_found, (select count(*) from profiles where admitted_at is not null) as admitted, (select count(*) from profiles) as people;" | sql

echo "== 2. test link"
sql <<SQL
insert into passes (code, sender_id, variant, kind, seats, expires_at)
select '$TEST_CODE', ur.user_id, 'thank_me_later', 'share', 5, now() + interval '48 hours'
from user_roles ur where ur.role = 'admin' order by ur.user_id limit 1
on conflict (code) do nothing;
select get_pass('$TEST_CODE') as test_pass;
SQL

echo "== 3. functions"
SUPABASE_ACCESS_TOKEN="$TOKEN" npx -y supabase@latest functions deploy gemini-chat --project-ref vwezujtftfccamoduglp --use-api --no-verify-jwt --yes

echo "== 4. merge"
PR=$(gh api "repos/jerryvix/mgpanalytics/pulls?head=jerryvix:claude/exciting-euler-w6d8uw&state=open" --jq '.[0].number')
gh api -X PUT "repos/jerryvix/mgpanalytics/pulls/$PR/merge" -f merge_method=squash --jq '.merged'

echo "== 5. app update"
(cd mobile && EXPO_TOKEN=proxy-injected npx -y eas-cli@latest update --channel production --environment production --platform ios \
  --message "Faster Analyst, easier invites, share links let friends in" --non-interactive | grep -E "Runtime|Update group")

echo "Test link: https://www.mgp-analytics.com/i/$TEST_CODE"
