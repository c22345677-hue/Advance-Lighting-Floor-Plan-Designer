import { LengthInput } from './LengthInput';
import { dist, small, units } from './units';
import { measurementsOf, type MeasuredWith } from '../model/photometrics';
import { useMemo, useState, type ReactNode } from 'react';
import { bestBatteryOutputPct, isFullyWeatherSealed, isWeatherSealed, sizeClass } from '../catalog/classify';
import { modifiersFor } from '../catalog/modifiers';
import { standInModifiers } from '../catalog/standIns';
import { COB_HEADS, isCobStandIn, doorsOnLens, isMainModifier, withAccessory, withCobHead, withMainModifier } from '../model/standInModifiers';
import { MODIFIERS } from '../catalog/data';
import { GENERIC, hasPrompter } from '../catalog/generic';
import type { Fixture, Modifier, ModifierType } from '../catalog/schema';
import { FABRIC_KIND_LABEL, FABRICS, takesFabric, type FabricKind } from '../library/fabrics';
import { isOpening, libraryItem } from '../library/items';
import { DEFAULT_WALL_CM, DEFAULT_WALL_COLOR, WALL_COLORS, wallLength } from '../model/walls';
import { beamReach, DEFAULT_THROW_CM, lightSource } from '../model/shadows';
import { isMeter } from '../model/attach';
import { circuitName, countedAs, lightWatts } from '../model/power';
import { bounceId, DAYLIGHT_ID, lightName, meterReadings, shutterSpeed, stopParts, type CameraSettings } from '../model/exposure';
import type { Sun } from '../model/sun';
import { COLOR_KIND_LABEL, colorKindOf, displayKelvin, hsToRgb, KIND_RANGE, lightColor, rgbCss, type ColorKind } from '../model/color';
import { GEL_GROUP_LABEL, gelById, GELS, type Gel, type GelGroup } from '../library/gels';
import { itemLook } from '../model/gear';
import {
  itemFixture,
  itemModifiers,
  itemRigWeightKg,
  RIGGING_PICKS,
  standById,
  standCheck,
  standsFor,
} from '../model/gear';
import { modeOf, poseOf, ROLE_LABEL, roleOf, twoShotTargets, type ProjectKind } from '../model/project';
import type { Actor, Item, LightProps } from '../model/types';
import { FixtureSearch } from './FixtureSearch';
import { COMMON_LENSES_MM, COMMON_ZOOMS_MM, DEFAULT_LENS_MM, horizontalFovDeg, LENS_RANGE_MM } from '../model/lens';
import { avail, limitingList, type GearScope } from './gearScope';
import { useConfirm } from './confirm';
import { IconClose } from './icons';
import { PersonEditor } from './PersonEditor';
import { addMark, goToMark, marksOf, removeMark } from '../model/blocking';
import { CameraView } from './CameraView';
import { beamDegOf, displayLabel, itemName, meterName } from './PlanCanvas';
import { BOARD_WIDTH_CM, isResizableBoard } from '../model/scale';
import { isGoalPost, offPole, poleCm, POLE_CM, POST_HEIGHT_CM, postHeightCm } from '../model/goalPost';
import { BACKDROP_COLORS, BACKDROP_PATTERNS, backdropOf, backdropPicture, type BackdropPattern, BAR_HEIGHT_CM, CHROMA_BLUE, CHROMA_GREEN, isBackdrop, PAPER_CM, SWEEP_CM } from '../model/backdrops';
import { isRug, RUG_COLORS, RUG_PATTERNS, rugOf, type RugPattern } from '../model/rugs';
import { pictureCanvas, rugCanvas } from './RugShape';
import { atWheel, isLying, offProp, propUnder, takePose } from '../model/poses';
import { gripStands, lightWeightKg, STAND_NAME, standKind } from '../model/stands';
import { BlackPreview } from './BlackPreview';
import { LightPreview } from './LightPreview';
import { isFlag } from '../model/blacks';
import { rigOf, RIGS, sideDeg, sideOf, type RigType } from '../model/rig';
import { beamRange, canSkirt, lightStyle, SKIRT_SIDES, zoomRange } from '../model/emitter';
import { ARROW_STYLES, NOTE_COLORS, NOTE_DEFAULT_COLOR, type ArrowStyle } from '../model/notes';

const POSES = [
  ['standing', 'Standing'],
  ['seated', 'Seated'],
  ['lying', 'Lying down'],
  ['side-right', 'On side'],
] as const;

interface Props {
  item: Item;
  /** Everything in the scene (for camera focus targets). */
  sceneItems: Item[];
  actors: Actor[];
  kind: ProjectKind;
  gear: GearScope;
  /** `slide`: the slider it comes from, so one slide is one undo step (until `onSlideEnd`). */
  onUpdate: (patch: Partial<Omit<Item, 'id'>>, slide?: string) => void;
  onSlideEnd: () => void;
  onUpdateActor: (id: string, patch: Partial<Omit<Actor, 'id'>>) => void;
  onDeleteActor: (id: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  /** Light meter camera settings (ISO, frame rate, shutter). */
  camera: CameraSettings;
  /** The scene's daylight (for the light meter). */
  sun?: Sun;
}

const kg = (v: number | null | undefined) => (v == null ? '?' : `${Math.round(v * 100) / 100} kg`);

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="section">
      <h3 className="section-title">{title}</h3>
      {children}
    </section>
  );
}

/**
 * Settings of the selected item, in the same order for every type:
 * name → what it is (fixture, fabric, focus, person) → position → actions.
 */
export function Inspector(props: Props) {
  const { item, sceneItems, actors, kind, gear, onUpdate, onUpdateActor, onDeleteActor, onDuplicate, onDelete } = props;
  const setLight = (patch: Partial<LightProps>, slide?: string) => onUpdate({ light: { ...item.light, ...patch } }, slide);
  const fixture = itemFixture(item);
  const lib = libraryItem(item.catalogId);
  const name = itemName(item);
  const actor = item.actorId ? actors.find((a) => a.id === item.actorId) : undefined;
  const confirm = useConfirm();
  const comesWith = gripStands(item);
  const pose = poseOf(item, actors);
  const under = propUnder(item, sceneItems);
  const subtitle = actor
    ? `${ROLE_LABEL[roleOf(actor)]} · same in every scene`
    : item.kind === 'light'
      ? fixture
        ? `${fixture.brand} light`
        : 'Stand-in light'
      : item.wall
        ? 'Set'
        : isFlag(item)
          ? 'On a C-stand'
          : (lib?.name ?? item.kind);

  return (
    <>
      <div className="insp-head">
        <h2 className="insp-title">{displayLabel(item, actors) || name}</h2>
        <p className="insp-sub">{subtitle}</p>
      </div>

      {item.kind === 'light' && !item.light?.bounce && <LightPreview key={item.id} item={item} sceneItems={sceneItems} setLight={setLight} onSlideEnd={props.onSlideEnd} />}
      {isFlag(item) && <BlackPreview key={item.id} item={item} onUpdate={onUpdate} />}

      {item.kind === 'note' ? (
        <NoteSection item={item} onUpdate={onUpdate} />
      ) : actor ? (
        <Section title={ROLE_LABEL[roleOf(actor)]}>
          <PersonEditor actor={actor} kind={kind} onUpdate={(patch) => onUpdateActor(actor.id, patch)} />
        </Section>
      ) : (
        <label className="field">
          <span className="field-label">Name on plan</span>
          <input
            className="text-input"
            value={item.label ?? ''}
            placeholder={name}
            onChange={(e) => onUpdate({ label: e.target.value || undefined })}
          />
        </label>
      )}

      {item.kind === 'person' && (
        <Section title="In this scene">
          <div className="field">
            <span className="field-label">Pose</span>
            <div className="segmented poses" role="radiogroup" aria-label="Pose">
              {POSES.map(([p, name]) => (
                <button key={p} id={`pose-${p}`} role="radio" aria-checked={pose === p || (p === 'side-right' && pose === 'side-left')} onClick={() => pose !== p && !(p === 'side-right' && pose === 'side-left') && onUpdate(takePose(item, p, sceneItems))}>
                  {name}
                </button>
              ))}
            </div>
          </div>
          {(pose === 'side-left' || pose === 'side-right') && (
            <div className="field">
              <span className="field-label">Facing</span>
              <div className="segmented" role="radiogroup" aria-label="Side they face">
                {(['side-left', 'side-right'] as const).map((p) => (
                  <button key={p} id={`pose-${p}-way`} role="radio" aria-checked={pose === p} onClick={() => pose !== p && onUpdate(takePose(item, p, sceneItems))}>
                    {p === 'side-left' ? 'Left' : 'Right'}
                  </button>
                ))}
              </div>
            </div>
          )}
          {atWheel(item, pose, sceneItems) && (
            <div className="field">
              <span className="field-label">Hands</span>
              <div className="segmented" role="radiogroup" aria-label="Hands">
                {([[undefined, 'Holding the wheel'], [true, 'In their lap']] as const).map(([off, name]) => (
                  <button key={name} id={off ? 'hands-lap' : 'hands-wheel'} role="radio" aria-checked={!!item.handsOff === !!off} onClick={() => onUpdate({ handsOff: off })}>
                    {name}
                  </button>
                ))}
              </div>
            </div>
          )}
          {under ? (
            <>
              <div className="field">
                <span className="field-label">On the {(under.label || itemName(under)).toLowerCase()}</span>
                <button id="off-prop" className="btn" onClick={() => onUpdate(offProp(item, sceneItems))}>
                  Take off
                </button>
              </div>
              <p className="hint-text">They move and turn along with it. Drag them to another spot on it, or pull them well away to get off.</p>
            </>
          ) : (
            <p className="hint-text">Drag them onto a bed, sofa, chair or table to get onto it in this pose, or into a car to sit in it.</p>
          )}
          {!isLying(item) && item.onProp?.side === undefined && <FollowPerson
            label="Looking at"
            hint="They turn to face this person, and keep facing them when either of them moves."
            value={item.lookAtActorId}
            sceneItems={sceneItems}
            actors={actors}
            exclude={item.actorId}
            onChange={(lookAtActorId) => onUpdate({ lookAtActorId })}
          />}
        </Section>
      )}

      {item.kind === 'person' && <BlockingSection item={item} onUpdate={onUpdate} />}

      {isMeter(item) && <MeterSection item={item} sceneItems={sceneItems} actors={actors} camera={props.camera} sun={props.sun} onUpdate={onUpdate} />}

      {item.kind === 'light' && (
        <LightSection item={item} gear={gear} sceneItems={sceneItems} actors={actors} setLight={setLight} onUpdate={onUpdate} />
      )}
      {isRug(item) && <RugSection item={item} onUpdate={onUpdate} />}
      {item.wall && (
        <Section title={item.wall.closed ? 'Room' : 'Walls'}>
          <p className="hint-text">
            {dist(wallLength(item), 2)} of wall. Drag the round corner handles on the plan to reshape it.
          </p>
          <label className="field">
            <span className="field-label">Thickness</span>
            <LengthInput label="Thickness" cm={item.wall.thicknessCm ?? DEFAULT_WALL_CM} min={5} max={60} onCm={(v) => onUpdate({ wall: { ...item.wall!, thicknessCm: v } })} />
          </label>
          <div className="field top">
            <span className="field-label">Colour</span>
            <Paints label="Wall colour" custom="Custom wall colour" colors={WALL_COLORS} value={item.wall.color ?? DEFAULT_WALL_COLOR} onPick={(c, slide) => onUpdate({ wall: { ...item.wall!, color: c === DEFAULT_WALL_COLOR ? undefined : c } }, slide ? 'wall-color' : undefined)} />
          </div>
          {item.wall.points.length > 2 && (
            <label className="field toggle">
              <span className="field-label">Closed room</span>
              <input type="checkbox" checked={item.wall.closed} onChange={(e) => onUpdate({ wall: { ...item.wall!, closed: e.target.checked } })} />
            </label>
          )}
        </Section>
      )}
      {isOpening(item.catalogId) && (
        <Section title="Size">
          <label className="field">
            <span className="field-label">Width</span>
            <LengthInput label="Width" cm={itemLook(item).w} min={30} max={1000} onCm={(v) => onUpdate({ sizeCm: { w: v, d: itemLook(item).d } })} />
          </label>
          <button className="btn" onClick={() => onUpdate({ rotationDeg: (item.rotationDeg + 180) % 360, ...(item.inWall ? { inWall: { ...item.inWall, flip: !item.inWall.flip } } : {}) })}>
            Flip side
          </button>
          <p className="hint-text">Drag it onto a wall to snap in. On the plan, drag the side handles to resize.</p>
        </Section>
      )}
      {isResizableBoard(item) && (
        <Section title="Size">
          <label className="field">
            <span className="field-label">Width</span>
            <span className="spot-flood">
              <span className="spot-end">{units() === 'imperial' ? small(BOARD_WIDTH_CM[0]) : BOARD_WIDTH_CM[0]}</span>
              <input
                type="range"
                aria-label="Board width"
                min={BOARD_WIDTH_CM[0]}
                max={BOARD_WIDTH_CM[1]}
                step={1}
                value={Math.round(itemLook(item).w)}
                onChange={(e) => onUpdate({ sizeCm: { w: Number(e.target.value), d: itemLook(item).d } })}
              />
              <span className="spot-end">{units() === 'imperial' ? small(BOARD_WIDTH_CM[1]) : BOARD_WIDTH_CM[1]}</span>
              <span className="num spot-deg">{small(itemLook(item).w)}</span>
            </span>
          </label>
          <div className="btn-row">
            {[
              ['2×2', 61],
              ['4×4', 122],
              ['4×8', 244],
            ].map(([label, cm]) => (
              <button key={label} className="btn small" onClick={() => onUpdate({ sizeCm: { w: cm as number, d: itemLook(item).d } })}>
                {label}
              </button>
            ))}
          </div>
          <p className="hint-text">Or pick it and drag the corner handle with Scale in the selection bar.</p>
        </Section>
      )}
      {takesFabric(item.catalogId) && (
        <Section title="Fabric">
          <select
            value={item.grip?.fabric ?? ''}
            onChange={(e) => onUpdate({ grip: { ...item.grip, fabric: e.target.value || undefined } })}
            aria-label="Fabric"
          >
            <option value="">Empty frame</option>
            {(Object.keys(FABRIC_KIND_LABEL) as FabricKind[]).filter((k) => k !== 'cookie').map((k) => (
              <optgroup key={k} label={FABRIC_KIND_LABEL[k]}>
                {FABRICS.filter((f) => f.kind === k).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <p className="hint-text">Black shows black, nets see-through black, diffusion see-through grey, bounce white, chroma screens green or blue.</p>
          <FrameDiffusion item={item} sceneItems={sceneItems} />
        </Section>
      )}
      {isGoalPost(item) && <GoalPostSection item={item} sceneItems={sceneItems} onUpdate={onUpdate} onSlideEnd={props.onSlideEnd} />}
      {isBackdrop(item) && <BackdropSection item={item} onUpdate={onUpdate} onSlideEnd={props.onSlideEnd} />}
      {comesWith && (
        <Section title="Stand">
          <p className="hint-text">{comesWith.count === 2 ? 'Comes with two combo stands, one at each side.' : 'Comes with a C-stand.'}</p>
        </Section>
      )}
      {(isFlag(item) || item.catalogId === 'generic.grip.c-stand') && (
        <label className="field toggle">
          <span className="field-label">Extended arm</span>
          <input
            type="checkbox"
            checked={item.grip?.arm === 'out'}
            onChange={(e) => onUpdate({ grip: { ...item.grip, arm: e.target.checked ? 'out' : undefined } })}
          />
        </label>
      )}
      {item.kind === 'camera' && <CameraSection item={item} sceneItems={sceneItems} actors={actors} onUpdate={onUpdate} />}
      <AttachSection item={item} sceneItems={sceneItems} actors={actors} onUpdate={onUpdate} />

      <div className="insp-actions">
        <button className={`btn ${item.locked ? 'on' : ''}`} aria-pressed={!!item.locked} onClick={() => onUpdate({ locked: !item.locked || undefined })}>
          {item.locked ? 'Unlock' : 'Lock'}
        </button>
        {actor ? (
          <>
            <button className="btn" onClick={onDelete}>
              Remove from scene
            </button>
            <button
              className="btn danger"
              onClick={async () =>
                (await confirm({
                  title: `Remove ${actor.name}?`,
                  message: 'They are taken out of every scene in this project.',
                  confirm: 'Remove from project',
                  danger: true,
                })) && onDeleteActor(actor.id)
              }
            >
              Remove from project
            </button>
          </>
        ) : (
          <>
            <button className="btn" onClick={onDuplicate}>
              Duplicate
            </button>
            <button className="btn danger" onClick={onDelete}>
              Delete
            </button>
          </>
        )}
      </div>
    </>
  );
}

function LensSection({ item, sceneItems, onUpdate }: Pick<Props, 'item' | 'sceneItems' | 'onUpdate'>) {
  const mm = item.camera?.focalMm ?? DEFAULT_LENS_MM;
  const zoom = item.camera?.zoom;
  const [customPick, setCustom] = useState(false);
  // A length that isn't in the menu (typed, or left by a zoom) shows the custom controls.
  const custom = customPick || !COMMON_LENSES_MM.includes(mm);
  // A two shot sets a zoom lens's focal length itself.
  const auto = !!zoom && !!twoShotTargets(item, sceneItems);
  const range = zoom ? { min: zoom.minMm, max: zoom.maxMm } : LENS_RANGE_MM;
  const setCam = (patch: Partial<NonNullable<Item['camera']>>) => onUpdate({ camera: { ...item.camera, ...patch } });
  const setMm = (v: number) => setCam({ focalMm: Math.min(range.max, Math.max(range.min, Math.round(v))) });
  const zoomKey = zoom ? `${zoom.minMm}-${zoom.maxMm}` : '';
  const isCommonZoom = COMMON_ZOOMS_MM.some((z) => `${z.minMm}-${z.maxMm}` === zoomKey);
  const setZoom = (z: { minMm: number; maxMm: number }) => {
    const minMm = Math.max(LENS_RANGE_MM.min, Math.min(z.minMm, z.maxMm));
    const maxMm = Math.min(LENS_RANGE_MM.max, Math.max(z.minMm, z.maxMm));
    setCam({ zoom: { minMm, maxMm }, focalMm: Math.min(maxMm, Math.max(minMm, mm)) });
  };
  const slider = (
    <div className="lens-custom">
      <input type="range" aria-label="Focal length slider" min={range.min} max={range.max} value={mm} disabled={auto} onChange={(e) => setMm(Number(e.target.value))} />
      <span className="input-unit">
        <input
          className="text-input num"
          type="number"
          aria-label="Focal length in mm"
          min={range.min}
          max={range.max}
          value={mm}
          disabled={auto}
          onChange={(e) => e.target.value !== '' && setMm(Number(e.target.value))}
        />
        <span className="unit">mm</span>
      </span>
    </div>
  );
  return (
    <Section title="Lens">
      <div className="field">
        <span className="field-label">Type</span>
        <div className="segmented" role="radiogroup" aria-label="Lens type">
          <button role="radio" aria-checked={!zoom} onClick={() => setCam({ zoom: undefined })}>
            Prime
          </button>
          <button role="radio" aria-checked={!!zoom} onClick={() => !zoom && setZoom({ minMm: 24, maxMm: 70 })}>
            Zoom
          </button>
        </div>
      </div>
      {zoom ? (
        <>
          <label className="field">
            <span className="field-label">Range</span>
            <select
              aria-label="Zoom range"
              value={isCommonZoom ? zoomKey : 'custom'}
              onChange={(e) => {
                const z = COMMON_ZOOMS_MM.find((x) => `${x.minMm}-${x.maxMm}` === e.target.value);
                if (z) setZoom(z);
              }}
            >
              {COMMON_ZOOMS_MM.map((z) => (
                <option key={`${z.minMm}-${z.maxMm}`} value={`${z.minMm}-${z.maxMm}`}>
                  {z.minMm}–{z.maxMm} mm
                </option>
              ))}
              <option value="custom">Custom…</option>
            </select>
          </label>
          {!isCommonZoom && (
            <div className="field">
              <span className="field-label">From – to</span>
              <span className="input-unit">
                <input className="text-input num" type="number" aria-label="Zoom wide end" value={zoom.minMm} onChange={(e) => setZoom({ ...zoom, minMm: Number(e.target.value) || 1 })} />
                <span className="unit">–</span>
                <input className="text-input num" type="number" aria-label="Zoom long end" value={zoom.maxMm} onChange={(e) => setZoom({ ...zoom, maxMm: Number(e.target.value) || 1 })} />
                <span className="unit">mm</span>
              </span>
            </div>
          )}
          {slider}
        </>
      ) : (
        <>
          <label className="field">
            <span className="field-label">Focal length</span>
            <select
              aria-label="Lens"
              value={custom ? 'custom' : String(mm)}
              onChange={(e) => {
                if (e.target.value === 'custom') setCustom(true);
                else {
                  setCustom(false);
                  setMm(Number(e.target.value));
                }
              }}
            >
              {COMMON_LENSES_MM.map((l) => (
                <option key={l} value={l}>
                  {l} mm
                </option>
              ))}
              <option value="custom">Custom…</option>
            </select>
          </label>
          {custom && slider}
        </>
      )}
      <p className="hint-text">
        {auto ? `${mm} mm, set by the two shot. ` : ''}
        {Math.round(horizontalFovDeg(mm))}° horizontal angle of view on a Super 35 sensor. The cone on the plan follows the lens.
      </p>
    </Section>
  );
}

/** "Follow a person": a camera's focus or a light's aim. Turns the item to face them as either moves. */
function FollowPerson({
  label,
  hint,
  value,
  sceneItems,
  actors,
  onChange,
  exclude,
}: {
  label: string;
  hint: string;
  value: string | undefined;
  sceneItems: Item[];
  actors: Actor[];
  onChange: (actorId: string | undefined) => void;
  /** Left out of the list (a person can't look at themselves). */
  exclude?: string;
}) {
  const inScene = actors.filter((a) => a.id !== exclude && sceneItems.some((i) => i.actorId === a.id));
  return (
    <>
      <label className="field toggle">
        <span className="field-label">{label}</span>
        <input type="checkbox" checked={!!value} disabled={inScene.length === 0 && !value} onChange={(e) => onChange(e.target.checked ? inScene[0]?.id : undefined)} />
      </label>
      {inScene.length === 0 && !value && (
        <p className="hint-text">{exclude ? 'Place someone else in this scene to use this.' : 'Place a person in this scene to use this.'}</p>
      )}
      {value && (
        <>
          <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
            {inScene.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
            {!inScene.some((a) => a.id === value) && <option value={value}>(not in this scene)</option>}
          </select>
          <p className="hint-text">{hint}</p>
        </>
      )}
    </>
  );
}

/** What a light can point at: people, props and set pieces (not cameras, grip or other lights). */
function PointAt({ item, sceneItems, actors, setLight }: { item: Item; sceneItems: Item[]; actors: Actor[]; setLight: (p: Partial<LightProps>) => void }) {
  const targets = sceneItems
    .filter((i) => i.id !== item.id && !i.hidden && !i.wall && !i.inWall && (i.kind === 'person' || i.kind === 'prop' || i.kind === 'set') && !isMeter(i) && modeOf(i) !== 'camera')
    .map((i) => ({ value: i.actorId ? `actor:${i.actorId}` : `item:${i.id}`, label: displayLabel(i, actors) || itemName(i), person: i.kind === 'person' }));
  const value = item.light?.aimActorId ? `actor:${item.light.aimActorId}` : item.light?.aimItemId ? `item:${item.light.aimItemId}` : '';
  const set = (v: string) =>
    setLight(v.startsWith('actor:') ? { aimActorId: v.slice(6), aimItemId: undefined } : v.startsWith('item:') ? { aimItemId: v.slice(5), aimActorId: undefined } : { aimActorId: undefined, aimItemId: undefined });
  return (
    <>
      <label className="field">
        <span className="field-label">Point at</span>
        <select aria-label="Point at" value={value} onChange={(e) => set(e.target.value)}>
          <option value="">Nothing (turn it by hand)</option>
          {targets.some((t) => t.person) && (
            <optgroup label="People">
              {targets.filter((t) => t.person).map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </optgroup>
          )}
          {targets.some((t) => !t.person) && (
            <optgroup label="Props and set">
              {targets.filter((t) => !t.person).map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </optgroup>
          )}
          {value && !targets.some((t) => t.value === value) && <option value={value}>(not in this scene)</option>}
        </select>
      </label>
      <p className="hint-text">The light keeps facing what it points at, whenever either moves.</p>
    </>
  );
}

type Framing = 'none' | 'one' | 'two' | 'object';

function CameraSection({ item, sceneItems, actors, onUpdate }: Pick<Props, 'item' | 'sceneItems' | 'actors' | 'onUpdate'>) {
  const cam = item.camera;
  const inScene = actors.filter((a) => sceneItems.some((i) => i.actorId === a.id));
  const framing: Framing = cam?.twoShot ? 'two' : cam?.focusActorId ? 'one' : cam?.focusItemId ? 'object' : 'none';
  // Things a camera can hold on besides people: props and set pieces.
  const objects = sceneItems.filter((i) => !i.hidden && !i.wall && !i.inWall && (i.kind === 'prop' || i.kind === 'set') && modeOf(i) !== 'camera');
  const setCam = (patch: Partial<NonNullable<Item['camera']>>) => onUpdate({ camera: { ...cam, ...patch } });
  const choose = (f: Framing) => {
    // Following something sets the tilt; one left by hand would come back later.
    const pitchDeg = f === 'none' ? cam?.pitchDeg : undefined;
    if (f === 'none') setCam({ focusActorId: undefined, twoShot: undefined, focusItemId: undefined });
    if (f === 'one') setCam({ pitchDeg, twoShot: undefined, focusItemId: undefined, focusActorId: cam?.focusActorId ?? inScene[0]?.id });
    if (f === 'two' && inScene.length >= 2) setCam({ pitchDeg, focusActorId: undefined, focusItemId: undefined, twoShot: [inScene[0]!.id, inScene[1]!.id] });
    if (f === 'object' && objects.length) setCam({ pitchDeg, focusActorId: undefined, twoShot: undefined, focusItemId: cam?.focusItemId ?? objects[0]!.id });
  };
  const who = (value: string | undefined, onChange: (id: string) => void, label: string, exclude?: string) => (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      {inScene
        .filter((a) => a.id !== exclude)
        .map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      {value && !inScene.some((a) => a.id === value) && <option value={value}>(not in this scene)</option>}
    </select>
  );
  return (
    <>
      <Section title="View">
        <CameraView cam={item} items={sceneItems} actors={actors} />
      </Section>
      <LensSection item={item} sceneItems={sceneItems} onUpdate={onUpdate} />
      <Section title="Teleprompter">
        <label className="field toggle">
          <span className="field-label">Teleprompter on this camera</span>
          <input type="checkbox" checked={hasPrompter(item)} onChange={(e) => onUpdate({ catalogId: e.target.checked ? GENERIC.prompterCamera : GENERIC.camera })} />
        </label>
      </Section>
      <Section title="Framing">
        <div className="segmented" role="radiogroup" aria-label="Framing">
          <button role="radio" aria-checked={framing === 'none'} onClick={() => choose('none')}>
            Free
          </button>
          <button role="radio" aria-checked={framing === 'one'} disabled={!inScene.length && framing !== 'one'} onClick={() => choose('one')}>
            One person
          </button>
          <button role="radio" aria-checked={framing === 'two'} disabled={inScene.length < 2 && framing !== 'two'} onClick={() => choose('two')}>
            Two shot
          </button>
          <button role="radio" aria-checked={framing === 'object'} disabled={!objects.length && framing !== 'object'} onClick={() => choose('object')}>
            Object
          </button>
        </div>
        {framing === 'object' && (
          <>
            <select aria-label="Camera focus on object" value={cam?.focusItemId} onChange={(e) => setCam({ focusItemId: e.target.value })}>
              {objects.map((o) => (
                <option key={o.id} value={o.id}>
                  {displayLabel(o, actors) || itemName(o)}
                </option>
              ))}
              {cam?.focusItemId && !objects.some((o) => o.id === cam.focusItemId) && <option value={cam.focusItemId}>(not in this scene)</option>}
            </select>
            <p className="hint-text">The camera keeps facing it (a product, a prop) whenever either moves.</p>
          </>
        )}
        {framing === 'one' && (
          <>
            {who(cam?.focusActorId, (focusActorId) => setCam({ focusActorId }), 'Camera focus on')}
            <div className="segmented" role="radiogroup" aria-label="Place in frame">
              <button role="radio" aria-checked={!cam?.centered} onClick={() => setCam({ centered: undefined })}>
                Rule of thirds
              </button>
              <button role="radio" aria-checked={!!cam?.centered} onClick={() => setCam({ centered: true })}>
                Centered
              </button>
            </div>
            <p className="hint-text">
              {cam?.centered
                ? 'The camera keeps this person in the middle of the frame.'
                : 'The camera keeps this person a third of the way in, with the open side where they look. Facing the camera, or with a green screen, they are centered.'}
            </p>
          </>
        )}
        {framing === 'two' && cam?.twoShot && (
          <>
            {who(cam.twoShot[0], (id) => setCam({ twoShot: [id, cam.twoShot![1]] }), 'First person', cam.twoShot[1])}
            {who(cam.twoShot[1], (id) => setCam({ twoShot: [cam.twoShot![0], id] }), 'Second person', cam.twoShot[0])}
            <p className="hint-text">
              {cam.zoom
                ? 'Aims between them and zooms to fit both. If the widest end of the zoom still can\'t fit them, the camera moves back.'
                : 'Aims between them. With a prime lens the camera moves back when they don\'t both fit.'}
            </p>
          </>
        )}
        {inScene.length < 2 && framing === 'none' && <p className="hint-text">Place two people in this scene for a two shot.</p>}
      </Section>
    </>
  );
}

function LightSection({
  item,
  gear,
  sceneItems,
  actors,
  setLight,
  onUpdate,
}: {
  item: Item;
  gear: GearScope;
  sceneItems: Item[];
  actors: Actor[];
  setLight: (p: Partial<LightProps>) => void;
  onUpdate: Props['onUpdate'];
}) {
  const fixture = itemFixture(item);
  /** Lights that focus: flood and spot angles. Others: how narrow or wide the beam can be set. */
  const zoom = zoomRange(item);
  const range = beamRange(item);
  const [picking, setPicking] = useState(!fixture);
  const pick = (f: Fixture) => {
    // A new fixture keeps only the modifiers that still fit it.
    const fits = new Set(modifiersFor(f, MODIFIERS).map((m) => m.id));
    onUpdate({
      catalogId: f.id,
      light: { ...item.light, lampW: undefined, modifierIds: (item.light?.modifierIds ?? []).filter((id) => fits.has(id)) },
    });
    setPicking(false);
  };

  return (
    <>
      <Section title="Fixture">
        {fixture && !picking ? (
          <>
            <FixtureCard f={fixture} />
            <button className="btn" onClick={() => setPicking(true)}>
              Change fixture
            </button>
          </>
        ) : (
          <>
            <p className="hint-text">Pick the real light to get its power, weight and the modifiers that fit it.</p>
            <FixtureSearch onPick={pick} gear={gear} keepId={fixture?.id} />
            {fixture && (
              <button className="btn" onClick={() => setPicking(false)}>
                Cancel
              </button>
            )}
          </>
        )}
      </Section>

      <ModifierSection item={item} fixture={fixture} gear={gear} setLight={setLight} onUpdate={onUpdate} />
      {item.light?.onPole ? (
        <Section title="Grip / stand">
          <p>On a goal post, hanging from its pole.</p>
          <button id="off-pole" className="btn" onClick={() => onUpdate(offPole(item, sceneItems))}>
            Take off the goal post
          </button>
          <p className="hint-text">Drag it along the pole on the plan, or pull it away: it gets its own stand back.</p>
        </Section>
      ) : (
        <>
          <RigSection item={item} setLight={setLight} />
          {fixture && <StandSection item={item} gear={gear} setLight={setLight} />}
        </>
      )}

      <Section title="Aim">
        <PointAt item={item} sceneItems={sceneItems} actors={actors} setLight={setLight} />
      </Section>

      <ColorSection item={item} setLight={setLight} />

      {canSkirt(item) && (
        <Section title="Skirt">
          <SkirtControl down={item.light?.skirt} onChange={(skirt) => setLight({ skirt })} />
          <p className="hint-text">
            Each quarter of the skirt lowers on its own. Where it's down the light only reaches the floor straight below; all four down
            gives a pool of light under the {lightStyle(item) === 'balloon' ? 'balloon' : 'lantern'}.
          </p>
        </Section>
      )}

      {lightStyle(item) === 'tube' && (
        <Section title="Tube position">
          <div className="segmented" role="radiogroup" aria-label="Tube position">
            {([false, true] as const).map((lying) => (
              <button key={String(lying)} id={lying ? 'tube-lying' : 'tube-upright'} role="radio" aria-checked={!!item.light?.lying === lying} onClick={() => setLight({ lying: lying || undefined })}>
                {lying ? 'Lying' : 'Upright'}
              </button>
            ))}
          </div>
        </Section>
      )}

      <Section title="Beam">
        {zoom ? (
          <label className="field">
            <span className="field-label">Flood – spot</span>
            <span className="spot-flood">
              <span className="spot-end">{zoom[0]}°</span>
              <input
                type="range"
                aria-label="Flood to spot"
                min={0}
                max={100}
                step={1}
                value={item.light?.spotPct ?? (item.light?.beamDeg ? Math.round(((zoom[0] - beamDegOf(item)) / (zoom[0] - zoom[1])) * 100) : 0)}
                onChange={(e) => setLight({ spotPct: Number(e.target.value), beamDeg: undefined })}
              />
              <span className="spot-end">{zoom[1]}°</span>
              <span className="num spot-deg">{Math.round(beamDegOf(item))}°</span>
            </span>
          </label>
        ) : range ? (
          <label className="field">
            <span className="field-label">Beam angle</span>
            <span className="spot-flood">
              <span className="spot-end">{range[0]}°</span>
              <input
                type="range"
                aria-label="Beam angle"
                min={range[0]}
                max={range[1]}
                step={1}
                value={Math.round(Math.min(range[1], Math.max(range[0], beamDegOf(item))))}
                onChange={(e) => setLight({ beamDeg: Number(e.target.value) })}
              />
              <span className="spot-end">{range[1]}°</span>
              <span className="num spot-deg">{Math.round(beamDegOf(item))}°</span>
            </span>
          </label>
        ) : (
          <p className="hint-text">Lights all round (360°).</p>
        )}
        <label className="field">
          <span className="field-label">Throw</span>
          <LengthInput label="Throw" cm={item.light?.throwCm ?? DEFAULT_THROW_CM} min={50} step={50} onCm={(v) => setLight({ throwCm: v })} />
        </label>
        {beamReach(item, sceneItems) > (item.light?.throwCm ?? DEFAULT_THROW_CM) && (
          <p className="hint-text">Drawn to {small(Math.round(beamReach(item, sceneItems) / 10) * 10)} so it reaches 15% past the nearest person in the beam.</p>
        )}
      </Section>

      <ShadowSection item={item} sceneItems={sceneItems} />

      <Section title="Power">
        <label className="field">
          <span className="field-label">Circuit</span>
          <select aria-label="Circuit" value={item.light?.circuit ?? ''} onChange={(e) => setLight({ circuit: e.target.value || undefined })}>
            <option value="">No circuit</option>
            {(() => {
              const names = [...new Set(sceneItems.map((i) => i.light?.circuit).filter((c): c is string => !!c))].sort();
              const next = circuitName(names.length);
              return [...names.map((n) => <option key={n} value={n}>Circuit {n}</option>), <option key="new" value={next}>New: circuit {next}</option>];
            })()}
          </select>
        </label>
        <p className="hint-text">
          {lightWatts(item).w} W{lightWatts(item).estimated ? (countedAs(item) ? ` (a stand-in, counted as ${countedAs(item)!.brand} ${countedAs(item)!.model})` : ' (typical for this kind of light)') : ''}. Tap the power total at the bottom for every circuit's load.
        </p>
      </Section>
    </>
  );
}

/** Colour: what the light can do, what it's set to, and gels. */
function ColorSection({ item, setLight }: { item: Item; setLight: (p: Partial<LightProps>) => void }) {
  const l = item.light ?? {};
  const { kind, guessed } = colorKindOf(item);
  const range = KIND_RANGE[kind];
  const out = lightColor(item);
  const hsi = kind === 'rgb' && l.colorMode === 'hsi';
  const cct = Math.min(range.max, Math.max(range.min, l.cct ?? (kind === 'tungsten' ? 3200 : 5600)));
  const gels = (l.gels ?? []).map((id) => gelById(id)).filter((g): g is Gel => !!g);
  const setCct = (v: number) => setLight({ cct: Math.round(Math.min(range.max, Math.max(range.min, v)) / 50) * 50 });
  return (
    <Section title="Colour">
      <div className="color-out">
        <span className="swatch big" style={{ background: rgbCss(out.rgb) }} aria-hidden="true" />
        <span>
          <strong>{out.label}</strong>
          <span className="muted"> · the beam on the plan shows this colour</span>
        </span>
      </div>
      <label className="field">
        <span className="field-label">Type</span>
        <select
          aria-label="Colour type"
          value={l.colorKind ?? ''}
          onChange={(e) => setLight({ colorKind: (e.target.value || undefined) as LightProps['colorKind'] })}
        >
          <option value="">{`${COLOR_KIND_LABEL[guessed ? kind : colorKindOf({ ...item, light: { ...l, colorKind: undefined } }).kind]} · auto`}</option>
          {(Object.keys(COLOR_KIND_LABEL) as ColorKind[]).map((k) => (
            <option key={k} value={k}>
              {COLOR_KIND_LABEL[k]}
            </option>
          ))}
        </select>
      </label>
      {kind === 'rgb' && (
        <div className="segmented" role="radiogroup" aria-label="Colour mode">
          <button role="radio" aria-checked={!hsi} onClick={() => setLight({ colorMode: 'cct' })}>
            Colour temp
          </button>
          <button role="radio" aria-checked={hsi} onClick={() => setLight({ colorMode: 'hsi' })}>
            HSI
          </button>
        </div>
      )}
      {(kind === 'bicolor' || (kind === 'rgb' && !hsi)) && (
        <div className="lens-custom">
          <input
            type="range"
            className="cct-slider"
            aria-label="Colour temperature slider"
            min={range.min}
            max={range.max}
            step={50}
            value={cct}
            style={{ ['--cct-from' as string]: rgbCss(displayKelvin(range.min)), ['--cct-to' as string]: rgbCss(displayKelvin(range.max)) }}
            onChange={(e) => setCct(Number(e.target.value))}
          />
          <span className="input-unit">
            <input className="text-input num" type="number" aria-label="Colour temperature" min={range.min} max={range.max} step={50} value={cct} onChange={(e) => e.target.value !== '' && setCct(Number(e.target.value))} />
            <span className="unit">K</span>
          </span>
        </div>
      )}
      {hsi && (
        <div className="hsi">
          <ColorWheel hue={l.hue ?? 0} sat={l.sat ?? 100} onChange={(hue, sat) => setLight({ hue, sat })} />
          <div className="hsi-sliders">
            <label className="field-label">
              Hue {Math.round(l.hue ?? 0)}°
              <input type="range" className="hue-slider" aria-label="Hue" min={0} max={359} value={l.hue ?? 0} onChange={(e) => setLight({ hue: Number(e.target.value) })} />
            </label>
            <label className="field-label">
              Saturation {Math.round(l.sat ?? 100)}%
              <input type="range" aria-label="Saturation" min={0} max={100} value={l.sat ?? 100} onChange={(e) => setLight({ sat: Number(e.target.value) })} />
            </label>
            <label className="field-label">
              Intensity {l.intensityPct ?? 100}%
              <input type="range" aria-label="Intensity" min={0} max={100} value={l.intensityPct ?? 100} onChange={(e) => setLight({ intensityPct: Number(e.target.value) })} />
            </label>
          </div>
        </div>
      )}
      {kind !== 'rgb' && kind !== 'bicolor' && <p className="hint-text">Fixed colour. Add a gel to change it.</p>}

      <span className="field-label">Gels</span>
      {gels.length > 0 && (
        <ul className="row-list">
          {gels.map((g, k) => (
            <li key={`${g.id}-${k}`} className="row static">
              <span className="swatch" style={{ background: g.color }} aria-hidden="true" />
              <span className="row-main">
                <span className="row-title">{g.name}</span>
                <span className="row-sub">
                  Rosco {g.number}
                  {g.mired ? ` · ${g.mired > 0 ? '+' : ''}${g.mired} mired` : ''}
                </span>
              </span>
              <button className="icon-btn" aria-label={`Remove ${g.name}`} onClick={() => setLight({ gels: (l.gels ?? []).filter((_, i) => i !== k) })}>
                <IconClose />
              </button>
            </li>
          ))}
        </ul>
      )}
      <select aria-label="Add a gel" value="" onChange={(e) => e.target.value && setLight({ gels: [...(l.gels ?? []), e.target.value] })}>
        <option value="">+ Add a Rosco gel…</option>
        {(Object.keys(GEL_GROUP_LABEL) as GelGroup[]).map((grp) => (
          <optgroup key={grp} label={GEL_GROUP_LABEL[grp]}>
            {GELS.filter((g) => g.group === grp).map((g) => (
              <option key={g.id} value={g.id}>
                {g.number} {g.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <p className="hint-text">CTO and CTB shift the colour temperature; green/magenta and colour gels tint the light. Dense gels make the beam dimmer.</p>
    </Section>
  );
}

/** Hue around the circle, saturation from the centre (white) out. */
function ColorWheel({ hue, sat, onChange }: { hue: number; sat: number; onChange: (hue: number, sat: number) => void }) {
  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - (r.left + r.width / 2);
    const y = e.clientY - (r.top + r.height / 2);
    const h = ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360;
    const s = Math.min(1, Math.hypot(x, y) / (r.width / 2));
    onChange(Math.round(h), Math.round(s * 100));
  };
  const a = (hue * Math.PI) / 180;
  const rr = (sat / 100) * 50;
  return (
    <div
      className="color-wheel"
      role="slider"
      aria-label="Colour wheel"
      aria-valuetext={`Hue ${hue}°, saturation ${sat}%`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        pick(e);
      }}
      onPointerMove={(e) => e.buttons && pick(e)}
    >
      <span className="color-wheel-dot" style={{ left: `${50 + Math.sin(a) * rr}%`, top: `${50 - Math.cos(a) * rr}%`, background: rgbCss(hsToRgb(hue, sat / 100)) }} />
    </div>
  );
}

/** What this item hangs on, and what hangs on it. */
function AttachSection({ item, sceneItems, actors, onUpdate }: { item: Item; sceneItems: Item[]; actors: Actor[]; onUpdate: Props['onUpdate'] }) {
  const parent = item.attachedTo ? sceneItems.find((i) => i.id === item.attachedTo!.to) : undefined;
  const children = sceneItems.filter((i) => i.attachedTo?.to === item.id);
  const name = (i: Item) => (isMeter(i) ? meterName(i, sceneItems, actors) : displayLabel(i, actors) || itemName(i));
  if (!parent && !children.length) {
    if (item.wall || item.inWall) return null;
    return (
      <Section title="Attach">
        <p className="hint-text">Drag Link (in the bar over the selection) onto anything to attach it, or tap Link and then tap the target; they then move and turn as one.</p>
      </Section>
    );
  }
  return (
    <Section title="Attached">
      <ul className="row-list">
        {parent && (
          <li className="row static">
            <span className="row-main">
              <span className="row-title">On {name(parent)}</span>
              <span className="row-sub">{isMeter(item) ? 'Reads the light on it, wherever the meter sits. Rotate (R) swings it around' : 'Moves and turns with it'}</span>
            </span>
            <button id="insp-detach" className="btn" onClick={() => onUpdate({ attachedTo: undefined })}>
              Detach
            </button>
          </li>
        )}
        {children.map((c) => (
          <li key={c.id} className="row static">
            <span className="row-main">
              <span className="row-title">{name(c)}</span>
              <span className="row-sub">Attached here</span>
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

const METER_STOPS = ['1', '1.4', '2', '2.8', '4', '5.6', '8', '11', '16', '22', '32'];
const meterZone = (k: number) => (k < 1 || k >= 9 ? 'red' : k < 2 || k >= 8 ? 'amber' : 'green');

/** The meter's screen and settings: camera (ISO, frame rate, shutter), stop increments, lux or fc; then each light's share. */
function MeterSection({
  item,
  sceneItems,
  actors,
  camera,
  sun,
  onUpdate,
}: {
  item: Item;
  sceneItems: Item[];
  actors: Actor[];
  camera: CameraSettings;
  sun?: Sun;
  onUpdate: Props['onUpdate'];
}) {
  const r = meterReadings(sceneItems, camera, sun).find((x) => x.meterId === item.id);
  const holder = item.attachedTo ? sceneItems.find((i) => i.id === item.attachedTo!.to) : undefined;
  if (!r) return null;
  const c = r.config;
  const set = (patch: Partial<NonNullable<Item['meter']>>) => onUpdate({ meter: { ...item.meter, ...patch } });
  const num = (label: string, key: 'iso' | 'fps' | 'shutterDeg', unit: string, min: number, max: number) => (
    <label className="field">
      <span className="field-label">{label}</span>
      <span className="input-unit">
        <input
          className="text-input num"
          type="number"
          aria-label={label}
          min={min}
          max={max}
          value={c[key]}
          onChange={(e) => e.target.value !== '' && set({ [key]: Math.min(max, Math.max(min, Number(e.target.value))) })}
        />
        <span className="unit">{unit}</span>
      </span>
    </label>
  );
  const parts = stopParts(r.tStop, c.step);
  const none = r.contributions.length === 0;
  const at = Math.min(10, Math.max(0, Math.log2(Math.max(0.5, r.tStop) ** 2)));
  return (
    <Section title="Light meter">
      {holder && <p className="hint-text">The light on {displayLabel(holder, actors) || itemName(holder)}: an attached meter reads what it hangs on, wherever it sits.</p>}
      <div className="meter-screen" aria-label={`Reading approximately ${r.tStopLabel}`}>
        <div className="ms-head">
          <span>{c.fps} fps</span>
          <span>ISO {c.iso}</span>
          <span>{c.shutterDeg}° · {shutterSpeed(c.fps, c.shutterDeg)}</span>
        </div>
        <div className="ms-main">
          <span className="ms-t">T</span>
          <span className="ms-big">{none ? '—' : parts.under ? '<1' : parts.over ? '>32' : parts.base}</span>
          {!none && parts.frac && <span className="ms-frac">{parts.frac}</span>}
          <span className="ms-side">
            {!none && c.unit !== 'off' && <span className="ms-level">≈ {(c.unit === 'fc' ? r.footCandles : r.lux).toLocaleString()} {c.unit === 'fc' ? 'fc' : 'lx'}</span>}
            {none && <span className="ms-level">no light</span>}
            <span className="ms-approx">approximately</span>
          </span>
        </div>
        <div className="ms-scale">
          {METER_STOPS.slice(0, -1).map((s, k) => (
            <span key={s} className={`ms-seg ${meterZone(k)}`} />
          ))}
          {!none && <span className="ms-needle" style={{ left: `${(at / 10) * 100}%` }} />}
        </div>
        <div className="ms-ticks">
          {METER_STOPS.map((s) => (
            <span key={s}>{s}</span>
          ))}
        </div>
        {r.ratio && !none && <div className="ms-foot">key:fill {r.ratio}</div>}
      </div>
      {num('ISO', 'iso', '', 50, 25600)}
      {num('Frame rate', 'fps', 'fps', 1, 240)}
      {num('Shutter angle', 'shutterDeg', '°', 1, 360)}
      <label className="field">
        <span className="field-label">Shows stops in</span>
        <select aria-label="Stop increments" value={c.step} onChange={(e) => set({ step: e.target.value as typeof c.step })}>
          <option value="third">Thirds (⅓)</option>
          <option value="half">Halves (½)</option>
          <option value="quarter">Quarters (¼)</option>
        </select>
      </label>
      <label className="field">
        <span className="field-label">Light level</span>
        <select aria-label="Light level unit" value={c.unit} onChange={(e) => set({ unit: e.target.value as typeof c.unit })}>
          <option value="lux">Lux (lx)</option>
          <option value="fc">Foot-candles (fc)</option>
          <option value="off">Don't show</option>
        </select>
      </label>
      {!none && (
        <ul className="row-list">
          {r.contributions.map((x) => {
            const l = sceneItems.find((i) => i.id === x.lightId);
            return (
              <li key={x.lightId} className="row static">
                <span className="row-main">
                  <span className="row-title">
                    {l ? lightName(l) : x.lightId === DAYLIGHT_ID ? 'Daylight (windows)' : x.lightId.endsWith('~bounce') ? `Bounce off ${itemName(sceneItems.find((i) => bounceId(i.id) === x.lightId) ?? sceneItems[0]!)}` : x.lightId.includes('~mirror~') ? `Mirror (${lightName(sceneItems.find((i) => i.id === x.lightId.split('~mirror~')[1]) ?? sceneItems[0]!)})` : '?'} {x.lightId === r.keyId && r.contributions.length > 1 ? <span className="chip">Key</span> : null}
                  </span>
                  <span className="row-sub">
                    ≈ {c.unit === 'fc' ? `${Math.round(x.lux / 10.764)} fc` : `${Math.round(x.lux)} lux`}
                    {x.blocked ? ' · partly blocked' : ''}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="hint-text">
        Approximate: a planning simulation from each light's power, beam, distance and height, modifiers, gels, diffusion and anything in the way. Meter
        it on set.
      </p>
    </Section>
  );
}

/** Blocking: marks 1, 2, 3… and which one they're on. */
function BlockingSection({ item, onUpdate }: { item: Item; onUpdate: Props['onUpdate'] }) {
  const marks = marksOf(item);
  const at = item.blocking?.at ?? 0;
  return (
    <Section title="Blocking">
      {marks.length > 0 && (
        <ul className="row-list">
          {marks.map((_, k) => (
            <li key={k} className="row static">
              <span className="row-main">
                <span className="row-title">Mark {k + 1}</span>
                <span className="row-sub">{k === at ? 'Standing here now' : ''}</span>
              </span>
              {k !== at && (
                <button className="btn" onClick={() => onUpdate(goToMark(item, k))}>
                  Go to
                </button>
              )}
              <button className="icon-btn" aria-label={`Remove mark ${k + 1}`} onClick={() => onUpdate(removeMark(item, k))}>
                <IconClose />
              </button>
            </li>
          ))}
        </ul>
      )}
      <button className="btn" onClick={() => onUpdate(addMark(item))}>
        + Add a mark
      </button>
      <p className="hint-text">
        Marks are joined by a numbered path on the plan; drag them to place them. "Go to" moves this person there, and cameras, lights,
        readings and shadows follow.
      </p>
    </Section>
  );
}


/** A note's text, colour and size. */
function NoteSection({ item, onUpdate }: { item: Item; onUpdate: Props['onUpdate'] }) {
  const note = item.note ?? { text: '' };
  const { shape, w, d } = itemLook(item);
  const setNote = (patch: Partial<NonNullable<Item['note']>>) => onUpdate({ note: { ...note, ...patch } });
  const size = (label: string, value: number, set: (v: number) => void) => (
    <label className="field">
      <span className="field-label">{label}</span>
      <LengthInput label={label} cm={value} min={10} step={10} onCm={set} />
    </label>
  );
  const isDraw = shape === 'note-draw';
  const toggle = (label: string, on: boolean, set: (v: boolean) => void) => (
    <label className="field toggle">
      <span className="field-label">{label}</span>
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
    </label>
  );
  return (
    <Section title={isDraw ? 'Drawing' : shape === 'note-arrow' ? 'Arrow' : 'Note'}>
      {!isDraw && (
        <label className="field stack">
          <span className="field-label">{shape === 'note-arrow' ? 'Label' : 'Text'}</span>
          <textarea className="text-input" rows={2} aria-label="Note text" value={note.text} onChange={(e) => setNote({ text: e.target.value })} />
        </label>
      )}
      <div className="field">
        <span className="field-label">Colour</span>
        <div className="swatches">
          {NOTE_COLORS.map((c) => (
            <button key={c} className={`swatch-btn ${(note.color ?? NOTE_DEFAULT_COLOR) === c ? 'on' : ''}`} style={{ background: c }} aria-label={`Colour ${c}`} aria-pressed={(note.color ?? NOTE_DEFAULT_COLOR) === c} onClick={() => setNote({ color: c })} />
          ))}
        </div>
      </div>
      {shape === 'note-arrow' && (
        <label className="field">
          <span className="field-label">Shape</span>
          <select className="text-input" aria-label="Arrow shape" value={note.arrow ?? 'straight'} onChange={(e) => setNote({ arrow: e.target.value as ArrowStyle })}>
            {ARROW_STYLES.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {!isDraw && (
        <label className="field">
          <span className="field-label">Text size</span>
          <span className="input-unit">
            <input className="text-input num" type="number" min={8} max={200} aria-label="Text size" value={note.fontSize ?? 24} onChange={(e) => setNote({ fontSize: Math.min(200, Math.max(8, Number(e.target.value) || 24)) })} />
          </span>
        </label>
      )}
      {toggle(isDraw ? 'Edge' : 'Text outline', note.outline !== false, (on) => setNote({ outline: on }))}
      {!isDraw && toggle('Background', !!note.background, (on) => setNote({ background: on }))}
      {isDraw && (
        <label className="field">
          <span className="field-label">Line width</span>
          <LengthInput label="Line width" cm={note.strokeCm ?? 4} min={0.5} step={0.5} onCm={(v) => setNote({ strokeCm: v })} />
        </label>
      )}
      {shape === 'note-area' && (
        <>
          {size('Width', w, (v) => onUpdate({ sizeCm: { w: v, d } }))}
          {size('Depth', d, (v) => onUpdate({ sizeCm: { w, d: v } }))}
        </>
      )}
      {shape === 'note-arrow' && size('Length', d, (v) => onUpdate({ sizeCm: { w, d: v } }))}
      {shape === 'note-text' && size('Box width', w, (v) => onUpdate({ sizeCm: { w: v, d: item.sizeCm?.d ?? 40 } }))}
      {shape === 'note-text' && <p className="hint-text">The box grows with the text; set its width and the text wraps to fit.</p>}
      {shape === 'note-arrow' && <p className="hint-text">Use the Rotate tool (R) to point it. Its label stays upright whichever way it points.</p>}
    </Section>
  );
}

const m = (cm: number) => dist(cm);

/** What a light does through diffusion, in a sentence or two. */
function diffusionText(src: NonNullable<ReturnType<typeof lightSource>>): string | null {
  if (!src.frameId || src.litCm == null) return null;
  const scatter = (src.scatter ?? 1) >= 0.9 ? 'it scatters fully, so the whole lit patch glows evenly' : 'it is light diffusion, so a hot spot and some hard shadow show through';
  return `From ${m(src.frameDistCm ?? 0)} back, the beam lights about ${small(src.litCm)} of the frame; ${scatter}.`;
}

/** For a diffusion frame: how soft each light through it is on its subject. */
function FrameDiffusion({ item, sceneItems }: { item: Item; sceneItems: Item[] }) {
  const through = sceneItems
    .filter((l) => l.kind === 'light' && !l.hidden)
    .map((l) => ({ l, src: lightSource(l, sceneItems) }))
    .filter((x): x is { l: Item; src: NonNullable<typeof x.src> } => x.src?.frameId === item.id);
  if (!through.length) return null;
  return (
    <div className="hint-text">
      {through.map(({ l, src }) => (
        <p key={l.id}>
          <strong className={`hardness ${src.hardness}`}>{l.light?.unitId ?? 'Light'}: {src.hardness}</strong> · lights {small(src.litCm ?? 0)} of the frame from {m(src.frameDistCm ?? 0)} back
          {src.subjectCm != null ? `, looks ${Math.round(src.apparentDeg ?? 0)}° wide from the subject ${m(src.subjectCm)} away` : ''}.
        </p>
      ))}
      <p>Softer: bring the frame closer to the subject, or pull the light back so it fills the frame. Harder: the opposite.</p>
    </div>
  );
}

const HARDNESS_TEXT = {
  hard: 'Hard: dark shadows with crisp edges.',
  medium: 'Medium: lighter shadows with soft edges.',
  soft: 'Soft: faint shadows that fade out at the edges.',
};

/** How this light's shadows look, and why; its height sets how long they are. */
function ShadowSection({ item, sceneItems }: { item: Item; sceneItems: Item[] }) {
  const src = lightSource(item, sceneItems);
  if (!src) return null;
  return (
    <Section title="Shadows">
      <p className="hint-text">
        <strong className={`hardness ${src.hardness}`}>{HARDNESS_TEXT[src.hardness]}</strong> Source about {small(src.sizeCm)} across ({src.why})
        {src.subjectCm != null ? `, ${m(src.subjectCm)} from the subject, so it looks ${Math.round(src.apparentDeg ?? 0)}° wide` : ''}.{' '}
        {diffusionText(src) ?? ''} Softness comes from how big the source looks from the subject: bigger or closer is softer, smaller or farther is harder.
        {src.frameId ? ' Bring the frame closer to the subject, or pull the light back to fill it, to soften.' : ''}
      </p>
      <p className="hint-text">Lower lights make longer shadows. Anything taller than the light (walls, flags) shadows to the end of the beam.</p>
    </Section>
  );
}

function FixtureCard({ f }: { f: Fixture }) {
  const output = measurementsOf(f.id);
  const best = bestBatteryOutputPct(f);
  const rows: [string, string][] = [
    ['Power', f.powerW != null ? `${f.powerW} W` : '?'],
    ['Head weight', kg(f.weightKg)],
    ['Power supply', f.psu.external ? `external, ${kg(f.psu.weightKg)}` : 'built in'],
    ['IP', `${f.ipRating ?? '—'}${f.psu.external ? ` / PSU ${f.psu.ipRating ?? '—'}` : ''}`],
    [
      'Battery',
      f.batteries === null ? '?' : f.batteries.length === 0 ? 'mains only' : `${f.batteries.map((b) => b.type).join(', ')}${best != null ? ` (max ${best}%)` : ''}`,
    ],
  ];
  if (f.headCableM != null) rows.push(['Head cable', dist(f.headCableM * 100, f.headCableM % 1 ? 1 : 0)]);
  return (
    <div className="card">
      <div className="card-title">
        <b>{f.model}</b> <span className="muted">{f.brand}</span>
      </div>
      <div className="tags">
        {sizeClass(f) && <span className="chip dim">{sizeClass(f)}</span>}
        {RIGGING_PICKS.has(f.id) && <span className="chip">Best for rigging</span>}
        {isWeatherSealed(f.ipRating) && <span className="chip">{isFullyWeatherSealed(f) ? 'Weather sealed' : 'Head sealed'}</span>}
      </div>
      <dl className="specs">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
        {output.length > 0 && (
          <div>
            <dt>Measured by {f.brand}</dt>
            <dd>
              {output.map((o) => (
                <span key={`${o.with}${o.deg}`} className="output-row">
                  {MEASURED_LABEL[o.with]}
                  {o.deg && o.with !== 'bare' ? ` ${Math.round(o.deg)}°` : ''}: {o.lux.toLocaleString('en')} lux at {dist(o.distM * 100, o.distM % 1 ? 1 : 0)}
                </span>
              ))}
            </dd>
          </div>
        )}
      </dl>
      {output.length === 0 && <p className="hint-text">No published output, so readings are worked out from its wattage.</p>}
    </div>
  );
}
const MEASURED_LABEL: Record<MeasuredWith, string> = { bare: 'No modifier', reflector: 'Reflector', 'fresnel-flood': 'Fresnel, flood', 'fresnel-spot': 'Fresnel, spot', flood: 'Flood', spot: 'Spot' };

const MODIFIER_TYPE_LABEL: Record<ModifierType, string> = {
  reflector: 'Reflectors',
  softbox: 'Softboxes',
  lantern: 'Lanterns',
  dome: 'Domes',
  fresnel: 'Fresnel lenses',
  projection: 'Projection lenses',
  'parallel-beam': 'Parallel beam',
  grid: 'Grids',
  barndoors: 'Barn doors',
  diffusion: 'Diffusion',
  skirt: 'Skirts',
  adapter: 'Adapters',
  other: 'Other',
};
const modifierName = (m: Modifier) => (m.brand ? `${m.brand} ${m.model} · ${kg(m.weightKg)}` : m.model);

function ModifierOptions({ list }: { list: Modifier[] }) {
  const types = (Object.keys(MODIFIER_TYPE_LABEL) as ModifierType[]).filter((t) => list.some((m) => m.type === t));
  const options = (ms: Modifier[]) =>
    ms.map((m) => (
      <option key={m.id} value={m.id}>
        {modifierName(m)}
      </option>
    ));
  // Stand-ins have one of each, so they need no headings.
  if (list.every((m) => !m.brand)) return <>{options(list)}</>;
  return (
    <>
      {types.map((t) => (
        <optgroup key={t} label={MODIFIER_TYPE_LABEL[t]}>
          {options(list.filter((m) => m.type === t))}
        </optgroup>
      ))}
    </>
  );
}

/** What's on the front of the light: one modifier, swapped in one pick, and what goes on top of it. */
function ModifierSection({
  item,
  fixture,
  gear,
  setLight,
  onUpdate,
}: {
  item: Item;
  fixture: Fixture | undefined;
  gear: GearScope;
  setLight: (p: Partial<LightProps>) => void;
  onUpdate: Props['onUpdate'];
}) {
  const attached = itemModifiers(item);
  const ids = item.light?.modifierIds ?? [];
  const list = fixture ? limitingList(gear) : null;
  const fits = fixture
    ? modifiersFor(fixture, MODIFIERS)
        .filter((m) => ids.includes(m.id) || !list || (avail(gear, 'modifier', m.id)?.left ?? 0) > 0)
        .sort((a, b) => (a.weightKg ?? 99) - (b.weightKg ?? 99))
    : standInModifiers(item.catalogId);
  const cob = isCobStandIn(item);
  const main = [...attached].reverse().find(isMainModifier);
  const mains = fits.filter(isMainModifier);
  if (main && !mains.includes(main)) mains.push(main);
  const extras = attached.filter((m) => m !== main);
  const addable = doorsOnLens(item, fits).filter((m) => !isMainModifier(m) && !ids.includes(m.id));
  const rig = itemRigWeightKg(item);
  // Stand-ins that take nothing (a practical lamp, a balloon) have nothing to show here.
  if (!fixture && !cob && !fits.length && !attached.length) return null;

  return (
    <Section title="Attach modifier">
      {cob ? (
        <select id="light-modifier" aria-label="Attach modifier" value={item.catalogId} onChange={(e) => onUpdate(withCobHead(item, e.target.value))}>
          {COB_HEADS.map((h) => (
            <option key={h.catalogId} value={h.catalogId}>
              {h.name}
            </option>
          ))}
        </select>
      ) : (
        mains.length > 0 && (
          <select id="light-modifier" aria-label="Attach modifier" value={main?.id ?? ''} onChange={(e) => setLight(withMainModifier(item, e.target.value || undefined))}>
            <option value="">None</option>
            <ModifierOptions list={mains} />
          </select>
        )
      )}
      {extras.map((m) => (
        <div key={m.id} className="attached">
          <span>
            {m.model} {m.brand && <span className="muted">{kg(m.weightKg)}</span>}
          </span>
          <button className="icon-btn" aria-label={`Remove ${m.model}`} onClick={() => setLight(withAccessory(item, m.id, false))}>
            <IconClose />
          </button>
        </div>
      ))}
      {addable.length > 0 && (
        <select id="light-accessory" value="" onChange={(e) => e.target.value && setLight(withAccessory(item, e.target.value, true))} aria-label="Add grid, barn doors or other accessory">
          <option value="">+ Add {addable.every((m) => m.type === 'grid') ? 'a grid' : addable.some((m) => m.type === 'barndoors') ? (addable.every((m) => m.type === 'barndoors') ? 'barn doors' : 'grid, barn doors…') : 'a grid or other accessory'}</option>
          <ModifierOptions list={addable} />
        </select>
      )}
      {fixture && fits.length === 0 && !attached.length && (
        <p className="hint-text">
          {list ? 'No modifiers left on the gear list that fit this light.' : `No catalogued modifiers fit this light${fixture.mount ? ` (${fixture.mount} mount)` : ''}.`}
        </p>
      )}
      {fixture && (
        <div className="rig-weight">
          <span>Rig weight (head + modifiers)</span>
          <b>{kg(rig)}</b>
        </div>
      )}
      {fixture && rig === null && <p className="hint-text">A weight is missing from the catalogue, so the total is unknown.</p>}
    </Section>
  );
}

/** What the light is mounted on: straight on its stand, or hung from an arm beside it. */
/** Colours to pick from, and any other one. `slide`: from the picker, while it's being dragged about. */
function Paints({ label, custom, colors, value, onPick }: { label: string; custom: string; colors: readonly (readonly [string, string])[]; value: string; onPick: (color: string, slide: boolean) => void }) {
  return (
    <div className="swatches" role="radiogroup" aria-label={label}>
      {colors.map(([c, name]) => (
        <button key={c} role="radio" aria-checked={value === c} aria-label={name} title={name} className="swatch" style={{ background: c }} onClick={() => onPick(c, false)} />
      ))}
      <label className={`swatch custom ${colors.some(([c]) => c === value) ? '' : 'on'}`} title="Custom colour">
        <input type="color" value={value} onChange={(e) => onPick(e.target.value, true)} aria-label={custom} />
      </label>
    </div>
  );
}

/** A rug's pattern, colour and size. */
function RugSection({ item, onUpdate }: Pick<Props, 'item' | 'onUpdate'>) {
  const { pattern, color } = rugOf(item);
  const { w, d } = itemLook(item);
  return (
    <Section title="Rug">
      <div className="rug-patterns" role="radiogroup" aria-label="Rug pattern">
        {RUG_PATTERNS.map(([p, name]) => (
          <button key={p} role="radio" aria-checked={pattern === p} onClick={() => onUpdate({ rug: { ...item.rug, pattern: p } })}>
            <RugThumb pattern={p} color={color} />
            {name}
          </button>
        ))}
      </div>
      <div className="field top">
        <span className="field-label">Colour</span>
        <Paints label="Rug colour" custom="Custom rug colour" colors={RUG_COLORS} value={color} onPick={(c, slide) => onUpdate({ rug: { ...item.rug, color: c } }, slide ? 'rug-color' : undefined)} />
      </div>
      <label className="field">
        <span className="field-label">Width</span>
        <LengthInput label="Width" cm={w} min={40} max={1000} onCm={(v) => onUpdate({ sizeCm: { w: v, d } })} />
      </label>
      <label className="field">
        <span className="field-label">Length</span>
        <LengthInput label="Length" cm={d} min={40} max={1000} onCm={(v) => onUpdate({ sizeCm: { w, d: v } })} />
      </label>
    </Section>
  );
}

function RugThumb({ pattern, color }: { pattern: RugPattern; color: string }) {
  const src = useMemo(() => rugCanvas({ pattern, color, w: 150, d: 110 }, 150).toDataURL(), [pattern, color]);
  return <img src={src} alt="" />;
}

/** A backdrop's paper: key colours at one tap, pattern, colour, and how big it hangs. */
function BackdropSection({ item, onUpdate, onSlideEnd }: Pick<Props, 'item' | 'onUpdate' | 'onSlideEnd'>) {
  const { pattern, color, paper, w, h, sweep } = backdropOf(item);
  const set = (p: Partial<NonNullable<Item['backdrop']>>, slide?: string) => onUpdate({ backdrop: { ...item.backdrop, ...p } }, slide);
  const ends = { onPointerUp: onSlideEnd, onBlur: onSlideEnd };
  const slider = (name: string, [min, max]: readonly [number, number], value: number, onCm: (cm: number) => void, stepCm = 10) => (
    <label className="field">
      <span className="field-label">{name}</span>
      <span className="spot-flood">
        <input type="range" aria-label={name} min={min} max={max} step={stepCm} value={value} onChange={(e) => onCm(Number(e.target.value))} {...ends} />
        <span className="num spot-deg">{dist(value)}</span>
      </span>
    </label>
  );
  return (
    <Section title="Backdrop">
      <label className="check-row">
        <input type="checkbox" id="backdrop-paper" checked={paper} onChange={(e) => set({ bare: e.target.checked ? undefined : true })} />
        <span>Paper on the bar</span>
      </label>
      {paper && (
        <>
          <div className="btn-row chroma-picks" role="radiogroup" aria-label="Chroma key">
            {([['Chroma green', CHROMA_GREEN], ['Chroma blue', CHROMA_BLUE]] as const).map(([name, c]) => (
              <button key={c} className="btn" role="radio" aria-checked={pattern === 'plain' && color === c} onClick={() => set({ pattern: 'plain', color: c })}>
                <i style={{ background: c }} />
                {name}
              </button>
            ))}
          </div>
          <div className="field top">
            <span className="field-label">Colour</span>
            <Paints label="Backdrop colour" custom="Custom backdrop colour" colors={BACKDROP_COLORS} value={color} onPick={(c, slide) => set({ color: c }, slide ? 'backdrop-color' : undefined)} />
          </div>
          <div className="rug-patterns" role="radiogroup" aria-label="Backdrop pattern">
            {BACKDROP_PATTERNS.map(([p, name]) => (
              <button key={p} role="radio" aria-checked={pattern === p} onClick={() => set({ pattern: p })}>
                <BackdropThumb pattern={p} color={color} />
                {name}
              </button>
            ))}
          </div>
        </>
      )}
      {slider(paper ? 'Paper width' : 'Bar width', PAPER_CM, w, (cm) => onUpdate({ sizeCm: { w: cm, d: itemLook(item).d } }, 'paperwidth'), 1)}
      {slider('Height', BAR_HEIGHT_CM, h, (cm) => onUpdate({ grip: { ...item.grip, heightCm: cm } }, 'barheight'))}
      {paper && slider('Out on the floor', SWEEP_CM, sweep, (cm) => set({ sweepCm: cm }, 'sweep'))}
      <p className="hint-text">Two light stands with a bar between them. The bar only holds the paper: lights don&rsquo;t snap to it.</p>
    </Section>
  );
}

function BackdropThumb({ pattern, color }: { pattern: BackdropPattern; color: string }) {
  const src = useMemo(() => pictureCanvas(backdropPicture({ pattern, color }, 190, 140, 150)).toDataURL(), [pattern, color]);
  return <img src={src} alt="" />;
}

/** A goal post's pole: how long and how high, and what hangs on it. */
function GoalPostSection({ item, sceneItems, onUpdate, onSlideEnd }: Pick<Props, 'item' | 'sceneItems' | 'onUpdate' | 'onSlideEnd'>) {
  const on = sceneItems.filter((i) => i.light?.onPole?.to === item.id);
  const kilos = Math.round(on.reduce((a, l) => a + lightWeightKg(l).kg, 0) * 10) / 10;
  const ends = { onPointerUp: onSlideEnd, onBlur: onSlideEnd };
  return (
    <Section title="Goal post">
      <label className="field">
        <span className="field-label">Pole length</span>
        <span className="spot-flood">
          <input type="range" aria-label="Pole length" min={POLE_CM[0]} max={POLE_CM[1]} step={10} value={poleCm(item)} onChange={(e) => onUpdate({ sizeCm: { w: Number(e.target.value), d: itemLook(item).d } }, 'pole')} {...ends} />
          <span className="num spot-deg">{dist(poleCm(item))}</span>
        </span>
      </label>
      <label className="field">
        <span className="field-label">Height</span>
        <span className="spot-flood">
          <input type="range" aria-label="Pole height" min={POST_HEIGHT_CM[0]} max={POST_HEIGHT_CM[1]} step={10} value={postHeightCm(item)} onChange={(e) => onUpdate({ grip: { ...item.grip, heightCm: Number(e.target.value) } }, 'poleheight')} {...ends} />
          <span className="num spot-deg">{dist(postHeightCm(item))}</span>
        </span>
      </label>
      <p className="hint-text">
        {on.length ? `${on.length} light${on.length > 1 ? 's' : ''} on the pole, about ${kilos} kg: ${on.map((l) => displayLabel(l, []) || itemName(l)).join(', ')}.` : 'No lights on it yet. Drag a light to the pole and it snaps on.'}
      </p>
      <p className="hint-text">Two combo stands with Big Ben clamps hold the pole. Pull a light away from it and it gets its own stand back.</p>
    </Section>
  );
}

function RigSection({ item, setLight }: { item: Item; setLight: (p: Partial<LightProps>) => void }) {
  const rig = rigOf(item);
  const spec = rig && RIGS[rig.type];
  return (
    <Section title="Grip / stand">
      <label className="field">
        <span className="field-label">Mounted on</span>
        <select
          id="light-rig"
          value={rig?.type ?? ''}
          onChange={(e) => setLight({ rig: e.target.value ? { type: e.target.value as RigType, side: 'left', angleDeg: rig?.angleDeg } : undefined })}
        >
          <option value="">{standKind({ ...item, light: { ...item.light, rig: undefined } }) ? 'Stand, light on top' : 'No stand'}</option>
          {(Object.keys(RIGS) as RigType[]).map((t) => (
            <option key={t} value={t}>
              {RIGS[t].name}, light hanging
            </option>
          ))}
        </select>
      </label>
      {rig && spec && (
        <>
          <div className="field">
            <span className="field-label">Stand is</span>
            <div className="segmented" role="radiogroup" aria-label="Side the stand is on">
              {(['left', 'behind', 'right'] as const).map((side) => (
                <button key={side} id={`rig-${side}`} role="radio" aria-checked={sideOf(item) === side} onClick={() => setLight({ rig: { ...item.light!.rig!, angleDeg: sideDeg(item, side) } })}>
                  {side === 'left' ? 'Left' : side === 'right' ? 'Right' : 'Behind'}
                </button>
              ))}
            </div>
          </div>
          <label className="field">
            <span className="field-label">Arm length</span>
            <span className="spot-flood">
              <input
                type="range"
                aria-label="Arm length"
                min={spec.min}
                max={spec.max}
                step={5}
                value={rig.reachCm}
                onChange={(e) => setLight({ rig: { ...item.light!.rig!, reachCm: Number(e.target.value) } })}
              />
              <span className="num spot-deg">{dist(rig.reachCm, 2)}</span>
            </span>
          </label>
          <p className="hint-text">On the plan, drag the light or the stand to place each one; the arm stretches between them. Drag the arm to move both. Turning the light leaves the stand where it is.</p>
        </>
      )}
    </Section>
  );
}

function StandSection({ item, gear, setLight }: { item: Item; gear: GearScope; setLight: (p: Partial<LightProps>) => void }) {
  const rig = itemRigWeightKg(item);
  const current = standById(item.light?.standId);
  const check = standCheck(item);
  const list = limitingList(gear);
  const options = list
    ? list.entries
        .filter((e) => e.kind === 'stand' && (avail(gear, 'stand', e.id)?.left ?? 0) > 0)
        .map((e) => standById(e.id))
        .filter((s): s is NonNullable<typeof s> => !!s)
    : standsFor(rig).slice(0, 60);
  if (current && !options.includes(current)) options.unshift(current);

  return (
    <Section title="Stand">
      <select value={current?.id ?? ''} onChange={(e) => setLight({ standId: e.target.value || undefined })} aria-label="Stand">
        <option value="">Automatic: {STAND_NAME[standKind({ ...item, light: { ...item.light, standId: undefined } }) ?? 'light']}</option>
        {options.map((s) => (
          <option key={s.id} value={s.id}>
            {s.brand} {s.model} · {kg(s.weightKg)} · max {kg(s.loadCapacityKg)} · {s.maxHeightCm == null ? '? cm' : small(s.maxHeightCm)}
          </option>
        ))}
      </select>
      <p className="hint-text">
        {list ? 'Stands left on the gear list.' : `Lightest stands that carry ${rig != null ? kg(rig) : 'this light'} are listed first.`}
      </p>
      {check === 'over' && <p className="warn">Over the stand's load capacity.</p>}
      {check === 'unknown' && <p className="hint-text">Can't check the load: a weight is unknown.</p>}
      {check === 'ok' && current && (
        <p className="ok">
          OK: {kg(rig)} on a stand rated {kg(current.loadCapacityKg)}.
        </p>
      )}
    </Section>
  );
}

/** Four skirt quarters laid out round the light (front at the top), plus all down / all up. */
function SkirtControl({ down, onChange }: { down: boolean[] | undefined; onChange: (skirt: boolean[]) => void }) {
  const cur = [0, 1, 2, 3].map((k) => !!down?.[k]);
  const all = cur.every(Boolean);
  const toggle = (k: number) => onChange(cur.map((v, j) => (j === k ? !v : v)));
  // Grid cells: front top middle, right middle right, back bottom middle, left middle left.
  const cells: Record<number, string> = { 0: 'skirt-front', 1: 'skirt-right', 2: 'skirt-back', 3: 'skirt-left' };
  return (
    <div className="skirt-control" role="group" aria-label="Skirt">
      {SKIRT_SIDES.map((side, k) => (
        <button key={side} type="button" className={`skirt-side ${cells[k]}`} aria-pressed={cur[k]} onClick={() => toggle(k)}>
          {side}
          <span className="skirt-state">{cur[k] ? 'down' : 'up'}</span>
        </button>
      ))}
      <button type="button" className="skirt-all" onClick={() => onChange(cur.map(() => !all))}>
        {all ? 'All up' : 'All down'}
      </button>
    </div>
  );
}
