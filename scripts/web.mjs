// Sammelt die gebauten Web-Apps in web/. Der Nido Server liefert sie aus, wenn NIDO_WEB auf diesen Ordner zeigt.
import { cpSync, rmSync } from 'node:fs';

const apps = { dashboard: 'Nido', control: 'Control', photos: 'Photos', files: 'Files', media: 'Media' };
rmSync('web', { recursive: true, force: true });
for (const [name, dir] of Object.entries(apps)) cpSync(`apps/${dir}/dist`, `web/${name}`, { recursive: true });
console.log('Fertig: web/');
