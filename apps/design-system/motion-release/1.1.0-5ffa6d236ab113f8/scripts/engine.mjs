import {spawnSync} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const runtime = process.env.ROTA_MOTION_RUNTIME;
const [engine, source, idOrOutput, remotionOutput, ...options] = process.argv.slice(2);

function cli(workspace, pkg, bin, args) {
  const manifest = resolve(runtime || workspace, 'node_modules', pkg, 'package.json');
  const metadata = JSON.parse(readFileSync(manifest, 'utf8'));
  const entry = resolve(dirname(manifest), typeof metadata.bin === 'string' ? metadata.bin : metadata.bin[bin]);
  const result = spawnSync(process.execPath, [entry, ...args], {
    cwd: workspace,
    stdio: 'inherit',
    env: {...process.env, DO_NOT_TRACK: '1'},
  });
  if (result.error) throw result.error;
  return result.status ?? 2;
}

try {
  if (!source || !idOrOutput) throw Error('Uso: engine.mjs hyperframes PASTA SAIDA | remotion ENTRADA ID SAIDA');
  if (engine === 'hyperframes') {
    const output = resolve(idOrOutput);
    if (existsSync(output)) throw Error('A saída já existe.');
    const args = [resolve(source)];
    process.exitCode = cli(root, 'hyperframes', 'hyperframes', ['lint', ...args]) ||
      cli(root, 'hyperframes', 'hyperframes', ['render', ...args, '--output', output, ...process.argv.slice(5)]);
  } else if (engine === 'remotion' && remotionOutput) {
    const output = resolve(remotionOutput);
    if (existsSync(output)) throw Error('A saída já existe.');
    process.exitCode = cli(resolve(root, 'engines/remotion'), '@remotion/cli', 'remotion',
      ['render', resolve(source), idOrOutput, output, ...options]);
  } else {
    throw Error('Motor ou parâmetros inválidos.');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
