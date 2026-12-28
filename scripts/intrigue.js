// scripts/intrigue.js — rules data for the Intrigue tracker (espionage, sabotage, diplomacy)

export const INTRIGUE_CATEGORIES = {
  espionage: { label: "Espionage", icon: "fas fa-user-secret" },
  sabotage:  { label: "Sabotage",  icon: "fas fa-bomb" },
  diplomacy: { label: "Diplomacy", icon: "fas fa-handshake" },
};

/** hint = how the DC is built (the target domain/province's bonuses, plus enemy assets that influence it); agents = who may attempt it; effect = what a success yields (shown as help text) */
export const INTRIGUE_ACTIONS = [
  { key: "minor-secrets",  cat: "espionage", label: "Minor secrets (domain/province)", agents: "Spy",
    hint: "DC +0",
    effect: "One of: embassies/treaties/allies (Diplomat) · list 2+spy bonus unknown physical assets · list 2+spy bonus unknown resource assets (Merchant, Diplomat) · minor trade secret +1 treasury (Merchant, Diplomat)" },
  { key: "major-secrets",  cat: "espionage", label: "Major secrets (domain/province)", agents: "Spy",
    hint: "DC + relevant Mi/We/So/Ma domain/province bonus",
    effect: "One of: list 2+spy bonus army units · list 2+spy bonus custom assets / Mebhaighl sources · domain modifiers · trade secret +1d4 treasury" },
  { key: "vital-secrets",  cat: "espionage", label: "Vital secrets (domain/province)", agents: "Spy",
    hint: "As major secrets, with disadvantage",
    effect: "One of: secret ways into fortifications (reduces fortification effectiveness in warfare) · level and magic items of rulers · major trade secret +1d6 treasury" },

  { key: "sap-morale",     cat: "sabotage", label: "Sap morale (enemy unit)", agents: "Spy, Assassin",
    hint: "DC + Province Military bonus", effect: "-2 on the unit's morale checks" },
  { key: "desertion",      cat: "sabotage", label: "Desertion (enemy unit)", agents: "Spy, Assassin",
    hint: "DC + Domain Military bonus", effect: "The unit disbands" },
  { key: "switch-side",    cat: "sabotage", label: "Switch side (enemy unit)", agents: "Spy, Assassin",
    hint: "DC + Domain Military bonus + Province Wealth bonus", effect: "The unit switches sides" },
  { key: "foment-unrest",  cat: "sabotage", label: "Foment unrest", agents: "Spy, Diplomat",
    hint: "DC + Province Military bonus", effect: "Cause a Military (Disorder) or (Uprising) obstacle, 1d4" },
  { key: "crime-spree",    cat: "sabotage", label: "Organise crime spree", agents: "Spy (Magistrate / Merchant)",
    hint: "DC + Province Wealth bonus", effect: "Cause a Social (Corruption) obstacle 1d4 (Magistrate) or Wealth (Poverty) obstacle 1d4 (Merchant)" },
  { key: "rumour",         cat: "sabotage", label: "Spread rumour or scandal", agents: "Spy, Diplomat",
    hint: "DC + Province Social bonus", effect: "Cause a Social (Despair) obstacle 1d4" },
  { key: "sabotage-bldg",  cat: "sabotage", label: "Sabotage building", agents: "Spy",
    hint: "DC +2/level of building (destroy: DC +4 +2/level)", effect: "Cause an Upkeep obstacle on the building 1d4, or destroy a physical asset" },
  { key: "end-of-world",   cat: "sabotage", label: "Preach end of the world", agents: "Prophet (Sage)",
    hint: "DC + Province Magic bonus", effect: "Cause a Magic (Despair) obstacle 1d4, or Magic (Ignorance) 1d4 (Sage)" },

  { key: "influence",      cat: "diplomacy", label: "Influence (relationship)", agents: "Diplomat",
    hint: "Base domain DC",
    effect: "Crit success: relation +2 · Success: +1 · Failure: unchanged · Crit failure: -1" },
  { key: "trade-deal",     cat: "diplomacy", label: "Broker a trade deal", agents: "Diplomat, Merchant",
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
