# Spell-rank implementation audit

The full Rift now starts each champion with Q/W/E/R unlearned and one skill point. Human upgrades use the HUD buttons or Ctrl+Q/W/E/R; bots allocate through the pinned map-11 recommendation. Combat and HUD consume saved ranks. The explicit `practice-fixture` retains all four rank-one spells for focused regression scenarios.

## Verified resource tables

`reference/ashe-spell-ranks.json` retains selected game/client fields with complete-file hashes. `tools/assets/export-ashe-spell-ranks.py` verifies both sources and emits `src/content/ashe-spell-ranks.ts`. The existing ability definitions consume rank one of these tables.

| Spell | Normal-rank mana costs | Normal-rank cooldown seconds |
|---|---|---|
| Q | 30 / 30 / 30 / 30 / 30 | 0 / 0 / 0 / 0 / 0 |
| W | 75 / 70 / 65 / 60 / 55 | 18 / 14.5 / 11 / 7.5 / 4 |
| E | 0 / 0 / 0 / 0 / 0 | 5 / 5 / 5 / 5 / 5 |
| R | 100 / 100 / 100 | 100 / 80 / 60 |

Game `mana` arrays begin at rank one. Game `cooldownTime` includes a leading entry: slice from index one. Client cost/cooldown coefficient arrays both begin at rank one and independently confirm the chosen slices. E omits game mana but explicitly has zero client costs. E's five-second cast interval is separate from its 90/80/70/60/50 charge recharge.

The client exports `maxLevel: 0` for every spell. This cannot establish rank caps or learning-level restrictions. The selected game spells’ `mClientData.mTooltipData.mLists.LevelUp.levelCount` confirms five displayed ranks for Q/W/E and three for R; the exporter now derives normal table lengths from these records. This confirms the normal rank catalog, not the champion-level learning restrictions. Extra trailing array values must not be exposed as normal ranks.

## Runtime integration requirements

`src/simulation/ashe-spell-values.ts` exposes validated normal-rank queries for Q buffs, W damage/arrow count, E cast/recharge timers and R damage, together with mana/cooldown costs. Champion `spellRanks` are now saved under snapshot version 31. Casts, Q attack timing/damage, W/R damage, E timers, bot resource checks and live HUD descriptions/costs consume owned ranks. Rank zero blocks casting and Q stack generation. Explicit rank previews remain available through the world damage queries.

Pending casts capture their rank as well as damage; Volley therefore retains its starting arrow count through a windup upgrade. Existing E recharge deadlines and their displayed duration remain unchanged by rank edits; the next recharge uses the new rank. These upgrade-timing choices are current simulation policies, not independently verified native timing. Active Q reads the current rank for subsequently released attacks and newly scheduled attack timing. Already released projectiles retain their damage.

- Full-Rift initialization and saves now enforce unlearned startup and the standard point budget. The explicit practice fixture retains four free rank-one spells and zero initial points.
- Learning commands now validate points, maximum rank and conventional champion-level gates; rejected commands do not mutate state. Commands execute while dead/stunned and preserve orders, recall and cast state. Native gate-source extraction remains an evidence gap.
- Verify native upgrade timing for active Q and committed attack windups against the current rank-aware behavior.
- Verify native W cast-start rank/damage capture timing against the current captured-rank behavior.
- Verify native E behavior when learning a rank during a running recharge; current behavior preserves the running interval and changes the next.
- R damage and cooldown now consume owned ranks and flat item AP. Broader AP modifiers remain separate work.
- Upgrade buttons and Ctrl shortcuts now enqueue learning commands; add native button art and presentation polish beyond the current CSS controls.
- Bots now allocate earned points using the exported map-11 default recommendation, filtered through the same learning validator. Full-Rift setup uses unlearned startup; the test fixture alone retains practice grants.

## Verification required

Test first learning, legal and illegal rank boundaries, point conservation, independent champions, pending casts and projectiles during upgrades, E recharge upgrades, unavailable unlearned spells, and saved continuation. Exercise real learning controls and bot allocations in a standard match, not only direct test-state mutation. Rank tables alone do not fulfill this gate.


## Source skill recommendations

The same pinned champion file contains `RecSpellRankUpInfoList` record `{2ce6586c}`. For map 11, both bottom and utility list default priority `[3, 1, 0, 2]` (R, W, Q, E) and early overrides `[1, 0, 2, 1]` (W, Q, E, W). Bottom is the default recommendation. Map 12 differs: its early overrides start Q, W, E, W. These records are retained and verified by the rank exporter.

Recommendations express skill choices, not permission to learn an unavailable rank. Future bot allocation must filter priorities through learning validation and use the map-11 record. The inspected champion/map records did not expose standard champion-level unlock thresholds; no runtime learning validator is added by this audit.

## Allocation behavior and evidence

The current validator uses normal basic-skill gates 1/3/5/7/9 and ultimate gates 6/11/16. The [community ability reference](https://leagueoflegends.fandom.com/wiki/Champion_ability) search index confirms the ultimate gates, but direct full-page retrieval failed. These conventional rules are implemented as simulation policy, not claimed as newly extracted game constants. Champion-specific exceptions are outside this Ashe-only validator. The game-file rank caps remain independently pinned.

Unspent points are persisted as bounded integers under snapshot 31. Successful upgrades transfer exactly one point into one rank, and XP grants one point per level gained. Existing manually configured practice states do not enforce a canonical level-to-total-rank budget; full-Rift saves now enforce total ranks plus unspent points equal champion level, rank-level gates and zero Hawkshot charges before learning. Tests demonstrate an explicitly unlearned champion starting with one point reaches 5/5/5/3 with zero points at level 18. Only explicit fixture initialization retains four learned spells. Bots now spend earned points automatically; human points remain available for manual allocation.

## Bot allocation integration

The resource exporter now also emits `src/content/ashe-skill-recommendation.ts`, selecting the unique map-11 default bottom recommendation after verifying its full pinned record. Bots process available points before recharge and commands, including while dead or stunned. The early override is indexed by allocated ranks; unavailable choices fall through to the validated priority order. Allocation stops when no legal upgrade exists, preserving points. Source recommendation ordering does not independently prove native bot decision timing.

Both-team tests trace an explicitly unlearned bot through every level to 5/5/5/3 with no unused points, while a human with earned points remains unchanged. Additional tests restore a dead bot with accumulated points and verify an XP-earned rank-two Volley actually launches eight 95-damage arrows. Default full-Rift matches now use unlearned initialization. Learning E grants two charges; summoner spells remain available from the start.

## Standard initialization verification

Snapshot 31 distinguishes the new standard startup semantics. Full-Rift state rejects impossible point totals, ranks learned before their level gate, and charges on unlearned E. The production subpath smoke now learns E with real Ctrl+E input before casting it. Browser minimap tests likewise learn E/R before testing trajectory, with XP awarded for the R-level prerequisite. A default-map browser case verifies zero starting ranks, one point, three available basic upgrade controls, unavailable R, the unlearned tooltip and a real learned Hawkshot cast. This establishes spell progression in the current local game, not completion of all match rules or champion-specific exceptions.

## Player upgrade recommendations

The HUD uses the default map-11 `RecSpellRankUpInfo` for each reference champion from the frozen [16.18 character exports](https://raw.communitydragon.org/16.18/game/data/characters/). Each pin below identifies the record and SHA-256 of the entire `<champion>/<champion>.bin.json` export. Ashe reuses the already pinned and generated order above. Duplicate map-11 role rows for Ashe, Lux, and Darius had identical order fields.

| Champion | Record | Export SHA-256 |
|---|---|---|
| Ahri | `{00b31aa1}` | `770a7e5b7bdaf1d1de42b7d33a09912a8e56a3244bb0ab2b5d00d94e8b0013a2` |
| Ashe | `{2ce6586c}` | `d5aecdf76b201b075a8c77c3444abaabab3dc5a5ac0b35dc14aafaefb65d5c5d` |
| Darius | `{0c1ebfe7}` | `eb2af05fa8886f0829d73889b1bcef5131e86b8acccd9396074b446248444bea` |
| Ezreal | `{c0fbbbdc}` | `f0c46401f1b4da8805c8c27576e72b835587b779c67027fe9b3d57ff8f872f07` |
| Garen | `{6c03c94a}` | `c0b9f40064cfde35d2805e37dc3181c5f4a8064dfd4357773c5922b412290bbd` |
| Leona | `{0690f3ca}` | `92eff387fddbd6188cb00cf879a68205b6f7902e386c3ec851038fbc920174dc` |
| Lux | `{8b9dd79e}` | `fbc893b4cfc75060f40427f8024a03e5980d93829971cc0fbccecbedc0689b74` |
| Master Yi | `{c171e9f9}` | `8bbd5b957d668f668ca4f99e1484d7e9e1faa7ffa108f853e6975ef2d22daf06` |
| Morgana | `{5d0aa868}` | `838b56bfd187c82d5807a62b2868b81404de081c0a15b64af7e293718a71fcaf` |
| Vi | `{53bfbe9e}` | `bd0b2987a1a271b3dcbce83787fd3e99f936b57d574e2d04e390c67381cc45ef` |

`src/ui/spell-recommendation.ts` translates indices `0–3` to Q/W/E/R. It uses points already spent to index the opening, then uses the recorded priority if the opening is exhausted or its choice is illegal. Every suggestion must pass the same validator as an ordinary upgrade. Ahri and Morgana's default records omit `mDefaultPriority`, so they only receive a suggestion when an authored early choice is legal. The original lineup and read-only replays do not show suggestions. This HUD policy does not alter bot progression, match state or saves; native defaults, handling of banked or out-of-order points, omitted priority defaults, and visual timing are unmeasured.
