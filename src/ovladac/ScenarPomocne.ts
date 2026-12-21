import { api } from '../api';
import type { KrokScenare, Scenar, Stav, Stul } from '../types';
import type { Ctx } from './Komponenty';
import { haptika } from './Komponenty';
import { pridatSerazene, vytvoritPolozky } from './nepratele';

export const ATMOSFERY_POPISKY: Record<string, string> = {
  nic: 'bez atmosféry',
  snih: 'sníh',
  vanice: 'vánice',
  dest: 'déšť',
  bourka: 'bouřka',
  jiskry: 'jiskry',
  mlha: 'mlha',
  magie: 'magie',
  popel: 'popel',
};
export const NADECHY_POPISKY: Record<string, string> = { nic: 'bez nádechu', krev: 'krev', mraz: 'mráz', jed: 'jed', zlato: 'zlato', noc: 'noc' };

export function noveId(): string {
  try {
    return crypto.randomUUID();
  } catch { // crypto.randomUUID není všude dostupné, stačí náhradní ID
    return `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  }
}

export function novyKrok(nazev = ''): KrokScenare {
  return { id: noveId(), nazev, poznamka: '', stav: {}, npc: null, handout: null, cutscena: null, zahada: null, sadaNepratel: null, minuty: null };
}

export function kopieKroku(k: KrokScenare): KrokScenare {
  return { ...JSON.parse(JSON.stringify(k)), id: noveId(), nazev: k.nazev ? `${k.nazev} (kopie)` : '' };
}

export function celkoveMinuty(kroky: KrokScenare[]): number {
  return kroky.reduce((a, k) => a + (k.minuty ?? 0), 0);
}

export function formatMinut(m: number): string {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const z = m % 60;
  return z ? `${h} h ${z} min` : `${h} h`;
}

export function serazene(scenare: Scenar[]): Scenar[] {
  return [...scenare].sort((a, b) => a.poradi - b.poradi || a.id - b.id);
}

export function zkratitUrl(u: string, max = 28): string {
  const s = u.replace(/^https?:\/\/(www\.)?/, '');
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

export interface ChipStavu {
  /** klíče stavu, které chip při odebrání smaže */
  klice: (keyof KrokScenare['stav'])[];
  text: string;
}

/** Stručný lidský souhrn toho, co krok nastaví na TV (pro řádky chipů). */
export function chipyStavu(stav: KrokScenare['stav'], stul: Stul): ChipStavu[] {
  const r: ChipStavu[] = [];
  if (stav.rezim === 'mapa' || stav.mapa != null) {
    const m = stul.mapy.find((x) => x.id === stav.mapa);
    r.push({ klice: ['rezim', 'scena', 'mapa', 'prizpusobeni', 'kenBurns'], text: `🗺 ${m?.nazev ?? 'mapa'}` });
  } else if (stav.scena !== undefined || stav.rezim === 'scena') {
    if (stav.scena == null) r.push({ klice: ['rezim', 'scena', 'mapa', 'prizpusobeni', 'kenBurns'], text: '⬛ černo' });
    else {
      const s = stul.sceny.find((x) => x.id === stav.scena);
      r.push({ klice: ['rezim', 'scena', 'mapa', 'prizpusobeni', 'kenBurns'], text: `🖼 ${s?.nazev ?? 'scéna'}` });
    }
  }
  if (stav.hudba) {
    r.push({ klice: ['hudba'], text: stav.hudba.zdroj ? `🎵 ${zkratitUrl(stav.hudba.zdroj, 22)}` : '🔇 ticho' });
  }
  if (stav.ambience) {
    r.push({ klice: ['ambience'], text: stav.ambience.length ? `🔊 ambience ×${stav.ambience.length}` : '🔇 bez ambience' });
  }
  if (stav.atmosfera !== undefined) {
    r.push({ klice: ['atmosfera', 'intenzita'], text: `🌧 ${ATMOSFERY_POPISKY[stav.atmosfera] ?? stav.atmosfera}` });
  }
  if (stav.tma !== undefined) {
    r.push({ klice: ['tma'], text: `🌑 tma ${Math.round(stav.tma * 100)} %` });
  }
  if (stav.nadech !== undefined) {
    r.push({ klice: ['nadech'], text: `🎨 ${NADECHY_POPISKY[stav.nadech] ?? stav.nadech}` });
  }
  if (stav.text) {
    r.push({ klice: ['text'], text: stav.text.viditelny && stav.text.titulek ? `✎ „${stav.text.titulek.slice(0, 24)}“` : '✎ text skryt' });
  }
  return r;
}

/** Chipy extra prvků (NPC, handout, cut-scéna, past, sada). */
export function chipyExtra(k: KrokScenare, stul: Stul): string[] {
  const r: string[] = [];
  if (k.npc != null) r.push(`🎭 ${stul.npc.find((x) => x.id === k.npc)?.jmeno ?? 'NPC'}`);
  if (k.handout != null) r.push(`📜 ${stul.handouty.find((x) => x.id === k.handout)?.nazev ?? 'handout'}`);
  if (k.cutscena != null) r.push(`🎬 ${stul.cutsceny.find((x) => x.id === k.cutscena)?.nazev ?? 'cut-scéna'}`);
  if (k.zahada != null) r.push(`🧩 ${stul.zahady.find((x) => x.id === k.zahada)?.nazev ?? 'hádanka'}`);
  if (k.sadaNepratel != null) r.push(`⚔ ${stul.sadyNepratel.find((x) => x.id === k.sadaNepratel)?.nazev ?? 'sada nepřátel'}`);
  return r;
}

/** Vezme aktuální stav TV (stejně jako uložení scény). Hudba jen když nějaká hraje, aby krok netišil hudbu omylem. */
export function vzitAktualniStav(stav: Stav): KrokScenare['stav'] {
  const d: KrokScenare['stav'] = {
    rezim: stav.rezim,
    scena: stav.scena,
    mapa: stav.mapa,
    prizpusobeni: stav.prizpusobeni,
    kenBurns: stav.kenBurns,
    atmosfera: stav.atmosfera,
    intenzita: stav.intenzita,
    tma: stav.tma,
    nadech: stav.nadech,
    text: { ...stav.text },
    ambience: stav.ambience.map((v) => ({ ...v })),
  };
  if (stav.hudba.zdroj) d.hudba = { ...stav.hudba, prehravat: true };
  return d;
}

/**
 * Sestaví úplné objekty pro `zmenitStav` (zmenitStav přepisuje celé klíče nejvyšší úrovně):
 * z kroku sloučí stav s aktuálním (text, hudba), zvolí NPC / handout / hádanku a nastaví pozici ve scénáři.
 */
export function sestavitZmenuKroku(stav: Stav, scenarId: number, index: number, krok: KrokScenare, jenPoznamky: boolean): Partial<Stav> {
  const z: Partial<Stav> = { scenar: { id: scenarId, krok: index } };
  if (jenPoznamky) return z;
  const k = krok.stav;
  // režim se vždy odvodí z kroku: krok s mapou ukáže mapu, krok se scénou (nebo černem) scénu
  if (k.rezim !== undefined) z.rezim = k.rezim;
  else if (k.mapa != null) z.rezim = 'mapa';
  else if (k.scena !== undefined) z.rezim = 'scena';
  if (k.scena !== undefined) z.scena = k.scena;
  if (k.mapa !== undefined) z.mapa = k.mapa;
  if (k.prizpusobeni !== undefined) z.prizpusobeni = k.prizpusobeni;
  if (k.kenBurns !== undefined) z.kenBurns = k.kenBurns;
  if (k.atmosfera !== undefined) z.atmosfera = k.atmosfera;
  if (k.intenzita !== undefined) z.intenzita = k.intenzita;
  if (k.tma !== undefined) z.tma = k.tma;
  if (k.nadech !== undefined) z.nadech = k.nadech;
  if (k.ambience !== undefined) z.ambience = k.ambience.map((v) => ({ ...v }));
  if (k.text !== undefined) z.text = { ...stav.text, ...k.text };
  if (k.hudba !== undefined) {
    const stejna = !!k.hudba.zdroj && k.hudba.zdroj === stav.hudba.zdroj && stav.hudba.prehravat;
    if (!stejna) z.hudba = { ...stav.hudba, ...k.hudba };
  }
  // NPC, handout a hádanka patří ke kroku: ukáže se ten z kroku, jinak se předchozí schová (vždy, i když ovladač zrovna vidí starý stav)
  const nechat = !!krok.nechatPredchozi;
  if (krok.npc != null) z.npc = { id: krok.npc, viditelny: true };
  else if (!nechat) z.npc = { ...stav.npc, viditelny: false };
  if (krok.handout != null) z.handout = { id: krok.handout, viditelny: true };
  else if (!nechat) z.handout = { ...stav.handout, viditelny: false };
  if (krok.zahada != null) z.zahada = { id: krok.zahada, viditelna: true };
  else if (!nechat) z.zahada = { ...stav.zahada, viditelna: false };
  return z;
}

/** Spustí krok: změní TV, zapíše deník. */
export function spustitKrok(c: Ctx, scenar: Scenar, index: number, jenPoznamky: boolean) {
  const krok = scenar.kroky[index];
  if (!krok) return;
  haptika(25);
  c.zmenit(sestavitZmenuKroku(c.stav, scenar.id, index, krok, jenPoznamky));
  c.denik(`Scénář „${scenar.nazev}“: krok ${index + 1}/${scenar.kroky.length}${krok.nazev ? ` – ${krok.nazev}` : ''}`);
  if (!jenPoznamky && krok.cutscena != null && krok.cutscenaAuto) void prehratCutscenu(c, krok.cutscena);
}

export async function prehratCutscenu(c: Ctx, id: number) {
  const s = c.stul.cutsceny.find((x) => x.id === id);
  if (!s) return c.chyba('Nepodařilo se spustit cut-scénu: už neexistuje');
  haptika(25);
  try {
    await api.udalost(c.id, { typ: 'cutscena', id });
    c.info(`Cut-scéna: ${s.nazev}`);
  } catch (e) {
    c.chyba('Nepodařilo se spustit cut-scénu', e);
  }
}

/** Sada nepřátel do boje (stejná logika jako v Sadách nepřátel). */
export function sadaDoBoje(c: Ctx, sadaId: number) {
  const s = c.stul.sadyNepratel.find((x) => x.id === sadaId);
  if (!s) return c.chyba('Nepodařilo se přidat sadu: už neexistuje');
  haptika(25);
  const ini = c.stav.iniciativa;
  const pocty: Record<number, number> = {};
  for (const p of s.polozky) pocty[p.nepritelId] = (pocty[p.nepritelId] ?? 0) + p.pocet;
  const nove = vytvoritPolozky(c.stul.nepratele, pocty, ini.polozky.map((p) => p.nazev));
  if (!nove.length) return c.chyba('Nepodařilo se přidat sadu: nepřátelé ze sady už v dobrodružství nejsou');
  c.zmenit({ iniciativa: { ...pridatSerazene(ini, nove), zapnuta: true } });
  c.denik(`Do boje: ${s.nazev} (${nove.map((p) => p.nazev).join(', ')})`, 'boj');
  c.info(`Do boje přidáno: ${nove.length}`);
}
