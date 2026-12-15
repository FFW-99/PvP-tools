// Shared limiter for automatic item actions, so servers do not reject or kick.
// Vanilla servers allow 25 block interactions per 6 seconds, and deposits are
// additionally limited by the itemDepositCooldown rule.
const WINDOW = 6000;
const MIN_GAP = 200;

let times = [];
let lastDeposit = 0;

function getLimit() {
	return Core.settings.getInt('pvp-action-limit2', 25);
}

function setLimit(v) {
	Core.settings.put('pvp-action-limit2', new java.lang.Integer(v));
}

function canAct() {
	let now = Time.millis();
	times = times.filter(t => now - t < WINDOW);
	if (times.length > 0 && now - times[times.length - 1] < MIN_GAP) return false;
	return times.length < getLimit();
}

function act() {
	times.push(Time.millis());
}

function canDeposit() {
	let cooldown = Vars.state.rules.itemDepositCooldown * 1000;
	return canAct() && Time.millis() - lastDeposit >= cooldown + 60;
}

function deposit() {
	lastDeposit = Time.millis();
	act();
}

module.exports = {
	getLimit: getLimit,
	setLimit: setLimit,
	canAct: canAct,
	act: act,
	canDeposit: canDeposit,
	deposit: deposit
};
