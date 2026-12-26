import { isBotDifficulty, type BotDifficulty } from '../content/bot-difficulty';
import { MATCH_ROLES } from '../content/bot-roles';
import { PLAYABLE_CHAMPIONS } from '../content/champion-profiles';
import { CARRY_QUEST_INVENTORY_SLOTS } from '../content/role-quests';
import { ITEMS, TICK_RATE } from '../content/rules';
import { z } from '../simulation/fast-schema';
import { getExpandedItem } from '../simulation/item-effects';
import { ABSOLUTE_MAX_LEVEL } from '../simulation/progression';
import type { Team } from '../simulation/types';
import type { World } from '../simulation/world';

export const HISTORY_LIMIT = 20;
const key = 'browser-moba.match-history.v1';
const count = z.int().nonnegative();
const items = new Map<string, (typeof ITEMS)[number]>(ITEMS.map((item) => [item.id, item]));

function validStack(id: string | null, quantity: number) {
  return (
    Number.isInteger(quantity) && quantity > 1 && quantity <= (getExpandedItem(id)?.maxStack ?? 1)
  );
}

export function reportItem(id: string | null, stack = 1) {
  const item = id && items.get(id);
  if (!item) return null;
  const quantity = validStack(id, stack) ? stack : 1;
  const name = quantity > 1 ? `${item.name} ×${quantity}` : item.name;
  return { id: item.id, icon: item.icon, name, quantity };
}

const member = z
  .strictObject({
    champion: z.enum(PLAYABLE_CHAMPIONS),
    player: z.boolean(),
    role: z.enum(MATCH_ROLES).nullable(),
    level: z.int().min(1).max(ABSOLUTE_MAX_LEVEL),
    kills: count,
    deaths: count,
    assists: count,
    cs: count,
    inventory: z
      .array(
        z
          .string()
          .refine((id) => items.has(id))
          .nullable()
      )
      .max(CARRY_QUEST_INVENTORY_SLOTS),
    slotStacks: z.record(z.string().regex(/^\d$/), z.int().min(2)).optional(),
  })
  .refine(({ inventory, slotStacks }) => {
    if (!slotStacks) return true;
    const stacks = Object.entries(slotStacks);
    return (
      stacks.length > 0 && stacks.every(([slot, qty]) => validStack(inventory[Number(slot)], qty))
    );
  });
const roster = z.array(member).length(5);
const resultSchema = z.strictObject({
  tick: count,
  randomState: count,
  winner: z.enum(['blue', 'red']),
  difficulty: z.custom<BotDifficulty>(isBotDifficulty),
  blue: roster.refine((rows) => rows.filter((row) => row.player).length === 1),
  red: roster.refine((rows) => rows.every((row) => !row.player)),
});
const entrySchema = z.strictObject({
  recordedAt: count.max(8.64e15),
  result: resultSchema,
});
export type MatchResult = z.output<typeof resultSchema>;
export type HistoryEntry = z.output<typeof entrySchema>;

// Final inventories and CS include information that was hidden during the match.
export function finalResult(world: World): MatchResult | null {
  if (!world.winner || world.matchMode !== 'lanes') return null;
  const teamRows = (team: Team) =>
    world.units
      .filter((u) => u.kind === 'champion' && u.team === team)
      .map((u) => {
        const state = world.championState(u.id)!;
        const slotStacks: Record<number, number> = {};
        state.inventory.forEach((id, slot) => {
          const quantity = state.itemState?.slotStacks[slot] ?? 1;
          if (validStack(id, quantity)) slotStacks[slot] = quantity;
        });
        return {
          champion: u.champion!,
          player: u.id === world.player.id,
          role: state.role,
          level: state.level,
          kills: state.kills,
          deaths: state.deaths,
          assists: state.assists,
          cs: Math.floor(state.cs),
          inventory: state.inventory.slice(),
          ...(Object.keys(slotStacks).length ? { slotStacks } : {}),
        };
      })
      .sort((a, b) => MATCH_ROLES.indexOf(a.role!) - MATCH_ROLES.indexOf(b.role!));
  return {
    tick: world.tick,
    randomState: world.random.state,
    winner: world.winner,
    difficulty: world.botDifficulty,
    blue: teamRows('blue'),
    red: teamRows('red'),
  };
}

export function reportFromResult(result: MatchResult) {
  const time = result.tick / TICK_RATE;
  const teamReport = (team: Team) => {
    const members = result[team];
    const kills = members.reduce((sum, member) => sum + member.kills, 0);
    const cs = members.reduce((sum, member) => sum + member.cs, 0);
    const rows = members.map((member) => ({
      ...member,
      participation: kills ? Math.round((100 * (member.kills + member.assists)) / kills) : null,
      pace: time > 0 ? ((member.cs * 60) / time).toFixed(1) : null,
    }));
    return { team, kills, cs, rows };
  };
  const minutes = Math.floor(time / 60);
  const seconds = String(Math.floor(time % 60)).padStart(2, '0');
  return { duration: `${minutes}:${seconds}`, teams: [teamReport('blue'), teamReport('red')] };
}

function finishIdentity(result: MatchResult) {
  // Older reports had the same occupied slots but no quantities.
  return JSON.stringify(result, (key, value) => (key === 'slotStacks' ? undefined : value));
}

function hasStacks(result: MatchResult) {
  return [...result.blue, ...result.red].some((row) => row.slotStacks);
}

export class MatchHistory {
  private entries: HistoryEntry[] = [];
  sessionOnly = false;

  constructor(private readonly storage?: Pick<Storage, 'getItem' | 'setItem'>) {}

  recent(): readonly HistoryEntry[] {
    if (this.sessionOnly) return this.entries;
    try {
      const data = JSON.parse((this.storage ?? globalThis.localStorage).getItem(key) ?? '[]');
      this.entries = [];
      if (Array.isArray(data)) {
        for (const item of data.slice(0, HISTORY_LIMIT)) {
          const entry = entrySchema.safeParse(item);
          if (entry.success) this.entries.push(entry.data);
        }
      }
    } catch (error) {
      if (error instanceof SyntaxError) this.entries = [];
      else this.sessionOnly = true;
    }
    return this.entries;
  }

  record(result: MatchResult): void {
    if (!resultSchema.safeParse(result).success) return;
    // Restoring a completed save or leaving replay opens the same result again.
    // Match snapshots have no unique ID, so compare the deterministic finish.
    const previous = this.recent();
    const stacked = hasStacks(result);
    const existing = previous.find(({ result: old }) => {
      if (old.tick !== result.tick || old.randomState !== result.randomState) return false;
      if (stacked && hasStacks(old)) return JSON.stringify(old) === JSON.stringify(result);
      return finishIdentity(old) === finishIdentity(result);
    });
    if (existing) {
      if (hasStacks(existing.result) || !stacked) return;
      existing.result = result;
    } else {
      this.entries = [{ recordedAt: Date.now(), result }, ...previous.slice(0, HISTORY_LIMIT - 1)];
    }
    if (this.sessionOnly) return;
    try {
      (this.storage ?? globalThis.localStorage).setItem(key, JSON.stringify(this.entries));
    } catch {
      this.sessionOnly = true;
    }
  }
}
