// Hotkeys for schematic buttons. A slot is the setting name of the button,
// for example "schematic0.1.2". The key is stored by KeyCode name ("G", "F5").
const SETTING = 'pvp-schem-keys';

let keys = null;

function load() {
	if (keys) return keys;
	try {
		keys = JSON.parse(Core.settings.getString(SETTING, '{}')) || {};
	} catch (e) {
		keys = {};
	}
	return keys;
}

function save() {
	Core.settings.put(SETTING, new java.lang.String(JSON.stringify(keys)));
}

function parseKey(text) {
	let name = String(text || '').trim().toUpperCase().replace(/ /g, '_');
	if (!name) return null;
	let all = KeyCode.values();
	for (let i = 0; i < all.length; i++) {
		let k = all[i];
		if (String(k.name()).toUpperCase() === name || (k.value != null && String(k.value).toUpperCase() === name)) return k;
	}
	return null;
}

function getKey(slot) {
	return load()[slot] || '';
}

function setKey(slot, name) {
	load();
	if (name) keys[slot] = name; else delete keys[slot];
	save();
}

// Returns the name of whatever already uses this key, or null.
function conflict(slot, key) {
	if (!key) return null;
	load();
	for (let other in keys) {
		if (other !== slot && keys[other] === String(key.name())) {
			let schem = Core.settings.getString(other, '');
			return 'схема ' + (schem || other);
		}
	}
	try {
		let all = Binding.values();
		for (let i = 0; i < all.length; i++) {
			let axis = Core.keybinds.get(all[i]);
			if (axis != null && (axis.key === key || (axis.min === key) || (axis.max === key))) {
				return String(Core.bundle.get('keybind.' + all[i].name() + '.name', all[i].name()));
			}
		}
	} catch (e) {}
	return null;
}

function findSchematic(name) {
	let found = null;
	Vars.schematics.all().each(s => {
		if (s.name() == name) found = s;
	});
	return found;
}

Events.run(Trigger.update, () => {
	if (!Vars.state.isGame() || Core.scene.hasKeyboard() || Vars.ui.chatfrag.shown()) return;
	load();
	for (let slot in keys) {
		let key = parseKey(keys[slot]);
		if (key == null || !Core.input.keyTap(key)) continue;
		let schem = findSchematic(Core.settings.getString(slot, ''));
		if (schem != null) Vars.control.input.useSchematic(schem);
		return;
	}
});

module.exports = {
	parseKey: parseKey,
	getKey: getKey,
	setKey: setKey,
	conflict: conflict
};
