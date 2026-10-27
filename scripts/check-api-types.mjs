import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const generatedDir = resolve(root, 'src/shared/api/generated');

async function listFiles(directory, subdirectory = '') {
  const files = [];
  for (const entry of await readdir(join(directory, subdirectory), {
    withFileTypes: true,
  })) {
    const relativePath = join(subdirectory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listFiles(directory, relativePath)));
    } else if (entry.isFile()) {
      files.push(relativePath);
    }
  }
  return files.sort();
}

const outputDir = await mkdtemp(join(tmpdir(), 'flcapital-api-types-'));
try {
  const result = spawnSync(
    process.execPath,
    [
      resolve(root, 'node_modules/@hey-api/openapi-ts/bin/run.js'),
      '-i',
      resolve(root, 'api/openapi.json'),
      '-o',
      outputDir,
      '-p',
      '@hey-api/typescript',
    ],
    { cwd: root, stdio: 'inherit' },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`API type generation failed with status ${result.status}`);
  }

  const expectedFiles = await listFiles(outputDir);
  const committedFiles = await listFiles(generatedDir);
  if (JSON.stringify(expectedFiles) !== JSON.stringify(committedFiles)) {
    throw new Error('Generated API file list is stale. Run npm run api:types.');
  }
  for (const filename of expectedFiles) {
    const [expected, committed] = await Promise.all([
      readFile(join(outputDir, filename)),
      readFile(join(generatedDir, filename)),
    ]);
    if (!expected.equals(committed)) {
      throw new Error(
        `Generated API file ${filename} is stale. Run npm run api:types.`,
      );
    }
  }
  process.stdout.write('Generated API types match api/openapi.json.\n');
} finally {
  await rm(outputDir, { recursive: true, force: true });
}
