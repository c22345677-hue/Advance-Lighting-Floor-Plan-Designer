// Equipment list (PLAN.md §2.8–2.10): what a project needs, built from the plan.
//
// Per scene, every placed item is counted, plus optional accessory rules (stingers, sandbags,
// stands…). Gear is reused between scenes, so the project quantity is the MOST any one scene
// needs, not the sum. Kits and hand-added lines come on top, once per project. Users can
// override a quantity or mark a line as owned.
import { rigOf } from './rig';
import { fabricById } from '../library/fabrics';
import { libraryItem } from '../library/items';
import { itemFixture, modifierById, standById } from './gear';
import { backdropName, backdropOf, BAR_PAST_CM, isBackdrop } from './backdrops';
import { isGoalPost } from './goalPost';
import { gripStands, needsStand, STAND_NAME, standPlan, standInKg } from './stands';
import { GENERIC, hasPrompter } from '../catalog/generic';
import type { GearKind, GearList } from './gearList';
import { flagKg, flagName } from './blacks';
import { countedAs, lightWatts } from './power';
import type { Stand } from '../catalog/schema';
import { sceneItems, type Project, type SceneDoc } from './project';

export type Dept = 'lighting' | 'grip' | 'electric' | 'camera' | 'expendables' | 'art';

export const DEPTS: { id: Dept; label: string }[] = [
  { id: 'lighting', label: 'Lighting' },
  { id: 'grip', label: 'Grip' },
  { id: 'electric', label: 'Electric' },
  { id: 'camera', label: 'Camera' },
  { id: 'expendables', label: 'Expendables' },
  { id: 'art', label: 'Art / set' },
];

/** What a line is, independent of how many. */
export interface LineInfo {
  key: string;
  dept: Dept;
  name: string;
  /** Short extra info, e.g. "Aputure" or "stand-in: pick the real light". */
  detail?: string;
  /** Weight of one unit, kg (head + external power supply for lights). Null = unknown. */
  unitKg: number | null;
  /** The weight (and power) is typical for its kind, not a model's own. */
  typical?: boolean;
  /** Lights: what one draws at full power, W. */
  unitW?: number;
  /** One of the stands. */
  stand?: boolean;
  /** Catalogue reference, for gear-list checks. */
  gear?: { kind: GearKind; id: string };
  /** Not rented (walls, doors…); left out of rental exports by default. */
  notRented?: boolean;
}

// ---- Generic stock (rules, kits and generic grip items share these lines) ------------------

// `kg`: what one weighs, typical for its kind (catalogue figures from Matthews, Kupo and Avenger).
const STOCK = {
  sandbag: { name: 'Sandbag', dept: 'grip', kg: 11.3 },
  'c-stand': { name: 'C-stand', dept: 'grip', kg: 7.2 },
  'combo-stand': { name: STAND_NAME.combo, dept: 'grip', kg: 12 },
  'combo3-stand': { name: STAND_NAME.combo3, dept: 'grip', kg: 14 },
  'low-combo-stand': { name: STAND_NAME['low-combo'], dept: 'grip', kg: 7 },
  'windup-stand': { name: STAND_NAME.windup, dept: 'grip', kg: 39 },
  'low-windup-stand': { name: STAND_NAME['low-windup'], dept: 'grip', kg: 34 },
  'long-john-stand': { name: STAND_NAME['long-john'], dept: 'grip', kg: 85 },
  'jumbo-stand': { name: STAND_NAME.jumbo, dept: 'grip', kg: 71 },
  'hi-hi-stand': { name: STAND_NAME['hi-hi'], dept: 'grip', kg: 20 },
  'low-stand': { name: STAND_NAME.low, dept: 'grip', kg: 2 },
  'c-stand-arm': { name: 'C-stand grip arm + head', dept: 'grip', kg: 1.9 },
  'boom-arm': { name: 'Boom arm + counterweight', dept: 'grip', kg: 5 },
  'menace-arm': { name: 'Menace arm kit', dept: 'grip', kg: 10 },
  'light-stand': { name: 'Light stand', dept: 'grip', kg: 3 },
  'big-ben': { name: 'Big Ben clamp', dept: 'grip' },
  'goal-pole': { name: 'Goal post pole', dept: 'grip' },
  'pipe-clamp': { name: 'Pipe clamp', dept: 'grip' },
  'apple-box-set': { name: 'Apple box set', dept: 'grip' },
  ladder: { name: 'Ladder', dept: 'grip' },
  'stinger-10m': { name: 'Stinger 10 m', dept: 'electric' },
  'power-strip': { name: 'Power strip', dept: 'electric' },
  'distro-32a': { name: 'Distro 32 A', dept: 'electric' },
  'distro-63a': { name: 'Distro 63 A', dept: 'electric' },
  'gaffer-tape': { name: 'Gaffer tape (roll)', dept: 'expendables' },
  'black-wrap': { name: 'Black wrap (roll)', dept: 'expendables' },
} as const satisfies Record<string, { name: string; dept: Dept; kg?: number }>;

export type StockId = keyof typeof STOCK;

const stock = (id: StockId): LineInfo => {
  const s: { name: string; dept: Dept; kg?: number } = STOCK[id];
  return { key: `stock:${id}`, dept: s.dept, name: s.name, unitKg: s.kg ?? null, typical: true, ...(/stand$/.test(id) ? { stand: true } : {}) };
};

/** Generic library items that are plain stock. */
const LIBRARY_STOCK: Record<string, StockId> = {
  'generic.grip.sandbag': 'sandbag',
  'generic.grip.c-stand': 'c-stand',
};

// ---- Kits ----------------------------------------------------------------------------------

export interface Kit {
  id: string;
  name: string;
  contents: [StockId, number][];
}

export const KITS: Kit[] = [
  {
    id: 'small',
    name: 'Small production',
    contents: [
      ['sandbag', 10],
      ['stinger-10m', 6],
      ['power-strip', 2],
      ['apple-box-set', 1],
      ['c-stand', 4],
      ['gaffer-tape', 4],
    ],
  },
  {
    id: 'medium',
    name: 'Medium production',
    contents: [
      ['sandbag', 30],
      ['stinger-10m', 15],
      ['power-strip', 6],
      ['distro-32a', 2],
      ['apple-box-set', 2],
      ['c-stand', 12],
      ['gaffer-tape', 8],
      ['black-wrap', 2],
    ],
  },
  {
    id: 'large',
    name: 'Large production',
    contents: [
      ['sandbag', 60],
      ['stinger-10m', 30],
      ['power-strip', 10],
      ['distro-32a', 4],
      ['distro-63a', 1],
      ['apple-box-set', 4],
      ['c-stand', 24],
      ['gaffer-tape', 16],
      ['black-wrap', 4],
      ['ladder', 2],
    ],
  },
];

// ---- Per-scene counting ----------------------------------------------------------------------

type Counts = Map<string, { info: LineInfo; qty: number }>;

function bump(c: Counts, info: LineInfo, n = 1) {
  const e = c.get(info.key);
  if (e) e.qty += n;
  else c.set(info.key, { info, qty: n });
}

const kgSum = (...v: (number | null | undefined)[]): number | null =>
  v.some((x) => x == null) ? null : Math.round(v.reduce<number>((a, b) => a + (b as number), 0) * 100) / 100;

/** Everything one scene needs. `rules` adds the accessory rules (stingers, sandbags, stands…). */
export function sceneCounts(scene: SceneDoc, rules = true): Counts {
  const c: Counts = new Map();
  for (const item of sceneItems(scene)) {
    if (item.kind === 'person' || item.kind === 'note') continue;
    const lib = libraryItem(item.catalogId);

    if (item.kind === 'light') {
      const f = itemFixture(item);
      if (f) {
        bump(c, {
          key: `fixture:${f.id}`,
          dept: 'lighting',
          name: `${f.brand} ${f.model}`,
          detail: f.psu.external ? 'incl. power supply' : undefined,
          unitKg: f.psu.external ? kgSum(f.weightKg, f.psu.weightKg) : f.weightKg,
          unitW: f.powerW ?? undefined,
          gear: { kind: 'fixture', id: f.id },
        });
      } else {
        const real = countedAs(item);
        const psu = real?.psu.external ? (real.psu.weightKg ?? 0) : 0;
        bump(c, {
          key: `standin:${item.catalogId}${real?.id === 'aputure.ls-600d-pro' ? ':600' : ''}`,
          dept: 'lighting',
          name: lib?.name ?? 'Light',
          detail: real ? `stand-in, counted as ${real.brand} ${real.model}` : 'stand-in, typical for its kind',
          unitKg: Math.round((standInKg(item) + psu) * 100) / 100,
          unitW: lightWatts(item).w,
          typical: true,
        });
      }
      for (const id of item.light?.modifierIds ?? []) {
        const m = modifierById(id);
        if (m) bump(c, { key: `modifier:${m.id}`, dept: 'lighting', name: `${m.brand} ${m.model}`.trim(), unitKg: m.weightKg, gear: m.brand ? { kind: 'modifier', id: m.id } : undefined });
      }
      const hung = !!item.light?.onPole;
      if (hung) bump(c, stock('pipe-clamp'));
      const on = standPlan(item);
      const s = on?.picked;
      if (s) bump(c, { key: `stand:${s.id}`, dept: 'grip', stand: true, name: `${s.brand} ${s.model}`, unitKg: s.weightKg, gear: { kind: 'stand', id: s.id } });
      const rig = rigOf(item);
      if (rig) bump(c, stock(rig.type === 'c-arm' ? 'c-stand-arm' : rig.type === 'boom' ? 'boom-arm' : 'menace-arm'));
      if (rules) {
        bump(c, stock('stinger-10m'));
        if (needsStand(item)) {
          if (!s) bump(c, stock(`${on?.kind ?? 'light'}-stand`));
          bump(c, stock('sandbag'), rig?.type === 'menace' ? 4 : 2);
        }
      }
      continue;
    }

    // A stand picked from the catalogue: listed as that stand, with a sandbag.
    const placedStand = item.kind === 'grip' ? standById(item.grip?.standId) : undefined;
    if (placedStand) {
      bump(c, { key: `stand:${placedStand.id}`, dept: 'grip', stand: true, name: `${placedStand.brand} ${placedStand.model}`, unitKg: placedStand.weightKg, gear: { kind: 'stand', id: placedStand.id } });
      if (rules) bump(c, stock('sandbag'));
      continue;
    }

    const stockId = item.catalogId ? LIBRARY_STOCK[item.catalogId] : undefined;
    if (stockId) {
      bump(c, stock(stockId));
      continue;
    }

    if (isGoalPost(item)) {
      bump(c, stock('combo-stand'), 2);
      bump(c, stock('big-ben'), 2);
      bump(c, stock('goal-pole'));
      if (rules) bump(c, stock('sandbag'), 4);
      continue;
    }

    if (isBackdrop(item)) {
      const { w, paper } = backdropOf(item);
      const bar = +((w + BAR_PAST_CM * 2) / 100).toFixed(2);
      bump(c, { key: `backdrop-set:${bar}`, dept: 'grip', name: `Backdrop stand set ${bar} m`, unitKg: null });
      if (paper) bump(c, { key: `backdrop:${backdropName(item)}`, dept: 'grip', name: backdropName(item), unitKg: null });
      if (rules) bump(c, stock('sandbag'), 2);
      continue;
    }

    if (item.kind === 'grip' && lib) {
      const flag = flagName(item);
      // A flag by its cloth and size; a frame, and the fabric on it.
      if (flag) bump(c, { key: `flag:${flag}`, dept: 'grip', name: flag, unitKg: flagKg(item) });
      else bump(c, { key: `lib:${lib.id}`, dept: 'grip', name: lib.name, unitKg: null });
      const fabric = flag ? undefined : fabricById(item.grip?.fabric);
      if (fabric) {
        const size = lib.name.replace(/^Frame\s*/, '');
        bump(c, { key: `fabric:${lib.id}:${fabric.id}`, dept: 'grip', name: `${size} ${fabric.name}`, detail: 'frame fabric', unitKg: null });
      }
      if (rules) {
        const on = gripStands(item);
        if (on) {
          bump(c, stock(on.kind === 'c' ? 'c-stand' : 'combo-stand'), on.count);
          bump(c, stock('sandbag'), on.count === 2 ? 4 : 1);
        }
      }
      continue;
    }

    if (lib?.category === 'camera') {
      if (hasPrompter(item)) bump(c, { key: `lib:${GENERIC.camera}`, dept: 'camera', name: 'Camera', unitKg: null });
      bump(c, { key: `lib:${lib.id}`, dept: 'camera', name: lib.name, unitKg: null });
      continue;
    }

    if (lib) {
      const chroma = lib.id === 'generic.set.green-screen';
      bump(c, {
        key: `lib:${lib.id}`,
        dept: chroma ? 'grip' : 'art',
        name: chroma ? 'Green screen backdrop' : lib.name,
        unitKg: null,
        notRented: !chroma && (lib.category === 'set' || lib.category === 'doors' || lib.category === 'windows'),
      });
    }
  }
  return c;
}

// ---- Project list ----------------------------------------------------------------------------

/** User edits, saved with the project. */
export interface EquipmentState {
  /** Accessory rules on (default) or off. */
  rules?: boolean;
  /** Kit id → how many times it was added. */
  kits?: Record<string, number>;
  manual?: { id: string; dept: Dept; name: string; qty: number; /** A stand from the catalogue. */ standId?: string }[];
  overrides?: Record<string, { qty?: number; owned?: boolean }>;
}

export interface EquipmentLine extends LineInfo {
  /** From the plan: the most any one selected scene needs. */
  plan: number;
  /** Which scenes use it, and how many each. */
  scenes: { name: string; qty: number }[];
  /** From added kits. */
  kit: number;
  manual: boolean;
  /** Final quantity (an override replaces plan + kit). */
  qty: number;
  edited: boolean;
  owned: boolean;
}

export function buildEquipment(project: Project, sceneIds?: readonly string[]): EquipmentLine[] {
  const eq = project.equipment ?? {};
  const scenes = project.scenes.filter((s) => !sceneIds || sceneIds.includes(s.id));
  const lines = new Map<string, EquipmentLine>();
  const line = (info: LineInfo): EquipmentLine => {
    let l = lines.get(info.key);
    if (!l) {
      l = { ...info, plan: 0, scenes: [], kit: 0, manual: false, qty: 0, edited: false, owned: false };
      lines.set(info.key, l);
    }
    return l;
  };

  for (const s of scenes) {
    for (const { info, qty } of sceneCounts(s, eq.rules ?? true).values()) {
      const l = line(info);
      l.plan = Math.max(l.plan, qty);
      l.scenes.push({ name: s.name, qty });
    }
  }
  for (const kit of KITS) {
    const times = eq.kits?.[kit.id] ?? 0;
    for (const [id, n] of kit.contents) if (times > 0) line(stock(id)).kit += n * times;
  }
  for (const m of eq.manual ?? []) {
    const s = standById(m.standId);
    const l = line({ key: `manual:${m.id}`, dept: m.dept, name: m.name, unitKg: s?.weightKg ?? null, ...(s ? { stand: true, detail: standFacts(s), gear: { kind: 'stand' as const, id: s.id } } : {}) });
    l.manual = true;
    l.plan = m.qty;
  }

  const out = [...lines.values()];
  for (const l of out) {
    const o = eq.overrides?.[l.key];
    l.qty = o?.qty ?? l.plan + l.kit;
    l.edited = o?.qty != null;
    l.owned = !!o?.owned;
  }
  const order = new Map(DEPTS.map((d, i) => [d.id, i]));
  return out
    .filter((l) => l.qty > 0 || l.edited)
    .sort((a, b) => order.get(a.dept)! - order.get(b.dept)! || a.name.localeCompare(b.name));
}

// ---- Checks, totals, power -----------------------------------------------------------------

export function equipmentWarnings(project: Project, lines: EquipmentLine[], gearList: GearList | null, sceneIds?: readonly string[]): string[] {
  const w: string[] = [];
  for (const s of project.scenes.filter((x) => !sceneIds || sceneIds.includes(x.id))) {
    for (const i of sceneItems(s)) {
      if (i.kind !== 'light') continue;
      const on = standPlan(i);
      const who = `${s.name}: ${i.light?.unitId ?? 'a light'}`;
      if (on?.unfit?.why === 'heavy') w.push(`${who} is too heavy for its stand (${on.unfit.stand.model}), so it's on a ${on.name.toLowerCase()}.`);
      if (on?.short === 'heavy') w.push(`${who} is too heavy for any stand: hang it from truss or a crane.`);
      if (on?.short === 'tall') w.push(`${who} is higher than any stand that carries it goes.`);
    }
  }
  const standIns = lines.filter((l) => l.key.startsWith('standin:')).reduce((n, l) => n + l.qty, 0);
  if (standIns > 0) w.push(`${standIns} light${standIns > 1 ? 's are stand-ins' : ' is a stand-in'}: weight and power are those of the light named on each line until you pick the real fixture.`);
  if (gearList) {
    for (const l of lines) {
      if (!l.gear || l.owned) continue;
      const have = gearList.entries.find((e) => e.kind === l.gear!.kind && e.id === l.gear!.id)?.qty ?? 0;
      if (have < l.qty) w.push(have === 0 ? `${l.name} is not on the gear list "${gearList.name}".` : `${l.name}: need ${l.qty}, gear list has ${have}.`);
    }
  }
  return w;
}

/** A stand's figures in a line: "8.9 kg · holds 30 kg · 1.22–2.3 m". */
export function standFacts(s: Stand): string {
  const m = (cm: number) => `${Math.round(cm) / 100}`;
  return [
    s.weightKg != null ? `${s.weightKg} kg` : 'weight not given',
    s.loadCapacityKg != null ? `holds ${s.loadCapacityKg} kg` : 'load not given',
    s.maxHeightCm != null ? (s.minHeightCm != null && s.minHeightCm !== s.maxHeightCm ? `${m(s.minHeightCm)}–${m(s.maxHeightCm)} m` : `${s.minHeightCm == null ? 'up to ' : ''}${m(s.maxHeightCm)} m`) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Weight of the list (owned lines included: they still travel), and how much of it is lights (with modifiers) and stands. */
export function totalWeight(lines: EquipmentLine[]): { kg: number; unknown: number; lightsKg: number; standsKg: number; typical: boolean } {
  const sum = (ls: EquipmentLine[]) => Math.round(ls.reduce((n, l) => n + (l.unitKg ?? 0) * l.qty, 0) * 10) / 10;
  const split = { lightsKg: sum(lines.filter((l) => l.dept === 'lighting')), standsKg: sum(lines.filter((l) => l.stand)), typical: lines.some((l) => l.typical && l.qty > 0 && l.unitKg != null) };
  let kg = 0;
  let unknown = 0;
  for (const l of lines) {
    if (l.unitKg == null) unknown += l.qty;
    else kg += l.unitKg * l.qty;
  }
  return { kg: Math.round(kg * 10) / 10, unknown, ...split };
}

/** Standard generator sizes, kVA. */
const GENERATORS_KVA = [2, 3, 5.5, 6.5, 10, 20, 30, 45, 60, 100, 150, 200];

export interface PowerPlan {
  peakW: number;
  peakScene: string | null;
  amps: number;
  /** Lights in the peak scene counted at what their kind typically draws. */
  typical: number;
  /** Peak + 25 % headroom at power factor 0.8, rounded up to a standard size. */
  generatorKva: number | null;
}

export function powerPlan(project: Project, volts: number, sceneIds?: readonly string[]): PowerPlan {
  let best: PowerPlan = { peakW: 0, peakScene: null, amps: 0, typical: 0, generatorKva: null };
  for (const s of project.scenes.filter((x) => !sceneIds || sceneIds.includes(x.id))) {
    // Every light counts, as in the Power window: a stand-in with what its kind typically draws.
    const lights = sceneItems(s).filter((i) => i.kind === 'light');
    const watts = lights.reduce((n, l) => n + lightWatts(l).w, 0);
    if (watts > best.peakW) {
      best = { peakW: watts, peakScene: s.name, amps: Math.round((watts / volts) * 100) / 100, typical: lights.filter((l) => lightWatts(l).estimated).length, generatorKva: null };
    }
  }
  if (best.peakW > 0) {
    const kva = (best.peakW * 1.25) / 1000 / 0.8;
    best.generatorKva = GENERATORS_KVA.find((g) => g >= kva) ?? Math.ceil(kva);
  }
  return best;
}

// ---- Export ------------------------------------------------------------------------------------

export interface ExportOptions {
  /** Leave out lines marked owned (rental list). Default true. */
  rentalOnly?: boolean;
}

export function exportLines(lines: EquipmentLine[], o: ExportOptions = {}): EquipmentLine[] {
  return lines.filter((l) => (!(o.rentalOnly ?? true) || !l.owned) && !l.notRented);
}

const csvCell = (v: unknown) => {
  let s = v == null ? '' : String(v);
  // A name starting like a formula stays text in a spreadsheet.
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function equipmentCsv(lines: EquipmentLine[], o: ExportOptions = {}): string {
  const dept = new Map(DEPTS.map((d) => [d.id, d.label]));
  const rows = exportLines(lines, o).map((l) => [
    dept.get(l.dept),
    l.qty,
    l.name,
    l.detail ?? '',
    l.unitKg ?? '',
    l.owned ? 'owned' : '',
    l.scenes.map((s) => `${s.name} ×${s.qty}`).join('; '),
  ]);
  const head = ['Department', 'Qty', 'Item', 'Details', 'Unit weight (kg)', 'Owned', 'Scenes'];
  return [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n') + '\n';
}

export function equipmentText(lines: EquipmentLine[], o: ExportOptions = {}): string {
  const out: string[] = [];
  for (const d of DEPTS) {
    const ls = exportLines(lines, o).filter((l) => l.dept === d.id);
    if (!ls.length) continue;
    out.push(d.label.toUpperCase());
    for (const l of ls) out.push(`${String(l.qty).padStart(3)} × ${l.name}${l.detail ? ` (${l.detail})` : ''}`);
    out.push('');
  }
  return out.join('\n').trim() + '\n';
}

