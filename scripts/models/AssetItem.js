// scripts/models/AssetItem.js

export const STATS = ["military", "wealth", "social", "magic"];
/** Stat id → full and short label, and a zeroed rating block: the one copy the model and the sheets share. */
export const STAT_LABELS = { military: "Military", wealth: "Wealth", social: "Social", magic: "Magic" };
export const STAT_SHORT  = { military: "Mil", wealth: "Wea", social: "Soc", magic: "Mag" };
export const zeroStats   = () => ({ military: 0, wealth: 0, social: 0, magic: 0 });

export const TERRAIN_TYPES = {
  desert:           { label: "Desert",            icon: "fa-sun",        moveCost: 3, magicPotential: 5 },
  glacier:          { label: "Glacier",            icon: "fa-snowflake",  moveCost: 4, magicPotential: 5 },
  forest:           { label: "Forest",             icon: "fa-tree",       moveCost: 3, magicPotential: 6 },
  ancient_forest:   { label: "Ancient Forest",     icon: "fa-tree",       moveCost: 3, magicPotential: 9 },
  hills:            { label: "Hills",              icon: "fa-hiking",     moveCost: 3, magicPotential: 5 },
  light_forest:     { label: "Light Forest",       icon: "fa-leaf",       moveCost: 2, magicPotential: 5 },
  marsh:            { label: "Marsh",              icon: "fa-water",      moveCost: 4, magicPotential: 5 },
  low_mountains:    { label: "Low Mountains",      icon: "fa-mountain",   moveCost: 3, magicPotential: 6 },
  med_mountains:    { label: "Medium Mountains",   icon: "fa-mountain",   moveCost: 5, magicPotential: 7 },
  high_mountains:   { label: "High Mountains",     icon: "fa-mountain",   moveCost: 6, magicPotential: 9 },
  moor:             { label: "Moor / Highland",    icon: "fa-cloud",      moveCost: 2, magicPotential: 5 },
  plains:           { label: "Plains",             icon: "fa-seedling",   moveCost: 1, magicPotential: 4 },
  steppe:           { label: "Steppe",             icon: "fa-wind",       moveCost: 1, magicPotential: 4 },
  swamp:            { label: "Swamp",              icon: "fa-frog",       moveCost: 4, magicPotential: 8 },
  tundra:           { label: "Tundra",             icon: "fa-icicles",    moveCost: 2, magicPotential: 5 },
  river_upstream:   { label: "River (upstream)",   icon: "fa-stream",     moveCost: 2, magicPotential: 0 },
  river_downstream: { label: "River (downstream)", icon: "fa-water",      moveCost: 1, magicPotential: 0 },
  sea:              { label: "Sea",                icon: "fa-anchor",     moveCost: 1, magicPotential: 0 },
  realm:            { label: "Realm",              icon: "fa-crown",      moveCost: 0, magicPotential: 0 },
};

// The asset types. A "feature" is part of the land or the domain itself: never built, always in effect.
export const ASSET_TYPES = {
  province: { label: "Province", isUnit: false, hasDevCost: false },
  asset:    { label: "Asset",    isUnit: false, hasDevCost: true  },
  unit:     { label: "Unit",     isUnit: true,  hasDevCost: false },
  resource: { label: "Resource", isUnit: false, hasDevCost: false, isFeature: true },   // e.g. fertile ground
  mebhaigl: { label: "Mebhaighl source", isUnit: false, hasDevCost: false },   // built like a building; level 0–5, capped by its province's magic
  trait:    { label: "Trait",    isUnit: false, hasDevCost: false, isFeature: true },   // a lasting characteristic, no levels
  obstacle: { label: "Obstacle", isUnit: false, hasDevCost: false },
};

/** A Mebhaighl source has up to 5 levels, but never more than the magic its province has left. */
export const MEBHAIGL_MAX_LEVEL = 5;

/** How well an asset is kept from prying eyes: which espionage operation (minor / major / vital secrets) can uncover it. */
export const SECRECY_LEVELS = { minor: "Minor", major: "Major", vital: "Vital" };

// Which kingdom stat an obstacle checks against
export const OBSTACLE_STATS = STAT_LABELS;

/**
 * Every obstacle either hits one domain stat (a named kind below) or blocks an asset. Each is checked against one kingdom stat and is resolved by units of a matching type
 * (rulers resolve any obstacle through the stat, with their class proficiency).
 */
export const OBSTACLE_TYPES = {
  disorder:   { label: "Disorder",   stat: "military" },
  uprising:   { label: "Uprising",   stat: "military" },
  poverty:    { label: "Poverty",    stat: "wealth"   },
  despair:    { label: "Despair",    stat: "social"   },
  corruption: { label: "Corruption", stat: "social"   },
  ignorance:  { label: "Ignorance",  stat: "magic"    },
  // Blocks one of the domain's assets (its supply scores) instead of lowering a rating; the checked stat is chosen freely
  blocking:   { label: "Blocks an asset", stat: null },
};

/** Unit type → the obstacle type it resolves. */
export const UNIT_RESOLVES = {
  guardsman: "disorder", garrison: "disorder", army: "uprising",
  merchant: "poverty", prophet: "despair", magistrate: "corruption", sage: "ignorance",
  diplomat: "corruption",   // negotiates, bribes and ransoms: also frees a captured agent
};

/** The unit types that can be garrisoned, housed in a building's unit slots (and so pay no upkeep). Agents never can. */
export const GARRISON_UNIT_TYPES = ["army", "garrison"];
export const canGarrison = (system) => system?.assetType === "unit" && GARRISON_UNIT_TYPES.includes(system.unitType ?? "army");

/** Unit types with an intrigue bonus (not tied to a kingdom stat). */
export const INTRIGUE_BONUS_TYPES = ["spy", "diplomat", "merchant"];

/**
 * Obstacle types a unit can resolve. An army unit sitting in a garrison can also quench Disorder,
 * but only in the province of that garrison (the caller checks the location).
 */
export function unitResolvesTypes(system, garrisoned = false) {
  const base = UNIT_RESOLVES[system.unitType ?? "army"];
  const out = base ? [base] : [];
  if (garrisoned && (system.unitType ?? "army") === "army" && !out.includes("disorder")) out.push("disorder");
  return out;
}

/** How a unit's single bonus is presented: { label, stat (for colour), bonus } or null when it has none. */
export function unitFeatureInfo(system, garrisoned = false) {
  const bonus = system.unitFeatureBonus ?? 0;
  const types = unitResolvesTypes(system, garrisoned);
  const legacy = system.unitFeatureStat && !types.length && !INTRIGUE_BONUS_TYPES.includes(system.unitType);
  if (!bonus && !legacy) return null;
  if (types.length) return { label: types.map(t => OBSTACLE_TYPES[t].label).join(" / "), stat: OBSTACLE_TYPES[types[0]].stat, bonus };
  if (INTRIGUE_BONUS_TYPES.includes(system.unitType)) return { label: "Intrigue", stat: "", bonus };
  return { label: system.unitFeatureStat.charAt(0).toUpperCase() + system.unitFeatureStat.slice(1), stat: system.unitFeatureStat, bonus };
}

/** Army unit level (0–4) by experience */
export const EXP_LEVEL = { levy: 0, regular: 1, veteran: 2, elite: 3, superElite: 4 };

/**
 * The Secrecy label an item starts with: how deep an espionage operation has to dig to uncover it. Buildings, resources and
 * most units are minor; armies and bodyguards major; spies, assassins and Mebhaighl sources vital. It is only a starting
 * point: the label is a setting of every item and can be changed on its sheet.
 */
export function defaultSecrecy(system) {
  if (system.assetType === "mebhaigl") return "vital";
  if (system.assetType !== "unit") return "minor";
  return { army: "major", bodyguard: "major", spy: "vital", assassin: "vital" }[system.unitType ?? "army"] ?? "minor";
}

export class AssetItemData extends foundry.abstract.TypeDataModel {
  /** Obstacles used to have a "score"; it is a level now. */
  static migrateData(source) {
    if (source.obstacleScore !== undefined && source.obstacleLevel === undefined) source.obstacleLevel = source.obstacleScore;
    delete source.obstacleScore;
    // Items without a Secrecy label (older ones, or new ones) start with the default of their type
    if (source.secrecy === undefined) source.secrecy = defaultSecrecy(source);
    // Army units created before levels existed get theirs from experience
    if (source.level === undefined && source.assetType === "unit" && (source.unitType ?? "army") === "army")
      source.level = EXP_LEVEL[source.experience ?? "regular"] ?? 1;
    return super.migrateData(source);
  }

  static defineSchema() {
    const fields = foundry.data.fields;
    return {
      assetType: new fields.StringField({
        initial: "asset",
        choices: Object.keys(ASSET_TYPES)
      }),

      // Which province this asset/unit/obstacle belongs to (item id)
      provinceId: new fields.StringField({ initial: "" }),

      // ── Province-only ──────────────────────────────────────────────────
      terrainType: new fields.StringField({
        initial: "plains",
        choices: Object.keys(TERRAIN_TYPES)
      }),

      // ── Asset & Unit stats ─────────────────────────────────────────────
      // Positive = contributes to kingdom rating
      // Negative = drains kingdom rating (upkeep for units, maintenance for assets)
      stats: new fields.SchemaField({
        military: new fields.NumberField({ initial: null, integer: true, nullable: true }),
        wealth:   new fields.NumberField({ initial: null, integer: true, nullable: true }),
        social:   new fields.NumberField({ initial: null, integer: true, nullable: true }),
        magic:    new fields.NumberField({ initial: null, integer: true, nullable: true }),
      }),

      // Upkeep cost — drains kingdom ratings each turn (like unit upkeep)
      upkeep: new fields.SchemaField({
        military: new fields.NumberField({ initial: 0, integer: true, min: 0 }),
        wealth:   new fields.NumberField({ initial: 0, integer: true, min: 0 }),
        social:   new fields.NumberField({ initial: 0, integer: true, min: 0 }),
        magic:    new fields.NumberField({ initial: 0, integer: true, min: 0 }),
      }),

      // Development cost — how much this asset suppresses province magic potential
      devCost: new fields.NumberField({ initial: 0, integer: true, min: 0 }),

      // Unit slots — number of garrisoned units whose upkeep is covered by this asset
      unitSlots: new fields.NumberField({ initial: 0, integer: true, min: 0 }),

      // Base DC for build/claim/muster checks (provinces default 10, others 12)
      buildBaseDC: new fields.NumberField({ initial: 12, integer: true, min: 1 }),

      // Build progress — for non-province, non-unit, non-obstacle assets
      buildState: new fields.SchemaField({
        active: new fields.BooleanField({ initial: false }),
        checks: new fields.ArrayField(new fields.SchemaField({
          stat:   new fields.StringField({ initial: "military" }),
          dc:     new fields.NumberField({ initial: 12, integer: true }),
          passed: new fields.BooleanField({ initial: false }),
        }))
      }),

      // ── Obstacle-only ──────────────────────────────────────────────────
      obstacleLevel:  new fields.NumberField({ initial: 1, integer: true, min: 0, max: 6 }),
      obstacleBaseDC: new fields.NumberField({ initial: 14, integer: true, min: 1 }),
      obstacleStat:   new fields.StringField({ initial: "social", choices: Object.keys(OBSTACLE_STATS) }),
      // Named type (see OBSTACLE_TYPES); empty = generic. Units resolve obstacles of the type they match.
      obstacleType:   new fields.StringField({ initial: "" }),
      blockedAssetId: new fields.StringField({ initial: "", nullable: true }),  // item id of blocked asset/unit
      // Obstacles only: resolvable by a matching unit anywhere in the obstacle's domain, not just in its province
      // (a captured agent: a diplomat in the captor's domain can free it)
      domainWide:     new fields.BooleanField({ initial: false }),
      // Log of resolution attempts this turn
      obstacleLog: new fields.ArrayField(new fields.StringField()),

      // ── Unit feature — allows unit to roll obstacle resolve checks ──────────
      // Unit subtype — "army" and "garrison" types can be garrisoned in a barracks (no upkeep)
      unitType: new fields.StringField({ initial: "army", nullable: true }),
      unitFeatureStat:  new fields.StringField({ initial: "", nullable: true }),
      unitFeatureBonus: new fields.NumberField({ initial: 0, integer: true }),
      // Setbacks from failed missions. Each order given to the unit is ignored on a d6 roll of this value or less.
      setback:          new fields.NumberField({ initial: 0, integer: true, min: 0 }),
      // Turn number in which this unit last tried to resolve an obstacle: one attempt per domain turn
      resolveTurn:      new fields.NumberField({ initial: 0, integer: true, min: 0 }),

      // ── Level ─────────────────────────────────────────────────────────
      // Assets: 1–3 (building level). Army units: 0–4, from experience (see EXP_LEVEL). Mebhaighl sources: 0–5.
      // Not used by resources, traits, provinces and obstacles (an obstacle's level is obstacleLevel).
      level:            new fields.NumberField({ initial: 1, integer: true, min: 0, max: 5 }),

      // ── Secrecy ───────────────────────────────────────────────────────
      // Which secrets operation can discover this: minor, major or vital
      secrecy:          new fields.StringField({ initial: "minor", choices: Object.keys(SECRECY_LEVELS) }),

      // ── Shared ────────────────────────────────────────────────────────
      skipChecks:       new fields.BooleanField({ initial: false }),
      journalId:        new fields.StringField({ initial: "", nullable: true }),
      description:      new fields.StringField({ initial: "" }),
      // Cosmetic only: a label shown next to the name on the kingdom sheet ("Stone circle" · "primal temple")
      subtype:          new fields.StringField({ initial: "" }),
      location:         new fields.StringField({ initial: "" }),
      // ID of the asset item this will replace when activated (upgrade flow)
      upgradeTargetId:  new fields.StringField({ initial: "", nullable: true }),
      garrisonAssetId:  new fields.StringField({ initial: "", nullable: true }),
      // ID of the linked knw-army.warfare Actor (if this unit was created by dropping one)
      warfareActorId:   new fields.StringField({ initial: "", nullable: true }),
      mercenary:        new fields.BooleanField({ initial: false }),
      // Warfare unit metadata — stored at drop time, used to recompute stats when experience/mercenary changes
      tier:             new fields.NumberField({ initial: 1, integer: true, min: 1 }),
      experience:       new fields.StringField({ initial: "regular" }),
      raceMatch:        new fields.BooleanField({ initial: false }),
    };
  }

  /** A Mebhaighl source's Magic upkeep is its level: that is the whole mechanic (level 0 = no source). */
  prepareDerivedData() {
    if (this.assetType === "mebhaigl") this.upkeep.magic = Math.max(0, this.level ?? 0);
  }

  // ── Derived helpers ──────────────────────────────────────────────────────

  get terrain() {
    return TERRAIN_TYPES[this.terrainType] ?? TERRAIN_TYPES.plains;
  }

  get magicPotential() {
    if (this.assetType !== "province") return 0;
    return this.terrain.magicPotential;
  }

  get moveCost() { return this.terrain.moveCost; }

  get isUnit() { return this.assetType === "unit"; }
  get isProvince() { return this.assetType === "province"; }
  get isObstacle() { return this.assetType === "obstacle"; }
  get isResource() { return this.assetType === "resource"; }
  get isMebhaigl() { return this.assetType === "mebhaigl"; }
  get isTrait()    { return this.assetType === "trait"; }
  get isFeature()  { return !!ASSET_TYPES[this.assetType]?.isFeature; }

  get isActive() {
    if (this.assetType === "province") return true;
    if (this.isUnit) return true;
    if (this.isObstacle) return true;
    if (this.isFeature) return true;
    return this.buildState.active;
  }

  /** DC to resolve this obstacle = base DC + current level */
  get obstacleDC() { return (this.obstacleBaseDC ?? 14) + (this.obstacleLevel ?? 0); }

  /** Build check DCs for assets: DC = 12 + abs(stat value) for each non-zero stat */
  get requiredChecks() {
    const base = this.buildBaseDC ?? (this.assetType === "province" ? 10 : 12);
    const checks = Object.entries(this.stats)
      .filter(([stat, v]) => {
        if (this.assetType === "province" && stat === "magic") return false;
        return v !== null;  // null = "-" = ignored; 0 and any number = check needed
      })
      .map(([stat, val]) => ({ stat, value: val, dc: base + Math.abs(val ?? 0) }));

    // Province magic check from terrain
    if (this.assetType === "province" && this.magicPotential > 0) {
      checks.push({ stat: "magic", value: this.magicPotential, dc: base + this.magicPotential });
    }

    return checks;
  }

  static buildBonus(kingdomRating) {
    return Math.floor(kingdomRating / 5);
  }
}
