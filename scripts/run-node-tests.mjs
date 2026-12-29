// Full Node suite without per-file process isolation.
//
// Every test file used to run in its own Node process, so each one paid the
// full module-graph load again (island.ts alone ~1-2 s); that was most of
// the ~5 min suite wall time. Running files with isolation disabled loads
// modules once. The experimental flag spelling also supports Node 22.12.
// Two sequential shards bound shared state and crashes to half the files
// each at almost the same wall time. `npm run test:isolated` keeps the old per-file isolation
// for hunting order dependence or a crashing file.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

const SHARDS = 2;
const files = readdirSync(new URL('../tests/', import.meta.url))
  .filter(name => name.endsWith('.test.mjs'))
  .sort()
  .map(name => `tests/${name}`);

let failed = false;
for (let shard = 1; shard <= SHARDS; shard++) {
  const result = spawnSync(process.execPath, [
    '--experimental-strip-types', '--test', '--experimental-test-isolation=none',
    `--test-shard=${shard}/${SHARDS}`, ...files,
  ], { stdio: 'inherit' });
  if (result.status !== 0) failed = true;
}
process.exit(failed ? 1 : 0);
