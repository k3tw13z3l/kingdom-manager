// scripts/sheets/AssetSheet.js

import { findJournal, findUpgradeTemplate } from "../helpers.js";
import { TERRAIN_TYPES, ASSET_TYPES, SECRECY_LEVELS, MEBHAIGL_MAX_LEVEL, OBSTACLE_STATS, OBSTACLE_TYPES, UNIT_RESOLVES, INTRIGUE_BONUS_TYPES, STATS, EXP_LEVEL, defaultSecrecy, canGarrison } from "../models/AssetItem.js";

const { ItemSheetV2 }               = foundry.applications.sheets;
const { HandlebarsApplicationMixin } = foundry.applications.api;

export class AssetSheet extends HandlebarsApplicationMixin(ItemSheetV2) {

  static DEFAULT_OPTIONS = {
    classes:  ["kingdom-manager", "asset-sheet"],
    position: { width: 480, height: 580 },
    window:   { resizable: true },
    form:     { handler: AssetSheet._onFormChange, submitOnChange: true },
    actions:  { clearJournal: AssetSheet._clearJournal, clearUpgrade: AssetSheet._clearUpgrade },
  };

  static PARTS = {
    body: { template: "modules/kingdom-manager/templates/asset-sheet.hbs" }
  };

  static async _onFormChange(event, form, formData) {
    const data = foundry.utils.expandObject(formData.object);

    // Skip isAgent — handled by direct change listener
    if (data.system !== undefined) delete data.system.isAgent;
    // The journal field only displays the journal's name; the id is set by dropping or clearing, never by the form
    if (data.system !== undefined) delete data.system.journalId;

    // Changing the asset or unit type moves the Secrecy label to the new type's default, unless the label was set by hand
    // (it still is the old type's default) or is changed in this same edit
    if (data.system !== undefined) {
      const cur  = this.item.system;
      const next = { assetType: data.system.assetType ?? cur.assetType, unitType: data.system.unitType ?? cur.unitType };
      const typeChanged  = next.assetType !== cur.assetType || (next.assetType === "unit" && (next.unitType ?? "army") !== (cur.unitType ?? "army"));
      const labelChanged = data.system.secrecy !== undefined && data.system.secrecy !== cur.secrecy;
      if (typeChanged && !labelChanged && cur.secrecy === defaultSecrecy(cur)) data.system.secrecy = defaultSecrecy(next);
      // A unit that can no longer be garrisoned leaves the building it was housed in
      if (typeChanged && cur.garrisonAssetId && !canGarrison({ assetType: next.assetType, unitType: next.unitType })) data.system.garrisonAssetId = "";
    }

    // A Mebhaighl source never exceeds the magic its province has left
    if (this.item.system.assetType === "mebhaigl" && data.system?.level !== undefined) {
      const { mebhaighlCap } = this._mebhaighlLimits();
      data.system.level = Math.max(0, Math.min(mebhaighlCap, Math.round(Number(data.system.level) || 0)));
    }

    // Choosing a named obstacle type fixes the stat it is checked against
    if (OBSTACLE_TYPES[data.system?.obstacleType]?.stat)
      data.system.obstacleStat = OBSTACLE_TYPES[data.system.obstacleType].stat;

    // Parse stat fields — "-" or empty → null, otherwise integer
    if (data.system?.stats) {
      for (const stat of STATS) {
        const raw = data.system.stats[stat];
        if (raw === "-" || raw === "" || raw === null || raw === undefined) {
          data.system.stats[stat] = null;
        } else {
          const n = parseInt(raw, 10);
          data.system.stats[stat] = isNaN(n) ? null : n;
        }
      }
    }

    // The whole form is submitted on every change, so experience, mercenary and the ancestry match are always in `data`:
    // only react to a real change of one of them, otherwise every edit would overwrite a hand-edited Social, Wealth or Level.
    // A real change moves the upkeep by what it costs, from the value on the sheet, so a hand edit survives it:
    // experience sets Wealth (tier + the experience bonus), mercenary adds or removes 1 Social, and sharing a ruler's
    // ancestry removes 2 Social (and 2 off the Social muster check while the unit is not mustered), none adds them back.
    const sys = this.item.system;
    if (data.system !== undefined && sys.assetType === "unit") {
      const changingExp   = data.system.experience !== undefined && data.system.experience !== sys.experience;
      const changingMerc  = data.system.mercenary  !== undefined && !!data.system.mercenary !== !!sys.mercenary;
      const changingMatch = data.system.raceMatch  !== undefined && !!data.system.raceMatch !== !!sys.raceMatch;
      // An army unit's level follows its experience
      if (changingExp && (sys.unitType ?? "army") === "army") data.system.level = EXP_LEVEL[data.system.experience] ?? 1;
      if ((changingExp || changingMerc || changingMatch) && sys.warfareActorId) {
        const shownSocial = data.system.stats ? data.system.stats.social : sys.stats?.social;   // what the form shows now
        data.system.stats = data.system.stats ?? {};
        if (changingExp) {
          const EXP_WEALTH = { levy: 0, regular: 0, veteran: 1, elite: 2, superElite: 3 };
          data.system.stats.wealth = (sys.tier ?? 1) + (EXP_WEALTH[data.system.experience] ?? 0);
        }
        const matchDelta = changingMatch ? (data.system.raceMatch ? -2 : 2) : 0;
        const socialDelta = (changingMerc ? (data.system.mercenary ? 1 : -1) : 0) + matchDelta;
        if (socialDelta) {
          const social = Math.max(0, (shownSocial ?? 0) + socialDelta);
          data.system.stats.social = social > 0 ? social : null;
        }
        // The Social muster check carries the same 2 (see _onDropWarfareUnit); a check already passed stays as rolled
        if (matchDelta && !sys.buildState?.active)
          data.system.buildState = { checks: foundry.utils.deepClone(sys.buildState?.checks ?? []).map(c =>
            c.stat === "social" && !c.passed ? { ...c, dc: Math.max(1, c.dc + matchDelta) } : c) };
      }
    }

    await this.document.update(data);
  }

  _onRender(context, options) {
    super._onRender?.(context, options);

    // Apply dark mode
    try {
      const dark = game.settings.get("kingdom-manager", "darkMode");
      const bg = dark ? "#1e1e22" : "";
      this.element.classList.toggle("km-dark", dark);
      const wc = this.element.querySelector(".window-content") ?? this.element.closest(".window-content");
      if (wc) wc.style.background = bg;
      this.element.style.background = dark ? "rgb(11, 10, 19)" : "";
    } catch (e) { console.warn("Kingdom Manager | dark mode", e); }   // styling only: never stop the render

    // A journal link saved as the journal's name (older bug) is turned back into its id
    const journal = findJournal(this.item.system.journalId);
    if (journal && journal.id !== this.item.system.journalId && this.item.isOwner) this.item.update({ "system.journalId": journal.id });

    if (this._assetListenersAttached) return;
    this._assetListenersAttached = true;

    // The sheet's window element outlives a close, so every listener added here is removed again in _onClose
    const win = this.element.parentElement ?? this.element;
    this._winListeners = [];
    const on = (type, fn) => { win.addEventListener(type, fn); this._winListeners.push([win, type, fn]); };

    on("dragover", (event) => {
      if (event.dataTransfer?.types?.includes("text/plain") ||
          event.dataTransfer?.types?.includes("application/x-km-sort")) event.preventDefault();
    });
    on("drop", async (event) => {
      // Only handle drops within this specific sheet's element
      if (!this.element?.contains(event.target)) return;
      event.preventDefault();

      // Upgrade target — accept km-sort drags (from kingdom sheet) or standard item drags
      if (event.target.closest(".km-upgrade-input")) {
        const kmId = event.dataTransfer.getData("application/x-km-sort");
        if (kmId) {
          // Kingdom-sheet drag — link an already-embedded WIP as upgrade target
          const dropped = this.item.parent?.items?.get(kmId);
          if (!dropped || dropped.system.assetType !== this.item.system.assetType || dropped.id === this.item.id) return;
          // Set both directions so buildProvinceData and _km_activateAsset both work
          await this.item.update({ "system.upgradeTargetId": dropped.id });
          if (!dropped.system.buildState?.active) {
            await dropped.update({ "system.upgradeTargetId": this.item.id });
          }
          ui.notifications.info(`Upgrade target set to ${dropped.name}.`);
          return;
        }
        // Sidebar / compendium item drag — store as potential-upgrade reference only.
        // Actual WIP creation with proper build checks happens via "Begin Build" in the kingdom sheet.
        let data;
        try { data = JSON.parse(event.dataTransfer.getData("text/plain")); } catch(e) { return; }
        if (data?.type !== "Item") return;
        const uuid = data.uuid;
        if (!uuid) return;

        let source;
        try { source = await fromUuid(uuid); } catch(e) { return; }
        if (!source || source.type !== "kingdom-manager.asset" || source.system?.assetType !== this.item.system.assetType) {
          ui.notifications.warn(`Only ${this.item.system.assetType} items can be set as an upgrade target.`);
          return;
        }
        if (source.id === this.item.id) return;
        await this.item.update({ "system.upgradeTargetId": source.id });
        ui.notifications.info(`Upgrade target set to ${source.name}. Use "Begin Build" in the kingdom sheet to start building.`);
        return;
      }

      let data;
      try { data = JSON.parse(event.dataTransfer.getData("text/plain")); } catch(e) { return; }
      if (data?.type === "JournalEntry") {
        const id = data.uuid?.split(".").pop() ?? data.id;
        if (!id) return;
        if (!game.journal?.has(id)) return ui.notifications.warn("Only a journal from this world can be linked: import it from the compendium first.");
        await this.item.update({ "system.journalId": id });
        ui.notifications.info("Journal linked.");
      }
    });

    on("click", async (event) => {
      // Click on journal input → open the journal
      const journalInput = event.target.closest(".km-journal-input");
      if (journalInput && this.item.system.journalId) {
        const journal = findJournal(this.item.system.journalId);
        if (journal) journal.sheet.render({ force: true });
        else ui.notifications.warn("The linked journal no longer exists. Drop it on the Journal field again.");
        return;
      }
      const editEl = event.target.closest("[data-edit]");
      if (!editEl || event.target.closest("[data-action]")) return;
      const field   = editEl.dataset.edit;
      const current = field === "img" ? this.document.img : foundry.utils.getProperty(this.document, field);
      new foundry.applications.apps.FilePicker.implementation({
        type: "image", current: current ?? "",
        callback: async path => field === "img"
          ? this.document.update({ img: path })
          : this.document.update({ [field]: path })
      }).render(true);
    });
  }

  async _onClose(options) {
    await super._onClose(options);
    for (const [target, type, fn] of this._winListeners ?? []) target.removeEventListener(type, fn);
    this._winListeners = [];
    this._assetListenersAttached = false;
  }

  static async _clearJournal(event, target) {
    await this.item.update({ "system.journalId": "" });
  }

  static async _clearUpgrade(event, target) {
    await this.item.update({ "system.upgradeTargetId": "" });
  }



  /** The highest level this Mebhaighl source may have: 5, or the magic its province has left if that is less. */
  _mebhaighlLimits() {
    const actor = this.item.parent;
    let mebhaighlCap = MEBHAIGL_MAX_LEVEL, provinceMagic = null;
    if (actor?.system.computeState) {
      const prov = actor.system.computeState(actor.items.contents).provinces.find(p => p.id === this.item.system.provinceId);
      if (prov) { provinceMagic = prov.magicRemaining; mebhaighlCap = Math.min(MEBHAIGL_MAX_LEVEL, prov.magicRemaining); }
    }
    return { mebhaighlCap, provinceMagic };
  }

  async _prepareContext(options) {
    const ctx        = await super._prepareContext(options);
    const sys        = this.item.system;
    const isProvince  = sys.assetType === "province";
    const isUnit      = sys.assetType === "unit";
    const isObstacle  = sys.assetType === "obstacle";
    const isAsset     = sys.assetType === "asset";
    const isResource  = sys.assetType === "resource";
    const isMebhaigl  = sys.assetType === "mebhaigl";
    const isTrait     = sys.assetType === "trait";
    const isBuilt     = isAsset || isMebhaigl;     // built through checks, with a contribution and upkeep
    const isFeature   = isResource || isMebhaigl || isTrait;
    const hasSecrecy  = !isProvince && !isObstacle;
    const isArmyUnit  = isUnit && sys.unitType === "army";
    const canUpgrade  = isAsset || sys.assetType === "mebhaigl" || (isUnit && sys.unitType !== "army");

    const terrainOptions = Object.entries(TERRAIN_TYPES).map(([key, t]) => ({
      value: key,
      label: `${t.label} (move ${t.moveCost}, magic ${t.magicPotential})`
    }));

    const assetTypeOptions = Object.entries(ASSET_TYPES).map(([key, t]) => ({
      value: key, label: t.label
    }));

    const obstacleStatOptions = Object.entries(OBSTACLE_STATS).map(([key, label]) => ({
      value: key, label
    }));

    const unitTypeOptions = [
      { value: "army",      label: "Army (can occupy garrison slots)" },
      { value: "assassin",  label: "Assassin" },
      { value: "bodyguard", label: "Bodyguard" },
      { value: "diplomat",  label: "Diplomat" },
      { value: "garrison",  label: "Garrison (can occupy garrison slots)" },
      { value: "guardsman", label: "Guardsman" },
      { value: "magistrate", label: "Magistrate" },
      { value: "merchant",  label: "Merchant" },
      { value: "prophet",   label: "Prophet" },
      { value: "sage",      label: "Sage" },
      { value: "spy",       label: "Spy" },
      { value: "warden",    label: "Warden" },
    ];

    // What this unit's bonus means: the obstacle type its unit type resolves, an intrigue bonus, or the legacy stat
    const resolveType = isUnit ? UNIT_RESOLVES[sys.unitType ?? "army"] : null;
    const unitRole = {
      resolveLabel: resolveType ? `${OBSTACLE_TYPES[resolveType].label} (${OBSTACLE_STATS[OBSTACLE_TYPES[resolveType].stat]})` : "",
      hasResolve:   !!resolveType,
      hasIntrigue:  isUnit && INTRIGUE_BONUS_TYPES.includes(sys.unitType),
      legacy:       isUnit && !resolveType && !INTRIGUE_BONUS_TYPES.includes(sys.unitType),
    };

    const unitFeatureStatOptions = [
      { value: "military", label: "Military" },
      { value: "wealth",   label: "Wealth" },
      { value: "social",   label: "Social" },
      { value: "magic",    label: "Magic" },
    ];

    const allStatDefs = [
      { key: "military", icon: "fas fa-shield-alt", label: "Military" },
      { key: "wealth",   icon: "fas fa-coins",      label: "Wealth" },
      { key: "social",   icon: "fas fa-users",      label: "Social" },
      { key: "magic",    icon: "fas fa-magic",      label: "Magic" },
    ];
    const statDefs = isProvince ? allStatDefs.slice(0, 3) : allStatDefs;

    // For obstacles: any active asset/unit of the domain can be blocked, e.g. a captured agent abroad.
    // Those in the obstacle's own province come first.
    let blockableOptions = [];
    if (isObstacle && this.item.parent) {
      const provinceId = sys.provinceId;
      // Find the province name for location-based matching
      const province = this.item.parent.items?.find(i =>
        i.type === "kingdom-manager.asset" && i.system.assetType === "province" && i.id === provinceId
      );
      const provinceName = province?.name ?? "";

      blockableOptions = (this.item.parent.items?.contents ?? [])
        .filter(i => {
          if (i.type !== "kingdom-manager.asset") return false;
          if (!["asset","unit"].includes(i.system.assetType)) return false;
          if (!i.system.buildState?.active) return false;
          return true;
        })
        .map(i => {
          const here = (provinceId && i.system.provinceId === provinceId) || (provinceName && i.system.location === provinceName);
          const where = i.system.location ? `, ${i.system.location}` : "";
          return { here, value: i.id, label: `${i.name} (${i.system.assetType}${where})` };
        })
        .sort((a, b) => Number(b.here) - Number(a.here));
    }

    const experienceOptions = [
      { value: "levy",       label: "Levy" },
      { value: "regular",    label: "Regular" },
      { value: "veteran",    label: "Veteran (+1 Wealth)" },
      { value: "elite",      label: "Elite (+2 Wealth)" },
      { value: "superElite", label: "Super-Elite (+3 Wealth)" },
    ];

    return {
      ...ctx,
      item:               this.item,
      system:             sys,
      isProvince, isUnit, isObstacle, isAsset, isBuilt, isResource, isMebhaigl, isTrait, isFeature, hasSecrecy, isArmyUnit, canUpgrade,
      ...(isMebhaigl ? this._mebhaighlLimits() : {}),
      secrecyOptions: Object.entries(SECRECY_LEVELS).map(([value, label]) => ({ value, label })),
      experienceOptions,
      terrainOptions,
      assetTypeOptions,
      obstacleStatOptions,
      unitTypeOptions,
      unitFeatureStatOptions,
      obstacleTypeOptions: Object.entries(OBSTACLE_TYPES).map(([value, t]) => ({ value, label: t.stat ? `${t.label} (${OBSTACLE_STATS[t.stat]})` : t.label })),
      unitRole,
      statDefs,
      blockableOptions,
      obstacleDC:         sys.obstacleDC,
      requiredChecks:     sys.requiredChecks,
      journalName:        sys.journalId ? (findJournal(sys.journalId)?.name ?? sys.journalId) : "",
      upgradeName:        sys.upgradeTargetId
        ? (this.item.parent?.items?.get(sys.upgradeTargetId)?.name ?? findUpgradeTemplate(sys.upgradeTargetId)?.name ?? sys.upgradeTargetId)
        : "",
    };
  }
}
