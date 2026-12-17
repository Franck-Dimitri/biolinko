// Les fichiers compilés ne sont plus effacés avant chaque build (sinon le site tombe pendant la mise à jour,
// et les applications déjà ouvertes perdent leurs fichiers). On retire seulement ceux de plus de 30 jours
// que la version actuelle n'utilise pas.
import { readFileSync, readdirSync, statSync, unlinkSync } from 'node:fs';

const dir = 'public/build';
const manifest = readFileSync(`${dir}/manifest.json`, 'utf8');
const limit = Date.now() - 30 * 86400000;
for (const name of readdirSync(`${dir}/assets`)) {
    const file = `${dir}/assets/${name}`;
    if (!manifest.includes(name) && statSync(file).mtimeMs < limit) unlinkSync(file);
}
