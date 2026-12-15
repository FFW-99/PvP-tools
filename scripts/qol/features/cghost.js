const L10n = require('pvp-tools/pvp/i18n');
const notify = require('pvp-tools/qol/core/logger').notify;
const interceptor = require('pvp-tools/qol/core/interceptor');

const cghostHandler = (args) => {
	let teamData = Vars.player.team().data();
	if (!teamData) return;
	let toRemove = new IntSeq();
	teamData.plans.each((plan) => {
		if (!Vars.world.build(plan.x, plan.y)) {
			let wx = plan.x * 8,
				wy = plan.y * 8;
			let danger = false;
			Vars.indexer.allBuildings(wx, wy, 800, (b) => {
				if (
					b.team !== Vars.player.team() &&
					b.block.range &&
					b.dst(wx, wy) <= b.block.range
				)
					danger = true;
			});
			if (danger) toRemove.add(Point2.pack(plan.x, plan.y));
		}
	});
	if (toRemove.size > 0) {
		Call.deletePlans(Vars.player, toRemove.toArray());
		notify(
			L10n('[lightgrey]Cleared [accent]', '[lightgrey]Убрано [accent]') + toRemove.size + L10n(' [lightgrey]ghosts', ' [lightgrey]призраков')
		);
	} else notify(L10n('[lightgrey]Ghosts clear', '[lightgrey]Призраков нет'));
};

interceptor.add('cghost', cghostHandler);
interceptor.add('cg', cghostHandler);
