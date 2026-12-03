import type { Vec2 } from '../simulation/math';
import type { Team, Unit } from '../simulation/types';

const silhouettes = {
  turret: 'M -4 -4 H -1.5 V -2 H 1.5 V -4 H 4 V 0 L 2.5 2 V 4 H -2.5 V 2 L -4 0 Z',
  inhibitor: 'M 0 -5 L 4 0 L 0 5 L -4 0 Z',
  nexus: 'M -4 -4.5 H 4 L 6 0 L 4 4.5 H -4 L -6 0 Z',
};

type StructureKind = keyof typeof silhouettes;
export type StructureMarker = Vec2 & { kind: StructureKind; team: Team };
const paths: Partial<Record<StructureKind, Path2D>> = {};

export function isMinimapStructure(unit: Unit): unit is Unit & StructureMarker {
  return unit.kind === 'turret' || unit.kind === 'inhibitor' || unit.kind === 'nexus';
}

export function drawMinimapStructures(
  ctx: CanvasRenderingContext2D,
  structures: readonly StructureMarker[],
  position: (point: Vec2) => Vec2,
  palette: Record<Team, string>
): void {
  if (!structures.length) return;
  const { a, b, c, d, e, f } = ctx.getTransform();
  ctx.save();
  ctx.strokeStyle = '#102228';
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  let team: Team | undefined;
  for (const structure of structures) {
    const { kind } = structure;
    const path = (paths[kind] ??= new Path2D(silhouettes[kind]));
    const { x, y } = position(structure);
    ctx.setTransform(a, b, c, d, e + a * x + c * y, f + b * x + d * y);
    if (team !== structure.team) {
      team = structure.team;
      ctx.fillStyle = palette[team];
    }
    ctx.stroke(path);
    ctx.fill(path);
  }
  ctx.restore();
}
