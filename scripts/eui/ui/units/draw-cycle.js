const bars = require("pvp-tools/eui/ui/units/health-shield-bar");
const playerTracker = require("pvp-tools/eui/ui/units/player-tracker");
const logicTracker = require("pvp-tools/eui/ui/units/logic-tracker");

const force = false;

let showUnitBar;
let trackPlayerCursor;
let trackLogicControl;

Events.run(Trigger.draw, () => {
    showUnitBar = Core.settings.getBool("eui-showUnitBar", true);
    trackPlayerCursor = Core.settings.getBool("eui-TrackPlayerCursor", false);
    trackLogicControl = Core.settings.getBool("eui-TrackLogicControl", false);

    if (!showUnitBar && !trackLogicControl && !trackPlayerCursor) return;

    const cam = require("pvp-tools/eui/utils/camera");
    Groups.unit.each((unit) => {
        // units outside of the screen are not worth any work
        if (!cam.isIn(unit.x, unit.y)) return;
        if (showUnitBar) {
            if (bars.drawUnitHealthBar(unit, force)) {
                bars.drawUnitShieldBar(unit, true, force);
            } else {
                bars.drawUnitShieldBar(unit, false, force);
            }
        }
        if (trackPlayerCursor) {
            let player = unit.player;
            if (player) {
                playerTracker.drawCursor(player);
            }
        }
        if (trackLogicControl) {
            if (unit.controller() instanceof LogicAI) {
                logicTracker.drawLogicLine(unit);
            }
        }
    });
});
