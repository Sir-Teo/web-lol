import { DRAGON_PIT_POINT } from '../content/epic-objectives';
import { RIFT_CAMPS } from '../content/rift-camps';
import { TICK_RATE } from '../content/rules';
import type { Vec2 } from '../simulation/math';
import type { World } from '../simulation/world';

type CampMarker = { point: Vec2; seconds: number | null };

export function dragonCountdownTick(world: World): number | null {
  const readyTick = world.riftObjectives?.dragon.nextReadyTick;
  return readyTick !== undefined && readyTick > world.tick ? readyTick : null;
}

export function minimapCampMarkers(world: World): CampMarker[] {
  const { tick } = world;
  return world.jungleCamps.map((camp) => {
    const def = RIFT_CAMPS.find((entry) => entry.id === camp.id)!;
    const readyTick =
      tick < def.firstReadyTick ? def.firstReadyTick : camp.knownRespawnTicks[world.hero.team];
    return {
      point: def.point,
      seconds: readyTick === null ? null : Math.ceil((readyTick - tick) / TICK_RATE),
    };
  });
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

export function drawMinimapDragonTimer(
  ctx: CanvasRenderingContext2D,
  world: World,
  position: (point: Vec2) => Vec2,
  urgent: string
): void {
  const readyTick = dragonCountdownTick(world);
  if (readyTick === null) return;
  ctx.save();
  countdownStyle(ctx);
  drawCountdown(
    ctx,
    Math.ceil((readyTick - world.tick) / TICK_RATE),
    position(DRAGON_PIT_POINT),
    urgent
  );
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
  countdownStyle(ctx);
  for (const { point, seconds } of markers) {
    const projected = position(point);
    const { x, y } = projected;
    if (seconds === null) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = neutral;
      ctx.strokeStyle = '#102228';
      ctx.fillRect(-2.2, -2.2, 4.4, 4.4);
      ctx.strokeRect(-2.2, -2.2, 4.4, 4.4);
      ctx.restore();
    } else if (textTimers) {
      drawCountdown(ctx, seconds, projected, urgent);
      ctx.lineWidth = 1;
    } else if (seconds <= 30) {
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
