// One "PvP-tools" entry in the game settings; every part opens from inside it.
const sections = {};

// The order of the buttons on the screen.
const ORDER = [
	['autofill', 'Автозаправка', Icon.download],
	['drill', 'Автобур', Icon.production],
	['eui', 'extended UI (схемы, HP)', Icon.paste],
	['qol', 'QoL Control', Icon.logic],
];

function register(id, open) {
	sections[id] = open;
}

// For parts that build their settings into a table.
function registerTable(id, title, build) {
	register(id, () => {
		let dialog = new BaseDialog(title);
		let table = new SettingsMenuDialog.SettingsTable();
		build.get(table);
		dialog.cont.pane(table).grow();
		dialog.addCloseButton();
		dialog.show();
	});
}

if (!Vars.headless) {
	Events.on(ClientLoadEvent, cons(e => {
		Vars.ui.settings.addCategory(
			'PvP-tools',
			new TextureRegionDrawable(Core.atlas.find('pvp-tools-logo')),
			cons(table => {
				ORDER.forEach(entry => {
					table.button(entry[1], entry[2], Styles.defaultt, run(() => {
						let open = sections[entry[0]];
						if (open) {
							open();
						} else {
							Vars.ui.showInfo('Эта часть выключена или не загрузилась.\nПроверь настройки QoL Control и перезапусти игру.');
						}
					})).size(320, 56).pad(4).row();
				});
			})
		);
	}));
}

module.exports = {
	register: register,
	registerTable: registerTable
};
