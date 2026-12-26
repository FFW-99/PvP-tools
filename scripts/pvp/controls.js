// "Управление": a hotkey and an on-screen button for each PvP-tools function.
// Keys are stored by KeyCode name in "pvp-key-<id>"; "pvp-btn-<id>" shows the button.
// The row of buttons is dragged by its handle (right mouse button, or a finger on the handle).
const L10n = require('pvp-tools/pvp/i18n');
const pvpSettings = require('pvp-tools/pvp/settings');
const hotkeys = require('pvp-tools/pvp/hotkeys');
const healers = require('pvp-tools/pvp/healers');
// modules can only be resolved while the mod loads, not later inside callbacks
const autofill = (global.qolActiveModules && global.qolActiveModules.indexOf('features/autofill') !== -1)
	? require('pvp-tools/qol/features/autofill') : null;

const KeyCodeClass = Packages.arc.input.KeyCode;
const JBool = java.lang.Boolean;
const JStr = java.lang.String;
const JInt = java.lang.Integer;

const actions = [];
if (autofill != null) {
	actions.push({ id: 'autofill', title: L10n('Autofill', 'Автозаправка'), icon: 'download', isOn: () => autofill.isEnabled(), toggle: () => autofill.toggle() });
}
actions.push({ id: 'healers', title: L10n('Healers follow', 'Хилеры за мной'), icon: 'units', isOn: () => healers.isEnabled(), toggle: () => healers.toggle() });

function keyName(id) { return Core.settings.getString('pvp-key-' + id, ''); }
function setKeyName(id, name) { Core.settings.put('pvp-key-' + id, new JStr(name || '')); }
function showBtn(id) { return Core.settings.getBool('pvp-btn-' + id, false); }
function setShowBtn(id, on) { Core.settings.put('pvp-btn-' + id, new JBool(on)); }

// Returns what else uses this key, or null.
function conflictOf(id, name) {
	if (!name) return null;
	for (let i = 0; i < actions.length; i++) {
		if (actions[i].id !== id && keyName(actions[i].id) === name) return actions[i].title;
	}
	let key = hotkeys.parseKey(name);
	return key ? hotkeys.conflict('pvp-ctl-' + id, key) : null;
}

// ---- hotkeys ----
Events.run(Trigger.update, () => {
	if (!Vars.state.isGame() || Core.scene.hasKeyboard() || Vars.ui.chatfrag.shown() || Core.scene.hasDialog()) return;
	for (let i = 0; i < actions.length; i++) {
		let name = keyName(actions[i].id);
		if (!name) continue;
		let key = hotkeys.parseKey(name);
		if (key != null && Core.input.keyTap(key)) {
			actions[i].toggle();
			return;
		}
	}
});

// ---- settings page ----
function capture(onKey) {
	let d = new BaseDialog(L10n('Press a key', 'Нажмите клавишу'));
	d.cont.add(L10n('Press the key to use. Esc - cancel, Backspace - clear.', 'Нажмите нужную клавишу. Esc — отмена, Backspace — очистить.')).pad(20);
	d.addListener(extend(InputListener, {
		keyDown(event, keycode) {
			if (keycode === KeyCodeClass.escape) {
				d.hide();
			} else if (keycode === KeyCodeClass.backspace || keycode === KeyCodeClass.del) {
				onKey('');
				d.hide();
			} else {
				onKey(String(keycode.name()).toUpperCase());
				d.hide();
			}
			return true;
		},
	}));
	d.show();
}

function openSettings() {
	let dialog = new BaseDialog(L10n('Controls', 'Управление'));
	dialog.addCloseButton();
	let root = new Table();
	root.top().left().margin(10);

	function build() {
		root.clearChildren();
		root.add(L10n('[lightgray]A key and an on-screen button for each function. Drag the button row by its handle.[]',
			'[lightgray]Для каждой функции своя клавиша и кнопка на экране. Ряд кнопок перетаскивается за ручку слева.[]'))
			.wrap().width(420).left().padBottom(8).row();
		actions.forEach(a => {
			let card = new Table();
			card.left();
			card.add('[accent]' + a.title + '[]').left().padBottom(4).row();
			let line = new Table();
			line.left();
			let name = keyName(a.id);
			line.add(L10n('Key: ', 'Клавиша: ')).padRight(6);
			line.button(name || L10n('not set', 'не назначена'), Styles.defaultt, run(() => {
				capture(n => {
					setKeyName(a.id, n);
					build();
				});
			})).size(160, 40);
			card.add(line).left().row();
			let conflict = conflictOf(a.id, name);
			if (conflict) {
				card.add('[scarlet]' + L10n('Conflicts with: ', 'Конфликт с: ') + conflict + '[]').left().row();
			}
			card.check(L10n('Button on screen', 'Кнопка на экране'), showBtn(a.id), b => setShowBtn(a.id, b)).left().padTop(4).row();
			root.add(card).left().padBottom(10).row();
		});
	}
	build();

	let pane = new ScrollPane(root);
	pane.setScrollingDisabled(true, false);
	dialog.cont.add(pane).width(Math.min(Core.scene.getWidth() * 0.95, 460)).height(Math.min(Core.scene.getHeight() * 0.8, 420));
	dialog.show();
}

pvpSettings.register('controls', openSettings);

// ---- on-screen buttons ----
if (!Vars.headless) {
	Events.on(ClientLoadEvent, cons(e => {
		const size = Vars.mobile ? 40 : 32;
		let bar = new Table();
		bar.background(Styles.black6);
		bar.touchable = Touchable.enabled;
		let sig = '';

		function posX() { return Core.settings.getInt('pvp-ctl-x', Math.round(Core.graphics.getWidth() * 0.4)); }
		function posY() { return Core.settings.getInt('pvp-ctl-y', Math.round(Core.graphics.getHeight() - 120)); }

		function rebuild() {
			bar.clearChildren();
			let handle = bar.button(Icon.move, Styles.emptyi, run(() => {})).size(size).pad(2).get();
			handle.resizeImage(size * 0.7);
			let dx = 0,
				dy = 0;
			handle.addListener(extend(InputListener, {
				touchDown(ev, x, y, p, btn) {
					dx = ev.stageX - bar.x;
					dy = ev.stageY - bar.y;
					return true;
				},
				touchDragged(ev, x, y, p) {
					let nx = Mathf.clamp(ev.stageX - dx, 0, Math.max(0, Core.scene.getWidth() - bar.getWidth()));
					let ny = Mathf.clamp(ev.stageY - dy, 0, Math.max(0, Core.scene.getHeight() - bar.getHeight()));
					bar.setPosition(nx, ny);
				},
				touchUp(ev, x, y, p, btn) {
					Core.settings.put('pvp-ctl-x', new JInt(Math.round(bar.x)));
					Core.settings.put('pvp-ctl-y', new JInt(Math.round(bar.y)));
				},
			}));
			actions.forEach(a => {
				if (!showBtn(a.id)) return;
				let b = bar.button(Icon[a.icon], Styles.emptyTogglei, run(() => a.toggle())).size(size).pad(2).get();
				b.resizeImage(size * 0.8);
				b.update(run(() => b.setChecked(a.isOn())));
			});
			bar.pack();
			bar.setPosition(posX(), posY());
		}

		bar.update(run(() => {
			let s = actions.map(a => (showBtn(a.id) ? '1' : '0')).join('');
			if (s !== sig) {
				sig = s;
				rebuild();
			}
		}));
		bar.visibility = boolp(() => Vars.ui.hudfrag.shown && !Vars.state.isMenu() && sig.indexOf('1') !== -1);
		Core.scene.add(bar);
	}));
}

module.exports = { actions: actions };
