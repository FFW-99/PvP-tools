"use strict";
// Route from a freshly planned drill network to the core.
//
// The network exit is found among the planned belts, then the cheapest path is
// searched to either a tile next to the core or a tile next to an existing belt
// that already leads to the core (it can join that belt anywhere along it).
// Serpulo: bridges (11 items/s) instead of conveyors (5 items/s).
// Erekir: ducts, laid as a staircase.

const Belts = require("pvp-tools/pvp/belts");

const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];

function setting(key, def) { return Core.settings.getBool(key, def); }

function tileAt(x, y) { return Vars.world.tile(x, y); }

function isBelt(block) {
    return block instanceof Packages.mindustry.world.blocks.distribution.Conveyor
        || block instanceof Packages.mindustry.world.blocks.distribution.Duct;
}

function key(x, y) { return x + "," + y; }

function footprint(plan) {
    let size = plan.block.size | 0;
    let low = Math.floor((size - 1) / 2);
    let cells = [];
    for (let i = 0; i < size; i++) {
        for (let j = 0; j < size; j++) cells.push([plan.x - low + i, plan.y - low + j]);
    }
    return cells;
}

function nearestCore(team, x, y) {
    let cores = Vars.state.teams.cores(team);
    let best = null;
    let bestD = 1e9;
    for (let i = 0; i < cores.size; i++) {
        let c = cores.get(i);
        let d = Math.max(Math.abs(c.tileX() - x), Math.abs(c.tileY() - y));
        let e = Math.sqrt((c.tileX() - x) * (c.tileX() - x) + (c.tileY() - y) * (c.tileY() - y));
        if (e < bestD) { bestD = e; best = c; }
    }
    return best == null ? null : { build: best, dist: bestD };
}

// Open ends of the planned belts: [{x, y, rot, weight}], heaviest first.
function findEnds(plans, occupied) {
    let belts = {};
    plans.forEach(p => { if (isBelt(p.block)) belts[key(p.x, p.y)] = p; });

    let weight = {};
    let ends = {};
    function follow(p, depth) {
        let k = key(p.x, p.y);
        if (weight[k] !== undefined) return weight[k];
        weight[k] = null; // loop guard
        let fx = p.x + DX[p.rotation];
        let fy = p.y + DY[p.rotation];
        let next = belts[key(fx, fy)];
        let result;
        if (next != null) {
            result = follow(next, depth + 1);
        } else if (occupied[key(fx, fy)] || tileAt(fx, fy) == null || tileAt(fx, fy).build != null) {
            result = null; // feeds something else, not an open end
        } else {
            result = key(p.x, p.y);
            if (ends[result] == null) ends[result] = { x: p.x, y: p.y, rot: p.rotation, weight: 0 };
        }
        weight[k] = result;
        if (result != null && ends[result] != null) ends[result].weight++;
        return result;
    }
    plans.forEach(p => { if (isBelt(p.block) && weight[key(p.x, p.y)] === undefined) follow(p, 0); });

    let list = Object.keys(ends).map(k => ends[k]).sort((a, b) => b.weight - a.weight);
    if (list.length === 0) return list;
    return list.filter(e => e.weight * 2 >= list[0].weight).slice(0, 1);
}

// Existing belts that carry items to the core (follows them up to 300 tiles).
function goodBelts(team, box) {
    let good = {};
    let state = {};
    function leads(x, y, steps) {
        let k = key(x, y);
        if (state[k] !== undefined) return state[k];
        let t = tileAt(x, y);
        if (t == null || t.build == null || t.build.team !== team) return false;
        if (t.build instanceof Packages.mindustry.world.blocks.storage.CoreBlock.CoreBuild) return true;
        if (!isBelt(t.block()) || steps > 300) return false;
        state[k] = false;
        let r = t.build.rotation;
        let ok = leads(x + DX[r], y + DY[r], steps + 1);
        state[k] = ok;
        return ok;
    }
    for (let x = box.x0; x <= box.x1; x++) {
        for (let y = box.y0; y <= box.y1; y++) {
            let t = tileAt(x, y);
            if (t != null && t.build != null && isBelt(t.block()) && t.build.team === team && leads(x, y, 0)) {
                good[key(x, y)] = t.build.rotation;
            }
        }
    }
    return good;
}

function search(start, startRot, isFree, isGoal, box, bridges) {
    const turnCost = bridges ? 250 : 0;
    const straightCost = bridges ? 0 : 1; // staircase: turning is preferred
    const w = box.x1 - box.x0 + 1;
    const h = box.y1 - box.y0 + 1;
    const cost = {};
    const prev = {};
    const heap = [];
    function push(c, x, y, d) {
        heap.push([c, x, y, d]);
        let i = heap.length - 1;
        while (i > 0) {
            let p = (i - 1) >> 1;
            if (heap[p][0] <= heap[i][0]) break;
            let t = heap[p]; heap[p] = heap[i]; heap[i] = t;
            i = p;
        }
    }
    function pop() {
        let top = heap[0];
        let last = heap.pop();
        if (heap.length > 0) {
            heap[0] = last;
            let i = 0;
            for (;;) {
                let l = i * 2 + 1, r = l + 1, m = i;
                if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
                if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
                if (m === i) break;
                let t = heap[m]; heap[m] = heap[i]; heap[i] = t;
                i = m;
            }
        }
        return top;
    }
    let sk = start.x + "," + start.y + "," + startRot;
    cost[sk] = 0;
    push(0, start.x, start.y, startRot);
    let found = null;
    let guard = 0;
    while (heap.length > 0 && guard++ < 60000) {
        let cur = pop();
        let ck = cur[1] + "," + cur[2] + "," + cur[3];
        if (cur[0] > cost[ck]) continue;
        let g = isGoal(cur[1], cur[2]);
        if (g != null) { found = { x: cur[1], y: cur[2], d: cur[3], exit: g }; break; }
        for (let d = 0; d < 4; d++) {
            if (d === ((cur[3] + 2) % 4)) continue;
            let nx = cur[1] + DX[d];
            let ny = cur[2] + DY[d];
            if (nx < box.x0 || ny < box.y0 || nx > box.x1 || ny > box.y1) continue;
            if (!isFree(nx, ny)) continue;
            let c = cur[0] + 100 + (d === cur[3] ? straightCost : turnCost);
            let nk = nx + "," + ny + "," + d;
            if (cost[nk] === undefined || c < cost[nk]) {
                cost[nk] = c;
                prev[nk] = ck;
                push(c, nx, ny, d);
            }
        }
    }
    if (found == null) return null;
    let path = [];
    let k = found.x + "," + found.y + "," + found.d;
    while (k != null && k !== sk) {
        let p = k.split(",");
        path.push({ x: +p[0], y: +p[1], d: +p[2] });
        k = prev[k];
    }
    path.reverse();
    return { path: path, exit: found.exit };
}

// Phase conveyors need power: power nodes along the route, one beside the path at most every
// 5 tiles (node laser range is 6). A placed node links itself to nodes and consumers in range.
function placeNodes(path, out, occupied, team) {
    let used = {};
    out.forEach(p => footprint(p).forEach(c => { used[key(c[0], c[1])] = true; }));
    path.forEach(p => { used[key(p.x, p.y)] = true; });
    let last = null;
    for (let i = 0; i < path.length; i++) {
        let p = path[i];
        if (last != null && Math.abs(p.x - last.x) + Math.abs(p.y - last.y) < 5 && i < path.length - 1) continue;
        let spot = null;
        for (let r = 1; r <= 2 && spot == null; r++) {
            for (let ox = -r; ox <= r && spot == null; ox++) {
                for (let oy = -r; oy <= r && spot == null; oy++) {
                    if (Math.max(Math.abs(ox), Math.abs(oy)) !== r) continue;
                    let nx = p.x + ox, ny = p.y + oy;
                    let k = key(nx, ny);
                    if (used[k] || occupied[k]) continue;
                    if (!Build.validPlace(Blocks.powerNode, team, nx, ny, 0)) continue;
                    spot = { x: nx, y: ny };
                }
            }
        }
        if (spot == null) continue;
        used[key(spot.x, spot.y)] = true;
        out.push(new BuildPlan(spot.x, spot.y, 0, Blocks.powerNode));
        last = spot;
    }
}

// Returns extra plans (possibly empty). Never throws.
function extend(plans, team) {
    try {
        if (!setting("pvp-route-core", true) || plans.length === 0) return [];
        let belts = plans.filter(p => isBelt(p.block));
        if (belts.length === 0) return [];

        let occupied = {};
        plans.forEach(p => footprint(p).forEach(c => { occupied[key(c[0], c[1])] = true; }));

        let ends = findEnds(plans, occupied);
        if (ends.length === 0) return [];
        let end = ends[0];
        let core = nearestCore(team, end.x, end.y);
        let maxDist = Core.settings.getInt("pvp-route-range", 50);
        if (core == null || core.dist > maxDist) return [];

        // belt of the route: the user's choice; a plain belt of the family the drills already use
        let belt = Belts.chosenBelt();
        let planDuct = belts[0].block instanceof Packages.mindustry.world.blocks.distribution.Duct;
        if (Belts.isDuctFamily(belt) !== planDuct) belt = belts[0].block;
        // bridges only in "auto" belt mode (Serpulo); an explicitly chosen belt (plastanium...) replaces them
        let bridgeBlock = Belts.chosenBridge();
        let bridges = Belts.isAuto() && !Belts.isDuctFamily(belt) && setting("pvp-route-bridges", true)
            && Belts.available(bridgeBlock) && Blocks.conveyor.isPlaceable();
        let placeBlock = bridges ? bridgeBlock : belt;

        let box = {
            x0: Math.max(0, Math.min(end.x, core.build.tileX()) - 15),
            y0: Math.max(0, Math.min(end.y, core.build.tileY()) - 15),
            x1: Math.min(Vars.world.width() - 1, Math.max(end.x, core.build.tileX()) + 15),
            y1: Math.min(Vars.world.height() - 1, Math.max(end.y, core.build.tileY()) + 15)
        };
        let good = goodBelts(team, box);

        let freeCache = {};
        function isFree(x, y) {
            let k = key(x, y);
            if (freeCache[k] !== undefined) return freeCache[k];
            let ok = !occupied[k] && Build.validPlace(placeBlock, team, x, y, 0);
            freeCache[k] = ok;
            return ok;
        }
        function isGoal(x, y) {
            for (let d = 0; d < 4; d++) {
                let nx = x + DX[d];
                let ny = y + DY[d];
                let t = tileAt(nx, ny);
                if (t == null || t.build == null || t.build.team !== team) continue;
                if (t.build instanceof Packages.mindustry.world.blocks.storage.CoreBlock.CoreBuild) return d;
                let r = good[key(nx, ny)];
                // a belt accepts from behind and from the sides, never from its front
                if (r !== undefined && (nx + DX[r] !== x || ny + DY[r] !== y)) return d;
            }
            return null;
        }

        let fx = end.x + DX[end.rot];
        let fy = end.y + DY[end.rot];
        if (!isFree(fx, fy)) return [];
        let first = isGoal(fx, fy);
        let result;
        if (first != null) result = { path: [{ x: fx, y: fy, d: end.rot }], exit: first };
        else result = search({ x: fx, y: fy }, end.rot, isFree, isGoal, box, bridges);
        if (result == null) return [];
        let path = result.path;
        if (path.length === 0 || path.length > maxDist * 2) return [];
        if (path[0].x !== fx || path[0].y !== fy) path.unshift({ x: fx, y: fy, d: end.rot });

        let out = [];
        if (!bridges) {
            for (let i = 0; i < path.length; i++) {
                let rot = i + 1 < path.length ? path[i + 1].d : result.exit;
                out.push(new BuildPlan(path[i].x, path[i].y, rot, belt));
            }
            return out;
        }

        // bridge nodes: start, every corner, and at most 4 tiles apart
        let nodes = [0];
        for (let i = 1; i < path.length; i++) {
            let last = nodes[nodes.length - 1];
            let corner = i + 1 < path.length && path[i + 1].d !== path[i].d;
            let far = Math.abs(path[i].x - path[last].x) + Math.abs(path[i].y - path[last].y) >= bridgeBlock.range;
            if (corner || far || i === path.length - 1) nodes.push(i);
        }
        for (let n = 0; n < nodes.length; n++) {
            let a = path[nodes[n]];
            let cfg = new Point2(0, 0);
            if (n + 1 < nodes.length) {
                let b = path[nodes[n + 1]];
                cfg = new Point2(b.x - a.x, b.y - a.y);
            }
            out.push(new BuildPlan(a.x, a.y, 0, bridgeBlock, cfg));
        }
        if (Belts.needsPower(bridgeBlock)) placeNodes(path, out, occupied, team);
        return out;
    } catch (e) {
        Log.err("[PvP-tools] route: " + e + (e.stack ? "\n" + e.stack : ""));
        return [];
    }
}

module.exports = { extend: extend };
