const L10n = require('pvp-tools/pvp/i18n');
const notify = require('pvp-tools/qol/core/logger').notify;
const interceptor = require('pvp-tools/qol/core/interceptor');

let lastReplacedCoords = [];
const DELAY_FRAMES = 3;

const qolDir = Vars.dataDirectory.child('qol');
const mlogDir = qolDir.child('mlog');

Events.on(
	WorldLoadEvent,
	cons((e) => {
		lastReplacedCoords = [];
	})
);

function ensureRegexJson() {
	if (!qolDir.exists()) qolDir.mkdirs();
	if (!mlogDir.exists()) mlogDir.mkdirs();

	let jsonFile = mlogDir.child('regex.json');
	if (!jsonFile.exists()) {
		let modRoot = Vars.mods.getMod('pvp-tools');
		if (modRoot) {
			let defaultJson = modRoot.root.child('mlog').child('regex.json');
			if (defaultJson.exists()) {
				defaultJson.copyTo(jsonFile);
			} else {
				jsonFile.writeString('{}');
			}
		} else {
			jsonFile.writeString('{}');
		}
	}
	return jsonFile;
}

const detectorHandler = (args) => {
	if (args.length < 2) {
		notify(
			'[lightgray]!detector <name>\n!detector log\n\n!dt <name>\n!dt log'
		);
		return;
	}

	let subcmd = args[1].toLowerCase();

	if (subcmd === 'log') {
		if (lastReplacedCoords.length === 0) {
			notify(L10n('[lightgray]History empty', '[lightgray]История пуста'));
		} else {
			let coordsStr = lastReplacedCoords
				.map((c) => c.x + ' ' + c.y)
				.join('[accent] | [lightgrey]');
			notify(L10n('[lightgray]Last used:\n', '[lightgray]Последние использованные:\n') + coordsStr);
		}
		return;
	}

	let jsonFile = ensureRegexJson();

	if (!jsonFile.exists()) {
		notify(L10n('[scarlet]File qol/mlog/regex.json not found', '[scarlet]Файл qol/mlog/regex.json не найден'));
		return;
	}

	let parsed;
	try {
		parsed = JSON.parse(jsonFile.readString());
	} catch (err) {
		notify(L10n('[scarlet]JSON parse error in regex.json', '[scarlet]Ошибка разбора JSON в regex.json'));
		return;
	}

	let rules = parsed[subcmd];
	if (!rules || !Array.isArray(rules)) {
		notify("[scarlet]Regex '" + subcmd + L10n("' not found in JSON", "' не найден в JSON"));
		return;
	}

	let compiledRules = [];
	for (let i = 0; i < rules.length; i++) {
		if (rules[i].regex && rules[i].input) {
			try {
				compiledRules.push({
					rx: java.util.regex.Pattern.compile(rules[i].regex),
					input: rules[i].input,
				});
			} catch (err) {}
		}
	}

	if (compiledRules.length === 0) {
		notify(L10n("[scarlet]No valid rules for '", "[scarlet]Нет подходящих правил для '") + subcmd + "'");
		return;
	}

	let LogicBlock = Packages.mindustry.world.blocks.logic.LogicBlock;
	let team = Vars.player.team();
	let toReplace = [];

	Groups.build.each(
		cons((b) => {
			if (b.team == team && b.block instanceof LogicBlock) {
				let currentCode = b.code != null ? String(b.code) : '';
				if (currentCode !== '') {
					for (let i = 0; i < compiledRules.length; i++) {
						if (compiledRules[i].rx.matcher(currentCode).find()) {
							toReplace.push({
								build: b,
								input: compiledRules[i].input,
							});
							break;
						}
					}
				}
			}
		})
	);

	if (toReplace.length === 0) {
		notify(L10n('[lightgray]No matching processors found', '[lightgray]Подходящие процессоры не найдены'));
		return;
	}

	lastReplacedCoords = [];
	notify(L10n('[accent]Found ', '[accent]Найдено процессоров: ') + toReplace.length + L10n(' processors...', '...'));

	for (let i = 0; i < toReplace.length; i++) {
		let item = toReplace[i];

		Time.run(i * DELAY_FRAMES, () => {
			if (item.build.isValid()) {
				try {
					let compressed = LogicBlock.compress(
						item.input,
						item.build.links
					);
					item.build.configure(compressed);
					lastReplacedCoords.push({
						x: item.build.tileX(),
						y: item.build.tileY(),
					});
				} catch (err) {}
			}
		});
	}
};

interceptor.add('detector', detectorHandler);
interceptor.add('dt', detectorHandler);
