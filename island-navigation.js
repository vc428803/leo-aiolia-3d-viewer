import { Vector2 } from 'three';

const samples = 16;
const bridgeClearance = .95;

function distanceToSegment(point, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared ? Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared)) : 0;
  return Math.hypot(point.x - a.x - t * dx, point.y - a.y - t * dy);
}

function side(a, b, point) {
  return (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);
}

export function planVoyage(start, destination, islands, bridges) {
  const rings = islands.map(island => ({
    id: island.id,
    center: new Vector2(island.x, island.z),
    clearance: island.radius * 1.08 + .65,
  }));
  const waypoints = [{ point: start, goal: false }];
  const clear = (a, b) => {
    for (const { center, clearance } of rings) {
      if (distanceToSegment(center, a, b) >= clearance) continue;
      // A boat already inside the clearance margin can move away from the island.
      if (a === start && a.distanceTo(center) < clearance && (b.x - a.x) * (a.x - center.x) + (b.y - a.y) * (a.y - center.y) > 0) continue;
      return false;
    }
    for (const [c, d] of bridges) {
      if (a === start && distanceToSegment(a, c, d) < bridgeClearance) {
        if (side(c, d, a) * side(c, d, b) >= 0 && distanceToSegment(b, c, d) >= bridgeClearance) continue;
        return false;
      }
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return false;
      if (Math.min(distanceToSegment(a, c, d), distanceToSegment(b, c, d),
        distanceToSegment(c, a, b), distanceToSegment(d, a, b)) < bridgeClearance) return false;
    }
    return true;
  };

  for (const { id, center, clearance } of rings) {
    const offset = Math.atan2(start.y - center.y, start.x - center.x);
    for (let i = 0; i < samples; i++) {
      const angle = offset + i * Math.PI * 2 / samples;
      const point = new Vector2(Math.cos(angle), Math.sin(angle)).multiplyScalar(clearance + .48).add(center);
      if (clear(point, point)) waypoints.push({ point, goal: id === destination });
    }
  }

  // Find the shortest water route to any clear docking point on the chosen island.
  const distances = waypoints.map((_, i) => i === 0 ? 0 : Infinity);
  const previous = new Int32Array(waypoints.length).fill(-1);
  const settled = new Uint8Array(waypoints.length);
  for (;;) {
    let next = -1;
    for (const [index, distance] of distances.entries()) {
      if (!settled[index] && distance < (next < 0 ? Infinity : distances[next])) next = index;
    }
    if (next < 0) return [];
    if (waypoints[next].goal) {
      const path = [];
      for (let index = next; index > 0; index = previous[index]) path.push(waypoints[index].point);
      return path.reverse();
    }
    settled[next] = 1;
    const { point: origin } = waypoints[next];
    for (const [index, { point }] of waypoints.entries()) {
      if (settled[index]) continue;
      const distance = distances[next] + origin.distanceTo(point);
      if (distance < distances[index] && clear(origin, point)) {
        distances[index] = distance;
        previous[index] = next;
      }
    }
  }
}
