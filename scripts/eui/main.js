global.eui = {} // global mod object for fast access to important mod functions from console
global.eui.relativeValue = require("pvp-tools/eui/utils/relative-value");
global.eui.drawTasks = require("pvp-tools/eui/utils/draw/draw-tasks");

const output = require("pvp-tools/eui/utils/output-wrapper");

const modules = [
    "utils/polyfill",
    "utils/event/drag",
    "utils/draw/build-plan",

    "input/core-drag",
    "input/conveyor",

    "interact/auto-unit",
    "interact/schematic-selector",

    "ui/other/settings-ui",
    "ui/other/schematics-table-ui",
    "ui/other/power-ui",
    "ui/other/resource-rate-ui",
    "ui/other/bottom-panel-ui",
    "ui/blocks/block-info-ui",
    "ui/blocks/progress-bar",
    "ui/blocks/efficiency",
    "ui/units/draw-cycle",
    "ui/alerts/losing-support",
    "ui/alerts/under-attack",

    "other/extend-zoom",
    "other/mine",
]

for (let module of modules) {
    try {
        require("pvp-tools/eui/" + module);
    } catch(e) {
        log("Extended UI: can't load " + module + "\nIn " + e.fileName + "#" + e.lineNumber + " " + e.name + ': ' + e.message);
        output.debug(Core.bundle.format("eui.load-error", module));
    }
}
