const L10n = require('pvp-tools/pvp/i18n');
const interceptor = require('pvp-tools/qol/core/interceptor');

let worldProcessorStats = {};

Events.on(WorldLoadEvent, () => {
	worldProcessorStats = {};
	Groups.build.each(
		cons((b) => {
			if (b.block.name === 'world-processor') {
				let tId = b.team.id;
				if (!worldProcessorStats[tId]) {
					let hex = b.team.color.toString().substring(0, 6);
					worldProcessorStats[tId] = {
						name: b.team.name,
						wp: 0,
						color: hex,
					};
				}
				worldProcessorStats[tId].wp++;
			}
		})
	);
});

function addHeader(table, text) {
	table
		.add('[accent]==' + text + '==')
		.padTop(15)
		.padBottom(5)
		.row();
}

function addRow(table, key, value, wrapWidth) {
	table
		.add('[lightgray]' + key + ': []')
		.left()
		.top();
	let cell = table.add(String(value)).left().padLeft(5);
	if (wrapWidth) {
		cell.wrap().width(wrapWidth);
	}
	cell.row();
}

function showMapDialog() {
	if (!Vars.state.isPlaying()) return;

	let dialog = new BaseDialog(L10n('Map Info', 'Информация о карте'));
	dialog.addCloseButton();

	let t = new Table();
	t.margin(14);

	let map = Vars.state.map;
	let rules = Vars.state.rules;

	let screenWidth = Core.scene.getWidth();
	let dynamicWrapWidth = Math.min(screenWidth * 0.8, 800);

	addHeader(t, L10n('General', 'Общее'));
	addRow(t, L10n('Name', 'Название'), map.name());
	addRow(t, L10n('Author', 'Автор'), map.author());
	addRow(t, L10n('Size', 'Размер'), Vars.world.width() + ' x ' + Vars.world.height());
	addRow(t, L10n('Mode', 'Режим'), rules.mode().name());

	let desc = map.description();
	if (desc) {
		t.add(L10n('[lightgray]Description:[]', '[lightgray]Описание:[]')).left().top().padTop(5).row();
		t.add(desc).left().wrap().width(dynamicWrapWidth).padBottom(5).row();
	}

	addHeader(t, L10n('Teams Info', 'Команды'));
	let hasWp = false;
	for (let id in worldProcessorStats) {
		if (Object.prototype.hasOwnProperty.call(worldProcessorStats, id)) {
			let stat = worldProcessorStats[id];
			if (stat.wp > 0) {
				hasWp = true;
				let teamName = '[#' + stat.color + ']' + stat.name + '[]';
				addRow(t, teamName, L10n('WorldProcs: ', 'Мировых процессоров: ') + stat.wp);
			}
		}
	}
	if (!hasWp) {
		addRow(t, L10n('World Processors', 'Мировые процессоры'), L10n('None', 'Нет'));
	}

	addHeader(t, L10n('Global Multipliers', 'Общие множители'));
	addRow(t, L10n('Build Speed', 'Скорость строительства'), 'x' + rules.buildSpeedMultiplier);
	addRow(t, L10n('Block Health', 'Прочность блоков'), 'x' + rules.blockHealthMultiplier);
	addRow(t, L10n('Block Damage', 'Урон блоков'), 'x' + rules.blockDamageMultiplier);
	addRow(t, L10n('Unit Build Speed', 'Скорость производства юнитов'), 'x' + rules.unitBuildSpeedMultiplier);
	addRow(t, L10n('Unit Health', 'Прочность юнитов'), 'x' + rules.unitHealthMultiplier);
	addRow(t, L10n('Unit Damage', 'Урон юнитов'), 'x' + rules.unitDamageMultiplier);
	addRow(t, L10n('Solar Power', 'Солнечная энергия'), 'x' + rules.solarMultiplier);

	let customTeamRules = [];
	let activeTeams = Vars.state.teams.getActive();

	activeTeams.each(
		cons((teamData) => {
			let team = teamData.team;
			let tr = rules.teams.get(team);

			if (tr) {
				let diffs = [];

				if (tr.buildSpeedMultiplier !== 1)
					diffs.push(L10n('BuildSpd: x', 'Скор. стройки: x') + tr.buildSpeedMultiplier);
				if (tr.blockHealthMultiplier !== 1)
					diffs.push(L10n('BlkHP: x', 'Прочн. блоков: x') + tr.blockHealthMultiplier);
				if (tr.blockDamageMultiplier !== 1)
					diffs.push(L10n('BlkDmg: x', 'Урон блоков: x') + tr.blockDamageMultiplier);
				if (tr.unitBuildSpeedMultiplier !== 1)
					diffs.push(L10n('UnitBuildSpd: x', 'Скор. произв. юнитов: x') + tr.unitBuildSpeedMultiplier);
				if (tr.unitHealthMultiplier !== 1)
					diffs.push(L10n('UnitHP: x', 'Прочн. юнитов: x') + tr.unitHealthMultiplier);
				if (tr.unitDamageMultiplier !== 1)
					diffs.push(L10n('UnitDmg: x', 'Урон юнитов: x') + tr.unitDamageMultiplier);
				if (tr.infiniteResources) diffs.push(L10n('InfRes: true', 'Беск. ресурсы: да'));
				if (tr.infiniteAmmo) diffs.push(L10n('InfAmmo: true', 'Беск. боеприпасы: да'));
				if (tr.cheat) diffs.push(L10n('Cheat: true', 'Читы: да'));

				if (diffs.length > 0) {
					let hex = team.color.toString().substring(0, 6);
					customTeamRules.push({
						name: '[#' + hex + ']' + team.name + '[]',
						text: diffs.join(', '),
					});
				}
			}
		})
	);

	if (customTeamRules.length > 0) {
		addHeader(t, L10n('Custom Team Rules', 'Особые правила команд'));
		for (let i = 0; i < customTeamRules.length; i++) {
			addRow(
				t,
				customTeamRules[i].name,
				customTeamRules[i].text,
				dynamicWrapWidth
			);
		}
	}

	addHeader(t, L10n('Waves & Spawns', 'Волны и спавн'));
	addRow(t, L10n('Waves Enabled', 'Волны включены'), rules.waves);
	addRow(t, L10n('Wave Timer', 'Таймер волн'), rules.waveTimer);
	if (rules.waves) {
		addRow(t, L10n('Wave Spacing', 'Интервал волн'), rules.waveSpacing / 60 + L10n('s', 'с'));
		addRow(t, L10n('Drop Zone Radius', 'Радиус зоны высадки'), rules.dropZoneRadius / 8 + L10n(' tiles', ' клеток'));
	}

	addHeader(t, L10n('Restrictions & Rules', 'Ограничения и правила'));
	addRow(t, L10n('Attack Mode', 'Режим атаки'), rules.attackMode);
	addRow(t, L10n('Core Protection', 'Защита ядра'), rules.polygonCoreProtection);
	addRow(
		t,
		L10n('Enemy Core Build Radius', 'Радиус запрета стройки у вражеского ядра'),
		rules.enemyCoreBuildRadius / 8 + L10n(' tiles', ' клеток')
	);
	addRow(t, L10n('Fire', 'Огонь'), rules.fire);
	addRow(t, L10n('Reactor Explosions', 'Взрывы реакторов'), rules.reactorExplosions);
	addRow(t, L10n('Unit Ammo', 'Боеприпасы юнитов'), rules.unitAmmo);
	addRow(t, L10n('Lighting', 'Освещение'), rules.lighting);
	addRow(t, L10n('Fog of War', 'Туман войны'), rules.fog);

	addHeader(t, L10n('Banned Content', 'Запрещённый контент'));
	let bannedB = [];
	rules.bannedBlocks.each(
		cons((b) => bannedB.push(b.emoji() + ' ' + b.localizedName))
	);
	addRow(
		t,
		L10n('Banned Blocks', 'Запрещённые блоки'),
		bannedB.length > 0 ? bannedB.join(', ') : L10n('None', 'Нет'),
		dynamicWrapWidth
	);

	let bannedU = [];
	rules.bannedUnits.each(
		cons((u) => bannedU.push(u.emoji() + ' ' + u.localizedName))
	);
	addRow(
		t,
		L10n('Banned Units', 'Запрещённые юниты'),
		bannedU.length > 0 ? bannedU.join(', ') : L10n('None', 'Нет'),
		dynamicWrapWidth
	);

	let scroll = new ScrollPane(t);
	scroll.setScrollingDisabled(false, false);

	dialog.cont
		.add(scroll)
		.width(screenWidth * 0.9)
		.height(Core.scene.getHeight() * 0.9);
	dialog.show();
}

interceptor.add('map', (args) => {
	Core.app.post(() => {
		showMapDialog();
	});
});
