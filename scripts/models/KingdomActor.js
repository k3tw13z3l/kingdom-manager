// scripts/models/KingdomActor.js

import { STATS, MEBHAIGL_MAX_LEVEL, canGarrison } from "./AssetItem.js";

function zeroStats() {
  return { military: 0, wealth: 0, social: 0, magic: 0 };
}

function addStats(target, source, abs = false) {
  for (const stat of STATS) {
    const v = source[stat] ?? 0;
    target[stat] += abs ? Math.abs(v) : v;
  }
}

export class KingdomActorData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const fields = foundry.data.fields;
    return {
      motto:    new fields.StringField({ initial: "" }),
      heraldry: new fields.FilePathField({ categories: ["IMAGE"], initial: null, nullable: true, blank: false }),
      atrocity: new fields.NumberField({ initial: 0, integer: true, min: 0 }),
      treasury: new fields.NumberField({ initial: 0, integer: true, min: 0 }),
      notes: new fields.StringField({ initial: "" }),

      // Domain turn state
      turn: new fields.SchemaField({
        number:          new fields.NumberField({ initial: 1, integer: true, min: 1 }),
        label:           new fields.StringField({ initial: "" }),
        log:             new fields.ArrayField(new fields.StringField()),
        domainTurn1Used: new fields.BooleanField({ initial: false }),
        domainTurn2Used: new fields.BooleanField({ initial: false }),
      }),

      // Intrigue tracker: operations (espionage / sabotage / diplomacy) and diplomatic relations
      intrigue: new fields.SchemaField({
        ops: new fields.ArrayField(new fields.SchemaField({
          id:       new fields.StringField({ initial: () => foundry.utils.randomID() }),
          action:   new fields.StringField({ initial: "" }),
          target:   new fields.StringField({ initial: "" }),
          agent:    new fields.StringField({ initial: "" }),
          agentId:  new fields.StringField({ initial: "" }),
          targetActor:    new fields.StringField({ initial: "" }),
          targetProvince: new fields.StringField({ initial: "" }),
          targetItem:     new fields.StringField({ initial: "" }),   // a discovered item of the target this operation aims at
          dc:       new fields.NumberField({ initial: null, nullable: true, integer: true }),
          outcome:  new fields.StringField({ initial: "" }),
          revealed: new fields.BooleanField({ initial: false }),   // GM has already paid out this operation's intel
          miss:     new fields.NumberField({ initial: 0, integer: true, min: 0 }),   // how far a failed roll missed the DC
          captured: new fields.BooleanField({ initial: false }),   // the GM has already dealt with a failed operation's agent
          relation: new fields.StringField({ initial: "" }),
          turn:     new fields.StringField({ initial: "" }),
        })),
        // Discovered secrets about other kingdoms: shown on the target's limited view to this kingdom's owners
        secrets: new fields.ArrayField(new fields.SchemaField({
          id:             new fields.StringField({ initial: () => foundry.utils.randomID() }),
          targetActor:    new fields.StringField({ initial: "" }),
          targetProvince: new fields.StringField({ initial: "" }),
          kind:           new fields.StringField({ initial: "" }),
          text:           new fields.StringField({ initial: "" }),
          agent:          new fields.StringField({ initial: "" }),    // agent unit that found it
          itemId:         new fields.StringField({ initial: "" }),    // the target's item this entry points at (empty for free-text secrets)
          name:           new fields.StringField({ initial: "" }),    // name as learned
          snapshot:       new fields.ObjectField({ initial: {} }),    // values as learned — deliberately not live
          treasury:       new fields.NumberField({ initial: 0, integer: true }),   // treasury this secret paid (trade secrets)
          tier:           new fields.StringField({ initial: "" }),    // "minor" / "major" when a higher operation rolled it on that lower list
          learnedAt:      new fields.NumberField({ initial: 0, integer: true }),   // turn number when learned/refreshed
          turn:           new fields.StringField({ initial: "" }),
        })),
        relations: new fields.ArrayField(new fields.SchemaField({
          id:    new fields.StringField({ initial: () => foundry.utils.randomID() }),
          name:  new fields.StringField({ initial: "" }),
          level: new fields.NumberField({ initial: 2, integer: true, min: 0, max: 4 }),
        })),
      }),

      // Rulers: { id, name, class, profBonus, personalTurnUsed }
      rulers: new fields.ArrayField(new fields.SchemaField({
        id:               new fields.StringField({ initial: () => foundry.utils.randomID() }),
        name:             new fields.StringField({ initial: "Ruler" }),
        rulerClass:       new fields.StringField({ initial: "" }),
        profBonus:        new fields.NumberField({ initial: 2, integer: true, min: 0 }),
        known:            new fields.BooleanField({ initial: false }),   // visible to limited viewers (intrigue targets)
        personalTurnUsed: new fields.BooleanField({ initial: false })
      }))
    };
  }

  // ---------------------------------------------------------------------------
  // Derived kingdom totals — all computed from owned items
  // ---------------------------------------------------------------------------

  /**
   * Full kingdom state derived from all items on this actor.
   * Returns:
   *   ratings       — { military, wealth, social, magic } from province + built assets
   *   upkeep        — { military, wealth, social, magic } total unit upkeep
   *   headroom      — ratings − upkeep per stat (negative = consequence)
   *   buildBonus    — { military, wealth, social, magic } bonus per 5 rating points
   *   provinces     — array of province summaries with dev load and magic remaining
   */
  computeState(items) {
    const provinces        = this._indexProvinces(items);
    const blockedIds       = this._collectBlockedIds(items);
    const provinceNameById = Object.fromEntries(
      Object.entries(provinces).map(([id, p]) => [id, p.item.name])
    );
    const ratings = zeroStats();
    const upkeep  = zeroStats();

    // Province base stats (active/legacy only)
    for (const { item } of Object.values(provinces)) {
      const d = item.system;
      if (d.buildState?.active !== false) {
        for (const stat of ["military", "wealth", "social"]) ratings[stat] += d.stats[stat] ?? 0;
      }
    }

    // Garrison assets: assetId → { name, slots }
    const garrisonAssetMap = new Map();
    for (const item of items) {
      if (item.type !== "kingdom-manager.asset") continue;
      const d = item.system;
      if (d.assetType !== "asset" || !d.buildState?.active || !d.unitSlots) continue;
      garrisonAssetMap.set(item.id, { name: item.name, slots: d.unitSlots });
    }

    // Explicit garrison assignment: units whose garrisonAssetId points to a valid garrison asset
    const garrisonedUnitMap = new Map();
    const garrisonUsed = new Map();
    for (const item of items) {
      if (item.type !== "kingdom-manager.asset") continue;
      const d = item.system;
      if (d.assetType !== "unit" || !d.buildState?.active || !d.garrisonAssetId) continue;
      if (!canGarrison(d)) continue;   // only garrison and army units can be housed; a stored link on any other unit is ignored
      const garrison = garrisonAssetMap.get(d.garrisonAssetId);
      if (!garrison) continue;
      const used = garrisonUsed.get(d.garrisonAssetId) ?? 0;
      if (used < garrison.slots) {
        garrisonedUnitMap.set(item.id, { assetId: d.garrisonAssetId, assetName: garrison.name });
        garrisonUsed.set(d.garrisonAssetId, used + 1);
      }
    }

    for (const item of items) {
      if (item.type !== "kingdom-manager.asset") continue;
      const d = item.system;
      if (d.assetType === "province") continue;

      const prov = provinces[d.provinceId];

      if (d.isUnit) {
        if (!d.buildState?.active) continue;
        if (!garrisonedUnitMap.has(item.id)) addStats(upkeep, d.stats, /* abs */ true);
        if (prov) prov.units.push(item);
      } else if (d.isObstacle) {
        // Obstacle drains ceil(level/2) from all stats ONLY if not blocking a specific asset
        if (!d.blockedAssetId) {
          const drain = Math.ceil((d.obstacleLevel ?? 0) / 2);
          for (const stat of STATS) upkeep[stat] += drain;
        }
      } else if (d.buildState?.active || d.isFeature) {   // resources, Mebhaighl sources and traits are never built: always in effect
        // A Mebhaighl source of level 0 is no source: it neither contributes nor costs upkeep
        if (!blockedIds.has(item.id) && !(d.assetType === "mebhaigl" && !(d.level > 0))) {
          addStats(ratings, d.stats);
          if (d.upkeep) addStats(upkeep, d.upkeep);
          if (prov) prov.devLoad += d.devCost ?? 0;
        }
        if (prov) prov.assets.push(item);
      }
    }

    const provinceList = this._buildProvinceList(provinces, ratings);

    // Atrocity upkeep penalty: 2 + floor(atrocity/4) to all stats
    const atrocity = this.atrocity ?? 0;
    if (atrocity > 0) {
      const penalty = 2 + Math.floor(atrocity / 4);
      for (const stat of STATS) upkeep[stat] += penalty;
    }

    for (const stat of STATS) ratings[stat] = Math.max(0, ratings[stat]);

    const buildBonus = zeroStats();
    const headroom   = zeroStats();
    for (const stat of STATS) {
      buildBonus[stat] = Math.floor(ratings[stat] / 5);
      headroom[stat]   = ratings[stat] - upkeep[stat];
    }

    const garrisonedUnitIds = new Set(garrisonedUnitMap.keys());
    return { ratings, upkeep, headroom, buildBonus, provinces: provinceList, garrisonedUnitIds, garrisonedUnitMap };
  }

  _indexProvinces(items) {
    const provinces = {};
    for (const item of items) {
      if (item.type !== "kingdom-manager.asset") continue;
      const d = item.system;
      if (d.assetType !== "province") continue;
      provinces[item.id] = {
        item,
        devLoad:        0,
        magicPotential: d.magicPotential,
        assets:         [],
        units:          [],
      };
    }
    return provinces;
  }

  _collectBlockedIds(items) {
    const blockedIds = new Set();
    for (const item of items) {
      if (item.type !== "kingdom-manager.asset") continue;
      if (item.system.assetType !== "obstacle") continue;
      if ((item.system.obstacleLevel ?? 0) > 0 && item.system.blockedAssetId)
        blockedIds.add(item.system.blockedAssetId);
    }
    return blockedIds;
  }

  /**
   * A Mebhaighl source never exceeds the magic its province has left (terrain magic minus what buildings use).
   * When a building takes magic and the source no longer fits, it is lowered — and stays lowered.
   * Runs on one client only (the active GM); safe to run repeatedly.
   */
  async enforceMebhaighlCaps() {
    const actor   = this.parent;
    const items   = actor.items.contents;
    const sources = items.filter(i => i.type === "kingdom-manager.asset" && i.system.assetType === "mebhaigl");
    if (!sources.length) return;
    const state = this.computeState(items);
    const lines = [];
    for (const source of sources) {
      const prov = state.provinces.find(p => p.id === source.system.provinceId);
      if (!prov) continue;                                        // not in a province yet: nothing to measure against
      const cap = Math.min(MEBHAIGL_MAX_LEVEL, prov.magicRemaining);
      const was = source.system.level ?? 0;
      if (was <= cap) continue;
      await source.update({ "system.level": cap });
      lines.push(cap > 0
        ? `${source.name} lowered from level ${was} to ${cap} (magic upkeep ${was} → ${cap}): ${prov.name} has only ${prov.magicRemaining} magic left.`
        : `${source.name} has run dry (level ${was} → 0, no longer a source): ${prov.name} has no magic left.`);
    }
    if (!lines.length) return;
    const t = this.turn;
    const tag = `[T${t.number}${t.label ? `|${t.label}` : ""}]`;
    await actor.update({ "system.turn.log": [...(t.log ?? []), ...lines.map(l => `${tag} ${l}`)] });
  }

  _buildProvinceList(provinces, ratings) {
    return Object.entries(provinces).sort((a, b) => (a[1].item.sort ?? 0) - (b[1].item.sort ?? 0)).map(([id, prov]) => {
      const magicRemaining = Math.max(0, prov.magicPotential - prov.devLoad);
      if (prov.item.system.buildState?.active !== false) ratings.magic += magicRemaining;
      return {
        id,
        item:           prov.item,
        name:           prov.item.name,
        terrain:        prov.item.system.terrain,
        stats:          prov.item.system.stats,
        magicPotential: prov.magicPotential,
        devLoad:        prov.devLoad,
        magicRemaining,
        assets:         prov.assets,
        units:          prov.units,
      };
    });
  }
}
