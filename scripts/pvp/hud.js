// Two HUD buttons: autofill on/off and autofill settings.
const pvpSettings = require('pvp-tools/pvp/settings');

if (!Vars.headless) {
	Events.on(ClientLoadEvent, cons(e => {
		let modules = global.qolActiveModules;
		if (!modules || modules.indexOf('features/autofill') === -1) return;
		const autofill = require('pvp-tools/qol/features/autofill');
		const size = Vars.mobile ? 40 : 30;
		pvpSettings.register('autofill', () => autofill.openSettings());

		Vars.ui.hudGroup.fill(cons(t => {
			t.top().right();
			t.margin(5);
			t.marginRight(215);

			let toggle = t.button(Icon.download, Styles.emptyTogglei, run(() => autofill.toggle())).size(size + 12).get();
			toggle.resizeImage(size);
			toggle.update(run(() => toggle.setChecked(autofill.isEnabled())));

			let config = t.button(Icon.settings, Styles.emptyi, run(() => autofill.openSettings())).size(size + 12).get();
			config.resizeImage(size);

			t.visibility = boolp(() => Vars.ui.hudfrag.shown && !Vars.state.isMenu());
		}));
	}));
}
