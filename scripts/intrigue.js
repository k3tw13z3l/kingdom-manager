// scripts/intrigue.js — rules data for the Intrigue tracker (espionage, sabotage, diplomacy)

export const INTRIGUE_CATEGORIES = {
  espionage: { label: "Espionage", icon: "fas fa-user-secret" },
  sabotage:  { label: "Sabotage",  icon: "fas fa-bomb" },
  diplomacy: { label: "Diplomacy", icon: "fas fa-handshake" },
};

/** hint = how the DC is built (the target domain/province's bonuses, plus enemy assets that influence it); agents = who may attempt it; effect = what a success yields (shown as help text) */
export const INTRIGUE_ACTIONS = [
  { key: "minor-secrets", terms: [],  cat: "espionage", label: "Minor secrets (domain/province)", agents: "Spy",
    hint: "DC +0",
    effect: "One of: embassies/treaties/allies (Diplomat) · list 2+spy bonus unknown physical assets · list 2+spy bonus unknown resource assets (Merchant, Diplomat) · minor trade secret +1 treasury (Merchant, Diplomat)" },
  { key: "major-secrets", terms: [{ scope: "auto", stat: "*" }],  cat: "espionage", label: "Major secrets (domain/province)", agents: "Spy",
    hint: "DC + relevant Mi/We/So/Ma domain/province bonus",
    effect: "One of: list 2+spy bonus army units · list 2+spy bonus custom assets / Mebhaighl sources · domain modifiers · trade secret +1d4 treasury" },
  { key: "vital-secrets", terms: [{ scope: "auto", stat: "*" }],  cat: "espionage", label: "Vital secrets (domain/province)", agents: "Spy",
    hint: "As major secrets, with disadvantage",
    effect: "One of: secret ways into fortifications (reduces fortification effectiveness in warfare) · level and magic items of rulers · major trade secret +1d6 treasury" },

  { key: "sap-morale", terms: [{ scope: "province", stat: "military" }],     cat: "sabotage", label: "Sap morale (enemy unit)", agents: "Spy, Assassin",
    hint: "DC + Province Military bonus", effect: "-2 on the unit's morale checks" },
  { key: "desertion", terms: [{ scope: "domain", stat: "military" }],      cat: "sabotage", label: "Desertion (enemy unit)", agents: "Spy, Assassin",
    hint: "DC + Domain Military bonus", effect: "The unit disbands" },
  { key: "switch-side", terms: [{ scope: "domain", stat: "military" }, { scope: "province", stat: "wealth" }],    cat: "sabotage", label: "Switch side (enemy unit)", agents: "Spy, Assassin",
    hint: "DC + Domain Military bonus + Province Wealth bonus", effect: "The unit switches sides" },
  { key: "foment-unrest", terms: [{ scope: "province", stat: "military" }],  cat: "sabotage", label: "Foment unrest", agents: "Spy, Diplomat",
    hint: "DC + Province Military bonus", effect: "Cause a Military (Disorder) or (Uprising) obstacle, 1d4" },
  { key: "crime-spree", terms: [{ scope: "province", stat: "wealth" }],    cat: "sabotage", label: "Organise crime spree", agents: "Spy (Magistrate / Merchant)",
    hint: "DC + Province Wealth bonus", effect: "Cause a Social (Corruption) obstacle 1d4 (Magistrate) or Wealth (Poverty) obstacle 1d4 (Merchant)" },
  { key: "rumour", terms: [{ scope: "province", stat: "social" }],         cat: "sabotage", label: "Spread rumour or scandal", agents: "Spy, Diplomat",
    hint: "DC + Province Social bonus", effect: "Cause a Social (Despair) obstacle 1d4" },
  { key: "sabotage-bldg", terms: [],  cat: "sabotage", label: "Sabotage building", agents: "Spy",
    hint: "DC +2/level of building (destroy: DC +4 +2/level)", effect: "Cause an Upkeep obstacle on the building 1d4, or destroy a physical asset" },
  { key: "end-of-world", terms: [{ scope: "province", stat: "magic" }],   cat: "sabotage", label: "Preach end of the world", agents: "Prophet (Sage)",
    hint: "DC + Province Magic bonus", effect: "Cause a Magic (Despair) obstacle 1d4, or Magic (Ignorance) 1d4 (Sage)" },

  { key: "influence", terms: [],      cat: "diplomacy", label: "Influence (relationship)", agents: "Diplomat",
    hint: "Base domain DC",
    effect: "Crit success: relation +2 · Success: +1 · Failure: unchanged · Crit failure: -1" },
  { key: "trade-deal", terms: [],     cat: "diplomacy", label: "Broker a trade deal", agents: "Diplomat, Merchant",
    hint: "Base domain DC",
    effect: "Crit success: +1d4+1 treasury · Success: +2 · Failure: nothing · Crit failure: -1d4 (might cause atrocity)" },
];

export const INTRIGUE_OUTCOMES = {
  critSuccess: { label: "Critical success", short: "CS", cls: "km-int-cs" },
  success:     { label: "Success",          short: "S",  cls: "km-int-s"  },
  failure:     { label: "Failure",          short: "F",  cls: "km-int-f"  },
  critFailure: { label: "Critical failure", short: "CF", cls: "km-int-cf" },
};

export const RELATION_LEVELS = ["Hostile", "Unfriendly", "Indifferent", "Friendly", "Helpful"];

export function intrigueAction(key) {
  return INTRIGUE_ACTIONS.find(a => a.key === key);
}

const STAT_NAMES = { military: "Military", wealth: "Wealth", social: "Social", magic: "Magic" };

function atrocityPenalty(actor) {
  const a = actor.system.atrocity ?? 0;
  return a > 0 ? 2 + Math.floor(a / 4) : 0;
}

/** Province bonus: floor((province stat + its active assets' stat) / 5); magic = remaining magic potential. */
function provinceBonus(prov, stat) {
  if (stat === "magic") return Math.floor((prov.magicRemaining ?? 0) / 5);
  let total = prov.stats?.[stat] ?? 0;
  for (const a of prov.assets ?? []) total += a.system.stats?.[stat] ?? 0;
  return Math.floor(Math.max(0, total) / 5);
}

/**
 * DC against another kingdom (or one of its provinces).
 * Base 12 + Social bonus (province's if one is chosen, else domain's) − atrocity penalty,
 * plus the action's stat terms. `stat` is the player's choice for actions with a "relevant" stat.
 * Returns { total, parts: [[label, value], ...] }.
 */
export function computeIntrigueDC(actionKey, actor, provinceId, stat) {
  const action = intrigueAction(actionKey);
  const state  = actor.system.computeState(actor.items.contents);
  const prov   = provinceId ? state.provinces.find(p => p.id === provinceId) : null;
  const bonus  = (scope, st) => (scope === "province" && prov) ? provinceBonus(prov, st) : state.buildBonus[st] ?? 0;
  const where  = prov ? prov.name : "domain";

  const parts = [["Base", 12], [`${where} Social`, bonus(prov ? "province" : "domain", "social")]];
  const pen = atrocityPenalty(actor);
  if (pen) parts.push(["Atrocity", -pen]);

  for (const t of action?.terms ?? []) {
    const st    = t.stat === "*" ? stat : t.stat;
    const scope = t.scope === "auto" ? (prov ? "province" : "domain") : t.scope;
    if (scope === "province" && !prov) { parts.push([`${STAT_NAMES[st]} (select a province)`, 0]); continue; }
    parts.push([`${scope === "province" ? prov.name : "domain"} ${STAT_NAMES[st]}`, bonus(scope, st)]);
  }
  return { total: parts.reduce((n, [, v]) => n + v, 0), parts };
}

/** Kingdom actors other than `self` that this user may look at. */
export function intrigueTargets(self) {
  return game.actors.filter(a => a.type === "kingdom-manager.kingdom" && a.id !== self.id
    && (game.user.isGM || a.testUserPermission(game.user, "LIMITED")));
}

/** Provinces of a kingdom actor, for the target picker. */
export function kingdomProvinces(actor) {
  return actor.items.filter(i => i.system.assetType === "province" && i.system.terrainType !== "realm").map(i => ({ id: i.id, name: i.name }));
}
