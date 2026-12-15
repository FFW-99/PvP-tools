const L10n = require('pvp-tools/pvp/i18n');
// Settings keys for every feature that shows a status line on world load.
module.exports = [
	{ key: 'qol-assist-enabled', def: false, msg: L10n('[lightgrey]Assist [green]ON', '[lightgrey]Помощь в стройке [green]ВКЛ') },
	{ key: 'qol-track-enabled', def: false, msg: L10n('[lightgray]Tracking [green]ON', '[lightgray]Отслеживание [green]ВКЛ') },
	{ key: 'qol-logger-enabled', def: false, msg: L10n('[lightgrey]Logger [green]ON', '[lightgrey]Логгер [green]ВКЛ') },
	{ key: 'qol-playermine-enabled', def: false, msg: L10n('[lightgray]Player Auto-Mine:[] [green]ON[]', '[lightgray]Автодобыча игрока:[] [green]ВКЛ[]') },
	{ key: 'qol-autofill-enabled', def: false, msg: L10n('[lightgrey]Autofill [green]ON', '[lightgrey]Автозаполнение [green]ВКЛ') },
	{ key: 'qol-grab-active', def: false, msg: L10n('[lightgrey]Grab [green]ON', '[lightgrey]Автосбор [green]ВКЛ') },
	{ key: 'qol-aim-active', def: false, msg: L10n('[lightgrey]Aimbot [green]ON', '[lightgrey]Аимбот [green]ВКЛ') },
	{ key: 'qol-trange-enabled', def: false, msg: L10n('[lightgrey]Turret Ranges [green]ON', '[lightgrey]Радиусы турелей [green]ВКЛ') },
	{ key: 'qol-urange-enabled', def: false, msg: L10n('[lightgrey]Enemy Unit Ranges [green]ON', '[lightgrey]Радиусы вражеских юнитов [green]ВКЛ') },
	{ key: 'qol-units-enabled', def: false, msg: L10n('[lightgrey]Units HUD [green]ON', '[lightgrey]HUD юнитов [green]ВКЛ') },
	{ key: 'qol-hp-enabled', def: true, msg: L10n('[lightgrey]HP Display [green]ON', '[lightgrey]Отображение урона/HP [green]ВКЛ') },
];
