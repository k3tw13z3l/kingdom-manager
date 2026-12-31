// scripts/intrigue.js — rules data for the Intrigue tracker (espionage, sabotage, diplomacy)

export const INTRIGUE_CATEGORIES = {
  espionage: { label: "Espionage", icon: "fas fa-user-secret" },
  sabotage:  { label: "Sabotage",  icon: "fas fa-bomb" },
  diplomacy: { label: "Diplomacy", icon: "fas fa-handshake" },
};

/** Shown with the DC hint of the secrets operations (how the unit terms are counted). */
const SECRET_DC_NOTE = "Garrison units = all its garrison units plus its army units housed in a building's unit slots. Whole domain: +1 per unit; a province: each unit there adds its Bonus (at least 1).";

/** scope: "domain" = whole domain only, "province" = a province is required, "either" = player chooses.
 *  hint = how the DC is built (the target domain/province's bonuses, plus enemy assets that influence it); agents = who may attempt it; effect = what a success yields (shown as help text) */
export const INTRIGUE_ACTIONS = [
  { key: "minor-secrets", scope: "either", agentTypes: ["spy", "diplomat", "merchant"], defaultStat: "none", noStat: true, terms: [],  cat: "espionage", label: "Minor secrets (domain/province)", agents: "Spy",
    hint: "DC 12 + domain Social + garrison units + counter-agent units − atrocity", dcNote: SECRET_DC_NOTE,
    effect: "One of (random): embassies/treaties/allies (Diplomat) · list 2+spy bonus unknown items: physical assets, resource assets (Merchant, Diplomat), army units, agents, Mebhaighl sources · minor trade secret +1 treasury (Merchant, Diplomat) · nothing discovered (can come up more than once). An item is only eligible when its Secrecy is Minor." },
  { key: "rescout", scope: "either",        cat: "espionage", agentTypes: ["spy"], defaultStat: "none", noStat: true, terms: [], label: "Rescout (refresh known intel)", agents: "Spy",
    hint: "DC +0",
    effect: "Success refreshes up to 2+spy bonus of the items you already know about in the target (oldest first)" },
  { key: "major-secrets", scope: "either", agentTypes: ["spy"], defaultStat: "none", noStat: true, terms: [],  cat: "espionage", label: "Major secrets (domain/province)", agents: "Spy",
    hint: "DC 14 + domain Social + garrison units + counter-agent units − atrocity", dcNote: SECRET_DC_NOTE,
    effect: "One of (random): list 2+spy bonus unknown items: army units, physical assets, resource assets, agents, Mebhaighl sources · list 2+spy bonus custom assets / Mebhaighl sources · domain modifiers · major trade secret +1d4 treasury · a minor secret (rolled on the minor list). An item is only eligible when its Secrecy is Major." },
  { key: "vital-secrets", scope: "either", agentTypes: ["spy"], defaultStat: "none", noStat: true, terms: [],  cat: "espionage", label: "Vital secrets (domain/province)", agents: "Spy",
    hint: "DC 14 + domain Social + garrison units + counter-agent units − atrocity", dcNote: `${SECRET_DC_NOTE} Rolled with disadvantage.`,
    effect: "One of (random): secret ways into fortifications (reduces fortification effectiveness in warfare) · level and magic items of rulers · list 2+spy bonus unknown items: physical assets, resource assets, army units, agents, Mebhaighl sources · vital trade secret +2+1d4 treasury · a major secret (rolled on the major list). An item is only eligible when its Secrecy is Vital." },

  { key: "sap-morale", scope: "province", agentTypes: ["spy", "diplomat"], defaultStat: "military", terms: [],     cat: "sabotage", label: "Sap morale (enemy unit)", agents: "Spy, Diplomat",
    hint: "DC + Province Military bonus", effect: "-2 on the unit's morale checks" },
  { key: "desertion", scope: "domain", agentTypes: ["spy", "diplomat"], defaultStat: "military", terms: [],      cat: "sabotage", label: "Desertion (enemy unit)", agents: "Spy, Diplomat",
    hint: "DC + Domain Military bonus", effect: "The unit disbands" },
  { key: "switch-side", scope: "domain", agentTypes: ["spy", "diplomat"], defaultStat: "military", terms: [{ scope: "domain", stat: "wealth" }],    cat: "sabotage", label: "Switch side (enemy unit)", agents: "Spy, Diplomat",
    hint: "DC + Domain Military bonus + Domain Wealth bonus", effect: "The unit switches sides" },
  { key: "foment-unrest", scope: "province", agentTypes: ["spy", "diplomat"], defaultStat: "military", terms: [],  cat: "sabotage", label: "Foment unrest", agents: "Spy, Diplomat",
    hint: "DC + Province Military bonus", effect: "Cause a Military (Disorder) or (Uprising) obstacle, 1d4" },
  { key: "crime-spree", scope: "province", agentTypes: ["spy", "magistrate", "merchant"], defaultStat: "wealth", terms: [],    cat: "sabotage", label: "Organise crime spree", agents: "Spy, Magistrate, Merchant",
    hint: "DC + Province Wealth bonus", effect: "Magistrate: Social (Corruption) obstacle 1d4 · Merchant: Wealth (Poverty) obstacle 1d4 · Spy: either" },
  { key: "rumour", scope: "province", agentTypes: ["spy", "diplomat"], defaultStat: "social", terms: [],         cat: "sabotage", label: "Spread rumour or scandal", agents: "Spy, Diplomat",
    hint: "DC + Province Social bonus", effect: "Cause a Social (Despair) obstacle 1d4" },
  { key: "sabotage-bldg", scope: "province", agentTypes: ["spy"], defaultStat: "none", terms: [],  cat: "sabotage", label: "Sabotage building", agents: "Spy",
    hint: "DC 12 + the building's contribution, upkeep and level (destroy: +4)", effect: "Cause an Upkeep obstacle on the building 1d4, or destroy a physical asset" },
  { key: "end-of-world", scope: "province", agentTypes: ["prophet", "sage"], defaultStat: "magic", terms: [],   cat: "sabotage", label: "Preach end of the world", agents: "Prophet, Sage",
    hint: "DC + Province Magic bonus", effect: "Prophet: cause a Social (Despair) obstacle 1d4 · Sage: cause a Magic (Ignorance) obstacle 1d4" },

  { key: "influence", scope: "domain", agentTypes: ["diplomat"], defaultStat: "none", terms: [],      cat: "diplomacy", label: "Influence (relationship)", agents: "Diplomat",
    hint: "Base domain DC",
    effect: "Crit success: relation +2 · Success: +1 · Failure: unchanged · Crit failure: -1" },
  { key: "trade-deal", scope: "domain", agentTypes: ["diplomat", "merchant"], defaultStat: "none", terms: [],     cat: "diplomacy", label: "Broker a trade deal", agents: "Diplomat, Merchant",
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

const ACTION_BY_KEY = new Map(INTRIGUE_ACTIONS.map(a => [a.key, a]));
export function intrigueAction(key) {
  return ACTION_BY_KEY.get(key);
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
 * The secrets operations (minor/major/vital) use `SECRET_BASE_DC` and the unit rules below instead; they have no stat term.
 * Returns { total, parts: [[label, value], ...] }.
 */
/** Sum of the absolute values of a stats/upkeep object (null entries count as 0). */
const sumAbs = o => Object.values(o ?? {}).reduce((n, v) => n + Math.abs(Number(v) || 0), 0);

/** Base DC of the secrets operations. They have no stat choice: base + domain Social + garrison and counter-agent units − atrocity. */
export const SECRET_BASE_DC = { "minor-secrets": 12, "major-secrets": 14, "vital-secrets": 14 };

/**
 * The fighting unit types: they count as the target's garrison (garrison units always, army units once housed in a
 * building), and they are the "enemy units" the unit operations aim at. Keep in step with GARRISON_UNIT_TYPES
 * in models/AssetItem.js (this file has no imports, so its tests load without Foundry).
 */
const FIGHTING_UNITS = ["army", "garrison"];

/** A unit's own whereabouts: stationed in the province, or located by its name (the free-text location). */
const stationedIn = (d, prov) => d.provinceId === prov.id || (d.location ?? "").trim().toLowerCase() === prov.name?.trim().toLowerCase();

/** Active units of `actor` of the given types; for a province target only those present there. */
function unitsIn(actor, prov, types) {
  return actor.items.filter(i => {
    const d = i.system;
    return d.assetType === "unit" && d.buildState?.active && types.includes(d.unitType) && (!prov || stationedIn(d, prov));
  });
}

/**
 * The target's units that make secrets harder to get at: all its active units of type garrison, housed or not, plus its
 * army units that are housed in a building's unit slots (`state.garrisonedUnitMap`) — an army in the field does not count.
 * For a province target a unit counts when it is stationed there, or housed in a building that stands there.
 */
function garrisonUnits(actor, state, prov) {
  return actor.items.filter(i => {
    const d = i.system;
    if (d.assetType !== "unit" || !d.buildState?.active || !FIGHTING_UNITS.includes(d.unitType)) return false;
    const housed = state.garrisonedUnitIds.has(i.id);
    if (d.unitType === "army" && !housed) return false;
    if (!prov) return true;
    return stationedIn(d, prov) || (housed && actor.items.get(state.garrisonedUnitMap.get(i.id)?.assetId)?.system.provinceId === prov.id);
  });
}

/** DC part for a set of units: +1 each for a whole-domain target; for a province the units' Bonus added up, each counting at least 1. */
function unitsPart(label, units, prov) {
  const n = prov ? units.reduce((t, u) => t + Math.max(1, u.system.unitFeatureBonus ?? 0), 0) : units.length;
  return [`${label} (${units.length}${prov ? ` in ${prov.name}` : ""})`, n];
}

export function computeIntrigueDC(actionKey, actor, provinceId, stat, agentType = null, stateCache = null, targetItemId = "") {
  const action = intrigueAction(actionKey);
  // The dialog recomputes on every input; pass a Map to compute each target's state only once.
  let state = stateCache?.get(actor.id);
  if (!state) { state = actor.system.computeState(actor.items.contents); stateCache?.set(actor.id, state); }
  const prov   = (provinceId && action?.scope !== "domain") ? state.provinces.find(p => p.id === provinceId) : null;
  const bonus  = (scope, st) => (scope === "province" && prov) ? provinceBonus(prov, st) : state.buildBonus[st] ?? 0;
  const where  = prov ? prov.name : "domain";

  // Sabotaging a chosen building: DC = 12 + everything it contributes and costs (stats, upkeep) + its level
  const bldg = (actionKey === "sabotage-bldg" && targetItemId) ? actor.items.get(targetItemId) : null;
  const sabotage = bldg?.system.assetType === "asset" ? bldg : null;
  const secretBase = SECRET_BASE_DC[actionKey];
  const parts = secretBase !== undefined
    ? [["Base", secretBase], ["domain Social", state.buildBonus.social ?? 0],
       ...[unitsPart("Garrison units", garrisonUnits(actor, state, prov), prov)].filter(([, n]) => n),
       ...(agentType ? [unitsPart(`Counter-${agentType}s`, unitsIn(actor, prov, [agentType]), prov)].filter(([, n]) => n) : [])]
    : sabotage
    ? [["Base", 12], [`${sabotage.name} contribution`, sumAbs(sabotage.system.stats)], [`${sabotage.name} upkeep`, sumAbs(sabotage.system.upkeep)],
       [`${sabotage.name} level`, sabotage.system.level ?? 1]]
    : actionKey === "sabotage-bldg" ? [["Base", 12]]   // no Social bonus; the building's own weight is added once one is chosen
    : [["Base", 12], [`${where} Social`, bonus(prov ? "province" : "domain", "social")]];
  const pen = atrocityPenalty(actor);
  if (pen) parts.push(["Atrocity", -pen]);

  // The chosen relevant stat applies to every operation: the province's bonus if a province is targeted, else the domain's.
  const extra = (stat && stat !== "none" && !sabotage && secretBase === undefined) ? [{ scope: "auto", stat }] : [];
  for (const t of [...extra, ...(action?.terms ?? [])]) {
    const st    = t.stat;
    const scope = t.scope === "auto" ? (prov ? "province" : "domain") : t.scope;
    if (scope === "province" && !prov) { parts.push([`${STAT_NAMES[st]} (select a province)`, 0]); continue; }
    parts.push([`${scope === "province" ? prov.name : "domain"} ${STAT_NAMES[st]}`, bonus(scope, st)]);
  }
  if (agentType && secretBase === undefined) {
    const counters = unitsIn(actor, prov, [agentType]);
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

/**
 * Everything a successful espionage operation can uncover. Entries are stored by id, so labels can change freely.
 * `pick` = reveal random not-yet-known items of the target (assetType / unitTypes) instead of free text.
 * `treasury` = a roll formula: the treasury the spying kingdom gains when it uncovers this (trade secrets).
 * The ids "trade" and "major-trade" are the major and vital trade secrets; they are kept as stored.
 */
const KIND_DEFS = {
  allies:           { label: "Embassies, treaties & allies" },
  "physical-assets": { label: "Unknown physical assets", noun: "physical assets", pick: { assetType: "asset" } },
  "resource-assets": { label: "Unknown resource assets", noun: "resource assets", pick: { assetType: "resource" } },
  "minor-trade":     { label: "Minor trade secret", treasury: "1" },
  "army-units":      { label: "Army units",             noun: "army units",      pick: { assetType: "unit", unitTypes: FIGHTING_UNITS } },
  "agents":          { label: "Unknown agents",         noun: "agents",          pick: { assetType: "unit", unitTypes: ["spy", "assassin", "bodyguard", "merchant"] } },
  "mebhaighl-sources": { label: "Unknown Mebhaighl sources", noun: "Mebhaighl sources", pick: { assetType: "mebhaigl", minLevel: 1 } },   // level 0 is no source
  "custom-assets":   { label: "Custom assets / Mebhaighl sources" },
  "domain-mods":     { label: "Domain modifiers" },
  "trade":           { label: "Major trade secret", treasury: "1d4" },
  "fortifications":  { label: "Secret ways into fortifications" },
  "rulers":          { label: "Ruler level & magic items" },
  "major-trade":     { label: "Vital trade secret", treasury: "2+1d4" },
};

/** The kinds that pick the target's own items (see `pick` in KIND_DEFS). Every tier offers all of them; an item is only
 *  eligible on the list of the tier its `secrecy` label names (see `poolFor` in revealIntel). */
const ITEM_KINDS = ["physical-assets", "resource-assets", "army-units", "agents", "mebhaighl-sources"];
const withItemKinds = own => [...own, ...ITEM_KINDS.filter(k => !own.includes(k))];

/** Kind ids each secrets operation may uncover (one pick per success). */
export const SECRET_KINDS = {
  "minor-secrets": withItemKinds(["allies", "physical-assets", "resource-assets", "minor-trade"]),
  "major-secrets": withItemKinds(["army-units", "custom-assets", "domain-mods", "trade"]),
  "vital-secrets": withItemKinds(["fortifications", "rulers", "major-trade"]),
};

/**
 * How the secrets operations chain: `nothing` = the list also holds a "nothing discovered" entry that is never used
 * up (it can come up any number of times); `below` = an extra entry that is rolled on that lower list, its result
 * noted with the lower tier. Minor has no lower list; vital rolls a major secret, which may itself roll a minor one.
 */
const SECRET_TIERS = {
  "minor-secrets": { tier: "minor", nothing: true },
  "major-secrets": { tier: "major", below: "minor-secrets" },
  "vital-secrets": { tier: "vital", below: "major-secrets" },
};

/** Display label for a stored kind — falls back to the raw text for entries saved before kinds had ids. */
function kindLabel(kind) {
  return KIND_DEFS[kind]?.label ?? kind;
}

/** "minor secret" when a higher operation rolled this on a lower list (unless the kind's own label already says so). */
function tierNote(x) {
  return x.tier && !kindLabel(x.kind).toLowerCase().includes(x.tier) ? `${x.tier} secret` : "";
}

/** A secret's label: its kind, plus the tier note. */
function secretLabel(x) {
  const note = tierNote(x);
  return note ? `${kindLabel(x.kind)} (${note})` : kindLabel(x.kind);
}

const STAT_ORDER = Object.keys(STAT_NAMES);

/** What an observer learns about one of the target's items — a frozen copy, not a live link. */
function snapshotItem(item, target) {
  const d = item.system;
  const nz = o => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v));
  const snap = { assetType: d.assetType, stats: nz(d.stats), upkeep: nz(d.upkeep) };
  if (d.assetType === "unit") snap.unitType = d.unitType;
  if (d.assetType === "asset" || d.assetType === "mebhaigl" || (d.assetType === "unit" && d.unitType === "army")) snap.level = d.level;
  if (d.devCost) snap.devCost = d.devCost;
  const prov = target.items.get(d.provinceId);
  if (prov) snap.province = prov.name;
  return snap;
}

function snapshotSummary(snap = {}) {
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const pill = (o, sign) => STAT_ORDER.filter(k => o?.[k]).map(k => `${cap(k)} ${sign === "-" ? "−" : (o[k] > 0 ? "+" : "−")}${Math.abs(o[k])}`);
  const bits = [cap(snap.unitType ?? (snap.assetType === "mebhaigl" ? "Mebhaighl source" : snap.assetType) ?? "")];
  if (snap.level !== undefined) bits.push(`Level ${snap.level}`);
  if (snap.province) bits.push(snap.province);
  const stats = pill(snap.stats), upk = pill(snap.upkeep, "-");
  if (stats.length) bits.push(stats.join(", "));
  if (upk.length) bits.push(`upkeep ${upk.join(", ")}`);
  if (snap.destroyed) bits.push("no longer exists");
  return bits.filter(Boolean).join(" · ");
}

/**
 * Shared GM-side check for paying out an operation: it must exist, have succeeded, not be paid out yet, and the
 * requesting user needs Observer on the source and Limited on the target. Returns { source, op, target, user } or null.
 */
function authorizeOp({ sourceId, opId, userId }) {
  const source = game.actors.get(sourceId);
  const op = source?.system.intrigue?.ops.find(o => o.id === opId);
  const target = op ? game.actors.get(op.targetActor) : null;
  if (!target || op.revealed || !["success", "critSuccess"].includes(op.outcome)) return null;
  const user = game.users.get(userId);
  if (!user?.isGM && !(source.testUserPermission(user, "OBSERVER") && target.testUserPermission(user, "LIMITED"))) return null;
  return { source, op, target, user };
}

/**
 * GM-side: pay out the intel of a successful operation. Runs on the GM's client so the picker never sees the
 * candidates. Everything is derived from the operation stored on the source kingdom — target, province, number
 * of items (2 + the agent's bonus) and the allowed kind — so a client can only ask for what its operation earned,
 * and only once (`revealed`). Foundry sockets can't authenticate the sender, so `userId` is checked against the
 * permissions the operation requires.
 * mode "discover": random not-yet-known items of `kind`; mode "rescout": refresh the oldest known entries
 * in place (a vanished item is marked as gone).
 */
export async function revealIntel({ sourceId, opId, mode, userId = null }) {
  const auth = authorizeOp({ sourceId, opId, userId });
  if (!auth) return;
  const { source, op, target, user } = auth;
  if (mode === "discover" ? !SECRET_KINDS[op.action] : op.action !== "rescout") return;

  const provinceId = op.targetProvince ?? "";
  const count  = Math.max(1, 2 + (source.items.get(op.agentId)?.system.unitFeatureBonus ?? 0));
  const turn   = source.system.turn.number;
  const when   = source.system.turn.label || `T${turn}`;   // the calendar date shown in the turn log
  const secrets = foundry.utils.deepClone(source.system.intrigue.secrets ?? []);
  const known = secrets.filter(x => x.targetActor === target.id && x.itemId);
  const tag = `[T${turn}${source.system.turn.label ? `|${source.system.turn.label}` : ""}]`;
  const lines = [];                                         // the source's log lines, in the order things were found
  const refreshed = [];
  let added = 0, updated = 0, gained = 0, nothings = 0;    // gained = treasury from trade secrets

  if (mode === "discover") {
    // One random list per operation: every not-yet-known item, relation or secret slot the operation can reveal.
    // The GM client draws from it, so players never see the candidates (or choose what they find).
    const knownIds = new Set(known.map(x => x.itemId));
    const poolFor = action => {
      const pool = [];
      const listTier = SECRET_TIERS[action].tier;
      for (const kind of SECRET_KINDS[action]) {
        const rule = KIND_DEFS[kind].pick;
        if (rule) {
          for (const i of target.items) {
            const d = i.system;
            if (d.assetType !== rule.assetType || knownIds.has(i.id)) continue;
            if (d.secrecy !== listTier) continue;              // only items labelled with this list's secrecy can turn up on it
            if (rule.unitTypes && !rule.unitTypes.includes(d.unitType)) continue;
            if (rule.minLevel && (d.level ?? 0) < rule.minLevel) continue;
            if (rule.assetType !== "resource" && !d.buildState?.active) continue;
            if (provinceId && d.provinceId !== provinceId) continue;
            pool.push({ kind, item: i });
          }
        } else {
          pool.push({ kind, written: true });                 // relationships, allies, rulers, trade …: the GM writes it
        }
      }
      if (SECRET_TIERS[action].below) pool.push({ below: SECRET_TIERS[action].below });
      return pool;
    };

    // Record one uncovered entry. `tier` = the lower list it was rolled on ("" when it came from the operation's own list).
    // Returns false when the GM declines to write it.
    const uncover = async (c, tier) => {
      const base = { id: foundry.utils.randomID(), targetActor: target.id, kind: c.kind, tier, agent: op.agent ?? "", learnedAt: turn, turn: when };
      let secret;
      if (c.item) {
        secret = { ...base, targetProvince: c.item.system.provinceId ?? "", text: "", itemId: c.item.id, name: c.item.name, snapshot: snapshotItem(c.item, target) };
      } else {
        // A trade secret also pays the spying kingdom: rolled here so the GM sees the amount while writing
        const formula  = KIND_DEFS[c.kind].treasury;
        const treasury = formula ? (await new Roll(formula).evaluate()).total : 0;
        const payout   = treasury ? `${signed(treasury)} treasury${formula.includes("d") ? ` (${formula})` : ""}` : "";
        const text = await askGMToWrite(`${secretLabel({ kind: c.kind, tier })} — ${target.name}`, op.target, writeHints(c.kind, target), payout);
        if (text === null) return false;                    // the GM declined: nothing is paid out, the operation can be redone
        if (!text && !treasury) return true;                // no text and nothing to pay: nothing was learned
        secret = { ...base, targetProvince: provinceId, text, itemId: "", name: "", snapshot: {}, treasury };
        gained += treasury;
      }
      secrets.push(secret);
      lines.push(`${tag} Secret uncovered in ${target.name}: ${secretLine(secret)}`);
      added++;
      return true;
    };

    // Draw one entry from `pool`, the list of `action`. "Nothing discovered" is never used up; a `below` entry is rolled
    // on the lower list, and what it yields is noted as that tier's secret.
    const draw = async (action, pool, tier) => {
      const total = pool.length + (SECRET_TIERS[action].nothing ? 1 : 0);
      if (!total) return true;
      const j = Math.floor(Math.random() * total);
      if (j >= pool.length) {
        nothings++;
        lines.push(`${tag} Nothing discovered in ${target.name}${tier ? ` (${tier} secret)` : ""}`);
        return true;
      }
      const [c] = pool.splice(j, 1);
      if (c.below) return draw(c.below, poolFor(c.below), SECRET_TIERS[c.below].tier);
      return uncover(c, tier);
    };

    const pool = poolFor(op.action);
    for (let n = 0; n < count; n++) if (!(await draw(op.action, pool, ""))) return;
  } else {
    const scope = known.filter(x => !provinceId || x.targetProvince === provinceId)
      .sort((a, b) => (a.learnedAt ?? 0) - (b.learnedAt ?? 0)).slice(0, count);
    for (const entry of scope) {
      const live = target.items.get(entry.itemId);
      if (live) { entry.name = live.name; entry.snapshot = snapshotItem(live, target); }
      else entry.snapshot = { ...entry.snapshot, destroyed: true };
      entry.learnedAt = turn;
      entry.turn = when;
      refreshed.push(entry.name);
      updated++;
    }
  }

  // Mark the operation paid out in the same write, so it can't be claimed twice
  const ops = foundry.utils.deepClone(source.system.intrigue.ops);
  ops.find(o => o.id === opId).revealed = true;
  // The source's log says what came out of it (secrets stay visible to the source only)
  const logLines = mode === "discover" ? lines
    : refreshed.length ? [`${tag} Rescouted ${target.name}: ${refreshed.join(", ")}`] : [];
  await source.update({ "system.intrigue.secrets": secrets, "system.intrigue.ops": ops,
    ...(gained ? { "system.treasury": (source.system.treasury ?? 0) + gained } : {}),
    ...(logLines.length ? { "system.turn.log": [...(source.system.turn.log ?? []), ...logLines] } : {}) });

  const text = mode === "discover"
    ? (added ? `Your agents uncovered ${added} secret${added > 1 ? "s" : ""} of ${target.name}${gained ? ` (${signed(gained)} treasury)` : ""}.${nothings ? ` Nothing discovered ${nothings > 1 ? `${nothings} times` : "once"}.` : ""}`
        : nothings ? `Your agents discovered nothing in ${target.name}.` : `Nothing new to uncover in ${target.name}.`)
    : (updated ? `Rescouted ${updated} known item${updated > 1 ? "s" : ""} of ${target.name}.` : `Nothing known of ${target.name} to rescout yet.`);
  if (user.id === game.userId) ui.notifications.info(text);
  else game.socket.emit("module.kingdom-manager", { action: "intelResult", userId: user.id, text });
  return { added, updated };
}

/** The kind id (see KIND_DEFS) a hand-revealed item is stored under: the ids the random pick uses, so it reads the same. */
function itemKind(d) {
  if (d.assetType === "asset") return "physical-assets";
  if (d.assetType === "resource") return "resource-assets";
  if (d.assetType === "mebhaigl") return "mebhaighl-sources";
  if (d.assetType === "unit") return FIGHTING_UNITS.includes(d.unitType) ? "army-units" : "agents";
  return "";
}

/**
 * What the GM can reveal to `source` about `target` by hand (a secret found while adventuring, no operation): the items
 * it does not know yet. Built buildings and Mebhaighl sources, mustered units and resources; provinces, traits and
 * obstacles are no secrets. Any secrecy label qualifies, since no list is being drawn. Sorted by province (items outside
 * a province first), then name.
 */
export function revealableItems(source, target) {
  const known = new Set((source.system.intrigue?.secrets ?? []).filter(x => x.targetActor === target.id && x.itemId).map(x => x.itemId));
  const out = [];
  for (const i of target.items) {
    const d = i.system, kind = itemKind(d);
    if (!kind || known.has(i.id)) continue;
    if (d.assetType !== "resource" && !d.buildState?.active) continue;
    if (d.assetType === "mebhaigl" && !(d.level > 0)) continue;             // level 0 is no source
    const prov = target.items.get(d.provinceId);
    out.push({ id: i.id, name: i.name, kind, secrecy: d.secrecy ?? "", province: prov?.system.assetType === "province" ? prov.name : "",
      summary: snapshotSummary(snapshotItem(i, target)) });
  }
  return out.sort((a, b) => a.province.localeCompare(b.province) || a.name.localeCompare(b.name));
}

/**
 * GM only: reveal the chosen items of `target` to `source` without an espionage operation. Each becomes an ordinary
 * discovered secret (a frozen snapshot, shown under Discovered secrets, usable as a target for later operations) and a
 * line in the source's turn log. Only items `revealableItems` offers are taken, so an id that is already known, not
 * built or not the target's is ignored.
 */
export async function revealSecrets({ sourceId, targetId, itemIds = [], userId = null }) {
  const source = game.actors.get(sourceId), target = game.actors.get(targetId);
  const user = userId ? game.users.get(userId) : game.user;
  if (!user?.isGM || !source || !target || source.id === target.id) return { added: 0 };
  const wanted = new Set(itemIds);
  const chosen = revealableItems(source, target).filter(c => wanted.has(c.id));
  if (!chosen.length) {
    ui.notifications.info(`Nothing new to reveal of ${target.name}.`);
    return { added: 0 };
  }
  const tt = source.system.turn, when = tt.label || `T${tt.number}`;
  const tag = `[T${tt.number}${tt.label ? `|${tt.label}` : ""}]`;
  const secrets = foundry.utils.deepClone(source.system.intrigue.secrets ?? []);
  const lines = [];
  for (const c of chosen) {
    const item = target.items.get(c.id);
    const secret = { id: foundry.utils.randomID(), targetActor: target.id, targetProvince: item.system.provinceId ?? "", kind: c.kind, text: "", agent: "",
      itemId: item.id, name: item.name, snapshot: snapshotItem(item, target), treasury: 0, tier: "", learnedAt: tt.number, turn: when };
    secrets.push(secret);
    lines.push(`${tag} Secret revealed in ${target.name}: ${secretLine(secret)}`);
  }
  await source.update({ "system.intrigue.secrets": secrets, "system.turn.log": [...(tt.log ?? []), ...lines] });
  ui.notifications.info(`Revealed ${chosen.length} secret${chosen.length > 1 ? "s" : ""} of ${target.name} to ${source.name}.`);
  return { added: chosen.length };
}

/** What the GM may want to look at while writing a secret of this kind. */
function writeHints(kind, target) {
  if (kind === "allies") {
    const rels = (target.system.intrigue?.relations ?? []).map(r => `${r.name} (${RELATION_LEVELS[r.level] ?? "?"})`);
    return rels.length ? `${target.name}'s relations: ${rels.join(", ")}` : "";
  }
  if (kind === "rulers") {
    const rulers = (target.system.rulers ?? []).map(r => r.name);
    return rulers.length ? `${target.name}'s rulers: ${rulers.join(", ")}` : "";
  }
  return "";
}

/** "+3" / "−2" — an explicit sign for adjustments. */
function signed(n) {
  return n < 0 ? `−${-n}` : `+${n}`;
}

/** One-line description of a discovered secret, for the turn log; a trade secret's treasury gain is part of it. */
function secretLine(x) {
  const what = x.itemId ? `${x.name} (${kindLabel(x.kind)}${tierNote(x) ? `, ${tierNote(x)}` : ""}) — ${snapshotSummary(x.snapshot)}` : (x.text ? `${secretLabel(x)}: ${x.text}` : secretLabel(x));
  return x.treasury ? `${what} · ${signed(x.treasury)} treasury` : what;
}

/**
 * The GM writes a secret that has no stored data behind it. Resolves to the text, "" for none, or null if the GM cancels.
 * `payout` (e.g. "+3 treasury (1d4)") is what uncovering it also pays; the text is then optional.
 */
async function askGMToWrite(title, context, hint = "", payout = "") {
  const esc = foundry.utils.escapeHTML ?? (t => t);
  const res = await foundry.applications.api.DialogV2.prompt({
    window: { title: `Reveal: ${title}` },
    content: `<p style="font-size:12px;">${esc(context ?? "")}</p>
      ${hint ? `<p class="hint" style="font-size:11px;">${esc(hint)}</p>` : ""}
      ${payout ? `<p style="font-size:12px;"><i class="fas fa-coins" aria-hidden="true"></i> Pays <strong>${esc(payout)}</strong> to the agents' kingdom.</p>` : ""}
      <div class="form-group"><label>What do the agents uncover?${payout ? " (optional)" : ""}</label><textarea name="text" rows="4" style="width:100%"></textarea></div>`,
    ok: { label: "Reveal", callback: (e, btn) => btn.form.elements.text.value.trim() },
    rejectClose: false,
  });
  return res ?? null;
}

/**
 * Group secrets for display: domain → province → entries (newest first).
 * `items` = [{ secret, source }] where `source` is the kingdom that holds the secret.
 * Each row: id, title, kind, detail, asOf, agent, from, canRemove.
 */
export function buildSecretGroups(items, { showDomain = true, canRemove = false } = {}) {
  const domains = new Map();
  for (const { secret: x, source } of items) {
    const ta = game.actors.get(x.targetActor);
    const domainName = ta?.name ?? "Unknown domain";
    const provName = x.targetProvince
      ? (ta?.items.get(x.targetProvince)?.name ?? x.snapshot?.province ?? "Unknown province")
      : "Whole domain";
    const domain = domains.get(domainName) ?? domains.set(domainName, new Map()).get(domainName);
    const rows = domain.get(provName) ?? domain.set(provName, []).get(provName);
    rows.push({
      id: x.id, title: x.name || secretLabel(x), kind: x.name ? secretLabel(x) : "",
      detail: [x.itemId ? snapshotSummary(x.snapshot) : x.text, x.treasury ? `${signed(x.treasury)} treasury` : ""].filter(Boolean).join(" · "),
      asOf: x.turn || `T${x.learnedAt}`, order: x.learnedAt ?? 0,
      agent: x.agent ?? "", from: source?.name ?? "", canRemove,
    });
  }
  const byName = (a, b) => a.localeCompare(b);
  return [...domains.keys()].sort(byName).map(domainName => ({
    domain: domainName, showDomain,
    provinces: [...domains.get(domainName).keys()]
      .sort((a, b) => (a === "Whole domain" ? -1 : b === "Whole domain" ? 1 : byName(a, b)))
      .map(name => ({ name, rows: domains.get(domainName).get(name).sort((a, b) => b.order - a.order) })),
  }));
}

/**
 * Operations that cause an obstacle on the target. Variants are picked by the agent's unit type where the rules
 * tie the effect to it, otherwise by the player. `building: true` = the obstacle blocks one known building.
 */
export const OBSTACLE_EFFECTS = {
  "foment-unrest": { variants: () => [
    { id: "disorder", stat: "military", name: "Disorder" },
    { id: "uprising", stat: "military", name: "Uprising" }] },
  "crime-spree": { variants: type => {
    const poverty = { id: "poverty", stat: "wealth", name: "Poverty" }, corruption = { id: "corruption", stat: "social", name: "Corruption" };
    return type === "merchant" ? [poverty] : type === "magistrate" ? [corruption] : [corruption, poverty];   // a spy chooses
  } },
  "rumour": { variants: () => [{ id: "despair", stat: "social", name: "Despair" }] },
  "end-of-world": { variants: type => type === "sage"
    ? [{ id: "ignorance", stat: "magic", name: "Ignorance" }]
    : [{ id: "despair", stat: "social", name: "Despair" }] },
  "sabotage-bldg": { building: true, variants: () => [{ id: "upkeep", stat: "social", name: "Upkeep" }] },
};

export function obstacleVariants(actionKey, agentType) {
  return OBSTACLE_EFFECTS[actionKey]?.variants(agentType) ?? [];
}

/** Buildings of `target` this kingdom has discovered (random-pick intel), in the given province. */
export function knownBuildings(source, target, provinceId) {
  const ids = new Set((source.system.intrigue?.secrets ?? [])
    .filter(x => x.targetActor === target.id && x.itemId).map(x => x.itemId));
  return target.items.filter(i => ids.has(i.id) && i.system.assetType === "asset" && i.system.buildState?.active
    && (!provinceId || i.system.provinceId === provinceId)).map(i => ({ id: i.id, name: i.name }));
}


/**
 * GM-side: create the obstacle a successful sabotage operation causes on the target kingdom, in the target
 * province. Level is 1d4. The target's log records that it appeared, not who caused it.
 */
export async function createObstacle({ sourceId, opId, variant, buildingId = "", userId = null }) {
  const auth = authorizeOp({ sourceId, opId, userId });
  if (!auth) return;
  const { source, op, target, user } = auth;
  const effect = OBSTACLE_EFFECTS[op.action];
  const notify = text => user.id === game.userId ? ui.notifications.info(text)
    : game.socket.emit("module.kingdom-manager", { action: "intelResult", userId: user.id, text });
  if (!effect) return;

  const agentType = source.items.get(op.agentId)?.system.unitType;
  const v = effect.variants(agentType).find(x => x.id === variant);
  const province = target.items.get(op.targetProvince);
  if (!v || !province) return notify("This operation needs a target province.");
  let blocked = null;
  if (effect.building) {
    blocked = knownBuildings(source, target, op.targetProvince).find(b => b.id === buildingId);
    if (!blocked) return notify("Choose a building you have discovered in that province.");
  }

  const label = `${STAT_NAMES[v.stat]} (${v.name})`;
  // A visible die roll, whispered to the player who ran the operation and the GMs (the target must not learn who did it)
  const roll = await new Roll("1d4").evaluate();
  const level = roll.total;
  await roll.toMessage({
    speaker: { alias: "Intrigue" },
    flavor: `${blocked ? `${v.name} obstacle on ${blocked.name}` : label} in ${province.name} — obstacle level`,
    whisper: [...new Set([user.id, ...game.users.filter(u => u.isGM).map(u => u.id)])],
  });
  await target.createEmbeddedDocuments("Item", [{
    name: blocked ? `${v.name}: ${blocked.name}` : label, type: "kingdom-manager.asset",
    system: { assetType: "obstacle", provinceId: province.id, location: province.name,
      obstacleLevel: level, obstacleStat: v.stat, obstacleType: v.id === "upkeep" ? "blocking" : v.id, blockedAssetId: blocked?.id ?? "" },
  }]);
  const tt = target.system.turn;
  await target.update({ "system.turn.log": [...(tt.log ?? []),
    `[T${tt.number}${tt.label ? `|${tt.label}` : ""}] ${blocked ? `${v.name} obstacle on ${blocked.name}` : `${label} obstacle`} appeared in ${province.name} (level ${level}).`] });

  const ops = foundry.utils.deepClone(source.system.intrigue.ops);
  ops.find(o => o.id === opId).revealed = true;
  await source.update({ "system.intrigue.ops": ops });
  notify(`Your agents caused a ${blocked ? `${v.name} obstacle on ${blocked.name}` : label + " obstacle"} in ${province.name} (level ${level}).`);
}

/** Operations that aim at one of the target's units / buildings, and which kind of discovered item fits (discovered agents are not "enemy units"). */
const TARGET_ITEM_TYPES = { "sap-morale": ["unit"], "desertion": ["unit"], "switch-side": ["unit"], "sabotage-bldg": ["asset"] };

/**
 * Items of `target` that `source` has discovered and that suit the operation (all of them for operations
 * without a specific item type), optionally limited to a province. Built from the stored snapshots only.
 */
export function discoveredTargets(source, targetId, actionKey, provinceId = "") {
  const types = TARGET_ITEM_TYPES[actionKey];
  return (source.system.intrigue?.secrets ?? [])
    .filter(x => x.targetActor === targetId && x.itemId && !x.snapshot?.destroyed
      && (!provinceId || x.targetProvince === provinceId)
      && (!types || types.includes(x.snapshot?.assetType))
      && (!types?.includes("unit") || FIGHTING_UNITS.includes(x.snapshot?.unitType ?? "army")))
    .map(x => ({ id: x.itemId, name: x.name, summary: snapshotSummary(x.snapshot) }));
}


/**
 * A failed operation costs its agent, by how far the roll missed the DC:
 *   under 5    → a setback (+1; each order is later ignored on a d6 of the setback or less)
 *   5 to 9     → captured: a "Captured!" Corruption obstacle on the source kingdom blocks the agent until it is freed (a domain-wide obstacle: magistrates and diplomats in the captor's domain, and rulers, can resolve it)
 *   10 or more → killed and removed
 * Runs on the GM client (players cannot write to the source kingdom's items).
 */
export async function agentMishap({ sourceId, opId, userId = null }) {
  const source = game.actors.get(sourceId);
  const op = source?.system.intrigue?.ops.find(o => o.id === opId);
  if (!op || op.captured || !["failure", "critFailure"].includes(op.outcome)) return;
  const user = game.users.get(userId);
  if (!user?.isGM && !source.testUserPermission(user, "OBSERVER")) return;
  const agent = source.items.get(op.agentId);
  if (!agent || agent.system.assetType !== "unit") return;
  const notify = text => user.id === game.userId ? ui.notifications.warn(text)
    : game.socket.emit("module.kingdom-manager", { action: "intelResult", userId: user.id, text });

  const tt = source.system.turn;
  const tag = `[T${tt.number}${tt.label ? `|${tt.label}` : ""}]`;
  const ops = foundry.utils.deepClone(source.system.intrigue.ops);
  ops.find(o => o.id === opId).captured = true;
  const miss = op.miss ?? 0;
  const mishap = miss >= 10 ? "kill" : miss >= 5 ? "capture" : "setback";
  // A manual target has no kingdom attached: find it from the typed target or from where the agent was posted
  let targetActor = game.actors.get(op.targetActor);
  let provinceName = targetActor?.items.get(op.targetProvince)?.name ?? "";
  if (!targetActor) {
    const found = findHoldingKingdom(source, [op.target, agent.system.location]);
    if (found) { targetActor = found.actor; provinceName = found.province; }
  }
  const where = provinceName || targetActor?.name || agent.system.location || "";
  const kind  = agent.system.unitType ?? "agent";
  let line, targetLine = null;

  if (mishap === "kill") {
    const name = agent.name;
    await agent.delete();
    line = `${tag} ${name} was killed on a failed ${intrigueAction(op.action)?.label ?? "operation"} and is lost.`;
    targetLine = `We caught and killed an enemy ${kind}, ${name}, of ${source.name}${where ? ` in ${where}` : ""}.`;
    notify(`${name} was killed. The unit is gone.`);
  } else if (mishap === "setback") {
    const setback = (agent.system.setback ?? 0) + 1;
    await agent.update({ "system.setback": setback });
    line = `${tag} ${agent.name} suffers a setback (setback ${setback}).`;
    notify(`${agent.name} suffers a setback: orders are now ignored on a d6 of ${setback} or less.`);
  } else {
    const roll = await new Roll("1d4").evaluate();
    await roll.toMessage({
      speaker: { alias: "Intrigue" }, flavor: `${agent.name} captured${where ? ` in ${where}` : ""} — obstacle level`,
      whisper: [...new Set([user.id, ...game.users.filter(u => u.isGM).map(u => u.id)])],
    });
    // Outside the kingdom's provinces, so it sits in the Units & upkeep card; it blocks only the agent
    await source.createEmbeddedDocuments("Item", [{
      name: `Captured! ${agent.name}`, type: "kingdom-manager.asset",
      system: { assetType: "obstacle", provinceId: "", location: where, obstacleLevel: roll.total, obstacleStat: "social",
        obstacleType: "corruption", blockedAssetId: agent.id, domainWide: true,   // blocks only the agent; magistrates and diplomats in the captor's domain resolve it
        description: `${agent.name} was caught${where ? ` in ${where}` : ""}. Resolve this obstacle (negotiate, ransom, rescue) to free the agent.` },
    }]);
    line = `${tag} ${agent.name} was captured${where ? ` in ${where}` : ""} (level ${roll.total}).`;
    targetLine = `We have captured an enemy ${kind}, ${agent.name}, of ${source.name}${where ? ` in ${where}` : ""}!`;
    notify(`${agent.name} was captured${where ? ` in ${where}` : ""}. Resolve the "Captured!" obstacle to free them.`);
  }
  await source.update({ "system.intrigue.ops": ops, "system.turn.log": [...(source.system.turn.log ?? []), line] });
  // The target domain's log records what its people did
  if (!targetLine) return;                                   // a setback is the source's own business
  if (targetActor && targetActor.id !== source.id) {
    try {
      const t = targetActor.system.turn;
      await targetActor.update({ "system.turn.log": [...(t.log ?? []), `[T${t.number}${t.label ? `|${t.label}` : ""}] ${targetLine}`] });
    } catch (e) {
      console.error("KM | could not write the capture to the target's log:", e);
      notifyUser(user, `Could not write to ${targetActor.name}'s turn log: ${e.message}`, "error");
    }
  } else {
    notifyUser(user, "The capture could not be logged: no target kingdom is attached to this operation.", "warn");
  }
}

/** Tell the player who ran an operation something, wherever the GM client that works on it is running. */
function notifyUser(user, text, type = "info") {
  if (user.id === game.userId) ui.notifications[type](text);
  else game.socket.emit("module.kingdom-manager", { action: "intelResult", userId: user.id, text });
}

const placeName = t => (t ?? "").toString().trim().toLowerCase();

/**
 * The domain a domain-wide obstacle (`system.domainWide`) sits in: the lower-cased names of its places, and whether it
 * is the kingdom's own. In one of the kingdom's own provinces it is the kingdom itself; outside them (a captured agent)
 * it is the kingdom its place name points at, the captor, by province or kingdom name; with no such kingdom it is just
 * that one place.
 */
export function obstacleDomain(actor, obstacle) {
  const placesOf = k => new Set([k.name, ...kingdomProvincesAll(k).map(p => p.name)].map(placeName).filter(Boolean));
  const loc  = placeName(obstacle.location);
  const mine = placesOf(actor);
  if ((obstacle.provinceId && actor.items.get(obstacle.provinceId)) || (loc && mine.has(loc))) return { own: true, places: mine };
  const found = loc ? findHoldingKingdom(actor, [obstacle.location]) : null;
  return { own: false, places: found ? placesOf(found.actor) : new Set(loc ? [loc] : []) };
}

/**
 * Is this unit (or the building it is housed in) in that domain? A unit's place is the free text on it
 * ("Region or territory"), the same test `eligibleAgents` uses; in the kingdom's own domain a province also counts.
 */
export function inDomain(actor, item, domain) {
  const d = item.system;
  if (domain.own && d.provinceId && actor.items.get(d.provinceId)?.system.assetType === "province") return true;
  return domain.places.has(placeName(d.location));
}

/** Which other kingdom (and province) do these texts name? Used when an operation was started with a manual target. */
function findHoldingKingdom(source, texts) {
  const hay = texts.map(t => (t ?? "").toString().trim().toLowerCase()).filter(Boolean);
  if (!hay.length) return null;
  for (const actor of game.actors) {
    if (actor.type !== "kingdom-manager.kingdom" || actor.id === source.id) continue;
    for (const p of kingdomProvincesAll(actor)) {
      const pn = p.name.trim().toLowerCase();
      if (pn && hay.some(h => h === pn || h.split(/\s*[·,]\s*/).includes(pn))) return { actor, province: p.name };
    }
    const an = actor.name.trim().toLowerCase();
    if (an && hay.some(h => h.includes(an))) return { actor, province: "" };
  }
  return null;
}
