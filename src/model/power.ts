// Power distribution: lights on circuits, each circuit's load against its breaker.
import type { Fixture } from '../catalog/schema';
import { fixtureById, itemFixture } from './gear';
import type { Item } from './types';

/** Typical draw of stand-in lights (no catalogue fixture), W. */
const STAND_IN_W: Record<string, number> = {
  'generic.light.cob': 300,
  'generic.light.led-panel': 100,
  'generic.light.led-panel-2x1': 200,
  'generic.light.fresnel': 650,
  'generic.light.hmi-par': 1200,
  'generic.light.tube': 30,
  'generic.light.mat': 200,
  'generic.light.practical': 10,
  'generic.light.balloon': 400,
  'generic.light.spacelight': 1000,
  'generic.light.cob-fresnel': 300,
  'generic.light.cob-softbox': 600,
  'generic.light.cob-stripbox': 300,
  'generic.light.cob-lantern': 300,
  'generic.light.led-panel-4x1': 250,
  'generic.light.soft-panel-large': 450,
  'generic.light.mat-1x1': 50,
  'generic.light.tube-60': 15,
  'generic.light.fresnel-2k': 2000,
  'generic.light.hmi-fresnel': 4000,
  'generic.light.leko': 750,
  'generic.light.ring-light': 60,
  'generic.light.pocket': 10,
  'generic.light.air-panel': 800,
};

/** A stand-in's lamp, W: what its kind typically has, or what it had before its modifier was swapped. */
export const lampWatts = (i: Item): number => itemFixture(i)?.powerW ?? i.light?.lampW ?? STAND_IN_W[i.catalogId ?? ''] ?? 100;

/** A real light of each stand-in's kind and size, to count its power and weight by. The catalogue has no tungsten, HMI, balloon or space light. */
const COUNTED_AS: Record<string, string> = {
  'led-panel': 'godox.ldx100bi',
  'led-panel-2x1': 'nanlite.pavoslim-120c',
  'led-panel-4x1': 'nanlux.tk-280b',
  'soft-panel-large': 'nanlux.tk-450',
  'mat-1x1': 'godox.fh50bi',
  mat: 'godox.knowled-f200bi',
  'tube-60': 'godox.tl60',
  tube: 'godox.tl120',
  'ring-light': 'godox.lr180',
  pocket: 'aputure.mc-pro',
  practical: 'aputure.accent-b7c',
  'air-panel': 'godox.knowled-am800r-4-4',
};
export function countedAs(i: Item): Fixture | undefined {
  if (i.kind !== 'light' || itemFixture(i)) return undefined;
  const id = i.catalogId?.replace('generic.light.', '') ?? '';
  if (/^cob(-|$)/.test(id)) return fixtureById(lampWatts(i) >= 500 ? 'aputure.ls-600d-pro' : 'aputure.ls-300d-ii');
  return fixtureById(COUNTED_AS[id]);
}

/** A light's draw at its set intensity is not modelled: planning uses full power. */
export function lightWatts(i: Item): { w: number; estimated: boolean } {
  const w = itemFixture(i)?.powerW;
  if (w != null) return { w, estimated: false };
  return { w: countedAs(i)?.powerW ?? lampWatts(i), estimated: true };
}

/** Plan to keep a circuit at or under this share of its breaker. */
export const SAFE_LOAD = 0.8;
export const defaultBreakerA = (volts: number) => (volts >= 200 ? 16 : 20);

export interface Circuit {
  name: string;
  lights: Item[];
  watts: number;
  amps: number;
  /** Load as a share of the breaker, 0–1+. */
  load: number;
  status: 'ok' | 'high' | 'over';
  estimated: number;
}

const amps = (w: number, volts: number) => Math.round((w / volts) * 10) / 10;

export function circuitLoads(items: readonly Item[], volts: number, breakerA: number) {
  const lights = items.filter((i) => i.kind === 'light' && !i.hidden);
  const names = [...new Set(lights.map((l) => l.light?.circuit).filter((c): c is string => !!c))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const make = (name: string, ls: Item[]): Circuit => {
    const watts = ls.reduce((n, l) => n + lightWatts(l).w, 0);
    const load = watts / volts / breakerA;
    return {
      name,
      lights: ls,
      watts,
      amps: amps(watts, volts),
      load,
      status: load > 1 ? 'over' : load > SAFE_LOAD ? 'high' : 'ok',
      estimated: ls.filter((l) => lightWatts(l).estimated).length,
    };
  };
  const circuits = names.map((n) => make(n, lights.filter((l) => l.light?.circuit === n)));
  const unassigned = lights.filter((l) => !l.light?.circuit);
  const total = lights.reduce((n, l) => n + lightWatts(l).w, 0);
  return { circuits, unassigned, totalWatts: total, totalAmps: amps(total, volts) };
}

/**
 * Puts every light on a circuit, biggest first, filling circuits up to the safe load
 * (a light bigger than that gets a circuit of its own). Circuits are named A, B, C…
 */
export function autoAssign(items: readonly Item[], volts: number, breakerA: number): { id: string; circuit: string }[] {
  const limit = breakerA * volts * SAFE_LOAD;
  const lights = items.filter((i) => i.kind === 'light' && !i.hidden).sort((a, b) => lightWatts(b).w - lightWatts(a).w);
  const bins: number[] = [];
  const out: { id: string; circuit: string }[] = [];
  for (const l of lights) {
    const w = lightWatts(l).w;
    let k = bins.findIndex((used) => used + w <= limit);
    if (k < 0) {
      bins.push(0);
      k = bins.length - 1;
    }
    bins[k]! += w;
    out.push({ id: l.id, circuit: circuitName(k) });
  }
  return out;
}

/** A, B, … Z, AA, AB… */
export function circuitName(k: number): string {
  let s = '';
  let n = k;
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
}
