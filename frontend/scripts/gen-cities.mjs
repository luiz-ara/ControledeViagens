import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rawText = fs
  .readFileSync(path.join(__dirname, 'municipios-raw.json'), 'utf8')
  .replace(/^\uFEFF/, '');
const raw = JSON.parse(rawText);

const ufs = {
  11: 'RO', 12: 'AC', 13: 'AM', 14: 'RR', 15: 'PA', 16: 'AP', 17: 'TO',
  21: 'MA', 22: 'PI', 23: 'CE', 24: 'RN', 25: 'PB', 26: 'PE', 27: 'AL',
  28: 'SE', 29: 'BA', 31: 'MG', 32: 'ES', 33: 'RJ', 35: 'SP', 41: 'PR',
  42: 'SC', 43: 'RS', 50: 'MS', 51: 'MT', 52: 'GO', 53: 'DF',
};

const cities = raw
  .map((m) => `${m.nome} - ${ufs[m.codigo_uf] || 'BR'}`)
  .sort((a, b) => a.localeCompare(b, 'pt-BR'));

const out = `/** Municípios brasileiros (IBGE) — ${cities.length} cidades */
export const CITY_SEPARATOR = ' | ';

export const BRAZILIAN_CITIES: readonly string[] = ${JSON.stringify(cities)} as const;

export function parseCities(value: string): string[] {
  if (!value?.trim()) return [];
  return value.split(CITY_SEPARATOR).map((s) => s.trim()).filter(Boolean);
}

export function joinCities(cities: string[]): string {
  return cities.filter(Boolean).join(CITY_SEPARATOR);
}
`;

fs.writeFileSync(path.join(__dirname, '../src/data/brazilianCities.ts'), out);
console.log('Generated', cities.length, 'cities');
