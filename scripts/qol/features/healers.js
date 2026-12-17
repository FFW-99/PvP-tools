// Healers follow: units that heal (Poly, Mega, Pulsar, Quasar, Oxynoe...) keep close behind
// the player, one step away from the enemy, so they do not fly into fire and die.
// Works on any server: it only sends the normal "move here" unit command.
const L10n = require('pvp-tools/pvp/i18n');
const notify = require('pvp-tools/qol/core/logger').notify;
const interceptor = require('pvp-tools/qol/core/interceptor');

const CommandAI = Packages.mindustry.ai.types.CommandAI;
const JBool = java.lang.Boolean;
const JInt = java.lang.Integer;
const JStr = java.lang.String;

let enabled = Core.settings.getBool('pvp-healers-on', false);
let distance = Core.settings.getInt('pvp-healers-dist', 5); // tiles behind the player
let keepAway = Core.settings.getBool('pvp-healers-away', true); // stay on the far side from enemies
let disabledTypes = {};
try {
	disabledTypes = JSON.parse(Core.settings.getString('pvp-healers-off', '{}')) || {};
} catch (e) {
	disabledTypes = {};
}

const SCAN_TICKS = 25;
const ENEMY_RANGE = 70 * 8;
let timer = 0;
let lastDirX = 0,
	lastDirY = -1;
let lastTarget = null;
let lastIds = '';
let commanded = {}; // id -> true, units that this module has sent somewhere

function save() {
	Core.settings.put('pvp-healers-on', new JBool(enabled));
	Core.settings.put('pvp-healers-dist', new JInt(distance));
	Core.settings.put('pvp-healers-away', new JBool(keepAway));
	Core.settings.put('pvp-healers-off', new JStr(JSON.stringify(disabledTypes)));
	if (typeof Core.settings.forceSave === 'function') Core.settings.forceSave();
}

function isHealer(u, team, me) {
	if (!u || u.dead || u === me || u.team !== team) return false;
	if (u.isPlayer()) return false;
	let t = u.type;
	if (!t || !t.canHeal) return false;
	if (disabledTypes[t.name]) return false;
	return u.controller() instanceof CommandAI;
}

// Point behind the player: away from the nearest enemy, or against the direction of travel.
function computeTarget(me) {
	let dx = 0,
		dy = 0;

	let enemy = null;
	if (keepAway) {
		try {
			enemy = Units.closestEnemy(me.team, me.x, me.y, ENEMY_RANGE, (e) => !e.dead);
		} catch (e) {
			enemy = null;
		}
	}

	if (enemy) {
		dx = me.x - enemy.x;
		dy = me.y - enemy.y;
	} else {
		let vx = me.vel.x,
			vy = me.vel.y;
		if (vx * vx + vy * vy > 0.01) {
			dx = -vx;
			dy = -vy;
		} else {
			dx = lastDirX;
			dy = lastDirY;
		}
	}

	let len = Math.sqrt(dx * dx + dy * dy);
	if (len < 0.001) {
		dx = lastDirX;
		dy = lastDirY;
		len = Math.sqrt(dx * dx + dy * dy) || 1;
	}
	dx /= len;
	dy /= len;
	lastDirX = dx;
	lastDirY = dy;

	return { x: me.x + dx * distance * 8, y: me.y + dy * distance * 8 };
}

function sendMove(ids, pos) {
	let seq = new IntSeq();
	for (let i = 0; i < ids.length; i++) seq.add(ids[i]);
	let arr = seq.toArray();
	try {
		Call.commandUnits(Vars.player, arr, null, null, new Vec2(pos.x, pos.y), false, true);
	} catch (e) {
		// unit commands are not available on this server/build: stop quietly
	}
}

// Give units back their normal behaviour (rebuild, repair...) when the feature is switched off.
function release() {
	let ids = new IntSeq();
	let any = false;
	for (let id in commanded) {
		let u = Groups.unit.getByID(parseInt(id));
		if (u && !u.dead && u.type && u.type.defaultCommand != null) {
			ids.add(u.id);
			any = true;
		}
	}
	commanded = {};
	lastTarget = null;
	lastIds = '';
	if (!any) return;
	// one command per unit type: the default command differs between types
	let byCmd = {};
	ids.each(cons((id) => {
		let u = Groups.unit.getByID(id);
		if (!u) return;
		let key = u.type.defaultCommand.name;
		if (!byCmd[key]) byCmd[key] = { cmd: u.type.defaultCommand, ids: new IntSeq() };
		byCmd[key].ids.add(id);
	}));
	for (let key in byCmd) {
		try {
			Call.setUnitCommand(Vars.player, byCmd[key].ids.toArray(), byCmd[key].cmd);
		} catch (e) {}
	}
}

function setEnabled(on) {
	if (enabled === on) return;
	enabled = on;
	save();
	if (!on) release();
	notify(
		L10n('[lightgrey]Healers follow ', '[lightgrey]Хилеры за мной ') +
			(on ? L10n('[green]ON', '[green]ВКЛ') : L10n('[scarlet]OFF', '[scarlet]ВЫКЛ'))
	);
}

Events.run(Trigger.update, () => {
	if (!enabled) return;
	timer++;
	if (timer < SCAN_TICKS) return;
	timer = 0;

	if (!Vars.state.isGame() || Vars.player == null) return;
	let me = Vars.player.unit();
	if (!me || me.dead) return;

	let ids = [];
	Groups.unit.each(cons((u) => {
		if (isHealer(u, me.team, me)) ids.push(u.id);
	}));
	if (ids.length === 0) return;

	let pos = computeTarget(me);

	// resend only when the point moved by more than 2 tiles or the group changed
	let idKey = ids.join(',');
	if (lastTarget && idKey === lastIds) {
		let ddx = pos.x - lastTarget.x,
			ddy = pos.y - lastTarget.y;
		if (ddx * ddx + ddy * ddy < 16 * 16) return;
	}
	lastTarget = pos;
	lastIds = idKey;

	for (let i = 0; i < ids.length; i++) commanded[ids[i]] = true;
	// big groups go in chunks so the packet stays small
	for (let i = 0; i < ids.length; i += 200) sendMove(ids.slice(i, i + 200), pos);
});

Events.on(WorldLoadEvent, () => {
	commanded = {};
	lastTarget = null;
	lastIds = '';
});

function openSettings() {
	let dialog = new BaseDialog(L10n('Healers follow', 'Хилеры за мной'));
	dialog.addCloseButton();

	let root = new Table();
	root.top().left().margin(10);

	root.add(L10n(
		'[lightgray]Healing units keep close behind you, on the side away from the enemy, so they do not die.[]',
		'[lightgray]Лечащие юниты держатся рядом позади вас, со стороны от врага, чтобы не умирать.[]'
	)).wrap().width(420).left().padBottom(8).row();

	root.check(L10n('Enabled', 'Включено'), enabled, (b) => setEnabled(b)).left().pad(3).row();
	root.check(L10n('Stay on the far side from enemies', 'Держаться с противоположной от врага стороны'), keepAway, (b) => {
		keepAway = b;
		save();
	}).left().pad(3).row();

	let distLabel = root.add(L10n('[lightgray]Distance behind: [accent]', '[lightgray]Дистанция позади: [accent]') + distance + L10n(' tiles[]', ' блоков[]')).left().pad(2).get();
	root.row();
	root.slider(2, 14, 1, distance, (v) => {
		distance = Math.round(v);
		distLabel.setText(L10n('[lightgray]Distance behind: [accent]', '[lightgray]Дистанция позади: [accent]') + distance + L10n(' tiles[]', ' блоков[]'));
		save();
		lastTarget = null;
	}).growX().padBottom(8).row();

	root.add(L10n('[accent]Unit types[]', '[accent]Типы юнитов[]')).left().padBottom(4).row();
	let grid = new Table();
	let col = 0;
	Vars.content.units().each(cons((t) => {
		if (!t.canHeal || t.isHidden()) return;
		let btn = grid.button(new TextureRegionDrawable(t.uiIcon), Styles.clearTogglei, 36, run(() => {})).size(48).pad(2).get();
		btn.setChecked(!disabledTypes[t.name]);
		btn.clicked(run(() => {
			if (disabledTypes[t.name]) delete disabledTypes[t.name];
			else disabledTypes[t.name] = true;
			save();
			lastIds = '';
		}));
		btn.update(run(() => btn.setChecked(!disabledTypes[t.name])));
		col++;
		if (col % 6 === 0) grid.row();
	}));
	root.add(grid).left().row();

	let pane = new ScrollPane(root);
	pane.setScrollingDisabled(true, false);
	dialog.cont.add(pane).width(Math.min(Core.scene.getWidth() * 0.95, 460)).height(Math.min(Core.scene.getHeight() * 0.8, 420));
	dialog.show();
}

interceptor.add('healers', (args) => {
	let sub = args[1] ? args[1].toLowerCase() : '';
	if (sub === 'ui' || sub === 'settings' || sub === 's') openSettings();
	else if (sub === '1' || sub === 'on') setEnabled(true);
	else if (sub === '0' || sub === 'off') setEnabled(false);
	else setEnabled(!enabled);
});

require('pvp-tools/qol/core/settings-ui').register(
	'features/healers',
	L10n('Healers follow', 'Хилеры за мной'),
	openSettings,
	{ menuSafe: true }
);

module.exports = {
	isEnabled: () => enabled,
	toggle: () => setEnabled(!enabled),
	openSettings: openSettings,
};
