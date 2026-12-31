// scripts/index.js — Kingdom Manager module entry point

import { revealIntel, createObstacle, agentMishap } from "./intrigue.js";
import { KingdomActorData }                          from "./models/KingdomActor.js";
import { AssetItemData, TERRAIN_TYPES, ASSET_TYPES } from "./models/AssetItem.js";
import { KingdomSheet }                              from "./sheets/KingdomSheet.js";
import { AssetSheet }                                from "./sheets/AssetSheet.js";
import { registerHelpers, loadAssetIndex }           from "./helpers.js";

const STUB = Object.freeze({
  _redirectKeys() {},
  get() { return null; },
  has() { return false; },
  set() {},
  forEach() {},
});

Hooks.once("init", () => {
  console.log("Kingdom Manager | Initialising");

  registerHelpers();

  Object.assign(CONFIG.Actor.dataModels, { "kingdom-manager.kingdom": KingdomActorData });
  Object.assign(CONFIG.Item.dataModels,  { "kingdom-manager.asset": AssetItemData });
  CONFIG.KingdomManager = { TERRAIN_TYPES, ASSET_TYPES };

  CONFIG.Actor.sheetClasses["kingdom-manager.kingdom"] = {
    "kingdom-manager.KingdomSheet": {
      id: "kingdom-manager.KingdomSheet", cls: KingdomSheet,
      default: true, label: "Kingdom Sheet", canBeDefault: true, canConfigure: true,
    }
  };
  CONFIG.Item.sheetClasses["kingdom-manager.asset"] = {
    "kingdom-manager.AssetSheet": {
      id: "kingdom-manager.AssetSheet", cls: AssetSheet,
      default: true, label: "Asset Sheet", canBeDefault: true, canConfigure: true,
    }
  };

  // dnd5e's `sourcedItems` getter breaks on actor types that are not its own: prepareData stamps a no-op STUB
  // on every kingdom actor instance, which overrides that prototype getter
  const _origPrepareData = Actor.prototype.prepareData;
  Actor.prototype.prepareData = function() {
    _origPrepareData.call(this);
    if (this.type === "kingdom-manager.kingdom") {
      // Use defineProperty to override even if a getter exists on the prototype
      const desc = Object.getOwnPropertyDescriptor(this, "sourcedItems");
      if (!desc || desc.configurable) {
        Object.defineProperty(this, "sourcedItems", {
          value: STUB, configurable: true, writable: true, enumerable: false
        });
      }
    }
  };

  game.settings.register("kingdom-manager", "darkMode", {
    name:    "Dark mode",
    hint:    "Use a dark colour scheme for the kingdom sheet.",
    scope:   "client",
    config:  true,
    type:    Boolean,
    default: false,
    onChange: () => rerenderOpenSheets(KingdomSheet, AssetSheet),   // _onRender applies the class
  });

  game.settings.register("kingdom-manager", "showMoveCost", {
    name: "Show movement cost on provinces",
    hint: "Display terrain movement cost on each province header.",
    scope: "client", config: true, type: Boolean, default: true
  });
});

Hooks.once("setup", () => {
  console.log("Kingdom Manager | Setup — patching sheet class");

  const _origActorSheet = Actor.prototype._getSheetClass;
  Actor.prototype._getSheetClass = function() {
    if (this.type === "kingdom-manager.kingdom") return KingdomSheet;
    return _origActorSheet.call(this);
  };

  const _origItemSheet = Item.prototype._getSheetClass;
  Item.prototype._getSheetClass = function() {
    if (this.type === "kingdom-manager.asset") return AssetSheet;
    return _origItemSheet.call(this);
  };
});

/** Re-render every open sheet of these classes (`foundry.applications.instances` is a Map of the open windows). */
function rerenderOpenSheets(...sheetClasses) {
  for (const app of foundry.applications.instances.values()) {
    if (sheetClasses.some(cls => app instanceof cls)) app.render();
  }
}

Hooks.once("ready", () => {
  // The Kingdom Assets compendium's index, with the fields an upgrade suggestion shows
  // (a kingdom sheet that is already open then shows the suggestions it could not show before)
  loadAssetIndex()
    .then(() => rerenderOpenSheets(KingdomSheet))
    .catch(err => console.error("Kingdom Manager | compendium index", err));

  // GM-side requests run one after another: a player's update and the reveal that depends on it
  // arrive back to back, and the reveal must see the update's result.
  let queue = Promise.resolve();

  async function handle(data) {
    if (data.action === "revealIntel") return revealIntel(data);
    if (data.action === "createObstacle") return createObstacle(data);
    if (data.action === "agentMishap") return agentMishap(data);
    if (data.action === "updateItem") {
      const item = game.actors.get(data.actorId)?.items.get(data.itemId);
      if (item) await item.update(data.updates);
    }
    if (data.action === "updateActor") {
      const actor = game.actors.get(data.actorId);
      if (actor) await actor.update(data.updates);
    }
    if (data.action === "updateBoth") {
      const actor = game.actors.get(data.actorId);
      const item  = actor?.items.get(data.itemId);
      if (item)  await item.update(data.itemUpdates);
      if (actor) await actor.update(data.actorUpdates);
    }
  }

  // A Mebhaighl source must fit its province's remaining magic: when a building (or a terrain change) takes magic
  // away, the active GM lowers sources that no longer fit. One client only, one run at a time.
  let capQueue = Promise.resolve();
  const enforceCaps = (item) => {
    if (item.type !== "kingdom-manager.asset" || item.parent?.type !== "kingdom-manager.kingdom") return;
    if (game.user !== game.users.activeGM) return;
    const actor = item.parent;
    capQueue = capQueue.then(() => actor.system.enforceMebhaighlCaps()).catch(err => console.error("Kingdom Manager | Mebhaighl cap", err));
  };
  Hooks.on("createItem", enforceCaps);
  Hooks.on("updateItem", enforceCaps);

  game.socket.on("module.kingdom-manager", (data) => {
    if (data.action === "intelResult") {
      if (data.userId === game.userId) ui.notifications.info(data.text);
      return;
    }
    if (!game.user.isGM) return;
    queue = queue.then(() => handle(data)).catch(err => console.error("Kingdom Manager | socket request failed", data.action, err));
  });
});
