import { baronReadyTick, RIFT_BARON } from '../content/baron';
import { EPIC_OBJECTIVE_TIMING, TOP_PIT_POINT } from '../content/epic-objectives';
import { RIFT_CAMPS } from '../content/rift-camps';
import { TICK_RATE } from '../content/rules';
import { RIVER_SIDES, SCUTTLER_POLICY, SCUTTLER_SOURCE } from '../content/scuttler-policy';
import type { Vec2 } from '../simulation/math';
import type { World } from '../simulation/world';

type CampMarker = { point: Vec2; seconds: number | null };
const campCueSeconds = 30;
const RIFT_CAMP_BY_ID = new Map(RIFT_CAMPS.map((entry) => [entry.id, entry]));
const SCUTTLER_CAMP_POINT = {
  baron: SCUTTLER_SOURCE.camps.find((camp) => camp.id === 'baron-scuttler')!.point,
  dragon: SCUTTLER_SOURCE.camps.find((camp) => camp.id === 'dragon-scuttler')!.point,
} as const;

export function dragonCountdownTick(world: World): number | null {
  const readyTick = world.riftObjectives?.dragon.nextReadyTick;
  return readyTick !== undefined && readyTick > world.tick ? readyTick : null;
}

export function baronCountdownTick(world: World): number | null {
  const objective = world.riftBaron;
  if (!objective || world.tick < EPIC_OBJECTIVE_TIMING.heraldDespawnTick) return null;
  const clear = objective.lastClear;
  // Use the scoreboard's knowledge boundary, not the live state of the pit.
  if (clear && clear.team !== world.hero.team) return null;
  const readyTick = baronReadyTick(clear?.tick ?? null);
  return readyTick > world.tick ? readyTick : null;
}

export function topPitCountdown(world: World) {
  const { tick } = world;
  const timing = EPIC_OBJECTIVE_TIMING;
  if (world.riftObjectives && tick < timing.voidgrubDespawnTick) {
    const readyTick = world.riftObjectives.voidgrubs.nextReadyTick;
    if (readyTick !== null && readyTick > tick)
      return { objective: 'Voidgrubs', readyTick, point: TOP_PIT_POINT } as const;
  } else if (world.riftObjectives && tick < timing.heraldFirstReadyTick) {
    return {
      objective: 'Rift Herald',
      readyTick: timing.heraldFirstReadyTick,
      point: TOP_PIT_POINT,
    } as const;
  }
  const readyTick = baronCountdownTick(world);
  return readyTick === null
    ? null
    : ({ objective: 'Baron Nashor', readyTick, point: RIFT_BARON.point } as const);
}

export function scuttlerCountdowns(world: World) {
  const { scuttlers, tick } = world;
  if (!scuttlers) return [];
  const opening = tick < SCUTTLER_POLICY.firstReadyTick;
  const result: { side: (typeof RIVER_SIDES)[number]; point: Vec2; readyTick: number }[] = [];
  for (let i = 0; i < RIVER_SIDES.length; i++) {
    const side = RIVER_SIDES[i];
    let readyTick: number | undefined;
    if (opening) readyTick = SCUTTLER_POLICY.firstReadyTick;
    else if (scuttlers.pending?.side === side) readyTick = scuttlers.pending.readyTick;
    else {
      const id = scuttlers.unitIds[side];
      const crab = id === null ? undefined : world.unit(id);
      if (crab?.kind === 'monster' && world.alive(crab)) readyTick = crab.monster.spawn?.readyTick;
    }
    // The chosen river stays private until the public cue, including in advanced mode.
    if (
      readyTick === undefined ||
      readyTick <= tick ||
      (!opening && readyTick - tick > campCueSeconds * TICK_RATE)
    )
      continue;
    result.push({ side, point: SCUTTLER_CAMP_POINT[side], readyTick });
  }
  return result;
}

export function minimapCampMarkers(world: World): CampMarker[] {
  const { tick } = world;
  const team = world.hero.team;
  const camps = world.jungleCamps;
  const markers: CampMarker[] = new Array(camps.length);
  for (let i = 0; i < camps.length; i++) {
    const camp = camps[i];
    const def = RIFT_CAMP_BY_ID.get(camp.id)!;
    const readyTick = tick < def.firstReadyTick ? def.firstReadyTick : camp.knownRespawnTicks[team];
    markers[i] = {
      point: def.point,
      seconds: readyTick === null ? null : Math.ceil((readyTick - tick) / TICK_RATE),
    };
  }
  const scuttlers = scuttlerCountdowns(world);
  for (let i = 0; i < scuttlers.length; i++) {
    const { point, readyTick } = scuttlers[i];
    markers.push({ point, seconds: Math.ceil((readyTick - tick) / TICK_RATE) });
  }
  return markers;
}

function countdownStyle(ctx: CanvasRenderingContext2D): void {
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
}

function drawCountdown(
  ctx: CanvasRenderingContext2D,
  seconds: number,
  { x, y }: Vec2,
  urgent: string
): void {
  const time =
    seconds > 120 ? '2m+' : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  ctx.fillStyle = seconds <= 10 ? urgent : '#edf1e8';
  ctx.strokeStyle = '#102228';
  ctx.lineWidth = 2.5;
  ctx.strokeText(time, x, y);
  ctx.fillText(time, x, y);
}

export function drawMinimapObjectiveCountdown(
  ctx: CanvasRenderingContext2D,
  tick: number,
  readyTick: number | null,
  position: Vec2,
  urgent: string
): void {
  if (readyTick === null) return;
  ctx.save();
  countdownStyle(ctx);
  drawCountdown(ctx, Math.ceil((readyTick - tick) / TICK_RATE), position, urgent);
  ctx.restore();
}

export function drawMinimapCampMarkers(
  ctx: CanvasRenderingContext2D,
  markers: CampMarker[],
  position: (point: Vec2) => Vec2,
  textTimers: boolean,
  neutral: string,
  urgent: string
): void {
  ctx.save();
  ctx.lineWidth = 1;
  for (const { point, seconds } of markers) {
    const { x, y } = position(point);
    if (seconds === null) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = neutral;
      ctx.strokeStyle = '#102228';
      ctx.fillRect(-2.2, -2.2, 4.4, 4.4);
      ctx.strokeRect(-2.2, -2.2, 4.4, 4.4);
      ctx.restore();
    } else if (!textTimers && seconds <= campCueSeconds) {
      ctx.fillStyle = seconds <= 10 ? urgent : '#a9b5b7';
      ctx.beginPath();
      ctx.moveTo(x - 3, y - 4);
      ctx.lineTo(x + 3, y - 4);
      ctx.lineTo(x, y);
      ctx.closePath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 3, y + 4);
      ctx.lineTo(x - 3, y + 4);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawMinimapCampCountdowns(
  ctx: CanvasRenderingContext2D,
  markers: CampMarker[],
  position: (point: Vec2) => Vec2,
  urgent: string
): void {
  ctx.save();
  countdownStyle(ctx);
  for (const { point, seconds } of markers) {
    if (seconds !== null) drawCountdown(ctx, seconds, position(point), urgent);
  }
  ctx.restore();
}
