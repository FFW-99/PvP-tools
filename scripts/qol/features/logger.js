const L10n = require('pvp-tools/pvp/i18n');
const { notify } = require('pvp-tools/qol/core/logger');
const interceptor = require('pvp-tools/qol/core/interceptor');

let enabled = Core.settings.getBool('qol-logger-enabled', false),
	logs = {},
	buffers = {},
	shadowMap = {},
	pids = {},
	reqTraces = {},
	failTraces = {},
	traceAdded = false,
	lastUpdate = 0,
	drawName = null;
let traceStore = {};  // { playerId: { uuid, raw, lines, time } }
let cachedDraws = [],
	lastDrawCount = 0,
	lastDrawName = null;
let chatLogs = [];
let knownPlayers = {};
let playerCheckTimer = 0;
let unitScanTimer = 0;
let unitCommanders = {};

function saveSettings() {
	Core.settings.put('qol-logger-enabled', new java.lang.Boolean(enabled));
	Core.settings.forceSave();
}

const setShadow = (t, b, c, r) => {
	if (!t) return;
	let s = b.size || 1,
		off = Math.floor((s - 1) / 2),
		rot = r !== undefined ? r : t.build ? t.build.rotation : 0;
	let obj = { b: b, c: c, r: rot, cx: t.x, cy: t.y };
	for (let dx = 0; dx < s; dx++)
		for (let dy = 0; dy < s; dy++)
			shadowMap[t.x - off + dx + ',' + (t.y - off + dy)] = obj;
};

const initShadowMap = () => {
	shadowMap = {};
	if (!Vars.world || !Vars.world.tiles) return;
	for (let x = 0; x < Vars.world.width(); x++) {
		for (let y = 0; y < Vars.world.height(); y++) {
			let t = Vars.world.tile(x, y);
			if (t && t.build && t.isCenter())
				setShadow(t, t.block(), getConfig(t.build), t.build.rotation);
		}
	}
};

const fTime = (ms) => {
	let d = new Date(ms),
		h = d.getHours(),
		m = d.getMinutes(),
		s = d.getSeconds();
	return (
		(h < 10 ? '0' + h : h) +
		':' +
		(m < 10 ? '0' + m : m) +
		':' +
		(s < 10 ? '0' + s : s)
	);
};

const fConf = (v, b) => {
	if (v == null) return L10n('no config', 'без настроек');
	if (b && (b.name.indexOf('node') !== -1 || b.name.indexOf('power') !== -1))
		return L10n('connections', 'соединения');
	if (v instanceof Item || v instanceof Liquid || v instanceof Block)
		return v.emoji();
	if (v instanceof java.lang.Integer) return String(v);
	if (v instanceof java.lang.String) return '"' + v + '"';
	if (v.getClass && v.getClass().isArray())
		return b &&
			(b.name.indexOf('processor') !== -1 ||
				b.name.indexOf('logic') !== -1)
			? L10n('code changed', 'код изменён')
			: L10n('array changed', 'массив изменён');
	return L10n('changed', 'изменено');
};

const getConfig = (b) => {
	if (!b) return null;
	try {
		let c = b.config;
		return typeof c === 'function' ? b.config() : c;
	} catch (e) {
		return null;
	}
};

const getP = (obj) => {
	if (!obj) return null;
	let p = null;
	if (obj instanceof Packages.mindustry.gen.Player) {
		p = obj;
	} else if (obj.isPlayer && obj.isPlayer()) {
		p = obj.getPlayer();
	}
	if (!p) return null;

	if (!pids[p.id] && !failTraces[p.id]) {
		pids[p.id] = '?';
		try {
			reqTraces[p.id] = Date.now();
			Call.adminRequest(
				p,
				Packages.mindustry.net.Packets.AdminAction.trace,
				null
			);
		} catch (e) {
			failTraces[p.id] = true;
		}
	}
	return { n: p.name, t: p.team().name, id: p.id };
};

const flush = (id, k) => {
	if (!buffers[id] || !buffers[id][k]) return;
	(logs[id] = logs[id] || []).push(buffers[id][k]);
	delete buffers[id][k];
};

const flushAll = () => {
	for (let id in buffers) for (let k in buffers[id]) flush(id, k);
};

const addLog = (id, n, t, act, b, cStr, cObj, r, x, y) => {
	let bName = b ? b.name : 'air',
		key = act + '_' + bName + '_' + cStr + '_' + r,
		now = Date.now(),
		buf = (buffers[id] = buffers[id] || {});
	if (buf[key] && now - buf[key].time < 30000) {
		buf[key].count++;
		buf[key].coords.push({ x: x, y: y });
		buf[key].time = now;
	} else {
		if (buf[key]) flush(id, key);
		buf[key] = {
			n: n,
			t: t,
			act: act,
			b: b,
			cStr: cStr,
			cObj: cObj,
			r: r,
			coords: [{ x: x, y: y }],
			count: 1,
			time: now,
			start: now,
		};
	}
};

const resolvePath = (p) => {
	if (!p) return p;
	let path = String(p);
	if (path.indexOf('~') === 0) {
		let home = '';
		try {
			let isAndroid = false;
			try {
				isAndroid = !!Packages.android.os.Environment;
			} catch (ae) {}

			if (isAndroid) {
				home = String(Packages.android.os.Environment.getExternalStorageDirectory().getAbsolutePath());
			} else {
				home = String(java.lang.System.getProperty("user.home"));
			}
		} catch (e) {
			try {
				home = String(java.lang.System.getProperty("user.home"));
			} catch (e2) {}
		}
		if (home) {
			if (path === '~') {
				path = home;
			} else if (path.indexOf('~/') === 0) {
				path = home + path.substring(1);
			} else if (path.indexOf('~\\') === 0) {
				path = home + path.substring(1);
			}
		}
	}
	return path;
};

const getSaveInfo = (customPathInput, defaultFilename) => {
	let customPath = customPathInput || Core.settings.getString('qol-logger-custom-save-path', '');
	let d = null;
	let f = null;

	if (customPath) {
		try {
			let resolved = resolvePath(customPath);
			let tempFi = new Packages.arc.files.Fi(resolved);
			if (tempFi.exists() && !tempFi.isDirectory()) {
				f = tempFi;
				d = tempFi.parent();
			} else if (resolved.toLowerCase().endsWith('.txt')) {
				f = tempFi;
				d = tempFi.parent();
			} else {
				d = tempFi;
				f = d.child(defaultFilename);
			}
		} catch (err) {
			d = Core.settings.getDataDirectory().child('qol');
			f = d.child(defaultFilename);
		}
	} else {
		d = Core.settings.getDataDirectory().child('qol');
		f = d.child(defaultFilename);
	}

	return { dir: d, file: f };
};

const wLog = (f) => {
	let out = '';
	let arr = ['>', '^', '<', 'v'];
	for (let id in logs) {
		let lgs = logs[id];
		if (!lgs.length) continue;
		out +=
			Strings.stripColors(lgs[0].n) +
			(pids[id] && pids[id] !== '?' ? ' #' + pids[id] : '') +
			' (' +
			lgs[0].t +
			')\n';
		// Append full trace info if available
		if (traceStore[id] && traceStore[id].lines) {
			out += L10n('  [Trace] ', '  [Трейс] ');
			out += traceStore[id].lines.join(' | ') + '\n';
		}
		lgs.forEach((l) => {
			let cStr =
				l.coords[0].x +
				',' +
				l.coords[0].y +
				(l.count > 1
					? ' ... ' +
						l.coords[l.coords.length - 1].x +
						',' +
						l.coords[l.coords.length - 1].y
					: '');
			let rot = Number(l.r) % 4;
			let rStr =
				l.b &&
				l.b.rotate !== false &&
				(l.act === 'build' ||
					l.act === 'destroy' ||
					l.act === 'changed')
					? ' | ' + (arr[rot] !== undefined ? arr[rot] : l.r)
					: '';
			if (l.act === 'rotated' || l.act === 'lost') rStr = '';
			if (l.act === 'rotated') rStr = ' | ' + l.cStr;
			let displayConf =
				l.act === 'rotated' || l.act === 'lost' ? '' : ' | ' + l.cStr;
			out +=
				fTime(l.start) +
				' | ' +
				l.act +
				' | ' +
				(l.b ? l.b.name : L10n('unknown', 'неизвестно')) +
				rStr +
				displayConf +
				' | ' +
				cStr +
				' | x' +
				l.count +
				'\n';
		});
		out += '\n';
	}

	if (chatLogs.length > 0) {
		out += L10n('=== CHAT LOGS ===\n', '=== ЛОГИ ЧАТА ===\n');
		chatLogs.forEach((c) => {
			out +=
				fTime(c.time) +
				' | ' +
				Strings.stripColors(c.n) +
				' | ' +
				c.msg +
				'\n';
		});
		out += '\n';
	}

	f.writeString(out);
};

const updLog = () => {
	flushAll();
	let hasLogs = false;
	for (let id in logs) {
		if (logs[id].length) {
			hasLogs = true;
			break;
		}
	}
	if (!hasLogs && chatLogs.length === 0) return;
	try {
		let d = Core.settings.getDataDirectory().child('qol');
		if (!d.exists()) d.mkdirs();
		wLog(d.child('main_log.txt'));
	} catch (e) {}
};

const showLogs = (fName) => {
	flushAll();

	let selId   = null;   // currently selected player ID
	let selName = fName || null; // player name (used for drawName filter)
	let selTeam = null;   // team name filter

	let d = new BaseDialog(L10n('[accent]Logger[]', '[accent]Логгер[]'));
	d.addCloseButton();

	// ── Outer layout: left panel (players) + right panel (log entries) ──────
	let outer = d.cont;
	outer.defaults().pad(0);

	let leftTable  = new Table(Styles.black3);
	let rightTable = new Table();

	// ── Right panel builder ──────────────────────────────────────────────────
	function buildRight() {
		rightTable.clearChildren();
		rightTable.top().left();

		// Title
		let titleStr = selId !== null
			? ('[accent]' + (selName || selId) + '[]')
			: (selTeam ? L10n('[accent]Team: ', '[accent]Команда: ') + selTeam + '[]' : L10n('[accent]All players[]', '[accent]Все игроки[]'));
		rightTable.add(titleStr).left().padLeft(6).padTop(4).row();
		rightTable.add(new Table(Styles.black8)).growX().height(1).pad(2).row();

		let logTable = new Table();
		logTable.top().left();
		let arr = ['>', '^', '<', 'v'];
		let hasAny = false;

		for (let id in logs) {
			let lgs = logs[id];
			if (!lgs.length) continue;
			if (selId !== null && id !== selId) continue;
			if (selTeam && lgs[0].t !== selTeam) continue;
			hasAny = true;

			if (selId === null) {
				// Show player header when viewing all
				logTable.add('[accent]' + lgs[0].n + '[lightgrey] (' + lgs[0].t + ')').left().padTop(6).row();
			}

			// ── Trace info as first item in the log scroll ──────────────────
			if (traceStore[id]) {
				let ts = traceStore[id];
				let tAge = Math.floor((Date.now() - ts.time) / 1000);
				let ageStr = tAge < 60 ? tAge + L10n('s ago', 'с назад') : Math.floor(tAge / 60) + L10n('m ago', 'м назад');
				let traceRow = new Table(Styles.black3);
				traceRow.margin(2).left();
				traceRow.add(L10n('[accent]⬡ Trace [gray](', '[accent]⬡ Трейс [gray](') + ageStr + ')[]').left().padLeft(4).padTop(2).row();
				ts.lines.forEach(function(line) {
					if (line.length > 0) traceRow.add('[lightgrey]  ' + line + '[]').left().padLeft(8).row();
				});
				logTable.add(traceRow).growX().padBottom(3).row();
				logTable.add(new Table(Styles.black8)).growX().height(1).padBottom(3).row();
			}

			lgs.forEach((l) => {
				let col = l.act === 'build' ? '[green]' : l.act === 'destroy' ? '[red]' : l.act === 'lost' ? '[magenta]' : l.act === 'deposit' ? '[cyan]' : l.act === 'withdraw' ? '[orange]' : '[accent]';
				let cStr = l.coords[0].x + ',' + l.coords[0].y +
					(l.count > 1 ? ' … ' + l.coords[l.coords.length-1].x + ',' + l.coords[l.coords.length-1].y : '');
				let rot = Number(l.r) % 4;
				let rStr = (l.b && l.b.rotate !== false && (l.act === 'build' || l.act === 'destroy' || l.act === 'changed'))
					? ' [lightgrey]' + (arr[rot] !== undefined ? arr[rot] : l.r) + '[]' : '';
				if (l.act === 'rotated') rStr = ' [lightgrey]' + l.cStr + '[]';
				if (l.act === 'lost') rStr = '';
				let confStr = (l.act === 'rotated' || l.act === 'lost') ? '' : ' [gray]' + l.cStr + '[]';

				let row = new Table();
				row.left();
				row.add('[lightgrey]' + fTime(l.start) + ' ' + col + l.act + '[] ' +
					(l.b ? (l.b.emoji ? l.b.emoji() : l.b.name) : '?') +
					rStr + confStr + ' [white]' + cStr + ' [accent]×' + l.count
				).left().padLeft(4).padRight(4).growX();
				logTable.add(row).growX().padBottom(1).row();
			});
		}

		if (!hasAny) logTable.add(L10n('[gray]No logs', '[gray]Нет логов') + (selId || selTeam ? L10n(' for selection', ' для выбранного') : '') + '.').padLeft(4).row();

		let scrollH = Math.max(200, Core.graphics.getHeight() * 0.6);
		let scrollW = Math.max(300, Core.graphics.getWidth() * 0.6);
		rightTable.add(new ScrollPane(logTable)).width(scrollW).height(scrollH).top().left().row();

		// ── Action buttons ─────────────────────────────────────────────────
		let actRow = new Table();
		actRow.defaults().pad(3);

		// Revert (only when a specific player is selected)
		if (selId !== null) {
			actRow.button(L10n('[accent]⟲ Revert[]', '[accent]⟲ Откатить[]'), Styles.cleart, function() {
				let u = Vars.player.unit(), cnt = 0;
				if (!u || !u.canBuild()) { notify(L10n('[scarlet]Cannot build right now.', '[scarlet]Сейчас нельзя строить.')); return; }
				let lgs = logs[selId];
				if (!lgs) return;
				lgs.forEach((l) => {
					if (!l.reverted && l.b && l.b.name !== 'air') {
						if (l.act === 'destroy') {
							// Rebuild destroyed blocks
							l.coords.forEach((c) => {
								u.addBuild(new Packages.mindustry.entities.units.BuildPlan(c.x, c.y, l.r, l.b, l.cObj));
								cnt++;
							});
							l.reverted = true;
						} else if (l.act === 'changed' && l.cObj !== null && l.cObj !== undefined) {
							// Revert config change: re-apply OLD config to existing tile
							l.coords.forEach((c) => {
								try {
									let tile = Vars.world.tile(c.x, c.y);
									if (tile && tile.build && String(tile.build.block.name) === String(l.b.name)) {
										tile.build.configure(l.cObj);
										cnt++;
									}
								} catch(e) {}
							});
							l.reverted = true;
						}
					}
				});
				notify(L10n('[green]Reverted [accent]', '[green]Отменено [accent]') + cnt + L10n('[green] actions.', '[green] действий.'));
			}).size(180, 40);
		}

		// Show on map toggle
		// drawName must be player NAME (used by updateCachedDraws to filter logs[id][0].n)
		let mapTarget = selName || '';
		actRow.button(
			drawName === mapTarget ? L10n('[scarlet]Hide map[]', '[scarlet]Скрыть с карты[]') : L10n('[accent]Show on map[]', '[accent]Показать на карте[]'),
			Styles.cleart,
			function() {
				if (drawName !== null && drawName === mapTarget) {
					drawName = null;
					notify(L10n('[lightgrey]Map drawing [scarlet]OFF', '[lightgrey]Отрисовка на карте [scarlet]ВЫКЛ'));
				} else {
					drawName = mapTarget;
					notify(L10n('[lightgrey]Drawing ', '[lightgrey]Показ: ') + (selName || L10n('all players', 'все игроки')) + L10n(' on map', ' на карте'));
				}
				buildRight();
			}
		).size(160, 40);

		// Save
		actRow.button(L10n('[lightgrey]Save log[]', '[lightgrey]Сохранить лог[]'), Styles.cleart, function() {
			flushAll();
			let hasLogs = false;
			for (let id in logs) if (logs[id].length) { hasLogs = true; break; }
			if (!hasLogs) { notify(L10n('[scarlet]No logs to save.', '[scarlet]Нет логов для сохранения.')); return; }
			let dt = new Date();
			let fn = 'log_' + dt.getFullYear() + '-' + (dt.getMonth()+1) + '-' + dt.getDate() +
				'_' + dt.getHours() + '-' + dt.getMinutes() + '-' + dt.getSeconds() + '.txt';
			let saveInfo = getSaveInfo(null, fn);
			let d = saveInfo.dir;
			let f = saveInfo.file;
			if (!d.exists()) {
				try {
					d.mkdirs();
				} catch (e) {
					notify(L10n('[scarlet]Failed to create directory: ', '[scarlet]Не удалось создать папку: ') + e.message);
					return;
				}
			}
			try {
				wLog(f);
				notify(L10n('[lightgrey]Saved to ', '[lightgrey]Сохранено в ') + f.absolutePath());
				if (Vars.platform) {
					try {
						Vars.platform.exportFile(f);
					} catch (pe) {}
				}
			} catch (e) {
				notify(L10n('[scarlet]Failed to write file: ', '[scarlet]Не удалось записать файл: ') + e.message);
			}
		}).size(120, 40);

		actRow.button(L10n('[accent]Path[]', '[accent]Путь[]'), Styles.cleart, function() {
			let currentPath = Core.settings.getString('qol-logger-custom-save-path', '');
			if (!currentPath) {
				currentPath = Core.settings.getDataDirectory().child('qol').absolutePath();
			}
			Vars.ui.showTextInput(L10n('Log Save Path', 'Путь сохранения логов'), L10n('Enter folder path:', 'Введите путь к папке:'), currentPath, (text) => {
				if (text !== null) {
					let trimText = String(text).trim();
					if (trimText === '') {
						Core.settings.remove('qol-logger-custom-save-path');
						Core.settings.forceSave();
						notify(L10n('[green]Save path reset to default QoL directory.', '[green]Путь сохранения сброшен на стандартную папку QoL.'));
					} else {
						try {
							let resolved = resolvePath(trimText);
							let testDir = new Packages.arc.files.Fi(resolved);
							if (!testDir.exists()) {
								testDir.mkdirs();
							}
							if (testDir.exists() && testDir.isDirectory()) {
								Core.settings.put('qol-logger-custom-save-path', trimText);
								Core.settings.forceSave();
								notify(L10n('[green]Save path set to: [white]', '[green]Путь сохранения: [white]') + trimText);
							} else {
								notify(L10n('[scarlet]Invalid folder path or cannot create directory.', '[scarlet]Неверный путь к папке или её нельзя создать.'));
							}
						} catch (err) {
							notify(L10n('[scarlet]Error: ', '[scarlet]Ошибка: ') + err.message);
						}
					}
				}
			});
		}).size(80, 40);

		rightTable.add(actRow).left().padTop(4).row();
	}

	// ── Left panel builder ───────────────────────────────────────────────────
	function buildLeft() {
		leftTable.clearChildren();
		leftTable.top().left();
		leftTable.defaults().left();

		// Logger ON/OFF toggle
		leftTable.button(
			enabled ? L10n('[green]Logger ON[]', '[green]Логгер ВКЛ[]') : L10n('[scarlet]Logger OFF[]', '[scarlet]Логгер ВЫКЛ[]'),
			Styles.cleart,
			function() {
				enabled = !enabled;
				saveSettings();
				if (enabled) {
					failTraces = {}; knownPlayers = {};
					Groups.player.each((p) => {
						knownPlayers[p.id] = p.name;
						if (p !== Vars.player) {
							try { reqTraces[p.id] = Date.now(); Call.adminRequest(p, Packages.mindustry.net.Packets.AdminAction.trace, null); }
							catch(err) { failTraces[p.id] = true; }
						}
					});
				} else { drawName = null; }
				notify(L10n('[lightgrey]Logger ', '[lightgrey]Логгер ') + (enabled ? L10n('[green]ON', '[green]ВКЛ') : L10n('[scarlet]OFF', '[scarlet]ВЫКЛ')));
				buildLeft();
			}
		).growX().height(38).row();

		leftTable.add(new Table(Styles.black8)).growX().height(1).pad(3).row();

		// "All" button
		let allBtn = leftTable.button(L10n('[white]All players[]', '[white]Все игроки[]'), Styles.cleart, function() {
			selId = null; selName = null; selTeam = null; buildRight();
		}).growX().height(36).get();
		allBtn.getLabel().setAlignment(Packages.arc.util.Align.left);
		leftTable.row();

		// Group by team
		let teams = {};
		for (let id in logs) {
			let lgs = logs[id];
			if (!lgs.length) continue;
			let t = lgs[0].t;
			if (!teams[t]) teams[t] = [];
			teams[t].push({ id: id, n: lgs[0].n });
		}

		for (let team in teams) {
			// Team header
			let teamBtn = leftTable.button('[lightgrey]⬡ ' + team + '[]', Styles.cleart, function() {
				selId = null; selTeam = team; buildRight();
			}).growX().height(32).get();
			teamBtn.getLabel().setAlignment(Packages.arc.util.Align.left);
			leftTable.row();

			// Players in team
			teams[team].forEach(function(p) {
				let pBtn = leftTable.button('  ' + p.n, Styles.cleart, function() {
					selId = p.id; selName = Strings.stripColors(p.n); selTeam = null; buildRight();
				}).growX().height(32).get();
				pBtn.getLabel().setAlignment(Packages.arc.util.Align.left);
				leftTable.row();
			});
		}

		if (Object.keys(teams).length === 0) {
			leftTable.add(L10n('[gray]No data yet', '[gray]Данных пока нет')).padLeft(8).row();
		}

		// Chat logs button
		leftTable.add(new Table(Styles.black8)).growX().height(1).pad(3).row();
		leftTable.button(L10n('[lightgrey]Chat logs[]', '[lightgrey]Логи чата[]'), Styles.cleart, function() { showChatLogs(); }).growX().height(36).row();
	}

	buildLeft();
	buildRight();

	let leftScroll = new ScrollPane(leftTable);
	leftScroll.setScrollingDisabled(true, false);
	let panelH = Math.max(300, Core.graphics.getHeight() * 0.7);
	outer.add(leftScroll).width(180).height(panelH).top();
	outer.add(rightTable).top().left().padLeft(8);

	d.show();
};
const showChatLogs = () => {
	let d = new BaseDialog(L10n('Chat Logs', 'Логи чата'));
	d.addCloseButton();
	let t = new Table();

	if (chatLogs.length === 0) {
		t.add(L10n('[lightgrey]No chat logs recorded.', '[lightgrey]Записей чата нет.')).row();
	} else {
		chatLogs.forEach((c) => {
			t.add(
				'[lightgrey]' +
					fTime(c.time) +
					' []' +
					c.n +
					'[white]: ' +
					c.msg
			)
				.left()
				.row();
		});
	}

	let scrollHeight = Math.max(200, Core.graphics.getHeight() - 250);
	d.cont
		.add(new ScrollPane(t))
		.width(Core.graphics.getWidth() * 0.8)
		.height(scrollHeight)
		.padTop(250)
		.padBottom(250);
	d.show();
};

const rmShadow = (s) => {
	if (!s || !s.b) return;
	let sz = s.b.size || 1,
		off = Math.floor((sz - 1) / 2);
	for (let dx = 0; dx < sz; dx++)
		for (let dy = 0; dy < sz; dy++)
			delete shadowMap[s.cx - off + dx + ',' + (s.cy - off + dy)];
};

Events.on(PlayerChatEvent, (e) => {
	if (!enabled || !e.player || !e.message) return;
	chatLogs.push({ time: Date.now(), n: e.player.name, msg: e.message });
});

Events.on(BlockBuildEndEvent, (e) => {
	if (!enabled) return;
	let p = getP(e.unit);
	if (!p) return;
	let act = e.breaking ? 'destroy' : 'build',
		k = e.tile.x + ',' + e.tile.y;
	if (e.breaking) {
		let s = shadowMap[k],
			b = s ? s.b : Blocks.air,
			cStr = s ? fConf(s.c, b) : L10n('no config', 'без настроек');
		if (
			!b ||
			b.name === 'air' ||
			b instanceof Packages.mindustry.world.blocks.environment.Floor ||
			b instanceof
				Packages.mindustry.world.blocks.environment.OverlayFloor
		)
			return;
		addLog(
			p.id,
			p.n,
			p.t,
			act,
			b,
			cStr,
			s ? s.c : null,
			s ? s.r : 0,
			s ? s.cx : e.tile.x,
			s ? s.cy : e.tile.y
		);
		rmShadow(s);
	} else {
		let b = e.tile.block(),
			ct = e.tile.build ? e.tile.build.tile : e.tile,
			c = e.tile.build ? getConfig(e.tile.build) : null;
		if (
			!b ||
			b.name === 'air' ||
			b instanceof Packages.mindustry.world.blocks.environment.Floor ||
			b instanceof
				Packages.mindustry.world.blocks.environment.OverlayFloor
		)
			return;
		let r = e.tile.build ? e.tile.build.rotation : 0;
		let cStr = c != null ? fConf(c, b) : L10n('no config', 'без настроек');
		setShadow(ct, b, c, r);
		addLog(p.id, p.n, p.t, act, b, cStr, c, r, ct.x, ct.y);
	}
});

Events.on(ConfigEvent, (e) => {
	if (!enabled || !e.player) return;
	let p = getP(e.player);
	if (!p) return;
	let b = e.tile.block,
		k = e.tile.tile.x + ',' + e.tile.tile.y,
		s = shadowMap[k];
	let oldC = s ? s.c : null;  // capture OLD config before overwriting
	let oStr = s ? fConf(oldC, b) : L10n('unknown', 'неизвестно'),
		nStr = fConf(e.value, b);
	let r = s ? s.r : e.tile.rotation;
	if (s) s.c = e.value;
	else setShadow(e.tile.tile, b, e.value, r);
	addLog(
		p.id,
		p.n,
		p.t,
		'changed',
		b,
		oStr === nStr ? nStr : oStr + ' -> ' + nStr,
		oldC,   // store OLD config so revert can apply it
		r,
		e.tile.tile.x,
		e.tile.tile.y
	);
});

Events.on(BuildRotateEvent, (e) => {
	if (!enabled) return;
	let p = getP(e.unit);
	if (!p) return;
	let arr = ['>', '^', '<', 'v'],
		n = e.build.rotation;
	let s = shadowMap[e.build.tileX() + ',' + e.build.tileY()];
	let o = s ? s.r : e.previous !== undefined ? e.previous : '?';
	if (s) s.r = n;
	let oRot = Number(o) % 4,
		nRot = Number(n) % 4;
	addLog(
		p.id,
		p.n,
		p.t,
		'rotated',
		e.build.block,
		(arr[oRot] !== undefined ? arr[oRot] : o) +
			' -> ' +
			(arr[nRot] !== undefined ? arr[nRot] : n),
		null,
		n,
		e.build.tileX(),
		e.build.tileY()
	);
});

Events.on(PickupEvent, (e) => {
	if (!enabled || !e.build) return;
	let p = getP(e.carrier);
	if (!p) return;
	let s = shadowMap[e.build.tileX() + ',' + e.build.tileY()];
	addLog(
		p.id,
		p.n,
		p.t,
		'pickup',
		e.build.block,
		'no config',
		null,
		e.build.rotation,
		e.build.tileX(),
		e.build.tileY()
	);
	if (s) rmShadow(s);
});

Events.on(PayloadDropEvent, (e) => {
	if (!enabled || !e.build) return;
	let p = getP(e.carrier);
	if (!p) return;
	let b = e.build.block,
		c = getConfig(e.build),
		cStr = c != null ? fConf(c, b) : L10n('no config', 'без настроек');
	setShadow(e.build.tile, b, c, e.build.rotation);
	addLog(
		p.id,
		p.n,
		p.t,
		'drop',
		b,
		cStr,
		c,
		e.build.rotation,
		e.build.tileX(),
		e.build.tileY()
	);
});

Events.on(DepositEvent, (e) => {
	if (!enabled || !e.player || !e.tile) return;
	let p = getP(e.player);
	if (!p) return;
	let b = e.tile.block,
		tx = e.tile.tile.x,
		ty = e.tile.tile.y;
	let cStr = e.item.emoji() + ' x' + e.amount;
	addLog(p.id, p.n, p.t, 'deposit', b, cStr, e.item, 0, tx, ty);
});

Events.on(WithdrawEvent, (e) => {
	if (!enabled || !e.player || !e.tile) return;
	let p = getP(e.player);
	if (!p) return;
	let b = e.tile.block,
		tx = e.tile.tile.x,
		ty = e.tile.tile.y;
	let cStr = e.item.emoji() + ' x' + e.amount;
	addLog(p.id, p.n, p.t, 'withdraw', b, cStr, e.item, 0, tx, ty);
});

Events.on(EventType.UnitControlEvent, (e) => {
	if (!enabled || !e.player || !e.unit) return;
	let p = getP(e.player);
	if (p) {
		unitCommanders[e.unit.id] = p;
	}
});

Events.on(EventType.UnitDestroyEvent, (e) => {
	if (!enabled || !e.unit) return;
	let u = e.unit;

	if (
		u.type &&
		(u.type.name === 'alpha' ||
			u.type.name === 'beta' ||
			u.type.name === 'gamma' ||
			u.type.name === 'evoke' ||
			u.type.name === 'incite' ||
			u.type.name === 'emanate' ||
			u.type.coreUnit)
	) {
		delete unitCommanders[u.id];
		return;
	}

	let p = null;

	if (u.isPlayer()) {
		p = getP(u);
	} else if (u.lastCommanded) {
		let cmdrName = String(u.lastCommanded);

		Groups.player.each((player) => {
			if (
				String(player.coloredName()) === cmdrName ||
				String(player.name) === cmdrName
			) {
				p = getP(player);
			}
		});

		if (!p) {
			let stripped = Strings.stripColors(cmdrName);
			p = { id: 'offline_' + stripped, n: stripped, t: u.team.name };
		}
	}

	if (!p && unitCommanders[u.id]) {
		p = unitCommanders[u.id];
	}

	if (p) {
		addLog(
			p.id,
			p.n,
			p.t,
			'lost',
			u.type,
			'',
			null,
			0,
			Math.round(u.x / 8),
			Math.round(u.y / 8)
		);
	}

	delete unitCommanders[u.id];
});

Events.on(WorldLoadEvent, () => {
	logs = {};
	buffers = {};
	pids = {};
	reqTraces = {};
	failTraces = {};
	traceStore = {};
	drawName = null;
	cachedDraws = [];
	lastDrawCount = 0;
	lastDrawName = null;
	chatLogs = [];
	knownPlayers = {};
	unitCommanders = {};
	initShadowMap();
	try {
		let f = Core.settings.getDataDirectory().child('qol').child('main_log.txt');
		if (f.exists()) f.writeString('');
	} catch (e) {}
	enabled = Core.settings.getBool('qol-logger-enabled', false);
});

if (Vars.world && Vars.world.tiles) initShadowMap();

const updateCachedDraws = () => {
	if (drawName === null) return;
	let allLogs = [];
	let currentCount = 0;
	for (let id in logs) {
		let lgs = logs[id];
		currentCount += lgs.length;
		if (
			!lgs.length ||
			(drawName !== '' &&
				Strings.stripColors(lgs[0].n)
					.toLowerCase()
					.indexOf(drawName.toLowerCase()) === -1)
		)
			continue;
		lgs.forEach((l) => allLogs.push(l));
	}
	if (currentCount === lastDrawCount && drawName === lastDrawName) return;
	lastDrawCount = currentCount;
	lastDrawName = drawName;

	allLogs.sort((a, b) => a.start - b.start);
	let grid = {};
	allLogs.forEach((l) => {
		if (!l.b || l.b.name === 'air') return;

		if (l.act === 'lost') {
			let c = l.coords[l.coords.length - 1];
			let kCenter = c.x + ',' + c.y + '_lost_' + l.b.name;

			if (grid[kCenter]) {
				grid[kCenter].count += l.count;
			} else {
				grid[kCenter] = {
					act: l.act,
					b: l.b,
					r: l.r,
					x: c.x,
					y: c.y,
					id: Math.random(),
					count: l.count,
				};
			}
		} else {
			l.coords.forEach((c) => {
				let s = l.b.size || 1,
					off = Math.floor((s - 1) / 2);
				let drawObj = {
					act: l.act,
					b: l.b,
					r: l.r,
					x: c.x,
					y: c.y,
					id: Math.random(),
					count: 1,
				};
				for (let dx = 0; dx < s; dx++) {
					for (let dy = 0; dy < s; dy++) {
						let k = c.x - off + dx + ',' + (c.y - off + dy);
						let existing = grid[k];
						if (existing && existing.act !== 'lost') {
							let es = existing.b.size || 1,
								eoff = Math.floor((es - 1) / 2);
							for (let edx = 0; edx < es; edx++) {
								for (let edy = 0; edy < es; edy++) {
									delete grid[
										existing.x -
											eoff +
											edx +
											',' +
											(existing.y - eoff + edy)
									];
								}
							}
						}
					}
				}
				for (let dx = 0; dx < s; dx++) {
					for (let dy = 0; dy < s; dy++) {
						grid[c.x - off + dx + ',' + (c.y - off + dy)] = drawObj;
					}
				}
			});
		}
	});
	cachedDraws = [];
	for (let k in grid) {
		let obj = grid[k];
		if (cachedDraws.indexOf(obj) === -1) cachedDraws.push(obj);
	}
};

Events.run(Trigger.update, () => {
	if (!enabled) return;

	if (Date.now() - lastUpdate > 5000) {
		lastUpdate = Date.now();
		updLog();
	}

	playerCheckTimer += Time.delta;
	if (playerCheckTimer > 60) {
		playerCheckTimer = 0;
		let currentPlayers = {};

		Groups.player.each((p) => {
			currentPlayers[p.id] = p.name;
			if (!knownPlayers[p.id]) {
				chatLogs.push({
					time: Date.now(),
					n: p.name,
					msg: L10n('[green]Joined the server', '[green]Зашёл на сервер'),
				});
				try {
					if (!failTraces[p.id]) {
						reqTraces[p.id] = Date.now();
						Call.adminRequest(
							p,
							Packages.mindustry.net.Packets.AdminAction.trace,
							null
						);
					}
				} catch (err) {
					failTraces[p.id] = true;
				}
			} else if (knownPlayers[p.id] !== p.name) {
				chatLogs.push({
					time: Date.now(),
					n: knownPlayers[p.id],
					msg: L10n('[accent]Changed name to [white]', '[accent]Сменил имя на [white]') + p.name,
				});
			}
		});

		for (let id in knownPlayers) {
			if (!currentPlayers[id]) {
				chatLogs.push({
					time: Date.now(),
					n: knownPlayers[id],
					msg: L10n('[scarlet]Left the server', '[scarlet]Вышел с сервера'),
				});
			}
		}

		knownPlayers = currentPlayers;
	}

	unitScanTimer += Time.delta;
	if (unitScanTimer > 60) {
		unitScanTimer = 0;
		Groups.unit.each((u) => {
			if (u.isPlayer()) {
				unitCommanders[u.id] = getP(u);
			} else {
				let ctrl = u.controller();
				if (ctrl instanceof Packages.mindustry.ai.types.CommandAI) {
					let cmdr = ctrl.commander;
					if (cmdr && cmdr.isPlayer && cmdr.isPlayer()) {
						unitCommanders[u.id] = getP(cmdr);
					}
				}
			}
		});
	}
});

Events.run(Trigger.draw, () => {
	if (!enabled || drawName === null) return;
	updateCachedDraws();
	let bnd = Core.camera.bounds(Tmp.r1);

	cachedDraws.forEach((d) => {
		let col =
			d.act === 'build'
				? Color.green
				: d.act === 'destroy'
					? Color.red
					: d.act === 'lost'
						? Color.magenta
						: d.act === 'deposit'
							? Color.cyan
							: d.act === 'withdraw'
								? Color.orange
								: Pal.accent;

		let wx, wy, drawSize;

		if (d.act === 'lost') {
			wx = d.x * Vars.tilesize;
			wy = d.y * Vars.tilesize;
			drawSize = d.b.hitSize ? d.b.hitSize : Vars.tilesize * 2;
			drawSize = Math.max(drawSize, Vars.tilesize * 1.5);
		} else {
			let s = d.b.size || 1;
			let offset = s % 2 === 0 ? Vars.tilesize / 2 : 0;
			wx = d.x * Vars.tilesize + offset;
			wy = d.y * Vars.tilesize + offset;
			drawSize = s * Vars.tilesize;
		}

		let off = drawSize / 2;
		if (
			wx + off < bnd.x ||
			wy + off < bnd.y ||
			wx - off > bnd.x + bnd.width ||
			wy - off > bnd.y + bnd.height
		)
			return;

		Draw.color(col, 0.5);
		Draw.rect(d.b.uiIcon, wx, wy, drawSize, drawSize, d.r * 90);
		Draw.color();

		if (d.act === 'lost' && d.count > 1) {
			let font = Fonts.outline;
			let oldScaleX = font.getData().scaleX;
			let oldScaleY = font.getData().scaleY;
			try {
				font.getData().setScale(0.35);
				font.draw(
					java.lang.String.valueOf('x' + d.count),
					wx,
					wy + drawSize / 2 + 4,
					0,
					1,
					false
				);
			} finally {
				font.getData().setScale(oldScaleX, oldScaleY);
			}
		}
	});
});

const setupTrace = () => {
	if (traceAdded || !Vars.ui || !Vars.ui.traces) return;
	Vars.ui.traces.shown(() => {
		if (!enabled) return;
		try {
			let txts = [];
			const ext = (el) => {
				if (!el) return;
				if (typeof el.getText === 'function') {
					let t = el.getText();
					if (t) txts.push(t.toString());
				}
				if (typeof el.getChildren === 'function') {
					let a = el.getChildren();
					for (let i = 0; i < a.size; i++) ext(a.get(i));
				}
			};
			ext(Vars.ui.traces.cont);
			let pid = '?',
				n = '?',
				idP = Strings.stripColors(
					Core.bundle.get('trace.id').split('{0}')[0]
				).trim(),
				nP = Strings.stripColors(
					Core.bundle.get('trace.playername').split('{0}')[0]
				).trim();
			let traceLines = txts.map((t) => Strings.stripColors(t).trim()).filter((s) => s.length > 0);
			traceLines.forEach((s) => {
				if (s.indexOf(idP) === 0) pid = s.substring(idP.length).trim();
				else if (s.indexOf(nP) === 0) n = s.substring(nP.length).trim();
			});
			let fp = null;
			if (n !== '?')
				Groups.player.each((p) => {
					if (Strings.stripColors(p.name).trim() === n) fp = p;
				});
			if (!fp) {
				let rec = Object.keys(reqTraces).filter(
					(id) => Date.now() - reqTraces[id] < 3000
				);
				if (rec.length === 1)
					fp = Groups.player.getByID(parseInt(rec[0]));
			}
			if (fp) {
				if (pid !== '?') {
					pids[fp.id] = pid;
					delete failTraces[fp.id];
					// Store full trace dump for this player
					traceStore[fp.id] = {
						uuid: pid,
						lines: traceLines.slice(),  // all label texts
						time: Date.now(),
					};
				} else failTraces[fp.id] = true;
				if (reqTraces[fp.id]) {
					delete reqTraces[fp.id];
					Core.app.post(() => Vars.ui.traces.hide());
				}
			}
		} catch (e) {}
	});
	traceAdded = true;
};

Events.on(ClientLoadEvent, setupTrace);
if (Vars.ui && Vars.ui.traces) setupTrace();

interceptor.add('log', (args) => {
	let sub = args[1],
		f = sub || '';
	if (sub && interceptor.isBooleanArg(sub)) {
		enabled = interceptor.parseToggle(enabled, sub);
		saveSettings();
		if (enabled) {
			failTraces = {};
			knownPlayers = {};
			Groups.player.each((p) => {
				knownPlayers[p.id] = p.name;
				if (p !== Vars.player) {
					try {
						reqTraces[p.id] = Date.now();
						Call.adminRequest(
							p,
							Packages.mindustry.net.Packets.AdminAction.trace,
							null
						);
					} catch (err) {
						failTraces[p.id] = true;
					}
				}
			});
		} else drawName = null;
		notify(L10n('[lightgrey]Logger ', '[lightgrey]Логгер ') + (enabled ? L10n('[green]ON', '[green]ВКЛ') : L10n('[scarlet]OFF', '[scarlet]ВЫКЛ')));
	} else if (sub === 'status') {
		let tot = 0,
			pls = [];
		for (let id in logs)
			if (logs[id].length) {
				tot += logs[id].length;
				pls.push(logs[id][0].n);
			}
		notify(
			L10n('[accent]Logger Status\n[lightgrey]Enabled: ', '[accent]Состояние логгера\n[lightgrey]Включён: ') +
				(enabled ? L10n('[green]Yes', '[green]Да') : L10n('[scarlet]No', '[scarlet]Нет')) +
				L10n('\n[lightgrey]Logs: [accent]', '\n[lightgrey]Логи: [accent]') +
				tot +
				L10n('\n[lightgrey]Chat msgs: [accent]', '\n[lightgrey]Сообщений чата: [accent]') +
				chatLogs.length +
				L10n('\n[lightgrey]Players: [white]', '\n[lightgrey]Игроки: [white]') +
				(pls.length ? pls.join('[lightgrey], [white]') : L10n('None', 'Нет'))
		);
	} else if (sub === 'chat') {
		showChatLogs();
	} else if (sub === 'show') {
		let target = args[2] || '';
		if (drawName !== null && (target === '' || drawName === target)) {
			drawName = null;
			notify(L10n('[lightgrey]Map drawing [scarlet]OFF', '[lightgrey]Отрисовка на карте [scarlet]ВЫКЛ'));
		} else {
			drawName = target;
			notify(
				L10n('[lightgrey]Drawing logs for ', '[lightgrey]Отрисовка логов: ') +
					(target ? '[accent]' + target : L10n('[accent]all', '[accent]все'))
			);
		}
	} else if (sub === 'revert') {
		let tName = args[2];
		if (!tName)
			return notify(L10n('[scarlet]Specify player: !log revert <name>', '[scarlet]Укажите игрока: !log revert <name>'));
		let u = Vars.player.unit(),
			cnt = 0;
		if (!u || !u.canBuild())
			return notify(L10n('[scarlet]Cannot build right now.', '[scarlet]Сейчас нельзя строить.'));
		for (let id in logs) {
			let lgs = logs[id];
			if (
				!lgs.length ||
				Strings.stripColors(lgs[0].n)
					.toLowerCase()
					.indexOf(tName.toLowerCase()) === -1
			)
				continue;
			lgs.forEach((l) => {
				if (
					l.act === 'destroy' &&
					l.b &&
					l.b.name !== 'air' &&
					!l.reverted
				) {
					l.coords.forEach((c) => {
						u.addBuild(
							new Packages.mindustry.entities.units.BuildPlan(
								c.x,
								c.y,
								l.r,
								l.b,
								l.cObj
							)
						);
						cnt++;
					});
					l.reverted = true;
				}
			});
		}
		notify(L10n('[green]Reverted [accent]', '[green]Отменено [accent]') + cnt + L10n(' [green]blocks.', ' [green]блоков.'));
	} else if (sub === 'save') {
		flushAll();
		let hasLogs = false;
		for (let id in logs) {
			if (logs[id].length) {
				hasLogs = true;
				break;
			}
		}
		if (!hasLogs && chatLogs.length === 0)
			return notify(L10n('[scarlet]No logs to save.', '[scarlet]Нет логов для сохранения.'));
		let dt = new Date(),
			fn =
				'log_' +
				dt.getFullYear() +
				'-' +
				(dt.getMonth() + 1) +
				'-' +
				dt.getDate() +
				'_' +
				dt.getHours() +
				'-' +
				dt.getMinutes() +
				'-' +
				dt.getSeconds() +
				'.txt';
		let pathArg = args.slice(2).join(' ').trim();
		let saveInfo = getSaveInfo(pathArg !== '' ? pathArg : null, fn);
		let d = saveInfo.dir;
		let f = saveInfo.file;
		if (!d.exists()) {
			try {
				d.mkdirs();
			} catch (e) {
				return notify(L10n('[scarlet]Failed to create directory: ', '[scarlet]Не удалось создать папку: ') + e.message);
			}
		}
		try {
			wLog(f);
			notify(L10n('[lightgrey]Saved to ', '[lightgrey]Сохранено в ') + f.absolutePath());
			if (Vars.platform) {
				try {
					Vars.platform.exportFile(f);
				} catch (pe) {}
			}
		} catch (e) {
			notify(L10n('[scarlet]Failed to save logs: ', '[scarlet]Не удалось сохранить логи: ') + e.message);
		}
	} else if (sub === 'path' || sub === 'savepath') {
		let pathArg = args.slice(2).join(' ').trim();
		if (pathArg === '') {
			let currentPath = Core.settings.getString('qol-logger-custom-save-path', '');
			if (currentPath) {
				notify(L10n('[lightgrey]Current save path: [accent]', '[lightgrey]Текущий путь сохранения: [accent]') + currentPath);
			} else {
				let defPath = Core.settings.getDataDirectory().child('qol').absolutePath();
				notify(L10n('[lightgrey]Current save path: [accent]', '[lightgrey]Текущий путь сохранения: [accent]') + defPath + L10n(' [gray](default)', ' [gray](по умолчанию)'));
			}
		} else if (pathArg.toLowerCase() === 'reset' || pathArg.toLowerCase() === 'clear') {
			Core.settings.remove('qol-logger-custom-save-path');
			Core.settings.forceSave();
			notify(L10n('[green]Save path reset to default QoL directory.', '[green]Путь сохранения сброшен на стандартную папку QoL.'));
		} else {
			try {
				let resolved = resolvePath(pathArg);
				let testDir = new Packages.arc.files.Fi(resolved);
				if (!testDir.exists()) {
					testDir.mkdirs();
				}
				if (testDir.exists() && testDir.isDirectory()) {
					Core.settings.put('qol-logger-custom-save-path', pathArg);
					Core.settings.forceSave();
					notify(L10n('[green]Save path set to: [white]', '[green]Путь сохранения: [white]') + pathArg);
				} else {
					notify(L10n('[scarlet]Invalid path or directory cannot be created.', '[scarlet]Неверный путь или папку нельзя создать.'));
				}
			} catch (err) {
				notify(L10n('[scarlet]Error: ', '[scarlet]Ошибка: ') + err.message);
			}
		}
	} else if (sub === 'help') {
		notify(
			'[lightgrey]!log <1/0?>\n!log status\n!log chat\n!log <name?>\n!log show <name?>\n!log revert <name>\n!log save [path?]\n!log path [path/reset?]'
		);
	} else {
		showLogs(f !== '' ? f : null);
	}
});
