// PvP-tools by FFW. Each part is loaded separately so one failure does not stop the rest.
const parts = ['qol/main', 'eui/main', 'drill/main', 'pvp/hud'];

parts.forEach(part => {
	try {
		require('pvp-tools/' + part);
	} catch (e) {
		Log.err('[PvP-tools] failed to load ' + part + ': ' + e + (e.stack ? '\n' + e.stack : ''));
	}
});
