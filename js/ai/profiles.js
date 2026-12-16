// Each range is sampled once per event with the bot's private seeded generator.
// Reaction is the time to notice a play. Gap is the time to make another input,
// including a second spell or a hero ability. Input covers the time between
// choosing a play and finally tapping its position on the arena.
const normal = {
  reaction:[.76,1.24], input:[.14,.24], think:[.25,.4], gap:[1.15,1.95], urgentGap:.8, hesitate:.17,
  horizon:3, defendAt:1, pushAt:8.65, supportAt:5.5, leakAt:9.55, punishAt:6,
  lead:.64, jitter:.48, wrongCard:.065, spellValue:1.35, spellDef:1.14, laneNoise:.32,
  tracksAether:false, towerCover:true, chainDash:false, counterpush:true,
  offensiveSpells:false, search:2,
};
const hard = {
  ...normal, reaction:[.56,.94], input:[.12,.21], think:[.19,.29], gap:[.95,1.56], urgentGap:.79, hesitate:.13,
  horizon:3.6, defendAt:.82, pushAt:8.9, supportAt:5, leakAt:9.45, punishAt:7.3,
  lead:.85, jitter:.25, wrongCard:.028, spellValue:1.32, spellDef:1.12, laneNoise:.16,
  chainDash:true, tracksAether:true, offensiveSpells:true, search:3,
};
const expert = {
  ...hard, reaction:[.44,.83], think:[.17,.27], gap:[.85,1.4], hesitate:.1,
  horizon:3.8, pushAt:9.22, supportAt:5, punishAt:8.2, spellValue:1.39, spellDef:1.23,
  jitter:.12, wrongCard:.012, search:5,
};
const master = {
  ...expert, reaction:[.35,.68], input:[.1,.17], think:[.15,.24], gap:[.76,1.28], hesitate:.08,
  horizon:4, defendAt:.6, pushAt:9.3, supportAt:5, punishAt:8.5,
  spellValue:1.41, spellDef:1.25, laneNoise:.08, lead:1, jitter:0, wrongCard:0, search:7,
};

function profile(data) {
  for (const range of ['reaction','think','gap','input']) Object.freeze(data[range]);
  return Object.freeze(data);
}

export const PROFILES = Object.freeze({
  easy:profile({
    ...normal, reaction:[1.55,2.7], input:[.22,.38], think:[.46,.75], gap:[2.5,3.8], urgentGap:.95, hesitate:.3,
    horizon:2.1, defendAt:1.5, pushAt:9.4, supportAt:6.5, leakAt:9.9,
    lead:.12, jitter:1.75, wrongCard:.35, spellValue:1.45, spellDef:1.2, laneNoise:.72,
    towerCover:false, counterpush:false, search:0,
  }),
  normal:profile(normal),
  hard:profile(hard),
  expert:profile(expert),
  master:profile(master),
  neural:profile({ ...master, reaction:[.36,.71], think:[.16,.28] }),
});

export const DIFFICULTIES = Object.freeze(Object.keys(PROFILES));
