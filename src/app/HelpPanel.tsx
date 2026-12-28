// Help dialog: every keyboard shortcut and mouse control, grouped by what it's for.
import { Fragment, type ReactNode } from 'react';

const isMac = typeof navigator !== 'undefined' && /Mac|iPad|iPhone/.test(navigator.platform);
const MOD = isMac ? '⌘' : 'Ctrl';

const k = (...keys: string[]) =>
  keys.map((key, i) => (
    <Fragment key={i}>
      {i > 0 && ' + '}
      <kbd>{key}</kbd>
    </Fragment>
  ));

const TOUCH = 'Touch screens';

const GROUPS: { title: string; rows: [ReactNode, string][] }[] = [
  {
    title: 'Tools and categories',
    rows: [
      [k('W'), 'Move tool: select and drag'],
      [k('R'), 'Rotate tool: select and turn'],
      [k('S'), 'Select mode on/off: tap items to add or remove them, drag on empty space to box-select'],
      [k('0'), 'All: everything can be picked and moved (the default)'],
      [<>{k('1')} – {k('5')}</>, 'Lights, Grip, Camera, Scene, Notes: add their gear, and pick only those'],
      [k('?'), 'This help'],
    ],
  },
  {
    title: 'Attaching',
    rows: [
      ['Link (selection bar)', 'Drag it onto anything to attach: a frame to a light, a meter to a person. Or tap it, then tap the target'],
      ['Ends of the selection bar', 'Drag to move the bar out of the way'],
      ['Attached items', 'Move and turn as one, around the item they hang on'],
      ['Light meter on someone', 'Reads the light on them (its own spot doesn\'t matter); Rotate (R) swings it around them'],
      ['Detach (selection bar or settings)', 'Takes it off; it stays where it is'],
    ],
  },
  {
    title: 'Groups',
    rows: [
      [<>{k(MOD, '1')} – {k(MOD, '9')}</>, 'Group the selection as group 1–9 (if the browser takes it for its tabs, add Shift)'],
      [<>{k('Shift', '1')} – {k('Shift', '9')}</>, 'Pick that group'],
      ['Groups (bottom of the side panel)', 'Tap to pick a group, + to group the selection, double-tap to name it, × to ungroup'],
      ['Click any member', 'Picks the whole group, to move or turn it as one; double-click picks just that item'],
    ],
  },
  {
    title: 'Selecting',
    rows: [
      ['Click', 'Select an item of the current category (the panel stays on adding)'],
      ['Tap near an item (touch)', 'Selects it: fingers don\'t have to land exactly on small icons'],
      ['Drag on empty space (one finger or mouse)', 'Box-select; two fingers pan and zoom'],
      ['Right-click or double-click an item', 'Open its settings in the side panel'],
      ['Configure (bar above the plan)', 'Open the settings of what is selected'],
      ['Drag on empty space', 'Box-select (only the current category)'],
      [<>{k('Shift')} + click</>, 'Add to or remove from the selection'],
      [<>{k('Shift')} + box</>, 'Add to the selection'],
      [k(MOD, 'A'), 'Select everything in the current category'],
      [k('Esc'), 'Deselect'],
    ],
  },
  {
    title: 'Editing',
    rows: [
      ['Drag a selected item', 'Move the whole selection'],
      [k(MOD, 'Z'), 'Undo'],
      [<>{k(MOD, 'Y')} or {k(MOD, 'Shift', 'Z')}</>, 'Redo'],
      [k(MOD, 'D'), 'Duplicate the selection'],
      [<>{k('Alt')} + drag</>, 'Drop a copy, leave the originals in place'],
      [<>{k('Delete')} or {k('Backspace')}</>, 'Delete the selection'],
      [<>{k('Shift')} while rotating</>, 'Turn in 15° steps (otherwise freely, settling on 0°, 45°, 90°…)'],
    ],
  },
  {
    title: 'View',
    rows: [
      ['Drag a person onto furniture', 'They stand, sit or lie on it, in the pose they are in, if it can hold them that way, and stay on it until pulled well away'],
      ['Drag a light to a goal post', 'It snaps onto the pole and slides along it; pull it well away and it gets its own stand back'],
      ['Drag a camera onto a dolly', 'It mounts on the doorway dolly’s column or the crane dolly’s arm and rides along; drag it around the crane to swing the arm, or well away to take it off'],
      ['Middle mouse drag', 'Pan'],
      [<>{k('Space')} + drag</>, 'Pan'],
      ['Mouse wheel', 'Zoom'],
      ['Two fingers', 'Pan and zoom (touch)'],
      ['Walk (top bar)', 'Walk around the set in 3D at eye level, starting where you overlook it. No camera moves. Left-click takes a light reading there (hold to sweep; click the meter to put it away; touch: the gauge button, then tap). Right-click a thing to select it, hold and drag to move it (touch: tap it, then drag it), Ctrl+Z to undo; C crouches, P saves a screenshot'],
      ['Shadow button (bottom right; phones: Layers)', 'Show or hide the shadows the lights cast'],
    ],
  },
  {
    title: 'Tools in the app',
    rows: [
      ['Gauge button (bottom right; phones: Layers)', 'Light meter: T-stop, lux and key:fill under each person'],
      ['Layers button (bottom right)', 'Show, hide or lock each category; beams on or off'],
      ['Power total (bottom bar; phones: top of the panel)', 'Circuits, breaker load and auto-assign'],
      ['Camera views on a phone', 'Small pictures in the corner: tap one for the big view, its exposure and manual control; the arrow folds them away'],
      ['Manual control (camera live view)', 'W A S D to move, Q / E down and up, mouse or a finger to pan and tilt; Esc stops'],
      ['Looks button (bottom right)', 'Keep how the lights are set as a look (day, night, a cue) and switch between them'],
      ['Camera button with a + (camera live view)', 'Keep the set-up as a shot: Reports → Shot list, printable as a storyboard'],
      ['False colour (camera live view)', 'Stops over or under middle grey, and key:fill on each face'],
      ['File → Trace a plan or photo', 'A PDF or picture under the plan, scaled from one length you know'],
      ['File → Share a link', 'The plan inside a link, to look at only'],
      ['Project → Settings', 'Metres or feet and inches'],
      ['Schedule (top bar)', 'Printable sheet: plan, lights, cameras, readings, power'],
      ['Select several, then Arrange', 'Line up, space evenly, arc around or face a person; save as a setup'],
      ['Scene → Daylight', 'Sun through the windows: direction, height, overcast'],
      ['Person → Blocking', 'Marks 1, 2, 3… and go to a mark'],
      ['Camera → View', 'Sketch of the frame, with gear in shot listed'],
    ],
  },
  {
    title: TOUCH,
    rows: [
      ['Tap', 'Select an item of the current category'],
      ['Drag a selected item', 'Move the whole selection (or turn it, with the Rotate tool on)'],
      ['Hold a finger on an item', 'Add it to the selection, or take it out'],
      ['Drag on empty space', 'Phone: move the plan (in Select mode, box-select). Tablet: box-select'],
      ['Two fingers', 'Pan and zoom'],
      ['Bar over the plan', 'Configure, duplicate, link, delete or deselect the selection'],
      ['Categories along the bottom (phone)', 'Open what is in the scene and what you can add; tap again to close. Pull the sheet up by its header for more of it, or down to close it'],
      ['Double-tap or Finish', 'End the walls being drawn'],
    ],
  },
  {
    title: 'Draw walls',
    rows: [
      ['Click', 'Place a corner'],
      ['Click the first corner', 'Close the room'],
      ['Click the end of an open wall', 'Continue that wall'],
      ['Click on a wall', 'Add a corner to it'],
      [<>Double-click, right-click or {k('Enter')}</>, 'End open walls, start another'],
      ['Right-click with nothing drawn', 'Leave the tool'],
      [k('Esc'), 'Cancel the wall being drawn, then leave the tool'],
      [<>Hold {k(MOD)}</>, 'No snapping while held'],
      [<>Hold {k('Shift')}</>, 'Angles in 15° steps'],
    ],
  },
];

/** Without a keyboard and mouse: how to use fingers first, and none of the keys and clicks. */
function forTouch(): typeof GROUPS {
  const told = new Set<string>();
  return [...GROUPS]
    .sort((a, b) => Number(b.title === TOUCH) - Number(a.title === TOUCH))
    .map((g) => ({
      ...g,
      rows: g.rows.flatMap(([how, what]): typeof g.rows => {
        if (typeof how !== 'string' || /mouse|right-click|end of the selection|ends of the selection/i.test(how)) return [];
        const tap = how.replace(/^Click/, 'Tap');
        if (told.has(tap)) return [];
        told.add(tap);
        return [[tap, what]];
      }),
    }))
    .filter((g) => g.rows.length);
}

export function HelpPanel() {
  const groups = window.matchMedia?.('(hover: none) and (pointer: coarse)').matches ? forTouch() : GROUPS;
  return (
    <div>
      {groups.map((g) => (
        <section key={g.title} className="keys-group">
          <h3 className="section-title">{g.title}</h3>
          <table className="keys">
            <tbody>
              {g.rows.map(([keys, what], i) => (
                <tr key={i}>
                  <td>{keys}</td>
                  <td>{what}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}
