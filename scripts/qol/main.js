const L10n = require('pvp-tools/pvp/i18n');
const _logger = require('pvp-tools/qol/core/logger');

global.handleCrash = function (e) {
	if (!e) return;
	let msgStr = typeof e === 'string' ? e : e.message || String(e);
	if (msgStr.indexOf('Java class') > -1) return;

	_logger.err('Exception Caught: ' + msgStr + '\n' + (e.stack || ''));
	let alreadyReported = Core.settings.getBool('qol-error-reported', false);
	if (!alreadyReported && Vars.ui && Vars.ui.chatfrag) {
		let msg =
			L10n('[red][QoL] Fatal Error![]\n[lightgray]Something went wrong in QoL Control! Please check your last_log.txt in the game directory and send it to the mod creator.[]', '[red][QoL] Критическая ошибка![]\n[lightgray]Что-то пошло не так в QoL Control! Найдите last_log.txt в папке игры и отправьте его автору мода.[]');
		Vars.ui.chatfrag.addMessage(msg);
		Core.settings.put('qol-error-reported', true);
		if (typeof Core.settings.forceSave === 'function') {
			Core.settings.forceSave();
		}
	}
};

let oldCons = typeof cons !== 'undefined' ? cons : null;
if (oldCons) {
	global.cons = function (func) {
		return oldCons(function () {
			try {
				return func.apply(this, arguments);
			} catch (e) {
				handleCrash(e);
			}
		});
	};
}
let oldRun = typeof run !== 'undefined' ? run : null;
if (oldRun) {
	global.run = function (func) {
		return oldRun(function () {
			try {
				return func.apply(this, arguments);
			} catch (e) {
				handleCrash(e);
			}
		});
	};
}
let oldExtend = typeof extend !== 'undefined' ? extend : null;
if (oldExtend) {
	global.extend = function () {
		let args = Array.from(arguments);
		let obj = args[args.length - 1];
		if (obj && typeof obj === 'object') {
			for (let key in obj) {
				if (typeof obj[key] === 'function') {
					let oldFunc = obj[key];
					obj[key] = function () {
						try {
							return oldFunc.apply(this, arguments);
						} catch (e) {
							handleCrash(e);
							if (key.startsWith('touch')) return true;
							return null;
						}
					};
				}
			}
		}
		return oldExtend.apply(this, args);
	};
}

const logger = require('pvp-tools/qol/core/logger');
const pvpSettings = require('pvp-tools/pvp/settings');
const settingsUI = require('pvp-tools/qol/core/settings-ui');

let defaultSettings = {};

try {
	let mod = Vars.mods.getMod('pvp-tools');
	if (mod) {
		let file = mod.root.child('scripts').child('qol').child('settings.json');
		if (file.exists()) {
			defaultSettings = JSON.parse(file.readString());
		} else {
			logger.err('settings.json not found!');
		}
	}
} catch (e) {
	logger.err('Failed to read settings.json: ' + e);
}

const activeModules = [];
for (let modName in defaultSettings) {
	let isEnabled = Core.settings.getBool(
		'qol-control-' + modName,
		defaultSettings[modName]
	);
	if (isEnabled) {
		activeModules.push(modName);
	}
}

global.qolActiveModules = activeModules;

require('pvp-tools/qol/core/welcome');

for (let module of activeModules) {
	try {
		require('pvp-tools/qol/' + module);
		logger.info('Loaded qol-control/' + module);
	} catch (e) {
		logger.err('Failed to load ' + module);
		logger.err(e);
	}
}

if (activeModules.indexOf('ui/units') === -1) {
	const interceptor = require('pvp-tools/qol/core/interceptor');
	let dynamicLoaded = false;
	let dynamicLoadUnits = (args) => {
		if (dynamicLoaded) return;
		try {
			require('pvp-tools/qol/ui/units');
			dynamicLoaded = true;
			logger.info('Dynamically loaded qol-control/ui/units');
			if (args) interceptor.trigger('units', args);
		} catch (err) {
			logger.err('Failed to dynamic load ui/units: ' + err);
		}
	};
	interceptor.add('units', (args) => {
		dynamicLoadUnits(args);
	});
	interceptor.add('u', (args) => {
		dynamicLoadUnits(args);
	});
}

if (activeModules.indexOf('features/goto') === -1) {
	const interceptor = require('pvp-tools/qol/core/interceptor');
	let gotoLoaded = false;
	let dynamicLoadGoto = (args) => {
		if (gotoLoaded) return;
		try {
			require('pvp-tools/qol/features/goto');
			gotoLoaded = true;
			logger.info('Dynamically loaded qol-control/features/goto');
			if (args) interceptor.trigger('goto', args);
		} catch (err) {
			logger.err('Failed to dynamic load features/goto: ' + err);
		}
	};
	interceptor.add('goto', (args) => {
		dynamicLoadGoto(args);
	});
}
const toggleableFeatures = require('pvp-tools/qol/core/toggleable-features');

Events.on(WorldLoadEvent, cons((e) => {
	Time.run(60, run(() => {
		if (!Vars.state.isGame()) return;
		toggleableFeatures.forEach((t) => {
			if (Core.settings.getBool(t.key, t.def)) {
				logger.notify(t.msg);
			}
		});
	}));
}));

if (!Vars.headless) {
	let hasChanged = false;

	Events.on(
		ClientLoadEvent,
		cons((e) => {
			pvpSettings.registerTable(
				'qol',
				'QoL Control',
				cons((table) => {
					table
						.add(L10n('[accent]QoL Control Settings[]', '[accent]Настройки QoL Control[]'))
						.padBottom(10)
						.row();
					table
						.add(
							L10n('These settings only enable or disable the module import at startup.', 'Эти настройки только включают или отключают загрузку модулей при запуске.')
						)
						.padBottom(5)
						.row();
					table
						.add(
							L10n('They do not affect the internal settings of the features themselves.', 'На внутренние настройки самих функций они не влияют.')
						)
						.padBottom(5)
						.row();
					table
						.add(
							L10n('[coral]The game will request a restart upon exiting settings![]', '[coral]При выходе из настроек игра попросит перезапуск![]')
						)
						.padBottom(20)
						.row();

					let moduleDescriptions = {};
					try {
						let mod = Vars.mods.getMod('pvp-tools');
						if (mod) {
							let file = mod.root
								.child('scripts')
								.child('qol').child(L10n('module-descriptions.json', 'module-descriptions_ru.json'));
							if (file.exists()) {
								moduleDescriptions = JSON.parse(file.readString());
							} else {
								logger.err('module-descriptions.json not found!');
							}
						}
					} catch (e) {
						logger.err('Failed to read module-descriptions.json: ' + e);
					}

					for (let modName in defaultSettings) {
						(function (mName) {
							let displayName = L10n(mName
								.split('/')
								.map(
									(word) =>
										word.charAt(0).toUpperCase() +
										word.slice(1)
								)
								.join(': '), ({ 'core/optimizer': 'Оптимизатор FPS', 'core/unlocker': 'Разблокировка исследований', 'core/users': 'Пользователи мода', 'core/bind': 'Горячие клавиши', 'core/colors': 'Цвета', 'core/logicfix': 'Фикс вставки кода в процессоры', 'features/hp': 'Цифры урона', 'features/trange': 'Радиусы турелей', 'features/urange': 'Радиусы юнитов', 'features/lookat': 'Камера по координатам', 'features/here': 'Отправка координат', 'features/cghost': 'Очистка призраков построек', 'features/trace': 'Захват юнита', 'features/mining': 'Добыча юнитами', 'features/playermine': 'Автодобыча игрока', 'features/select': 'Выбор юнитов', 'features/autograb': 'Автосбор предметов', 'features/ai': 'ИИ юнита', 'features/mlog': 'Вставка Mlog', 'features/detector': 'Детектор процессоров', 'features/assist': 'Помощь в стройке', 'features/autofill': 'Автозаполнение', 'features/healers': 'Хилеры за мной', 'features/logger': 'Логгер действий', 'features/server': 'Менеджер серверов', 'features/mute': 'Мут игроков', 'features/map': 'Статистика карты', 'features/track': 'Отслеживание игроков', 'features/plan_range': 'Радиусы планируемых построек', 'features/multitask': 'Мультизадачность', 'features/omnirot': 'Быстрый поворот юнитов', 'features/aimbot': 'Аимбот', 'features/wave': 'Пропуск волн', 'features/goto': 'Полёт к курсору', 'ui/render': 'Отрисовка', 'ui/camera': 'Кнопка блокировки камеры', 'ui/table': 'Таблица схем', 'ui/buildpause': 'Кнопка паузы стройки', 'ui/binfo': 'Информация о постройке', 'ui/core': 'Ресурсы ядра', 'ui/quickchat': 'Быстрый чат', 'ui/map': 'Мини-карта', 'ui/cbinds': 'Экранные кнопки', 'ui/units': 'HUD юнитов', 'features/plansaver': 'Сохранение плана стройки', 'features/buildover': 'Стройка поверх', 'features/pumpfix': 'Фикс водяных экстракторов' })[mName] || mName);

							let key = 'qol-control-' + mName;
							let currentState = Core.settings.getBool(
								key,
								defaultSettings[mName]
							);

							table
								.table(
									cons((row) => {
										row.check(displayName, (b) => {
											Core.settings.put(key, b);
											hasChanged = true;
										})
											.checked(currentState)
											.left();

										row.add().growX();

										// Gear button, only for modules that registered
										// a settings UI at load time.
										if (settingsUI.has(mName)) {
											row.button(Icon.settings, Styles.clearNonei, () => {
												settingsUI.open(mName);
											})
												.size(40, 40)
												.right()
												.padLeft(6);
										}

										row.button('?', Styles.cleart, () => {
											let raw =
												moduleDescriptions[mName] ||
												L10n('No description available for ', 'Нет описания для ') +
													mName;
											let desc = String(raw).replace(/\\n/g, '\n');
											let d = new BaseDialog(displayName);
											let t = new Table();
											let textW = Math.min(Core.scene.getWidth() * 0.85, 780);
											t.add(desc)
												.width(textW)
												.wrap()
												.left();
											let p = new ScrollPane(t);
											let dw = Math.min(Core.scene.getWidth() * 0.92, 860);
											let dh = Math.min(Core.scene.getHeight() * 0.82, 560);
											d.cont
												.add(p)
												.width(dw)
												.height(dh)
												.row();
											d.addCloseButton();
											d.show();
										})
											.size(40, 40)
											.right()
											.padLeft(10);
									})
								)
								.growX()
								.padBottom(6)
								.row();
						})(modName);
					}

					let prefixKey = 'qol-control-prefix';
					let currentPrefix = Core.settings.get(prefixKey, '!');
					currentPrefix = ('' + (currentPrefix || '!')).trim();
					if (!currentPrefix) currentPrefix = '!';

					table
						.table(
							cons((prefTable) => {
								prefTable
									.add(L10n('[accent]Command Prefix:[]', '[accent]Префикс команд:[]'))
									.left()
									.padRight(10);

								let prefField = prefTable
									.field(currentPrefix, (text) => {
										let val = ('' + text).trim();
										if (!val) val = '!';
										Core.settings.put(
											prefixKey,
											new java.lang.String(val)
										);
										if (
											typeof Core.settings.forceSave ===
											'function'
										) {
											Core.settings.forceSave();
										}
									})
									.size(140, 40)
									.left()
									.get();

								prefTable.update(() => {
									try {
										let fresh = Core.settings.get(prefixKey, '!');
										fresh = ('' + (fresh || '!')).trim();
										if (!fresh) fresh = '!';
										if (prefField && !prefField.hasKeyboard() && prefField.getText() !== fresh) {
											prefField.setText(fresh);
										}
									} catch (e) {}
								});

								prefTable
									.button('?', Styles.cleart, () => {
										let d = new BaseDialog(
											L10n('Command Prefix', 'Префикс команд')
										);
										let t = new Table();
										t.add(
											L10n('Customize the command prefix for QoL Control.\n\n', 'Настройте префикс команд QoL Control.\n\n') +
												L10n('Default: [green]![]\n\n', 'По умолчанию: [green]![]\n\n') +
												L10n('Common prefixes: [accent]! ? . # $ ~ - /[]\n', 'Частые префиксы: [accent]! ? . # $ ~ - /[]\n') +
												L10n('You can specify multiple prefixes separated by space (e.g. [accent]! ?[]).\n\n', 'Можно указать несколько префиксов через пробел (напр. [accent]! ?[]).\n\n') +
												L10n('Leave empty to restore default [green]![]', 'Оставьте пустым, чтобы вернуть [green]![]')
										)
											.width(450)
											.wrap()
											.left();
										d.cont.add(t).pad(10);
										d.addCloseButton();
										d.show();
									})
									.size(40, 40)
									.left()
									.padLeft(10);
							})
						)
						.left()
						.padBottom(8)
						.row();

					let fooKey = 'qol-control-foo-client';
					let fooState = Core.settings.getBool(fooKey, false);
					table
						.check(L10n("Turn on if you using Foo's client", 'Включите, если вы используете Foo\'s Client'), (b) => {
							Core.settings.put(fooKey, b);
							hasChanged = true;
						})
						.checked(fooState)
						.left()
						.padBottom(6)
						.row();

					// Optimizer per-feature toggles
					if (typeof buildOptimizerSettings === 'function') {
						buildOptimizerSettings(table);
					}
				})
			);

			Vars.ui.settings.hidden(
				run(() => {
					if (hasChanged) {
						hasChanged = false;

						if (typeof Core.settings.forceSave === 'function') {
							Core.settings.forceSave();
						}

						Vars.ui.showConfirm(
							L10n('Restart Required', 'Нужен перезапуск'),
							L10n('You have changed QoL Control settings.\nA restart is required to apply them.\n\nExit the game now?', 'Вы изменили настройки QoL Control.\nЧтобы применить их, нужен перезапуск.\n\nВыйти из игры сейчас?'),
							run(() => {
								Core.app.exit();
							})
						);
					}
				})
			);
		})
	);
}

Events.on(
	ClientLoadEvent,
	cons((e) => {
		Vars.maxSchematicSize = 512;
		Vars.renderer.minZoom = 0.1;
		Vars.renderer.maxZoom = 10.0;
	})
);
