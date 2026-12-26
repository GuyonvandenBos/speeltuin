#!/usr/bin/env node
// Guard against destructive commands (PreToolUse hook for Bash and the
// Cloudflare connector, which HQ uses to write to the live database).
//   deny: practically never intended, Claude cannot run it.
//   ask:  sometimes needed, but only after a human says yes.
// Commands are parsed instead of searched as text, so a commit message or a
// grep that merely mentions "rm -rf" passes. This catches accidents; it is not
// a sandbox and does not see inside scripts that a command starts.
// Test: node .claude/hooks/test-guard.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const SQL_CLIENTS = /^(psql|mysql|mariadb|sqlite3|duckdb|sqlcmd|clickhouse-client|mongosh?|redis-cli)$/;
const SHELLS = /^(ba|z|da|k)?sh$/;
const REBUILDABLE = new Set(['node_modules', 'dist', 'build', '__pycache__', '.cache', 'coverage', '.next', '.pytest_cache']);
const KEYWORDS = new Set(['{', '}', '!', 'if', 'then', 'elif', 'else', 'fi', 'do', 'done', 'while', 'until']);

// --- Shell parser: returns simple commands as { words, heredoc } ---
function parse(src) {
  const segs = [];
  let i = 0;

  function list(end) {
    let cur = { words: [], heredoc: '' };
    let word = null;
    let pending = [];
    let dropNext = false;
    const first = segs.length;
    const add = (s) => { word = (word === null ? '' : word) + s; };
    const endWord = () => {
      if (word === null) return;
      if (dropNext) dropNext = false; else cur.words.push(word);
      word = null;
    };
    const flush = () => {
      endWord();
      dropNext = false;
      if (cur.words.length || pending.some((p) => p.seg === cur)) segs.push(cur);
      cur = { words: [], heredoc: '' };
    };
    // Command substitution: check what is inside, keep its first word as a label.
    const nested = (close) => {
      const before = segs.length;
      list(close);
      const w = segs[before] ? segs[before].words[0] : '';
      add('$(' + w + ')');
    };

    while (i < src.length) {
      const c = src[i];
      if (end && c === end) { i++; flush(); return first; }
      if (c === '\\') {
        if (src[i + 1] !== '\n') add(src[i + 1] || '');
        i += 2;
      } else if (c === "'") {
        const j = src.indexOf("'", i + 1);
        const stop = j < 0 ? src.length : j;
        add(src.slice(i + 1, stop));
        i = stop + 1;
      } else if (c === '"') {
        i++;
        add('');
        while (i < src.length && src[i] !== '"') {
          if (src[i] === '\\') { add(src[i + 1] || ''); i += 2; }
          else if (src.startsWith('$(', i)) { i += 2; nested(')'); }
          else if (src[i] === '`') { i++; nested('`'); }
          else add(src[i++]);
        }
        i++;
      } else if (src.startsWith('$(', i)) { i += 2; nested(')'); }
      else if (c === '`') { i++; nested('`'); }
      else if (c === '#' && word === null) {
        while (i < src.length && src[i] !== '\n') i++;
      } else if (src.startsWith('<<<', i)) { endWord(); i += 3; }
      else if (src.startsWith('<<', i)) {
        endWord();
        const m = /^<<(-?)[ \t]*(['"]?)([^\s'"<>|&;()]+)\2/.exec(src.slice(i));
        if (m) { pending.push({ tabs: !!m[1], delim: m[3], seg: cur }); i += m[0].length; } else i += 2;
      } else if (c === '>' || c === '<') {
        if (word !== null && /^\d+$/.test(word)) word = null;
        endWord();
        while (src[i] === '>' || src[i] === '<' || src[i] === '|') i++;
        if (src[i] === '&') { i++; while (/[\d-]/.test(src[i] || '')) i++; }
        else if (src[i] === '(') { i++; nested(')'); word = null; }
        else dropNext = c === '>';
      } else if (c === '&' && src[i + 1] === '>') { endWord(); i++; }
      else if (c === '\n') {
        flush();
        i++;
        for (const p of pending) {
          while (i < src.length) {
            const j = src.indexOf('\n', i);
            const stop = j < 0 ? src.length : j;
            let line = src.slice(i, stop);
            i = stop + 1;
            if (p.tabs) line = line.replace(/^\t+/, '');
            if (line === p.delim) break;
            p.seg.heredoc += line + '\n';
          }
        }
        pending = [];
      } else if (c === ';' || c === '|' || c === '&') { flush(); i++; }
      else if (c === '(') { i++; if (word === null) { flush(); list(')'); } }
      else if (c === ')') { flush(); i++; }
      else if (/\s/.test(c)) { endWord(); i++; }
      else { add(c); i++; }
    }
    flush();
    return first;
  }

  list(null);
  return segs;
}

// --- Rules ---
function sqlRules(text, deny, ask) {
  const sql = text.replace(/--[ \t][^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  if (/\bdrop\s+(database|schema)\b|\bdropDatabase\s*\(/i.test(sql)) deny('deletes a whole database');
  if (/\bdrop\s+table\b|\btruncate\s+(table\s+)?["'`\w]|\bdrop\s+column\b/i.test(sql)) ask('drops or empties a database table');
  if (/\bflush(all|db)\b|\.drop\s*\(|deleteMany\s*\(\s*(\{\s*\})?\s*\)/i.test(sql)) ask('empties a database');
  for (const s of sql.split(';')) {
    if (/\bdelete\s+from\b/i.test(s) && !/\bwhere\b/i.test(s)) ask('DELETE without WHERE empties the whole table');
    if (/\bupdate\s+["'`\w.]+\s+set\b/i.test(s) && !/\bwhere\b/i.test(s)) ask('UPDATE without WHERE changes every row');
  }
}

const worst = (found) => found.find((f) => f.level === 'deny') || found[0] || null;

// Connector tools: judge the tool name and every text in its input.
function checkTool(name, input) {
  const found = [];
  const deny = (why) => found.push({ level: 'deny', why });
  const ask = (why) => found.push({ level: 'ask', why });
  const tool = name.split('__').pop();
  if (/d1.*delete|delete.*d1/i.test(tool)) deny('deletes a whole D1 database');
  else if (/delete|destroy|purge/i.test(tool)) ask(`${tool} deletes something on Cloudflare`);
  const texts = [];
  (function collect(v) {
    if (typeof v === 'string') texts.push(v);
    else if (v && typeof v === 'object') Object.values(v).forEach(collect);
  })(input);
  for (const t of texts) {
    if (/^DELETE$/.test(t) || /\bmethod\b['"]?\s*:\s*['"`]DELETE\b/i.test(t)) ask('sends a DELETE request to Cloudflare');
    sqlRules(t, deny, ask);
  }
  return worst(found);
}

function check(command, startDir, projectDir) {
  const found = [];
  const deny = (why) => found.push({ level: 'deny', why });
  const ask = (why) => found.push({ level: 'ask', why });
  const home = os.homedir();
  const project = path.resolve(projectDir);
  const vars = { HOME: home, PWD: startDir, CLAUDE_PROJECT_DIR: project, TMPDIR: os.tmpdir() };
  const temps = ['/tmp', '/private/tmp', '/var/folders', '/private/var/folders', os.tmpdir()];
  let cwd = startDir;

  const within = (p, dir) => p !== dir && p.startsWith(dir.replace(/\/$/, '') + '/');
  const expand = (s) => s
    .replace(/^~(?=\/|$)/, home)
    .replace(/\$\{?(\w+)\}?/g, (all, name) => (name in vars ? vars[name] : all));
  const resolve = (s) => path.resolve(cwd, expand(s));
  const isTemp = (p) => temps.some((t) => within(p, t));

  function checkRm(args) {
    const flags = args.filter((a) => /^-/.test(a));
    const targets = args.filter((a) => !/^-/.test(a));
    const recursive = flags.some((f) => f === '--recursive' || /^-[a-zA-Z]*[rR]/.test(f));
    for (const t of targets) {
      const value = expand(t);
      if (!recursive) {
        if (/\.(db|sqlite3?|duckdb)$/i.test(value) && !isTemp(resolve(t))) ask(`deletes the database file ${t}`);
        continue;
      }
      if (/^\$\(mktemp\)/.test(value)) continue;
      if (/\$/.test(value)) { ask(`rm -r on "${t}", whose value is unknown`); continue; }
      const wipesContents = /(^|\/)\.?\*\/?$/.test(value);
      const p = path.resolve(cwd, value.replace(/(^|\/)\.?\*\/?$/, '$1') || '.');
      if (isTemp(p)) continue;
      if (p === '/' || path.dirname(p) === '/' || p === home || within(home, p)) deny(`rm -r on ${p}`);
      else if (p === project || within(project, p)) deny('rm -r on the whole project');
      else if (path.basename(p) === '.git' || p.includes('/.git/')) deny('rm -r on the git history');
      else if (!REBUILDABLE.has(path.basename(p))) ask(`permanently deletes ${wipesContents ? 'everything in ' : ''}${p}`);
    }
    return targets.length;
  }

  function checkGit(args) {
    while (args.length && /^-/.test(args[0])) args = args.slice(/^(-C|-c|--git-dir|--work-tree)$/.test(args[0]) ? 2 : 1);
    const [sub, ...rest] = args;
    const has = (...names) => rest.some((a) => names.includes(a));
    const short = (letter) => rest.some((a) => new RegExp('^-[a-zA-Z]*' + letter).test(a));
    if (sub === 'push') {
      const refs = rest.filter((a) => !/^-/.test(a)).slice(1);
      if (has('--force', '--mirror') || short('f') || refs.some((r) => r.startsWith('+'))) deny('force-push can erase commits on GitHub');
      else if (rest.some((a) => a.startsWith('--force-with-lease'))) ask('rewrites the branch on GitHub');
      if (has('--delete', '--prune') || short('d') || refs.some((r) => r.startsWith(':'))) ask('deletes a branch on GitHub');
    } else if (sub === 'reset' && has('--hard')) ask('git reset --hard throws away uncommitted work');
    else if (sub === 'clean' && (short('f') || has('--force')) && !short('n') && !has('--dry-run')) ask('git clean deletes untracked files for good');
    else if (sub === 'branch' && (short('D') || (has('--delete') && has('--force')))) ask('deletes a branch, even if it is not merged');
    else if (sub === 'checkout' && (has('--', '.', '--force') || short('f'))) ask('git checkout overwrites uncommitted work');
    else if (sub === 'restore' && (!(has('--staged') || short('S')) || has('--worktree') || short('W'))) ask('git restore overwrites uncommitted work');
    else if (sub === 'stash' && /^(drop|clear)$/.test(rest[0])) ask('deletes stashed work');
    else if (/^(filter-branch|filter-repo)$/.test(sub)) ask('rewrites the git history');
    else if ((sub === 'reflog' && /^(expire|delete)$/.test(rest[0])) || (sub === 'update-ref' && has('-d'))) ask('removes the git safety net');
  }

  function checkWrangler(args) {
    if (args.includes('--dry-run') || args.includes('--help')) return;
    const names = args.filter((a) => !/^-/.test(a));
    if (names[0] === 'delete') deny('wrangler delete removes the Worker and all data stored in it');
    else if (names[0] === 'd1' && names[1] === 'delete') deny('deletes a whole D1 database');
    else if (names.includes('delete')) ask(`wrangler ${names.join(' ')} deletes something on Cloudflare`);
    else if (names[0] === 'secret' && /^(put|bulk)$/.test(names[1])) ask('overwrites a secret on Cloudflare; the old value cannot be read back');
    else if (names[0] === 'd1' && names[1] === 'time-travel' && names[2] === 'restore') ask('overwrites the current D1 database');
    else if (names[0] === 'deploy' || names[0] === 'publish') {
      for (const f of ['wrangler.jsonc', 'wrangler.json', 'wrangler.toml']) {
        if (/deleted_classes/.test(read(path.join(cwd, f)))) ask(`deploy with deleted_classes in ${f} erases that stored data`);
      }
    }
  }

  function read(file) {
    try { return fs.statSync(file).size < 5e6 ? fs.readFileSync(file, 'utf8') : ''; } catch { return ''; }
  }

  const checkSql = (text) => sqlRules(text, deny, ask);

  // Other tools, matched on the command words joined with spaces.
  const OTHER = [
    [/^mkfs|^shred |^dd .*\bof=\/dev\/(?!null)/, 'deny', 'overwrites a disk or file for good'],
    [/^gh repo delete/, 'deny', 'deletes a GitHub repository'],
    [/^gh api .*(-X|--method)[ =]?DELETE/i, 'ask', 'deletes something through the GitHub API'],
    [/^gh \w+ delete/, 'ask', 'deletes something on GitHub'],
    [/^dropdb /, 'deny', 'deletes a whole database'],
    [/^(prisma) .*(migrate reset|--force-reset)|^supabase db reset|^(rails|rake) .*db:(drop|reset)|artisan (migrate:(fresh|reset)|db:wipe)/, 'ask', 'resets the database'],
    [/^docker (volume (rm|prune)|system prune .*--volumes)|^docker(-compose| compose) .*down .*(-v|--volumes)\b/, 'ask', 'deletes Docker volumes, which often hold a database'],
    [/^(terraform|tofu|pulumi) .*destroy|^kubectl .*delete /, 'ask', 'tears down infrastructure'],
    [/^aws s3 (rb|rm .*--recursive)|^aws \S+ delete-|^gcloud .* delete\b|^gsutil .*rm -r/, 'ask', 'deletes cloud data'],
  ];

  function run(source, depth) {
    if (depth > 5) return;
    const segs = parse(source);
    let sqlClient = false;
    let sqlText = source;

    for (const seg of segs) {
      let w = seg.words.slice();
      let viaXargs = false;
      for (;;) {
        const head = w[0];
        if (head === undefined) break;
        const assign = /^(\w+)=([\s\S]*)$/.exec(head);
        if (assign) { vars[assign[1]] = expand(assign[2]); w.shift(); continue; }
        if (KEYWORDS.has(head)) { w.shift(); continue; }
        const name = path.basename(head);
        if (/^(sudo|env|command|nohup|time|exec|nice|timeout|xargs|npx|bunx|pnpx|stdbuf|export)$/.test(name)) {
          if (name === 'xargs') viaXargs = true;
          w.shift();
          while (w.length && (/^-/.test(w[0]) || /^[\d.]+[smh]?$/.test(w[0]) || w[0] === '{}')) {
            const flag = w.shift();
            if ((name === 'sudo' && /^-[ug]$/.test(flag)) || (name === 'xargs' && flag === '-I')) w.shift();
          }
          continue;
        }
        if (/^(pnpm|yarn|npm|bun)$/.test(name) && /^(dlx|exec|x)$/.test(w[1])) { w = w.slice(w[2] === '--' ? 3 : 2); continue; }
        break;
      }
      if (!w.length) continue;
      const cmd = path.basename(w[0]).replace(/^wrangler@.*/, 'wrangler');
      const args = w.slice(1);

      if (cmd === 'cd' || cmd === 'pushd') { if (args[0] && args[0] !== '-') cwd = resolve(args[0]); }
      else if (SHELLS.test(cmd)) {
        const c = args.findIndex((a) => /^-[a-z]*c$/.test(a));
        if (c >= 0 && args[c + 1]) run(args[c + 1], depth + 1);
        if (seg.heredoc) run(seg.heredoc, depth + 1);
      } else if (cmd === 'eval') run(args.join(' '), depth + 1);
      else if (cmd === 'ssh') { if (args.length > 1) run(args.slice(1).join(' '), depth + 1); }
      else if (cmd === 'rm') {
        if (!checkRm(args) && viaXargs) ask('rm on a list of files that is not visible here');
      } else if (cmd === 'find') {
        const start = args[0] && !/^-/.test(args[0]) ? resolve(args[0]) : cwd;
        if ((args.includes('-delete') || args.some((a, n) => /^-(exec|execdir|ok)$/.test(a) && /(^|\/)rm$/.test(args[n + 1] || ''))) && !isTemp(start)) ask(`find deletes files under ${start}`);
      } else if (cmd === 'git') checkGit(args);
      else if (cmd === 'wrangler') { checkWrangler(args); if (args[0] === 'd1' && args[1] === 'execute' && !args.includes('--local')) sqlClient = true; }
      else if (cmd === 'curl' || cmd === 'wget') {
        const line = args.join(' ');
        if (/(^| )(-X ?|--request[ =]|--method[ =])DELETE\b/i.test(line) && !/\/\/(localhost|127\.0\.0\.1|\[::1\])/.test(line)) ask('sends a DELETE request to an online service');
      } else {
        const line = [cmd, ...args].join(' ') + ' ';
        for (const [re, level, why] of OTHER) if (re.test(line)) found.push({ level, why });
      }

      if (SQL_CLIENTS.test(cmd)) sqlClient = true;
      if (/^(python[\d.]*|node|ruby|php|deno|bun)$/.test(cmd)) {
        const inline = args.filter((a, n) => /^-(c|e|r|-eval)$/.test(args[n - 1] || '')).join('\n') + '\n' + seg.heredoc;
        if (/\b(execute\w*|exec|query|run|prepare)\s*\(/.test(inline)) checkSql(inline);
      }
      for (const a of seg.words) {
        const f = a.replace(/^--file=/, '');
        if (/\.sql$/i.test(f)) sqlText += '\n;' + read(resolve(f));
      }
    }
    if (sqlClient) checkSql(sqlText);
  }

  run(command, 0);
  return worst(found);
}

function answer(level, why) {
  const tail = level === 'deny'
    ? ' Do not look for another way to do the same thing. Tell the user what you wanted to do and why; they can run it themselves.'
    : '';
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: level,
      permissionDecisionReason: `Guard: ${why}.${tail}`,
    },
  }));
}

if (require.main === module) {
  try {
    const input = JSON.parse(fs.readFileSync(0, 'utf8'));
    const cwd = input.cwd || process.cwd();
    const hit = /^mcp__/.test(input.tool_name || '')
      ? checkTool(input.tool_name, input.tool_input)
      : check((input.tool_input && input.tool_input.command) || '', cwd, process.env.CLAUDE_PROJECT_DIR || cwd);
    if (hit) answer(hit.level, hit.why);
  } catch (e) {
    answer('ask', `could not check this command (${e.message})`);
  }
}

module.exports = { check, checkTool, parse };
