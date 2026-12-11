// Utilidades compartidas: nombres de jugadores y países.
// El squad file solo guarda los nombres "descargados" (dcplayernames) y los creados (editedplayernames).
// La mayoría de los nombres está en la base principal de FC 25, que eafc-db-kit trae incluida.
import { eaFcFileService } from 'eafc-db-kit';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const CACHE = path.join(os.homedir(), '.cache', 'fc25-plantillas');

export async function cargarNombres(T) {
  const fNombres = path.join(CACHE, 'playernames.json'), fNac = path.join(CACHE, 'nations.json');
  if (!fs.existsSync(fNombres) || !fs.existsSync(fNac)) {
    fs.mkdirSync(CACHE, { recursive: true });
    const t = await eaFcFileService.readTemplate({ version: 'FC 25', tables: ['playernames', 'nations'] });
    const tabs = t.databases.flatMap(d => d.tables);
    fs.writeFileSync(fNombres, JSON.stringify(Object.fromEntries(tabs.find(x => x.name === 'playernames').records.map(r => [r.nameid, r.name]))));
    fs.writeFileSync(fNac, JSON.stringify(tabs.find(x => x.name === 'nations').records.map(r => [r.nationid, r.nationname])));
  }
  const base = JSON.parse(fs.readFileSync(fNombres));
  const dc = new Map(T('dcplayernames').records.map(r => [r.nameid, r.name]));
  return {
    nombre: id => dc.get(id) ?? base[id] ?? '',
    naciones: new Map(JSON.parse(fs.readFileSync(fNac))),
  };
}

export const normalizar = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Códigos de posición de FC 25 (preferredposition1).
export const POS = { GK: 0, SW: 1, RWB: 2, RB: 3, RCB: 4, CB: 5, LCB: 6, LB: 7, LWB: 8, RDM: 9, CDM: 10, LDM: 11, RM: 12, RCM: 13, CM: 14, LCM: 15, LM: 16, RAM: 17, CAM: 18, LAM: 19, RF: 20, CF: 21, LF: 22, RW: 23, RS: 24, ST: 25, LS: 26, LW: 27 };
