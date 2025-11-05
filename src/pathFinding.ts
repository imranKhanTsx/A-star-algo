// connector-path.ts
export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; width: number; height: number }; // center-based (node.x, node.y)

/** tiny epsilon for geometry comparisons */
const EPS = 1e-6;

/** Return rectangle bounds (left, top, right, bottom) */
function rectBounds(r: Rect, pad = 0) {
  const halfW = r.width / 2 + pad;
  const halfH = r.height / 2 + pad;
  return {
    left: r.x - halfW,
    right: r.x + halfW,
    top: r.y - halfH,
    bottom: r.y + halfH,
  };
}

/** Check point strictly inside rect (excludes exact on-edge) */
function pointInsideRectStrict(p: Point, r: Rect, pad = 0) {
  const b = rectBounds(r, pad);
  return p.x > b.left + EPS && p.x < b.right - EPS && p.y > b.top + EPS && p.y < b.bottom - EPS;
}

/** orientation (correct formula) */
function orientation(a: Point, b: Point, c: Point) {
  // cross product (b-a) x (c-a)
  const val = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  if (Math.abs(val) < EPS) return 0; // collinear
  return val > 0 ? 1 : 2; // 1 -> clockwise, 2 -> counterclockwise (conventional labels)
}

/** check if point b is on segment a-c (inclusive, with EPS) */
function onSegment(a: Point, b: Point, c: Point) {
  return (
    Math.min(a.x, c.x) - EPS <= b.x &&
    b.x <= Math.max(a.x, c.x) + EPS &&
    Math.min(a.y, c.y) - EPS <= b.y &&
    b.y <= Math.max(a.y, c.y) + EPS
  );
}

/** Segment intersection (inclusive) */
function segmentsIntersect(p1: Point, p2: Point, q1: Point, q2: Point) {
  const o1 = orientation(p1, p2, q1);
  const o2 = orientation(p1, p2, q2);
  const o3 = orientation(q1, q2, p1);
  const o4 = orientation(q1, q2, p2);

  if (o1 !== o2 && o3 !== o4) return true;

  // special collinear cases
  if (o1 === 0 && onSegment(p1, q1, p2)) return true;
  if (o2 === 0 && onSegment(p1, q2, p2)) return true;
  if (o3 === 0 && onSegment(q1, p1, q2)) return true;
  if (o4 === 0 && onSegment(q1, p2, q2)) return true;

  return false;
}

/**
 * Returns true if the segment p1-p2 intersects (or passes through) rect.
 * - If an endpoint is strictly inside the rect -> intersects (true).
 * - If the segment crosses any rectangle edge -> intersects (true).
 * - Endpoints exactly on the rect edge are considered NOT strictly inside (so allowed).
 */
function lineIntersectsRect(p1: Point, p2: Point, rect: Rect, pad = 0) {
  if (pointInsideRectStrict(p1, rect, pad) || pointInsideRectStrict(p2, rect, pad)) {
    return true;
  }

  const b = rectBounds(rect, pad);
  const topLeft: Point = { x: b.left, y: b.top };
  const topRight: Point = { x: b.right, y: b.top };
  const bottomRight: Point = { x: b.right, y: b.bottom };
  const bottomLeft: Point = { x: b.left, y: b.bottom };

  if (segmentsIntersect(p1, p2, topLeft, topRight)) return true;
  if (segmentsIntersect(p1, p2, topRight, bottomRight)) return true;
  if (segmentsIntersect(p1, p2, bottomRight, bottomLeft)) return true;
  if (segmentsIntersect(p1, p2, bottomLeft, topLeft)) return true;

  return false;
}

/* ---------------------------
   Candidate grid + adjacency
   --------------------------- */

const CONNECTOR_OFFSET = 24; // outer ports distance (tweakable)

/** Build candidate points using cross product of unique Xs and Ys.
 *  This yields many axis-aligned intersection points so routing can find elbow paths.
 */
export function buildCandidateGrid(obstacles: Rect[], start: Point, end: Point, offset = CONNECTOR_OFFSET) {
  // collect key Xs and Ys from obstacle corners/mids/outer ports + start/end
  const xs = new Set<number>();
  const ys = new Set<number>();

  function pushXY(x: number, y: number) {
    xs.add(Math.round(x * 100) / 100);
    ys.add(Math.round(y * 100) / 100);
  }

  for (const r of obstacles) {
    const b = rectBounds(r, 0);
    const left = b.left, right = b.right, top = b.top, bottom = b.bottom;
    // corners
    pushXY(left, top); pushXY(right, top); pushXY(right, bottom); pushXY(left, bottom);
    // edge mids
    pushXY((left + right) / 2, top); pushXY((left + right) / 2, bottom);
    pushXY(left, (top + bottom) / 2); pushXY(right, (top + bottom) / 2);
    // outer ports
    pushXY(right + offset, (top + bottom) / 2);
    pushXY(left - offset, (top + bottom) / 2);
    pushXY((left + right) / 2, top - offset);
    pushXY((left + right) / 2, bottom + offset);
  }

  pushXY(start.x, start.y);
  pushXY(end.x, end.y);

  const xsArr = Array.from(xs).sort((a, b) => a - b);
  const ysArr = Array.from(ys).sort((a, b) => a - b);

  // build grid points as cross product of xs and ys
  const pts: Point[] = [];
  for (const x of xsArr) {
    for (const y of ysArr) {
      pts.push({ x, y });
    }
  }

  // ensure start/end are included with exact original values (not rounded)
  pts.push({ x: start.x, y: start.y }, { x: end.x, y: end.y });

  // dedupe by rounded key
  const map = new Map<string, Point>();
  for (const p of pts) {
    const key = `${p.x.toFixed(2)}|${p.y.toFixed(2)}`;
    if (!map.has(key)) map.set(key, p);
  }
  return Array.from(map.values());
}

/** Only allow perfectly horizontal/vertical segments and ensure they don't hit obstacles */
function isAxisAlignedSegmentClear(p1: Point, p2: Point, obstacles: Rect[], padding = 0.5) {
  const horiz = Math.abs(p1.y - p2.y) < EPS;
  const vert = Math.abs(p1.x - p2.x) < EPS;
  if (!horiz && !vert) return false;

  for (const r of obstacles) {
    if (lineIntersectsRect(p1, p2, r, padding)) return false;
  }
  return true;
}

/* ---------------------------
   A* pathfinder on the generated grid
   --------------------------- */

function manhattan(a: Point, b: Point) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function keyOfPoint(p: Point) {
  return `${p.x.toFixed(2)}|${p.y.toFixed(2)}`;
}

/**
 * findConnectorPath:
 * - start/end must be in the same coordinate space as obstacles (stage coords)
 * - obstacles is an array of Rect ({x,y,width,height}, center-based)
 *
 * Returns an array of points (axis-aligned elbows). If no path found returns fallback elbow.
 */
export function findConnectorPath(start: Point, end: Point, obstacles: Rect[]) : Point[] {
  const points = buildCandidateGrid(obstacles, start, end, CONNECTOR_OFFSET);

  // useful debug info:
  // console.log("candidate points:", points.length);

  const pointByKey = new Map<string, Point>();
  for (const p of points) pointByKey.set(keyOfPoint(p), p);

  // adjacency
  const adj = new Map<string, string[]>();
  for (const p of points) adj.set(keyOfPoint(p), []);

  // connect any two points that align horizontally or vertically and are clear
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const ak = keyOfPoint(a);
    for (let j = i + 1; j < points.length; j++) {
      const b = points[j];
      const bk = keyOfPoint(b);
      if (Math.abs(a.x - b.x) < 1e-9 || Math.abs(a.y - b.y) < 1e-9) {
        if (isAxisAlignedSegmentClear(a, b, obstacles, 0.5)) {
          adj.get(ak)!.push(bk);
          adj.get(bk)!.push(ak);
        }
      }
    }
  }

  const startKey = keyOfPoint(start);
  const endKey = keyOfPoint(end);

  if (!pointByKey.has(startKey) || !pointByKey.has(endKey)) {
    // shouldn't happen, but fallback
    return [start, { x: start.x, y: end.y }, end];
  }

  // A* (simple open set)
  const open = new Set<string>([startKey]);
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>();
  const fScore = new Map<string, number>();

  for (const k of pointByKey.keys()) {
    gScore.set(k, Infinity);
    fScore.set(k, Infinity);
  }
  gScore.set(startKey, 0);
  fScore.set(startKey, manhattan(start, end));

  while (open.size) {
    // choose node with smallest fScore
    let current: string | null = null;
    let best = Infinity;
    for (const k of open) {
      const f = fScore.get(k) ?? Infinity;
      if (f < best) { best = f; current = k; }
    }
    if (current === null) break;

    if (current === endKey) {
      // reconstruct
      const path: Point[] = [];
      let cur: string | undefined = current;
      while (cur) {
        const pt = pointByKey.get(cur)!;
        path.push(pt);
        cur = cameFrom.get(cur);
      }
      path.reverse();
      // Remove redundant consecutive collinear points (optional)
      const simplified = [path[0]];
      for (let i = 1; i < path.length; i++) {
        const prev = simplified[simplified.length - 1];
        const curPt = path[i];
        if (Math.abs(prev.x - curPt.x) < 1e-6 && Math.abs(prev.y - curPt.y) < 1e-6) continue;
        simplified.push(curPt);
      }
      return simplified;
    }

    open.delete(current);
    const neighbors = adj.get(current) ?? [];
    for (const n of neighbors) {
      const tentativeG = (gScore.get(current) ?? Infinity) + manhattan(pointByKey.get(current)!, pointByKey.get(n)!);
      if (tentativeG < (gScore.get(n) ?? Infinity)) {
        cameFrom.set(n, current);
        gScore.set(n, tentativeG);
        fScore.set(n, tentativeG + manhattan(pointByKey.get(n)!, end));
        if (!open.has(n)) open.add(n);
      }
    }
  }

  // no path found: debug info
  // console.warn("No path found. pts:", points.length, "adjNonEmpty:", Array.from(adj.values()).filter(a=>a.length>0).length);
  // fallback elbow
  return [start, { x: start.x, y: end.y }, end];
}
