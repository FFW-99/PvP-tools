const L10n = require('pvp-tools/pvp/i18n');
const notify = require('pvp-tools/qol/core/logger').notify;
const interceptor = require('pvp-tools/qol/core/interceptor');
const uiUtils = require('pvp-tools/qol/ui/utils');
const healers = require('pvp-tools/qol/features/healers');

let setup = false;
let hudTable = null;
let contentTable = null;
let headerTable = null;

let isDragging = false;
let dragStartX = 0;
let dragStartY = 0;
let dragStageOffsetX = 0;
let dragStageOffsetY = 0;

let lastFingerprint = '';
let updateTimer = 0;

let activeHighlight = null;
let deltas = {};
let previousCounts = {};
let lastClickTime = 0;
let lastClickedKey = '';

var cfg = {
	enabled: Core.settings.getBool('qol-units-enabled', true),
	iconSize: Core.settings.getInt('qol-units-icon-size', 22),
	fontScale: Core.settings.getFloat('qol-units-font-scale', 0.85),
	maxCols: Core.settings.getInt('qol-units-max-cols', 6),
	hideEmpty: Core.settings.getBool('qol-units-hide-empty', true),
	sortBy: Core.settings.getString('qol-units-sort', 'threat'),
	interval: Core.settings.getInt('qol-units-interval', 60),
	x: Core.settings.getFloat('qol-units-x', 20),
	y: Core.settings.getFloat('qol-units-y', 360),
	showLines: Core.settings.getBool('qol-units-lines', true),
	showDeltas: Core.settings.getBool('qol-units-deltas', true),
	rtsOnClick: Core.settings.getBool('qol-units-rts-click', true),
	doubleClickPossess: Core.settings.getBool('qol-units-dc-possess', true),
	anchorX: Core.settings.getString('qol-units-anchorX', 'free'),
	anchorY: Core.settings.getString('qol-units-anchorY', 'free'),
	offsetX: Core.settings.getFloat('qol-units-offsetX', Core.settings.getFloat('qol-units-x', 20)),
	offsetY: Core.settings.getFloat('qol-units-offsetY', Core.settings.getFloat('qol-units-y', 360)),
	ignored: {}
};

try {
	let rawIgnored = Core.settings.getString('qol-units-ignored', '{}');
	cfg.ignored = JSON.parse(rawIgnored) || {};
} catch (e) {
	cfg.ignored = {};
}

function saveCfg() {
	Core.settings.put('qol-units-enabled', new java.lang.Boolean(cfg.enabled));
	Core.settings.put('qol-units-icon-size', new java.lang.Integer(cfg.iconSize));
	Core.settings.put('qol-units-font-scale', new java.lang.Float(cfg.fontScale));
	Core.settings.put('qol-units-max-cols', new java.lang.Integer(cfg.maxCols));
	Core.settings.put('qol-units-hide-empty', new java.lang.Boolean(cfg.hideEmpty));
	Core.settings.put('qol-units-sort', new java.lang.String(cfg.sortBy));
	Core.settings.put('qol-units-interval', new java.lang.Integer(cfg.interval));
	Core.settings.put('qol-units-x', new java.lang.Float(cfg.x));
	Core.settings.put('qol-units-y', new java.lang.Float(cfg.y));
	Core.settings.put('qol-units-anchorX', cfg.anchorX);
	Core.settings.put('qol-units-anchorY', cfg.anchorY);
	Core.settings.put('qol-units-offsetX', new java.lang.Float(cfg.offsetX));
	Core.settings.put('qol-units-offsetY', new java.lang.Float(cfg.offsetY));
	Core.settings.put('qol-units-lines', new java.lang.Boolean(cfg.showLines));
	Core.settings.put('qol-units-deltas', new java.lang.Boolean(cfg.showDeltas));
	Core.settings.put('qol-units-rts-click', new java.lang.Boolean(cfg.rtsOnClick));
	Core.settings.put('qol-units-dc-possess', new java.lang.Boolean(cfg.doubleClickPossess));
	Core.settings.put('qol-units-ignored', new java.lang.String(JSON.stringify(cfg.ignored)));
	if (typeof Core.settings.forceSave === 'function') {
		Core.settings.forceSave();
	}
}

function formatNum(n) {
	let num = Number(n);
	let abs = Math.abs(num);
	if (abs >= 1000000) return (Math.round(num / 100000) / 10) + 'm';
	if (abs >= 1000) return (Math.round(num / 100) / 10) + 'k';
	return String(Math.floor(num));
}

function selectUnitsRTS(uType, team) {
	if (!Vars.control || !Vars.control.input) return;
	if (!Vars.control.input.selectedUnits) {
		notify(L10n('[scarlet]RTS selection not available in this client.', '[scarlet]Выделение RTS недоступно в этом клиенте.'));
		return;
	}

	Vars.control.input.selectedUnits.clear();
	let count = 0;
	Groups.unit.each(cons((u) => {
		if (u && !u.dead && u.team === team && u.type.name === uType.name) {
			Vars.control.input.selectedUnits.add(u);
			count++;
		}
	}));

	if (count > 0) {
		if ('commandMode' in Vars.control.input) {
			Vars.control.input.commandMode = true;
		}
		notify(L10n('[lightgray]Selected [accent]', '[lightgray]Выбрано: [accent]') + count + ' ' + uType.localizedName + '[lightgray] (RTS)');
	}
}

function possessNearest(uType, team) {
	if (!Vars.player) return;
	let myTeam = Vars.player.team();
	let px = Vars.player.x;
	let py = Vars.player.y;
	let bestUnit = null;
	let minDist = Infinity;

	Groups.unit.each(cons((u) => {
		if (!u || u.dead || !u.type) return;
		if (u.team === myTeam && u.type.name === uType.name && u.player == null) {
			let d = Mathf.dst2(px, py, u.x, u.y);
			if (d < minDist) {
				minDist = d;
				bestUnit = u;
			}
		}
	}));

	if (!bestUnit) {
		Groups.unit.each(cons((u) => {
			if (!u || u.dead || !u.type) return;
			if (u.team === myTeam && u.type.name === uType.name) {
				let d = Mathf.dst2(px, py, u.x, u.y);
				if (d < minDist) {
					minDist = d;
					bestUnit = u;
				}
			}
		}));
	}

	if (bestUnit) {
		if (typeof Call.unitControl === 'function') {
			Call.unitControl(Vars.player, bestUnit);
		} else if (typeof Vars.player.setUnit === 'function') {
			Vars.player.setUnit(bestUnit);
		}
		Core.camera.position.set(bestUnit.x, bestUnit.y);
		notify(L10n('[green]Possessed [accent]', '[green]Управление юнитом: [accent]') + uType.localizedName);
	} else {
		notify(L10n('[scarlet]No ', '[scarlet]Нет доступных юнитов: ') + uType.localizedName + L10n(' available', ''));
	}
}

function jumpCameraToNearest(uType, team) {
	let candidates = [];
	let px = Core.camera.position.x;
	let py = Core.camera.position.y;

	Groups.unit.each(cons((u) => {
		if (!u || u.dead || !u.type) return;
		if (u.team === team && u.type.name === uType.name) {
			candidates.push(u);
		}
	}));

	if (candidates.length === 0) return;

	candidates.sort((a, b) => Mathf.dst2(px, py, a.x, a.y) - Mathf.dst2(px, py, b.x, b.y));

	let target = candidates[0];
	if (candidates.length > 1 && Mathf.dst2(px, py, target.x, target.y) < 32 * 32) {
		target = candidates[1];
	}

	Core.camera.position.set(target.x, target.y);
}

function updateDeltas(data) {
	let now = Time.millis();
	let currentCounts = {};

	for (let i = 0; i < data.teams.length; i++) {
		let t = data.teams[i];
		let tid = t.team.id;
		for (let j = 0; j < t.units.length; j++) {
			let u = t.units[j];
			let key = tid + ':' + u.name;
			currentCounts[key] = u.count;

			if (previousCounts[key] !== undefined) {
				let diff = u.count - previousCounts[key];
				if (diff !== 0) {
					let prevDelta = (deltas[key] && (now - deltas[key].time < 3500)) ? deltas[key].delta : 0;
					deltas[key] = {
						delta: prevDelta + diff,
						time: now
					};
				}
			}
		}
	}
	previousCounts = currentCounts;
}

function getTeamsUnitsData() {
	let teamsMap = {};
	let grandTotal = 0;

	if (!Vars.state || !Vars.state.isGame() || !Groups.unit) {
		return { teams: [], grandTotal: 0 };
	}

	Groups.unit.each(cons((u) => {
		if (!u || u.dead || !u.type) return;
		let typeName = String(u.type.name);
		if (cfg.ignored[typeName]) return;

		let team = u.team;
		if (!team) return;

		grandTotal++;
		let tid = team.id;
		if (!teamsMap[tid]) {
			teamsMap[tid] = {
				team: team,
				total: 0,
				unitMap: {}
			};
		}

		let tEntry = teamsMap[tid];
		tEntry.total++;
		if (!tEntry.unitMap[typeName]) {
			tEntry.unitMap[typeName] = {
				type: u.type,
				name: typeName,
				count: 1,
				maxHp: u.maxHealth || u.type.health || 0
			};
		} else {
			tEntry.unitMap[typeName].count++;
		}
	}));

	let teamList = [];
	for (let tid in teamsMap) {
		let entry = teamsMap[tid];
		let unitsArray = [];
		for (let uName in entry.unitMap) {
			unitsArray.push(entry.unitMap[uName]);
		}

		if (cfg.sortBy === 'count') {
			unitsArray.sort((a, b) => b.count - a.count);
		} else if (cfg.sortBy === 'name') {
			unitsArray.sort((a, b) =>
				String(a.type.localizedName).localeCompare(String(b.type.localizedName))
			);
		} else {
			unitsArray.sort((a, b) => b.maxHp - a.maxHp || b.count - a.count);
		}

		entry.units = unitsArray;
		teamList.push(entry);
	}

	let myTeamId = Vars.player && Vars.player.team() ? Vars.player.team().id : -1;
	teamList.sort((a, b) => {
		if (a.team.id === myTeamId) return -1;
		if (b.team.id === myTeamId) return 1;
		return b.total - a.total;
	});

	return { teams: teamList, grandTotal: grandTotal };
}

function computeFingerprint(data) {
	let now = Time.millis();
	let str = '';
	for (let i = 0; i < data.teams.length; i++) {
		let t = data.teams[i];
		str += t.team.id + ':';
		for (let j = 0; j < t.units.length; j++) {
			let u = t.units[j];
			let key = t.team.id + ':' + u.name;
			let d = (cfg.showDeltas && deltas[key] && (now - deltas[key].time < 3500)) ? deltas[key].delta : 0;
			str += u.name + ':' + u.count + '(' + d + '),';
		}
		str += '|';
	}
	return str;
}

function rebuildContent(data) {
	if (!contentTable) return;
	contentTable.clearChildren();

	if (data.teams.length === 0) {
		let emptyRow = contentTable.table().pad(2).growX().get();
		emptyRow.add(L10n('[lightgray]No units[]', '[lightgray]Нет юнитов[]')).pad(4);
		contentTable.row();
		if (hudTable) hudTable.pack();
		return;
	}

	for (let i = 0; i < data.teams.length; i++) {
		let tEntry = data.teams[i];
		let team = tEntry.team;
		let hex = team.color.toString().substring(0, 6);

		let grid = contentTable.table().left().padTop(i === 0 ? 0 : 3).get();
		grid.margin(0);

		let cols = 0;
		for (let j = 0; j < tEntry.units.length; j++) {
			let uEntry = tEntry.units[j];
			let uType = uEntry.type;

			let unitCell = grid.table().pad(2).get();
			unitCell.margin(0);
			unitCell.touchable = Packages.arc.scene.event.Touchable.enabled;

			if (uType.uiIcon) {
				unitCell.image(new Packages.arc.scene.style.TextureRegionDrawable(uType.uiIcon))
					.size(cfg.iconSize)
					.padRight(2);
			}

			let deltaText = '';
			let key = team.id + ':' + uType.name;
			if (cfg.showDeltas && deltas[key] && (Time.millis() - deltas[key].time < 3500) && deltas[key].delta !== 0) {
				let d = deltas[key].delta;
				deltaText = d > 0 ? ' [green]+' + d + '[]' : ' [scarlet]' + d + '[]';
			}

			let countLbl = unitCell.add('[#' + hex + ']' + formatNum(uEntry.count) + '[]' + deltaText)
				.style(Styles.outlineLabel)
				.get();
			countLbl.setFontScale(cfg.fontScale);

			let cellListener = extend(InputListener, {
				enter(event, x, y, pointer, fromActor) {
					if (pointer === -1 && cfg.showLines) {
						activeHighlight = { typeName: uType.name, team: team };
					}
				},
				exit(event, x, y, pointer, toActor) {
					if (pointer === -1) {
						if (activeHighlight && activeHighlight.typeName === uType.name && activeHighlight.team === team) {
							activeHighlight = null;
						}
					}
				},
				touchDown(event, x, y, pointer, button) {
					let now = Time.millis();
					let isFriendly = Vars.player && Vars.player.team() && (team === Vars.player.team());
					let isRightClick = (button === 1 || (Packages.arc.input.KeyCode && Packages.arc.input.KeyCode.mouseRight && button === Packages.arc.input.KeyCode.mouseRight.ordinal()));

					let clickKey = team.id + ':' + uType.name;
					let isDoubleClick = (now - lastClickTime < 380) && (lastClickedKey === clickKey);
					lastClickTime = now;
					lastClickedKey = clickKey;

					if (isFriendly) {
						if (isDoubleClick && cfg.doubleClickPossess) {
							possessNearest(uType, team);
							return true;
						}
						if (isRightClick || cfg.rtsOnClick) {
							selectUnitsRTS(uType, team);
							return true;
						}
					} else {
						jumpCameraToNearest(uType, team);
						return true;
					}

					return true;
				}
			});

			unitCell.addListener(cellListener);

			cols++;
			if (cols >= cfg.maxCols) {
				grid.row();
				cols = 0;
			}
		}
		contentTable.row();
	}

	if (hudTable) hudTable.pack();
}

function initUI() {
	if (setup || !Vars.ui || !Vars.ui.hudGroup) return;
	setup = true;

	hudTable = new Table(Styles.black5);
	hudTable.margin(4);
	hudTable.touchable = Packages.arc.scene.event.Touchable.enabled;

	headerTable = new Table();
	headerTable.touchable = Packages.arc.scene.event.Touchable.enabled;

	let titleLabel = headerTable.add(L10n('[accent]Units[]', '[accent]Юниты[]')).left().get();
	titleLabel.touchable = Packages.arc.scene.event.Touchable.disabled;

	hudTable.add(headerTable).growX().padBottom(2).row();

	contentTable = new Table();
	contentTable.touchable = Packages.arc.scene.event.Touchable.enabled;
	hudTable.add(contentTable).growX().row();

	let dragArmed = false;

	let dragListener = extend(InputListener, {
		touchDown(event, x, y, pointer, button) {
			// Desktop drags with the right button; touch devices with a finger.
			if (!uiUtils.isDragButton(button)) return false;
			dragArmed = true;
			isDragging = false;
			dragStartX = x;
			dragStartY = y;
			dragStageOffsetX = event.stageX - hudTable.x;
			dragStageOffsetY = event.stageY - hudTable.y;
			return true;
		},
		touchDragged(event, x, y, pointer) {
			if (!dragArmed) return false;
			if (!isDragging && (Math.abs(x - dragStartX) > 4 || Math.abs(y - dragStartY) > 4)) {
				isDragging = true;
			}
			if (isDragging) {
				let size = uiUtils.elementSize(hudTable);
				let sw = uiUtils.stageWidth();
				let sh = uiUtils.stageHeight();

				let targetX = event.stageX - dragStageOffsetX;
				let targetY = event.stageY - dragStageOffsetY;

				let nx = Mathf.clamp(targetX, 0, Math.max(0, sw - size.w));
				let ny = Mathf.clamp(targetY, 0, Math.max(0, sh - size.h));

				// Free-floating while dragging; the anchor is chosen on drop.
				cfg.anchorX = 'free';
				cfg.anchorY = 'free';
				cfg.offsetX = nx;
				cfg.offsetY = ny;
				cfg.x = nx;
				cfg.y = ny;
				hudTable.setPosition(nx, ny);
			}
			return true;
		},
		touchUp(event, x, y, pointer) {
			if (!dragArmed) return false;
			dragArmed = false;
			if (isDragging) {
				// Re-anchor, then persist. saveCfg() no longer stores a clamped
				// pixel value as the position, so resizes stay idempotent.
				let size = uiUtils.elementSize(hudTable);
				let det = uiUtils.detectAnchor(
					hudTable.x,
					hudTable.y,
					uiUtils.stageWidth(),
					uiUtils.stageHeight(),
					size.w,
					size.h,
					16
				);
				cfg.anchorX = det.anchorX;
				cfg.anchorY = det.anchorY;
				cfg.offsetX = det.offsetX;
				cfg.offsetY = det.offsetY;
				cfg.x = hudTable.x;
				cfg.y = hudTable.y;
				saveCfg();
				Timer.schedule(run(() => { isDragging = false; }), 0.1);
			} else {
				isDragging = false;
			}
			return true;
		}
	});

	headerTable.addListener(dragListener);

	hudTable.pack();
	Vars.ui.hudGroup.addChild(hudTable);

	applyAnchoredPosition();

	lastFingerprint = '';
	let data = getTeamsUnitsData();
	updateDeltas(data);
	rebuildContent(data);
}

// Derive the pixel position from (anchor, offset). Called at build time and on
// every window resize; it never writes the clamped result back into the stored
// offset, so F11 / mode changes cannot permanently shift the HUD.
function applyAnchoredPosition() {
	if (!hudTable) return;
	let size = uiUtils.elementSize(hudTable);
	cfg.x = uiUtils.computeX(cfg.anchorX, cfg.offsetX, uiUtils.stageWidth(), size.w);
	cfg.y = uiUtils.computeY(cfg.anchorY, cfg.offsetY, uiUtils.stageHeight(), size.h);
	hudTable.setPosition(cfg.x, cfg.y);
}

uiUtils.onResize(applyAnchoredPosition);

function openSettingsDialog(defaultTab) {
	let dialog = new BaseDialog(L10n('Units HUD Settings', 'Настройки HUD юнитов'));
	dialog.addCloseButton();

	let container = new Table();
	container.top().left().margin(10);

	let activeTab = (defaultTab === 'filter' || defaultTab === 'blacklist') ? 'filter' : 'general';
	let tabPane = new Table();

	function createCard(parent, title, titleColor) {
		let card = parent.table(Styles.black6).growX().padBottom(8).get();
		card.margin(8);
		card.top().left();
		card.add('[#' + (titleColor || 'ffd37f') + ']' + title + '[]').style(Styles.outlineLabel).fontScale(0.90).left().padBottom(4).row();
		card.image().color(Color.valueOf('3a3a46')).height(1.5).growX().padBottom(6).row();
		return card;
	}

	let renderTabs = () => {
		tabPane.clearChildren();
		if (activeTab === 'general') {
			buildGeneralSettings(tabPane, dialog, createCard);
		} else {
			buildFilterSettings(tabPane, dialog, createCard);
		}
	};

	let topBar = container.table(Styles.black6).growX().padBottom(8).get();
	topBar.margin(6);

	let genBtn, filterBtn;
	genBtn = topBar.button(L10n('General & Layout', 'Общие и расположение'), Styles.clearTogglet, () => {
		activeTab = 'general';
		genBtn.setChecked(true);
		filterBtn.setChecked(false);
		renderTabs();
	}).size(180, 38).padRight(6).get();

	filterBtn = topBar.button(L10n('Unit Blacklist', 'Чёрный список юнитов'), Styles.clearTogglet, () => {
		activeTab = 'filter';
		genBtn.setChecked(false);
		filterBtn.setChecked(true);
		renderTabs();
	}).size(180, 38).get();

	if (activeTab === 'general') {
		genBtn.setChecked(true);
		filterBtn.setChecked(false);
	} else {
		genBtn.setChecked(false);
		filterBtn.setChecked(true);
	}
	container.row();

	tabPane.top().left();
	container.add(tabPane).growX().row();

	let pane = new ScrollPane(container);
	pane.setScrollingDisabled(true, false);
	pane.setOverscroll(false, true);

	let dw = Math.min(Core.scene.getWidth() * 0.95, 760);
	let dh = Math.min(Core.scene.getHeight() * 0.85, 540);
	dialog.cont.add(pane).width(dw).height(dh);

	renderTabs();
	dialog.show();
}

function buildGeneralSettings(table, dialog, createCard) {
	table.top().left();

	// 1. Display & Interaction Card
	let c1 = createCard(table, L10n('Display & Interaction', 'Отображение и управление'), '50fa7b');

	c1.check(L10n('Show Units HUD', 'Показывать HUD юнитов'), cfg.enabled, (b) => {
		cfg.enabled = b;
		saveCfg();
		if (hudTable) hudTable.visible = b;
	}).left().pad(3).row();

	c1.check(L10n('Hide Empty Teams', 'Скрывать пустые команды'), cfg.hideEmpty, (b) => {
		cfg.hideEmpty = b;
		saveCfg();
		lastFingerprint = '';
		rebuildContent(getTeamsUnitsData());
	}).left().pad(3).row();

	c1.check(L10n('Draw Lines to Units on Hover', 'Линии к юнитам при наведении'), cfg.showLines, (b) => {
		cfg.showLines = b;
		saveCfg();
	}).left().pad(3).row();

	c1.check(L10n('Show +/- Count Changes (Deltas)', 'Показывать изменения количества +/-'), cfg.showDeltas, (b) => {
		cfg.showDeltas = b;
		saveCfg();
		lastFingerprint = '';
		rebuildContent(getTeamsUnitsData());
	}).left().pad(3).row();

	c1.check(L10n('Select in RTS on Click (Friendly)', 'Выделять в RTS по клику (свои)'), cfg.rtsOnClick, (b) => {
		cfg.rtsOnClick = b;
		saveCfg();
	}).left().pad(3).row();

	c1.check(L10n('Possess Unit on Double-Click', 'Брать управление юнитом по двойному клику'), cfg.doubleClickPossess, (b) => {
		cfg.doubleClickPossess = b;
		saveCfg();
	}).left().pad(3).row();

	let sortBtn;
	let getSortLabel = () => {
		if (cfg.sortBy === 'count') return L10n('Sort Units: [accent]By Count[]', 'Сортировка: [accent]по количеству[]');
		if (cfg.sortBy === 'name') return L10n('Sort Units: [accent]Alphabetical[]', 'Сортировка: [accent]по алфавиту[]');
		return L10n('Sort Units: [accent]Threat (Max HP)[]', 'Сортировка: [accent]по угрозе (макс. прочность)[]');
	};
	sortBtn = c1.button(getSortLabel(), Styles.grayt, () => {
		if (cfg.sortBy === 'threat') cfg.sortBy = 'count';
		else if (cfg.sortBy === 'count') cfg.sortBy = 'name';
		else cfg.sortBy = 'threat';
		saveCfg();
		sortBtn.setText(getSortLabel());
		lastFingerprint = '';
		rebuildContent(getTeamsUnitsData());
	}).size(280, 36).left().pad(4).get();

	table.row();

	// 2. Layout & Dimensions Card
	let c2 = createCard(table, L10n('Layout & Dimensions', 'Расположение и размеры'), '8be9fd');

	let iconSizeLbl = c2.add(L10n('[lightgray]Icon Size: [accent]', '[lightgray]Размер значков: [accent]') + cfg.iconSize + L10n('px[]', 'пкс[]')).left().pad(2).get();
	c2.row();
	c2.slider(14, 40, 2, cfg.iconSize, (v) => {
		cfg.iconSize = Math.round(v);
		iconSizeLbl.setText(L10n('[lightgray]Icon Size: [accent]', '[lightgray]Размер значков: [accent]') + cfg.iconSize + L10n('px[]', 'пкс[]'));
		saveCfg();
		lastFingerprint = '';
		rebuildContent(getTeamsUnitsData());
	}).growX().padBottom(6).row();

	let fontScaleLbl = c2.add(L10n('[lightgray]Font Scale: [accent]', '[lightgray]Масштаб шрифта: [accent]') + cfg.fontScale.toFixed(2) + '[]').left().pad(2).get();
	c2.row();
	c2.slider(0.5, 1.4, 0.05, cfg.fontScale, (v) => {
		cfg.fontScale = Math.round(v * 100) / 100;
		fontScaleLbl.setText(L10n('[lightgray]Font Scale: [accent]', '[lightgray]Масштаб шрифта: [accent]') + cfg.fontScale.toFixed(2) + '[]');
		saveCfg();
		lastFingerprint = '';
		rebuildContent(getTeamsUnitsData());
	}).growX().padBottom(6).row();

	let colsLbl = c2.add(L10n('[lightgray]Max Columns (per row): [accent]', '[lightgray]Макс. столбцов (в ряду): [accent]') + cfg.maxCols + '[]').left().pad(2).get();
	c2.row();
	c2.slider(3, 12, 1, cfg.maxCols, (v) => {
		cfg.maxCols = Math.round(v);
		colsLbl.setText(L10n('[lightgray]Max Columns (per row): [accent]', '[lightgray]Макс. столбцов (в ряду): [accent]') + cfg.maxCols + '[]');
		saveCfg();
		lastFingerprint = '';
		rebuildContent(getTeamsUnitsData());
	}).growX().padBottom(6).row();

	let intervalSec = (cfg.interval / 60).toFixed(1);
	let intervalLbl = c2.add(L10n('[lightgray]Update Interval: [accent]', '[lightgray]Интервал обновления: [accent]') + cfg.interval + L10n(' ticks (', ' тиков (') + intervalSec + L10n('s)[]', 'с)[]')).left().pad(2).get();
	c2.row();
	c2.slider(15, 180, 15, cfg.interval, (v) => {
		cfg.interval = Math.round(v);
		let s = (cfg.interval / 60).toFixed(1);
		intervalLbl.setText(L10n('[lightgray]Update Interval: [accent]', '[lightgray]Интервал обновления: [accent]') + cfg.interval + L10n(' ticks (', ' тиков (') + s + L10n('s)[]', 'с)[]'));
		saveCfg();
	}).growX().padBottom(6).row();

	table.row();

	// 2b. Healers escort
	let hCard = createCard(table, L10n('Healers follow', 'Хилеры за мной'), 'ff79c6');
	healers.buildSettings(hCard);

	// 3. Quick Actions Card
	let actCard = table.table(Styles.black6).growX().padBottom(2).get();
	actCard.margin(8);
	let actRow = actCard.table().center().get();

	actRow.button(L10n('[accent]Reset Window Position[]', '[accent]Сбросить позицию окна[]'), Styles.grayt, () => {
		let sw = uiUtils.stageWidth();
		let sh = uiUtils.stageHeight();
		cfg.anchorX = 'free';
		cfg.anchorY = 'free';
		cfg.x = Math.max(0, (sw - (hudTable ? hudTable.getWidth() : 200)) / 2);
		cfg.y = Math.max(0, (sh - (hudTable ? hudTable.getHeight() : 200)) / 2);
		cfg.offsetX = cfg.x;
		cfg.offsetY = cfg.y;
		saveCfg();
		if (hudTable) hudTable.setPosition(cfg.x, cfg.y);
		notify(L10n('[lightgray]Window position [green]reset', '[lightgray]Позиция окна [green]сброшена'));
	}).size(220, 36);
}

function buildFilterSettings(table, dialog, createCard) {
	table.top().left();

	let card = createCard(table, L10n('Unit Blacklist Filter', 'Фильтр чёрного списка юнитов'), 'ff5555');
	card.add(L10n('[lightgray]Click any unit icon below to toggle visibility in HUD: [green]Shown[] / [scarlet]Hidden[]', '[lightgray]Нажмите на значок юнита, чтобы показать или скрыть его в HUD: [green]Виден[] / [scarlet]Скрыт[]')).left().padBottom(8).row();

	let actRow = card.table().left().padBottom(8).get();
	actRow.button(L10n('[#73d216]Show All Units[]', '[#73d216]Показать всех[]'), Styles.grayt, () => {
		cfg.ignored = {};
		saveCfg();
		lastFingerprint = '';
		rebuildContent(getTeamsUnitsData());
		buildFilterSettings(table, dialog, createCard);
	}).size(160, 34).padRight(8);

	actRow.button(L10n('[#ff5555]Blacklist All Units[]', '[#ff5555]Скрыть всех[]'), Styles.grayt, () => {
		if (Vars.content) {
			Vars.content.getBy(ContentType.unit).each(cons((u) => {
				if (u && u.name) cfg.ignored[String(u.name)] = true;
			}));
			saveCfg();
			lastFingerprint = '';
			rebuildContent(getTeamsUnitsData());
			buildFilterSettings(table, dialog, createCard);
		}
	}).size(170, 34);

	card.row();

	let gridTable = card.table().top().left().padBottom(4).get();

	let allUnits = [];
	if (Vars.content) {
		Vars.content.getBy(ContentType.unit).each(cons((u) => {
			if (!u || !u.uiIcon || u.uiIcon === Core.atlas.find('error') || u.uiIcon === Core.atlas.find('clear')) return;
			allUnits.push(u);
		}));
	}

	allUnits.sort((a, b) => (b.health || 0) - (a.health || 0));

	let cols = 10;
	for (let i = 0; i < allUnits.length; i++) {
		let u = allUnits[i];
		let uName = String(u.name);

		let slot = gridTable.table().size(46, 46).pad(2).get();
		slot.touchable = Packages.arc.scene.event.Touchable.enabled;

		let borderTable = slot.table(Packages.mindustry.gen.Tex.whiteui).size(44, 44).center().get();
		let inner = borderTable.table(Styles.black5).size(38, 38).center().get();
		let img = inner.image(new Packages.arc.scene.style.TextureRegionDrawable(u.uiIcon)).size(30).get();

		let updateSlotVisual = () => {
			let hidden = !!cfg.ignored[uName];
			borderTable.setColor(hidden ? Packages.arc.graphics.Color.valueOf('e55454') : Packages.arc.graphics.Color.valueOf('54e565'));
			img.setColor(hidden ? Packages.arc.graphics.Color.valueOf('e55454') : Packages.arc.graphics.Color.white);
		};

		updateSlotVisual();

		slot.clicked(run(() => {
			if (cfg.ignored[uName]) {
				delete cfg.ignored[uName];
			} else {
				cfg.ignored[uName] = true;
			}
			saveCfg();
			lastFingerprint = '';
			rebuildContent(getTeamsUnitsData());
			updateSlotVisual();
		}));

		if ((i + 1) % cols === 0) {
			gridTable.row();
		}
	}
}

if (Vars.ui && Vars.ui.hudGroup) initUI();
else Events.on(ClientLoadEvent, initUI);

Events.on(WorldLoadEvent, () => {
	if (hudTable) {
		hudTable.remove();
		hudTable = null;
		setup = false;
	}
	lastFingerprint = '';
	activeHighlight = null;
	deltas = {};
	previousCounts = {};
	initUI();
});

Events.run(Trigger.update, () => {
	if (!setup || !hudTable) return;

	let isGame = Vars.state.isGame() && Vars.ui.hudfrag && Vars.ui.hudfrag.shown;
	if (!isGame || !cfg.enabled) {
		hudTable.visible = false;
		return;
	}

	hudTable.visible = true;

	updateTimer += Time.delta;
	let interval = cfg.interval || 60;
	if (updateTimer >= interval) {
		updateTimer = 0;
		let data = getTeamsUnitsData();
		updateDeltas(data);
		let fp = computeFingerprint(data);
		if (fp !== lastFingerprint) {
			lastFingerprint = fp;
			rebuildContent(data);
		}
	}
});

Events.run(Trigger.draw, () => {
	if (!Vars.state.isGame() || !Vars.ui.hudfrag || !Vars.ui.hudfrag.shown || !cfg.enabled || !cfg.showLines) return;

	let target = activeHighlight;
	if (!target) return;

	let originX = Core.camera.position.x;
	let originY = Core.camera.position.y;
	let myUnit = Vars.player ? Vars.player.unit() : null;
	if (myUnit && !myUnit.dead) {
		originX = myUnit.x;
		originY = myUnit.y;
	}

	let teamColor = target.team && target.team.color ? target.team.color : Pal.accent;

	Draw.z(Layer.max);
	Lines.stroke(0.75);
	Draw.color(teamColor, 0.35);

	Groups.unit.each(cons((u) => {
		if (!u || u.dead || !u.type) return;
		if (u.type.name === target.typeName && u.team === target.team) {
			Lines.line(originX, originY, u.x, u.y);
		}
	}));

	Draw.reset();
});

interceptor.add('units', (args) => {
	let sub = args[1] ? args[1].toLowerCase() : '';

	if (sub === 'settings' || sub === 'config' || sub === 'cfg' || sub === 'menu' || sub === 'ui' || sub === 's') {
		openSettingsDialog('general');
	} else if (sub === 'close' || sub === 'hide' || sub === 'off' || sub === '0') {
		cfg.enabled = false;
		saveCfg();
		if (hudTable) hudTable.visible = false;
		notify(L10n('[lightgray]Units HUD [scarlet]OFF', '[lightgray]HUD юнитов [scarlet]ВЫКЛ'));
	} else if (sub === 'open' || sub === 'show' || sub === 'on' || sub === '1') {
		cfg.enabled = true;
		saveCfg();
		if (hudTable) hudTable.visible = true;
		notify(L10n('[lightgray]Units HUD [green]ON', '[lightgray]HUD юнитов [green]ВКЛ'));
	} else if (sub === 'help') {
		notify(
			'[lightgray]!units <1/0?>\n' +
			L10n('[accent]!units settings[lightgray] (or !units s)', '[accent]!units settings[lightgray] (или !units s)')
		);
	} else {
		cfg.enabled = !cfg.enabled;
		saveCfg();
		if (hudTable) hudTable.visible = cfg.enabled;
		notify(L10n('[lightgray]Units HUD ', '[lightgray]HUD юнитов ') + (cfg.enabled ? L10n('[green]ON', '[green]ВКЛ') : L10n('[scarlet]OFF', '[scarlet]ВЫКЛ')));
	}
});

// Expose this module's config dialog to the mod settings screen (gear button).
require('pvp-tools/qol/core/settings-ui').register(
	'ui/units',
	L10n('Team Units HUD', 'HUD юнитов команд'),
	() => openSettingsDialog('general'),
	{ menuSafe: true }
);
