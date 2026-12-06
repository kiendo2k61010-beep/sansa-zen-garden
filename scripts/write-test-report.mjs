import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const read = (path) => readFile(path, 'utf8').then((value) => value.replace(/^\uFEFF/, ''));
const [unitJson, tap, browserJson, report] = await Promise.all([
  read('artifacts/unit-results.json'),
  read('artifacts/unit-tests.tap'),
  read('artifacts/browser-results.json'),
  read('TEST_REPORT.md'),
]);
const unit = JSON.parse(unitJson),
  browser = JSON.parse(browserJson);

// verify-unit.mjs enumerates every tests/*.test.ts file and captures the same run as TAP and JSON.
assert.ok(
  Number.isInteger(unit.tests) &&
    unit.tests > 0 &&
    unit.exitCode === 0 &&
    unit.tests === unit.passed &&
    unit.failed === 0 &&
    unit.skipped === 0,
  'Run node scripts/verify-unit.mjs and resolve every failure or skip.',
);
const metric = (key) => Number(tap.match(new RegExp('^# ' + key + ' (\\d+(?:\\.\\d+)?)\\s*$', 'm'))?.[1]);
assert.ok(
  metric('tests') === unit.tests &&
    metric('pass') === unit.passed &&
    ['cancelled', 'fail', 'todo', 'skipped'].every((key) => metric(key) === 0),
  'The TAP log and the unit-test summary must describe the same complete passing run.',
);

const stats = browser.stats;
assert.ok(
  stats &&
    Number.isInteger(stats.expected) &&
    stats.expected > 0 &&
    stats.unexpected === 0 &&
    stats.skipped === 0 &&
    stats.flaky === 0 &&
    browser.errors?.length === 0,
  'Run the full Playwright suite and resolve every failure, skip or flaky test.',
);

function cases(suites) {
  return suites.flatMap((suite) => [
    ...(suite.specs ?? []).flatMap((spec) =>
      spec.tests.map((test) => ({
        key: JSON.stringify([spec.id, test.projectId, spec.file, spec.title]),
        test,
      })),
    ),
    ...cases(suite.suites ?? []),
  ]);
}
const observed = cases(browser.suites);
assert.equal(observed.length, stats.expected, 'The browser result count differs from its test inventory.');
assert.ok(
  observed.every(
    ({ test }) =>
      test.expectedStatus === 'passed' &&
      test.status === 'expected' &&
      test.results?.length > 0 &&
      test.results.every((run) => run.status === 'passed' && !run.errors?.length),
  ),
  'Every recorded browser case must have a successful execution.',
);

// Discovery reads Playwright's actual projects and parameterized cases. A passing filtered
// run (including --grep or a shard) must never be described as the full browser suite.
const env = { ...process.env };
for (const key of [
  'PLAYWRIGHT_JSON_OUTPUT_FILE',
  'PLAYWRIGHT_JSON_OUTPUT_DIR',
  'PLAYWRIGHT_JSON_OUTPUT_NAME',
])
  delete env[key];
const inventory = JSON.parse(
  execFileSync(
    process.execPath,
    ['node_modules/playwright/cli.js', 'test', '--list', '--forbid-only', '--reporter=json'],
    { env, encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024 },
  ),
);
assert.deepEqual(
  observed.map(({ key }) => key).sort(),
  cases(inventory.suites)
    .map(({ key }) => key)
    .sort(),
  'Playwright evidence covers only part of the current suite.',
);

const unitTime = Date.parse(unit.verifiedAt),
  browserStart = Date.parse(stats.startTime);
assert.ok(
  Number.isFinite(unitTime) &&
    Number.isFinite(browserStart) &&
    stats.duration > 0 &&
    Number.isFinite(metric('duration_ms')),
  'The evidence must include its run time.',
);
async function newest(paths) {
  const times = await Promise.all(
    paths.map(async (path) => {
      const entry = await stat(path);
      if (!entry.isDirectory()) return entry.mtimeMs;
      return newest((await readdir(path)).map((name) => join(path, name)));
    }),
  );
  return Math.max(0, ...times);
}
const unitFiles = (await readdir('tests'))
  .filter((name) => name.endsWith('.test.ts'))
  .map((name) => join('tests', name));
const appTime = await newest([
  'src',
  'shared',
  'server',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
]);
assert.ok(
  Math.max(appTime, await newest(unitFiles)) <= unitTime,
  'Unit evidence predates the current source. Run node scripts/verify-unit.mjs again.',
);
assert.ok(
  Math.max(
    appTime,
    await newest(['tests/browser', 'public', 'index.html', 'playwright.config.ts', 'vite.config.ts']),
  ) <= browserStart,
  'Browser evidence predates the current application. Run the full Playwright suite again.',
);

const begin = '<!-- verification-results:start -->',
  end = '<!-- verification-results:end -->';
const newline = report.includes('\r\n') ? '\r\n' : '\n';
const section = [
  begin,
  '## Automated verification',
  '',
  '| Suite | Passed | Duration | Run time (UTC) |',
  '| --- | ---: | ---: | --- |',
  `| Node unit and integration | ${unit.passed}/${unit.tests} | ${(metric('duration_ms') / 1000).toFixed(1)} s | ${new Date(unitTime).toISOString()} (finished) |`,
  `| Playwright | ${observed.length}/${observed.length} | ${(stats.duration / 1000).toFixed(1)} s | ${new Date(browserStart).toISOString()} (started) |`,
  '',
  end,
].join(newline);
const start = report.indexOf(begin),
  finish = report.indexOf(end);
assert.ok(
  (start === -1 && finish === -1) ||
    (start >= 0 &&
      finish > start &&
      start === report.lastIndexOf(begin) &&
      finish === report.lastIndexOf(end)),
  'TEST_REPORT.md has incomplete or duplicate verification section markers.',
);
const next =
  start < 0
    ? report + (report.endsWith(newline) ? newline : newline + newline) + section + newline
    : report.slice(0, start) + section + report.slice(finish + end.length);
if (next !== report) {
  const temp = 'TEST_REPORT.md.' + randomUUID() + '.tmp';
  try {
    await writeFile(temp, next, { flag: 'wx' });
    await rename(temp, 'TEST_REPORT.md');
  } finally {
    await rm(temp, { force: true });
  }
}
console.log(`Verified ${unit.tests} Node tests and ${observed.length} Playwright cases in TEST_REPORT.md.`);
