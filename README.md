# Kingdom Manager

A FoundryVTT v13 module for managing a domain/kingdom in D&D 5e, designed for the homebrew system and based on *An Echo Resounding* by Kevin Crawford.

## Overview

Kingdom Manager adds a custom Actor type (`kingdom`) and Item type (`asset`) to Foundry. A kingdom actor tracks ratings, provinces, assets, units, obstacles, rulers, treasury, and atrocity. Players with ownership of a linked ruler actor can participate in domain turns by rolling checks through the kingdom sheet. Kingdoms can also work against and with each other through **intrigue**: espionage, sabotage and diplomacy carried out by agents.

## Installation

1. Download the latest `kingdom-manager.zip` from the releases page.
2. In Foundry, go to Add-on Modules and install from the zip file.
3. Enable the module in your world settings.
4. Create a new Actor and set its type to `Kingdom`.

## Core Concepts

### Ratings

The kingdom has four ratings: Military, Wealth, Social, and Magic. Ratings are calculated each turn from active province land values and asset contributions, minus upkeep from units, assets, and obstacles. Magic is derived from province terrain potential minus development load.

### Provinces

A province is an asset item of type Province. Each province has a terrain type that determines its movement cost and magic potential. Dropping a province item onto the kingdom sheet starts a claiming process with stat-based checks (base DC 10).

### Assets

An asset item of type Asset represents a built structure in a province. Assets contribute stats to kingdom ratings, may have upkeep costs, can provide garrison slots for units, and can suppress province magic potential via their development cost. Building an asset requires passing stat checks (base DC 12 plus the asset's stat values and upkeep costs).

### Units

Units are mustered forces or agents. Warfare units draw upkeep from kingdom ratings each turn. Only garrison and army units can be garrisoned: dragged onto a building with unit slots (such as a barracks) in their province, they are housed there and pay no upkeep. Every other unit type, the agents (spies, diplomats, merchants, prophets, sages, magistrates, assassins, bodyguards), always pays its upkeep, and a unit that is turned into one of those types leaves its building. A fortification (Palisade, Town Wall, Watchtower, Elven Watchtower, Keep, Castle) only works in Warfare if something is garrisoned in it; without a garrison it is just an empty tower or an unmanned wall. Not every building with a unit slot is a fortification: a Barracks or Training Grounds houses its troops but is not one. Units can have a feature stat and bonus that allows them to roll obstacle resolve checks.

### Obstacles

An obstacle represents a problem in a province: unrest, a monster lair, a blighted road. Obstacles either drain all four stats each turn (general type) or disable a specific asset or unit (blocking type). Rulers or eligible units can attempt to resolve an obstacle by rolling against its DC, reducing its level on a success. A unit has to be in the obstacle's province to try it. An obstacle marked **Domain-wide** (the "Captured!" obstacle of a captured agent is) can be tried by a matching unit anywhere in its domain, meaning a unit whose location is the kingdom's name or one of its provinces.

### Rulers

Rulers are linked to existing player character actors. Each ruler's class determines which kingdom stats they are proficient in for roll checks. Rulers are added by dragging a character actor onto the kingdom sheet ratings section.

### Treasury and Atrocity

Treasury points can be spent to boost rolls before or after the dice. Spending before a roll gives +1 per point (max 5 points). Spending after a roll gives +1 per 2 points (max 4 points). Atrocity accumulates when rulers spend atrocity points to recover failed rolls. Each point of atrocity above 0 adds an upkeep penalty of 2 plus floor(atrocity / 4) to all four stats.

## Asset Types

| Type | Purpose |
|------|---------|
| Province | A claimed territory with terrain, land values, and magic potential |
| Asset | A built structure that contributes stats, has upkeep, and may provide garrison slots |
| Unit | A mustered force or agent that draws upkeep and can resolve obstacles |
| Obstacle | A problem that drains stats or disables a specific asset or unit |

## Asset Compendium

The module ships a **Kingdom Assets** compendium (Item) for ready-made provinces, buildings, units, features and obstacles. Drag an entry from it onto a kingdom sheet exactly like a world item: it lands in the province you drop it on, and its build checks are created on the drop.

The compendium's items are chained by their **Upgrades to** field (a Mebhaighl source of level 1 leads to level 2, and so on up to level 5). The upgrade suggestion on a kingdom sheet finds its target in the compendium as well as among the world's items, so an upgrade path works without copying anything into the world first; a world item with the same id is used in preference.

## Roll Checks

All domain rolls follow the same structure:

1. The GM or an eligible player clicks Roll on a pending check.
2. A dialog asks which ruler (or eligible unit) makes the roll, with optional treasury spend and help action (advantage).
3. The ruler rolls 1d20 plus proficiency (if their class matches the stat) plus the kingdom build bonus (floor(rating / 5)).
4. On failure, the player may spend treasury points or atrocity to recover.
5. The result is saved to the item and logged in the turn log.

The build bonus applies to all four stats: Military (Barbarian, Fighter, Paladin, Ranger), Wealth (Bard, Rogue), Social (Bard, Cleric, Druid, Monk), Magic (Druid, Sorcerer, Warlock, Wizard).

## Intrigue

The Intrigue card on the kingdom sheet runs espionage, sabotage and diplomacy against other kingdoms. Every operation is carried out by one of your **agents**, an active unit of a fitting type (spy, diplomat, merchant, magistrate, prophet or sage), against a target kingdom and, for most operations, one of its provinces.

### Running an operation

1. **Start it.** Choose the operation, the target kingdom and province (or just a note for an NPC or a place), the agent, and what pays for it: a domain action or a ruler's personal turn. An agent can only be sent when it is mustered, not blocked by an obstacle, not already busy with an unfinished operation, and posted in the target province (or anywhere in the target domain for domain-wide operations). A unit's post is its "Region or territory" field. An agent with setback may ignore the order (a d6 against its setback value); the action is then wasted.
2. **Check the DC.** The dialog fills in the DC from the target and shows a hint on how it is built. You can edit it and add a modifier (enemy assets, guards, building level).
3. **Roll.** 1d20 plus the agent's Bonus, an extra modifier and treasury spent beforehand (+1 per point, up to 5), with optional advantage or disadvantage. A failed roll can be rescued with treasury (2 points = +1) or atrocity, as with build checks.
4. **Outcome.** A natural 20, or beating the DC by 10 or more, is a **critical success**; meeting the DC is a **success**; a natural 1, or missing by 10 or more, is a **critical failure**; anything else is a **failure**. Players see the result of their roll; the GM can also set an outcome by hand.
5. **A failed operation costs the agent.** How far the roll missed decides: 10 or more and the agent is killed; 5 or more and it is captured (a "Captured!" Corruption obstacle blocks the unit until a magistrate, a diplomat or a ruler resolves it, and both kingdoms' turn logs note it); less than that and the agent gains a setback.

Starting an operation, its outcome and what it uncovers are written to the turn log.

### The DC

All operations start from a base and add the target's defences (the **bonus** of a stat is floor(rating / 5), for a province floor((land value + its active assets) / 5)):

| Operation type | DC |
|---|---|
| Minor secrets | 12 + target's domain Social + garrison units + counter-agent units − atrocity |
| Major secrets | 14, otherwise the same |
| Vital secrets | 14, otherwise the same, rolled with disadvantage |
| All other operations (rescout, sabotage, diplomacy) | 12 + target's Social bonus (the province's when one is targeted, else the domain's) + its bonus in the operation's stat + the best counter-agent's Bonus − atrocity |
| Sabotage building | 12 + the building's stats, upkeep and level (the hint adds 4 when the aim is to destroy it; that is entered by hand with the modifier) |

- **Garrison units** are the target's units of type garrison (housed or not) plus its army units that are housed in a building's unit slots; an army in the field does not count. For a whole domain each unit adds 1. For a province, only the units stationed or housed there count, each adding its Bonus (at least 1).
- **Counter-agents** are the target's units of the same type as your agent, counted in the same way.
- **Atrocity** of the target lowers the DC by its upkeep penalty (2 + floor(atrocity / 4)).
- The operation's stat is Military for sap morale, desertion and foment unrest, Wealth for crime spree, Social for rumour and Magic for preach end of the world; it can be changed in the dialog. Switch side adds the domain's Wealth as well. The secrets operations have no stat choice.

### Operations

| Category | Operation | Agents | Success |
|---|---|---|---|
| Espionage | Minor secrets | Spy, Diplomat, Merchant | One random result, see below |
| Espionage | Major secrets | Spy | One random result |
| Espionage | Vital secrets | Spy | One random result |
| Espionage | Rescout | Spy | Refreshes up to 2 + the agent's Bonus of the items you already know about, oldest first |
| Sabotage | Sap morale | Spy, Diplomat | −2 on an enemy unit's morale checks |
| Sabotage | Desertion | Spy, Diplomat | An enemy unit disbands |
| Sabotage | Switch side | Spy, Diplomat | An enemy unit switches sides |
| Sabotage | Foment unrest | Spy, Diplomat | A Military (Disorder or Uprising) obstacle, level 1d4 |
| Sabotage | Organise crime spree | Spy, Magistrate, Merchant | Magistrate: Social (Corruption). Merchant: Wealth (Poverty). Spy: either. Level 1d4 |
| Sabotage | Spread rumour or scandal | Spy, Diplomat | A Social (Despair) obstacle, level 1d4 |
| Sabotage | Sabotage building | Spy | A blocking "Upkeep" obstacle on a building you have discovered in that province, level 1d4. Destroying it outright is up to the GM; the module only creates the obstacle |
| Sabotage | Preach end of the world | Prophet, Sage | Prophet: Social (Despair). Sage: Magic (Ignorance). Level 1d4 |
| Diplomacy | Influence | Diplomat | Relationship with a kingdom: +2 on a critical success, +1 on a success, −1 on a critical failure |
| Diplomacy | Broker a trade deal | Diplomat, Merchant | Treasury: +1d4+1 on a critical success, +2 on a success, −1d4 on a critical failure |

Obstacles caused by sabotage are created in the target's province by the GM's client, so they appear on the target kingdom's sheet. Relationships run from Hostile through Unfriendly, Indifferent and Friendly to Helpful.

### Secrets

Each secrets operation draws one result at random. Items of the target are picked for you: up to 2 + the agent's Bonus items that you do not know yet. They can be buildings (physical assets), resources, army and garrison units, agents (spies, assassins, bodyguards, merchants) and Mebhaighl sources. The other results (alliances, custom assets, domain modifiers, ruler levels, fortification weaknesses, trade secrets) open a text box on the GM's screen to fill in what was found.

**The Secrecy label decides which operation can find an item.** Every asset, resource and unit has a Secrecy setting (Minor, Major or Vital) on its sheet, and only an operation of that tier can pick it. A secret knightly order's hideout labelled *Major* is never found by a minor operation, while the public chapterhouse of a better-known order can stay *Minor*. A minor or major secret that a higher operation rolls on a lower list uses that list's label.

A new item starts with the default label of its type, and you can change it on any item:

| Label | Starts on |
|---|---|
| Minor | Buildings, resources, garrison units, merchants and the other unit types |
| Major | Army units, bodyguards |
| Vital | Spies, assassins, Mebhaighl sources |

Changing an item's type moves its label to the new type's default, unless you had set the label yourself. Diplomats, guardsmen, magistrates, prophets, sages, wardens, traits and provinces are never picked, so their label has no effect.

Items you already know are not offered again, so another attempt can only turn up the others (or a written result, or nothing). A Mebhaighl source of level 0 is no source and is never picked.

| Operation | Possible results |
|---|---|
| Minor | Embassies, treaties and allies · a minor trade secret (+1 treasury) · items labelled **Minor** · **nothing discovered** (it is never used up, so it can come up again) |
| Major | Custom assets · domain modifiers · a major trade secret (+1d4 treasury) · items labelled **Major** · **a minor secret**, rolled on the minor list |
| Vital | Secret ways into fortifications · ruler level and magic items · a vital trade secret (+2 + 1d4 treasury) · items labelled **Vital** · **a major secret**, rolled on the major list |

Trade secrets also pay the spying kingdom: the amount is rolled when the secret is revealed, added to its treasury and shown in the turn log. The text is optional for them, and an empty text still pays. A minor or major secret found by a higher operation is marked as such in the list, the log and the dialog. Everything you have found is kept in the card's list of discovered secrets, and a kingdom that is only visible to you in its public view shows what your own kingdoms have discovered about it.

**Revealing a secret by hand.** A secret can also be found without an operation, for instance by the party while adventuring. The GM has a **Reveal** button on the Intrigue card: pick the domain and tick what this kingdom learns. The list holds everything of that domain the kingdom does not know yet (built buildings and Mebhaighl sources, mustered units, resources), grouped by province, each with its Secrecy label; a province's box ticks all of its rows. The items join the discovered secrets as they are now, exactly like secrets found by an operation (and can be targeted by later operations), and each gets a line in the kingdom's turn log. Nothing is rolled or spent, and the Secrecy label does not limit the choice.

## Player Permissions

Players with Owner permission on a linked ruler actor can open the kingdom sheet (requires at least Observer permission on the kingdom actor) and roll checks for their ruler. They cannot edit assets, delete items, adjust treasury or atrocity, or use GM-only manual check toggles. All player rolls are proxied through the GM client via socket.

Intrigue is open to players with Observer permission on the kingdom. They can start operations and roll them; the buttons that set an outcome by hand are GM-only. A player can target the kingdoms they have Limited permission on, and the GM can target any. A kingdom a player only has Limited access to shows a public view: its heraldry and motto, its known rulers, its provinces and the secrets that the player's own kingdoms have discovered about it. Work that changes the target kingdom (revealing secrets, creating obstacles, capturing an agent) is carried out by the GM's client.

## Settings

| Setting | Scope | Description |
|---------|-------|-------------|
| Show movement cost | World | Displays terrain movement cost in province headers |
| Dark mode | Client | Switches kingdom and asset sheets to a dark colour scheme |

## Journal Links

Any asset can be linked to a journal entry by dragging a journal entry onto the Journal field in the asset sheet. Once linked, clicking the asset name in the kingdom sheet opens the journal directly.

## License

This module is released under the MIT License. The rules mechanics are based on *An Echo Resounding* by Kevin Crawford (Sine Nomine Publishing) and some things especially the magic/vs development part from birthright.
