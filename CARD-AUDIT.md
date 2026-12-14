# Crown Clash card audit

The sweep covered all **188 playable forms and four tower troops** in Normal and Chaos, both solo and in local multiplayer. All 3,390 full matches reached a result. **All 13 findings are fixed locally.**

The tests used the local working tree based on `1830071`, including its uncommitted changes, with Node 24.18.0. Expectations come from this project's own rules, descriptions and data.

## Combat fixes

All 16 checks that originally failed for these four issues now pass in Normal and Chaos. The main suite includes 19 new tests in `tests/combat-regressions.test.mjs`.

| Finding | Verified behavior |
| --- | --- |
| 1. Golden Knight | Dash deals 335 damage per enemy, hits up to ten distinct ground targets and leaves the Knight and his allies unharmed. Bots check the actual path before spending elixir. Hard and the profiles based on it save the dash for multiple targets or a tower. |
| 2. Inferno Tower | Hits deal 43, 158 and 847 damage at 0, 2 and 4 seconds of uninterrupted contact. Changing targets, losing range, stun and freeze reset the beam. |
| 3. Damage stages | Mighty Miner reaches 409 at 4 seconds, evolved Inferno Dragon reaches 844 at 19.6 seconds and Little Prince reaches 312 at 2.4 seconds. The tests check each intermediate stage and the cap, measured from the first damaging hit. |
| 4. Chain attacks | Electro Wizard and Hero Electro Wizard hit up to two enemies. Evolved Electro Dragon hits up to twelve by default. Lightning starts on projectile impact, applies damage and stun once per target and preserves launch damage if the caster dies. |

Two additional checks ran locally during verification.

- In 32 scenarios covering eight forms, both teams and both modes, two independent clients received the correct health and peak damage. Beam state and timing matched the simulation. Lightning paths arrived with the expected number of points and valid coordinates.
- All 64 combinations of eight forms, both teams and four Chaos upgrade tiers passed. The existing Conductor modifier in Rare and Legendary sets evolved Electro Dragon to **seven targets at five tiles**, compared with **twelve at four tiles** by default. The fix preserves that modifier. Meltdown also retains its accelerated beam timing.

## Medium-priority fixes

All 15 focused checks for these findings passed, including 13 that previously failed. The main suite includes 15 additional regression tests in `tests/card-regressions.test.mjs`.

| Finding | Verified behavior |
| --- | --- |
| 5. Cannon Cart | The cart blocks deployment as soon as it becomes a building. Both incremental updates and reconnects place troops on the same tiles as the server. |
| 6. Little Prince | Both teams summon the Guardian one tile toward the enemy. The arrival damage follows that position. |
| 7. Mirror | The flying Spirit Empress costs seven elixir to repeat and the ground form costs four. Pending moves, server acknowledgments and reconnects retain the paid form. |
| 8. Evolved Musketeer | Her first three shots use 13-tile range and 391 damage. She then returns to six tiles and 217 damage. Through Line reaches her distant sniper targets in Chaos. |
| 9. Bomber | Rare Skywatch and Legendary let lobbed bombs damage flying enemies. Unmodified Bomber remains ground-only. |
| 10. Rune Giant | Legendary keeps both the 110 HP periodic heal every two seconds and the 130 HP heal on attack. |
| 11. Evolved Mortar | Every shot summons a Goblin. Epic and Legendary also summon a Bat when Storm Relay is ready. The Bat's one-second cooldown does not limit the Goblin. |

An additional 16 local match-service scenarios verified regular and evolved Mirror, both Spirit Empress forms, both teams and both modes. These tests deliberately put the server balance on the opposite side of the form threshold from the client's paid choice.

## Visual fixes

- **12. Hero Wizard** returns to ground height when his 3.5-second flight ends. If he is over the river or a structure, the simulation moves him to a legal landing point. The tests include a frozen Wizard and both multiplayer views.
- **13. Champion effects** follow Barbarian King, Archer Queen, evolved Archer Queen and Boss Bandit while they cast. The King's ring marks the grab area two tiles ahead. The other rings stay centered on the caster. If the caster dies, the ring disappears.

These checks cover both teams in Normal and Chaos using simulation positions and the renderer's ground effect data. The main suite and focused checks were rerun after the visual fixes. The full-match and role totals below come from the preceding medium-priority pass.

## Original findings

All rows record the original symptoms for reference. Line numbers refer to the working tree before the fixes.

| Priority | Card or mechanic | Reproduction and result | Likely cause |
| --- | --- | --- | --- |
| High | 1. Golden Knight | Dash at a single enemy two tiles away. Both the target and Golden Knight lose 335 HP. Damage dealt increases by 670. Reproduced from both sides. | `js/sim/collection-mechanics.js` line 50 uses the last victim's team to pick the next enemy. Keep the caster's team fixed throughout the chain. |
| High | 2. Inferno Tower | Keep a durable target in range for 24 seconds. Every hit deals 43. The configured stages are 43, 158 and 847. | `js/sim/world.js` line 835 routes buildings through an ordinary swing. The tower also needs the stage indexing correction in finding 3. |
| High | 3. Damage stages | Maintain uninterrupted contact for 24 seconds. Mighty Miner peaks at 172 of 409, evolved Inferno Dragon at 422 of 844 and Little Prince at 156 of 312. Base Inferno Dragon reaches its maximum of 422. | `js/sim/world.js` line 1002 matches each time to the multiplier at the same index. `js/data/collection.js` lines 49, 136, 137 and 241 omit the initial zero time. The Little Prince figures refer to the engine's current multipliers. |
| High | 4. Chain attacks | Put two stationary enemies three tiles apart. After eight seconds the second has taken zero damage from evolved Electro Dragon, Electro Wizard or Electro Wizard Hero. Base Electro Dragon damages both. | `js/sim/world.js` lines 888 and 909 return after launching the projectile. The impact handler at line 1588 does not apply the configured chain. |
| Medium | 5. Cannon Cart in multiplayer | Reduce the cart at (4, 5) to 45% HP, wait 0.2 seconds, then preview Knight on that tile. The client chooses (4, 5) while the server moves it to (3, 4). | The transformation changes the entity kind in `js/sim/collection-mechanics.js` line 129. The client reconstructs the original troop kind in `js/game/online-world.js` line 193. |
| Medium | 6. Little Prince | Cast from equivalent starting points. The Guardian appears one tile forward for the bottom team and one tile behind for the top team. The arrival burst moves with it. | `js/sim/collection-mechanics.js` line 49 subtracts one from the world coordinate for both teams. |
| Medium | 7. Mirror and Spirit Empress | Play the six-elixir flying form, then inspect Mirror. It offers the ground form for four. The description promises a repeat for one extra elixir, which would mean seven for the flying form. Confirm whether this exception is intentional. | `js/sim/world.js` lines 65, 157 and 182 keep the card ID without recording the paid form or cost. |
| Medium | 8. Evolved Musketeer | Place a stationary target ten tiles away. After 2.5 seconds she is still walking and has fired no shot. Her configured sniper range is 13 tiles. | `js/data/collection.js` line 227 sets the sniper range. Target acquisition and attack range in `js/sim/world.js` lines 1016 and 1089 use her ordinary six tiles. Confirm the intended range. |
| Medium | 9. Bomber in Chaos | Give base Bomber Rare Skywatch or Legendary. A flying Minion two tiles away takes zero damage after 3.9 seconds. | `js/data/modifiers.js` line 27 enables air targeting, but `js/sim/world.js` line 40 still rejects flying targets for lobbed shots. |
| Medium | 10. Rune Giant in Chaos | Place a wounded ally nearby with no enemy in range. The Rare version restores 110 HP. Legendary restores zero over the same 3.2 seconds. | `js/data/modifiers.js` lines 43 and 45 write to the same healing property. The on-attack effect replaces the periodic heal. |
| Medium | 11. Evolved Mortar in Chaos | Observe the first shot with and without Storm Relay. Unmodified Mortar summons a Goblin. Epic and Legendary summon a Bat and lose the Goblin. | `js/data/modifiers.js` line 41 replaces the spawn effect from `js/data/collection.js` line 233. Confirm whether both summons should coexist. |
| Low | 12. Wizard Hero | Activate flight and wait four seconds. Ground targeting resumes, but the model's vertical coordinate remains 2 instead of 0. | `js/sim/collection-mechanics.js` line 122 restores the flight flag without resetting height. |
| Low | 13. Champion effects | Cast Barbarian King, Archer Queen, evolved Archer Queen or Boss Bandit. Each produces a ground effect with invalid numeric coordinates. No crash was observed. | `js/sim/collection-mechanics.js` line 38 queues a cast by target ID. `js/render/fx.js` line 1166 treats it as a spell with a fixed position. |

## Coverage and results after the fixes

| Check | Result | Scope |
| --- | ---: | --- |
| Main suite | 420 passed | The original 385 tests and 35 new regression tests. |
| Full solo matches | 2,256 completed | 188 forms × two modes × six bot difficulties. Every ability-bearing form was activated. |
| Full local multiplayer matches | 1,134 completed | Both sides played the test card. Each run covered the 188 forms plus the second Spirit Empress form. One Normal run and five Chaos runs covered unmodified, Common, Rare, Epic and Legendary openings. |
| Troop movement | 2,304 passed | 144 forms × two modes × two sides × four drop positions. At least one member of each deployment attacked or damaged an undefended tower within 60 seconds. |
| Spell effects | 104 passed | 26 forms × two modes × two sides. Checked direct damage, summons or cloning against a controlled target. |
| Buildings | 72 passed | 18 forms × two modes × two sides. Checked expiry and applicable damage, spawns and elixir production. |
| Focused checks | 51 passed, 0 failed | All original failures now pass, including expanded checks for landing height, ring position, radius and caster removal. |

The match sweep arranged legal decks, put the test card in hand, supplied elixir and set the Evolution counter to ready. Mirror had Fireball as its previous card. For tier coverage the test substituted a first-round offer, including tiers normally unlocked later. Solo runs rotated opening tiers across difficulties. The tests exercised later choices through the ordinary match rules.

Multiplayer used the local match service, two independent client worlds, compact JSON updates and a forced full refresh. Checks included hands, cycles, the last copied card and its original cost, elixir, unit and building classifications, positions, health, shields, effect counts, crowns and results. The targeted Cannon Cart check compares placement behavior separately. The sweep does not cover every card pairing, live network conditions, pixel output or audible playback.

## Rerun

Run these commands from the project root with Node 24. No live multiplayer or training service is needed.

| Command | Purpose |
| --- | --- |
| `npm test` | Run the existing tests. |
| `node tools/audit-cards.mjs` | Run the complete sweep. Append `solo`, `online` or `roles` to run one part. |
| `node --test tools/audit-mechanics.mjs` | Run the focused checks for the original findings. |
