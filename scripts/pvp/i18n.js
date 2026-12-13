// L10n('English text', 'Русский текст'): Russian when the game language is Russian.
function isRussian() {
	return String(Core.bundle.getLocale()).indexOf('ru') === 0;
}

module.exports = function (en, ru) {
	return isRussian() ? ru : en;
};
