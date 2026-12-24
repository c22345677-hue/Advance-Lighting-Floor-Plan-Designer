// Casting a template: its people join the project's cast, and what points at them by reference is linked.
import { attachmentFor } from '../model/attach';
import { KIND_ROLES, linkInterview, newActor, type ProjectKind } from '../model/project';
import type { Actor, CastRole, Item } from '../model/types';

/**
 * Template people join the project's cast. Their role comes from the template (interviewer,
 * interviewee) or the production type; a cast member with the same name is reused when not
 * already in the scene, otherwise a new one is created.
 */
export function castTemplateItems(
  items: Item[],
  actors: Actor[],
  scene: Item[],
  kind: ProjectKind,
  /** The template's set pieces (lights can point at them by label: "#Green screen"). */
  setItems: Item[] = [],
): { items: Item[]; added: Actor[] } {
  const added: Actor[] = [];
  const taken = new Set(scene.map((i) => i.actorId).filter(Boolean));
  const out = items.map((i) => {
    if (i.kind !== 'person') return i;
    const { label, castRole, ...rest } = i;
    const role: CastRole = castRole ?? KIND_ROLES[kind][0]!;
    const roster = [...actors, ...added];
    let actor = label ? roster.find((a) => a.name === label && !taken.has(a.id)) : undefined;
    if (!actor) {
      actor = newActor(roster, { role, name: label });
      added.push(actor);
    }
    taken.add(actor.id);
    return { ...rest, actorId: actor.id };
  });
  // Templates point cameras, lights and looks at their people as "@0", "@1"… (in the order they're listed).
  const cast = out.filter((i) => i.kind === 'person').map((i) => i.actorId!);
  const who = (ref?: string) => (ref?.startsWith('@') ? cast[Number(ref.slice(1))] : ref);
  const linked = out.map((item) => {
    let i = item;
    // Attached by label in the template ("#Dolly A"): hang it where it stands on that item.
    const onRef = i.attachedTo?.to.startsWith('#') ? [...setItems, ...out].find((x) => x.label === i.attachedTo!.to.slice(1)) : undefined;
    if (i.attachedTo?.to.startsWith('#')) i = { ...i, attachedTo: onRef ? attachmentFor(i, onRef) : undefined };
    const camRef = i.camera?.focusItemId?.startsWith('#') ? i.camera.focusItemId.slice(1) : undefined;
    if (camRef) i = { ...i, camera: { ...i.camera, focusItemId: [...setItems, ...out].find((x) => x.label === camRef)?.id } };
    const aimRef = i.light?.aimItemId?.startsWith('#') ? i.light.aimItemId.slice(1) : undefined;
    if (aimRef) i = { ...i, light: { ...i.light, aimItemId: [...setItems, ...out].find((x) => x.label === aimRef)?.id } };
    if (i.light?.aimActorId) i = { ...i, light: { ...i.light, aimActorId: who(i.light.aimActorId) } };
    const look = who(i.lookAtActorId);
    const cam = i.camera && { ...i.camera, focusActorId: who(i.camera.focusActorId), twoShot: i.camera.twoShot && (i.camera.twoShot.map(who) as [string, string]) };
    return { ...i, ...(look !== i.lookAtActorId ? { lookAtActorId: look } : {}), ...(cam ? { camera: cam } : {}) };
  });
  return { items: linkInterview(linked, [...actors, ...added]), added };
}
