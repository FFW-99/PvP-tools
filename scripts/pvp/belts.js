"use strict";
// Belt / bridge choice for drill modules and the route to the core.
// Settings: "pvp-belt" and "pvp-bridge" hold a block name, or "auto".
// Only blocks that are unlocked and placeable on this map are offered/used.

function beltList() {
    return [Blocks.conveyor, Blocks.titaniumConveyor, Blocks.plastaniumConveyor,
        Blocks.armoredConveyor, Blocks.duct, Blocks.armoredDuct];
}

function bridgeList() {
    return [Blocks.itemBridge, Blocks.phaseConveyor];
}

function available(b) {
    try {
        return b != null && b.unlockedNow() && b.isPlaceable() && b.environmentBuildable();
    } catch (e) {
        return false;
    }
}

function availableBelts() { return beltList().filter(available); }
function availableBridges() { return bridgeList().filter(available); }

// Erekir duct moves 15 items/s (Serpulo titanium conveyor 10/s): with "auto" it is used where placeable.
function useDuct() {
    try {
        if (!Core.settings.getBool("pvp-prefer-duct", true)) return false;
        return Blocks.duct.isPlaceable() && Blocks.duct.environmentBuildable();
    } catch (e) {
        return false;
    }
}

function find(list, name) {
    for (let i = 0; i < list.length; i++) if (list[i].name === name) return list[i];
    return null;
}

function isAuto() {
    let name = Core.settings.getString("pvp-belt", "auto");
    return name === "auto" || !available(find(beltList(), name));
}

// The belt the user picked (or the automatic one).
function chosenBelt() {
    let b = find(beltList(), Core.settings.getString("pvp-belt", "auto"));
    if (available(b)) return b;
    return useDuct() ? Blocks.duct : Blocks.conveyor;
}

function isDuctFamily(b) {
    return b === Blocks.duct || b === Blocks.armoredDuct;
}

function isPlastanium(b) { return b === Blocks.plastaniumConveyor; }

// Inside a drill module the drills dump into the belt from the side, which armored belts
// refuse and plastanium only accepts at its first tile: use the plain belt of the same family.
function moduleBelt() {
    let b = chosenBelt();
    if (b === Blocks.armoredDuct) return Blocks.duct;
    if (b === Blocks.plastaniumConveyor || b === Blocks.armoredConveyor) {
        return available(Blocks.titaniumConveyor) ? Blocks.titaniumConveyor : Blocks.conveyor;
    }
    return b;
}

function chosenBridge() {
    let b = find(bridgeList(), Core.settings.getString("pvp-bridge", "auto"));
    return available(b) ? b : Blocks.itemBridge;
}

function needsPower(b) { return b === Blocks.phaseConveyor; }

module.exports = {
    available: available,
    availableBelts: availableBelts,
    availableBridges: availableBridges,
    useDuct: useDuct,
    isAuto: isAuto,
    chosenBelt: chosenBelt,
    moduleBelt: moduleBelt,
    chosenBridge: chosenBridge,
    isDuctFamily: isDuctFamily,
    isPlastanium: isPlastanium,
    needsPower: needsPower
};
