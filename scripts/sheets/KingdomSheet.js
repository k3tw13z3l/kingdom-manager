// scripts/sheets/KingdomSheet.js

import { STATS, STAT_LABELS, STAT_SHORT, zeroStats, ASSET_TYPES, MEBHAIGL_MAX_LEVEL, EXP_LEVEL, OBSTACLE_TYPES, INTRIGUE_BONUS_TYPES, unitResolvesTypes, unitFeatureInfo, canGarrison } from "../models/AssetItem.js";
import { INTRIGUE_CATEGORIES, INTRIGUE_ACTIONS, INTRIGUE_OUTCOMES, RELATION_LEVELS, intrigueAction, SECRET_KINDS, buildSecretGroups, discoveredTargets, obstacleDomain, inDomain, revealIntel, createObstacle, agentMishap, OBSTACLE_EFFECTS, obstacleVariants, knownBuildings, computeIntrigueDC, intrigueTargets, kingdomProvinces, eligibleAgents, revealableItems, revealSecrets } from "../intrigue.js";
import { currentCalendarLabel, turnTag, parseLogEntry, LOG_PAGE_SIZE, findJournal, findUpgradeTemplate, loadUpgradeTemplate } from "../helpers.js";

const { ActorSheetV2 }                        = foundry.applications.sheets;
const { HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const esc = foundry.utils.escapeHTML ?? (t => t);


export class KingdomSheet extends HandlebarsApplicationMixin(ActorSheetV2) {

  static DEFAULT_OPTIONS = {
    classes:  ["kingdom-manager", "kingdom-sheet"],
    position: { width: 980, height: 820 },
    window:   { resizable: true },
    viewPermission: CONST.DOCUMENT_OWNERSHIP_LEVELS.LIMITED,
    form:     { submitOnChange: true },
    actions: {
      nextTurn:         KingdomSheet._km_nextTurn,
      removeRuler:      KingdomSheet._km_removeRuler,
      toggleRulerKnown: KingdomSheet._km_toggleRulerKnown,
      refreshRuler:     KingdomSheet._km_refreshRuler,
      addLogEntry:      KingdomSheet._km_addLogEntry,
      removeLogEntry:   KingdomSheet._km_removeLogEntry,
      addIntrigueOp:    KingdomSheet._km_addIntrigueOp,
      setIntrigueOutcome: KingdomSheet._km_setIntrigueOutcome,
      rollIntrigue:     KingdomSheet._km_rollIntrigue,
      removeIntrigueOp: KingdomSheet._km_removeIntrigueOp,
      recordSecret:     KingdomSheet._km_recordSecret,
      revealSecrets:    KingdomSheet._km_revealSecrets,
      removeSecret:     KingdomSheet._km_removeSecret,
      addRelation:      KingdomSheet._km_addRelation,
      shiftRelation:    KingdomSheet._km_shiftRelation,
      removeRelation:   KingdomSheet._km_removeRelation,
      exportLog:        KingdomSheet._km_exportLog,
      importLog:        KingdomSheet._km_importLog,
      editItem:         KingdomSheet._km_editItem,
      deleteItem:       KingdomSheet._km_deleteItem,
      toggleBuildCheck: KingdomSheet._km_toggleBuildCheck,
      activateAsset:    KingdomSheet._km_activateAsset,
      startUpgrade:     KingdomSheet._km_startUpgrade,
      degarrison:       KingdomSheet._km_degarrison,
      accumulateWealth: KingdomSheet._km_accumulateWealth,
      toggleDomainTurn: KingdomSheet._km_toggleDomainTurn,
    }
  };

  static PARTS = {
    body: { template: "modules/kingdom-manager/templates/kingdom-sheet.hbs", scrollable: [""] }
  };

  static CLASS_STATS = {
    military: ["barbarian","fighter","paladin","ranger"],
    wealth:   ["bard","rogue"],
    social:   ["bard","cleric","druid","monk"],
    magic:    ["druid","sorcerer","warlock","wizard"],
  };

  // ── Lifecycle ──────────────────────────────────────────────────────────────

  /**
   * Foundry renders a document sheet read-only (all form fields disabled, ApplicationV2#_toggleDisabled) unless the
   * user meets editPermission — Owner by default. Intrigue is a domain action open to Observers (their writes are
   * proxied to the GM), so keep its controls usable. Controls that are disabled on purpose carry data-locked.
   */
  _keepIntrigueUsable() {
    for (const el of this.element?.querySelectorAll(".km-intrigue button, .km-intrigue select, .km-intrigue input") ?? []) {
      el.classList.add("always-interactive");
      if (!el.hasAttribute("data-locked")) el.disabled = false;
    }
  }

  _toggleDisabled(disabled) {
    super._toggleDisabled(disabled);
    if (disabled) this._keepIntrigueUsable();
  }

  _onRender(context, options) {
    super._onRender?.(context, options);

    // Apply dark mode — this.element is window-content
    try {
      const dark = game.settings.get("kingdom-manager", "darkMode");
      this.element.classList.toggle("km-dark", dark);
      // Also apply to parent app window so scrollbar area is dark
      if (this.element.parentElement) {
        this.element.parentElement.style.background = dark ? "#1e1e22" : "";
      }
    } catch (e) { console.warn("Kingdom Manager | dark mode", e); }   // styling only: never stop the render

    this._keepIntrigueUsable();

    // Progressive loading of older turn-log entries on scroll
    const logBox = this.element.querySelector(".km-log-entries");
    if (logBox) {
      logBox.addEventListener("scroll", () => {
        if (logBox.scrollTop + logBox.clientHeight < logBox.scrollHeight - 80) return;
        const log   = this.document.system.turn.log ?? [];
        const shown = logBox.querySelectorAll(".km-log-row").length;
        if (shown >= log.length) return;
        const frag = document.createDocumentFragment();
        for (let i = shown; i < Math.min(shown + LOG_PAGE_SIZE, log.length); i++) {
          const idx = log.length - 1 - i;
          const { tag, text, resultClass } = parseLogEntry(log[idx]);
          const row = document.createElement("div");
          row.className = "km-log-row";
          row.innerHTML = `<div class="km-log-head"><span class="km-log-turn">${esc(tag)}</span>
            <button type="button" data-action="removeLogEntry" data-log-index="${idx}" class="km-btn-icon km-log-remove">
            <i class="fas fa-times" aria-hidden="true"></i></button></div>
            <div class="km-log-text ${resultClass}">${esc(text)}</div>`;
          frag.append(row);
        }
        logBox.append(frag);
      });
    }

    // Make sortable rows draggable on every render (DOM is recreated each render)
    for (const el of this.element.querySelectorAll(".km-asset-row[data-item-id], .km-province-block[data-item-id], .km-unit-row[data-item-id]")) {
      el.setAttribute("draggable", "true");
    }

    // Hooks and DOM listeners only need to be attached once — guard with a flag.
    if (this._listenersAttached) return;
    this._listenersAttached = true;

    const debouncedRender = foundry.utils.debounce(() => this.render(), 50);
    const onItemChange = (item) => { if (item.parent?.id === this.document.id) { this._stateCache = null; debouncedRender(); } };
    this._itemUpdateHook  = Hooks.on("updateItem",  onItemChange);
    this._itemDeleteHook  = Hooks.on("deleteItem",  onItemChange);
    this._itemCreateHook  = Hooks.on("createItem",  onItemChange);
    // A limited view also shows what *other* kingdoms discovered about this one, so it must refresh when they change.
    this._actorUpdateHook = Hooks.on("updateActor", (actor) => {
      if (actor.id === this.document.id || (this._limitedView && actor.type === "kingdom-manager.kingdom")) debouncedRender();
    });

    // Attach delegated listeners to the persistent outer window (survives re-renders)
    // The sheet's window element outlives a close, so every listener added here is removed again in _onClose
    const win = this.element.parentElement ?? this.element;
    this._winListeners = [];
    const on = (type, fn) => { win.addEventListener(type, fn); this._winListeners.push([win, type, fn]); };

    on("click", async (event) => {
      if (!this.element?.contains(event.target)) return;
      // Province collapse toggle — skip if clicking action buttons or journal links
      const provToggle = event.target.closest(".km-prov-toggle");
      if (provToggle && !event.target.closest(".km-prov-actions") && !event.target.closest(".km-journal-link")) {
        const provId  = provToggle.dataset.provId;
        const body    = win.querySelector(`#provbody-${provId}`);
        const chevron = provToggle.querySelector(".km-prov-chevron");
        if (body) {
          const collapsed = body.classList.toggle("km-collapsed");
          chevron?.classList.toggle("km-prov-chevron-open",   !collapsed);
          chevron?.classList.toggle("km-prov-chevron-closed",  collapsed);
        }
        return;
      }

      // Book icon click → open linked journal
      const journalLink = event.target.closest(".km-journal-link[data-journal-id]");
      if (journalLink) {
        const journal = findJournal(journalLink.dataset.journalId);
        if (journal) journal.sheet.render({ force: true });
        else ui.notifications.warn("The linked journal no longer exists. Open the asset and drop the journal on its Journal field again.");
        return;
      }

      // Description chevron toggle
      const toggle = event.target.closest(".km-desc-toggle");
      if (toggle) {
        const el     = win.querySelector("#" + toggle.dataset.target);
        if (el) el.classList.toggle("open");
        const isOpen = toggle.classList.toggle("open");
        // Also show/hide the potential-upgrade row for this item
        const itemId = (toggle.dataset.target ?? "").replace("desc-", "");
        const upgPot  = win.querySelector(`#upgpot-${itemId}`);
        if (upgPot) upgPot.style.display = isOpen ? "block" : "none";
        return;
      }
      // Army unit name → open linked warfare actor sheet
      const warfareLink = event.target.closest(".km-unit-warfare-link");
      if (warfareLink) {
        const row     = warfareLink.closest("[data-warfare-actor-id]");
        const actorId = row?.dataset.warfareActorId;
        if (actorId) {
          const actor = game.actors?.get(actorId);
          if (actor) actor.sheet.render({ force: true });
        }
        return;
      }

      // Ruler portrait/name → open linked actor sheet
      const rulerEl = event.target.closest(".km-rc-portrait, .km-rc-name");
      if (rulerEl) {
        const card  = rulerEl.closest("[data-ruler-id]");
        const ruler = this.document.system.rulers?.find(r => r.id === card?.dataset.rulerId);
        const actor = ruler ? game.actors?.find(a => a.name === ruler.name) : null;
        if (actor) actor.sheet.render({ force: true });
        return;
      }
      // Roll/resolve buttons (spans, not buttons, to bypass Foundry's stopPropagation)
      const kmBtn = event.target.closest("[data-km-action]");
      if (kmBtn) {
        const action = kmBtn.dataset.kmAction;
        if (action === "rollBuildCheck")  await KingdomSheet._km_rollBuildCheck.call(this, event, kmBtn);
        if (action === "resolveObstacle") await KingdomSheet._km_resolveObstacle.call(this, event, kmBtn);
        return;
      }
      // Image picker
      const editEl = event.target.closest("[data-edit]");
      if (editEl && !event.target.closest("[data-action]")) {
        const field   = editEl.dataset.edit;
        const current = field === "img" ? this.document.img : foundry.utils.getProperty(this.document, field);
        new foundry.applications.apps.FilePicker.implementation({
          type: "image", current: current ?? "",
          callback: path => field === "img" ? this.document.update({ img: path }) : this.document.update({ [field]: path })
        }).render(true);
        return;
      }
    });

    // Ruler personal turn checkbox + garrison asset selector
    on("change", async (event) => {
      if (!this.element?.contains(event.target)) return;
      const cb = event.target.closest(".km-rc-checkbox input[type=checkbox]");
      if (cb) {
        const rulers = foundry.utils.deepClone(this.document.system.rulers);
        const ruler  = rulers.find(r => r.id === cb.dataset.rulerId);
        if (ruler) ruler.personalTurnUsed = cb.checked;
        await this.document.update({ "system.rulers": rulers });
        return;
      }
    });

    this._attachSortListeners(win);
  }

  _attachSortListeners(win) {
    // Same helper as in _onRender: registered on the window and tracked so _onClose removes it
    const on = (type, fn) => { win.addEventListener(type, fn); this._winListeners.push([win, type, fn]); };

    let _dragId = null;
    const ROW_SEL = ".km-asset-row[data-item-id], .km-province-block[data-item-id], .km-unit-row[data-item-id]";

    on("dragstart", (ev) => {
      if (!this.element?.contains(ev.target)) return;
      if (!game.user.isGM) return;
      if (ev.target.closest("button, a, input, [data-action], [data-km-action]")) return;
      const row = ev.target.closest(ROW_SEL);
      if (!row) return;
      _dragId = row.dataset.itemId;
      ev.dataTransfer.setData("application/x-km-sort", _dragId);
      ev.dataTransfer.effectAllowed = "move";
      row.classList.add("km-drag-source");
    });

    on("dragend", () => {
      _dragId = null;
      for (const el of win.querySelectorAll(".km-drag-source, .km-drop-above, .km-drop-below")) {
        el.classList.remove("km-drag-source", "km-drop-above", "km-drop-below");
      }
      win.querySelector(".km-drop-zone")?.classList.remove("km-drag-over");
      for (const el of win.querySelectorAll(".km-garrison-drag-over")) el.classList.remove("km-garrison-drag-over");
    });

    const isEligibleForGarrison = (item) => canGarrison(item?.system);

    on("dragover", (ev) => {
      if (!this.element?.contains(ev.target)) return;
      if (!_dragId) return;
      // Garrison slot drop target (has priority over sort logic)
      const garrisonSlot = ev.target.closest(".km-garrison-slot");
      if (garrisonSlot) {
        const source = this.document.items.get(_dragId);
        const asset  = this.document.items.get(garrisonSlot.dataset.itemId);
        if (isEligibleForGarrison(source) && garrisonSlot.dataset.itemId !== _dragId &&
            this._sameProvince(source, asset)) {
          ev.preventDefault();
          for (const el of win.querySelectorAll(".km-garrison-drag-over")) el.classList.remove("km-garrison-drag-over");
          garrisonSlot.classList.add("km-garrison-drag-over");
        }
        return;
      }
      for (const el of win.querySelectorAll(".km-garrison-drag-over")) el.classList.remove("km-garrison-drag-over");
      const source = this.document.items.get(_dragId);
      const isGarrisonUnit = source?.system.assetType === "unit" && source?.system.unitType === "garrison";
      const dropZone = ev.target.closest(".km-drop-zone");
      if (dropZone) {
        if (source?.system.assetType === "unit" && !isGarrisonUnit) { ev.preventDefault(); dropZone.classList.add("km-drag-over"); }
        return;
      }
      const target = ev.target.closest(ROW_SEL);
      if (!target || target.dataset.itemId === _dragId) return;
      if (isGarrisonUnit) {
        const tgtItem = this.document.items.get(target.dataset.itemId);
        const tgtProv = target.classList.contains("km-province-block")
          ? target.dataset.itemId
          : (tgtItem?.system.assetType === "province" ? tgtItem.id : tgtItem?.system.provinceId ?? "");
        if (tgtProv !== source.system.provinceId) return;
      }
      ev.preventDefault();
      win.querySelector(".km-drop-zone")?.classList.remove("km-drag-over");
      for (const el of win.querySelectorAll(".km-drop-above, .km-drop-below")) {
        el.classList.remove("km-drop-above", "km-drop-below");
      }
      const rect = target.getBoundingClientRect();
      target.classList.add(ev.clientY < rect.top + rect.height / 2 ? "km-drop-above" : "km-drop-below");
    });

    on("dragleave", (ev) => {
      if (!this.element?.contains(ev.target)) return;
      const garrisonSlot = ev.target.closest?.(".km-garrison-slot");
      if (garrisonSlot) { garrisonSlot.classList.remove("km-garrison-drag-over"); return; }
      const dropZone = ev.target.closest?.(".km-drop-zone");
      if (dropZone) { dropZone.classList.remove("km-drag-over"); return; }
      const target = ev.target.closest?.(ROW_SEL);
      if (target) target.classList.remove("km-drop-above", "km-drop-below");
    });

    on("drop", async (ev) => {
      if (!this.element?.contains(ev.target)) return;
      const sortId = ev.dataTransfer.getData("application/x-km-sort");
      if (!sortId) return;
      ev.preventDefault();

      const source = this.document.items.get(sortId);
      if (!source) return;

      // Drop onto a garrison slot asset → assign garrison
      const garrisonSlot = ev.target.closest(".km-garrison-slot");
      if (garrisonSlot) {
        for (const el of win.querySelectorAll(".km-garrison-drag-over")) el.classList.remove("km-garrison-drag-over");
        if (isEligibleForGarrison(source)) await this._km_assignGarrison(source, garrisonSlot.dataset.itemId);
        return;
      }

      // Drop onto the units panel drop zone → unstation the unit
      if (ev.target.closest(".km-drop-zone")) {
        if (source.system.assetType !== "unit") return;
        if (source.system.unitType === "garrison") {
          ui.notifications.warn(`${source.name} is a garrison unit and cannot leave its province.`);
          return;
        }
        if (!claimedProvinces(this.document.items).isStationed(source)) return; // already unstationed
        await this.document.updateEmbeddedDocuments("Item", [{
          _id: sortId, "system.provinceId": "", "system.location": ""
        }]);
        return;
      }

      const targetEl = ev.target.closest(ROW_SEL);
      if (!targetEl || targetEl.dataset.itemId === sortId) return;

      const rect = targetEl.getBoundingClientRect();
      const sortBefore = ev.clientY < rect.top + rect.height / 2;
      const target = this.document.items.get(targetEl.dataset.itemId);
      if (!target) return;

      const srcIsProvince = source.system.assetType === "province";
      const tgtIsProvince = target.system.assetType === "province";
      const tgtIsUnitPanel = targetEl.classList.contains("km-unit-row");

      // Dragging a province onto a non-province doesn't make sense
      if (srcIsProvince && !tgtIsProvince) return;

      if (srcIsProvince) {
        // Province reorder: sort among all provinces
        const group = this.document.items.filter(i =>
          i.type === "kingdom-manager.asset" && i.system.assetType === "province"
        ).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));

        const reordered = group.filter(i => i.id !== sortId);
        const targetIdx = reordered.findIndex(i => i.id === target.id);
        if (targetIdx === -1) return;
        reordered.splice(sortBefore ? targetIdx : targetIdx + 1, 0, source);

        const updates = reordered
          .map((item, idx) => ({ item, sort: (idx + 1) * 100000 }))
          .filter(({ item, sort }) => (item.sort ?? 0) !== sort);
        await this.document.updateEmbeddedDocuments("Item", updates.map(({ item, sort }) => ({ _id: item.id, sort })));
        return;
      }

      // Unit dropped onto units panel → reorder among unstationed units, unstation if needed
      if (tgtIsUnitPanel) {
        const claimed = claimedProvinces(this.document.items);
        const panelGroup = this.document.items.filter(i =>
          i.type === "kingdom-manager.asset" &&
          i.system.assetType === "unit" &&
          i.system.buildState?.active &&
          !claimed.ids.has(i.system.provinceId) &&
          !claimed.names.has(i.system.location) &&
          i.id !== sortId
        ).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));

        const targetIdx = panelGroup.findIndex(i => i.id === target.id);
        if (targetIdx === -1) return;
        panelGroup.splice(sortBefore ? targetIdx : targetIdx + 1, 0, source);

        const updates = panelGroup
          .map((item, idx) => ({ item, sort: (idx + 1) * 100000 }))
          .filter(({ item, sort }) => (item.sort ?? 0) !== sort)
          .map(({ item, sort }) => ({ _id: item.id, sort }));

        if (claimed.isStationed(source)) {
          if (source.system.unitType === "garrison") {
            ui.notifications.warn(`${source.name} is a garrison unit and cannot leave its province.`);
            return;
          }
          const srcEntry = updates.find(u => u._id === sortId);
          if (srcEntry) { srcEntry["system.provinceId"] = ""; srcEntry["system.location"] = ""; }
          else updates.push({ _id: sortId, "system.provinceId": "", "system.location": "" });
        }

        if (updates.length) await this.document.updateEmbeddedDocuments("Item", updates);
        return;
      }

      // Asset/unit drop onto a province block or an asset/unit inside a province
      const destProvinceId = tgtIsProvince ? target.id : target.system.provinceId;
      const srcProvinceId = source.system.provinceId;

      const destGroup = this.document.items.filter(i =>
        i.type === "kingdom-manager.asset" &&
        i.system.assetType !== "province" &&
        i.system.provinceId === destProvinceId &&
        i.id !== sortId
      ).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));

      if (tgtIsProvince) {
        destGroup.splice(sortBefore ? 0 : destGroup.length, 0, source);
      } else {
        const targetIdx = destGroup.findIndex(i => i.id === target.id);
        if (targetIdx === -1) return;
        destGroup.splice(sortBefore ? targetIdx : targetIdx + 1, 0, source);
      }

      const updates = destGroup
        .map((item, idx) => ({ item, sort: (idx + 1) * 100000 }))
        .filter(({ item, sort }) => (item.sort ?? 0) !== sort)
        .map(({ item, sort }) => ({ _id: item.id, sort }));

      if (destProvinceId !== srcProvinceId) {
        if (source.system.assetType === "unit" && source.system.unitType === "garrison") {
          ui.notifications.warn(`${source.name} is a garrison unit and cannot leave its province.`);
          return;
        }
        // For units, also sync location to the destination province name
        const locationUpdate = source.system.assetType === "unit"
          ? { "system.location": this.document.items.get(destProvinceId)?.name ?? "" }
          : {};
        const srcEntry = updates.find(u => u._id === sortId);
        if (srcEntry) { srcEntry["system.provinceId"] = destProvinceId; Object.assign(srcEntry, locationUpdate); }
        else updates.push({ _id: sortId, "system.provinceId": destProvinceId, ...locationUpdate });
      }

      if (updates.length) await this.document.updateEmbeddedDocuments("Item", updates);
    });
  }

  async _onClose(options) {
    await super._onClose(options);
    if (this._itemUpdateHook)  Hooks.off("updateItem",  this._itemUpdateHook);
    if (this._itemDeleteHook)  Hooks.off("deleteItem",  this._itemDeleteHook);
    if (this._itemCreateHook)  Hooks.off("createItem",  this._itemCreateHook);
    if (this._actorUpdateHook) Hooks.off("updateActor", this._actorUpdateHook);
    this._itemUpdateHook = this._itemDeleteHook = this._itemCreateHook = this._actorUpdateHook = null;
    for (const [target, type, fn] of this._winListeners ?? []) target.removeEventListener(type, fn);
    this._winListeners = [];
    this._listenersAttached = false;
  }

  _redirectKeys() {}  // no-op — prevents dnd5e ready hook crash

  // ── Socket-aware update helpers ───────────────────────────────────────────

  async _updateItem(item, updates) {
    if (game.user.isGM) return item.update(updates);
    game.socket.emit("module.kingdom-manager", { action: "updateItem", actorId: this.document.id, itemId: item.id, updates });
  }

  /** Update fragment appending one tagged entry to the turn log; merge it into any other actor update. */
  _logUpdate(text) {
    return { "system.turn.log": [...(this.document.system.turn.log ?? []), `${turnTag(this.document)} ${text}`] };
  }

  /** Kingdom state, computed once per item change (cache is dropped by the item hooks). */
  _getState() {
    return this._stateCache ??= this.document.system.computeState(this.document.items.contents);
  }

  async _updateActor(updates) {
    if (game.user.isGM) return this.document.update(updates);
    game.socket.emit("module.kingdom-manager", { action: "updateActor", actorId: this.document.id, updates });
  }

  async _updateBoth(item, itemUpdates, actorUpdates) {
    if (game.user.isGM) { await item.update(itemUpdates); await this.document.update(actorUpdates); return; }
    game.socket.emit("module.kingdom-manager", { action: "updateBoth", actorId: this.document.id, itemId: item.id, itemUpdates, actorUpdates });
  }

  /**
   * Ordering an agent with setbacks: roll 1d6; on its setback value or less it ignores the order and the action is wasted.
   * Returns true when the order is carried out.
   */
  async _orderObeyed(unit) {
    const setback = unit?.system.setback ?? 0;
    if (setback <= 0) return true;
    const roll = await new Roll("1d6").evaluate();
    const ignored = roll.total <= setback;
    await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor: this.document }),
      flavor: `${unit.name} — setback check (ignores the order on ${setback} or less): ${ignored ? "IGNORED" : "obeys"}` });
    if (ignored) ui.notifications.warn(`${unit.name} ignores the order — the action is wasted.`);
    return !ignored;
  }

  _getDomainTurnsLeft() {
    const sys    = this.document.system;
    const rulers = sys.rulers ?? [];
    const dCount = rulers.some(r => game.actors?.find(a => a.name === r.name)?.type === "character") ? 2 : 1;
    const t      = sys.turn;
    return (!t?.domainTurn1Used ? 1 : 0) + (dCount >= 2 && !t?.domainTurn2Used ? 1 : 0);
  }

  _buildTurnConsumptionUpdates(usePersonalTurn, ruler) {
    if (!usePersonalTurn) {
      const t = this.document.system.turn;
      return !t?.domainTurn1Used
        ? { "system.turn.domainTurn1Used": true }
        : { "system.turn.domainTurn2Used": true };
    }
    const rulers = foundry.utils.deepClone(this.document.system.rulers);
    const r = rulers.find(x => x.id === ruler.id);
    if (r) r.personalTurnUsed = true;
    return { "system.rulers": rulers };
  }

  // ── Ruler helpers ─────────────────────────────────────────────────────────

  _getRulerProfStats(ruler) {
    const cls = (ruler.rulerClass ?? "").toLowerCase().trim();
    return Object.entries(KingdomSheet.CLASS_STATS).filter(([, c]) => c.includes(cls)).map(([s]) => s);
  }

  _getRulerProfBonus(ruler, stat) {
    return this._getRulerProfStats(ruler).includes(stat) ? (ruler.profBonus ?? 2) : 0;
  }

  _getEligibleRulers() {
    const rulers = this.document.system.rulers ?? [];
    if (game.user.isGM) return rulers;
    const userId = game.userId;
    return rulers.filter(r => {
      const a = game.actors?.find(a => a.name === r.name);
      return a && (a.ownership[userId] ?? a.ownership.default ?? 0) >= 3;
    });
  }

  _buildRulerOptions(eligible, rulers, dTurnsLeft, stat = null) {
    return eligible.flatMap(r => {
      const profLbl = stat ? (this._getRulerProfStats(r).includes(stat) ? ` (+${r.profBonus} prof)` : "") : "";
      const hasPT   = (r.profBonus ?? 0) >= 3;
      const rIdx    = rulers.indexOf(r);
      const opts    = [];
      if (dTurnsLeft > 0)
        opts.push(`<option value="ruler-${rIdx}-domain">${r.name}${profLbl} (domain turn)</option>`);
      if (hasPT && !r.personalTurnUsed)
        opts.push(`<option value="ruler-${rIdx}-personal">${r.name}${profLbl} (personal turn)</option>`);
      return opts;
    }).join("");
  }

  _parseRulerSelection(sel, rulers) {
    const [, rIdxStr, turnType] = sel.split("-");
    return { ruler: rulers[Number(rIdxStr)], usePersonalTurn: turnType === "personal" };
  }

  // bonuses: [[value, label], ...] — zero/falsy entries are skipped
  async _rollD20(bonuses, advantage, flavor) {
    const parts    = bonuses.filter(([v]) => v).map(([v, lbl]) => `${v}[${lbl}]`);
    const diceExpr = advantage ? "2d20kh" : "1d20";
    const roll     = new Roll(parts.length ? `${diceExpr} + ${parts.join(" + ")}` : diceExpr);
    await roll.evaluate();
    await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor: this.document }), flavor });
    return roll;
  }

  async _postRollRecovery(rollTotal, dc) {
    const shortfall   = dc - rollTotal;
    const curTreasury = this.document.system.treasury ?? 0;
    const atrocity    = this.document.system.atrocity ?? 0;
    const maxPost     = Math.min(4, curTreasury);
    const recovery = await DialogV2.prompt({
      window:  { title: `Failed by ${shortfall} — recover?` },
      content: `<div style="display:flex;flex-direction:column;gap:10px;">
        <p>Rolled <strong>${rollTotal}</strong> vs DC <strong>${dc}</strong> — failed by <strong>${shortfall}</strong>.</p>
        ${curTreasury > 0
          ? `<label>Treasury post-roll (2pts=+1, max 4pts, ${curTreasury} available)<input type="number" name="postTreasury" value="0" min="0" max="${maxPost}" style="width:100%;margin-top:3px;" /></label>`
          : `<p style="color:#888;font-size:12px;">No treasury available.</p>`}
        <label>Atrocity to spend (+1 per pt)<input type="number" name="atrocitySpend" value="0" min="0" max="${shortfall}" style="width:100%;margin-top:3px;" /></label>
      </div>`,
      ok: { label: "Apply", callback: (e, btn) => ({
        postTreasury:  Math.min(maxPost, Math.max(0, Number(btn.form.elements.postTreasury?.value ?? 0))),
        atrocitySpend: Math.max(0, Number(btn.form.elements.atrocitySpend?.value ?? 0)),
      })}
    });
    let total = rollTotal;
    if (recovery) {
      total += Math.floor((recovery.postTreasury ?? 0) / 2) + (recovery.atrocitySpend ?? 0);
      const spend = {};
      if (recovery.postTreasury > 0) spend["system.treasury"] = Math.max(0, curTreasury - recovery.postTreasury);
      if ((recovery.atrocitySpend ?? 0) > 0) {
        spend["system.atrocity"] = atrocity + recovery.atrocitySpend;
        ui.notifications.warn(`${recovery.atrocitySpend} Atrocity added.`);
      }
      if (Object.keys(spend).length) await this._updateActor(spend);
    }
    return { total, passed: total >= dc };
  }

  // ── Context ────────────────────────────────────────────────────────────────

  /** Public view: heraldry, known rulers, province names and what the viewer's own kingdoms have discovered. */
  _prepareLimitedContext(ctx, actor, items) {
    const sys = actor.system;
    const knownRulers = (sys.rulers ?? []).filter(r => r.known).map(r => ({
      name: r.name, actorImg: game.actors.find(a => a.name === r.name)?.img ?? "icons/svg/mystery-man.svg",
    }));
    const mine = game.actors
      .filter(a => a.type === "kingdom-manager.kingdom" && a.id !== actor.id && a.testUserPermission(game.user, "OBSERVER"));
    const secretGroups = buildSecretGroups(
      mine.flatMap(a => (a.system.intrigue?.secrets ?? []).filter(x => x.targetActor === actor.id).map(secret => ({ secret, source: a }))),
      { showDomain: false, canRemove: false });
    const provinceNames = items.filter(i => i.system?.assetType === "province" && i.system.terrainType !== "realm")
      .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
      .map(i => ({ name: i.name, terrain: i.system.terrain?.label ?? "" }));
    return { ...ctx, actor, system: { heraldry: sys.heraldry, motto: sys.motto }, limitedView: true, knownRulers, secretGroups, provinceNames };
  }

  async _prepareContext(options) {
    const ctx   = await super._prepareContext(options);
    const actor = ctx.actor ?? this.document;
    const sys   = actor.system;
    const items = actor.items?.contents ?? [];

    // Below Observer the sheet is the public face only: skip the heavy state/province/unit work entirely.
    this._limitedView = !actor.testUserPermission(game.user, "OBSERVER");
    if (this._limitedView) return this._prepareLimitedContext(ctx, actor, items);

    let state = { ratings: zeroStats(), upkeep: zeroStats(), headroom: zeroStats(), buildBonus: zeroStats(), provinces: [] };
    try { state = this._stateCache = sys.computeState(items); } catch(e) { console.error("KM | computeState error:", e); }
    state.ratingDisplay = buildRatingDisplay(state);

    const isGM   = game.user.isGM;
    const userId = game.userId;

    // Build a name→actor map for all ruler names in one pass — avoids O(n) find() per ruler.
    const rulerNames  = new Set((sys.rulers ?? []).map(r => r.name));
    const actorByName = new Map();
    for (const a of game.actors?.contents ?? []) {
      if (rulerNames.has(a.name)) actorByName.set(a.name, a);
    }

    const myLinkedActors = isGM ? [] : (sys.rulers ?? [])
      .map(r => actorByName.get(r.name))
      .filter(a => a && (a.ownership[userId] ?? a.ownership.default ?? 0) >= 3);
    const canRoll = isGM || myLinkedActors.length > 0;
    state._canRoll = canRoll;
    state._isGM   = isGM;

    const rulers = (sys.rulers ?? []).map(r => {
      const linked            = actorByName.get(r.name);
      const profStats         = this._getRulerProfStats(r);
      const isPlayerCharacter = linked?.type === "character";
      const level             = isPlayerCharacter ? (linked?.system?.details?.level ?? 0) : 0;
      const cr                = !isPlayerCharacter ? (linked?.system?.details?.cr ?? 0) : 0;
      // prof ≥ 3 ⟺ level/CR ≥ 5 in D&D 5e; use stored profBonus so actors without a match still work
      const hasPersonalTurn   = (r.profBonus ?? 0) >= 3;
      const rankLabel         = linked
        ? (isPlayerCharacter ? `Lv ${level}` : `CR ${cr}`)
        : `Prof +${r.profBonus ?? 0}`;
      // The race found for the ruler (what a dropped warfare unit's ancestry is compared with); empty without a linked actor
      const races     = linked ? rulerRaces(r.name).races : [];
      const raceLabel = linked ? (races.length ? races.map(r => r.replace(/\b\p{L}/gu, c => c.toUpperCase())).join(" / ") : "no race found") : "";
      return { ...r, actorImg: linked?.img ?? "icons/svg/mystery-man.svg", profStats, raceLabel,
        hasMil: profStats.includes("military"), hasWea: profStats.includes("wealth"),
        hasSoc: profStats.includes("social"),   hasMag: profStats.includes("magic"),
        noneProf: profStats.length === 0, isGM,
        isPlayerCharacter, level, cr, hasPersonalTurn, rankLabel };
    });

    // Compute domainTurnsLeft from already-built ruler data — no extra actor scans.
    const domainTurnCount = rulers.some(r => r.isPlayerCharacter) ? 2 : 1;
    const t = sys.turn;
    const domainTurnsLeft = (!t?.domainTurn1Used ? 1 : 0) + (domainTurnCount >= 2 && !t?.domainTurn2Used ? 1 : 0);

    const blockedIds = buildBlockedIds(items);
    const itemIndex  = buildItemIndex(items);
    let provinces = [], units = [];
    try { provinces = buildProvinceData(items, state, blockedIds, itemIndex); } catch(e) { console.error("KM | buildProvinceData error:", e); }
    try { units     = buildUnitData(items, state, state.garrisonedUnitIds ?? new Set(), blockedIds, itemIndex); } catch(e) { console.error("KM | buildUnitData error:", e); }
    const obstacles = provinces.flatMap(p => p.obstacles);
    // Obstacles that belong to none of the domain's provinces: e.g. a captured agent held abroad
    const provinceIds = new Set(items.filter(i => i.type === "kingdom-manager.asset" && i.system.assetType === "province").map(i => i.id));
    const looseObstacles = items
      .filter(i => i.type === "kingdom-manager.asset" && i.system.assetType === "obstacle" && !provinceIds.has(i.system.provinceId))
      .map(i => buildObstacleRow(i, state, itemIndex.byId, i.system.location || "outside the domain"));
    for (const r of rulers) {
      r.canRollCheck = domainTurnsLeft > 0 || (r.hasPersonalTurn && !r.personalTurnUsed);
    }

    // Items with no province assigned and not yet active
    const activeProvinceIds = new Set(items.filter(i =>
      i.type === "kingdom-manager.asset" && i.system.assetType === "province"
    ).map(i => i.id));

    const unplacedWip = items.filter(i =>
      i.type === "kingdom-manager.asset"
      && !i.system.buildState?.active
      && !activeProvinceIds.has(i.system.provinceId)
      && !i.system.provinceId
    );
    // Units without a province (agents, dropped on the Units & upkeep card) muster right there in that card
    const wipUnits = unplacedWip.filter(i => i.system.assetType === "unit").map(i => ({
      id: i.id, name: i.name, system: i.system, isMuster: true, journalId: i.system.journalId ?? "",
      canRoll, isGM,
      checks: (i.system.buildState?.checks ?? []).map(c => ({ ...c, buildBonus: state.buildBonus[c.stat] ?? 0 })),
      activateIcon: "fas fa-drum", activateLabel: "Muster unit", passedLabel: "Passed",
    }));
    const orphanedWip = unplacedWip.filter(i => !["unit", "obstacle"].includes(i.system.assetType))
      .map(i => ({ id: i.id, name: i.name, system: i.system, isGM }));

    return {
      ...ctx, actor, system: sys, state, provinces, units, wipUnits, rulers, orphanedWip, obstacles, looseObstacles,
      atrocityPenalty: sys.atrocity > 0 ? 2 + Math.floor(sys.atrocity / 4) : 0,
      canRoll, isGM,
      // Anyone who sees the full sheet (Observer or better) may direct intrigue as a domain action
      canIntrigue: isGM || actor.testUserPermission(game.user, "OBSERVER"),
      showMoveCost: game.settings.get("kingdom-manager", "showMoveCost"),
      intrigue: this._prepareIntrigue(sys, state),
      turnLog: [...(sys.turn?.log ?? [])].reverse().slice(0, LOG_PAGE_SIZE)
        .map((entry, i, arr) => ({ entry, index: (sys.turn.log.length - 1 - i) })),
      domainTurnCount,
      domainTurnsLeft,
      domainTurn1Used: sys.turn?.domainTurn1Used ?? false,
      domainTurn2Used: sys.turn?.domainTurn2Used ?? false,
    };
  }

  // ── Drop ──────────────────────────────────────────────────────────────────

  async _onDrop(event) {
    const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);

    if (data?.type === "Actor") {
      const actor = await Actor.fromDropData(data);
      if (!actor) return;

      // knw-army warfare unit → create a kingdom unit asset on a province
      if (actor.type === "knw-army.warfare") {
        return this._onDropWarfareUnit(event, actor);
      }

      // All other actors → ruler drop (only in rulers/ratings area)
      if (!event.target.closest(".km-rulers") && !event.target.closest(".km-ratings")) return;
      const rulers = foundry.utils.deepClone(this.document.system.rulers ?? []);
      rulers.push({
        id: foundry.utils.randomID(), name: actor.name,
        rulerClass: actor.items?.find(i => i.type === "class")?.name ?? actor.system?.details?.class ?? "",
        profBonus:  actor.system?.attributes?.prof ?? 2,
        personalTurnUsed: false,
      });
      return this.document.update({ "system.rulers": rulers });
    }

    if (data?.type !== "Item") return super._onDrop(event);
    const item = await Item.fromDropData(data);
    if (!item) return;
    if (item.type !== "kingdom-manager.asset") return ui.notifications.warn("Only asset items can be added to a kingdom.");

    const assetType  = item.system?.assetType;
    let   provinceId = "";
    // A unit or obstacle dropped on the Units & upkeep card joins the kingdom without a province
    // (agents abroad, mustered forces, an obstacle outside the domain's own provinces)
    const onUnitsCard = !!event.target.closest(".km-units");

    if (assetType !== "province" && !(["unit", "obstacle"].includes(assetType) && onUnitsCard)) {
      provinceId = event.target.closest("[data-province-id]")?.dataset.provinceId ?? "";
      if (!provinceId) {
        const provs = this.document.items.filter(i => i.type === "kingdom-manager.asset" && i.system.assetType === "province");
        if (provs.length === 1) {
          provinceId = provs[0].id;
        } else if (provs.length > 1) {
          provinceId = await this._promptProvince(provs, "Assign to province");
          if (!provinceId) return;
        }
      }
    }

    const itemData = item.toObject();
    foundry.utils.setProperty(itemData, "system.provinceId", provinceId);
    if (provinceId) {
      const prov = this.document.items.get(provinceId);
      if (prov) foundry.utils.setProperty(itemData, "system.location", prov.name);
    }
    // Provinces always use base DC 10; other assets use their configured DC (default 12)
    const baseDC = assetType === "province"
      ? 10
      : (itemData.system.buildBaseDC > 0 ? itemData.system.buildBaseDC : 12);
    itemData.system.buildBaseDC = baseDC;
    // A Mebhaighl source's Magic upkeep is its level (the stored copy may be stale)
    if (assetType === "mebhaigl") foundry.utils.setProperty(itemData, "system.upkeep.magic", itemData.system.level ?? 1);

    if (["province","asset","unit","mebhaigl"].includes(assetType)) {
      const sys = itemData.system;
      foundry.utils.setProperty(itemData, "system.buildState.active", !!sys.skipChecks);
      if (!sys.skipChecks) foundry.utils.setProperty(itemData, "system.buildState.checks", initialBuildChecks(sys, baseDC));
    }

    // Resources are features of the land: nothing to build, always active
    if (ASSET_TYPES[assetType]?.isFeature) foundry.utils.setProperty(itemData, "system.buildState.active", true);

    return this.document.createEmbeddedDocuments("Item", [itemData]);
  }

  /** Ask which of these provinces a dropped item joins; "" when the dialog is dismissed. */
  async _promptProvince(provs, title) {
    const opts = provs.map(p => `<option value="${p.id}">${p.name}</option>`).join("");
    return (await DialogV2.prompt({
      window:  { title },
      content: `<label>Which province?<br><select name="prov" style="width:100%;margin-top:4px;">${opts}</select></label>`,
      ok:      { label: "Assign", callback: (e, btn) => btn.form.elements.prov.value }
    })) ?? "";
  }

  async _onDropWarfareUnit(event, actor) {
    // Resolve target province — a drop on the Units & upkeep card needs none
    let provinceId = event.target.closest("[data-province-id]")?.dataset.provinceId ?? "";
    if (!provinceId && !event.target.closest(".km-units")) {
      const provs = this.document.items.filter(i =>
        i.type === "kingdom-manager.asset" && i.system.assetType === "province"
      );
      if (provs.length === 0) return ui.notifications.warn("No provinces on this kingdom to assign the unit to.");
      if (provs.length === 1) {
        provinceId = provs[0].id;
      } else {
        provinceId = await this._promptProvince(provs, "Assign unit to province");
        if (!provinceId) return;
      }
    }

    const sys      = actor.system;
    const tier     = sys.tier ?? 1;
    const ancestry = (sys.ancestry ?? "human").toLowerCase();
    const mercenary = sys.mercenary ?? false;
    const EXP_WEALTH = { levy: 0, regular: 0, veteran: 1, elite: 2, superElite: 3 };
    const expWealthBonus = EXP_WEALTH[sys.experience] ?? 0;

    // Check whether any ruler's race matches the unit's ancestry (case-insensitive substring)
    const { raceMatch, report } = rulerAncestryMatch(this.document.system.rulers ?? [], ancestry);
    console.log("Kingdom Manager | ancestry match", { unit: actor.name, ancestry, raceMatch, rulers: report });
    if (!raceMatch)
      ui.notifications.info(`${actor.name}: no ruler matches its ancestry "${ancestry}", so it costs 2 Social upkeep. ${report.length ? `Rulers: ${report.join("; ")}.` : "This kingdom has no rulers."} If a ruler does share it, tick "Ruler's ancestry" on the unit's sheet.`, { permanent: true });

    // Muster DCs
    const militaryDC = 10 + 2 * tier;
    const socialDC   = 9 + Math.ceil(tier / 2) + (raceMatch ? 0 : 2);

    // Default upkeep (stored in stats for units — see computeState)
    const baseSocial  = raceMatch ? 0 : 2;
    const socialCost  = baseSocial + (mercenary ? 1 : 0);
    const province = this.document.items.get(provinceId);
    const itemData = {
      name: actor.name,
      type: "kingdom-manager.asset",
      img:  actor.img,
      system: {
        assetType:     "unit",
        unitType:      "army",
        warfareActorId: actor.id,
        mercenary,
        tier,
        experience:    sys.experience ?? "regular",
        level:         EXP_LEVEL[sys.experience ?? "regular"] ?? 1,
        raceMatch,
        provinceId,
        location:    province?.name ?? "",
        stats: {
          military: Math.ceil(tier / 2),
          wealth:   tier + expWealthBonus,
          social:   socialCost > 0 ? socialCost : null,
          magic:    null,
        },
        upkeep:      { military: 0, wealth: 0, social: 0, magic: 0 },
        buildBaseDC: militaryDC,
        buildState: {
          active: false,
          checks: [
            { stat: "military", dc: militaryDC, passed: false },
            { stat: "social",   dc: socialDC,   passed: false },
          ]
        },
      }
    };

    return this.document.createEmbeddedDocuments("Item", [itemData]);
  }

  // ── Actions ────────────────────────────────────────────────────────────────

  static async _km_nextTurn(event, target) {
    const num    = this.document.system.turn.number;
    const rulers = foundry.utils.deepClone(this.document.system.rulers).map(r => ({ ...r, personalTurnUsed: false }));
    await this.document.update({
      "system.turn.number":          num + 1,
      "system.turn.label":           currentCalendarLabel() ?? "",
      "system.rulers":               rulers,
      "system.turn.domainTurn1Used": false,
      "system.turn.domainTurn2Used": false,
    });
    ui.notifications.info(`Domain turn ${num + 1} has begun.`);
  }

  static async _km_removeRuler(event, target) {
    const rulers = this.document.system.rulers.filter(r => r.id !== target.dataset.rulerId);
    await this.document.update({ "system.rulers": rulers });
  }

  static async _km_toggleRulerKnown(event, target) {
    if (!game.user.isGM) return;
    const rulers = foundry.utils.deepClone(this.document.system.rulers);
    const r = rulers.find(x => x.id === target.dataset.rulerId);
    if (!r) return;
    r.known = !r.known;
    await this.document.update({ "system.rulers": rulers });
  }

  static async _km_refreshRuler(event, target) {
    const rulers = foundry.utils.deepClone(this.document.system.rulers);
    const ruler  = rulers.find(r => r.id === target.dataset.rulerId);
    if (!ruler) return;
    const linked = game.actors?.find(a => a.name === ruler.name);
    if (!linked) return ui.notifications.warn(`No actor found named "${ruler.name}".`);
    ruler.profBonus  = linked.system?.attributes?.prof ?? ruler.profBonus;
    ruler.rulerClass = linked.items?.find(i => i.type === "class")?.name
      ?? linked.system?.details?.class
      ?? ruler.rulerClass;
    await this.document.update({ "system.rulers": rulers });
    ui.notifications.info(`${ruler.name} refreshed from actor.`);
  }

  static async _km_addLogEntry(event, target) {
    const text = await DialogV2.prompt({
      window:  { title: "Add Turn Log Entry" },
      content: `<label>Entry<br><input type="text" name="entry" style="width:100%;margin-top:4px;" /></label>`,
      ok:      { label: "Add", callback: (e, btn) => btn.form.elements.entry.value.trim() }
    });
    if (!text) return;
    await this.document.update(this._logUpdate(text));
  }

  // ── Intrigue ───────────────────────────────────────────────────────────────

  _prepareIntrigue(sys, state) {
    const intr = sys.intrigue ?? { ops: [], relations: [] };
    const ops = [...(intr.ops ?? [])].reverse().map(op => {
      const a = intrigueAction(op.action);
      const cat = INTRIGUE_CATEGORIES[a?.cat] ?? { label: "?", icon: "fas fa-question" };
      return {
        id: op.id, label: a?.label ?? op.action, hint: a?.hint, effect: a?.effect,
        catIcon: cat.icon, catLabel: cat.label, target: op.target, agent: op.agent,
        dc: op.dc, turn: op.turn, relation: op.relation, outcome: op.outcome,
        canRecord: !!((SECRET_KINDS[op.action] || OBSTACLE_EFFECTS[op.action]) && op.targetActor && !op.revealed && ["success", "critSuccess"].includes(op.outcome)),
        payoutLabel: OBSTACLE_EFFECTS[op.action] ? "Cause obstacle" : "Record secret",
        payoutIcon:  OBSTACLE_EFFECTS[op.action] ? "fas fa-skull-crossbones" : "fas fa-key",
        outcomeLabel: INTRIGUE_OUTCOMES[op.outcome]?.label ?? "",
        outcomes: Object.entries(INTRIGUE_OUTCOMES).map(([key, o]) => ({ key, ...o, active: op.outcome === key })),
      };
    });
    const relations = (intr.relations ?? []).map(r => ({
      id: r.id, name: r.name, level: r.level, levelLabel: RELATION_LEVELS[r.level] ?? "?",
      canDown: r.level > 0, canUp: r.level < RELATION_LEVELS.length - 1,
      levelClass: `km-rel-${r.level}`,
    }));
    const secretGroups = buildSecretGroups((intr.secrets ?? []).map(secret => ({ secret, source: null })),
      { showDomain: true, canRemove: game.user.isGM || this.document.testUserPermission(game.user, "OBSERVER") });
    return { ops, relations, secretGroups, hasSecrets: secretGroups.length > 0, hasOps: ops.length > 0, hasRelations: relations.length > 0 };
  }

  static async _km_addIntrigueOp(event, target) {
    const sys = this.document.system;
    // Directing an agent costs a domain action, or a ruler's personal turn
    const actionsLeft = this._getDomainTurnsLeft();
    const rulerList = sys.rulers ?? [];
    const spendOpts = [
      ...(actionsLeft ? [{ value: "domain", label: `Domain action (${actionsLeft} left)` }] : []),
      ...rulerList.filter(r => (r.profBonus ?? 0) >= 3 && !r.personalTurnUsed)
        .map(r => ({ value: `ruler-${r.id}`, label: `${r.name} — personal turn` })),
    ];
    if (!spendOpts.length) {
      if (!game.user.isGM) return ui.notifications.warn("No domain action or personal turn left this turn to start an intrigue operation.");
      spendOpts.push({ value: "free", label: "No action left (GM override)" });
    }
    const relations = sys.intrigue?.relations ?? [];
    const groups = Object.entries(INTRIGUE_CATEGORIES).map(([cat, c]) =>
      `<optgroup label="${c.label}">${INTRIGUE_ACTIONS.filter(a => a.cat === cat)
        .map(a => `<option value="${a.key}">${esc(a.label)}</option>`).join("")}</optgroup>`).join("");
    const targets = intrigueTargets(this.document);
    const content = `
      <div class="form-group"><label>Spend</label>
        <select name="spend">${spendOpts.map(o => `<option value="${o.value}">${esc(o.label)}</option>`).join("")}</select></div>
      <div class="form-group"><label>Operation</label><select name="action">${groups}</select></div>
      <p class="hint" id="km-int-hint" style="margin:2px 0 8px;font-size:11px;"></p>
      <div class="form-group"><label>Target kingdom</label>
        <select name="targetActor"><option value="">— other / manual —</option>${targets.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join("")}</select></div>
      <div class="form-group" id="km-prov-row"><label>Target province</label>
        <select name="targetProvince"><option value="">— whole domain —</option></select></div>
      <div class="form-group" id="km-stat-row"><label>Relevant stat (adds the target's bonus to the DC)</label>
        <select name="stat"><option value="none">None</option><option value="military">Military</option><option value="wealth">Wealth</option><option value="social">Social</option><option value="magic">Magic</option></select></div>
      <div class="form-group"><label>Target (discovered units / assets)</label>
        <select name="targetItem"><option value="">— none / other —</option></select></div>
      <div class="form-group"><label>Note (NPC, place, other)</label><input type="text" name="target" /></div>
      <div class="form-group"><label>Agent (must be in the target)</label>
        <select name="agentId"></select></div>
      <p class="hint" id="km-int-agent-note" style="margin:2px 0 8px;font-size:11px;"></p>
      <div class="form-group"><label>Opposing DC (auto-filled from target, editable)</label><input type="number" name="dcBase" value="" /></div>
      <div class="form-group"><label>Modifier (enemy assets, guards, building level)</label><input type="number" name="dcMod" value="0" /></div>
      <p class="hint" id="km-int-breakdown" style="margin:2px 0;font-size:11px;"></p>
      <p class="hint" style="margin:2px 0 8px;font-size:11px;">Final DC: <strong id="km-int-dc-total">—</strong></p>
      <div class="form-group"><label>Relation (Influence only)</label>
        <select name="relation"><option value="">—</option>${relations.map(r => `<option value="${r.id}">${esc(r.name)}</option>`).join("")}</select></div>`;
    const result = await DialogV2.prompt({
      window: { title: "Add Intrigue Operation" },
      content,
      render: (ev, dialog) => {
        const el = dialog.element ?? ev.target?.element;
        const sel = el.querySelector("select[name=action]");
        const hint = el.querySelector("#km-int-hint");
        const update = () => {
          const a = intrigueAction(sel.value);
          hint.textContent = a ? `${a.hint} (of the target).${a.dcNote ? ` ${a.dcNote}` : ""} Agent type: ${a.agentTypes.join(" / ")}. ${a.effect}` : "";
        };
        sel.addEventListener("change", update); update();
        const q = n => el.querySelector(`[name=${n}]`);
        const base = q("dcBase"), mod = q("dcMod"), tot = el.querySelector("#km-int-dc-total");
        const brk  = el.querySelector("#km-int-breakdown");
        const calc = () => { tot.textContent = base.value === "" ? "—" : Number(base.value) + Number(mod.value || 0); };
        const okBtn = el.querySelector("button[data-action=ok]");
        const stateCache = new Map();
        // Operation scope: domain-only operations have no province choice, province operations have no "whole domain"
        const scopeOf = () => intrigueAction(sel.value)?.scope ?? "either";
        const prov    = () => scopeOf() === "domain" ? "" : q("targetProvince").value;
        const fillProvinces = () => {
          const actor = game.actors.get(q("targetActor").value), scope = scopeOf();
          q("targetProvince").innerHTML = (scope === "province" ? "" : `<option value="">— whole domain —</option>`)
            + (actor ? kingdomProvinces(actor).map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join("") : "");
          el.querySelector("#km-prov-row").style.display = scope === "domain" ? "none" : "";
        };
        const refreshTargetItems = () => {
          const itemSel = q("targetItem"), prev = itemSel.value;
          const list = q("targetActor").value ? discoveredTargets(this.document, q("targetActor").value, sel.value, prov()) : [];
          itemSel.innerHTML = `<option value="">— none / other —</option>` + list.map(t => `<option value="${t.id}">${esc(t.name)} — ${esc(t.summary)}</option>`).join("");
          if (list.some(t => t.id === prev)) itemSel.value = prev;
        };
        const refreshAgents = () => {
          const t = game.actors.get(q("targetActor").value);
          const list = eligibleAgents(this.document, sel.value, t, prov());
          const agentSel = q("agentId"), note = el.querySelector("#km-int-agent-note");
          const prevAgent = agentSel.value;
          agentSel.innerHTML = list.map(a => `<option value="${a.id}">${esc(a.name)} (${a.type}${a.location ? ` — ${esc(a.location)}` : ""})</option>`).join("");
          if (list.some(a => a.id === prevAgent)) agentSel.value = prevAgent;
          const none = !list.length;
          note.textContent = none ? `No available ${intrigueAction(sel.value).agentTypes.join("/")} in ${t ? "the target" : "your kingdom"} (set the unit's location to the target province or kingdom name).` : "";
          if (okBtn) okBtn.disabled = none;
        };
        const fromTarget = () => {
          refreshAgents();
          refreshTargetItems();
          const actor = game.actors.get(q("targetActor").value);
          if (!actor) { brk.textContent = ""; return; }
          const { total, parts } = computeIntrigueDC(sel.value, actor, prov(), q("stat").value,
            this.document.items.get(q("agentId").value)?.system.unitType ?? null, stateCache, q("targetItem").value);
          base.value = total;
          if (game.user.isGM) brk.textContent = parts.map(([l, v]) => `${l} ${v >= 0 ? "+" : "−"}${Math.abs(v)}`).join(" · ");
          calc();
        };
        q("targetActor").addEventListener("change", () => { fillProvinces(); fromTarget(); });
        for (const n of ["targetProvince", "stat", "agentId", "targetItem"]) q(n).addEventListener("change", fromTarget);
        // Each operation suggests the stat its rules name (e.g. crime spree → Wealth); it can be overridden
        // The secrets operations and rescout have no stat choice (their DC has no stat term); the others keep their default stat
        const syncStat = () => {
          const act = intrigueAction(sel.value);
          q("stat").value = act?.defaultStat ?? "none";
          el.querySelector("#km-stat-row").style.display = act?.noStat ? "none" : "";
        };
        sel.addEventListener("change", () => { fillProvinces(); syncStat(); fromTarget(); });
        syncStat();
        fillProvinces();
        refreshAgents();
        base.addEventListener("input", () => { brk.textContent = ""; calc(); });
        mod.addEventListener("input", calc);
      },
      ok: { label: "Add", callback: (e, btn) => {
        const f = btn.form.elements;
        const scope = intrigueAction(f.action.value)?.scope ?? "either";
        const provinceId = scope === "domain" ? "" : f.targetProvince.value;
        const tActor = game.actors.get(f.targetActor.value), tProv = tActor?.items.get(provinceId);
        const note = f.target.value.trim();
        const tItem = f.targetItem.value;
        const itemName = tItem ? discoveredTargets(this.document, f.targetActor.value, f.action.value, provinceId).find(t => t.id === tItem)?.name : "";
        const target = [tActor?.name, tProv?.name, itemName, note].filter(Boolean).join(" · ");
        const agentItem = this.document.items.get(f.agentId.value);
        if (!agentItem) { ui.notifications.warn("An intrigue operation needs an available agent."); return null; }
        if (scope === "province" && f.targetActor.value && !provinceId) {
          ui.notifications.warn("This operation needs a target province."); return null;
        }
        if (OBSTACLE_EFFECTS[f.action.value] && !(f.targetActor.value && provinceId)) {
          ui.notifications.warn("This operation causes an obstacle: choose a target kingdom and province."); return null;
        }
        return { spend: f.spend.value, action: f.action.value, target, agent: agentItem.name, agentId: agentItem.id,
                 targetActor: f.targetActor.value, targetProvince: provinceId, targetItem: tItem,
                 dc: f.dcBase.value === "" ? null : Number(f.dcBase.value) + Number(f.dcMod.value || 0), relation: f.relation.value };
      } },
      rejectClose: false
    });
    if (!result) return;
    const { spend, ...opData } = result;
    const ops = foundry.utils.deepClone(sys.intrigue?.ops ?? []);
    const a = intrigueAction(opData.action);
    const ruler = spend.startsWith("ruler-") ? rulerList.find(r => r.id === spend.slice(6)) : null;
    const spent = ruler ? ` [${ruler.name}'s personal turn]` : spend === "domain" ? " [domain action]" : "";
    const spendUpdates = ruler ? this._buildTurnConsumptionUpdates(true, ruler) : spend === "domain" ? this._buildTurnConsumptionUpdates(false) : {};

    // An agent with setbacks may ignore the order: the action is spent, nothing starts
    if (!(await this._orderObeyed(this.document.items.get(opData.agentId)))) {
      await this._updateActor({ ...spendUpdates,
        ...this._logUpdate(`${opData.agent} ignored the order — ${a?.label ?? opData.action}${opData.target ? `: ${opData.target}` : ""} not started, the action is wasted${spent}`) });
      return;
    }
    ops.push({ id: foundry.utils.randomID(), ...opData, outcome: "", turn: sys.turn.label || `T${sys.turn.number}` });
    await this._updateActor({
      "system.intrigue.ops": ops,
      ...spendUpdates,
      ...this._logUpdate(`Intrigue started — ${a?.label ?? opData.action}${opData.target ? `: ${opData.target}` : ""}${opData.agent ? ` (${opData.agent})` : ""}${spent}`),
    });
  }

  static async _km_setIntrigueOutcome(event, target) {
    // Players get their outcome from the roll; only the GM sets one by hand
    if (!game.user.isGM) return;
    return this._setIntrigueOutcome(target.dataset.opId, target.dataset.outcome);
  }

  /** Roll the operation with its agent: d20 + the agent's feature bonus vs the DC, then record the outcome. */
  static async _km_rollIntrigue(event, target) {
    const op = (this.document.system.intrigue?.ops ?? []).find(o => o.id === target.dataset.opId);
    if (!op || op.outcome) return;
    if (op.dc == null) return ui.notifications.warn("This operation has no DC.");
    const agent = op.agentId ? this.document.items.get(op.agentId) : null;
    const agentBonus = agent?.system.unitFeatureBonus ?? 0;
    const a = intrigueAction(op.action);
    const treasury = this.document.system.treasury ?? 0;
    const maxPre   = Math.min(5, treasury);

    const choice = await DialogV2.prompt({
      window:  { title: `Roll: ${a?.label ?? op.action}` },
      content: `<p>DC <strong>${op.dc}</strong> · ${op.agent ? `Agent ${esc(op.agent)} (+${agentBonus})` : "no agent"}</p>
        <div class="form-group"><label>Extra modifier</label><input type="number" name="mod" value="0" /></div>
        ${treasury > 0 ? `<div class="form-group"><label>Treasury before the roll (+1 per point, max ${maxPre}, ${treasury} available)</label>
          <input type="number" name="spend" value="0" min="0" max="${maxPre}" /></div>` : ""}
        <div class="form-group"><label><input type="checkbox" name="adv" /> Advantage</label>
        <label><input type="checkbox" name="dis" ${a?.key === "vital-secrets" ? "checked" : ""}/> Disadvantage</label></div>`,
      ok: { label: "Roll", callback: (e, btn) => ({
        mod: Number(btn.form.elements.mod.value || 0),
        spend: Math.min(maxPre, Math.max(0, Number(btn.form.elements.spend?.value || 0))),
        adv: btn.form.elements.adv.checked, dis: btn.form.elements.dis.checked }) },
      rejectClose: false
    });
    if (!choice) return;

    const mode = choice.adv === choice.dis ? "1d20" : choice.adv ? "2d20kh" : "2d20kl";
    // Treasury spent before the roll is gone either way, as with build and muster checks
    if (choice.spend > 0) await this._updateActor({ "system.treasury": Math.max(0, treasury - choice.spend) });
    const bonuses = [[agentBonus, "agent"], [choice.mod, "mod"], [choice.spend, "treasury"]].filter(([v]) => v);
    const roll = new Roll(bonuses.length ? `${mode} + ${bonuses.map(([v, l]) => `${v}[${l}]`).join(" + ")}` : mode);
    await roll.evaluate();
    await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor: this.document }),
      flavor: `${a?.label ?? op.action}${op.target ? ` — ${op.target}` : ""} (DC ${op.dc})` });

    // A failed roll can be rescued with treasury (2 points = +1) or atrocity, as with build and muster checks
    const rolled = roll.total;
    const { total } = rolled >= op.dc ? { total: rolled } : await this._postRollRecovery(rolled, op.dc);

    const nat = roll.dice[0]?.results.find(r => r.active)?.result;
    const diff = total - op.dc;
    const outcome = (nat === 20 || diff >= 10) ? "critSuccess"
                  : diff >= 0 ? "success"
                  : (nat === 1 || diff <= -10) ? "critFailure" : "failure";
    const extras = [choice.spend ? `${choice.spend} treasury` : "", total !== rolled ? `recovered to ${total}` : ""].filter(Boolean);
    return this._setIntrigueOutcome(op.id, outcome, `rolled ${rolled} vs DC ${op.dc}${extras.length ? ` (${extras.join(", ")})` : ""}`, Math.max(0, op.dc - total));
  }

  async _setIntrigueOutcome(opId, outcomeKey, rollText = "", miss = null) {
    const sys  = this.document.system;
    const ops  = foundry.utils.deepClone(sys.intrigue?.ops ?? []);
    const op   = ops.find(o => o.id === opId);
    if (!op) return;
    const outcome = outcomeKey;
    const first   = !op.outcome;           // effects apply only the first time an outcome is set
    op.outcome = op.outcome === outcome ? "" : outcome;
    // How far the roll missed decides what a failure costs the agent. A GM setting it by hand has no roll:
    // a failure is a setback, a critical failure kills.
    if (first && op.outcome) op.miss = miss ?? ({ failure: 1, critFailure: 10 }[outcome] ?? 0);
    const updates = { "system.intrigue.ops": ops };
    const a = intrigueAction(op.action);
    const o = INTRIGUE_OUTCOMES[outcome];
    const notes = [];

    if (first && op.outcome) {
      if (op.action === "influence" && op.relation) {
        const rels = foundry.utils.deepClone(sys.intrigue?.relations ?? []);
        const rel  = rels.find(r => r.id === op.relation);
        const shift = { critSuccess: 2, success: 1, failure: 0, critFailure: -1 }[outcome];
        if (rel && shift) {
          const before = rel.level;
          rel.level = Math.min(RELATION_LEVELS.length - 1, Math.max(0, rel.level + shift));
          updates["system.intrigue.relations"] = rels;
          notes.push(`${rel.name}: ${RELATION_LEVELS[before]} → ${RELATION_LEVELS[rel.level]}`);
        }
      }
      if (op.action === "trade-deal") {
        let gain = 0;
        if (outcome === "critSuccess") gain = (await new Roll("1d4+1").evaluate()).total;
        else if (outcome === "success") gain = 2;
        else if (outcome === "critFailure") gain = -(await new Roll("1d4").evaluate()).total;
        if (gain) {
          updates["system.treasury"] = Math.max(0, (sys.treasury ?? 0) + gain);
          notes.push(`${gain > 0 ? "+" : ""}${gain} treasury`);
        }
      }
    }

    if (op.outcome) {
      const pf = outcome === "success" || outcome === "critSuccess" ? "passed" : "failed";
      Object.assign(updates, this._logUpdate(`Intrigue — ${a?.label ?? op.action}${op.target ? `: ${op.target}` : ""}${op.agent ? ` (${op.agent})` : ""} — ${o.label} (${pf})${rollText ? ` · ${rollText}` : ""}${notes.length ? ` · ${notes.join(", ")}` : ""}`));
    }
    await this._updateActor(updates);

    // A failed operation costs the agent, by how far it missed: setback, captured (obstacle) or killed
    if (first && ["failure", "critFailure"].includes(op.outcome)) await this._askGM("agentMishap", agentMishap, op, {});

    // A successful espionage operation against another kingdom uncovers something worth recording
    if (op.outcome && ["success", "critSuccess"].includes(op.outcome) && op.targetActor) {
      if (op.action === "rescout") await this._requestIntel(op, { mode: "rescout" });
      else if (SECRET_KINDS[op.action]) await this._recordSecret(op.id);
      else if (OBSTACLE_EFFECTS[op.action]) await this._causeObstacle(op.id);
    }
  }

  /** Send a payout request to the GM client (or run it directly when this user is the GM). */
  async _askGM(action, fn, op, params) {
    // Only the operation id travels: the GM derives target, province and amount from the stored operation.
    const payload = { sourceId: this.document.id, opId: op.id, userId: game.userId, ...params };
    if (game.user.isGM) return fn(payload);
    if (!game.users.activeGM) return ui.notifications.warn("A GM must be connected to resolve this. Use the button on the operation to retry later.");
    game.socket.emit("module.kingdom-manager", { action, ...payload });
  }

  /** A successful sabotage operation causes an obstacle in the target province (created by the GM client). */
  async _causeObstacle(opId) {
    const op = (this.document.system.intrigue?.ops ?? []).find(o => o.id === opId);
    const effect = op && OBSTACLE_EFFECTS[op.action];
    if (!effect || op.revealed) return;
    const target = game.actors.get(op.targetActor);
    if (!target || !op.targetProvince) return ui.notifications.warn("An obstacle needs a target kingdom and province.");
    const variants = obstacleVariants(op.action, this.document.items.get(op.agentId)?.system.unitType);
    const buildings = effect.building ? knownBuildings(this.document, target, op.targetProvince) : [];
    if (effect.building && !buildings.length)
      return ui.notifications.warn("You haven't discovered any building in that province yet — uncover physical assets first.");

    let variant = variants[0]?.id, buildingId = "";
    const chosen = effect.building && buildings.find(b => b.id === op.targetItem);   // already picked when the operation was started
    if (chosen) buildingId = chosen.id;
    if (variants.length > 1 || (effect.building && !chosen)) {
      const res = await DialogV2.prompt({
        window: { title: "Cause obstacle" },
        content: `<p style="font-size:12px;">${esc(op.target)}</p>
          ${variants.length > 1 ? `<div class="form-group"><label>Obstacle</label><select name="variant">${variants.map(v => `<option value="${v.id}">${STAT_LABELS[v.stat]} (${esc(v.name)})</option>`).join("")}</select></div>` : ""}
          ${effect.building && !chosen ? `<div class="form-group"><label>Building</label><select name="building">${buildings.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join("")}</select></div>` : ""}`,
        ok: { label: "Cause", callback: (e, btn) => ({ variant: btn.form.elements.variant?.value ?? variants[0].id, buildingId: btn.form.elements.building?.value ?? "" }) },
        rejectClose: false
      });
      if (!res) return;
      ({ variant, buildingId } = res);
    }
    return this._askGM("createObstacle", createObstacle, op, { variant, buildingId });
  }

  /** Ask the GM client to reveal intel (random pick / refresh), so players never see the candidates. */
  async _requestIntel(op, params) {
    return this._askGM("revealIntel", revealIntel, op, params);
  }

  /** Ask the GM client to reveal this operation's secret — a random pick the GM generates, once, only after a success. */
  async _recordSecret(opId) {
    const op = (this.document.system.intrigue?.ops ?? []).find(o => o.id === opId);
    if (!op || !SECRET_KINDS[op.action] || op.revealed) return;
    return this._requestIntel(op, { mode: "discover" });
  }

  static async _km_recordSecret(event, target) {
    const op = (this.document.system.intrigue?.ops ?? []).find(o => o.id === target.dataset.opId);
    return OBSTACLE_EFFECTS[op?.action] ? this._causeObstacle(op.id) : this._recordSecret(target.dataset.opId);
  }

  /**
   * GM only: reveal items of another kingdom to this one without an espionage operation (a secret found while adventuring).
   * The dialog lists, per domain, what this kingdom does not know yet, grouped by province; the GM ticks what it learns.
   */
  static async _km_revealSecrets() {
    if (!game.user.isGM) return;
    const lists = game.actors.filter(a => a.type === "kingdom-manager.kingdom" && a.id !== this.document.id)
      .sort((a, b) => a.name.localeCompare(b.name)).map(k => ({ k, items: revealableItems(this.document, k) }));
    if (!lists.length) return ui.notifications.warn("There is no other kingdom to reveal secrets of.");
    const first = (lists.find(l => l.items.length) ?? lists[0]).k.id;     // open on a domain that has something to pick
    const rowsOf = ({ k, items }) => {
      if (!items.length) return `<p class="hint" style="font-size:11px;">${esc(k.name)} has nothing left to reveal: every building, unit, resource and source it has is known already.</p>`;
      const groups = new Map();
      for (const i of items) (groups.get(i.province) ?? groups.set(i.province, []).get(i.province)).push(i);
      return [...groups].map(([province, rows]) => `<div class="km-reveal-group" style="margin:6px 0;">
        <label><input type="checkbox" data-all /> <strong>${esc(province || "Not in a province")}</strong></label>
        ${rows.map(r => `<label style="display:flex;gap:6px;align-items:baseline;margin-left:18px;">
          <input type="checkbox" name="item" value="${r.id}" />
          <span>${esc(r.name)} <span class="hint" style="font-size:11px;">${esc(r.summary)}${r.secrecy ? ` · ${esc(r.secrecy)}` : ""}</span></span></label>`).join("")}</div>`).join("");
    };
    const result = await DialogV2.prompt({
      window: { title: `Reveal secrets to ${this.document.name}` },
      position: { width: 520 },
      content: `<div class="form-group"><label>Domain</label>
          <select name="domain">${lists.map(({ k, items }) => `<option value="${k.id}"${k.id === first ? " selected" : ""}>${esc(k.name)} (${items.length} unknown)</option>`).join("")}</select></div>
        <p class="hint" style="margin:2px 0 6px;font-size:11px;">What ${esc(this.document.name)} learns of it. It joins the discovered secrets as found now; nothing is rolled or spent. <span id="km-reveal-count"></span></p>
        ${lists.map(l => `<div class="km-reveal-list" data-domain="${l.k.id}" style="max-height:45vh;overflow:auto;" hidden>${rowsOf(l)}</div>`).join("")}`,
      render: (ev, dialog) => {
        const el = dialog.element ?? ev.target?.element;
        const sel = el.querySelector("select[name=domain]"), okBtn = el.querySelector("button[data-action=ok]");
        const current = () => [...el.querySelectorAll(".km-reveal-list")].find(l => l.dataset.domain === sel.value);
        const sync = () => {
          for (const l of el.querySelectorAll(".km-reveal-list")) l.hidden = l !== current();
          const n = current()?.querySelectorAll("input[name=item]:checked").length ?? 0;
          el.querySelector("#km-reveal-count").textContent = n ? `${n} selected.` : "";
          if (okBtn) okBtn.disabled = !n;
        };
        el.addEventListener("change", e => {
          if (e.target.matches("input[data-all]")) e.target.closest(".km-reveal-group").querySelectorAll("input[name=item]").forEach(c => { c.checked = e.target.checked; });
          sync();
        });
        sync();
      },
      ok: { label: "Reveal", callback: (e, btn) => {
        const targetId = btn.form.elements.domain.value;
        const list = [...btn.form.querySelectorAll(".km-reveal-list")].find(l => l.dataset.domain === targetId);
        return { targetId, itemIds: [...list.querySelectorAll("input[name=item]:checked")].map(c => c.value) };
      } },
      rejectClose: false,
    });
    if (!result?.itemIds?.length) return;
    await revealSecrets({ sourceId: this.document.id, targetId: result.targetId, itemIds: result.itemIds });
  }

  static async _km_removeSecret(event, target) {
    const secrets = (this.document.system.intrigue?.secrets ?? []).filter(x => x.id !== target.dataset.secretId);
    await this._updateActor({ "system.intrigue.secrets": foundry.utils.deepClone(secrets) });
  }

  static async _km_removeIntrigueOp(event, target) {
    const ops = (this.document.system.intrigue?.ops ?? []).filter(o => o.id !== target.dataset.opId);
    await this._updateActor({ "system.intrigue.ops": foundry.utils.deepClone(ops) });
  }

  static async _km_addRelation(event, target) {
    const opts = RELATION_LEVELS.map((l, i) => `<option value="${i}" ${i === 2 ? "selected" : ""}>${l}</option>`).join("");
    const result = await DialogV2.prompt({
      window: { title: "Add Relation" },
      content: `<div class="form-group"><label>Domain / NPC</label><input type="text" name="name" /></div>
                <div class="form-group"><label>Attitude</label><select name="level">${opts}</select></div>`,
      ok: { label: "Add", callback: (e, btn) => ({ name: btn.form.elements.name.value.trim(), level: Number(btn.form.elements.level.value) }) },
      rejectClose: false
    });
    if (!result?.name) return;
    const rels = foundry.utils.deepClone(this.document.system.intrigue?.relations ?? []);
    rels.push({ id: foundry.utils.randomID(), ...result });
    await this._updateActor({ "system.intrigue.relations": rels });
  }

  static async _km_shiftRelation(event, target) {
    const rels = foundry.utils.deepClone(this.document.system.intrigue?.relations ?? []);
    const rel  = rels.find(r => r.id === target.dataset.relId);
    if (!rel) return;
    rel.level = Math.min(RELATION_LEVELS.length - 1, Math.max(0, rel.level + Number(target.dataset.dir)));
    await this._updateActor({ "system.intrigue.relations": rels });
  }

  static async _km_removeRelation(event, target) {
    const rels = (this.document.system.intrigue?.relations ?? []).filter(r => r.id !== target.dataset.relId);
    await this._updateActor({ "system.intrigue.relations": foundry.utils.deepClone(rels) });
  }

  static async _km_exportLog(event, target) {
    const t    = this.document.system.turn;
    const data = { kingdom: this.document.name, turn: t.number, label: t.label ?? "", log: t.log ?? [] };
    const slug = this.document.name.slugify({ strict: true }) || "kingdom";
    foundry.utils.saveDataToFile(JSON.stringify(data, null, 2), "application/json", `${slug}-turn-log.json`);
  }

  static async _km_importLog(event, target) {
    // Read the file inside the dialog callback, while the input is still alive
    const result = await DialogV2.prompt({
      window:  { title: "Import Turn Log" },
      content: `<p>Choose a JSON export or a plain text file (one entry per line).</p>
        <div class="form-group"><input type="file" name="logfile" /></div>
        <div class="form-group"><label><input type="checkbox" name="replace" /> Replace existing log (otherwise append)</label></div>`,
      ok: {
        label: "Import",
        callback: async (e, btn) => {
          const f = btn.form.elements.logfile.files?.[0];
          return { text: f ? await f.text() : null, replace: btn.form.elements.replace.checked };
        }
      },
      rejectClose: false
    });
    if (result?.text == null) return;
    let entries;
    try {
      const text = result.text.replace(/^\uFEFF/, "").trim();
      let parsed;
      try { parsed = JSON.parse(text); }
      catch (parseErr) {
        console.warn("Kingdom Manager | log file is not valid JSON, falling back", parseErr);
        parsed = null;
      }
      if (parsed === null && /^[[{]/.test(text)) {
        // Damaged/hand-edited JSON: salvage every quoted string that looks like a log entry
        entries = [...text.matchAll(/"((?:[^"\\]|\\.)*)"/g)]
          .map(m => { try { return JSON.parse(`"${m[1]}"`); } catch { return null; } })
          .filter(v => typeof v === "string" && /^\[T\d+/.test(v));
      }
      else if (parsed === null) entries = text.split(/\r?\n/);
      else if (Array.isArray(parsed)) entries = parsed;
      else if (Array.isArray(parsed?.log)) entries = parsed.log;
      else if (Array.isArray(parsed?.system?.turn?.log)) entries = parsed.system.turn.log;
      else if (Array.isArray(parsed?.turn?.log)) entries = parsed.turn.log;
      else throw new Error("JSON has no \"log\" array");
      entries = entries.map(e => typeof e === "string" ? e : (e?.text ?? JSON.stringify(e))).map(e => e.trim()).filter(Boolean);
      if (!entries.length) throw new Error("no entries found");
      const log = result.replace ? [] : foundry.utils.deepClone(this.document.system.turn.log ?? []);
      log.push(...entries);
      await this.document.update({ "system.turn.log": log });
      ui.notifications.info(`Imported ${entries.length} log entries.`);
    } catch (err) {
      console.error("Kingdom Manager | log import failed", err);
      ui.notifications.error(`Turn log import failed: ${err.message}`);
    }
  }

  static async _km_removeLogEntry(event, target) {
    const log = foundry.utils.deepClone(this.document.system.turn.log ?? []);
    log.splice(Number(target.dataset.logIndex), 1);
    await this.document.update({ "system.turn.log": log });
  }

  static async _km_editItem(event, target) {
    const item = this.document.items.get(target.dataset.itemId);
    if (!item) return ui.notifications.warn("Item not found.");
    item.sheet.render({ force: true });
  }

  static async _km_deleteItem(event, target) {
    const item = this.document.items.get(target.dataset.itemId);
    if (!item) return ui.notifications.warn("Item not found.");
    const ok = await DialogV2.confirm({
      window:  { title: `Delete ${item.name}?` },
      content: `<p>Remove <strong>${item.name}</strong> from the kingdom?</p>`,
    });
    if (ok) item.delete();
  }

  static async _km_toggleBuildCheck(event, target) {
    const item = this.document.items.get(target.dataset.itemId);
    if (!item) return;
    const idx    = Number(target.dataset.checkIdx);
    const checks = foundry.utils.deepClone(item.system.buildState.checks);
    checks[idx].passed = !checks[idx].passed;
    if (!checks[idx].passed) checks[idx].dc = Math.max(1, checks[idx].dc - 1);
    const lbl = STAT_SHORT[checks[idx].stat] ?? checks[idx].stat;
    await item.update({ "system.buildState.checks": checks });
    await this.document.update(this._logUpdate(`${item.name} ${lbl} — ${checks[idx].passed ? "passed" : `failed (DC→${checks[idx].dc})`}`));
  }

  static async _km_activateAsset(event, target) {
    const item = this.document.items.get(target.dataset.itemId);
    if (!item) return;

    // Find predecessor before updating — another asset that declared this one as its upgrade target
    const predecessor = this.document.items.find(i =>
      i.type === "kingdom-manager.asset" && i.system.upgradeTargetId === item.id
    );
    // An upgrade in progress points back at the unit or building it replaces; once it is active that link goes, and the
    // next step of its chain (kept by _km_startUpgrade) takes its place. A fresh activation keeps whatever link it has.
    const updateData = { "system.buildState.active": true };
    const next = item.flags?.["kingdom-manager"]?.nextUpgrade;
    if (predecessor || next !== undefined) updateData["system.upgradeTargetId"] = next ?? "";
    if (next !== undefined) updateData["flags.kingdom-manager.-=nextUpgrade"] = null;
    await item.update(updateData);

    if (predecessor) await predecessor.delete();

    const verb = item.system.assetType === "unit" ? "mustered and ready" : "completed and active";
    const suffix = predecessor ? `, replacing ${predecessor.name}` : "";
    await this.document.update(this._logUpdate(`${item.name} ${verb}${suffix}.`));
    ui.notifications.info(`${item.name} is now ${verb}.${predecessor ? ` ${predecessor.name} removed.` : ""}`);
  }

  static async _km_startUpgrade(event, target) {
    const item      = this.document.items.get(target.dataset.itemId);
    const upgradeId = target.dataset.upgradeId;
    if (!item || !upgradeId) return;

    const worldItem = await loadUpgradeTemplate(upgradeId);   // a world item, or an entry of the Kingdom Assets compendium
    if (!worldItem || !["asset","unit","mebhaigl"].includes(worldItem.system?.assetType)) {
      ui.notifications.warn("Upgrade source item not found in the world items or the Kingdom Assets compendium.");
      return;
    }
    // A Mebhaighl source can only be built up, and never beyond the magic its province has left
    if (worldItem.system.assetType === "mebhaigl") {
      if ((worldItem.system.level ?? 0) <= (item.system.level ?? 0)) {
        ui.notifications.warn(`${worldItem.name} is level ${worldItem.system.level}: an upgrade must be a higher level than ${item.name} (level ${item.system.level}).`);
        return;
      }
      const prov = this._getState().provinces.find(p => p.id === item.system.provinceId);
      const cap  = Math.min(MEBHAIGL_MAX_LEVEL, prov?.magicRemaining ?? MEBHAIGL_MAX_LEVEL);
      if (worldItem.system.level > cap) {
        ui.notifications.warn(`${prov?.name ?? "The province"} has only ${prov?.magicRemaining ?? 0} magic left: a level ${worldItem.system.level} source cannot be built there.`);
        return;
      }
    }

    const itemData = worldItem.toObject();
    itemData.system.provinceId      = item.system.provinceId || "";
    itemData.system.location        = item.system.location   || "";
    // The copy points back at the item it replaces while it is in progress (buildProvinceData pairs them by it), so its own
    // next step in the chain is kept in a flag and put back when it is activated (_km_activateAsset)
    const nextUpgrade = worldItem.system.upgradeTargetId || "";
    itemData.system.upgradeTargetId = item.id; // WIP → active (for buildProvinceData)
    foundry.utils.setProperty(itemData, "flags.kingdom-manager.nextUpgrade", nextUpgrade);
    itemData.sort = (item.sort ?? 0) + 100;
    // A Mebhaighl source's Magic upkeep is its level (the stored copy may be stale)
    if (itemData.system.assetType === "mebhaigl") itemData.system.upkeep = { ...itemData.system.upkeep, magic: itemData.system.level ?? 1 };

    // Initialize build checks from stats, same logic as _onDrop
    const sys    = itemData.system;
    const baseDC = (sys.buildBaseDC > 0) ? sys.buildBaseDC : 12;
    itemData.system.buildBaseDC = baseDC;
    itemData.system.buildState = sys.skipChecks
      ? { active: true, checks: [] }
      : { active: false, checks: initialBuildChecks(sys, baseDC) };

    if (sys.skipChecks) {
      // Nothing to roll, so the upgrade is complete at once: no link back, the next step of the chain stays
      itemData.system.upgradeTargetId = nextUpgrade;
      delete itemData.flags?.["kingdom-manager"]?.nextUpgrade;
    }
    const [created] = await this.document.createEmbeddedDocuments("Item", [itemData]);
    if (!created) return;

    if (sys.skipChecks) {
      const replaced = item.name;
      await item.delete();
      const verb = created.system.assetType === "unit" ? "mustered and ready" : "completed and active";
      await this.document.update(this._logUpdate(`${created.name} ${verb}, replacing ${replaced}.`));
      ui.notifications.info(`${created.name} is now ${verb}. ${replaced} removed.`);
      return;
    }

    // Active asset → WIP (for _km_activateAsset predecessor deletion)
    await item.update({ "system.upgradeTargetId": created.id });
    ui.notifications.info(`${created.name} added as an upgrade-in-progress for ${item.name}.`);
  }

  static async _km_toggleDomainTurn(event, target) {
    const turn  = Number(target.dataset.turn);
    const field = `system.turn.domainTurn${turn}Used`;
    const cur   = turn === 1 ? (this.document.system.turn.domainTurn1Used ?? false)
                              : (this.document.system.turn.domainTurn2Used ?? false);
    await this._updateActor({ [field]: !cur });
  }

  static async _km_degarrison(event, target) {
    const item = this.document.items.get(target.dataset.itemId);
    if (item) await this._updateItem(item, { "system.garrisonAssetId": "" });
  }

  _sameProvince(unit, asset) {
    if (!unit || !asset) return false;
    if (unit.system.provinceId && unit.system.provinceId === asset.system.provinceId) return true;
    if (unit.system.location) {
      const prov = this.document.items.get(asset.system.provinceId);
      if (prov && unit.system.location === prov.name) return true;
    }
    return false;
  }

  async _km_assignGarrison(unit, assetId) {
    const asset = this.document.items.get(assetId);
    if (!asset || !(asset.system.unitSlots > 0)) return;
    if (!canGarrison(unit.system)) {
      ui.notifications.warn(`${unit.name} is a ${unit.system.unitType} unit: only garrison and army units can be garrisoned.`);
      return;
    }
    if (unit.system.garrisonAssetId === assetId) return;
    if (!this._sameProvince(unit, asset)) {
      ui.notifications.warn(`${unit.name} is not in the same province as ${asset.name}.`);
      return;
    }

    const slots = asset.system.unitSlots;
    const currently = this.document.items.filter(i =>
      i.type === "kingdom-manager.asset" &&
      canGarrison(i.system) &&
      i.system.buildState?.active &&
      i.system.garrisonAssetId === assetId &&
      i.id !== unit.id
    );

    if (currently.length < slots) {
      await this._updateItem(unit, { "system.garrisonAssetId": assetId });
    } else {
      ui.notifications.warn(`All ${slots} garrison slot(s) in ${asset.name} are occupied. Use the × button on a garrisoned unit to free a slot first.`);
    }
  }

  static async _km_accumulateWealth(event, target) {
    const treasury    = this.document.system.treasury ?? 0;
    const dc          = 10 + treasury;
    const stat        = "wealth";
    const state       = this._getState();
    const kingdomBonus = state.buildBonus[stat] ?? 0;

    const rulers   = this.document.system.rulers ?? [];
    if (!rulers.length) return ui.notifications.warn("No rulers defined.");
    const eligible = this._getEligibleRulers();
    if (!eligible.length) return ui.notifications.warn("You don't own any eligible rulers.");

    const dTurnsLeft = this._getDomainTurnsLeft();
    const rulerOpts  = this._buildRulerOptions(eligible, rulers, dTurnsLeft, stat) || `<option disabled>No turns available</option>`;

    const result = await DialogV2.prompt({
      window:  { title: `Accumulate Wealth — DC ${dc}` },
      content: `<p style="margin-bottom:8px;">DC <strong>${dc}</strong> (10 + Treasury ${treasury}) · Kingdom Wealth bonus +<strong>${kingdomBonus}</strong></p>
                <div style="display:flex;flex-direction:column;gap:8px;">
                  <label>Ruler<select name="rulerSel" style="width:100%;margin-top:4px;">${rulerOpts}</select></label>
                  <label style="display:flex;align-items:center;gap:8px;font-size:12px;">
                    <input type="checkbox" name="advantage" style="width:16px;height:16px;" />
                    <span>Help action — another ruler assists (advantage: roll 2d20 take highest)</span>
                  </label>
                </div>`,
      ok: { label: "Roll", callback: (e, btn) => ({
        rulerSel:  btn.form.elements.rulerSel.value,
        advantage: btn.form.elements.advantage?.checked ?? false,
      })}
    });
    if (result === null || result === undefined) return;

    const { ruler, usePersonalTurn } = this._parseRulerSelection(result.rulerSel, rulers);
    const profBonus = this._getRulerProfBonus(ruler, stat);

    const roll = await this._rollD20(
      [[profBonus, "prof"], [kingdomBonus, "kingdom"]],
      result.advantage,
      `${ruler.name} — Accumulate Wealth DC ${dc}`
    );

    const turnUpdates = this._buildTurnConsumptionUpdates(usePersonalTurn, ruler);
    if (roll.total >= dc) {
      const gainRoll = new Roll("1d4");
      await gainRoll.evaluate();
      await gainRoll.toMessage({
        speaker: ChatMessage.getSpeaker({ actor: this.document }),
        flavor:  `Treasure accumulated`
      });
      const gained      = gainRoll.total;
      const newTreasury = treasury + gained;
      await this._updateActor({ "system.treasury": newTreasury, ...this._logUpdate(`${ruler.name} — Accumulate Wealth: passed (${roll.total} vs DC ${dc}), +${gained} Treasury → ${newTreasury}`), ...turnUpdates });
      ui.notifications.info(`${ruler.name} accumulated ${gained} Treasure! Treasury: ${newTreasury}.`);
    } else {
      await this._updateActor({ ...this._logUpdate(`${ruler.name} — Accumulate Wealth: failed (${roll.total} vs DC ${dc})`), ...turnUpdates });
      ui.notifications.warn(`${ruler.name} failed to accumulate Wealth (${roll.total} vs DC ${dc}).`);
    }
  }

  static async _km_rollBuildCheck(event, target) {
    const itemId   = target.dataset.itemId;
    const checkIdx = Number(target.dataset.checkIdx);
    const item     = this.document.items.get(itemId);
    if (!item) return;

    const check = item.system.buildState?.checks?.[checkIdx];
    if (!check) return ui.notifications.error(`Check ${checkIdx} not found on ${item.name}.`);

    // Assets and Mebhaighl sources: max 2 build checks per turn
    if (["asset", "mebhaigl"].includes(item.system.assetType)) {
      const turnNum    = this.document.system.turn.number;
      const log        = this.document.system.turn.log ?? [];
      const checkVerb2 = "Build check";
      const checksThisTurn = log.filter(e =>
        (e.startsWith(`[T${turnNum}]`) || e.startsWith(`[T${turnNum}|`)) && e.includes(checkVerb2) && e.includes(item.name)
      ).length;
      if (checksThisTurn >= 2) {
        return ui.notifications.warn(`${item.name} has already used 2 build checks this turn.`);
      }
    }

    const { stat, dc } = check;
    const state        = this._getState();
    const kingdomBonus = state.buildBonus[stat] ?? 0;
    const statLabel    = STAT_LABELS[stat] ?? stat;
    const checkVerb    = { province:"Claiming check", unit:"Muster check" }[item.system.assetType] ?? "Build check";

    const rulers   = this.document.system.rulers ?? [];
    if (!rulers.length) return ui.notifications.warn("No rulers defined.");
    const eligible = this._getEligibleRulers();
    if (!eligible.length) return ui.notifications.warn("You don't own any eligible rulers.");

    const dTurnsLeft = this._getDomainTurnsLeft();
    const rulerOpts  = this._buildRulerOptions(eligible, rulers, dTurnsLeft, stat) || `<option disabled>No turns available</option>`;

    const rulerResult = await DialogV2.prompt({
      window:  { title: `${checkVerb}: ${item.name} — ${statLabel}` },
      content: `<p style="margin-bottom:8px;">DC <strong>${dc}</strong> · Kingdom bonus +<strong>${kingdomBonus}</strong></p>
                <div style="display:flex;flex-direction:column;gap:8px;">
                  <label>Ruler<select name="rulerSel" style="width:100%;margin-top:4px;">${rulerOpts}</select></label>
                  <label style="display:flex;align-items:center;gap:8px;font-size:12px;">
                    <input type="checkbox" name="advantage" style="width:16px;height:16px;" />
                    <span>Help action — another ruler assists (advantage: roll 2d20 take highest)</span>
                  </label>
                </div>`,
      ok: { label: "Roll", callback: (e, btn) => ({
        rulerSel:  btn.form.elements.rulerSel.value,
        advantage: btn.form.elements.advantage?.checked ?? false,
      })}
    });
    if (rulerResult === null || rulerResult === undefined) return;
    const { ruler, usePersonalTurn } = this._parseRulerSelection(rulerResult.rulerSel, rulers);
    const advantage = rulerResult.advantage ?? false;
    const profBonus = this._getRulerProfBonus(ruler, stat);

    // Pre-roll treasury
    const treasury = this.document.system.treasury ?? 0;
    let preTreasury = 0;
    if (treasury > 0) {
      const maxPre = Math.min(5, treasury);
      preTreasury = await DialogV2.prompt({
        window:  { title: "Treasury — before roll" },
        content: `<p style="margin-bottom:8px;">Treasury: <strong>${treasury}</strong> · Spend before roll for +1/pt (max ${maxPre})</p>
                  <label>Points to spend<input type="number" name="spend" value="0" min="0" max="${maxPre}" style="width:100%;margin-top:4px;" /></label>`,
        ok: { label: "Confirm", callback: (e, btn) => Math.min(maxPre, Math.max(0, Number(btn.form.elements.spend.value))) }
      }) ?? 0;
    }

    // Pre-treasury deduction committed; roll
    if (preTreasury > 0) await this._updateActor({ "system.treasury": Math.max(0, treasury - preTreasury) });
    const roll = await this._rollD20(
      [[profBonus, "prof"], [kingdomBonus, "kingdom"], [preTreasury, "treasury"]],
      advantage,
      `${ruler.name} — ${checkVerb}: ${item.name} (${statLabel}) DC ${dc}`
    );

    const { passed } = roll.total >= dc
      ? { passed: true }
      : await this._postRollRecovery(roll.total, dc);

    // Save
    const freshItem = this.document.items.get(itemId);
    if (!freshItem) return;
    const checks = foundry.utils.deepClone(freshItem.system.buildState.checks);
    if (!checks[checkIdx]) return;
    checks[checkIdx].passed = passed;
    if (!passed) checks[checkIdx].dc = Math.max(1, dc - 1);

    const lbl       = STAT_SHORT[stat] ?? stat;
    const profPart  = profBonus > 0 ? `+${profBonus} prof` : "no prof";
    const resultTxt = passed ? `passed (${roll.total} vs DC ${dc})` : `failed (${roll.total} vs DC ${dc}, DC→${checks[checkIdx].dc})`;
    const turnUpdates = this._buildTurnConsumptionUpdates(usePersonalTurn, ruler);
    await this._updateBoth(freshItem, { "system.buildState.checks": checks },
      { ...this._logUpdate(`${ruler.name} — ${checkVerb}: ${item.name} ${lbl} [${profPart}] — ${resultTxt}`), ...turnUpdates });
    if (passed) ui.notifications.info(`${ruler.name} passed the ${lbl} check!`);
    else        ui.notifications.warn(`${ruler.name} failed. DC reduced to ${checks[checkIdx].dc}.`);
  }

  static async _km_resolveObstacle(event, target) {
    const item = this.document.items.get(target.dataset.itemId);
    if (!item) return;

    const level  = item.system.obstacleLevel;
    const dc     = item.system.obstacleDC;
    const stat   = item.system.obstacleStat;
    const state  = this._getState();
    const bonus  = state.buildBonus[stat] ?? 0;
    const turn   = this.document.system.turn.number;
    const statLbl = STAT_LABELS[stat] ?? stat;

    const rulers   = this.document.system.rulers ?? [];
    const eligible = this._getEligibleRulers();

    // Units with a matching feature stat can resolve if they are in the same province
    // Match by provinceId or by location matching the obstacle's province name
    const obstacleProvinceId   = item.system.provinceId;
    const obstacleProvince     = this.document.items.get(obstacleProvinceId);
    const obstacleProvinceName = obstacleProvince?.name ?? item.system.location ?? "";

    // A typed obstacle (Corruption, Uprising …) is resolved by units of the matching type; asset blockers by the checked stat.
    // A garrisoned army unit also quenches Disorder, but only in the province of the garrison it sits in.
    const obstacleType = OBSTACLE_TYPES[item.system.obstacleType]?.stat ? item.system.obstacleType : "";   // asset blockers / untyped: matched by checked stat
    const garrisonOf   = state.garrisonedUnitMap ?? new Map();
    const blockedIds   = this.document.system._collectBlockedIds(this.document.items.contents);   // a captured unit cannot act
    // A domain-wide obstacle (a captured agent) is resolved by a matching unit anywhere in its domain, not only in its province
    const domain = item.system.domainWide ? obstacleDomain(this.document, item.system) : null;
    const eligibleUnits = this.document.items.filter(i => {
      if (i.type !== "kingdom-manager.asset") return false;
      if (i.system.assetType !== "unit") return false;
      if (!i.system.buildState?.active || blockedIds.has(i.id)) return false;
      const garrison = garrisonOf.get(i.id);
      const types = unitResolvesTypes(i.system, !!garrison);
      if (obstacleType) { if (!types.includes(obstacleType)) return false; }
      else if (types.length ? !types.some(t => OBSTACLE_TYPES[t].stat === stat)
        : INTRIGUE_BONUS_TYPES.includes(i.system.unitType) || i.system.unitFeatureStat !== stat) return false;   // a spy has an intrigue bonus, not a stat
      // Must be in the obstacle's province (or, domain-wide, in its domain). Quenching Disorder as a garrisoned army unit counts where the garrison is.
      const viaGarrison = garrison && (i.system.unitType ?? "army") === "army";
      const homes = [];
      if (!(viaGarrison && obstacleType === "disorder")) homes.push(i);
      if (viaGarrison && (!obstacleType || obstacleType === "disorder")) homes.push(this.document.items.get(garrison.assetId));
      if (domain) return homes.some(h => h && inDomain(this.document, h, domain));
      const inProvince = h => h && ((obstacleProvinceId && h.system.provinceId === obstacleProvinceId)
        || (obstacleProvinceName && h.system.location === obstacleProvinceName));
      return homes.some(inProvince);
    });

    // An agent gets one attempt per domain turn; the obstacle keeps hurting for the rest of the month
    const triedUnits    = eligibleUnits.filter(u => u.system.resolveTurn === turn);
    const availableUnits = eligibleUnits.filter(u => u.system.resolveTurn !== turn);

    const dTurnsLeft = this._getDomainTurnsLeft();

    const rulerOpts = (
      this._buildRulerOptions(eligible, rulers, dTurnsLeft) +
      availableUnits.map(u => `<option value="unit-${u.id}">${u.name} (+${u.system.unitFeatureBonus ?? 0} ${obstacleType ? OBSTACLE_TYPES[obstacleType]?.label ?? "feature" : "feature"})</option>`).join("")
    ) || `<option value="none">No eligible roller</option>`;

    const resolveResult = await DialogV2.prompt({
      window:  { title: `Resolve: ${item.name}` },
      content: `<p style="margin-bottom:8px;">DC <strong>${dc}</strong> · ${statLbl} · kingdom bonus +<strong>${bonus}</strong></p>
                <div style="display:flex;flex-direction:column;gap:8px;">
                  <label>Who resolves?<select name="sel" style="width:100%;margin-top:4px;">${rulerOpts}</select></label>
                  ${triedUnits.length ? `<p class="hint" style="font-size:11px;margin:0;">Already tried this turn: ${triedUnits.map(u => esc(u.name)).join(", ")}</p>` : ""}
                  <label style="display:flex;align-items:center;gap:8px;font-size:12px;">
                    <input type="checkbox" name="advantage" style="width:16px;height:16px;" />
                    <span>Help action — advantage (2d20 take highest)</span>
                  </label>
                </div>`,
      ok: { label: "Roll", callback: (e, btn) => ({
        sel: btn.form.elements.sel.value,
        advantage: btn.form.elements.advantage?.checked ?? false,
      })}
    });
    if (!resolveResult || resolveResult.sel === "none") return;
    const selection     = resolveResult.sel;
    const resolveAdvantage = resolveResult.advantage ?? false;

    // Determine roller and bonus
    let rollerName, rollBonus, resolveRuler = null, usePersonalTurn = false, rollerUnit = null;
    if (selection.startsWith("unit-")) {
      rollerUnit  = this.document.items.get(selection.replace("unit-", ""));
      rollerName  = rollerUnit?.name ?? "Unit";
      rollBonus   = rollerUnit?.system.unitFeatureBonus ?? 0;
      // An agent with setbacks may ignore the order: nothing is attempted
      if (!(await this._orderObeyed(rollerUnit))) {
        await this._updateBoth(rollerUnit, { "system.resolveTurn": turn },
          this._logUpdate(`${rollerName} ignored the order to resolve ${item.name} — the attempt is wasted`));
        return;
      }
    } else {
      ({ ruler: resolveRuler, usePersonalTurn } = this._parseRulerSelection(selection, rulers));
      rollerName = resolveRuler?.name ?? "Ruler";
      rollBonus  = resolveRuler ? this._getRulerProfBonus(resolveRuler, stat) : 0;
    }

    const roll = await this._rollD20(
      [[rollBonus, "bonus"], [bonus, "kingdom"]],
      resolveAdvantage,
      `${rollerName} — Resolve: ${item.name} DC ${dc}${resolveAdvantage ? " [advantage]" : ""}`
    );

    const turnUpdates = resolveRuler ? this._buildTurnConsumptionUpdates(usePersonalTurn, resolveRuler) : {};
    if (rollerUnit) await this._updateItem(rollerUnit, { "system.resolveTurn": turn });   // success or not, that was its attempt
    if (roll.total >= dc) {
      const redRoll = new Roll("1d4");
      await redRoll.evaluate();
      await redRoll.toMessage({ speaker: ChatMessage.getSpeaker({ actor: this.document }),
        flavor: `Level reduction: ${item.name}` });
      const newLevel = Math.max(0, level - redRoll.total);
      await this._updateBoth(item, { "system.obstacleLevel": newLevel },
        { ...this._logUpdate(`${rollerName} resolved ${item.name} (${roll.total} vs DC ${dc}, -${redRoll.total}): level ${level}→${newLevel}${newLevel === 0 ? " RESOLVED!" : ""}`), ...turnUpdates });
      if (newLevel === 0) ui.notifications.info(`${item.name} has been resolved!`);
      else                ui.notifications.info(`${item.name} level reduced to ${newLevel}.`);
    } else if (rollerUnit) {
      // An agent that fails suffers a setback, however badly it missed
      const setback = (rollerUnit.system.setback ?? 0) + 1;
      await this._updateBoth(rollerUnit, { "system.setback": setback },
        this._logUpdate(`${rollerName} failed to resolve ${item.name} (${roll.total} vs DC ${dc}): level unchanged at ${level} · ${rollerName} suffers a setback (setback ${setback})`));
      ui.notifications.warn(`${rollerName} failed and suffers a setback (${setback}).`);
    } else {
      await this._updateActor({ ...this._logUpdate(`${rollerName} failed to resolve ${item.name} (${roll.total} vs DC ${dc}): level unchanged at ${level}`), ...turnUpdates });
      ui.notifications.warn(`Failed to resolve ${item.name}.`);
    }
  }
}

// ── Module-level helpers ───────────────────────────────────────────────────────

/**
 * The creature types (dnd5e `details.type.value`) that are also ancestries of the army module, under that ancestry's
 * name: an undead lord, an archfey or a giant is that ancestry. A generic "humanoid" says nothing about the race, and
 * types the army module has no ancestry for (beast, dragon, …) are left out.
 */
const TYPE_ANCESTRY = { undead: "undead", fey: "fey", giant: "giant", construct: "construct", fiend: "fiend", plant: "plant", monstrosity: "monstrous" };

/**
 * The race names of an actor, lowercase: its race/species item (player characters, and NPCs with a species), or what an
 * NPC has instead — the creature subtype ("human"), the custom type, or a creature type that is an ancestry ("undead").
 * Raw ids and the generic creature type ("humanoid") are left out.
 */
export function actorRaces(actor) {
  const d = actor?.system?.details ?? {};
  const type = typeof d.type?.value === "string" ? TYPE_ANCESTRY[d.type.value.trim().toLowerCase()] : "";
  const names = [d.race?.name, actor?.items?.find(i => i.type === "race")?.name, d.type?.subtype, d.type?.custom, type];
  return [...new Set(names.filter(n => typeof n === "string").map(n => n.trim().toLowerCase()).filter(Boolean))];
}

/**
 * The races of the actors a ruler is: rulers are found by name, and a world can hold several actors with the same
 * name (an NPC and its copy, a character and an NPC), so every one counts. The ruler card and the ancestry match
 * both use this, so what the card shows is what the match compared.
 */
export function rulerRaces(name) {
  const named = game.actors?.filter(a => a.name === name) ?? [];
  return { found: named.length > 0, races: [...new Set(named.flatMap(actorRaces))] };
}

/**
 * Does any ruler share the unit's ancestry? Rulers are found by actor name; a race matches when one name contains the
 * other. `report` says what was found for each ruler, for the notice shown when nothing matches.
 */
export function rulerAncestryMatch(rulers, ancestry) {
  const report = [];
  let raceMatch = false;
  for (const ruler of rulers) {
    const { found, races } = rulerRaces(ruler.name);
    if (races.some(r => r.includes(ancestry) || ancestry.includes(r))) raceMatch = true;
    report.push(`${ruler.name} (${found ? (races.length ? races.join(" / ") : "no race found") : "no actor with this name"})`);
  }
  return { raceMatch, report };
}

function buildBlockedIds(items) {
  const blocked = new Set();
  for (const i of items) {
    if (i.type === "kingdom-manager.asset" && i.system.assetType === "obstacle"
        && (i.system.obstacleLevel ?? 0) > 0 && i.system.blockedAssetId)
      blocked.add(i.system.blockedAssetId);
  }
  return blocked;
}

function buildRatingDisplay(state) {
  return STATS.map(stat => {
    const generated  = state.ratings[stat]    ?? 0;
    const upkeep     = state.upkeep[stat]     ?? 0;
    const headroom   = state.headroom[stat]   ?? 0;
    const buildBonus = state.buildBonus[stat] ?? 0;
    const barPct     = generated > 0 ? Math.min(100, Math.round((upkeep/generated)*100)) : (upkeep > 0 ? 100 : 0);
    const tooltip    = stat === "magic"
      ? (state.provinces ?? []).map(p => `${p.name}: ${p.magicPotential} − ${p.devLoad} = ${p.magicRemaining}`).join("\n")
      : "";
    return { stat, generated, upkeep, headroom, buildBonus, over: headroom < 0, barPct, tooltip };
  });
}

/** Template fields for a unit's bonus tag, e.g. "Corruption +2" (obstacle type) or "Intrigue +1". */
function featureView(system, garrisoned) {
  const f = unitFeatureInfo(system, garrisoned);
  return { hasFeature: !!f, featureLabel: f?.label ?? "", featureStat: f?.stat ?? "", featureBonus: f?.bonus ?? 0, setback: system.setback ?? 0 };
}

/**
 * The build checks a new asset starts with: one per stat it has a value for (buildings and Mebhaighl sources add their
 * upkeep to the DC), a province's Magic check comes from its terrain, a Mebhaighl source always has a Magic check that
 * gets harder with its level, and anything left without a check gets a Social one.
 */
function initialBuildChecks(sys, baseDC) {
  const type   = sys.assetType;
  const checks = [];
  for (const [stat, val] of Object.entries(sys.stats ?? {})) {
    if (val === null || val === undefined) continue;
    if (type === "province" && stat === "magic") continue;
    const upkeepCost = (type === "asset" || type === "mebhaigl") ? (sys.upkeep?.[stat] ?? 0) : 0;
    checks.push({ stat, dc: baseDC + Math.abs(val) + upkeepCost, passed: false });
  }
  if (type === "province") {
    const terrain = CONFIG.KingdomManager.TERRAIN_TYPES[sys.terrainType] ?? { magicPotential: 0 };
    if (terrain.magicPotential > 0) checks.push({ stat: "magic", dc: baseDC + terrain.magicPotential, passed: false });
  }
  if (type === "mebhaigl" && !checks.some(c => c.stat === "magic")) checks.push({ stat: "magic", dc: baseDC + (sys.level ?? 1), passed: false });
  if (!checks.length) checks.push({ stat: "social", dc: baseDC, passed: false });
  return checks;
}

/** Template data for one obstacle row (shared by the province lists and the "outside the domain" list). */
function buildObstacleRow(i, state, byId, provinceName) {
  const blockedAsset = i.system.blockedAssetId ? byId.get(i.system.blockedAssetId) : null;
  return {
    id: i.id, name: i.name, system: i.system,
    dc: i.system.obstacleDC, bonus: state.buildBonus[i.system.obstacleStat] ?? 0,
    stat: i.system.obstacleStat,
    upkeepDrain: blockedAsset ? null : Math.ceil((i.system.obstacleLevel ?? 0) / 2),
    blockedAssetName: blockedAsset?.name ?? null,
    blockedAssetWhere: blockedAsset?.system.location ?? "",
    isGM: state._isGM, canRoll: state._canRoll,
    provinceName,
  };
}

/** Pills of the stats that cost something (label and cost); a null or 0 stat is skipped. `withStat` adds the stat id. */
const statPills = (stats, withStat = false) => Object.entries(stats ?? {})
  .filter(([, v]) => v !== null && v !== undefined && v !== 0)
  .map(([stat, v]) => ({ ...(withStat && { stat }), label: STAT_SHORT[stat] ?? stat, cost: Math.abs(v) }));

/** Build / claim / muster checks with the kingdom's bonus in each check's stat. */
const checksWithBonus = (checks, state) => (checks ?? []).map(c => ({ ...c, buildBonus: state.buildBonus[c.stat] ?? 0 }));

/** The muster or build in progress that upgrades an item, as the upgrade partial shows it (null when there is none). */
const upgradeView = (u, state, activateLabel) => u ? {
  id: u.id, name: u.name, system: u.system,
  canRoll: state._canRoll, isGM: state._isGM,
  checks: checksWithBonus(u.system.buildState?.checks, state),
  activateIcon: "fas fa-check-circle", activateLabel, passedLabel: "Passed",
  pills: statPills(u.system.stats),
} : null;

/** The next rank offered under an item: a world item or compendium entry of the expected asset type (null otherwise). */
const potentialUpgradeView = (item, assetType) => {
  const template = findUpgradeTemplate(item.system.upgradeTargetId);
  return template && template.system?.assetType === assetType
    ? { id: template.id, name: template.name, system: template.system, pills: statPills(template.system.stats) }
    : null;
};

/** The claimed provinces' ids and names, and whether a unit stands in one of them (by province or by location). */
function claimedProvinces(items) {
  const ids = new Set(), names = new Set();
  for (const i of items) {
    if (i.type === "kingdom-manager.asset" && i.system.assetType === "province" && i.system.buildState?.active) { ids.add(i.id); names.add(i.name); }
  }
  return { ids, names, isStationed: unit => ids.has(unit.system.provinceId) || !!(unit.system.location && names.has(unit.system.location)) };
}

function buildItemIndex(items) {
  const byId            = new Map();
  const byProvince      = new Map(); // provinceId → item[]
  const unitsByLocation = new Map(); // locationName → active unit[]

  for (const i of items) {
    byId.set(i.id, i);
    if (i.type !== "kingdom-manager.asset") continue;
    const pid = i.system.provinceId;
    if (pid) {
      if (!byProvince.has(pid)) byProvince.set(pid, []);
      byProvince.get(pid).push(i);
    }
    if (i.system.assetType === "unit" && i.system.buildState?.active && i.system.location) {
      if (!unitsByLocation.has(i.system.location)) unitsByLocation.set(i.system.location, []);
      unitsByLocation.get(i.system.location).push(i);
    }
  }
  return { byId, byProvince, unitsByLocation };
}

function buildProvinceData(items, state, blockedIds, itemIndex) {
  const { byId, byProvince, unitsByLocation } = itemIndex;

  // Reverse garrison map: assetId → [{id, name}]
  const garrisonedByAsset = new Map();
  for (const [unitId, info] of (state.garrisonedUnitMap ?? new Map())) {
    if (!garrisonedByAsset.has(info.assetId)) garrisonedByAsset.set(info.assetId, []);
    const unit = byId.get(unitId);
    if (unit) garrisonedByAsset.get(info.assetId).push({ id: unitId, name: unit.name });
  }

  return state.provinces.map(prov => {
    const provItems = byProvince.get(prov.id) ?? [];
    const devPct    = prov.magicPotential > 0 ? Math.min(100, Math.round((prov.devLoad/prov.magicPotential)*100)) : 0;
    const devClass  = devPct >= 100 ? "full" : devPct >= 60 ? "warn" : "safe";

    // WIP assets/units that are upgrades of an active item — render indented under their target.
    // Only a link to an item of this kingdom makes a work in progress an upgrade: a freshly dropped template carries
    // the link to its own next rank (a compendium or world id), and must still show as a plain work in progress.
    const upgradeByTargetId = new Map();
    for (const i of provItems) {
      if (!["asset","unit","mebhaigl"].includes(i.system.assetType) || i.system.buildState?.active || !byId.has(i.system.upgradeTargetId)) continue;
      upgradeByTargetId.set(i.system.upgradeTargetId, i);
    }
    const upgradeItemIds = new Set([...upgradeByTargetId.values()].map(i => i.id));

    const assets = (prov.assets ?? []).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)).map(i => {
      const upkeepPills = STATS
        .filter(s => (i.system.upkeep?.[s] ?? 0) > 0)
        .map(s => ({ label: STAT_SHORT[s], cost: i.system.upkeep[s] }));
      const upgrade = upgradeView(upgradeByTargetId.get(i.id), state, "Activate");
      // potentialUpgrade: upgradeTargetId points to a world item or a compendium entry (not yet embedded)
      const potentialUpgrade = upgrade ? null : potentialUpgradeView(i, i.system.assetType === "mebhaigl" ? "mebhaigl" : "asset");

      const unitSlots = i.system.unitSlots ?? 0;
      return {
        id: i.id, name: i.name, system: i.system,
        isGM: state._isGM, canRoll: state._canRoll,
        isBlocked: blockedIds.has(i.id),
        isFeature: !!ASSET_TYPES[i.system.assetType]?.isFeature,
        featureLabel: { resource: "Resource", trait: "Trait" }[i.system.assetType] ?? "",
        featureIcon:  { resource: "fas fa-seedling", trait: "fas fa-star" }[i.system.assetType] ?? "",
        isMebhaigl: i.system.assetType === "mebhaigl",
        unitSlots,
        garrisonedUnits: unitSlots > 0 ? (garrisonedByAsset.get(i.id) ?? []) : [],
        journalId: i.system.journalId ?? "",
        upkeepPills,
        upgrade,
        potentialUpgrade,
        hasNotes: !!(i.system.description || potentialUpgrade),
      };
    });

    // Sum province base + asset stats for collapsed header display
    const assetTotals = { military: 0, wealth: 0, social: 0, magic: 0 };
    if (prov.item.system.buildState?.active !== false) {
      for (const stat of ["military", "wealth", "social"]) assetTotals[stat] += prov.stats[stat] ?? 0;
    }
    for (const a of (prov.assets ?? [])) {
      if (blockedIds.has(a.id)) continue;
      for (const stat of STATS) assetTotals[stat] += a.system.stats[stat] ?? 0;
    }

    const wipAssets = provItems
      .filter(i => ["asset","unit","mebhaigl"].includes(i.system.assetType) && !i.system.buildState?.active && !upgradeItemIds.has(i.id))
      .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
      .map(i => {
        const isMuster = i.system.assetType === "unit";
        return {
          id: i.id, name: i.name, system: i.system,
          isMuster,
          canRoll: state._canRoll, isGM: state._isGM,
          checks: checksWithBonus(i.system.buildState?.checks, state),
          activateIcon: isMuster ? "fas fa-drum" : "fas fa-check-circle",
          activateLabel: isMuster ? "Muster unit" : "Activate",
          passedLabel: "Passed",
        };
      });

    const claimingProv = prov.item.system.buildState?.active === false ? {
      id: prov.id, name: prov.name, system: prov.item.system, isClaiming: true,
      canRoll: state._canRoll, isGM: state._isGM,
      checks: checksWithBonus(prov.item.system.buildState?.checks, state),
      activateIcon: "fas fa-flag", activateLabel: "Claim province", passedLabel: "Claimed",
    } : null;

    const obstacles = provItems
      .filter(i => i.system.assetType === "obstacle")
      .map(i => buildObstacleRow(i, state, byId, prov.name));

    // Units stationed here: those indexed by location name + those by provinceId with no location set
    const stationedUnits = [
      ...(unitsByLocation.get(prov.name) ?? []),
      ...provItems.filter(i => i.system.assetType === "unit" && i.system.buildState?.active && !i.system.location),
    ].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)).map(i => {
      const pills = statPills(i.system.stats, true);
      const garrisonInfo = state.garrisonedUnitMap?.get(i.id) ?? null;
      const isGarrisoned = !!garrisonInfo;
      const upgrade          = upgradeView(upgradeByTargetId.get(i.id), state, "Muster");
      const potentialUpgrade = upgrade ? null : potentialUpgradeView(i, "unit");
      return {
        id: i.id, name: i.name, system: i.system, pills,
        isGM:              state._isGM,
        isBlocked:         blockedIds.has(i.id),
        isGarrisoned,
        garrisonAssetName: garrisonInfo?.assetName ?? "",
        unitType:          i.system.unitType ?? "army",
        ...featureView(i.system, isGarrisoned),
        journalId:         i.system.journalId ?? "",
        warfareActorId:    i.system.warfareActorId ?? "",
        mercenary:         i.system.mercenary ?? false,
        upgrade,
        potentialUpgrade,
        hasNotes:          !!(i.system.description || potentialUpgrade),
      };
    });

    return { ...prov, devPct, devClass, assets, wipAssets, obstacles, claimingProv, stationedUnits, isGM: state._isGM, canRoll: state._canRoll, assetTotals };
  });
}

function buildUnitData(items, state, garrisonedUnitIds = new Set(), blockedIds, itemIndex) {
  const { byId } = itemIndex;
  const claimed = claimedProvinces(items);

  return items.filter(i => {
    if (i.type !== "kingdom-manager.asset" || i.system.assetType !== "unit" || !i.system.buildState?.active) return false;
    if (i.system.location) return !claimed.names.has(i.system.location);
    return !claimed.ids.has(i.system.provinceId);
  }).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)).map(unit => {
    const pills = statPills(unit.system.stats, true);
    const provinceItem = byId.get(unit.system.provinceId);
    return {
      id: unit.id, name: unit.name, system: unit.system, pills,
      isOver: Object.values(state.headroom).some(v => v < 0),
      provinceName: unit.system.location || (provinceItem?.system.assetType === "province" ? provinceItem.name : null) || "—",
      isGM: state._isGM, canRoll: state._canRoll,
      isBlocked:      blockedIds.has(unit.id),
      isGarrisoned:   garrisonedUnitIds.has(unit.id),
      unitType:       unit.system.unitType ?? "army",
      ...featureView(unit.system, garrisonedUnitIds.has(unit.id)),
      warfareActorId: unit.system.warfareActorId ?? "",
      mercenary:      unit.system.mercenary ?? false,
    };
  });
}
