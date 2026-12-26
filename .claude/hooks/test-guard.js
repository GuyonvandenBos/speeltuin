// Tests for guard.js. Nothing here is executed: commands are only passed to check().
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { check, checkTool } = require('./guard.js');

const P = '/work/project';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-'));
fs.writeFileSync(path.join(tmp, 'wipe.sql'), 'DROP TABLE users;');
fs.writeFileSync(path.join(tmp, 'wrangler.jsonc'), '{"migrations":[{"tag":"v2","deleted_classes":["HardopPush"]}]}');

const cases = {
  deny: [
    'rm -rf /', 'rm -rf ~', 'rm -rf $HOME', 'rm -rf "${HOME}"/*', 'rm -rf .', 'rm -fr ./*', 'rm -r -f ..', 'sudo rm -rf /etc',
    'rm -rf .git', 'cd hardop && rm -rf ../', `rm -rf ${P}`, 'echo ok; rm --recursive --force /usr', 'bash -c "rm -rf ~"',
    'echo "$(rm -rf /)"', 'bash <<EOF\nrm -rf ~\nEOF',
    'git push --force', 'git push -f origin main', 'git push origin +main', 'git -C hardop push --force origin x', 'git push --mirror',
    'wrangler delete', 'npx wrangler delete --name hardop-push', 'cd hardop/server && npx --yes wrangler@4 delete', 'npx wrangler d1 delete db',
    'psql -c "DROP DATABASE prod"', 'dropdb prod', 'gh repo delete a/b --yes', 'dd if=/dev/zero of=/dev/sda',
  ],
  ask: [
    'rm -rf hardop', 'rm -rf "$DIR"', 'rm -r wavemarrow-hq/js', 'rm data.sqlite', 'cd hardop && rm -rf *', 'ls | xargs rm -rf', 'find . -name "*.js" -delete',
    'find hardop -type f -exec rm {} +', 'git reset --hard HEAD~1', 'git clean -fd', 'git branch -D x', 'git checkout -- .', 'git checkout .', 'git restore app.js',
    'git stash drop', 'git push --force-with-lease', 'git push origin --delete x', 'git push origin :x',
    'npx wrangler secret delete VAPID', 'npx wrangler secret put VAPID', 'npx wrangler kv key delete a', `cd ${tmp} && npx wrangler deploy`,
    'curl -X DELETE https://api.cloudflare.com/client/v4/x', 'curl -sXDELETE https://api.example.com/x'.replace('-sXDELETE', '-s -XDELETE'), 'gh api -X DELETE repos/a/b/git/refs/heads/x',
    'psql -c "drop table users"', "sqlite3 a.db 'DELETE FROM users'", 'echo "TRUNCATE users" | psql', 'psql <<SQL\nDELETE FROM users;\nSQL', `psql -f ${tmp}/wipe.sql`, `psql < ${tmp}/wipe.sql`,
    'npx wrangler d1 execute db --command "DROP TABLE users"', 'npx wrangler d1 execute wavemarrow --remote --command "DELETE FROM offertes"', 'rm -rf klanten/kapsalon-vertigo', `python3 -c "db.execute('DROP TABLE users')"`, 'redis-cli FLUSHALL',
    'npx prisma migrate reset', 'docker compose down -v', 'terraform destroy',
  ],
  ok: [
    'ls -la', 'rm file.txt', 'rm -rf node_modules', 'rm -rf hardop/dist', 'rm -rf /tmp/x', 'T=$(mktemp -d); rm -rf "$T"', 'D=/tmp/a; rm -rf $D/b', 'cd /tmp/x && rm -rf *',
    'git status', 'git push -u origin claude/x', 'git commit -m "block rm -rf / and git push --force"', 'git checkout main', 'git checkout -b fix', 'git restore --staged a.js', 'git clean -nd', 'git reset HEAD a', 'git branch -d x', 'git stash',
    `git commit -m "$(cat <<'EOF'\nDon't allow rm -rf ~ (or DROP TABLE)\nEOF\n)"`, 'grep -rn "DROP TABLE" .', 'echo "rm -rf /"', "cat > a.sh <<'EOF'\nrm -rf /\nEOF", '# rm -rf /\nls',
    'npx wrangler deploy --dry-run', 'npx wrangler d1 execute wavemarrow --local --command "DELETE FROM offertes"', 'npx wrangler d1 execute wavemarrow --remote --file website/schema.sql', './website/deploy.sh', 'hq/build.sh', 'npx wrangler deploy', 'npx wrangler tail', 'psql -c "select 1"', `sqlite3 a.db "DELETE FROM users WHERE id=1"`, 'sqlite3 a.db "UPDATE u SET a=1 WHERE id=2"',
    'curl -X POST https://example.com', 'curl -X DELETE http://localhost:8787/x', 'node hardop/tools/test-push.js 2>&1 | tail -5', 'gh api repos/a/b/pulls', 'for f in *.js; do node --check "$f"; done', 'find . -name "*.js"',
  ],
};

let failed = 0;
let total = 0;
for (const [want, list] of Object.entries(cases)) {
  for (const command of list) {
    total++;
    const hit = check(command, P, P);
    const got = hit ? hit.level : 'ok';
    if (got !== want) { failed++; console.log(`FAIL want ${want}, got ${got}: ${JSON.stringify(command)}${hit ? ' (' + hit.why + ')' : ''}`); }
  }
}

const CF = 'mcp__Cloudflare_Developer_Platform__';
const tools = [
  ['deny', 'd1_database_delete', { database_id: 'x' }],
  ['deny', 'd1_database_query', { sql: 'DROP DATABASE x' }],
  ['ask', 'kv_namespace_delete', { namespace_id: 'x' }],
  ['ask', 'd1_database_query', { sql: 'DELETE FROM offertes' }],
  ['ask', 'd1_database_query', { sql: "UPDATE aanvragen SET status = 'in-hq'" }],
  ['ask', 'd1_database_query', { sql: 'DROP TABLE aanvragen' }],
  ['ask', 'execute', { code: "cloudflare.request({ method: 'DELETE', path: '/x' })" }],
  ['ok', 'd1_database_query', { sql: "SELECT * FROM aanvragen WHERE status = 'nieuw'" }],
  ['ok', 'd1_database_query', { sql: 'INSERT INTO offertes (token) VALUES (?)', params: ['x'] }],
  ['ok', 'd1_database_query', { sql: "UPDATE offertes SET status = 'ingetrokken' WHERE token = ?", params: ['x'] }],
  ['ok', 'workers_list', {}],
];
for (const [want, name, input] of tools) {
  total++;
  const hit = checkTool(CF + name, input);
  const got = hit ? hit.level : 'ok';
  if (got !== want) { failed++; console.log(`FAIL want ${want}, got ${got}: ${name} ${JSON.stringify(input)}`); }
}
fs.rmSync(tmp, { recursive: true });
console.log(`${total - failed}/${total} passed`);
process.exit(failed ? 1 : 0);
