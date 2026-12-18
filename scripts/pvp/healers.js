// Healers follow: units that heal (Poly, Mega, Pulsar, Quasar, Retusa, Oxynoe...) escort the
// selected fighting units (or the player): they stay behind them, away from the enemy core,
// keep out of turret range and take the least dangerous route.
// Works on any server: it only sends the normal "move here" unit command.
const L10n = require('pvp-tools/pvp/i18n');
const notify = (text) => Vars.ui.showInfoToast(text, 2);

const CommandAIClass = Packages.mindustry.ai.types.CommandAI;
const TurretClass = Packages.mindustry.world.blocks.defense.turrets.Turret;
const JBool = java.lang.Boolean;
const JInt = java.lang.Integer;
const JStr = java.lang.String;

let enabled = Core.settings.getBool('pvp-healers-on', false);
let distPct = Core.settings.getInt('pvp-healers-pct', 70); // preferred distance, % of the unit's own range
let keepAway = Core.settings.getBool('pvp-healers-away', true); // stay on the far side from enemies
let disabledTypes = {};
try {
	disabledTypes = JSON.parse(Core.settings.getString('pvp-healers-off', '{}')) || {};
} catch (e) {
	disabledTypes = {};
}

const SCAN_TICKS = 25;
const CELL = 32; // path grid cell, world units (4 tiles)
let timer = 0;
let lastDirX = 0,
	lastDirY = -1;
let lastKey = '';
let lastTarget = null;
let commanded = {}; // id -> true, units that this module has sent somewhere

// danger sources: enemy turrets (with ammo) and armed enemy units
let dangers = [];
let dangersAge = 999;

function save() {
	Core.settings.put('pvp-healers-on', new JBool(enabled));
	Core.settings.put('pvp-healers-pct', new JInt(distPct));
	Core.settings.put('pvp-healers-away', new JBool(keepAway));
	Core.settings.put('pvp-healers-off', new JStr(JSON.stringify(disabledTypes)));
	if (typeof Core.settings.forceSave === 'function') Core.settings.forceSave();
}

function isHealer(u, team) {
	if (!u || u.dead || u.team !== team) return false;
	if (u.isPlayer()) return false;
	let t = u.type;
	return !!(t && t.canHeal);
}

function isEligibleHealer(u, team, me) {
	if (u === me || !isHealer(u, team)) return false;
	if (disabledTypes[u.type.name]) return false;
	return u.controller() instanceof CommandAIClass;
}

function collectDangers(cx, cy, team) {
	let out = [];
	let range = 95 * 8;
	try {
		Vars.indexer.allBuildings(cx, cy, range, cons((b) => {
			if (b.team === team || b.team === Team.derelict) return;
			if (!(b.block instanceof TurretClass)) return;
			let ok = true;
			try {
				ok = b.hasAmmo();
			} catch (e) {}
			if (!ok) return;
			out.push({ x: b.x, y: b.y, r: b.range() + 3 * 8, w: 1.0, air: b.block.targetAir, ground: b.block.targetGround });
		}));
	} catch (e) {}
	Groups.unit.each(cons((e) => {
		if (e.team === team || e.dead || e.team === Team.derelict) return;
		if (Math.abs(e.x - cx) > range || Math.abs(e.y - cy) > range) return;
		if (!e.type || !e.type.canAttack || e.type.weapons.size === 0) return;
		out.push({ x: e.x, y: e.y, r: e.range() + 2 * 8, w: 0.5, air: e.type.targetAir, ground: e.type.targetGround });
	}));
	return out;
}

// How dangerous a point is for a flying / ground unit: sum over weapons that can hit it.
function dangerAt(x, y, flying) {
	let d = 0;
	for (let i = 0; i < dangers.length; i++) {
		let s = dangers[i];
		if (flying ? !s.air : !s.ground) continue;
		let dx = x - s.x,
			dy = y - s.y;
		let dist2 = dx * dx + dy * dy;
		if (dist2 > s.r * s.r) continue;
		// deeper inside the range = worse
		d += s.w * (1.2 - Math.sqrt(dist2) / s.r);
	}
	return d;
}

function passable(u, x, y) {
	if (u.isFlying() || (u.type && u.type.allowLegStep)) return true;
	let t = Vars.world.tileWorld(x, y);
	if (t == null || t.solid()) return false;
	if (u instanceof Packages.mindustry.gen.WaterMovec) return t.floor().isLiquid;
	return !t.floor().isDeep();
}

// Where the escorted group is going: toward the nearest enemy core, else its own movement,
// else the nearest enemy.
function headingOf(cx, cy, vx, vy, team) {
	let hx = 0,
		hy = 0;
	let core = null;
	try {
		core = Vars.state.teams.closestEnemyCore(cx, cy, team);
	} catch (e) {}
	if (core) {
		hx = core.x - cx;
		hy = core.y - cy;
	} else if (vx * vx + vy * vy > 0.01) {
		hx = vx;
		hy = vy;
	} else if (keepAway) {
		let en = null;
		try {
			en = Units.closestEnemy(team, cx, cy, 70 * 8, (e) => !e.dead);
		} catch (e) {}
		if (en) {
			hx = en.x - cx;
			hy = en.y - cy;
		}
	}
	let len = Math.sqrt(hx * hx + hy * hy);
	if (len < 0.001) {
		hx = -lastDirX;
		hy = -lastDirY;
		len = Math.sqrt(hx * hx + hy * hy) || 1;
	}
	hx /= len;
	hy /= len;
	lastDirX = -hx;
	lastDirY = -hy;
	return { x: hx, y: hy };
}

// Best waiting point for a unit kind: behind the group, as far from guns as possible,
// but not farther than `reach` from the group so healing keeps working.
function chooseSpot(sample, cx, cy, head, flying) {
	let behind = Math.atan2(-head.y, -head.x);
	// every unit type has its own range: wait at distPct% of it, but may drop back to 95%
	let range = unitRange(sample);
	let rmin = Math.max(24, range * distPct / 100);
	let rmax = Math.max(rmin, range * 0.95);
	let best = null;
	let bestCost = 1e9;
	for (let ring = 0; ring < 4; ring++) {
		let rad = rmin + ring * (rmax - rmin) / 3;
		for (let k = -6; k <= 6; k++) {
			let ang = behind + (k * Math.PI) / 6;
			let x = cx + Math.cos(ang) * rad;
			let y = cy + Math.sin(ang) * rad;
			if (!passable(sample, x, y)) continue;
			// danger dominates; then stay behind the group; then stay close
			let cost = dangerAt(x, y, flying) * 100 + Math.abs(k) * 1.5 + ring * 1.0;
			if (cost < bestCost) {
				bestCost = cost;
				best = { x: x, y: y, danger: dangerAt(x, y, flying) };
			}
		}
	}
	return best || { x: cx - head.x * rmin, y: cy - head.y * rmin, danger: 0 };
}

function unitRange(u) {
	let r = 0;
	try {
		r = u.type.maxRange;
	} catch (e) {}
	if (!(r > 0)) {
		try {
			r = u.range();
		} catch (e) {}
	}
	return r > 0 ? r : 12 * 8;
}

// Cheapest route through the grid, where tiles under enemy guns cost much more.
// Returns waypoints (world coords) without the start; empty = fly straight.
function safePath(sx, sy, tx, ty, flying) {
	let anyNear = false;
	let pad = 14 * 8;
	for (let i = 0; i < dangers.length; i++) {
		let d = dangers[i];
		if (d.x > Math.min(sx, tx) - pad - d.r && d.x < Math.max(sx, tx) + pad + d.r &&
			d.y > Math.min(sy, ty) - pad - d.r && d.y < Math.max(sy, ty) + pad + d.r) {
			anyNear = true;
			break;
		}
	}
	if (!anyNear) return [];

	let x0 = Math.min(sx, tx) - pad,
		y0 = Math.min(sy, ty) - pad;
	let w = Math.ceil((Math.max(sx, tx) + pad - x0) / CELL) + 1;
	let h = Math.ceil((Math.max(sy, ty) + pad - y0) / CELL) + 1;
	if (w * h > 3600) return [];

	let cx = (x) => Math.min(w - 1, Math.max(0, Math.floor((x - x0) / CELL)));
	let cy = (y) => Math.min(h - 1, Math.max(0, Math.floor((y - y0) / CELL)));
	let start = cy(sy) * w + cx(sx);
	let goal = cy(ty) * w + cx(tx);

	let cost = [];
	let prev = [];
	for (let i = 0; i < w * h; i++) {
		cost.push(1e9);
		prev.push(-1);
	}

	// binary heap of [cost, cell]
	let heap = [];
	let push = (c, n) => {
		heap.push([c, n]);
		let i = heap.length - 1;
		while (i > 0) {
			let p = (i - 1) >> 1;
			if (heap[p][0] <= heap[i][0]) break;
			let t = heap[p];
			heap[p] = heap[i];
			heap[i] = t;
			i = p;
		}
	};
	let pop = () => {
		let top = heap[0];
		let last = heap.pop();
		if (heap.length > 0) {
			heap[0] = last;
			let i = 0;
			for (;;) {
				let l = 2 * i + 1,
					r = l + 1,
					m = i;
				if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
				if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
				if (m === i) break;
				let t = heap[m];
				heap[m] = heap[i];
				heap[i] = t;
				i = m;
			}
		}
		return top;
	};

	cost[start] = 0;
	push(0, start);
	while (heap.length > 0) {
		let cur = pop();
		let n = cur[1];
		if (cur[0] > cost[n]) continue;
		if (n === goal) break;
		let nx = n % w,
			ny = (n / w) | 0;
		for (let ox = -1; ox <= 1; ox++) {
			for (let oy = -1; oy <= 1; oy++) {
				if (ox === 0 && oy === 0) continue;
				let mx = nx + ox,
					my = ny + oy;
				if (mx < 0 || my < 0 || mx >= w || my >= h) continue;
				let m = my * w + mx;
				let wx = x0 + (mx + 0.5) * CELL,
					wy = y0 + (my + 0.5) * CELL;
				let step = (ox !== 0 && oy !== 0 ? 1.41 : 1) * (1 + dangerAt(wx, wy, flying) * 12);
				let nc = cost[n] + step;
				if (nc < cost[m]) {
					cost[m] = nc;
					prev[m] = n;
					push(nc, m);
				}
			}
		}
	}
	if (prev[goal] === -1 && goal !== start) return [];

	let cells = [];
	for (let n = goal; n !== -1 && n !== start; n = prev[n]) cells.push(n);
	cells.reverse();

	// keep only the corners of the route
	let pts = [];
	let pdx = 0,
		pdy = 0,
		last = start;
	for (let i = 0; i < cells.length; i++) {
		let n = cells[i];
		let ddx = (n % w) - (last % w),
			ddy = ((n / w) | 0) - ((last / w) | 0);
		if (i > 0 && (ddx !== pdx || ddy !== pdy)) {
			let pn = last;
			pts.push({ x: x0 + ((pn % w) + 0.5) * CELL, y: y0 + (((pn / w) | 0) + 0.5) * CELL });
		}
		pdx = ddx;
		pdy = ddy;
		last = n;
	}
	if (pts.length > 4) {
		let step = pts.length / 4;
		let thin = [];
		for (let i = 0; i < 4; i++) thin.push(pts[Math.floor(i * step)]);
		pts = thin;
	}
	return pts;
}

function sendMove(ids, pos, queue) {
	let seq = new IntSeq();
	for (let i = 0; i < ids.length; i++) seq.add(ids[i]);
	try {
		Call.commandUnits(Vars.player, seq.toArray(), null, null, new Vec2(pos.x, pos.y), queue, true);
	} catch (e) {
		// unit commands are not available on this server/build: stop quietly
	}
}

// Give units back their normal behaviour (rebuild, repair...) when the feature is switched off.
function release() {
	let byCmd = {};
	for (let id in commanded) {
		let u = Groups.unit.getByID(parseInt(id));
		if (u && !u.dead && u.type && u.type.defaultCommand != null) {
			let key = u.type.defaultCommand.name;
			if (!byCmd[key]) byCmd[key] = { cmd: u.type.defaultCommand, ids: new IntSeq() };
			byCmd[key].ids.add(u.id);
		}
	}
	commanded = {};
	lastTarget = null;
	lastKey = '';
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
	let team = me.team;

	// Who is escorted: the selected fighting units; if none are selected, the player.
	let escort = [];
	let selectedHealers = [];
	let sel = null;
	try {
		sel = Vars.control.input.selectedUnits;
	} catch (e) {}
	if (sel) {
		for (let i = 0; i < sel.size; i++) {
			let u = sel.get(i);
			if (!u || u.dead || u.team !== team) continue;
			if (isHealer(u, team)) selectedHealers.push(u);
			else escort.push(u);
		}
	}
	let ax, ay, avx, avy;
	if (escort.length > 0) {
		ax = ay = avx = avy = 0;
		for (let i = 0; i < escort.length; i++) {
			ax += escort[i].x;
			ay += escort[i].y;
			avx += escort[i].vel.x;
			avy += escort[i].vel.y;
		}
		ax /= escort.length;
		ay /= escort.length;
		avx /= escort.length;
		avy /= escort.length;
	} else {
		ax = me.x;
		ay = me.y;
		avx = me.vel.x;
		avy = me.vel.y;
	}

	// Which healers: the selected ones, else every healer allowed in the settings.
	let healers = [];
	if (escort.length > 0 && selectedHealers.length > 0) {
		for (let i = 0; i < selectedHealers.length; i++) {
			let u = selectedHealers[i];
			if (!disabledTypes[u.type.name] && u.controller() instanceof CommandAIClass) healers.push(u);
		}
	} else {
		Groups.unit.each(cons((u) => {
			if (isEligibleHealer(u, team, me)) healers.push(u);
		}));
	}
	if (healers.length === 0) return;

	dangersAge += SCAN_TICKS;
	if (dangersAge >= 50) {
		dangersAge = 0;
		dangers = collectDangers(ax, ay, team);
	}

	let head = headingOf(ax, ay, avx, avy, team);

	// separate air / ground / water units: each kind has its own safe spot and route
	let kinds = {};
	for (let i = 0; i < healers.length; i++) {
		let u = healers[i];
		let k = (u.isFlying() ? 'air' : u instanceof Packages.mindustry.gen.WaterMovec ? 'naval' : 'ground') + '|' + u.type.name;
		if (!kinds[k]) kinds[k] = [];
		kinds[k].push(u);
	}

	let key = '';
	for (let k in kinds) key += k + ':' + kinds[k].map((u) => u.id).join(',') + ';';

	for (let k in kinds) {
		let list = kinds[k];
		if (list.length === 0) continue;
		let flying = k.indexOf('air|') === 0;
		let spot = chooseSpot(list[0], ax, ay, head, flying);

		let ids = list.map((u) => u.id);
		for (let i = 0; i < ids.length; i++) commanded[ids[i]] = true;

		// resend only when the spot moved by over 2 tiles or the group changed
		let prevTarget = lastTarget && lastTarget[k];
		if (!lastTarget) lastTarget = {};
		if (prevTarget && lastKey === key) {
			let ddx = spot.x - prevTarget.x,
				ddy = spot.y - prevTarget.y;
			if (ddx * ddx + ddy * ddy < 16 * 16) continue;
		}
		lastTarget[k] = spot;

		// route from the healers' current centre through the quietest cells
		let mx = 0,
			my = 0;
		for (let i = 0; i < list.length; i++) {
			mx += list[i].x;
			my += list[i].y;
		}
		mx /= list.length;
		my /= list.length;
		let way = flying ? safePath(mx, my, spot.x, spot.y, true) : [];

		let first = true;
		for (let i = 0; i < way.length; i++) {
			for (let j = 0; j < ids.length; j += 200) sendMove(ids.slice(j, j + 200), way[i], !first);
			first = false;
		}
		for (let j = 0; j < ids.length; j += 200) sendMove(ids.slice(j, j + 200), spot, !first);
	}
	lastKey = key;
});

Events.on(WorldLoadEvent, () => {
	commanded = {};
	lastTarget = null;
	lastKey = '';
	dangers = [];
});

// Fills a table with the healers' controls; used by the "Units" settings dialog.
function buildSettings(root) {
	root.add(L10n(
		'[lightgray]Select fighting and healing units together: healers stay behind the fighters, away from enemy turrets, and take the safest route. Without a selection they follow you.[]',
		'[lightgray]Выделите вместе боевых и лечащих юнитов: хилеры держатся за спиной боевых, вдали от вражеских турелей, и идут по самому безопасному пути. Без выделения они следуют за вами.[]'
	)).wrap().width(420).left().padBottom(8).row();

	root.check(L10n('Enabled', 'Включено'), enabled, (b) => setEnabled(b)).left().pad(3).row();
	root.check(L10n('Stay on the far side from enemies', 'Держаться с противоположной от врага стороны'), keepAway, (b) => {
		keepAway = b;
		save();
	}).left().pad(3).row();

	let pctText = () =>
		L10n('[lightgray]Distance: [accent]', '[lightgray]Дистанция: [accent]') +
		distPct +
		L10n('% of each unit\'s own range[]', '% от радиуса самого юнита[]');
	let distLabel = root.add(pctText()).left().pad(2).get();
	root.row();
	root.slider(30, 95, 5, distPct, (v) => {
		distPct = Math.round(v);
		distLabel.setText(pctText());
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
			lastKey = '';
		}));
		btn.update(run(() => btn.setChecked(!disabledTypes[t.name])));
		col++;
		if (col % 6 === 0) grid.row();
	}));
	root.add(grid).left().row();
}

function openSettings() {
	let dialog = new BaseDialog(L10n('Units', 'Юниты'));
	dialog.addCloseButton();
	let root = new Table();
	root.top().left().margin(10);
	root.add(L10n('[accent]Healers follow[]', '[accent]Хилеры за мной[]')).left().padBottom(6).row();
	buildSettings(root);
	let pane = new ScrollPane(root);
	pane.setScrollingDisabled(true, false);
	dialog.cont.add(pane).width(Math.min(Core.scene.getWidth() * 0.95, 460)).height(Math.min(Core.scene.getHeight() * 0.8, 420));
	dialog.show();
}

require('pvp-tools/pvp/settings').register('healers', openSettings);

module.exports = {
	isEnabled: () => enabled,
	toggle: () => setEnabled(!enabled),
	openSettings: openSettings,
};
