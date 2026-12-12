import { expect, test } from '@playwright/test';

test('a changing 5v5 scoreboard keeps stable portraits, rows and keyboard focus', async ({
  page,
}, info) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__GAME__?.ready);
  await page.locator('#loading').waitFor({ state: 'detached' });
  const data = await page.evaluate(async () => {
    const game = (window as any).__GAME__;
    game.setPaused(true);
    const { createLaneMatch } = await import('/src/simulation/lane-match.ts');
    const world = createLaneMatch(game.world.battlefield, 'vess');
    const hud = game.hud;
    hud.setWorld(world);
    world.player.inventory = ['boots', 'sword'];
    hud.scoreboard(true);
    const panel = document.querySelector('.scoreboard-teams')!;
    const boots = panel.querySelector<HTMLElement>(`[data-item-key="${world.player.id}:0"]`)!;
    boots.focus({ preventScroll: true });
    let lostFocus = 0;
    boots.addEventListener('blur', () => lostFocus++);
    const row = boots.closest('.scoreboard-row')!;
    const observer = new MutationObserver(() => {});
    observer.observe(panel, { subtree: true, childList: true });
    const step = () => {
      world.step(3);
      world.player.cs++;
      const start = performance.now();
      world.withVisionSnapshot(() => hud.scoreboard(true));
      return performance.now() - start;
    };
    for (let i = 0; i < 20; i++) step();
    observer.takeRecords();
    const samples = Array.from({ length: 120 }, step).sort((a, b) => a - b);
    const replacements = observer
      .takeRecords()
      .reduce(
        (count, mutation) =>
          count +
          Array.from(mutation.removedNodes).filter((node) => node.nodeType === Node.ELEMENT_NODE)
            .length,
        0
      );
    observer.disconnect();
    const hash = Array.from(
      new Uint8Array(
        await crypto.subtle.digest('SHA-256', new TextEncoder().encode(world.snapshot()))
      )
    )
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('');
    const live = {
      rows: panel.querySelectorAll('.scoreboard-row').length,
      replacements,
      lostFocus,
      focused: document.activeElement === boots,
      rowConnected: row.isConnected,
      cs: row.querySelector('.scoreboard-cs')!.textContent,
      expected: Math.floor(world.player.cs) + ' CS',
      tick: world.tick,
      hash,
      meanMs: samples.reduce((a, b) => a + b, 0) / samples.length,
      medianMs: samples[60],
      p95Ms: samples[113],
    };
    world.player.inventory[1] = 'blade';
    hud.scoreboard(true);
    const keptFocus = document.activeElement === boots;
    const swapped = panel.querySelector<HTMLElement>(`[data-item-key="${world.player.id}:1"]`)
      ?.dataset.scoreboardItem;
    world.player.inventory[0] = null;
    hud.scoreboard(true);
    const dismissed = document.querySelector<HTMLElement>('#scoreboard-item-tooltip')!.hidden;
    hud.updateAllyCameras();
    const portraits = document.querySelector('.ally-portraits')!;
    observer.observe(portraits, { attributes: true, subtree: true, childList: true });
    for (let i = 0; i < 10; i++) hud.updateAllyCameras();
    const portraitWrites = observer.takeRecords().length;
    observer.disconnect();
    const cards = Array.from(portraits.querySelectorAll<HTMLElement>('.ally-portrait'));
    const ordered = cards.map((card) => Number(card.dataset.unitId));
    const expectedAllies = world.units
      .filter(
        (u: any) => u.kind === 'champion' && u.team === world.hero.team && u.id !== world.player.id
      )
      .map((u: any) => u.id)
      .sort((a: number, b: number) => a - b);
    const ally = world.unit(ordered[0]);
    ally.hp = ally.maxHp / 2;
    hud.updateAllyCameras();
    const health = cards[0].querySelector<HTMLElement>('.ally-health i')!.style.width;
    return {
      ...live,
      keptFocus,
      swapped,
      dismissed,
      portraitWrites,
      ordered,
      expectedAllies,
      health,
    };
  });
  console.log(JSON.stringify(data));
  await page.screenshot({ path: info.outputPath('scoreboard.png') });
  expect(data).toMatchObject({
    rows: 10,
    replacements: 0,
    lostFocus: 0,
    focused: true,
    rowConnected: true,
    cs: data.expected,
    keptFocus: true,
    swapped: 'blade',
    dismissed: true,
    portraitWrites: 0,
    ordered: data.expectedAllies,
    health: '50%',
  });
});
