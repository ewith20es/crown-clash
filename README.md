# Crown Clash

Crown Clash is a real-time card battle for two players. Use an eight-card deck to defend your towers and attack your opponent across two lanes.

## Play locally

Use a browser with WebGL 2 and a current version of Node.js. No package installation is required. On Windows, double-click **Play Crown Clash.cmd** and keep its console open. On any platform, run `npm start` from the project folder and open [the game](http://127.0.0.1:5173/).

Tap your player badge to change your name. **Settings** controls graphics quality, sound, music and learning. Low quality reduces scenery detail and disables shadows. The game follows the device's reduced motion preference.

## How to win

Destroy the enemy **King Tower** to win immediately with three crowns. Each **Princess Tower** you destroy earns one crown and lets you deploy troops farther up that lane.

- **After three minutes**, the player with more crowns wins.
- **If crowns are tied**, the match goes into one minute of sudden death. The first player to take the lead wins.
- **If overtime runs out**, compare each player's weakest surviving tower. The player whose tower has more health wins. Equal health means a draw.

## Build your deck

Open **Edit deck** and choose eight cards. Drag a card from the collection into a highlighted slot. On a touchscreen, hold the card first. Drag two deck cards over each other to swap them. Choose your tower troop separately.

The first three slots normally give cards special forms.

| Slot | Effect |
| --- | --- |
| 1 — Evolution | Play the card normally until its hand badge counts down. The next play uses its evolved form. |
| 2 — Hero or Champion | Deploy the unit to reveal its ability button above your hand. |
| 3 — Wild | Equip an eligible special form. Use **Evo / Hero** if the card has both. |

Choosing **Evo** for Archer Queen in slot 3 makes slot 1 regular and slot 2 Wild. Choose **Base** to restore the usual layout.

## Play cards

You start with **5 elixir** and can hold up to **10**. Elixir refills automatically, faster in the final minute and overtime. Each card shows how much it costs.

1. Tap one of the four cards in your hand or press **1–4** to select it.
2. Tap a valid tile to play the card, or drag it directly into place. The outline marks the tile, and the preview shows where each unit will appear. Tap a selected card again or press **Esc** to cancel.
3. Watch the next card cycle into your hand. Troops move and attack automatically, buildings stay where you place them, and spells affect the area you target.

## Choose a mode

**Normal Mode** uses your deck as built. **Chaos Mode** adds temporary upgrades throughout the match.

In Chaos, battle pauses for up to seven seconds at each time below. Choose one of two upgrades. If time runs out, you get the left option. The percentages show the chance of each rarity for each offer.

| Time remaining | Common | Rare | Epic |
| --- | ---: | ---: | ---: |
| 2:56 | 90% | 10% | 0% |
| 2:11 | 20% | 80% | 0% |
| 1:26 | 0% | 50% | 50% |
| 0:26 | 0% | 20% | 80% |
| 0:56 in overtime | 0% | 0% | 100% |

An upgrade applies to every future play of that card for the rest of the match, including evolved plays. Both offers can feature the same card with different effects. Once you pick a card, it leaves the pool. At the fourth choice, your first pick also becomes **Legendary** and gains all three effects.

Open **Chaos modifiers** in a card's details to preview its effects. Tap the small portraits during battle to review active upgrades.

## Choose an opponent

For solo play, choose **Easy**, **Normal**, **Hard**, **Expert**, **Master**, or **Neural** under **Bot**, then press **Battle**. All difficulties use the same card costs, tower stats, and elixir regeneration.

The rival notices each deployment after a variable delay, then aims and commits. Moving a target after the rival has chosen a spell can make it miss. Cards and abilities share a delay between inputs. Higher difficulties track cards you have shown, estimate your elixir from spending, test defensive placements and turn surviving defenders into a counterattack. Neural uses those same timing rules.

For **Multiplayer**, choose a mode and use one of these options.

- **Play** beside a player's name starts a battle with that player.
- **Find a match** queues you for an opponent in your chosen mode.
- **Create room** gives you a six-character code. Your friend enters it under **Join a friend** to play your chosen mode.

Each player uses their own deck and tower troop and sees their towers at the bottom. If you disconnect, keep the tab open to reconnect. After 45 seconds offline, you forfeit.

## Development

Run `npm test` to check combat, rival timing, networking, rendering logic and game rules. The tests use Node.js's built-in test runner.

Use `node tools/duel.mjs master hard 22 47000` to run 22 paired matches with a fixed starting seed. Each pair uses equal decks and swaps seats. The fifth argument can point to a compatible checkout containing a previous rival policy, or be `-` to use the current one. The optional sixth argument selects `normal` or `chaos`. Both policies play on the same simulation. Results depend on the decks, opponents and seeds.

The [Highlands artwork](assets/highlands/ART.md) is bundled with the game. The terrain, bridge, towers, river and combat effects are rendered in 3D. Font licenses for [Lilita One](assets/vendor/fonts/lilita-one-LICENSE.txt) and [Nunito Sans](assets/vendor/fonts/nunito-sans-LICENSE.txt) are included with the fonts.
