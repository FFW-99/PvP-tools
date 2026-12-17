// Two HUD buttons: autofill on/off and autofill settings.
const pvpSettings = require('pvp-tools/pvp/settings');
// modules can only be resolved while the mod loads, not later inside callbacks
const autofill = (global.qolActiveModules && global.qolActiveModules.indexOf('features/autofill') !== -1)
	? require('pvp-tools/qol/features/autofill') : null;
const healers = (global.qolActiveModules && global.qolActiveModules.indexOf('features/healers') !== -1)
	? require('pvp-tools/qol/features/healers') : null;

if (!Vars.headless) {
	Events.on(ClientLoadEvent, cons(e => {
		if (autofill == null) return;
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

			if (healers != null) {
				let hb = t.button(Icon.units, Styles.emptyTogglei, run(() => healers.toggle())).size(size + 12).get();
				hb.resizeImage(size);
				hb.update(run(() => hb.setChecked(healers.isEnabled())));
			}

			t.visibility = boolp(() => Vars.ui.hudfrag.shown && !Vars.state.isMenu());
		}));
	}));
}
