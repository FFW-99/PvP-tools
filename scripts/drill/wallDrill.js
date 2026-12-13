"use strict";

// Plasma bore layout. u = tiles along the conveyor, v = tiles away from the wall
// (v = 0 is the wall itself). One module is 4 tiles long:
//
//        v:  0    1    2    3    4    5
//     u=0   wall  .    A    A    >>   |
//     u=1   wall  .    A    A    node |
//     u=2   wall  .    .    B    B    |
//     u=3   wall  .    .    B    B    |
//
// A and B are plasma bores, ">>" is the duct that carries A's output into the
// main line "|", and the beam node powers both bores.

const Util = require("pvp-tools/drill/util");

const MODULE = 4;

function rotationOf(x, y) {
    if (x === 1) return 0;
    if (y === 1) return 1;
    if (x === -1) return 2;
    return 3;
}

function tileAt(x, y) {
    return Vars.world.tile(x, y);
}

function isWallOf(tile, item) {
    return tile != null && tile.solid() && tile.wallDrop() === item;
}

// Which side of the wall is open, judged across the conveyor direction.
function findOpenSide(tile, direction) {
    let sides = [
        { x: -direction.y, y: direction.x },
        { x: direction.y, y: -direction.x }
    ];
    let unit = Vars.player.unit();
    let best = null;

    sides.forEach(n => {
        let k = 1;
        while (k <= 4) {
            let t = tileAt(tile.x + n.x * k, tile.y + n.y * k);
            if (t == null || !t.solid()) break;
            k++;
        }
        if (k > 4) return;
        let open = 0;
        for (let j = k; j < k + 8; j++) {
            let t = tileAt(tile.x + n.x * j, tile.y + n.y * j);
            if (t == null || t.solid()) break;
            open++;
        }
        if (open === 0) return;
        let towardPlayer = unit == null ? 0 : (unit.x - tile.worldx()) * n.x + (unit.y - tile.worldy()) * n.y;
        let score = open * 1000 + (towardPlayer > 0 ? 1 : 0);
        if (best == null || score > best.score) {
            // face: the last wall tile before the open area
            best = { x: n.x, y: n.y, score: score, face: k - 1 };
        }
    });
    return best;
}

// Follows the wall surface in both directions and returns { u: v } of its face.
function traceWall(origin, f, n, item, maxLength) {
    let faces = {};
    faces[0] = 0;
    [1, -1].forEach(step => {
        let prev = 0;
        let missed = 0;
        for (let u = step; Math.abs(u) < maxLength; u += step) {
            let found = null;
            for (let d = 0; d <= 3 && found == null; d++) {
                let options = d === 0 ? [prev] : [prev + d, prev - d];
                for (let i = 0; i < options.length; i++) {
                    let v = options[i];
                    let wall = tileAt(origin.x + f.x * u + n.x * v, origin.y + f.y * u + n.y * v);
                    let front = tileAt(origin.x + f.x * u + n.x * (v + 1), origin.y + f.y * u + n.y * (v + 1));
                    if (isWallOf(wall, item) && front != null && !front.solid()) {
                        found = v;
                        break;
                    }
                }
            }
            if (found == null) {
                if (++missed > 2) break;
                continue;
            }
            missed = 0;
            prev = found;
            faces[u] = found;
        }
    });
    return faces;
}

function fill(tile, drill, direction) {
    const item = tile.wallDrop();
    if (item == null) return;

    const team = Vars.player.team();
    const f = { x: direction.x | 0, y: direction.y | 0 };
    const n = findOpenSide(tile, direction);
    if (n == null) {
        toast("Нет свободного места сбоку от стены. Выбери другое направление конвейера.");
        return;
    }

    const origin = { x: (tile.x | 0) + n.x * n.face, y: (tile.y | 0) + n.y * n.face };
    const maxLength = Core.settings.getInt("plasma-bore-max-length", 40);
    const minRows = Core.settings.getInt("plasma-bore-min-rows", 1);
    const faces = traceWall(origin, f, n, item, maxLength);

    const us = Object.keys(faces).map(Number).sort((a, b) => a - b);
    let uMin = us[0];
    let uMax = us[us.length - 1];
    // keep at most maxLength tiles, starting from the tapped one going downstream
    if (uMax - uMin + 1 > maxLength) {
        uMax = Math.min(uMax, maxLength - 1);
        uMin = Math.max(uMin, uMax - maxLength + 1);
    }

    const bases = [];
    us.forEach(u => {
        if (bases.indexOf(faces[u]) === -1) bases.push(faces[u]);
    });

    const size = drill.size | 0;
    const range = drill.range | 0;
    const boreRotation = rotationOf(-n.x, -n.y);

    function world(u, v) {
        return { x: origin.x + f.x * u + n.x * v, y: origin.y + f.y * u + n.y * v };
    }

    // Placement of one bore covering rows u..u+1 and columns v..v+1, or null.
    function bore(u, v) {
        let x = 1000000;
        let y = 1000000;
        for (let i = 0; i < size; i++) {
            for (let j = 0; j < size; j++) {
                let p = world(u + i, v + j);
                x = Math.min(x, p.x);
                y = Math.min(y, p.y);
            }
        }
        // always one empty tile between the bore and the wall
        for (let i = 0; i < size; i++) {
            let g = world(u + i, v - 1);
            let gap = tileAt(g.x, g.y);
            if (gap == null || gap.solid()) return null;
        }
        let rows = 0;
        for (let i = 0; i < size; i++) {
            for (let d = 1; d <= range; d++) {
                let p = world(u + i, v - d);
                let t = tileAt(p.x, p.y);
                if (t == null) break;
                if (t.solid()) {
                    if (t.wallDrop() === item) rows++;
                    break;
                }
            }
        }
        if (rows < minRows) return null;
        if (!Util.canPlaceBlock(drill, team, x, y, boreRotation)) return null;
        return { u: u, x: x, y: y, rows: rows };
    }

    // Try every wall baseline and module phase, keep the most productive one.
    let best = null;
    bases.forEach(base => {
        for (let phase = 0; phase < MODULE; phase++) {
            let bores = [];
            let score = 0;
            for (let s = uMin - phase; s <= uMax; s += MODULE) {
                let a = bore(s, base + 2);
                let b = bore(s + 2, base + 3);
                if (a != null) {
                    a.first = true;
                    a.s = s;
                    bores.push(a);
                    score += a.rows;
                }
                if (b != null) {
                    b.first = false;
                    b.s = s;
                    bores.push(b);
                    score += b.rows;
                }
            }
            if (bores.length > 0 && (best == null || score > best.score)) {
                best = { score: score, base: base, bores: bores };
            }
        }
    });
    if (best == null) {
        toast("Здесь буры поставить нельзя: нужен отступ в 1 блок и свободное место.");
        return;
    }

    const base = best.base;
    const plans = [];
    let blocked = 0;

    function add(block, p, rotation) {
        let plan = new BuildPlan(p.x, p.y, rotation, block);
        if (Util.canPlaceWithoutPlanCollision(plan, team, plans)) {
            plans.push(plan);
            return true;
        }
        let t = tileAt(p.x, p.y);
        if (t == null || t.block() !== block) blocked++;
        return false;
    }

    best.bores.forEach(b => plans.push(new BuildPlan(b.x, b.y, boreRotation, drill)));

    // main line, from the first feeding row to two tiles past the last one
    let from = 1000000;
    let to = -1000000;
    let firstModule = 1000000;
    let lastModule = -1000000;
    best.bores.forEach(b => {
        from = Math.min(from, b.first ? b.s : b.s + 2);
        to = Math.max(to, b.first ? b.s : b.s + 3);
        firstModule = Math.min(firstModule, b.s);
        lastModule = Math.max(lastModule, b.s);
    });
    for (let u = from; u <= to + 2; u++) {
        add(Blocks.duct, world(u, base + 5), rotationOf(f.x, f.y));
    }

    // short ducts of the A bores
    best.bores.forEach(b => {
        if (b.first) add(Blocks.duct, world(b.s, base + 4), rotationOf(n.x, n.y));
    });

    // one beam node per module keeps the whole column in one power network
    for (let s = firstModule; s <= lastModule; s += MODULE) {
        add(Blocks.beamNode, world(s + 1, base + 4), 0);
    }

    Util.commitPlans(plans);
    toast("Плазменных буров: " + best.bores.length
        + (blocked > 0 ? ". Мешают блоки: " + blocked + ", проверь конвейер" : ". Подведи ток к любому узлу"));
}

function toast(text) {
    if (Vars.ui != null && Vars.ui.hudfrag != null) {
        Vars.ui.hudfrag.showToast(text);
    }
}

module.exports = {
    fill: fill
};
