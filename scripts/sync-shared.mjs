// Holt packages/ (Typen, Verbindung zum Server, gemeinsame Oberfläche) aus nido-server. Geändert wird nur dort.
import { cpSync, existsSync, rmSync } from 'node:fs';

const from = '../nido-server/packages';
if (!existsSync(from)) throw new Error('nido-server muss neben nido-app-desktop liegen');
for (const p of ['shared', 'ui']) {
  rmSync(`packages/${p}`, { recursive: true, force: true });
  cpSync(`${from}/${p}`, `packages/${p}`, { recursive: true, filter: (f) => !f.includes('node_modules') });
}
console.log('packages/ ist auf dem Stand von nido-server');
