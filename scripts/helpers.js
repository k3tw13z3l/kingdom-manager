// scripts/helpers.js — Handlebars helpers for Kingdom Manager

export function registerHelpers() {
  Handlebars.registerHelper("unitTypeIcon", (type) => {
    const icons = {
      army:       "fas fa-shield-alt",
      assassin:   "fas fa-user-ninja",
      bodyguard:  "fas fa-shield-alt",
      diplomat:   "fas fa-handshake",
      garrison:   "fas fa-chess-rook",
      guardsman:  "fas fa-user-shield",
      magistrate: "fas fa-gavel",
      merchant:   "fas fa-coins",
      prophet:    "fas fa-eye",
      sage:       "fas fa-book",
      spy:        "fas fa-user-secret",
      warden:     "fas fa-leaf",
    };
    return icons[type] ?? "fas fa-shield-alt";
  });

  // Math helpers
  Handlebars.registerHelper("add",   (...args) => args.slice(0,-1).reduce((s,v) => s + (Number(v)||0), 0));
  Handlebars.registerHelper("abs",   (a)    => Math.abs(a));
  Handlebars.registerHelper("max",   (a, b) => Math.max(a, b));
  Handlebars.registerHelper("lt",    (a, b) => a < b);
  Handlebars.registerHelper("gt",    (a, b) => a > b);
  Handlebars.registerHelper("ne",    (a, b) => a !== b);
  Handlebars.registerHelper("eq",    (a, b) => a === b);
  Handlebars.registerHelper("or",    (a, b) => a || b);
  Handlebars.registerHelper("nullish", (a, b) => a ?? b);

  // String helpers
  Handlebars.registerHelper("capitalize", str =>
    str ? str.charAt(0).toUpperCase() + str.slice(1) : "");

  // Iterate over a literal array in templates
  Handlebars.registerHelper("array", (...args) => args.slice(0, -1));

  // Build stat pills array from a stats object
  // Returns [{ label, cssClass }] for non-zero stats
  Handlebars.registerHelper("statPills", (stats) => {
    if (!stats) return [];
    const map = {
      military: { label: "Mil", pos: "km-pill-mil", neg: "km-pill-neg" },
      wealth:   { label: "Wea", pos: "km-pill-wea", neg: "km-pill-neg" },
      social:   { label: "Soc", pos: "km-pill-soc", neg: "km-pill-neg" },
      magic:    { label: "Mag", pos: "km-pill-mag", neg: "km-pill-neg" },
    };
    return Object.entries(stats)
      .filter(([, v]) => v !== null && v !== undefined)
      .map(([stat, val]) => {
        const m = map[stat] ?? { label: stat, pos: "km-pill-generic", neg: "km-pill-neg" };
        const sign = val > 0 ? "+" : val < 0 ? "-" : "";
        return {
          label:    `${m.label} ${sign}${Math.abs(val)}`,
          cssClass: val >= 0 ? m.pos : m.neg,
        };
      });
  });

  // Check if all build checks are passed
  Handlebars.registerHelper("allPassed", (checks) => {
    if (!checks?.length) return false;
    return checks.every(c => c.passed);
  });

  Handlebars.registerHelper("parseTurnTag", (entry) => parseLogEntry(entry));

  // One obstacle row (province lists and the "outside the domain" list). Context: buildObstacleRow in KingdomSheet.js.
  Handlebars.registerPartial("km-obstacle-row", `<div class="km-obstacle-row" data-item-id="{{id}}">
  <i class="fas fa-exclamation-triangle" aria-hidden="true"></i>
  <span class="km-obstacle-name">{{name}} <span class="km-obstacle-province">({{provinceName}}{{#if system.domainWide}} · whole domain{{/if}})</span></span>
  <div class="km-obstacle-score">
    <span class="km-obstacle-badge">Level {{system.obstacleLevel}}</span>
    <span class="km-obstacle-dc">DC {{dc}}</span>
    <span class="km-obstacle-stat">{{capitalize stat}} +{{bonus}}</span>
    {{#if blockedAssetName}}
    <span class="km-obstacle-upkeep km-obstacle-blocked" title="Blocks this asset while level &gt; 0">
      <i class="fas fa-ban" aria-hidden="true"></i> {{blockedAssetName}}{{#if blockedAssetWhere}} ({{blockedAssetWhere}}){{/if}}
    </span>
    {{else}}
    <span class="km-obstacle-upkeep" title="Upkeep drain per turn (all stats)">-{{upkeepDrain}} all/turn</span>
    {{/if}}
  </div>
  {{#if canRoll}}
  <span role="button" tabindex="0" data-km-action="resolveObstacle" data-item-id="{{id}}" class="km-btn-xs km-btn-danger">
    <i class="fas fa-dice-d20"></i> Resolve
  </span>
  {{/if}}
  {{#if system.description}}
  <span class="km-desc-toggle" data-target="desc-{{id}}" title="Toggle description">
    <i class="fas fa-chevron-down" aria-hidden="true"></i>
  </span>
  {{/if}}
  {{#if isGM}}<div class="km-asset-actions">
    <button type="button" data-action="editItem"   data-item-id="{{id}}"><i class="fas fa-edit" aria-hidden="true"></i></button>
    <button type="button" data-action="deleteItem" data-item-id="{{id}}"><i class="fas fa-trash" aria-hidden="true"></i></button>
  </div>{{/if}}
</div>
{{#if system.description}}
<div class="km-asset-desc" id="desc-{{id}}">{{system.description}}</div>
{{/if}}`);

  // Shared partial: WIP build/claim/upgrade check rows + activate button.
  // Context must provide: id, checks, canRoll, isGM, system.skipChecks,
  //                       activateIcon (full FA class), activateLabel, passedLabel.
  // Potential-upgrade block (light-blue box). Context: item with id, isGM, potentialUpgrade.
  Handlebars.registerPartial("km-potential-upgrade", `\
{{#if potentialUpgrade}}\
<div class="km-potential-upgrade-block" id="upgpot-{{id}}" style="display:none;">\
<div class="km-asset-row km-potential-upgrade-row">\
{{#if potentialUpgrade.system.isUnit}}<i class="{{unitTypeIcon potentialUpgrade.system.unitType}} km-unit-type-icon" aria-hidden="true"></i>{{/if}}\
<span class="km-asset-name km-upgrade-icon"><i class="fas fa-arrow-circle-up" aria-hidden="true"></i> {{potentialUpgrade.name}}{{#if potentialUpgrade.system.isMebhaigl}} · level {{potentialUpgrade.system.level}}{{/if}}{{#if potentialUpgrade.system.subtype}}<span class="km-asset-subtype">{{potentialUpgrade.system.subtype}}</span>{{/if}}</span>\
<div class="km-asset-pills">\
{{#if potentialUpgrade.system.isUnit}}\
{{#each potentialUpgrade.pills}}<span class="km-pill km-pill-upk">{{label}} -{{cost}}</span>{{/each}}\
{{else}}\
{{#each (statPills potentialUpgrade.system.stats)}}<span class="km-pill {{cssClass}}">{{label}}</span>{{/each}}\
{{/if}}\
</div>\
<span class="km-badge km-badge-avail"><i class="fas fa-arrow-circle-up" aria-hidden="true"></i> Available</span>\
<span class="km-potential-upgrade-note">Not yet started</span>\
{{#if isGM}}\
<div class="km-asset-actions">\
<button type="button" data-action="startUpgrade" data-item-id="{{id}}" data-upgrade-id="{{potentialUpgrade.id}}" class="km-btn-primary km-btn-xs">\
<i class="fas fa-hammer" aria-hidden="true"></i>\
</button>\
</div>\
{{/if}}\
</div>\
{{#if potentialUpgrade.system.description}}<div class="km-upgrade-notes">{{potentialUpgrade.system.description}}</div>{{/if}}\
</div>\
{{/if}}`);

  // Discovered secrets grouped domain → province → rows. Context: { groups } (see buildSecretGroups).
  Handlebars.registerPartial("km-secret-groups", `\
{{#each groups}}\
<div class="km-sg-domain">\
{{#if showDomain}}<div class="km-sg-domain-head"><i class="fas fa-flag" aria-hidden="true"></i> {{domain}}</div>{{/if}}\
{{#each provinces}}\
<div class="km-sg-province">\
<div class="km-sg-province-head"><i class="fas fa-map-marker-alt" aria-hidden="true"></i> {{name}}</div>\
<div class="km-sg-row km-sg-colhead"><span>Date</span><span>Agent</span><span>Secret</span><span></span></div>\
{{#each rows}}\
<div class="km-sg-row">\
<span class="km-sg-date">{{asOf}}</span>\
<span class="km-sg-agent">{{#if agent}}{{agent}}{{else}}—{{/if}}{{#if from}}<em>{{from}}</em>{{/if}}</span>\
<span class="km-sg-secret"><strong>{{title}}</strong>{{#if kind}}<em>{{kind}}</em>{{/if}}{{#if detail}}<span class="km-sg-detail">{{detail}}</span>{{/if}}</span>\
<span class="km-sg-actions">{{#if canRemove}}<button type="button" data-action="removeSecret" data-secret-id="{{id}}" class="km-btn-icon km-int-del" title="Remove"><i class="fas fa-times" aria-hidden="true"></i></button>{{/if}}</span>\
</div>\
{{/each}}\
</div>\
{{/each}}\
</div>\
{{/each}}`);

  // Upgrade-in-progress row + WIP block. Context: the upgrade object itself.
  Handlebars.registerPartial("km-upgrade-wip", `\
<div class="km-asset-row km-asset-wip km-upgrade-row" data-item-id="{{id}}">\
{{#if system.isUnit}}<i class="{{unitTypeIcon system.unitType}} km-unit-type-icon" aria-hidden="true"></i>{{/if}}\
<span class="km-asset-name"><i class="fas fa-arrow-circle-up km-upgrade-icon" aria-hidden="true"></i> {{name}}{{#if system.isMebhaigl}} · level {{system.level}}{{/if}}{{#if system.subtype}}<span class="km-asset-subtype">{{system.subtype}}</span>{{/if}}</span>\
<div class="km-asset-pills">\
{{#if system.isUnit}}\
{{#each pills}}<span class="km-pill km-pill-upk">{{label}} -{{cost}}</span>{{/each}}\
{{else}}\
{{#each (statPills system.stats)}}<span class="km-pill {{cssClass}}">{{label}}</span>{{/each}}\
{{#if system.devCost}}<span class="km-pill km-pill-dev">Dev {{system.devCost}}</span>{{/if}}\
{{/if}}\
</div>\
<span class="km-badge km-badge-wip"><i class="fas fa-arrow-circle-up" aria-hidden="true"></i> Upgrading</span>\
{{#if isGM}}<div class="km-asset-actions">\
<button type="button" data-action="editItem" data-item-id="{{id}}"><i class="fas fa-edit" aria-hidden="true"></i></button>\
<button type="button" data-action="deleteItem" data-item-id="{{id}}"><i class="fas fa-trash" aria-hidden="true"></i></button>\
</div>{{/if}}\
</div>\
<div class="km-wip-block km-upgrade-wip-block">\
<div class="km-wip-title"><i class="fas fa-arrow-circle-up" aria-hidden="true"></i> {{name}} — upgrade progress</div>\
{{> km-wip-checks this}}\
{{#if system.description}}<div class="km-upgrade-notes">{{system.description}}</div>{{/if}}\
</div>`);

  // Shared partial: WIP build/claim/upgrade check rows + activate button.
  // Context must provide: id, checks, canRoll, isGM, system.skipChecks,
  //                       activateIcon (full FA class), activateLabel, passedLabel.
  Handlebars.registerPartial("km-wip-checks", `\
{{#if system.skipChecks}}\
<div class="km-wip-complete">\
<i class="fas fa-forward" aria-hidden="true"></i> Checks bypassed —\
<button type="button" data-action="activateAsset" data-item-id="{{id}}" class="km-btn-primary km-btn-xs">\
<i class="{{activateIcon}}" aria-hidden="true"></i> {{activateLabel}}\
</button></div>\
{{else}}\
{{#each checks}}\
<div class="km-wip-row">\
<div class="km-wip-dot {{#if passed}}km-dot-pass{{else}}km-dot-pend{{/if}}"></div>\
<span class="km-wip-stat">{{capitalize stat}}</span>\
<span class="km-wip-dc">DC {{dc}}</span>\
<span class="km-wip-bonus">+{{buildBonus}} kingdom</span>\
{{#unless passed}}{{#if ../canRoll}}\
<span role="button" tabindex="0" data-km-action="rollBuildCheck" data-item-id="{{../id}}" data-check-idx="{{@index}}" class="km-btn-xs km-btn-roll">\
<i class="fas fa-dice-d20" aria-hidden="true"></i> Roll\
</span>\
{{/if}}{{/unless}}\
{{#if ../isGM}}\
<button type="button" data-action="toggleBuildCheck" data-item-id="{{../id}}" data-check-idx="{{@index}}" class="km-btn-xs {{#if passed}}km-check-passed{{/if}}">\
{{#if passed}}<i class="fas fa-check" aria-hidden="true"></i> {{../passedLabel}}\
{{else}}<i class="fas fa-times" aria-hidden="true"></i> Manual{{/if}}\
</button>\
{{/if}}\
</div>\
{{/each}}\
{{#if (allPassed checks)}}\
<div class="km-wip-complete">\
<i class="fas fa-check-circle" aria-hidden="true"></i> All checks passed —\
<button type="button" data-action="activateAsset" data-item-id="{{id}}" class="km-btn-primary km-btn-xs">\
<i class="{{activateIcon}}" aria-hidden="true"></i> {{activateLabel}}\
</button></div>\
{{/if}}\
{{/if}}`);
}

/** Current in-world "Month Year" from the Foundry core calendar (Calendaria drives it). Null if unavailable. */
/**
 * The world journal an asset's `journalId` points to: found by id, or by name for links that an older bug damaged
 * (the sheet used to save the journal's name over its id on every edit).
 */
export function findJournal(ref) {
  return ref ? (game.journal?.get(ref) ?? game.journal?.getName(ref) ?? null) : null;
}

/** The module's compendium of ready-made kingdom assets (see module.json). */
export const ASSET_PACK = "kingdom-manager.assets";

/** What an upgrade suggestion shows of its target. They are kept in the compendium's index, so a suggestion can be
 *  looked up synchronously while a sheet renders, without opening the pack. */
const UPGRADE_INDEX_FIELDS = ["system.assetType", "system.unitType", "system.level", "system.subtype", "system.description", "system.stats"];

/** Load the compendium's index with those fields. Called once, when the world is ready. */
export async function loadAssetIndex() {
  await game.packs?.get(ASSET_PACK)?.getIndex({ fields: UPGRADE_INDEX_FIELDS });
}

/**
 * The asset an `upgradeTargetId` points to: a world item, else an entry of the Kingdom Assets compendium (whose ids the
 * pack keeps, so a chain such as Shrine → Temple → Great Temple works from the compendium alone). An index entry holds
 * stored data only, so `isUnit` / `isMebhaigl`, which a world item gets from its data model, are filled in here.
 * Returns null when there is no such asset.
 */
export function findUpgradeTemplate(id) {
  if (!id) return null;
  const world = game.items?.get(id);
  if (world) return world;
  const entry = game.packs?.get(ASSET_PACK)?.index?.get(id);
  if (!entry || entry.type !== "kingdom-manager.asset") return null;
  const s = entry.system ?? {};
  return { id: entry._id ?? id, name: entry.name, uuid: entry.uuid,
    system: { ...s, stats: s.stats ?? {}, isUnit: s.assetType === "unit", isMebhaigl: s.assetType === "mebhaigl" } };
}

/** The same asset as a full document, for copying it onto a kingdom (a compendium entry is opened from its uuid). */
export async function loadUpgradeTemplate(id) {
  const found = findUpgradeTemplate(id);
  if (!found) return null;
  return found.documentName ? found : fromUuid(found.uuid);
}

export function currentCalendarLabel() {
  try {
    const cal = game.time?.calendar;
    if (!cal) return null;
    const c = cal.timeToComponents(game.time.worldTime);
    const month = cal.months?.values?.[c.month];
    if (!month) return null;
    const name = game.i18n.localize(month.name);
    const year = c.year + (cal.years?.yearZero ?? 0);
    return `${name} ${year}`;
  } catch (e) { return null; }
}

/** Log tag for a kingdom's current turn, e.g. "[T4|Flamerule 1492]" */
export function turnTag(kingdom) {
  const t = kingdom.system.turn;
  return `[T${t.number}${t.label ? `|${t.label}` : ""}]`;
}

export const LOG_PAGE_SIZE = 30;

/**
 * Parse a log entry like "[T4|Flamerule 1492] text" (or legacy "[T4] text") into { tag, text, resultClass }.
 * The stored prefix stays as it is (the build-check limit and the log import read it); only the shown tag is
 * "Flamerule 1492 - Turn 4", or "Turn 4" when the entry has no calendar date.
 */
export function parseLogEntry(entry) {
  const match = entry.match(/^\[T(\d+)(?:\|([^\]]*))?\]\s*(.*)/);
  if (match) {
    const text = match[3];
    let resultClass = "";
    if (/passed/i.test(text)) resultClass = "km-log-pass";
    if (/failed/i.test(text)) resultClass = "km-log-fail";
    const turn = `Turn ${match[1]}`;
    return { tag: match[2] ? `${match[2]} - ${turn}` : turn, text, resultClass };
  }
  return { tag: "—", text: entry, resultClass: "" };
}
