const L10n = require('pvp-tools/pvp/i18n');
const interceptor = require('pvp-tools/qol/core/interceptor');
const notify = require('pvp-tools/qol/core/logger').notify;

var skipTask = null;
var skipLeft = 0;

function doOneSkip() {
	try {
		var action = null;
		var candidates = [
			'Packages.mindustry.net.Packets$AdminAction',
			'Packages.mindustry.net.Packets.AdminAction',
			'Packages.mindustry.net.Administration$AdminAction',
			'Packages.mindustry.net.Administration.AdminAction',
			'Packages.mindustry.net.NetServer$AdminAction',
			'Packages.mindustry.net.NetServer.AdminAction',
		];
		for (var i = 0; i < candidates.length; i++) {
			try {
				var cls = eval(candidates[i]);
				if (cls) {
					if (cls.wave) {
						action = cls.wave;
						break;
					}
					if (cls.WAVE) {
						action = cls.WAVE;
						break;
					}
					try {
						action = cls.valueOf('wave');
						break;
					} catch (e) {}
					try {
						action = cls.valueOf('WAVE');
						break;
					} catch (e) {}
				}
			} catch (e) {}
		}
		if (Vars.net.client()) {
			if (action) {
				var sent = false;
				try {
					Call.adminRequest(Vars.player, action, null);
					sent = true;
				} catch (e) {}
				if (!sent) {
					try {
						Call.adminRequest(Vars.player, action);
						sent = true;
					} catch (e) {}
				}
				if (!sent) {
					try {
						Call.adminRequest(action);
						sent = true;
					} catch (e) {}
				}
				if (!sent) {
					try {
						Call.adminRequest(null, action);
						sent = true;
					} catch (e) {}
				}
				if (sent) {
					notify(L10n('[accent]Skip wave request sent to server.', '[accent]Запрос на пропуск волны отправлен серверу.'));
				} else {
					notify(L10n('[red]Failed to send wave skip packet.', '[red]Не удалось отправить пакет пропуска волны.'));
				}
			} else {
				notify(L10n('[red]Failed to resolve wave action.', '[red]Не удалось определить действие пропуска волны.'));
			}
		} else {
			var handled = false;
			try {
				if (Vars.logic.skipWave) {
					Vars.logic.skipWave();
					handled = true;
				} else if (Vars.logic.runWave) {
					Vars.logic.runWave();
					handled = true;
				}
			} catch (e) {}
			if (!handled) {
				var wasWait = Vars.state.rules.waitEnemies;
				Vars.state.rules.waitEnemies = false;
				Vars.state.wavetime = 0;
				if (action) {
					try {
						Call.adminRequest(Vars.player, action, null);
					} catch (e) {}
				}
				Timer.schedule(function () {
					try {
						Vars.state.rules.waitEnemies = wasWait;
					} catch (e) {}
				}, 0.5);
			}
		}
	} catch (e) {
		notify(L10n('[red]Error performing skip: ', '[red]Ошибка при пропуске: ') + e);
	}
}

function cancelSkip() {
	if (skipTask) {
		skipTask.cancel();
		skipTask = null;
	}
	skipLeft = 0;
}

function startSkip(count) {
	cancelSkip();

	if (count <= 1) {
		doOneSkip();
		notify(
			L10n('[accent]Wave [white]', '[accent]Волна [white]') +
				(Vars.state.wave + 1) +
				L10n('[accent] incoming!', '[accent] наступает!')
		);
		return;
	}

	notify(
		L10n('[lightgray]Skipping [white]', '[lightgray]Пропускаем волны: [white]') +
			count +
			L10n('[lightgray] waves... (run [white]!wave[lightgray] again to cancel)', '[lightgray]... (введите [white]!wave[lightgray] ещё раз для отмены)')
	);
	skipLeft = count;

	function tick() {
		if (skipLeft <= 0 || !Vars.state.isGame()) {
			skipTask = null;
			skipLeft = 0;
			notify(
				L10n('[accent]Done. [lightgray]Now on wave [white]', '[accent]Готово. [lightgray]Сейчас волна [white]') +
					Vars.state.wave +
					'[lightgray].'
			);
			return;
		}
		doOneSkip();
		skipLeft--;
		if (skipLeft > 0) {
			skipTask = Timer.schedule(tick, 1.2);
		} else {
			skipTask = null;
			Timer.schedule(function () {
				notify(
					L10n('[accent]Done. [lightgray]Now on wave [white]', '[accent]Готово. [lightgray]Сейчас волна [white]') +
						Vars.state.wave +
						'[lightgray].'
				);
			}, 0.6);
		}
	}

	doOneSkip();
	skipLeft--;
	if (skipLeft > 0) {
		skipTask = Timer.schedule(tick, 1.2);
	} else {
		skipTask = null;
		Timer.schedule(function () {
			notify(
				L10n('[accent]Done. [lightgray]Now on wave [white]', '[accent]Готово. [lightgray]Сейчас волна [white]') +
					Vars.state.wave +
					'[lightgray].'
			);
		}, 0.6);
	}
}

interceptor.add('wave', function (args) {
	if (!Vars.state.isGame()) {
		notify(L10n('[red]Not in game.', '[red]Вы не в игре.'));
		return;
	}

	if (args[1] === 'status' || args[1] === 's') {
		var r = Vars.state.rules;
		notify(
			L10n('[accent]Wave info:\n', '[accent]Информация о волне:\n') +
				L10n('[lightgray]Wave: [white]', '[lightgray]Волна: [white]') +
				Vars.state.wave +
				'\n' +
				L10n('[lightgray]Enemies alive: [white]', '[lightgray]Врагов в живых: [white]') +
				Vars.state.enemies +
				'\n' +
				L10n('[lightgray]Wave timer: [white]', '[lightgray]Таймер волны: [white]') +
				Math.ceil(Vars.state.wavetime / 60) +
				L10n('s\n', 'с\n') +
				'[lightgray]waitEnemies: [white]' +
				r.waitEnemies +
				'\n' +
				'[lightgray]waveSending: [white]' +
				r.waveSending +
				'\n' +
				L10n('[lightgray]waves enabled: [white]', '[lightgray]волны включены: [white]') +
				r.waves +
				'\n' +
				L10n('[lightgray]Admin: [white]', '[lightgray]Админ: [white]') +
				Vars.player.admin
		);
		return;
	}

	if (!Vars.state.rules.waves) {
		notify(L10n('[red]Waves are not enabled on this map.', '[red]На этой карте волны отключены.'));
		return;
	}

	if (skipTask) {
		cancelSkip();
		notify(L10n('[lightgray]Wave skip cancelled.', '[lightgray]Пропуск волн отменён.'));
		return;
	}

	var count = 1;
	if (args[1] && !isNaN(parseInt(args[1]))) {
		count = Math.max(1, Math.min(parseInt(args[1]), 50));
	}

	startSkip(count);
});
