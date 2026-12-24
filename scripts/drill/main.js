"use strict";

const Belts = require("pvp-tools/pvp/belts");
const pvpSettings = require("pvp-tools/pvp/settings");
const Direction = require("pvp-tools/drill/direction");
const BridgeDrill = require("pvp-tools/drill/bridgeDrill");
const OptimizationDrill = require("pvp-tools/drill/optimizationDrill");
const WallDrill = require("pvp-tools/drill/wallDrill");

// All mutable module state lives in a single const object: in Rhino's iOS
// interpreter mode captured top-level `let`/`var` bindings leak to the parent
// scope, while a captured `const` binding does not.
const state = {
    enabled: false,
    selectedTile: null,
    directionAction: null,
    tapSuppressFrame: -1,
    popupOpenedFrame: -1,

    selectTable: null,
    directionTable: null,
    enableButton: null,

    mechanicalDrillButton: null,
    pneumaticDrillButton: null,
    laserDrillButton: null,
    blastDrillButton: null,
    plasmaBoreButton: null,
    largeBoreButton: null,
    impactDrillButton: null,
    eruptionDrillButton: null
};

function getButtonSize() {
    return Vars.mobile ? 40 : 30;
}

// Diagnostic breadcrumbs: written to the game's log file so a crash between
// "start" and "done" pinpoints the failing step even without an error dialog.
function logStep(msg) {
    Log.info("[AutoDrill] " + msg);
}

// Runs a step so that any failure is logged and shown as an in-game error
// dialog instead of silently taking the game down.
function guard(name, fn) {
    return function(arg) {
        logStep(name + " start");
        try {
            let result = fn(arg);
            logStep(name + " done");
            return result;
        } catch (e) {
            let detail = "" + e;
            if (e != null && e.stack != null) {
                detail = detail + "\n" + e.stack;
            }
            Log.err("[AutoDrill] " + name + " FAILED: " + detail);
            try {
                Vars.ui.showException(new java.lang.RuntimeException("[AutoDrill] " + name + " failed:\n\n" + detail));
            } catch (e2) {
                Log.err("[AutoDrill] error reporting failed: " + e2);
            }
        }
    };
}

function setEnabled(val) {
    state.enabled = !!val;
    if (state.enableButton != null) {
        state.enableButton.setChecked(state.enabled);
    }
    if (!state.enabled) {
        if (state.selectTable != null) state.selectTable.visible = false;
        if (state.directionTable != null) state.directionTable.visible = false;
    }
}

function showWelcomeDialogIfNeeded() {
    if (Core.settings.getBool("auto-drill", false)) return;

    let bundle = Core.bundle;
    let baseDialog = new BaseDialog(bundle.get("auto-drill-welcome-title"));
    let t = new Table();

    let maxWidth = Math.max(Core.scene.getWidth() * 0.5, Math.min(1000, Core.scene.getWidth()));

    t.labelWrap(bundle.get("auto-drill-welcome-text")).growX().fillX().padTop(10).row();
    t.labelWrap(bundle.get("auto-drill-tutorial-text")).growX().fillX().padTop(10).row();
    t.image(new TextureRegionDrawable(Core.atlas.find("pvp-tools-tutorial"))).maxWidth(maxWidth).scaling(Scaling.fit).padTop(10).get().setWidth(maxWidth);
    t.row();

    t.labelWrap(bundle.get("auto-drill-tutorial2-text")).growX().fillX().padTop(10).row();
    t.image(new TextureRegionDrawable(Core.atlas.find("pvp-tools-tutorial2"))).maxWidth(maxWidth).scaling(Scaling.fit).padTop(10).get().setWidth(maxWidth);
    t.row();

    t.labelWrap(bundle.get("auto-drill-settings-text")).growX().fillX().padTop(10).row();
    t.image(new TextureRegionDrawable(Core.atlas.find("pvp-tools-settings"))).maxWidth(maxWidth).scaling(Scaling.fit).padTop(10).get().setWidth(maxWidth);
    t.row();

    t.labelWrap(bundle.get("auto-drill-conclusion-text")).growX().fillX().padTop(10).row();

    let pane = new ScrollPane(t);
    baseDialog.cont.top().add(pane).growX().pad(0, 10, 0, 10).maxWidth(maxWidth);
    baseDialog.addCloseButton();
    baseDialog.show();

    Core.settings.put("auto-drill", true);
}

function registerSettings() {
    const bundle = Core.bundle;
    const strProc = new SettingsMenuDialog.StringProcessor({
        get: function(i) {
            return i + "";
        }
    });

    let builder = cons(function(settingsTable) {
        settingsTable.clear();
        const subTables = [];

        function addDesc(text) {
            settingsTable.labelWrap(text).fillX().padTop(6).get().setWrap(true);
            settingsTable.row();
        }

        function addDivider() {
            settingsTable.image().growX().pad(10, 0, 10, 0).color(Pal.gray);
            settingsTable.row();
        }

        function stripResetButton(sub) {
            if (sub.getChildren().size > 0) {
                sub.getChildren().peek().remove();
            }
        }

        function addSubGroup(populateFn) {
            let sub = new SettingsMenuDialog.SettingsTable();
            populateFn(sub);
            stripResetButton(sub);
            subTables.push(sub);
            settingsTable.add(sub).left().fillX().row();
        }

        addDesc(bundle.get("auto-drill.settings.activation-desc"));
        addSubGroup(function(sub) {
            const keyPrefName = bundle.get("auto-drill.settings.activation-key");
            sub.textPref(keyPrefName, "H", cons(function(s) {
                let allKeys = KeyCode.values();
                let matched = null;
                for (let i = 0; i < allKeys.length; i++) {
                    if (allKeys[i].value != null && String(allKeys[i].value).toLowerCase() === String(s).toLowerCase()) {
                        matched = allKeys[i];
                        break;
                    }
                }
                Core.settings.put(keyPrefName, matched == null ? "H" : String(matched.name()).toUpperCase());
            }));
            sub.checkPref(bundle.get("auto-drill.settings.display-toggle-button"), true);
            sub.checkPref(bundle.get("auto-drill.settings.mobile-preview-plans", "Preview Plans Before Building (Mobile)"), false);
        });

        addDivider();
        addDesc(bundle.get("auto-drill.settings.drills-desc"));

        addDesc("\uF870 " + bundle.get("auto-drill.settings.mechanical-drill"));
        addSubGroup(function(sub) {
            sub.sliderPref("mechanical-drill-max-tiles", 200, 25, 500, 25, strProc).title = bundle.get("auto-drill.settings.max-tiles");
            sub.sliderPref("mechanical-drill-min-ores", 1, 1, 4, 1, strProc).title = bundle.get("auto-drill.settings.min-ores");
        });

        addDesc("\uF86F " + bundle.get("auto-drill.settings.pneumatic-drill"));
        addSubGroup(function(sub) {
            sub.sliderPref("pneumatic-drill-max-tiles", 150, 25, 500, 25, strProc).title = bundle.get("auto-drill.settings.max-tiles");
            sub.sliderPref("pneumatic-drill-min-ores", 2, 1, 4, 1, strProc).title = bundle.get("auto-drill.settings.min-ores");
        });

        addDesc("\uF86E " + bundle.get("auto-drill.settings.laser-drill"));
        addSubGroup(function(sub) {
            sub.sliderPref("laser-drill-max-tiles", 100, 25, 500, 25, strProc).title = bundle.get("auto-drill.settings.max-tiles");
            sub.sliderPref("laser-drill-min-ores", 5, 1, 9, 1, strProc).title = bundle.get("auto-drill.settings.min-ores");
        });

        addDesc("\uF86D " + bundle.get("auto-drill.settings.airblast-drill"));
        addSubGroup(function(sub) {
            sub.sliderPref("airblast-drill-max-tiles", 100, 25, 500, 25, strProc).title = bundle.get("auto-drill.settings.max-tiles");
            sub.sliderPref("airblast-drill-min-ores", 9, 1, 16, 1, strProc).title = bundle.get("auto-drill.settings.min-ores");
        });

        addDivider();
        addDesc(bundle.get("auto-drill.settings.optimization-quality-desc"));
        addSubGroup(function(sub) {
            sub.sliderPref(bundle.get("auto-drill.settings.optimization-quality"), 2, 1, 10, 1, strProc);
            sub.checkPref(bundle.get("auto-drill.settings.place-water-extractor-and-power-nodes"), true);
            sub.checkPref(bundle.get("auto-drill.settings.place-conveyor-routing"), true);
        });

        addDivider();
        addDesc("Ленты и мосты");
        // one row of icons per setting; only unlocked blocks are offered
        function addChoiceRow(title, settingKey, getList) {
            settingsTable.labelWrap(title).fillX().padTop(4).get().setWrap(true);
            settingsTable.row();
            let row = new Table();
            row.left();
            function fill() {
                row.clearChildren();
                let current = Core.settings.getString(settingKey, "auto");
                let autoBtn = row.button("Авто", Styles.togglet, run(function() {
                    Core.settings.put(settingKey, new java.lang.String("auto"));
                    fill();
                })).size(70, 48).pad(2).get();
                autoBtn.setChecked(current === "auto");
                let list = getList();
                for (let i = 0; i < list.length; i++) {
                    (function(block) {
                        let btn = row.button(new TextureRegionDrawable(block.uiIcon), Styles.clearTogglei, 36, run(function() {
                            Core.settings.put(settingKey, new java.lang.String(block.name));
                            fill();
                        })).size(48).pad(2).get();
                        btn.setChecked(current === block.name);
                    })(list[i]);
                }
            }
            fill();
            settingsTable.add(row).left().row();
        }
        addChoiceRow("Лента (модули буров и трасса к ядру). «Авто» — мосты на Serpulo; выбранная лента строит трассу сама. Пластан — только трасса, в модуле берётся титановый.", "pvp-belt", Belts.availableBelts);
        addChoiceRow("Мост (трасса к ядру в режиме «Авто»). Фазовый требует энергию: мод ставит рядом узлы питания.", "pvp-bridge", Belts.availableBridges);

        addDivider();
        addDesc("Плазменный бур");
        addSubGroup(function(sub) {
            sub.checkPref("pvp-prefer-duct", true);
            sub.checkPref("pvp-route-core", true);
            sub.checkPref("pvp-route-bridges", true);
            sub.sliderPref("pvp-route-range", 50, 10, 120, 5, strProc);
            sub.sliderPref("plasma-bore-max-length", 40, 8, 120, 4, strProc).title = "Макс. длина линии";
            sub.sliderPref("plasma-bore-min-rows", 1, 1, 2, 1, strProc).title = "Мин. рядов руды на бур";
        });

        settingsTable.button(bundle.get("settings.reset", "Reset to Defaults"), run(function() {
            for (let i = 0; i < subTables.length; i++) {
                let sub = subTables[i];
                let list = sub.getSettings();
                for (let j = 0; j < list.size; j++) {
                    let setting = list.get(j);
                    if (setting.name != null && setting.title != null) {
                        Core.settings.remove(setting.name);
                    }
                }
                sub.rebuild();
                stripResetButton(sub);
            }
        })).margin(14).width(240).pad(6);
    });

    pvpSettings.registerTable("drill", bundle.get("auto-drill.settings.title"), builder);
}

function buildSelectTable() {
    let bSize = getButtonSize();
    state.selectTable = new Table(Styles.black3);

    state.selectTable.update(run(function() {
        if (Vars.state.isMenu() || state.selectedTile == null) {
            state.selectTable.visible = false;
            return;
        }
        if (state.selectTable.visible
            && Core.graphics.getFrameId() > state.popupOpenedFrame
            && Core.input.justTouched()
            && !state.selectTable.hasMouse()) {
            state.selectTable.visible = false;
            return;
        }
        let v = Core.camera.project(state.selectedTile.centerX() * Vars.tilesize, (state.selectedTile.centerY() + 1) * Vars.tilesize);
        state.selectTable.setPosition(v.x, v.y, Align.bottom);
    }));

    state.mechanicalDrillButton = state.selectTable.button(
        new TextureRegionDrawable(Core.atlas.find("block-mechanical-drill-full")),
        Styles.defaulti,
        run(guard("mechanical button", function() {
            state.selectTable.visible = false;
            state.tapSuppressFrame = Core.graphics.getFrameId() + 2;
            state.directionTable.visible = true;
            state.popupOpenedFrame = Core.graphics.getFrameId();
            updateDirectionTable(DIRECTIONS);
            state.directionAction = guard("mechanical fill", function(dir) {
                BridgeDrill.fill(state.selectedTile, Blocks.mechanicalDrill, dir);
            });
        }))
    ).get();
    state.mechanicalDrillButton.resizeImage(bSize);

    state.pneumaticDrillButton = state.selectTable.button(
        new TextureRegionDrawable(Core.atlas.find("block-pneumatic-drill-full")),
        Styles.defaulti,
        run(guard("pneumatic button", function() {
            state.selectTable.visible = false;
            state.tapSuppressFrame = Core.graphics.getFrameId() + 2;
            state.directionTable.visible = true;
            state.popupOpenedFrame = Core.graphics.getFrameId();
            updateDirectionTable(DIRECTIONS);
            state.directionAction = guard("pneumatic fill", function(dir) {
                BridgeDrill.fill(state.selectedTile, Blocks.pneumaticDrill, dir);
            });
        }))
    ).get();
    state.pneumaticDrillButton.resizeImage(bSize);

    state.laserDrillButton = state.selectTable.button(
        new TextureRegionDrawable(Core.atlas.find("block-laser-drill-full")),
        Styles.defaulti,
        run(guard("laser fill", function() {
            state.selectTable.visible = false;
            state.tapSuppressFrame = Core.graphics.getFrameId() + 2;
            OptimizationDrill.fill(state.selectedTile, Blocks.laserDrill);
        }))
    ).get();
    state.laserDrillButton.resizeImage(bSize);

    state.blastDrillButton = state.selectTable.button(
        new TextureRegionDrawable(Core.atlas.find("block-blast-drill-full")),
        Styles.defaulti,
        run(guard("blast fill", function() {
            state.selectTable.visible = false;
            state.tapSuppressFrame = Core.graphics.getFrameId() + 2;
            OptimizationDrill.fill(state.selectedTile, Blocks.blastDrill);
        }))
    ).get();
    state.blastDrillButton.resizeImage(bSize);

    function wallButton(drill) {
        let button = state.selectTable.button(
            new TextureRegionDrawable(Core.atlas.find("block-" + drill.name + "-full")),
            Styles.defaulti,
            run(guard(drill.name + " button", function() {
                state.selectTable.visible = false;
                state.tapSuppressFrame = Core.graphics.getFrameId() + 2;
                updateDirectionTable(wallDirections(drill, state.selectedTile));
                state.directionTable.visible = true;
                state.popupOpenedFrame = Core.graphics.getFrameId();
                state.directionAction = guard(drill.name + " fill", function(dir) {
                    WallDrill.fill(state.selectedTile, drill, dir);
                });
            }))
        ).get();
        button.resizeImage(bSize);
        return button;
    }

    state.plasmaBoreButton = wallButton(Blocks.plasmaBore);
    state.largeBoreButton = wallButton(Blocks.largePlasmaBore);

    state.impactDrillButton = state.selectTable.button(
        new TextureRegionDrawable(Core.atlas.find("block-impact-drill-full")),
        Styles.defaulti,
        run(guard("impact fill", function() {
            state.selectTable.visible = false;
            state.tapSuppressFrame = Core.graphics.getFrameId() + 2;
            OptimizationDrill.fill(state.selectedTile, Blocks.impactDrill, false);
        }))
    ).get();
    state.impactDrillButton.resizeImage(bSize);

    state.eruptionDrillButton = state.selectTable.button(
        new TextureRegionDrawable(Core.atlas.find("block-eruption-drill-full")),
        Styles.defaulti,
        run(guard("eruption fill", function() {
            state.selectTable.visible = false;
            state.tapSuppressFrame = Core.graphics.getFrameId() + 2;
            OptimizationDrill.fill(state.selectedTile, Blocks.eruptionDrill, false);
        }))
    ).get();
    state.eruptionDrillButton.resizeImage(bSize);

    state.selectTable.pack();
    state.selectTable.act(0);
    Core.scene.root.addChildAt(0, state.selectTable);
}

const DIRECTIONS = [Direction.UP, Direction.LEFT, Direction.RIGHT, Direction.DOWN];

function wallDirections(drill, tile) {
    return DIRECTIONS.filter(function(d) {
        return WallDrill.canFill(tile, drill, d);
    });
}

function updateSelectTable() {
    if (state.selectedTile == null) return;
    let cellSize = getButtonSize() + 14;
    let tile = state.selectedTile;

    state.selectTable.clearChildren();

    function offer(button, drill, check) {
        if (!drill.isPlaceable() || !drill.environmentBuildable()) return;
        try {
            if (check(drill)) state.selectTable.add(button).size(cellSize);
        } catch (e) {
            Log.err("[AutoDrill] check " + drill.name + ": " + e);
        }
    }

    function floor(filler) {
        return function(drill) {
            return drill.canMine(tile) && filler.canFill(tile, drill);
        };
    }

    function wall(drill) {
        return tile.wallDrop() != null && wallDirections(drill, tile).length > 0;
    }

    offer(state.mechanicalDrillButton, Blocks.mechanicalDrill, floor(BridgeDrill));
    offer(state.pneumaticDrillButton, Blocks.pneumaticDrill, floor(BridgeDrill));
    offer(state.laserDrillButton, Blocks.laserDrill, floor(OptimizationDrill));
    offer(state.blastDrillButton, Blocks.blastDrill, floor(OptimizationDrill));
    offer(state.plasmaBoreButton, Blocks.plasmaBore, wall);
    offer(state.largeBoreButton, Blocks.largePlasmaBore, wall);
    offer(state.impactDrillButton, Blocks.impactDrill, floor(OptimizationDrill));
    offer(state.eruptionDrillButton, Blocks.eruptionDrill, floor(OptimizationDrill));

    state.selectTable.pack();
}

// Arrow buttons for the given directions, laid out as a cross.
function updateDirectionTable(allowed) {
    let bSize = getButtonSize();
    let cellSize = bSize + 14;
    state.directionTable.clearChildren();

    function arrow(row, icon, direction) {
        if (allowed.indexOf(direction) === -1) {
            row.add().size(cellSize);
            return;
        }
        row.button(icon, Styles.defaulti, run(function() {
            state.tapSuppressFrame = Core.graphics.getFrameId() + 2;
            if (state.directionAction != null) state.directionAction(direction);
            state.directionTable.visible = false;
        })).size(cellSize).get().resizeImage(bSize);
    }

    let row1 = state.directionTable.table().get();
    arrow(row1, Icon.up, Direction.UP);
    state.directionTable.row();

    let row2 = state.directionTable.table().get();
    arrow(row2, Icon.left, Direction.LEFT);
    row2.button(Icon.cancel, Styles.defaulti, run(function() {
        state.tapSuppressFrame = Core.graphics.getFrameId() + 2;
        state.directionTable.visible = false;
    })).size(cellSize).get().resizeImage(bSize);
    arrow(row2, Icon.right, Direction.RIGHT);
    state.directionTable.row();

    let row3 = state.directionTable.table().get();
    arrow(row3, Icon.down, Direction.DOWN);
    state.directionTable.pack();
}

function buildDirectionTable() {
    state.directionTable = new Table(Styles.black3);

    state.directionTable.update(run(function() {
        if (Vars.state.isMenu() || state.selectedTile == null) {
            state.directionTable.visible = false;
            return;
        }
        if (state.directionTable.visible
            && Core.graphics.getFrameId() > state.popupOpenedFrame
            && Core.input.justTouched()
            && !state.directionTable.hasMouse()) {
            state.directionTable.visible = false;
            return;
        }
        let v = Core.camera.project(state.selectedTile.centerX() * Vars.tilesize, (state.selectedTile.centerY() + 1) * Vars.tilesize);
        state.directionTable.setPosition(v.x, v.y, Align.bottom);
    }));

    updateDirectionTable(DIRECTIONS);
    state.directionTable.visible = false;
    state.directionTable.act(0);
    Core.scene.root.addChildAt(0, state.directionTable);
}

function initAutoDrill() {
    showWelcomeDialogIfNeeded();
    buildSelectTable();
    buildDirectionTable();
    registerSettings();

    // Keyboard activation polling (PC & iPad Hardware Keyboard)
    Events.run(Trigger.update, run(function() {
        if (Vars.state.isMenu()
            || Vars.ui.chatfrag.shown()
            || Vars.ui.schematics.isShown()
            || Vars.ui.database.isShown()
            || Vars.ui.consolefrag.shown()
            || Vars.ui.content.isShown()
            || Core.scene.hasKeyboard()) {
            return;
        }

        let keySetting = Core.settings.getString(Core.bundle.get("auto-drill.settings.activation-key"), "H");
        let allKeys = KeyCode.values();
        for (let i = 0; i < allKeys.length; i++) {
            let k = allKeys[i];
            if (k.value != null && String(k.value).toLowerCase() === String(keySetting).toLowerCase()) {
                if (Core.input.keyTap(k)) {
                    setEnabled(!state.enabled);
                }
                break;
            }
        }
    }));

    // Tile tap handler
    Events.on(TapEvent, cons(guard("tap", function(event) {
        if (!state.enabled || event.player !== Vars.player || event.tile == null) return;
        if (Core.graphics.getFrameId() <= state.tapSuppressFrame) return;

        state.selectedTile = event.tile;
        updateSelectTable();

        if (state.selectTable.getChildren().size === 0) {
            return;
        }

        state.directionTable.visible = false;
        state.selectTable.visible = true;
        state.popupOpenedFrame = Core.graphics.getFrameId();

        let v = Core.camera.project(state.selectedTile.centerX() * Vars.tilesize, (state.selectedTile.centerY() + 1) * Vars.tilesize);
        state.selectTable.setPosition(v.x, v.y, Align.bottom);
        state.directionTable.setPosition(v.x, v.y, Align.bottom);

        Fx.tapBlock.at(state.selectedTile.getX(), state.selectedTile.getY());

        if (Vars.mobile && Vars.player != null && Vars.player.unit() != null) {
            Core.app.post(run(function() {
                if (Vars.player != null && Vars.player.unit() != null) {
                    Vars.player.unit().mineTile = null;
                }
            }));
        }
    })));

    // HUD Toggle Button
    const bSize = getButtonSize();
    Vars.ui.hudGroup.fill(cons(function(t) {
        state.enableButton = t.button(
            new TextureRegionDrawable(Core.atlas.find("pvp-tools-drill-logo")),
            Styles.emptyTogglei,
            run(guard("toggle button", function() {
                setEnabled(!state.enabled);
            }))
        ).size(bSize + 12).get();
        state.enableButton.resizeImage(bSize);
        // Element.visible is a public boolean field that shadows the visible(Boolp)
        // method in Rhino, so the dynamic visibility goes through the visibility field.
        state.enableButton.visibility = boolp(function() {
            return Core.settings.getBool(Core.bundle.get("auto-drill.settings.display-toggle-button"), true);
        });

        t.margin(5);
        t.marginRight(155);
        t.top().right();
    }));
}

Events.on(ClientLoadEvent, cons(function() {
    initAutoDrill();
}));
