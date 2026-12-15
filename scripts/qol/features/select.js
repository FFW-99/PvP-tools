const L10n = require('pvp-tools/pvp/i18n');
const notify = require('pvp-tools/qol/core/logger').notify;
const interceptor = require('pvp-tools/qol/core/interceptor');

interceptor.add('select', (args) => {
	if (args.length === 1) {
		notify(L10n('[lightgrey]Usage: !select <units...>\nExample: !select poly mega\nSelects all units of specified types on your team and enables RTS control.', '[lightgrey]Использование: !select <units...>\nПример: !select poly mega\nВыделяет всех юнитов указанных типов вашей команды и включает режим RTS.'));
		return;
	}

	if (!Vars.control || !Vars.control.input) {
		notify(L10n('[scarlet]Control input is not initialized.', '[scarlet]Управление не инициализировано.'));
		return;
	}

	if (!Vars.control.input.selectedUnits) {
		notify(L10n('[scarlet]RTS selection (selectedUnits) is not available in this client.', '[scarlet]Выделение RTS (selectedUnits) недоступно в этом клиенте.'));
		return;
	}

	const specifiedTypes = {};
	for (let i = 1; i < args.length; i++) {
		specifiedTypes[args[i].toLowerCase()] = true;
	}

	Vars.control.input.selectedUnits.clear();

	let count = 0;
	Groups.unit.each((u) => {
		if (u.team === Vars.player.team() && !u.dead) {
			let typeName = u.type.name.toLowerCase();
			if (specifiedTypes.hasOwnProperty(typeName)) {
				Vars.control.input.selectedUnits.add(u);
				count++;
			}
		}
	});

	if (count > 0) {
		if ('commandMode' in Vars.control.input) {
			Vars.control.input.commandMode = true;
		}
		notify(L10n('[lightgrey]Selected [accent]', '[lightgrey]Выделено [accent]') + count + L10n('[lightgrey] units and enabled RTS control.', '[lightgrey] юнитов, режим RTS включён.'));
	} else {
		notify(L10n('[scarlet]No units of the specified types found on your team.', '[scarlet]В вашей команде нет юнитов указанных типов.'));
	}
});
