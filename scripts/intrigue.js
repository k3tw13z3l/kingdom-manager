// scripts/intrigue.js — rules data for the Intrigue tracker (espionage, sabotage, diplomacy)

export const INTRIGUE_CATEGORIES = {
  espionage: { label: "Espionage", icon: "fas fa-user-secret" },
  sabotage:  { label: "Sabotage",  icon: "fas fa-bomb" },
  diplomacy: { label: "Diplomacy", icon: "fas fa-handshake" },
};

/** hint = how the DC is built (the target domain/province's bonuses, plus enemy assets that influence it); agents = who may attempt it; effect = what a success yields (shown as help text) */
export const INTRIGUE_ACTIONS = [
  { key: "minor-secrets", agentTypes: ["spy", "diplomat", "merchant"], terms: [],  cat: "espionage", label: "Minor secrets (domain/province)", agents: "Spy",
    hint: "DC +0",
    effect: "One of: embassies/treaties/allies (Diplomat) · list 2+spy bonus unknown physical assets · list 2+spy bonus unknown resource assets (Merchant, Diplomat) · minor trade secret +1 treasury (Merchant, Diplomat)" },
  { key: "rescout",        cat: "espionage", agentTypes: ["spy"], terms: [], label: "Rescout (refresh known intel)", agents: "Spy",
    hint: "DC +0",
    effect: "Success refreshes up to 2+spy bonus of the items you already know about in the target (oldest first)" },
  { key: "major-secrets", agentTypes: ["spy"], terms: [{ scope: "auto", stat: "*" }],  cat: "espionage", label: "Major secrets (domain/province)", agents: "Spy",
    hint: "DC + relevant Mi/We/So/Ma domain/province bonus",
    effect: "One of: list 2+spy bonus army units · list 2+spy bonus custom assets / Mebhaighl sources · domain modifiers · trade secret +1d4 treasury" },
  { key: "vital-secrets", agentTypes: ["spy"], terms: [{ scope: "auto", stat: "*" }],  cat: "espionage", label: "Vital secrets (domain/province)", agents: "Spy",
    hint: "As major secrets, with disadvantage",
    effect: "One of: secret ways into fortifications (reduces fortification effectiveness in warfare) · level and magic items of rulers · major trade secret +1d6 treasury" },

  { key: "sap-morale", agentTypes: ["spy"], terms: [{ scope: "province", stat: "military" }],     cat: "sabotage", label: "Sap morale (enemy unit)", agents: "Spy, Assassin",
    hint: "DC + Province Military bonus", effect: "-2 on the unit's morale checks" },
  { key: "desertion", agentTypes: ["spy"], terms: [{ scope: "domain", stat: "military" }],      cat: "sabotage", label: "Desertion (enemy unit)", agents: "Spy, Assassin",
    hint: "DC + Domain Military bonus", effect: "The unit disbands" },
  { key: "switch-side", agentTypes: ["spy"], terms: [{ scope: "domain", stat: "military" }, { scope: "province", stat: "wealth" }],    cat: "sabotage", label: "Switch side (enemy unit)", agents: "Spy, Assassin",
    hint: "DC + Domain Military bonus + Province Wealth bonus", effect: "The unit switches sides" },
  { key: "foment-unrest", agentTypes: ["spy", "diplomat"], terms: [{ scope: "province", stat: "military" }],  cat: "sabotage", label: "Foment unrest", agents: "Spy, Diplomat",
    hint: "DC + Province Military bonus", effect: "Cause a Military (Disorder) or (Uprising) obstacle, 1d4" },
  { key: "crime-spree", agentTypes: ["spy", "merchant"], terms: [{ scope: "province", stat: "wealth" }],    cat: "sabotage", label: "Organise crime spree", agents: "Spy (Magistrate / Merchant)",
    hint: "DC + Province Wealth bonus", effect: "Cause a Social (Corruption) obstacle 1d4 (Magistrate) or Wealth (Poverty) obstacle 1d4 (Merchant)" },
  { key: "rumour", agentTypes: ["spy", "diplomat"], terms: [{ scope: "province", stat: "social" }],         cat: "sabotage", label: "Spread rumour or scandal", agents: "Spy, Diplomat",
    hint: "DC + Province Social bonus", effect: "Cause a Social (Despair) obstacle 1d4" },
  { key: "sabotage-bldg", agentTypes: ["spy"], terms: [],  cat: "sabotage", label: "Sabotage building", agents: "Spy",
    hint: "DC +2/level of building (destroy: DC +4 +2/level)", effect: "Cause an Upkeep obstacle on the building 1d4, or destroy a physical asset" },
  { key: "end-of-world", agentTypes: ["prophet"], terms: [{ scope: "province", stat: "magic" }],   cat: "sabotage", label: "Preach end of the world", agents: "Prophet (Sage)",
    hint: "DC + Province Magic bonus", effect: "Cause a Magic (Despair) obstacle 1d4, or Magic (Ignorance) 1d4 (Sage)" },

  { key: "influence", agentTypes: ["diplomat"], terms: [],      cat: "diplomacy", label: "Influence (relationship)", agents: "Diplomat",
    hint: "Base domain DC",
    effect: "Crit success: relation +2 · Success: +1 · Failure: unchanged · Crit failure: -1" },
  { key: "trade-deal", agentTypes: ["diplomat", "merchant"], terms: [],     cat: "diplomacy", label: "Broker a trade deal", agents: "Diplomat, Merchant",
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
 * If the target has a unit of the same type as the acting agent (a counter-agent), the best such unit's
 * feature bonus is added; for a province target only units stationed in that province count.
 * Returns { total, parts: [[label, value], ...] }.
 */
export function computeIntrigueDC(actionKey, actor, provinceId, stat, agentType = null) {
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
  if (agentType) {
    const provName = prov?.name?.trim().toLowerCase();
    const counters = actor.items.filter(i => {
      const d = i.system;
      if (d.assetType !== "unit" || !d.buildState?.active || d.unitType !== agentType) return false;
      if (!prov) return true;
      return d.provinceId === prov.id || (d.location ?? "").trim().toLowerCase() === provName;
    });
    const best = counters.reduce((b, u) => (!b || (u.system.unitFeatureBonus ?? 0) > (b.system.unitFeatureBonus ?? 0)) ? u : b, null);
    if (best) parts.push([`${best.name} (counter-${agentType})`, best.system.unitFeatureBonus ?? 0]);
  }
  return { total: parts.reduce((n, [, v]) => n + v, 0), parts };
}

/** Kingdom actors other than `self` that a player may target: exactly Limited access (GMs see all). */
export function intrigueTargets(self) {
  return game.actors.filter(a => a.type === "kingdom-manager.kingdom" && a.id !== self.id
    && (game.user.isGM || a.getUserLevel(game.user) === CONST.DOCUMENT_OWNERSHIP_LEVELS.LIMITED));
}

/** Provinces of a kingdom actor, for the target picker. */
export function kingdomProvinces(actor) {
  return actor.items.filter(i => i.system.assetType === "province" && i.system.terrainType !== "realm").map(i => ({ id: i.id, name: i.name }));
}

/**
 * Units of `actor` that may perform an operation: an active unit of a fitting type, not blocked by an
 * obstacle, not already committed to an unresolved operation, and (when the target is another kingdom)
 * located in the target province — or anywhere in the target domain for whole-domain operations.
 * A unit's location is the free text on the unit ("Region or territory").
 */
export function eligibleAgents(actor, actionKey, targetActor, provinceId) {
  const action  = intrigueAction(actionKey);
  if (!action) return [];
  const blocked = actor.system._collectBlockedIds(actor.items.contents);
  const busy    = new Set((actor.system.intrigue?.ops ?? []).filter(o => !o.outcome && o.agentId).map(o => o.agentId));
  let places = null;
  if (targetActor) {
    const provs = kingdomProvincesAll(targetActor);
    const prov  = provinceId ? targetActor.items.get(provinceId) : null;
    places = new Set((prov ? [prov.name] : [targetActor.name, ...provs.map(p => p.name)]).map(n => n.trim().toLowerCase()));
  }
  return actor.items.filter(i => {
    const d = i.system;
    if (d.assetType !== "unit" || !d.buildState?.active) return false;
    if (!action.agentTypes.includes(d.unitType)) return false;
    if (blocked.has(i.id) || busy.has(i.id)) return false;
    if (places && !places.has((d.location ?? "").trim().toLowerCase())) return false;
    return true;
  }).map(i => ({ id: i.id, name: i.name, type: i.system.unitType, location: i.system.location ?? "" }));
}

function kingdomProvincesAll(actor) {
  return actor.items.filter(i => i.system.assetType === "province");
}

/** What a successful espionage operation can uncover (one pick per success). */
export const SECRET_KINDS = {
  "minor-secrets": ["Embassies, treaties & allies", "Unknown physical assets", "Unknown resource assets", "Minor trade secret"],
  "major-secrets": ["Army units", "Custom assets / Mebhaighl sources", "Domain modifiers", "Trade secret"],
  "vital-secrets": ["Secret ways into fortifications", "Ruler level & magic items", "Major trade secret"],
};

/** Secret kinds that reveal random, not-yet-known items of the target instead of free text. */
export const PICK_KINDS = {
  "Unknown physical assets": { assetType: "asset" },
  "Unknown resource assets": { assetType: "resource" },
  "Army units":              { assetType: "unit", unitTypes: ["army", "garrison"] },
};

const STAT_ORDER = ["military", "wealth", "social", "magic"];

/** What an observer learns about one of the target's items — a frozen copy, not a live link. */
export function snapshotItem(item, target) {
  const d = item.system;
  const nz = o => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v));
  const snap = { assetType: d.assetType, stats: nz(d.stats), upkeep: nz(d.upkeep) };
  if (d.assetType === "unit") snap.unitType = d.unitType;
  if (d.devCost) snap.devCost = d.devCost;
  const prov = target.items.get(d.provinceId);
  if (prov) snap.province = prov.name;
  return snap;
}

export function snapshotSummary(snap = {}) {
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const pill = (o, sign) => STAT_ORDER.filter(k => o?.[k]).map(k => `${cap(k)} ${sign === "-" ? "−" : (o[k] > 0 ? "+" : "−")}${Math.abs(o[k])}`);
  const bits = [cap(snap.unitType ?? snap.assetType ?? "")];
  if (snap.province) bits.push(snap.province);
  const stats = pill(snap.stats), upk = pill(snap.upkeep, "-");
  if (stats.length) bits.push(stats.join(", "));
  if (upk.length) bits.push(`upkeep ${upk.join(", ")}`);
  if (snap.destroyed) bits.push("no longer exists");
  return bits.filter(Boolean).join(" · ");
}

/**
 * GM-side: reveal intel from `target` to `source`. Runs on the GM's client so the picker never sees the
 * candidates. mode "discover": count random not-yet-known items of `kind`; mode "rescout": refresh the
 * count oldest known entries (updates snapshot in place; a vanished item is marked as gone).
 */
export async function revealIntel({ sourceId, targetId, mode, kind = "", count = 2, provinceId = "", turn = 0, userId = null }) {
  const source = game.actors.get(sourceId), target = game.actors.get(targetId);
  if (!source || !target) return;
  const secrets = foundry.utils.deepClone(source.system.intrigue?.secrets ?? []);
  const known = secrets.filter(x => x.targetActor === targetId && x.itemId);
  let added = 0, updated = 0;

  if (mode === "discover") {
    const rule = PICK_KINDS[kind];
    if (!rule) return;
    const knownIds = new Set(known.map(x => x.itemId));
    const pool = target.items.filter(i => {
      const d = i.system;
      if (d.assetType !== rule.assetType || knownIds.has(i.id)) return false;
      if (rule.unitTypes && !rule.unitTypes.includes(d.unitType)) return false;
      if (rule.assetType !== "resource" && !d.buildState?.active) return false;
      return !provinceId || d.provinceId === provinceId;
    });
    for (let i = pool.length - 1; i > 0; i--) {            // Fisher–Yates shuffle
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    for (const item of pool.slice(0, count)) {
      secrets.push({ id: foundry.utils.randomID(), targetActor: targetId, targetProvince: item.system.provinceId ?? "",
        kind, text: "", itemId: item.id, name: item.name, snapshot: snapshotItem(item, target), learnedAt: turn });
      added++;
    }
  } else if (mode === "rescout") {
    const scope = known.filter(x => !provinceId || x.targetProvince === provinceId)
      .sort((a, b) => (a.learnedAt ?? 0) - (b.learnedAt ?? 0)).slice(0, count);
    for (const entry of scope) {
      const live = target.items.get(entry.itemId);
      if (live) { entry.name = live.name; entry.snapshot = snapshotItem(live, target); }
      else entry.snapshot = { ...entry.snapshot, destroyed: true };
      entry.learnedAt = turn;
      updated++;
    }
  }

  if (added || updated) await source.update({ "system.intrigue.secrets": secrets });
  const text = mode === "discover"
    ? (added ? `Your agents uncovered ${added} ${kind.toLowerCase().replace("unknown ", "")} of ${target.name}.` : `Nothing new to uncover in ${target.name}.`)
    : (updated ? `Rescouted ${updated} known item${updated > 1 ? "s" : ""} of ${target.name}.` : `Nothing known of ${target.name} to rescout yet.`);
  if (userId) {
    if (userId === game.userId) ui.notifications.info(text);
    else game.socket.emit("module.kingdom-manager", { action: "intelResult", userId, text });
  }
  return { added, updated };
}
