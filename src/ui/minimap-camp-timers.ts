import { RIFT_CAMPS } from '../content/rift-camps';
import { TICK_RATE } from '../content/rules';
import type { Vec2 } from '../simulation/math';
import type { World } from '../simulation/world';

type CampMarker = { point: Vec2; seconds: number | null };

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
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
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
    } else if (textTimers) {
      const time =
        seconds > 120
          ? '2m+'
          : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
      ctx.fillStyle = seconds <= 10 ? urgent : '#edf1e8';
      ctx.strokeStyle = '#102228';
      ctx.lineWidth = 2.5;
      ctx.strokeText(time, x, y);
      ctx.fillText(time, x, y);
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
