const L10n = require('pvp-tools/pvp/i18n');
const notify = require('pvp-tools/qol/core/logger').notify;
const limiter = require('pvp-tools/pvp/limiter');

const grab = {
	active: Core.settings.getBool('qol-grab-active', false),
	item: null,
	min: Core.settings.getInt('qol-grab-min', 10),
	targets: [],
	index: 0,
	lastGrab: 0,
	lastSearch: 0,
	range: 216,
	effects: Core.settings.getBool('qol-grab-effects', true),
};

try {
	let itemName = Core.settings.getString('qol-grab-item', '');
	if (itemName) {
		grab.item = Vars.content.getByName(ContentType.item, itemName);
	}
} catch (e) {}

function findTargets() {
	grab.targets = [];
	let u = Vars.player.unit();
	if (!u) return;
	Vars.indexer.allBuildings(u.x, u.y, grab.range, (b) => {
		if (b.team === Vars.player.team() && b.items) grab.targets.push(b);
	});
}

Events.on(WorldLoadEvent, () => {
	grab.targets = [];
});

Events.run(Trigger.draw, () => {
	if (
		!grab.active ||
		!grab.item ||
		grab.targets.length === 0 ||
		!grab.effects
	)
		return;

	Draw.color(Pal.accent);
	Draw.alpha(Math.abs(Math.sin(Time.time / 15)));

	for (let b of grab.targets) {
		if (b.isValid() && b.items.get(grab.item) >= grab.min) {
			Drawf.select(b.x, b.y, b.block.size * 4, Pal.accent);
		}
	}
	Draw.reset();
});

Events.run(Trigger.update, () => {
	let u = Vars.player.unit();
	if (!u || !grab.active || !grab.item) return;

	let now = Time.millis();

	if (now > grab.lastSearch) {
		findTargets();
		grab.lastSearch = now + 1000;
	}

	if (grab.targets.length === 0 || now - grab.lastGrab < 250) return;

	let space = u.type.itemCapacity - u.stack.amount;
	if (u.stack.amount > 0 && u.stack.item !== grab.item) space = 0;

	if (space > 0) {
		let checked = 0;
		let r2 = grab.range * grab.range;

		while (checked < grab.targets.length) {
			grab.index = (grab.index + 1) % grab.targets.length;
			let b = grab.targets[grab.index];

			if (b && b.isValid() && b.team === Vars.player.team()) {
				if (u.dst2(b) <= r2) {
					let has = b.items.get(grab.item);
					if (has >= grab.min && limiter.canAct()) {
						limiter.act();
						Call.requestItem(
							Vars.player,
							b,
							grab.item,
							Math.min(has, space)
						);
						grab.lastGrab = now;
						return;
					}
				}
			} else if (b) {
				grab.targets.splice(grab.index, 1);
				continue;
			}
			checked++;
		}
	}
});

const interceptor = require('pvp-tools/qol/core/interceptor');

const grabHandler = (args) => {
	let sub = args[1] ? args[1].toLowerCase() : '';

	if (sub === 'effects' || sub === 'e') {
		grab.effects = interceptor.parseToggle(grab.effects, args[2]);
		Core.settings.put('qol-grab-effects', grab.effects);
		return notify(
			L10n('[lightgrey]Effects ', '[lightgrey]Эффекты ') +
				(grab.effects ? L10n('[green]ON', '[green]ВКЛ') : L10n('[scarlet]OFF', '[scarlet]ВЫКЛ'))
		);
	}

	if (sub === 'min' && args[2]) {
		let val = parseInt(args[2]);
		if (isNaN(val) || val < 1) return notify(L10n('[scarlet]<min> invalid', '[scarlet]Неверное значение <min>'));
		grab.min = val;
		Core.settings.put('qol-grab-min', new java.lang.Integer(grab.min));
		return notify(L10n('[lightgrey]Grab <min> [accent]', '[lightgrey]Забор <min> [accent]') + val);
	}

	if (sub === 'status' || sub === 's') {
		return notify(
			L10n('[lightgrey]State ', '[lightgrey]Состояние ') +
				(grab.active ? L10n('[green]ON', '[green]ВКЛ') : L10n('[scarlet]OFF', '[scarlet]ВЫКЛ')) +
				L10n('\n[lightgrey]Item ', '\n[lightgrey]Предмет ') +
				(grab.item ? '[accent]' + grab.item.name : L10n('none', 'нет')) +
				L10n('\n[lightgrey]Min [accent]', '\n[lightgrey]Мин. [accent]') +
				grab.min +
				L10n('\n[lightgrey]Effects ', '\n[lightgrey]Эффекты ') +
				(grab.effects ? L10n('[green]ON', '[green]ВКЛ') : L10n('[scarlet]OFF', '[scarlet]ВЫКЛ'))
		);
	}

	let found = sub ? Vars.content.getByName(ContentType.item, sub) : null;
	if (found) {
		grab.item = found;
		grab.active = true;
		Core.settings.put('qol-grab-item', found.name);
		Core.settings.put('qol-grab-active', grab.active);
		return notify(
			L10n('[lightgrey]Grab [green]ON [lightgrey]([accent]', '[lightgrey]Забор [green]ВКЛ [lightgrey]([accent]') +
				found.name +
				'[lightgrey])'
		);
	}

	let toggleArg = args[1];
	if (sub && !interceptor.isBooleanArg(sub)) {
		return notify(
			L10n('[lightgray]Usage: !grab <item> or !grab <1/0?> or !grab min <val> or !grab effects <1/0?>', '[lightgray]Использование: !grab <item> или !grab <1/0?> или !grab min <val> или !grab effects <1/0?>')
		);
	}

	grab.active = interceptor.parseToggle(grab.active, toggleArg);
	Core.settings.put('qol-grab-active', grab.active);
	return notify(
		L10n('[lightgrey]Grab ', '[lightgrey]Забор ') + (grab.active ? L10n('[green]ON', '[green]ВКЛ') : L10n('[scarlet]OFF', '[scarlet]ВЫКЛ'))
	);
};

interceptor.add('grab', grabHandler);
interceptor.add('gr', grabHandler);
