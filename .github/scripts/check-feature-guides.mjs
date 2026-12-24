#!/usr/bin/env node
/**
 * Feature-guide freshness guard.
 *
 * Each guide in `docs/features/` declares the files it OWNS. If a PR touches an owned file without
 * touching its guide, this fails — so the guide cannot silently drift from the code it describes.
 *
 * WHY A GATE AND NOT A CONVENTION: this repo has the scars. AGENTS.md listed five required CI checks
 * for months that did not exist (docs/tech-debt.md, audited 2026-09-23), and the session handoff that
 * prompted these guides opens by noting "a committed handoff goes stale, which is the exact failure
 * this session spent its time correcting." A guide nobody is forced to update is a guide that lies,
 * and a guide that lies is worse than none — it gets TRUSTED instead of researched.
 *
 * Usage:
 *   node .github/scripts/check-feature-guides.mjs [baseRef]   # default: a stacked PR's base, else origin/main
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { defaultBase } from './default-base.mjs';
import { readLanes } from './read-lanes.mjs';

const GUIDE_DIR = 'docs/features';
const SKIP_LABEL = 'docs-skip-feature-map';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

/**
 * Hand-parsed rather than a YAML dependency: the frontmatter shape is fixed and tiny, and adding a
 * parser dep to a guard that runs on every PR is a supply-chain cost for no benefit.
 */
function parseGuide(path) {
  const text = readFileSync(path, 'utf8');
  const m = /^---\n([\s\S]*?)\n---/.exec(text);
  if (!m) return null;
  const owns = [];
  let inOwns = false;
  let feature = null;
  for (const line of m[1].split('\n')) {
    if (/^feature:/.test(line)) feature = line.replace(/^feature:\s*/, '').trim();
    if (/^owns:/.test(line)) {
      inOwns = true;
      continue;
    }
    if (inOwns) {
      // 🔴 A COMMENT INSIDE `owns:` MUST NOT END THE BLOCK. The original `else if` treated every
      // non-item, non-blank line as the end of the list, so the first `# …` note silently truncated
      // it: `write-path.md` DECLARED thirteen entries and this parser READ three, leaving ten
      // unguarded by both rot checks — `mutation-entry.ts`, `mutating-actions.ts`,
      // `packages/db/src/writers/`, `scope.ts`, `seed.ts` and five more. The guard printed OK
      // throughout, which is the worst failure mode a guard has: the rule was not wrong, it was not
      // being applied, and it said nothing.
      // ⚠️ Both comment forms are real. The WHOLE-LINE form is what `write-path.md` uses (four of
      // them). The TRAILING form is what `docs/features/README.md`'s Format section documents —
      // `- packages/db/src/writers/ # a trailing slash owns everything beneath` — and the old parser
      // took the comment as part of the path, so rot check #1 would have failed on the comment text
      // had anyone written the documented syntax.
      const trimmed = line.trim();
      if (trimmed.startsWith('#')) continue;
      const item = /^\s+-\s+(.+?)\s*$/.exec(line);
      if (item) {
        const entry = item[1].replace(/\s+#.*$/, '').trim();
        if (entry) owns.push(entry);
      } else if (trimmed !== '') inOwns = false;
    }
  }
  return { path, feature: feature ?? path, owns };
}

/**
 * Entries are an exact path, or a directory prefix ending in `/`. No globs: `[profileId]` in this
 * repo's route paths makes glob escaping a footgun, and prefixes cover every real case.
 *
 * The guides a changed file owes (DX-14 item 9; docs/plans/dx-14-9-most-specific-owner.md): every
 * guide with an EXACT entry for it, plus the guide(s) whose matching DIRECTORY entry is the longest.
 * A narrower directory displaces a broader one, so a lane guide owning `writers/program/` relieves
 * `write-path.md`'s `writers/` for the files under it. An exact entry only ever adds a guide: a file
 * listed in two guides owes both, as `writers/hide.ts` does. A tie (one directory in two guides) owes
 * both. _(The directory-only form is the maintainer's call, 2026-11-14.)_
 */
function owingGuides(file, guides) {
  const exact = new Set();
  let longest = -1;
  let byDir = new Set();
  for (const g of guides) {
    for (const e of g.owns) {
      if (!e.endsWith('/')) {
        if (file === e) exact.add(g);
      } else if (file.startsWith(e)) {
        if (e.length > longest) {
          longest = e.length;
          byDir = new Set();
        }
        if (e.length === longest) byDir.add(g);
      }
    }
  }
  return new Set([...exact, ...byDir]);
}

// ── Lanes (DX-14 item 8; .claude/skills/write-spec/SKILL.md → Lanes) ────────────────────────────────
// A milestone or spec declares the lanes that run CONCURRENTLY as flat `lane-<name>:` frontmatter
// lists, in the same entry syntax as `owns:`. Two lanes of one document, or of the two documents
// CONCURRENT_SPECS names, must not collide on a path,
// nor reach one feature guide: guides:check forces a PR touching an owned file to edit its guide, so
// two lanes under one guide still serialise. That is parallel-work.md gate 1, made mechanical.
// Whole-tree, not diff-based, so it runs before the "no changed files" exit below.
const LANE_DOC_DIRS = ['docs/milestones', 'docs/specs'];
/**
 * Beta 1's two gate specs, whose lanes run beside each other, so they are compared with each other as
 * well as inside each (docs/plans/beta1-g2-f0-contract.md, PR 3). Any other document's lanes run at
 * another time and stay apart. `apps/web/test/lane-imports.test.ts` pins that it reads this same list.
 * To move a spec or end its lanes, take it off both lists in a PR of its own first: `verifiers` runs
 * `main`'s copy of this file, which refuses a tree where one of the specs it names has gone.
 */
const CONCURRENT_SPECS = [
  'docs/specs/beta-1-g1-first-invited-family.md',
  'docs/specs/beta-1-g2-three-to-five-groups.md',
];
/** Two normalised paths collide when equal or when one is a path-SEGMENT prefix of the other:
 *  `src/a` and `src/a/b.ts` collide, `src/a` and `src/ab.ts` don't. */
const segmentsCollide = (a, b) => a === b || b.startsWith(`${a}/`) || a.startsWith(`${b}/`);

/** The guides a lane entry reaches: it collides with one of the guide's `owns:` entries, or it IS
 *  the guide (how a lane that will ADD files names the guide it will edit). */
function guidesReached(entry, guides) {
  // The same rule as owingGuides, for a lane entry (a file or a directory, trailing `/` dropped):
  // a guide named by path; an exact entry at or under it; a directory entry inside it; and, of the
  // directory entries COVERING it, only the longest. So a lane under its own lane guide no longer
  // reaches the broad guide above both.
  const reached = new Set(guides.filter((g) => g.path === entry));
  let longest = -1;
  let covering = new Set();
  for (const g of guides) {
    for (const o of g.owns) {
      const e = o.replace(/\/$/, '');
      const under = e === entry || e.startsWith(`${entry}/`);
      if (!o.endsWith('/')) {
        if (under) reached.add(g);
      } else if (e !== entry && e.startsWith(`${entry}/`)) {
        reached.add(g);
      } else if (e === entry || entry.startsWith(`${e}/`)) {
        if (e.length > longest) {
          longest = e.length;
          covering = new Set();
        }
        if (e.length === longest) covering.add(g);
      }
    }
  }
  return [...new Set([...reached, ...covering])];
}

/** How two lanes, each `[name, entries]`, collide: on a path, or on a guide both reach. */
function laneCollisions(where, [an, ae], [bn, be], guides) {
  const found = [];
  for (const a of ae) {
    for (const b of be) {
      if (segmentsCollide(a, b)) found.push(`${where}: ${an} '${a}' and ${bn} '${b}' overlap`);
    }
  }
  const reachedBy = (entries) =>
    new Map(entries.flatMap((e) => guidesReached(e, guides).map((g) => [g.path, e])));
  const ag = reachedBy(ae);
  for (const [guide, b] of reachedBy(be)) {
    if (ag.has(guide))
      found.push(`${where}: ${an} '${ag.get(guide)}' and ${bn} '${b}' both reach ${guide}`);
  }
  return found;
}

function checkLanes(guides) {
  const docs = LANE_DOC_DIRS.filter((d) => existsSync(d))
    .flatMap((d) =>
      readdirSync(d)
        .filter((f) => f.endsWith('.md'))
        .map((f) => join(d, f)),
    )
    .map(readLanes)
    .filter(Boolean);
  const errors = docs.flatMap((d) => d.errors);
  // One home per milestone: a milestone and a spec of the same name can't both declare lanes.
  const byName = new Map();
  for (const d of docs) {
    const name = d.path.split('/').pop();
    if (byName.has(name))
      errors.push(`${byName.get(name)} and ${d.path} both declare lanes; keep one`);
    else byName.set(name, d.path);
  }
  // The gate specs are found by path, so a rename, or a list that lost its lanes, would drop the
  // comparison and say nothing. One without the other is refused; neither is a tree without Beta 1.
  const concurrent = docs.filter((d) => CONCURRENT_SPECS.includes(d.path));
  if (concurrent.length > 0) {
    for (const path of CONCURRENT_SPECS) {
      if (!concurrent.some((d) => d.path === path))
        errors.push(
          `${path} is missing or declares no lanes. If it moved or its lanes ended, change ` +
            'CONCURRENT_SPECS in this script and SPECS in apps/web/test/lane-imports.test.ts',
        );
    }
  }
  const declaredIn = new Map();
  for (const { path, lanes } of concurrent) {
    for (const lane of lanes.keys()) {
      if (declaredIn.has(lane))
        errors.push(`${declaredIn.get(lane)} and ${path} both declare ${lane}; keep one`);
      else declaredIn.set(lane, path);
    }
  }
  if (errors.length > 0) {
    console.error('\nLanes guard: malformed lanes (exit 2):\n');
    for (const e of errors) console.error(`  • ${e}`);
    console.error('\nFormat: .claude/skills/write-spec/SKILL.md → Lanes.\n');
    process.exit(2);
  }
  const collisions = [];
  for (const { path, lanes } of docs) {
    const list = [...lanes];
    list.forEach((a, i) => {
      for (const b of list.slice(i + 1)) collisions.push(...laneCollisions(path, a, b, guides));
    });
  }
  concurrent.forEach((x, i) => {
    for (const y of concurrent.slice(i + 1)) {
      const where = `${x.path} and ${y.path}`;
      for (const a of x.lanes)
        for (const b of y.lanes) collisions.push(...laneCollisions(where, a, b, guides));
    }
  });
  if (collisions.length > 0) {
    console.error('\nLanes guard failed: two lanes that run at the same time would serialise.\n');
    for (const c of collisions) console.error(`  • ${c}`);
    console.error(
      '\nSplit the path or the guide, or give it to integration (which is not a declared lane):\n' +
        'docs/parallel-work.md → Gate 1.\n',
    );
    process.exit(1);
  }
  const lanes = docs.reduce((n, d) => n + d.lanes.size, 0);
  console.log(`Lanes OK — ${lanes} lane(s) in ${docs.length} document(s).`);
}

const guides = readdirSync(GUIDE_DIR)
  .filter((f) => f.endsWith('.md') && f !== 'README.md')
  .map((f) => parseGuide(join(GUIDE_DIR, f)))
  .filter(Boolean);

checkLanes(guides);

const base = defaultBase(process.argv[2]);
let mergeBase;
try {
  mergeBase = git('merge-base', base, 'HEAD');
} catch {
  console.error(`Could not resolve a merge base with '${base}'. Pass one explicitly.`);
  process.exit(2);
}

// Committed changes PLUS the working tree (staged + unstaged + untracked). Without the second half
// a local run before committing reports "no changed files" and is useless — which is exactly when you
// want the answer. CI has everything committed, so the extra sources are empty there.
const changed = [
  ...new Set([
    ...git('diff', '--name-only', '--no-renames', `${mergeBase}...HEAD`).split('\n'),
    ...git('diff', '--name-only', '--no-renames', 'HEAD').split('\n'),
    ...git('ls-files', '--others', '--exclude-standard').split('\n'),
  ]),
].filter(Boolean);

if (changed.length === 0) {
  console.log('Feature-guide guard OK — no changed files.');
  process.exit(0);
}

const problems = [];

for (const guide of guides) {
  // Rot check #1: the map must point at files that exist. A rename or delete that skips the guide
  // leaves an entry pointing nowhere, and the guard would then silently stop covering that file.
  for (const entry of guide.owns) {
    const target = entry.endsWith('/') ? entry.slice(0, -1) : entry;
    if (!entry.endsWith('/') && existsSync(target) && statSync(target).isDirectory()) {
      // A directory written without its `/` is read as an exact FILE entry, so it owns nothing.
      problems.push(
        `${guide.path} lists the directory '${entry}' without a trailing '/', so it owns nothing. Write '${entry}/'.`,
      );
    }
    if (!existsSync(target)) {
      problems.push(
        `${guide.path} claims to own '${entry}', which does not exist.\n` +
          `    A rename or delete must update the guide's \`owns:\` list in the same PR.`,
      );
    }
  }

  // Rot check #2: touching owned code without touching the guide.
  // Owed by the most specific owner (owingGuides), not by every guide whose prefix matches.
  const touched = changed.filter((f) => owingGuides(f, guides).has(guide));
  if (touched.length > 0 && !changed.includes(guide.path)) {
    problems.push(
      `${guide.path} (${guide.feature}) was not updated, but this PR changes files it documents:\n` +
        touched.map((f) => `      ${f}`).join('\n'),
    );
  }
}

if (problems.length === 0) {
  console.log(`Feature-guide guard OK — ${guides.length} guide(s) consistent with the diff.`);
  process.exit(0);
}

console.error('\nFeature-guide guard failed:\n');
for (const p of problems) console.error(`  • ${p}\n`);
console.error(`These guides exist so the NEXT change to this feature costs one read instead of an
afternoon of research. That only works if they are true, so touching the code and
the guide is one action, not two.

  1. Open the guide and make it describe what you just changed — the diagram and
     the invariants, not just a changelog line.
  2. If a file moved, update the \`owns:\` list.
  3. If this change genuinely does not affect the guide (a typo, a comment), add
     the \`${SKIP_LABEL}\` label to the PR. Use it sparingly — it is visible on the
     PR, which is the point.

Convention: ${GUIDE_DIR}/README.md\n`);
process.exit(1);
