#!/usr/bin/env node
/**
 * PreToolUse(Bash) guard: the MAIN checkout stays on `main`.
 *
 * AGENTS.md → "Git & branch workflow" makes every task run in its own worktree under
 * `.claude/worktrees/`, with the main checkout used only to sync and read. The rule was written down
 * in #174, and within hours another session had switched the main checkout to a feature branch —
 * twice. Consequences seen the same day: a `git pull origin main` that would have merged `main` into
 * someone else's branch, and project skills that did not exist ("Unknown skill"), because skills load
 * from whatever branch the main checkout has checked out.
 *
 * BEST-EFFORT, NOT A SECURITY BOUNDARY. It stops a well-meaning agent from mutating the shared main
 * checkout by accident, in the forms that actually get typed. It is a heuristic shell reader, not a
 * shell. Within that scope it is an ALLOWLIST: in THIS project's main checkout, only this is allowed.
 *
 *   read-only   status log diff show rev-parse merge-base ls-files ls-tree grep blame describe
 *               shortlog cat-file for-each-ref rev-list show-ref check-ignore name-rev diff-tree help
 *               ls-remote cherry range-diff count-objects merge-tree · reflog (no expire/delete)
 *               archive (to stdout: no -o / --output / --remote / --exec)
 *               fetch: no --update-head-ok, no glob refspec, no destination that could be main
 *               remote (list/show/get-url) · config get/list/--get/--list/<key> · symbolic-ref (read)
 *               branch (list flags only) · tag (listing flags only, -n included) · stash list/show
 *   worktrees   worktree list / add (not -B, no --force) / remove (one --force at most: two also
 *               remove a locked worktree) / prune / repair
 *               branch -d|-D [--force] <names> (never `main`): the post-merge cleanup
 *   scratch     init <directory> whose nearest existing part is outside the main checkout, with no
 *               GIT_DIR / --git-dir / --separate-git-dir and only options read whole
 *   syncing     pull --ff-only [--prune] [origin [main]] and merge --ff-only origin/main, only on main
 *               checkout main / switch main (no flags), only when `git status --porcelain` is empty
 *               reset [-q] [HEAD] [-- <paths>] (unstage only)
 * On every subcommand, refused: any argument naming `main` in another case (`MAIN`, `+x:Main`: the
 * same ref on a case-insensitive filesystem), `--output`, `--upload-pack`, `grep -O`; a `-c` key off
 * the display-only allowlist (color.*, log.*, diff.* but not diff.external / *.command / *.textconv,
 * core.quotepath, advice.*, column.*, pager.*=false); and GIT_CONFIG_* / GIT_PAGER / GIT_SSH* /
 * GIT_EDITOR / GIT_EXTERNAL_DIFF / GIT_ASKPASS / GIT_EXEC_PATH / GIT_PROXY_COMMAND / GIT_TRACE*
 * in the env. A ref DESTINATION (fetch `src:dst`, `worktree add -b`, `branch -d`) is lowercased
 * whole and refused if it could be main (`refs/HEADS/main`), or if it is a mixed-case `refs/…`.
 * Everything else is denied there, including unknown subcommands and aliases, `gh pr checkout`, and
 * commands it can't read: piped into a bare shell or `xargs sh`, fed by `<(…)`, or named by a variable
 * (`git${IFS}checkout`). An abbreviated long option (`--forc`, which git accepts) is matched as the
 * option it abbreviates where that option is refused, and is otherwise off the allowlist. A linked
 * worktree, an unrelated repository and a non-repo directory are never restricted.
 *
 * How the command is read: segmented on newlines, `;`, `&&`, `||`, `|`, `&` and `(`/`)`; quotes and
 * backslashes dropped from words (`g''it`, `$'git'`); recursing into `$(…)`, `<(…)`, backticks,
 * `eval`, `watch`, `find -exec`, `env -S`, `script -c`, `sh|bash|zsh|fish -c '…'` and a heredoc /
 * here-string fed to a bare shell; stripping `env`/`command`/`builtin`/`time`/`nohup`/`xargs`/
 * `sudo`/`doas`/`stdbuf`/`caffeinate`/`arch`/`script`/`pnpm exec`/`coproc`/`function NAME` prefixes;
 * following `cd`/`pushd` and `git -C`; reading assignments after a keyword or `time` too
 * (`do s=$(gh …)`). A variable set in the string's opening run of plain assignments, and mentioned
 * nowhere else but as `$NAME`, is expanded where it is used, the command word included
 * (`B="python3 x"; $B`); the rule is under "Shell variables" below. A directory it can't resolve (`~`, an unknown `$VAR`, `popd`,
 * `--git-dir`, `GIT_DIR=`, `find -execdir`) counts as possibly the main checkout. A heredoc fed to
 * any other command is data.
 *
 * KNOWN GAPS. This is best-effort against well-meaning agents, not a sandbox. Uncovered, by design:
 *   - a script file run by name (`bash x.sh`, `./x.sh`, `make`, a package.json script);
 *   - config already set in ~/.gitconfig or .git/config (an alias, core.pager, hooks, …);
 *   - git launched from another program (`node -e`, `python -c`, an editor, a test runner);
 *   - wrappers and shells not listed above;
 *   - any git option not yet known to run a command or write a file;
 *   - a directory the command creates before using it (`mkdir x && cd x && git …`, directly or
 *     through a variable) is outside every repository when the hook reads it, so it is not guarded;
 *   - bash word-splits an unquoted variable and zsh does not; the guard splits, so under zsh it can
 *     only refuse more than the shell would run, never less.
 * Lookalike names (a Cyrillic U+0430 for the `a` in main) are a different branch to git: no action.
 *
 * "Main checkout" = the primary (not linked) worktree whose git common dir is the same as that of
 * `$CLAUDE_PROJECT_DIR`. Without that variable, any primary worktree counts.
 *
 * Escape hatch, visible in the command itself: a LEADING `MAT_PLAN_ALLOW_MAIN_CHECKOUT=1` on the
 * segment, after any keyword (not in a comment, not elsewhere in the string). Under CI (`CI`/`GITHUB_ACTIONS` set) the hook
 * does nothing at all (.github/SECURITY.md → "Supply chain").
 *
 * Input: the hook JSON on stdin ({ cwd, tool_input: { command } }). Output: a PreToolUse
 * `permissionDecision: "deny"` with the reason, or nothing (allow). Malformed input or an internal
 * error ALLOWS (fails open): a guard that breaks every git command in the repo would get disabled,
 * not fixed.
 */
import { execFileSync } from 'node:child_process';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MAIN = 'main';
const ESCAPE = 'MAT_PLAN_ALLOW_MAIN_CHECKOUT=1';
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;
const GIT_LOCATION_ENV = /^GIT_(DIR|WORK_TREE)=/;
/** Env that makes git run a command or read config we can't see: the git command is unknown. */
const GIT_EXEC_ENV =
  /^GIT_(CONFIG\w*|EXTERNAL_DIFF|PAGER|SSH|SSH_COMMAND|ASKPASS|EDITOR|SEQUENCE_EDITOR|EXEC_PATH|PROXY_COMMAND|TRACE\w*)=/;
/** Env assignment `a` changes where git acts, or what it runs. */
const noteGitEnv = (a, flags) => {
  if (GIT_LOCATION_ENV.test(a)) flags.gitEnv = true;
  if (GIT_EXEC_ENV.test(a)) flags.execEnv = true;
};
/** The word a process substitution `<(…)` leaves behind: unresolvable (`$`), and recognisable. */
const PROCSUB = '$<(…)';
/**
 * What a command substitution `$(…)` / backticks leaves in a word: unresolvable (`$`), and never
 * read as a variable name (`"$(x)bar"` is not `$bar`).
 */
const CMDSUB = '$(…)';
/**
 * `git -c <key>[=<value>]` is an ALLOWLIST in the main checkout: display settings only. Any other key
 * may run a command (alias.*, core.pager, core.fsmonitor, protocol.ext.allow, credential.helper, …).
 */
export function safeConfigKey(key, value) {
  const k = key.toLowerCase();
  if (/^(color|log|advice|column)\./.test(k) || k === 'core.quotepath') return true;
  if (k.startsWith('diff.'))
    return k !== 'diff.external' && !/^diff\..+\.(command|textconv)$/.test(k);
  return k.startsWith('pager.') && /^(false|no|off|0)$/i.test(value ?? '');
}

/** `arg` is the long option `long`, or a prefix of it git would accept (`--forc` for `--force`). */
export function isLongOpt(arg, long, min = 3) {
  const name = arg.split('=')[0];
  return name.startsWith('--') && name.length >= min && long.startsWith(name);
}

// ─── Lexer ────────────────────────────────────────────────────────────────────────────────────────
// Tokens: { op } for a separator, { redir: true } for a redirection (the next word is its target),
// or a word { text, subs } where `subs` holds the token lists of any `$(…)` / backticks inside it.
// Quotes are removed from `text`; an expansion leaves a `$` in it, so "can't resolve" is visible.

/** Lex a whole command string. Never throws on malformed input: it reads what it can. */
export function lex(src) {
  return lexList({ s: src, i: 0 }, false);
}

function lexList(p, inSub) {
  const tokens = [];
  const heredocs = [];
  let depth = 0;
  const s = p.s;
  while (p.i < s.length) {
    const c = s[p.i];
    if (c === ' ' || c === '\t' || c === '\r') p.i++;
    else if (c === '\\' && s[p.i + 1] === '\n') p.i += 2;
    else if (c === '#') while (p.i < s.length && s[p.i] !== '\n') p.i++;
    else if (c === '\n') {
      p.i++;
      tokens.push({ op: '\n' });
      for (const h of heredocs.splice(0)) skipHeredoc(p, h);
    } else if (c === '(') {
      p.i++;
      depth++;
      tokens.push({ op: '(' });
    } else if (c === ')') {
      p.i++;
      if (inSub && depth === 0) return tokens;
      depth--;
      tokens.push({ op: ')' });
    } else if (c === ';') {
      p.i += s[p.i + 1] === ';' ? 2 : 1;
      tokens.push({ op: ';' });
    } else if (c === '&') {
      if (s[p.i + 1] === '&') {
        p.i += 2;
        tokens.push({ op: '&&' });
      } else if (s[p.i + 1] === '>') {
        p.i += s[p.i + 2] === '>' ? 3 : 2; // &> / &>> file
        tokens.push({ redir: true });
      } else {
        p.i++;
        tokens.push({ op: '&' });
      }
    } else if (c === '|') {
      if (s[p.i + 1] === '|') {
        p.i += 2;
        tokens.push({ op: '||' });
      } else {
        p.i += s[p.i + 1] === '&' ? 2 : 1;
        tokens.push({ op: '|' });
      }
    } else if ((c === '<' || c === '>') && s[p.i + 1] === '(') {
      // Process substitution <(…) / >(…): its commands run; as a word it reads as a file.
      p.i += 2;
      tokens.push({ text: PROCSUB, subs: [lexList(p, true)] });
    } else if (c === '<' || c === '>') {
      const r = lexRedirection(p);
      if (r.heredoc) {
        heredocs.push(r.heredoc);
        tokens.push({ stdin: r.heredoc }); // body filled in at the next newline
      } else tokens.push({ redir: true, herestring: !!r.herestring });
    } else {
      const w = lexWord(p);
      if (w) tokens.push(w);
      else if (p.i < s.length && !' \t\r\n;&|()<>'.includes(s[p.i])) p.i++; // never stall
    }
  }
  return tokens;
}

/**
 * Consume a redirection operator. Returns { heredoc } for `<<`/`<<-` (its body is read at the next
 * newline), { herestring: true } for `<<<` (the next word is the body), else {}.
 */
function lexRedirection(p) {
  const s = p.s;
  if (s.startsWith('<<<', p.i)) {
    p.i += 3;
    return { herestring: true };
  }
  if (s.startsWith('<<', p.i)) {
    p.i += 2;
    const strip = s[p.i] === '-';
    if (strip) p.i++;
    while (s[p.i] === ' ' || s[p.i] === '\t') p.i++;
    const w = lexWord(p);
    return { heredoc: { delim: w ? w.text : '', strip, body: '' } };
  }
  p.i++;
  if ('>&|'.includes(s[p.i] ?? '')) p.i++; // >> >& >| <& <>
  if (s[p.i] === '-') p.i++; // >&-
  return {};
}

/**
 * Read a heredoc body (lines up to the delimiter line) into `h.body`. The lexer never reads it as
 * commands; the analysis does, only when it feeds a bare shell.
 */
function skipHeredoc(p, h) {
  const s = p.s;
  const body = [];
  while (p.i < s.length) {
    const eol = s.indexOf('\n', p.i);
    const end = eol < 0 ? s.length : eol;
    const line = s.slice(p.i, end);
    p.i = end + 1;
    if ((h.strip ? line.replace(/^\t+/, '') : line) === h.delim) break;
    body.push(line);
  }
  h.body = body.join('\n');
}

function lexBacktick(p) {
  const s = p.s;
  let i = p.i + 1;
  let inner = '';
  while (i < s.length && s[i] !== '`') {
    if (s[i] === '\\' && i + 1 < s.length) {
      inner += s[i + 1];
      i += 2;
    } else inner += s[i++];
  }
  p.i = i + 1;
  return lex(inner);
}

function lexWord(p) {
  const s = p.s;
  let text = '';
  let quoted = false;
  const subs = [];
  const substitution = () => {
    if (s[p.i] === '`') subs.push(lexBacktick(p));
    else {
      p.i += 2; // $(
      subs.push(lexList(p, true));
    }
    text += CMDSUB;
  };
  while (p.i < s.length) {
    const c = s[p.i];
    if (' \t\r\n;&|()<>'.includes(c)) break;
    if (c === '\\') {
      if (s[p.i + 1] !== '\n') text += s[p.i + 1] ?? '';
      p.i += 2;
      quoted = true;
    } else if (c === '$' && s[p.i + 1] === "'") {
      // ANSI-C quoting, $'…': keep the text, drop the quoting (an escape keeps its next character).
      p.i += 2;
      while (p.i < s.length && s[p.i] !== "'") {
        if (s[p.i] === '\\') p.i++;
        text += s[p.i++] ?? '';
      }
      p.i++;
      quoted = true;
    } else if (c === "'") {
      const end = s.indexOf("'", p.i + 1);
      const e = end < 0 ? s.length : end;
      text += s.slice(p.i + 1, e);
      p.i = e + 1;
      quoted = true;
    } else if (c === '"') {
      p.i++;
      quoted = true;
      while (p.i < s.length && s[p.i] !== '"') {
        const d = s[p.i];
        if (d === '\\' && '$`"\\\n'.includes(s[p.i + 1] ?? 'x')) {
          if (s[p.i + 1] !== '\n') text += s[p.i + 1];
          p.i += 2;
        } else if ((d === '$' && s[p.i + 1] === '(') || d === '`') substitution();
        else {
          text += d;
          p.i++;
        }
      }
      p.i++;
    } else if ((c === '$' && s[p.i + 1] === '(') || c === '`') substitution();
    else {
      text += c;
      p.i++;
    }
  }
  // `2>&1`: an unquoted number glued to a redirection is a file descriptor, not a word.
  if (!quoted && /^\d+$/.test(text) && (s[p.i] === '<' || s[p.i] === '>')) return null;
  if (!text && !quoted && !subs.length) return null;
  return { text, subs };
}

// ─── Analysis ─────────────────────────────────────────────────────────────────────────────────────
// Walks the tokens with a directory state ({ dir, unsure, gitEnv }) and records every git / gh
// invocation as { kind, dir, unsure, sub, args, escape }.

const KEYWORDS = new Set([
  '!',
  '{',
  '}',
  'then',
  'do',
  'else',
  'if',
  'elif',
  'while',
  'until',
  'coproc',
]);
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish']);
const XARGS_WITH_VALUE = new Set(['-I', '-n', '-P', '-L', '-d', '-E', '-s', '-a', '--arg-file']);
const SUDO_WITH_VALUE = new Set(['-u', '-g', '-C', '-D', '-h', '-p', '-U', '-r', '-t', '-T']);

// ─── Shell variables ──────────────────────────────────────────────────────────────────────────────
// A variable the command sets up front is expanded where it is used, so `B="python3 x.py"; $B pr 1`
// reads as python3, and `S=/tmp/s; cd $S && git init` as a directory outside the checkout. Control
// flow is never followed; a value is known only when all of this holds:
//   - its assignment is in the OPENING RUN of the string: plain assignments (`export` allowed) before
//     any other command, separated by `;`, `&&` or newlines, never beside `|`, `&` or `(`. Those run
//     first, always, in this shell;
//   - the name is assigned once there, and appears NOWHERE else in the raw text as a whole
//     identifier except as `$NAME` or `${NAME}` (a second assignment, `read`, `for`, `export`,
//     `unset`, `${NAME:=…}`, a nameref, inside a loop, an `eval` or `sh -c` string, a heredoc);
//   - the value is a non-empty literal after expanding earlier ones, or `$(mktemp -d …)`.
// A new process (`sh -c`, a heredoc fed to a shell, `watch`, `script -c`, `env -S`) gets no
// variables: an assignment that was not exported is empty there.

/**
 * How often `name` appears in `text` as a whole identifier, less its plain references `$NAME` and
 * `${NAME}`. Anything else counts, so a form this file does not know (`read G<f`, `${G::=x}`, a
 * backslash-newline inside `G=x`, `N=G` for a nameref) makes the value unknown.
 */
const bareMentions = (text, name) => {
  const count = (re) => text.match(new RegExp(re, 'g'))?.length ?? 0;
  const end = '(?![A-Za-z0-9_])';
  const all = count(`(?<![A-Za-z0-9_])${name}${end}`);
  return all - count(`\\$${name}${end}`) - count(`\\$\\{${name}\\}`);
};

/** The leaf standing in for the directory `mktemp -d` makes: it does not exist yet. */
const MKTEMP_LEAF = '.mktemp-unborn';

/**
 * The directory whose repository `dir` is in, for a path inside a fresh `mktemp -d` directory: its
 * parent (a new, empty directory is in whatever repository its parent is in). Otherwise `dir`.
 */
const judgedDir = (dir) => {
  const k = dir.split('/').indexOf(MKTEMP_LEAF);
  return k < 0 ? dir : dir.split('/').slice(0, k).join('/') || '/';
};

const VAR_REF = /\$(?:\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Za-z_][A-Za-z0-9_]*))/g;

/**
 * `text` with each `$NAME` / `${NAME}` replaced by its known value, or null when any is unknown.
 * A value holding whitespace counts as unknown unless `split` (the caller word-splits it): unquoted,
 * bash would split it, and the quotes are gone by now.
 */
export function expandVars(text, vars, split = false) {
  let known = true;
  const out = text.replace(VAR_REF, (ref, braced, bare) => {
    const v = Object.hasOwn(vars, braced ?? bare) ? vars[braced ?? bare] : null;
    if (typeof v !== 'string' || (!split && /\s/.test(v))) known = false;
    return known ? v : ref;
  });
  return known ? out : null;
}

/**
 * The directory `$(mktemp -d …)` makes, as a path that names its parent exactly (a leaf that does not
 * exist), or null for a form it can't place. In $TMPDIR unless a template names another parent.
 */
function mktempDir(tokens, ctx) {
  if (!tokens.every((t) => t.text !== undefined && !t.subs?.length)) return null;
  if (bareMentions(ctx.command, 'TMPDIR')) return null; // the string sets TMPDIR itself
  const [cmd, ...args] = tokens.map((t) => t.text);
  if (cmd !== 'mktemp') return null;
  let directory = false;
  let inTmpdir = false; // -t: the prefix / template is placed in $TMPDIR
  const templates = [];
  for (const a of args) {
    if (/^-[dqut]+$/.test(a)) {
      directory ||= a.includes('d');
      inTmpdir ||= a.includes('t');
    } else if (a === '--directory') directory = true;
    else if (a.startsWith('-') || a.includes('$')) return null;
    else templates.push(a);
  }
  if (!directory || templates.length > 1) return null;
  const t = templates[0];
  let parent = process.env.TMPDIR || '/tmp';
  if (inTmpdir) {
    if (templates.some((x) => x.includes('/'))) return null;
  } else if (t !== undefined) parent = dirname(resolve(ctx.dir, t)); // a bare template: the cwd
  return join(parent, MKTEMP_LEAF);
}

/** The value an assignment word gives its variable, or null when it can't be known. */
function assignedValue(token, vars, ctx) {
  const value = token.text.slice(token.text.indexOf('=') + 1);
  if (value === CMDSUB && token.subs?.length === 1) return mktempDir(token.subs[0], ctx);
  // Empty: unquoted, `$X git …` drops the word and runs git. Unknown, like `~`.
  if (value === '' || value.startsWith('~')) return null;
  const v = expandVars(value, vars, true);
  return v === null || v.includes('$') ? null : v;
}

/** The variables the opening run of plain assignments sets (rule above). */
function openingVars(tokens, command, cwd) {
  const vars = {};
  const ctx = { command, dir: cwd };
  let segment = [];
  for (const t of [...tokens, { op: 'end' }]) {
    if (!t.op) {
      segment.push(t);
      continue;
    }
    if (!['\n', ';', '&&', 'end'].includes(t.op)) break; // `|`, `&`, `(`: a subshell
    if (!segment.length) continue; // a blank line or a comment
    const words = segment[0].text === 'export' ? segment.slice(1) : segment;
    if (!words.length || !words.every((w) => w.text !== undefined && ASSIGNMENT.test(w.text)))
      break; // the first command: the run is over
    for (const w of words) {
      const name = w.text.slice(0, w.text.indexOf('='));
      const once = bareMentions(command, name) === 1; // set twice is two mentions
      vars[name] = once ? assignedValue(w, vars, ctx) : null;
    }
    // `X=$(cmd) && …`: the assignment fails when cmd does, so what follows may not run.
    if (t.op === '&&' && segment.some((w) => w.subs?.length)) break;
    segment = [];
  }
  return vars;
}

/** Every git / gh invocation in `command`, with the directory it acts on. */
export function invocations(command, cwd) {
  const out = [];
  const tokens = lex(command);
  const vars = openingVars(tokens, command, cwd);
  walk(tokens, { dir: cwd, unsure: false, gitEnv: false, execEnv: false, vars }, out, false);
  return out;
}

/** The state a new process starts from: same directory and env, no unexported variables. */
const newProcess = (state) => ({ ...state, vars: {} });

function walk(tokens, state, out, inheritedEscape) {
  const saved = [];
  let segment = [];
  let piped = false; // the segment being collected reads a pipe on stdin
  const flush = () => {
    if (segment.length) analyzeSegment(segment, state, out, inheritedEscape, piped);
    segment = [];
  };
  for (const t of tokens) {
    if (!t.op) {
      segment.push(t);
      continue;
    }
    flush();
    piped = t.op === '|';
    if (t.op === '(') saved.push({ ...state });
    else if (t.op === ')' && saved.length) Object.assign(state, saved.pop());
  }
  flush();
}

function analyzeSegment(tokens, state, out, inheritedEscape, piped = false) {
  // Substitutions run first, in the current shell's directory and without this segment's prefix.
  for (const t of tokens)
    for (const sub of t.subs ?? []) walk(sub, { ...state }, out, inheritedEscape);

  const toks = []; // the word tokens, for an assignment's `$(…)`
  const stdin = []; // heredoc / here-string bodies: commands only if they feed a bare shell
  for (let k = 0; k < tokens.length; k++) {
    if (tokens[k].stdin) stdin.push(tokens[k].stdin);
    else if (tokens[k].redir) {
      if (tokens[k].herestring && tokens[k + 1]?.text !== undefined)
        stdin.push({ body: tokens[k + 1].text });
      k++; // drop the redirection and its target
    } else toks.push(tokens[k]);
  }
  // Variables the string sets up front, expanded (`cd $S`, `git -C $W`, `$B pr 1`).
  const words = toks.map((t) => expandVars(t.text, state.vars) ?? t.text);

  let i = 0;
  let escape = inheritedEscape;
  const env = { gitEnv: state.gitEnv, execEnv: state.execEnv };
  let dirUnsure = state.unsure;
  let viaXargs = false; // the command's arguments arrive on stdin
  // The GH_REPO an assignment gives this command, for guard-verifiers.mjs: it counts only when the
  // command directly follows the assignments (`assignedTo`), so no wrapper between can drop it.
  let ghRepo;
  let assignedTo = -1;
  const noteAssignment = (a) => {
    noteGitEnv(a, env);
    if (a.startsWith('GH_REPO=')) ghRepo = a.slice('GH_REPO='.length);
    assignedTo = i + 1;
  };
  // Leading assignments (also after a keyword, `do s=$(gh …)`, or `time`): the only place the
  // escape hatch counts.
  const takeAssignments = () => {
    for (; i < words.length && ASSIGNMENT.test(words[i]); i++) {
      if (words[i] === ESCAPE) escape = true;
      noteAssignment(words[i]);
    }
  };
  takeAssignments();
  // Wrappers that run the rest of the words as a command.
  for (;;) {
    const w = words[i];
    if (w === undefined) return;
    // A command named by a variable assigned earlier: read what it runs (`$B pr 1`).
    const named = w.includes('$') ? expandVars(w, state.vars, true) : null;
    if (named !== null && !named.includes('$')) {
      const parts = named.split(/\s+/).filter(Boolean);
      words.splice(i, 1, ...parts);
      toks.splice(i, 1, ...parts.map((text) => ({ text, subs: [] })));
      continue;
    }
    const base = w.includes('/') ? basename(w) : w;
    if (KEYWORDS.has(w)) {
      i++;
      takeAssignments();
    } else if (w === 'function')
      i += 2; // `function NAME { …; }`: the body follows
    else if (base === 'builtin') i++;
    else if (base === 'stdbuf') {
      for (i++; words[i]?.startsWith('-'); i++) if (/^-[ioe]$/.test(words[i])) i++;
    } else if (base === 'caffeinate') {
      for (i++; words[i]?.startsWith('-'); i++) if (/^-[tw]$/.test(words[i])) i++;
    } else if (base === 'doas') {
      for (i++; words[i]?.startsWith('-'); i++) if (/^-[uC]$/.test(words[i])) i++;
    } else if (base === 'pnpm' || base === 'npx') {
      // `pnpm exec git …` / `npx git …` run git; any other pnpm command is not a wrapper.
      let j = i + 1;
      for (; words[j]?.startsWith('-'); j++) {
        if (/^(-C|--dir)$/.test(words[j])) {
          dirUnsure = true; // another directory: can't tell which checkout
          j++;
        } else if (/^(--filter|-F)$/.test(words[j])) j++;
        else if (words[j].startsWith('--dir=')) dirUnsure = true;
      }
      if (base === 'npx') i = j;
      else if (words[j] === 'exec') i = j + 1;
      else break;
    } else if (base === 'env') {
      ghRepo = undefined; // -i and -u drop an earlier one
      for (i++; i < words.length; i++) {
        const a = words[i];
        if (a === '-S' || a === '--split-string' || a.startsWith('--split-string=')) {
          // env -S 'git checkout …': the string is split into the command.
          const raw = (k) => toks[k]?.text ?? '';
          const str = a.includes('=') ? raw(i).slice(raw(i).indexOf('=') + 1) : raw(++i);
          const after = toks.slice(i + 1).map((t) => t.text);
          walk(lex([str, ...after].join(' ')), newProcess(state), out, escape);
          return;
        }
        if (a === '-u' || a === '--unset') i++;
        else if (a === '-C' || a === '--chdir') {
          dirUnsure = true;
          i++;
        } else if (ASSIGNMENT.test(a)) noteAssignment(a);
        else if (!a.startsWith('-')) break;
      }
    } else if (base === 'command') {
      for (i++; words[i]?.startsWith('-'); i++) if (/^-[a-zA-Z]*[vV]/.test(words[i])) return; // lookup only
    } else if (base === 'time' || base === 'nohup') {
      for (i++; words[i]?.startsWith('-'); i++);
      if (base === 'time') takeAssignments(); // a reserved word: `time X=1 git …` sets X for git
    } else if (base === 'exec' || base === 'nice') {
      for (i++; words[i]?.startsWith('-'); i++) if (['-a', '-n'].includes(words[i])) i++;
    } else if (base === 'timeout') {
      for (i++; words[i]?.startsWith('-'); i++) if (['-s', '-k'].includes(words[i])) i++;
      i++; // the duration
    } else if (base === 'xargs') {
      viaXargs = true;
      for (i++; words[i]?.startsWith('-'); i++) if (XARGS_WITH_VALUE.has(words[i])) i++;
    } else if (base === 'arch') {
      for (i++; words[i]?.startsWith('-'); i++) if (/^-(arch|e|d)$/.test(words[i])) i++;
    } else if (base === 'script') {
      // BSD `script [-q…] [file [command …]]`; util-linux `script -c 'command' [file]`.
      let command = null;
      for (i++; words[i]?.startsWith('-'); i++) {
        if (words[i] === '-c' || words[i] === '--command') command = toks[++i]?.text ?? '';
        else if (/^-[tTFI]$/.test(words[i])) i++;
      }
      if (command !== null) {
        walk(lex(command), newProcess(state), out, escape);
        return;
      }
      i++; // the typescript file
    } else if (base === 'sudo') {
      ghRepo = undefined; // sudo resets the environment
      for (i++; i < words.length; i++) {
        const a = words[i];
        if (SUDO_WITH_VALUE.has(a)) i++;
        else if (ASSIGNMENT.test(a)) noteAssignment(a);
        else if (!a.startsWith('-')) break;
      }
    } else break;
  }

  const cmd = words[i];
  const base = cmd.includes('/') ? basename(cmd) : cmd;
  const rest = words.slice(i + 1);
  // The same words as typed: a string a NEW process reads (`sh -c '…$W…'`) is walked unexpanded,
  // since the lexer has dropped the quotes that say whether this shell expanded it first.
  const rawRest = toks.slice(i + 1).map((t) => t.text);

  // `git${IFS}checkout`, `$(which git) …`, `"$GIT" …`: the command itself can't be read.
  if (cmd.includes('$')) {
    out.push({ kind: 'dynamic', dir: state.dir, unsure: dirUnsure || env.gitEnv, escape });
    return;
  }
  // `source <(…)` / `. <(…)` run commands we can't read, like a pipe into a shell.
  if ((base === 'source' || base === '.') && rest[0] === PROCSUB) {
    out.push({ kind: 'shell', dir: state.dir, unsure: dirUnsure || env.gitEnv, escape });
    return;
  }

  if (base === 'cd' || base === 'pushd') {
    const target = rest.find((a) => !/^-[LPe@n]*$/.test(a) || a === '-');
    if (target === undefined || target === '-' || /[~$]/.test(target) || /^[+-]\d+$/.test(target))
      state.unsure = true; // home, previous dir, a variable, a stack index: can't tell
    else {
      state.dir = resolve(state.dir, target);
      state.unsure = isAbsolute(target) ? false : state.unsure;
    }
    return;
  }
  if (base === 'popd') {
    state.unsure = true;
    return;
  }
  if (['export', 'declare', 'typeset', 'local', 'readonly'].includes(base)) {
    const exported = { gitEnv: state.gitEnv, execEnv: state.execEnv };
    for (const a of rest) noteGitEnv(a, exported);
    Object.assign(state, exported);
    return;
  }
  if (base === 'eval') {
    walk(lex(rest.join(' ')), state, out, escape);
    return;
  }
  if (SHELLS.has(base)) {
    let sawC = false;
    let script;
    for (const a of rawRest) {
      if (/^-[a-zA-Z]*c[a-zA-Z]*$/.test(a)) sawC = true;
      else if (!/^[-+]/.test(a)) {
        script = a;
        break;
      }
    }
    if (viaXargs || script === PROCSUB)
      // `xargs sh -c '{}'` / `bash <(…)`: the commands arrive from somewhere we can't read.
      out.push({ kind: 'shell', dir: state.dir, unsure: dirUnsure || env.gitEnv, escape });
    else if (sawC && script !== undefined) walk(lex(script), newProcess(state), out, escape);
    else if (script === undefined) {
      // A bare shell reads its commands from stdin: a heredoc / here-string body is readable; a
      // pipe is not, so it counts as an unknown command.
      for (const h of stdin) walk(lex(h.body), newProcess(state), out, escape);
      if (!stdin.length && piped)
        out.push({ kind: 'shell', dir: state.dir, unsure: dirUnsure || env.gitEnv, escape });
    }
    return;
  }
  if (base === 'watch') {
    // watch runs its arguments as one `sh -c` string.
    let j = 0;
    for (; rawRest[j]?.startsWith('-'); j++) if (/^(-n|--interval)$/.test(rawRest[j])) j++;
    walk(lex(rawRest.slice(j).join(' ')), newProcess(state), out, escape);
    return;
  }
  if (base === 'find') {
    for (let j = 0; j < rest.length; j++) {
      const action = /^-(exec|execdir|ok|okdir)$/.exec(rest[j])?.[1];
      if (!action) continue;
      const inner = [];
      for (j++; j < rest.length && rest[j] !== ';' && rest[j] !== '+'; j++) inner.push(rest[j]);
      // -execdir runs in each match's directory: can't tell which checkout.
      const where = { ...state, unsure: state.unsure || action.endsWith('dir') };
      analyzeSegment(
        inner.map((text) => ({ text })),
        where,
        out,
        escape,
      );
    }
    return;
  }
  if (base === 'gh') {
    const pos = [];
    for (let k = 0; k < rest.length; k++) {
      if (rest[k] === '-R' || rest[k] === '--repo') k++;
      else if (!rest[k].startsWith('-')) pos.push(rest[k]);
    }
    // Every gh call is recorded with its arguments (guard-verifiers.mjs reads them); this guard
    // acts only on `gh pr checkout` / `gh co`.
    const checkout = (pos[0] === 'pr' && pos[1] === 'checkout') || pos[0] === 'co';
    out.push({
      kind: 'gh',
      dir: state.dir,
      unsure: dirUnsure || false,
      escape,
      args: rest,
      ghRepo: assignedTo === i ? ghRepo : undefined,
      checkout,
    });
    return;
  }
  if (base !== 'git') return;

  let dir = state.dir;
  let execConfig = env.execEnv; // a -c key off the allowlist, or GIT_CONFIG_*/GIT_PAGER/… in env
  let k = 0;
  for (; k < rest.length && rest[k].startsWith('-'); k++) {
    const a = rest[k];
    if (a === '-C' && rest[k + 1] !== undefined) {
      const t = rest[++k];
      if (/[~$]/.test(t)) dirUnsure = true;
      else {
        dir = resolve(dir, t);
        if (isAbsolute(t)) dirUnsure = false;
      }
    } else if (a === '-c') {
      const kv = rest[++k] ?? '';
      const eq = kv.indexOf('=');
      if (!safeConfigKey(eq < 0 ? kv : kv.slice(0, eq), eq < 0 ? 'true' : kv.slice(eq + 1)))
        execConfig = true;
    } else if (a === '--config-env' || a.startsWith('--config-env=')) {
      // The value comes from an env var we can't see: judged as if unknown.
      const kv = a.includes('=') ? a.slice(a.indexOf('=') + 1) : (rest[++k] ?? '');
      if (!safeConfigKey(kv.split('=')[0], undefined)) execConfig = true;
    } else if (a === '--namespace' || a === '--super-prefix') k++;
    else if (a === '--git-dir' || a === '--work-tree') {
      env.gitEnv = true;
      k++;
    } else if (a.startsWith('--git-dir=') || a.startsWith('--work-tree=')) env.gitEnv = true;
  }
  out.push({
    kind: 'git',
    dir,
    unsure: dirUnsure || env.gitEnv,
    sub: rest[k],
    args: rest.slice(k + 1),
    execConfig,
    gitEnv: env.gitEnv,
    escape,
  });
}

// ─── Verdict ──────────────────────────────────────────────────────────────────────────────────────

const READ_ONLY = new Set([
  'status',
  'log',
  'diff',
  'show',
  'rev-parse',
  'merge-base',
  'ls-files',
  'ls-tree',
  'grep',
  'blame',
  'describe',
  'shortlog',
  'cat-file',
  'for-each-ref',
  'rev-list',
  'show-ref',
  'check-ignore',
  'name-rev',
  'diff-tree',
  'help',
  'version',
  'ls-remote',
  'cherry',
  'range-diff',
  'count-objects',
]);
const BRANCH_LIST_FLAGS =
  /^(-[arvl]+|--all|--remotes|--verbose|--list|--show-current|--no-color|--color(=.*)?|--column(=.*)?|--no-column|--ignore-case|--omit-empty|(--sort|--format|--merged|--no-merged|--contains|--no-contains|--points-at)(=.*)?)$/;
const BRANCH_FLAGS_WITH_VALUE = new Set([
  '--sort',
  '--format',
  '--merged',
  '--no-merged',
  '--contains',
  '--no-contains',
  '--points-at',
]);
const TAG_LIST_FLAGS =
  /^(-l|--list|-n\d*|-i|--ignore-case|--no-color|--color(=.*)?|--column(=.*)?|--no-column|(--sort|--format|--merged|--no-merged|--contains|--no-contains|--points-at)(=.*)?)$/;
const CONFIG_READ_FLAGS = new Set([
  '--get',
  '--get-all',
  '--get-regexp',
  '--get-urlmatch',
  '--list',
  '-l',
]);
const CONFIG_WRITE = new Set([
  'set',
  'unset',
  'edit',
  'rename-section',
  'remove-section',
  '--unset',
  '--unset-all',
  '--add',
  '--replace-all',
  '--rename-section',
  '--remove-section',
  '--edit',
  '-e',
]);
const CONFIG_WRITE_LONG = [
  '--unset',
  '--unset-all',
  '--add',
  '--replace-all',
  '--rename-section',
  '--remove-section',
  '--edit',
];
const isConfigWrite = (a) => CONFIG_WRITE.has(a) || CONFIG_WRITE_LONG.some((l) => isLongOpt(a, l));
const QUIET_OR_VERBOSE = new Set(['-q', '--quiet', '-v', '--verbose']);

function branchListOnly(args) {
  const listing = args.some((a) => a === '--list' || /^-[arv]*l[arv]*$/.test(a));
  for (let k = 0; k < args.length; k++) {
    const a = args[k];
    if (a.startsWith('-')) {
      if (!BRANCH_LIST_FLAGS.test(a)) return false;
      if (BRANCH_FLAGS_WITH_VALUE.has(a)) k++;
    } else if (!listing) return false; // `git branch foo` creates a branch
  }
  return true;
}

/** `git tag` with listing flags only; a bare name (a new tag) needs `-l`/`--list` to be a pattern. */
function tagListOnly(args) {
  const listing = args.some((a) => a === '-l' || a === '--list' || /^-n\d*$/.test(a)); // -n lists
  for (let k = 0; k < args.length; k++) {
    const a = args[k];
    if (a.startsWith('-')) {
      if (!TAG_LIST_FLAGS.test(a)) return false;
      if (BRANCH_FLAGS_WITH_VALUE.has(a)) k++; // --sort / --contains / --points-at … <value>
    } else if (!listing) return false;
  }
  return true;
}

/**
 * `git branch -d|-D|--delete [--force] <name>…`: the post-merge cleanup AGENTS.md and ship-pr run
 * from the main checkout. Every name must be a plain branch name and none may be `main`; git itself
 * refuses to delete a branch that any worktree has checked out.
 */
function branchDeleteOnly(args) {
  const flags = args.filter((a) => a.startsWith('-'));
  const names = args.filter((a) => !a.startsWith('-'));
  return (
    flags.some((a) => a === '-d' || a === '-D' || a === '--delete') &&
    flags.every((a) => ['-d', '-D', '--delete', '--force', '-q', '--quiet'].includes(a)) &&
    names.length > 0 &&
    // Case-insensitive: on a case-insensitive filesystem `-D Main` deletes refs/heads/main.
    names.every((n) => /^\w[\w./-]*$/.test(n) && !n.includes('..') && !unsafeRefDestination(n))
  );
}

/**
 * Whether `git <sub> <args>` is on the main-checkout allowlist. `ctx` gives lazy probes
 * ({ branch(), clean() }); null means the directory is only POSSIBLY the main checkout, so the
 * conditional entries can't be verified and are refused.
 */
export function allowedInMain(sub, args, ctx) {
  // `main` in another letter case names refs/heads/main on a case-insensitive filesystem
  // (`fetch . +x:MAIN`, `worktree add p Main`), whatever the subcommand.
  if (args.some(namesMainInAnotherCase)) return false;
  // Options that write a file or run a command, on any subcommand.
  if (args.some((a) => isLongOpt(a, '--output') || isLongOpt(a, '--upload-pack'))) return false;
  if (
    sub === 'grep' &&
    args.some((a) => /^-[a-zA-Z]*O/.test(a) || isLongOpt(a, '--open-files-in-pager'))
  )
    return false;
  if (sub === 'ls-remote' && args.some((a) => /^-[a-zA-Z]*u/.test(a))) return false; // -u = --upload-pack
  return allowedBySubcommand(sub, args, ctx);
}

/** An argument naming `main` in another case: `MAIN`, `+feat:Main`, `refs/heads/mAin`. */
/**
 * A ref DESTINATION that could land on refs/heads/main: git compares ref names as strings, but a
 * case-insensitive filesystem resolves `refs/HEADS/main` to the same loose-ref file. So the whole
 * name is lowercased and compared, and a mixed-case `refs/…` name (no legitimate use) is refused.
 */
export function unsafeRefDestination(ref) {
  const r = ref.replace(/^\+/, '');
  const lower = r.toLowerCase();
  return (
    [MAIN, `heads/${MAIN}`, `refs/heads/${MAIN}`].includes(lower) ||
    lower.endsWith(`/heads/${MAIN}`) ||
    (lower.startsWith('refs/') && r !== lower)
  );
}

export function namesMainInAnotherCase(arg) {
  return arg.split(/[:/]/).some((part) => {
    const p = part.replace(/^\+/, '');
    return p.toLowerCase() === MAIN && p !== MAIN;
  });
}

function allowedBySubcommand(sub, args, ctx) {
  if (sub === undefined || READ_ONLY.has(sub)) return true;
  const flags = args.filter((a) => a.startsWith('-'));
  const pos = args.filter((a) => !a.startsWith('-'));
  switch (sub) {
    case 'fetch': {
      if (args.some((a) => isLongOpt(a, '--update-head-ok') || /^-[a-zA-Z]*u/.test(a)))
        return false;
      // Refspecs (every positional after the remote). A glob can write any branch, main included,
      // from refs we can't see (`+refs/tags/*:refs/heads/*`); no documented workflow passes one.
      const refspecs = pos.slice(1);
      if (refspecs.some((r) => r.includes('*'))) return false;
      return !refspecs.some(
        (r) => r.includes(':') && unsafeRefDestination(r.slice(r.indexOf(':') + 1)),
      );
    }
    case 'reflog':
      return !args.some((a) => a === 'expire' || a === 'delete');
    case 'remote': {
      const first = args.find((a) => a !== '-v' && a !== '--verbose');
      return first === undefined || first === 'show' || first === 'get-url';
    }
    case 'config': {
      if (args.some(isConfigWrite)) return false;
      // Positionals, with `--` counted as one and option values (-f <file>) skipped.
      const positional = [];
      for (let k = 0; k < args.length; k++) {
        if (args[k] === '--' || !args[k].startsWith('-')) positional.push(args[k]);
        else if (/^(-f|--file|--blob|--type|--default)$/.test(args[k])) k++;
      }
      if (positional[0] === 'get' || positional[0] === 'list') return true; // `git config get <key>`
      if (args.some((a) => CONFIG_READ_FLAGS.has(a))) return true; // `--get <key>`, `--list`
      return positional.length === 1 && positional[0] !== '--'; // `git config <key>` is a get
    }
    case 'symbolic-ref':
      // Read form only: `symbolic-ref [-q] [--short] HEAD`. Two names, -d or -m write.
      return (
        pos.length <= 1 && !args.some((a) => /^-[a-zA-Z]*[dm]/.test(a) || isLongOpt(a, '--delete'))
      );
    case 'branch':
      return branchListOnly(args) || branchDeleteOnly(args);
    case 'tag':
      return tagListOnly(args);
    case 'stash':
      return args[0] === 'list' || args[0] === 'show';
    case 'archive':
      // To stdout only: -o writes a file; --remote / --exec run an upload program.
      return !args.some(
        (a) => /^-[^-]*o/.test(a) || isLongOpt(a, '--remote') || isLongOpt(a, '--exec'),
      );
    case 'merge-tree':
      return true; // writes objects at most (--write-tree), never a ref or the work tree
    case 'worktree': {
      // Each -f / --force counts: a second one also removes a LOCKED worktree.
      const forces = flags.reduce(
        (n, a) =>
          n + (isLongOpt(a, '--force') ? 1 : /^-[a-zA-Z]+$/.test(a) ? a.split('f').length - 1 : 0),
        0,
      );
      if (['list', 'prune', 'repair'].includes(args[0])) return true;
      // remove --force: the documented cleanup of a worktree with changes (review-pr), never twice.
      if (args[0] === 'remove') return forces <= 1;
      const force = forces > 0;
      // add -B resets an existing branch (the workflow only uses -b / --detach).
      if (args[0] === 'add' && flags.some((a) => /^--?[a-zA-Z]*B/.test(a))) return false;
      // add -b <name>: the new branch must not land on main.
      const b = args.findIndex((a) => a === '-b');
      if (args[0] === 'add' && b > 0 && unsafeRefDestination(args[b + 1] ?? '')) return false;
      return (args[0] === 'add' || args[0] === 'remove') && !force;
    }
    case 'pull':
      return (
        !!ctx &&
        flags.includes('--ff-only') &&
        flags.every((a) => a === '--ff-only' || a === '--prune' || QUIET_OR_VERBOSE.has(a)) &&
        (pos.length === 0 ||
          (pos[0] === 'origin' && (pos.length === 1 || (pos.length === 2 && pos[1] === MAIN)))) &&
        ctx.branch() === MAIN
      );
    case 'merge':
      return (
        !!ctx &&
        flags.includes('--ff-only') &&
        flags.every((a) => a === '--ff-only' || QUIET_OR_VERBOSE.has(a)) &&
        pos.length === 1 &&
        pos[0] === `origin/${MAIN}` &&
        ctx.branch() === MAIN
      );
    case 'checkout':
    case 'switch':
      return !!ctx && args.length === 1 && args[0] === MAIN && ctx.clean();
    case 'reset': {
      // Unstage only: `git reset [-q] [HEAD] [-- <paths>]`. No mode flag, no other commit-ish.
      const dd = args.indexOf('--');
      const before = (dd < 0 ? args : args.slice(0, dd)).filter(
        (a) => a !== '-q' && a !== '--quiet',
      );
      return before.length === 0 || (before.length === 1 && before[0] === 'HEAD');
    }
    default:
      return false; // unknown subcommands and aliases included
  }
}

// ─── Probes ───────────────────────────────────────────────────────────────────────────────────────

const git = (dir, ...args) =>
  execFileSync('git', ['-C', dir, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    timeout: 3000,
  }).trim();

/** { gitDir, common } realpaths for `dir`, or null when it isn't in a git repository. */
const gitDirsCache = new Map();
function gitDirs(dir) {
  if (!gitDirsCache.has(dir)) gitDirsCache.set(dir, readGitDirs(dir));
  return gitDirsCache.get(dir);
}
function readGitDirs(dir) {
  try {
    const [gitDir, common] = git(
      dir,
      'rev-parse',
      '--path-format=absolute',
      '--git-dir',
      '--git-common-dir',
    ).split('\n');
    return { gitDir: realpathSync(gitDir), common: realpathSync(common) };
  } catch {
    return null; // not a repo (or unreadable): not ours to guard
  }
}

/** True when `dir` is THIS project's primary checkout (not a linked worktree, not another repo). */
export function isProjectMainCheckout(dir, projectDir) {
  const d = gitDirs(dir);
  if (!d || d.gitDir !== d.common) return false;
  const project = projectDir ? gitDirs(projectDir) : null;
  return !project || project.common === d.common;
}

function denyReason(inv) {
  const what = {
    gh: '`gh pr checkout`',
    shell:
      'A command fed to a shell from a pipe, xargs or <(…) (unreadable, so treated as unknown)',
    dynamic: 'A command whose name comes from a variable or substitution (unreadable)',
    git: inv.execConfig
      ? `\`git ${inv.sub}\` with config it can't vet (a \`-c\` key off the display-only allowlist, or GIT_CONFIG_*/GIT_PAGER/GIT_SSH… in the env)`
      : `\`git ${inv.sub}\``,
  }[inv.kind];
  const where = inv.unsure
    ? `possibly in the MAIN checkout (the directory can't be resolved from the command: use an absolute path, no ~ or $VAR, no GIT_DIR/--git-dir)`
    : `in the MAIN checkout (${inv.dir})`;
  return (
    `${what} ${where} is blocked: it stays on \`main\` ` +
    `(AGENTS.md → "Git & branch workflow"). Other sessions read it, and project skills load from it. ` +
    `Allowed there: read-only git; \`git worktree list|add|remove|prune|repair\` (no --force); ` +
    `\`git branch -d|-D <branch>\` (not main); \`git reset [HEAD] [-- <paths>]\` (unstage only); ` +
    `\`git pull --ff-only [--prune] origin main\` and \`git merge --ff-only origin/main\` on main; ` +
    `\`git checkout main\` / \`git switch main\` with a clean tree. ` +
    `Do this in a worktree: git fetch origin && git worktree add .claude/worktrees/<slug> -b <type>/<id>-<slug> origin/main ` +
    `(or ~/workspace/tmp<n>/mat-plan for a parallel lane you will open in an editor). ` +
    `If a person explicitly asked for it here, prefix the command with ${ESCAPE}.`
  );
}

const INIT_VALUE_OPTS = new Set([
  '-b',
  '--initial-branch',
  '--template',
  '--object-format',
  '--ref-format',
]);
const INIT_FLAGS =
  /^(-q|--quiet|--bare|--shared(=.*)?|(--initial-branch|--template|--object-format|--ref-format)=.*)$/;

/**
 * `git init [<options>] <directory>` makes a new repository at <directory>, wherever it is run from.
 * True when <directory> resolves outside the main checkout and nothing redirects git there: no
 * GIT_DIR / GIT_WORK_TREE / --git-dir (a scratch `git init` under an inherited GIT_DIR re-initialised
 * this repository: docs/lessons.md), no --separate-git-dir, no -c key off the allowlist, and only
 * options read whole (an abbreviation could hide `--separate-git-dir`).
 */
export function initsElsewhere(inv, projectDir) {
  if (inv.kind !== 'git' || inv.sub !== 'init' || inv.gitEnv || inv.execConfig) return false;
  const dirs = [];
  for (let k = 0; k < inv.args.length; k++) {
    const a = inv.args[k];
    if (a === '--') dirs.push(...inv.args.slice(k + 1));
    if (a === '--') break;
    if (!a.startsWith('-')) dirs.push(a);
    else if (INIT_VALUE_OPTS.has(a)) k++;
    else if (!INIT_FLAGS.test(a)) return false;
  }
  const [target] = dirs;
  if (dirs.length !== 1 || /[~$]/.test(target) || (inv.unsure && !isAbsolute(target))) return false;
  // init creates <directory>: judge the nearest part of it that exists.
  let dir = judgedDir(resolve(inv.dir, target));
  while (!existsSync(dir) && dirname(dir) !== dir) dir = dirname(dir);
  return !isProjectMainCheckout(dir, projectDir);
}

/** The reason to deny `command` run from `cwd`, or null to allow. */
export function check(command, cwd, projectDir) {
  for (const inv of invocations(command, cwd)) {
    if (inv.escape || initsElsewhere(inv, projectDir)) continue;
    if (inv.kind === 'gh' && !inv.checkout) continue; // recorded for guard-verifiers.mjs only
    let ctx = null;
    if (!inv.unsure) {
      const dir = judgedDir(inv.dir);
      if (!isProjectMainCheckout(dir, projectDir)) continue;
      let branch, clean;
      ctx = {
        branch: () => (branch ??= git(dir, 'branch', '--show-current')),
        clean: () => (clean ??= git(dir, 'status', '--porcelain') === ''),
      };
    }
    if (inv.kind !== 'git' || inv.execConfig || !allowedInMain(inv.sub, inv.args, ctx))
      return denyReason(inv);
  }
  return null;
}

const readStdin = () =>
  new Promise((ok) => {
    let s = '';
    process.stdin.on('data', (d) => (s += d));
    process.stdin.on('end', () => ok(s));
  });

async function main() {
  const input = JSON.parse((await readStdin()) || '{}');
  const command = input?.tool_input?.command;
  // Cheap pre-filter, on the text with quotes and backslashes dropped (`g''it` is git); `sh\b`
  // keeps a pipe into a bare shell in view.
  if (typeof command !== 'string' || !/git|\bgh\b|sh\b/.test(command.replace(/['"\\]/g, '')))
    return;
  const cwd = typeof input.cwd === 'string' ? input.cwd : process.cwd();
  const reason = check(command, cwd, process.env.CLAUDE_PROJECT_DIR);
  if (!reason) return;
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: reason,
      },
    }),
  );
}

function isEntryPoint() {
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    return false; // imported (tests), or argv[1] unreadable
  }
}

// Under CI the hook is a no-op with no output: a CI model job may load project settings.
if (isEntryPoint() && !process.env.CI && !process.env.GITHUB_ACTIONS)
  main().catch(() => {
    /* fail open: a guard that errors must not block every git command */
  });
