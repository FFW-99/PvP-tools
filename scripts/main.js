// PvP-tools by FFW. Each part is loaded separately so one failure does not stop the rest.
// Loaded first so that parts loaded later get it from the require cache.
require('pvp-tools/pvp/i18n');

const parts = ['qol/main', 'eui/main', 'drill/main', 'pvp/healers', 'pvp/controls', 'pvp/hud'];

parts.forEach(part => {
	try {
		require('pvp-tools/' + part);
	} catch (e) {
		Log.err('[PvP-tools] failed to load ' + part + ': ' + e + (e.stack ? '\n' + e.stack : ''));
	}
});
