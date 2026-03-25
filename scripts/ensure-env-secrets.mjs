import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const envDir = path.join(root, 'src', 'environments');
const target = path.join(envDir, 'environment.secrets.ts');
const example = path.join(envDir, 'environment.secrets.example.ts');

if (!fs.existsSync(target)) {
  fs.copyFileSync(example, target);
}
