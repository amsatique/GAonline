(function (root) {
  "use strict";

  const units = [
    {
      id: "gundam", team: "fed", name: "Gundam", model: "RX-78-2", role: "The Battle Begins",
      hp: 11, vp: 5, tl: 2, card: "assets/cards/units/classic/card-001.webp", portrait: "right",
      icon: "assets/icons/gundam.webp",
      weapons: [
        { id: "beam-saber", name: "Beam Saber", timeline: 2, range: 1, strength: 2, effect: "shieldBreak", critical: "gainStrength", criticalTiming: "afterCombatDamage" },
        { id: "beam-rifle", name: "Beam Rifle", timeline: 4, range: 4, strength: 5, critical: "damage2" }
      ],
      command: { id: "white-base-unity", name: "White Base Unity", energy: 1, text: "Choisissez une Unité alliée à Portée 3 ayant au plus 1 Amélioration, puis attribuez-lui 1 Amélioration au choix" },
      ongoing: { name: "Newtype Instincts", text: "Après le jet d’attaque, quand Gundam attaque, vous pouvez relancer 1 dé raté" }
    },
    {
      id: "guncannon", team: "fed", name: "Guncannon", model: "RX-77-2", role: "Rookie Artillery",
      hp: 10, vp: 4, tl: 2, card: "assets/cards/units/classic/card-000.webp", portrait: "right",
      icon: "assets/icons/guncannon.webp",
      weapons: [
        { id: "gc-rifle", name: "Beam Rifle", timeline: 2, range: 3, strength: 2, critical: "slow" },
        { id: "low-recoil-240", name: "240mm Low-Recoil Cannon", timeline: 3, range: 3, strength: 4, critical: "dashRescueTimeline0", criticalTiming: "afterCombatDamage" }
      ],
      command: { id: "critical-shot", name: "Critical Shot", energy: 1, text: "Un ennemi à Portée 3 subit Fracture" },
      ongoing: { name: "Federation Courage", text: "Avec au moins 2 Améliorations, les résultats 7–8 sont des Critiques" }
    },
    {
      id: "guntank", team: "fed", name: "Guntank", model: "RX-75", role: "Tanks Deploy",
      hp: 9, vp: 3, tl: 3, card: "assets/cards/units/classic/card-002.webp", portrait: "right",
      icon: "assets/icons/guntank.webp",
      weapons: [
        { id: "bop-missile", name: "Quadruple Bop Missile", timeline: 2, range: 3, strength: 2, effect: "objectiveBonus", critical: "fracture", criticalTiming: "afterCombatDamage" },
        { id: "low-recoil-120", name: "120mm Low-Recoil Cannon", timeline: 4, range: 4, strength: 4, ignoreLos: true, critical: "slow" }
      ],
      command: { id: "saturated-fire", name: "Saturated Fire", energy: 1, text: "Lancez 5 dés ; chaque Critique inflige 1 Dégât à chaque ennemi à Portée 4" },
      ongoing: { name: "Targeted Shot", text: "Avec au moins 2 Améliorations, gagne Précision +1" }
    },
    {
      id: "chars-zaku", team: "zeon", name: "Char’s Zaku II", model: "MS-06S", role: "The Red Rival",
      hp: 8, vp: 5, tl: 1, card: "assets/cards/units/classic/card-003.webp", portrait: "right", weaponBadge: "AXE",
      icon: "assets/icons/chars-zaku.webp",
      weapons: [
        { id: "char-heat-hawk", name: "Heat Hawk", timeline: 2, range: 1, strength: 3, critical: "fracture", criticalTiming: "afterCombatDamage" },
        { id: "char-machine-gun", name: "Machine Gun", timeline: 3, range: 2, strength: 5, critical: "dashTimeline0", criticalTiming: "afterCombatDamage" }
      ],
      command: { id: "burst-attack", name: "Burst Attack", energy: 1, text: "Attaquez avec Heat Hawk à Chronologie 0" },
      ongoing: { name: "Three Times Faster", text: "Lors d’un Sprint, peut se déplacer d’1 case supplémentaire" },
      response: { name: "Char Kick", text: "Après un Sprint, inflige 1 Dégât à une Unité ennemie ou une Garnison ennemie adjacente" }
    },
    {
      id: "zaku-line", team: "zeon", name: "Zaku II", model: "MS-06", role: "Line Breaker",
      hp: 9, vp: 4, tl: 2, card: "assets/cards/units/classic/card-004.webp", portrait: "right", weaponBadge: "BZK",
      icon: "assets/icons/zaku-bazooka.webp",
      weapons: [
        { id: "cracker-grenade", name: "Cracker Grenade", timeline: 2, range: 3, strength: 2, effect: "splash", critical: "splashDamage1" },
        { id: "bazooka", name: "Bazooka", timeline: 3, range: 3, strength: 4, critical: "rescuedGarrisonDamage" }
      ],
      command: { id: "zeon-zealotry", name: "Zeon Zealotry", energy: 1, text: "Déplacez-vous de 5 cases max vers une Unité ennemie ayant subi des Dégâts, en ignorant les effets du terrain" },
      response: { name: "Rescue the Mechanics", text: "Après un Secours de Garnison réussi par Zaku II, peut réparer 2 Dégâts sur 1 Unité alliée" }
    },
    {
      id: "zaku-enforcer", team: "zeon", name: "Zaku II", model: "MS-06", role: "Enforcer",
      hp: 11, vp: 4, tl: 2, card: "assets/cards/units/classic/card-005.webp", portrait: "right", weaponBadge: "AXE",
      icon: "assets/icons/zaku-heat-hawk.webp",
      weapons: [
        { id: "shoulder-bash", name: "Shoulder Bash", timeline: 2, range: 1, strength: 3, critical: "push2" },
        { id: "enforcer-heat-hawk", name: "Heat Hawk", timeline: 4, range: 1, strength: 5, effect: "destroyUpgrade", critical: "slow" }
      ],
      command: { id: "domination", name: "Domination", energy: 1, text: "Capturez un Objectif situé sur la même case ou sur une case adjacente" },
      ongoing: { name: "Suppressing Presence", text: "Gagne Force +1 en attaquant une Unité ennemie ayant déjà subi des Dégâts" }
    },
    {
      id: "wing-zero-ew", team: "white-devil", name: "Wing Gundam Zero [EW]", model: "XXXG-00W0", role: "Wing of Destruction",
      hp: 12, vp: 9, tl: 3, card: "assets/cards/units/st01/unit-wing-gundam-zero-en.webp", portrait: "right",
      icon: "assets/icons/team-white-devil.webp",
      weapons: [
        { id: "wing-beam-saber", name: "Beam Saber", timeline: 2, range: 1, strength: 4, critical: "move2IgnoreEngagement", criticalTiming: "afterCombatDamage" },
        { id: "twin-buster-rifle", name: "Twin Buster Rifle", timeline: 4, range: "SP", strength: 6, aoe: "twinBuster", critical: "criticalDamageUpTo4" }
      ],
      command: { id: "full-power", name: "Full Power", energy: 1, text: "Gagnez Force +3 jusqu’à la fin de cette Activation" },
      ongoing: { name: "Zero System", text: "Les résultats 7 et 8 sont des Critiques" },
      ongoing2: { name: "Hover", text: "Ignore les effets du terrain pendant le déplacement" }
    },
    {
      id: "gundam-vidar", team: "rival", name: "Gundam Vidar", model: "ASW-G-XX", role: "Cold Justice",
      hp: 13, vp: 7, tl: 1, card: "assets/cards/units/st01/unit-gundam-vidar-en.webp", portrait: "right",
      icon: "assets/icons/icon-gundam-vidar.webp",
      weapons: [
        { id: "vidar-handgun", name: "Handguns", timeline: 3, range: 2, strength: 3, critical: "repeatAtTimeline0", criticalTiming: "afterCombatDamage" },
        { id: "buret-saber", name: "Burst Saber", timeline: 4, range: 1, strength: 8, critical: "damage2" }
      ],
      command: { id: "hunters-edge", name: "Hunter’s Edge", energy: 1, text: "Poussez un ennemi adjacent (Unité ou Garnison) de 2 cases max, puis infligez-lui 1 Dégât" },
      command2: { id: "alaya-type-e", name: "Alaya-Vijnana Type E System", energy: 0, text: "Si vous contrôlez au moins 2 Objectifs, déplacez-vous de 2 cases et gagnez Force +1 pour cette Activation" }
    },
    {
      id: "barbatos-lupus-rex", team: "white-devil", name: "Gundam Barbatos Lupus Rex", model: "ASW-G-08", role: "Final Stand",
      hp: 17, vp: 10, tl: 2, card: "assets/cards/units/st01/unit-gundam-barbatos-lupus-rex-en.webp", portrait: "right",
      icon: "assets/icons/icon-gundam-barbatos-lupus-rex.webp",
      weapons: [
        { id: "rex-claws", name: "Rex Claws", timeline: 2, range: 1, strength: 3, critical: "slow" },
        { id: "tail-blade", name: "Tail Blade", timeline: 4, range: 2, strength: 7, preAttack: "pull1", critical: "damage1" }
      ],
      command: { id: "annihilate", name: "Annihilate", energy: 1, text: "Si cette Unité attaque avec Tail Blade durant cette Activation, elle attaque 1 fois de plus avec Rex Claws à Chronologie 0" },
      command2: { id: "alaya-exertion", name: "Alaya-Vijnana Exertion", energy: 0, text: "Infligez 3 Dégâts à cette Unité pour vous déplacer de 2 cases" },
      ongoing: { name: "Fight to the End", text: "Avec 6 Dégâts ou plus, gagne Force +1 ; avec 12 Dégâts ou plus, gagne encore Force +1" }
    },
    {
      id: "hero-gundam", traits: ["trait-ef"], team: "white-devil", name: "Gundam [Hero of Side 7]", model: "RX-78-2", role: "Legendary Hero",
      hp: 15, vp: 8, tl: 2, card: "assets/cards/units/st01/unit-hero-gundam-en.webp", portrait: "right",
      icon: "assets/icons/icon-hero-gundam.webp",
      weapons: [
        { id: "hero-vulcan", name: "Vulcan Guns", timeline: 2, range: 2, strength: 3, critical: "extraDice2" },
        { id: "hero-beam-saber", name: "Beam Saber", timeline: 3, range: 1, strength: 6, effect: "disableAllShields", critical: "damage2" }
      ],
      command: { id: "frenzied-charge", name: "Frenzied Charge", energy: 1, text: "Déplacez-vous de 2 cases ; Beam Saber gagne Force +1 pour cette Activation par Garnison secourue par votre camp" },
      response: { name: "Escape from Side 7", text: "Après un Secours de Garnison réussi, gagnez 1 Énergie" }
    },
    {
      id: "red-comet-zaku", traits: ["trait-zeon"], team: "rival", name: "Char’s Zaku II [Red Comet]", model: "MS-06S", role: "Fast Encounter",
      hp: 12, vp: 7, tl: 2, card: "assets/cards/units/st01/unit-red-comet-zaku-en.webp", portrait: "right", weaponBadge: "AXE",
      icon: "assets/icons/icon-red-comet-zaku.webp",
      weapons: [
        { id: "red-comet-heat-hawk", name: "Heat Hawk", timeline: 2, range: 1, strength: 4, critical: "fracture", criticalTiming: "afterCombatDamage" },
        // Carte ST01-U04 : [After Combat Damage] Sprint supplémentaire à Chronologie 0 (à chaque attaque) ; Critique : Dégâts +2.
        { id: "red-comet-bazooka", name: "Zaku Bazooka", timeline: 4, range: 4, strength: 7, afterCombat: "dashTimeline0", critical: "damage2" }
      ],
      command: { id: "checkmate", name: "Checkmate", energy: 1, text: "Gagnez Précision +2 pour cette Activation ; après chaque jet d’attaque, détruisez 1 Amélioration sur la cible" },
      ongoing: { name: "Three-Times Faster", text: "Lors d’un Sprint, peut se déplacer d’1 case supplémentaire" },
      response: { name: "Char Kick", text: "Après un Sprint, inflige 1 Dégât à une Unité ennemie ou une Garnison ennemie adjacente" }
    },
    {
      id: "gundam-epyon", team: "rival", name: "Gundam Epyon", model: "OZ-13MS", role: "Crimson Cataclysm",
      hp: 15, vp: 9, tl: 3, card: "assets/cards/units/st01/unit-gundam-epyon-en.webp", portrait: "right",
      icon: "assets/icons/team-rival.webp",
      weapons: [
        { id: "epyon-heat-rod", name: "Heat Rod", timeline: 2, range: 2, strength: 3, preAttack: "pull1", critical: "disarm" },
        { id: "epyon-beam-sword", name: "Beam Sword", timeline: 3, range: 1, strength: 7, critical: "damage1" }
      ],
      command: { id: "no-escape", name: "No Escape", energy: 1, text: "Choisissez une Unité ennemie à Portée 2 : elle subit Ralenti" },
      ongoing: { name: "Exploit Weakness", text: "Gagne Force +2 en attaquant une Unité ennemie affectée par un statut négatif" },
      ongoing2: { name: "Hover", text: "Ignore les effets du terrain pendant le déplacement" }
    },
    {
      id: "eva-01", team: "secret", name: "EVA-01", model: "EVA-01", role: "Berserk Test Type",
      hp: 12, vp: 9, tl: 3, card: "assets/cards/units/secret/unit-eva-01.webp", portrait: "right",
      icon: "assets/icons/icon-eva-01.webp",
      weapons: [
        { id: "progressive-knife", name: "Progressive Knife", timeline: 3, range: 1, strength: 3, critical: "fractureRepeatTimeline0", criticalTiming: "afterCombatDamage" },
        { id: "positron-rifle", name: "Positron Rifle", timeline: 4, range: 5, strength: 8, critical: "slow" }
      ],
      command: { id: "at-field", name: "AT Field", energy: 1, text: "Si vous n’avez aucune Amélioration Bouclier, gagnez 1 Amélioration Bouclier" },
      ongoing: { name: "Don’t Run Away", text: "Cette Unité ne peut pas être engagée" }
    },
    {
      id: "mazinger-z", team: "secret", name: "Mazinger Z", model: "MAZINGER Z", role: "Invincible Super Robot",
      hp: 17, vp: 10, tl: 4, card: "assets/cards/units/secret/unit-mazinger-z.webp", portrait: "right",
      icon: "assets/icons/icon-mazinger-z.webp",
      weapons: [
        { id: "rocket-punch", name: "Rocket Punch", timeline: 2, range: 3, strength: 3, ignoreLos: true, critical: "damage2" },
        { id: "breast-fire", name: "Breast Fire", timeline: 4, range: "SP", strength: 6, aoe: "breastFire", effect: "adjacentDamage2", critical: "fracture" }
      ],
      command: { id: "mazin-power", name: "Mazin Power", energy: 1, text: "Les résultats 6–8 sont des Critiques pour cette Activation" },
      ongoing: { name: "Super Alloy Z", text: "À chaque déploiement depuis la Base, gagne 1 Amélioration Bouclier" }
    },
    {
      id: "mechazawa", team: "secret", name: "Mechazawa", model: "MECHAZAWA", role: "Steel Delinquent",
      hp: 10, vp: 4, tl: 1, card: "assets/cards/units/secret/unit-mechazawa-beta04.webp", portrait: "right",
      icon: "assets/icons/icon-mechazawa.webp",
      weapons: [
        { id: "mechazawa-drill", name: "Drill", timeline: 2, range: 1, strength: 3, critical: "push1Slow" },
        { id: "laser-eyes", name: "Laser Eyes", timeline: 3, range: 3, strength: 4, critical: "push1Slow" }
      ],
      command: { id: "motorcycle", name: "Motorcycle", energy: 1, text: "Déplacez-vous encore de 2 cases max, même après un Déplacement ou un Sprint" },
      response: { name: "Hacking System", text: "Quand Mechazawa détruit une Garnison ennemie ou secourt une Garnison alliée, réparez 1 Dégât sur 1 Unité alliée par Garnison" }
    },
    {
      id: "gquuuuuux", team: "gqx", name: "GQuuuuuuX", model: "gMS-Ω", role: "Machu's Kira-Kira",
      hp: 13, vp: 8, tl: 2, card: "assets/cards/units/gqx/unit-gquuuuuux.webp", portrait: "right",
      icon: "assets/icons/icon-gquuuuuux.webp",
      ignoreForcedCollisionDamage: true, omegaPsycommuMove: 2,
      weapons: [
        { id: "gqx-heat-hawk", name: "Tomenosuke Heat Hawk", timeline: 2, range: 1, strength: 5, critical: "damage1" },
        { id: "gqx-vulcan", name: "Vulcan Guns", timeline: 2, range: 2, strength: 3, critical: "slow" }
      ],
      command: { id: "machu-kira-kira", name: "Machu Kira Kira", energy: 1, text: "Gagnez Force +2 jusqu’à la fin de l’Activation" },
      ongoing: { name: "High Mobility Frame", text: "Ne subit pas de Dégâts de collision lorsqu’elle est poussée ou attirée, mais est tout de même poussée/attirée et se déplace normalement" },
      ongoing2: { name: "Omega Psycommu Active", text: "Après la résolution de l’attaque, si au moins 1 dé est Critique, déplacez-vous de 2 cases max" }
    },
    {
      id: "gfred", team: "gqx", name: "GFreD", model: "gMS-κ", role: "Nyaan's Psycommu",
      hp: 12, vp: 8, tl: 3, card: "assets/cards/units/gqx/unit-gfred.webp", portrait: "right",
      icon: "assets/icons/icon-gfred.webp",
      ignoreForcedCollisionDamage: true, omegaPsycommuMove: 1,
      weapons: [
        { id: "gfred-luna", name: "ES Bits — Luna", timeline: 2, range: 4, strength: 4, ignoreLos: true, critical: "slow" },
        { id: "gfred-artemis", name: "ES Bits — Artemis", timeline: 3, range: 5, strength: 5, ignoreLos: true, critical: "damage2" }
      ],
      command: { id: "nyaan-focus", name: "Nyaan Focus", energy: 1, text: "Gagnez Précision +1 et les 8 comptent comme Critiques jusqu’à la fin de l’Activation" },
      ongoing: { name: "High Mobility Frame", text: "Ne subit pas de Dégâts de collision lorsqu’elle est poussée ou attirée, mais est tout de même poussée/attirée normalement" },
      ongoing2: { name: "Omega Psycommu Active", text: "Après la résolution de l’attaque, si au moins 1 dé est Critique, déplacez-vous d’1 case max" }
    },
    {
      id: "red-gundam", team: "gqx", name: "Red Gundam", model: "RX-78-02", role: "Shuji's Red Gundam",
      hp: 13, vp: 8, tl: 1, card: "assets/cards/units/gqx/unit-red-gundam.webp", portrait: "right",
      icon: "assets/icons/icon-red-gundam.webp", dashBonus: 1,
      weapons: [
        { id: "red-gundam-beam-saber", name: "Beam Saber", timeline: 2, range: 1, strength: 3, critical: "damage2" },
        { id: "red-gundam-bits", name: "Bits", timeline: 3, range: 4, strength: 5, critical: "disarm" }
      ],
      ongoing: { name: "Three Times Faster", text: "Lors d’un Sprint, peut se déplacer d’1 case supplémentaire" },
      response: { name: "Shuji Kick", text: "Après un Sprint, choisissez 1 Unité ennemie adjacente (pas une Garnison), puis poussez-la d’1 case max" }
    }
    ,
    // --- Deluxe Set 01 : Mobile Suits de série (cartes officielles DX01-U05/U07/U08) ---
    // Jouables via « Équipe libre ».
    {
      id: "dx-gundam", traits: ["trait-ef"], team: "dx01-fed", name: "Gundam [Committed to the End]", model: "RX-78-2", role: "Committed to the End",
      hp: 12, vp: 8, tl: 4, card: "assets/cards/units/dx01/unit-dx01-u01-en.webp", portrait: "right", icon: "assets/icons/icon-dx01-u01.webp",
      weapons: [
        { id: "dx-gundam-beam-rifle", name: "Beam Rifle", timeline: 2, range: 3, strength: 4, critical: "fracture", criticalTiming: "afterCombatDamage" },
        { id: "dx-gundam-hyper-bazooka", name: "Hyper Bazooka", timeline: 4, range: 4, strength: 7, effect: "strengthVsVp9", critical: "criticalDamageUpTo4" }
      ],
      command: { id: "federation-icon", name: "Federation Icon", energy: 0, text: "Une autre Unité Earth Federation alliée à 4 cases ou moins se déplace de 2 cases", textEn: "Une autre Unité Earth Federation alliée à 4 cases ou moins se déplace de 2 cases." },
      response: { id: "newtype-reflexes", name: "Newtype Reflexes", energy: 1, text: "Après le jet d’attaque, si cette Unité attaque, placez 2 de ses dés sur Critique", textEn: "Après le jet d’attaque : si cette Unité attaque, elle place 2 de ces dés sur Critique." }
    },
    {
      id: "gm", traits: ["trait-ef"], team: "dx01-fed", name: "GM", model: "RGM-79", role: "Federation Backbone", massProduced: true, basicModel: true, challenge: true,
      hp: 10, vp: 6, tl: 1, card: "assets/cards/units/dx01/unit-dx01-u04-en.webp", portrait: "right", icon: "assets/icons/icon-dx01-u04.webp",
      weapons: [
        { id: "gm-beam-spray-gun", name: "Beam Spray Gun", timeline: 2, range: 3, strength: 2, accuracy: 1, critical: "push1" },
        { id: "gm-beam-saber", name: "Beam Saber", timeline: 3, range: 1, strength: 6, critical: "destroyUpgradeCrit" }
      ],
      response: { id: "guard", name: "Guard", energy: 1, text: "Après le jet d’attaque, si cette Unité a utilisé Challenge pour cette attaque, elle gagne 1 Amélioration Bouclier", textEn: "Après le jet d’attaque : si cette Unité a utilisé Challenge pour cette attaque, elle gagne 1 Amélioration Bouclier." },
      response2: { id: "challenge", name: "Challenge", energy: 0, text: "Avant le jet d’attaque, si cette Unité n’est pas en défense, échangez sa position avec un allié en défense à Portée 2 ; elle devient le défenseur à sa place", textEn: "Avant le jet d’attaque : si cette Unité n’est pas en défense, échangez-la avec un allié en défense à Portée 2. Cette Unité devient le défenseur." },
      ongoing: { id: "basic-model", name: "Basic Model", text: "Quand cette Unité est détruite, sa pénalité de Chronologie est réduite de 1", textEn: "Quand cette Unité est détruite : elle subit 1 de pénalité de Chronologie en moins." }
    },
    {
      id: "dx-guncannon", traits: ["trait-ef"], team: "dx01-fed", name: "Guncannon [Bastion of Fire]", model: "RX-77-2", role: "Bastion of Fire",
      hp: 14, vp: 8, tl: 2, card: "assets/cards/units/dx01/unit-dx01-u02-en.webp", portrait: "right", icon: "assets/icons/icon-dx01-u02.webp",
      weapons: [
        { id: "dx-guncannon-240mm", name: "240mm Low-Recoil Cannon", timeline: 2, range: 3, strength: 3, critical: "disarm" },
        { id: "dx-guncannon-beam-rifle", name: "Beam Rifle", timeline: 3, range: 3, strength: 4, effect: "pushAfterRoll2", critical: "gainEnergy1" }
      ],
      response: { id: "cowardly-shot", name: "Cowardly Shot", energy: 1, text: "Après les Dégâts de combat, si cette Unité a attaqué, la cible subit Ralenti", textEn: "Après les Dégâts de combat : si cette Unité a attaqué, infligez Ralenti à la cible." },
      response2: { id: "reactive-fire", name: "Reactive Fire", energy: 0, text: "Quand un ennemi termine son déplacement adjacent à cette Unité, infligez-lui 2 Dégâts", textEn: "Après qu’un ennemi a terminé son déplacement adjacent à cette Unité : infligez 2 Dégâts à cet ennemi." }
    },
    {
      id: "dx-guntank", traits: ["trait-ef"], team: "dx01-fed", name: "Guntank [Long-Range Support]", model: "RX-75", role: "Long-Range Support",
      hp: 11, vp: 7, tl: 3, card: "assets/cards/units/dx01/unit-dx01-u03-en.webp", portrait: "right", icon: "assets/icons/icon-dx01-u03.webp",
      weapons: [
        { id: "dx-guntank-bop-missile", name: "Quadruple Bop Missile", timeline: 2, range: "SP", strength: 3, aoe: "bopMissile", critical: "damage1" },
        { id: "dx-guntank-120mm", name: "120mm Low-Recoil Cannons", timeline: 4, range: 4, strength: 7, critical: "disarm" }
      ],
      command: { id: "long-range-assault", name: "Long Range Assault", energy: 1, text: "Pour cette Activation, 120mm Low-Recoil Cannons gagne Portée +3 et ignore la ligne de vue", textEn: "Low-Recoil Cannons gagne Portée +3 et ignore la ligne de vue pour cette Activation." },
      ongoing: { id: "entrenched", name: "Entrenched", text: "Sur un Objectif ou adjacente à un Objectif, cette Unité gagne Force +2 et ne peut pas être déplacée par les ennemis", textEn: "Tant que cette Unité est sur un Objectif ou adjacente à un Objectif, elle gagne Force +2 et ne peut pas être déplacée par les ennemis." },
      response: { id: "fueled", name: "Fueled", text: "Après son déploiement, cette Unité gagne 1 Énergie", textEn: "Après le déploiement de cette Unité : elle gagne 1 Énergie." }
    },
    {
      id: "oggo", traits: ["trait-zeon"], team: "dx01-zeon", name: "Oggo", model: "MP-02A", role: "Last Reserves", massProduced: true, hover: true, reinforcementProfile: { hp: 4, vp: 5 },
      hp: 8, vp: 5, tl: 2, card: "assets/cards/units/dx01/unit-dx01-u11-en.webp", portrait: "right", icon: "assets/icons/icon-dx01-u11.webp",
      weapons: [
        { id: "oggo-120mm-machine-gun", name: "120mm Machine Gun", timeline: 2, range: 3, strength: 3, critical: "disarm" }
      ],
      command: { id: "saturated-fire-dx", name: "Saturated Fire", energy: 1, text: "Pour cette Activation, 120mm Machine Gun vise aussi un ennemi supplémentaire à Portée 3 : à utiliser avant l’attaque ; un seul jet de dés s’applique aux deux cibles", textEn: "120mm Machine Gun cible un ennemi supplémentaire à Portée 3 pour cette Activation." },
      response: { id: "artillery-support", name: "Artillery Support", text: "Après les Dégâts de combat, infligez 1 Dégât à chaque ennemi à Portée 3 qui a été attaqué par un autre allié", textEn: "Après les Dégâts de combat : infligez 1 Dégât à chaque ennemi à Portée 3 qui a été attaqué par un autre allié." },
      ongoing: { id: "hover", name: "Hover", text: "Ignore les pénalités de déplacement dues au terrain", textEn: "Cette Unité ignore les pénalités de déplacement dues au terrain." }
    },
    // Vaisseaux (DX01-U06 / U12, livret p.41-42) : pièce de 3 cases, ne se joignent pas à l'équipe de 3 ou 5 Unités ;
    // chaque camp reçoit le sien dans les scénarios à vaisseaux (Operation Ghost Colony, Operation Star One).
    {
      id: "white-base", carrier: true, traits: ["trait-ef"], team: "dx01-fed", name: "White Base", model: "SCV-70", role: "Trojan Horse",
      hp: 30, vp: 15, tl: 5, card: "assets/cards/units/dx01/unit-dx01-u06-en.webp", portrait: "right", icon: "assets/icons/icon-dx01-u06.webp",
      weapons: [
        { id: "white-base-main-guns", name: "2-Barrel Main Guns", timeline: 5, range: 5, strength: 10, critical: "criticalDamageUpTo4" }
      ],
      command: { id: "battlefield-assistance", name: "Battlefield Assistance", energy: 1, text: "Une autre Unité alliée à 4 cases ou moins Répare 2 Dégâts", textEn: "Une autre Unité alliée à 4 cases ou moins Répare [Dégâts 2]." },
      ongoing: { id: "carrier-rules", name: "Vaisseau", text: "Occupe 3 cases ; portée et ligne de vue depuis la case avant ; ni Engagement, ni Poussée/Attraction, ni déplacement par une capacité ; les Unités alliées se déploient à côté de sa case du milieu ; détruit, il est désactivé et reste sur le plateau", textEn: "Règles des vaisseaux, livret p.41-42." }
    },
    {
      id: "musai", carrier: true, traits: ["trait-zeon"], team: "dx01-zeon", name: "Musai", model: "Musai-class", role: "Light Cruiser",
      hp: 20, vp: 12, tl: 5, card: "assets/cards/units/dx01/unit-dx01-u12-en.webp", portrait: "right", icon: "assets/icons/icon-dx01-u12.webp",
      weapons: [
        { id: "musai-mega-particle-gun", name: "Twin Mega Particle Gun", timeline: 5, range: 5, strength: 13, effect: "strengthVsCarrier", critical: "criticalDamageUpTo4" }
      ],
      command: { id: "call-to-arms", name: "Call to Arms", energy: 1, text: "Une autre Unité alliée à 4 cases ou moins inflige 2 Dégâts à une Unité ennemie à Portée 2 d’elle", textEn: "Une autre Unité alliée à 4 cases ou moins inflige [Dégâts 2] à une Unité ennemie à [Portée 2] d’elle." },
      ongoing: { id: "carrier-rules", name: "Vaisseau", text: "Occupe 3 cases ; portée et ligne de vue depuis la case avant ; ni Engagement, ni Poussée/Attraction, ni déplacement par une capacité ; les Unités alliées se déploient à côté de sa case du milieu ; détruit, il est désactivé et reste sur le plateau", textEn: "Règles des vaisseaux, livret p.41-42." }
    },
    {
      id: "zeong", traits: ["trait-zeon"], team: "dx01-zeon", name: "Zeong", model: "MSN-02", role: "Zeon’s Final Weapon", hover: true,
      hp: 13, vp: 9, tl: 3, card: "assets/cards/units/dx01/unit-dx01-u09-en.webp", portrait: "right", icon: "assets/icons/icon-dx01-u09.webp",
      weapons: [
        { id: "zeong-waist-cannon", name: "Waist Mega Particle Cannon", timeline: 2, range: 2, strength: 4, critical: "slow" },
        { id: "zeong-arm-cannon", name: "Arm Mega Particle Cannon", timeline: 4, range: "SP", strength: 6, aoe: "bopMissile", effect: "energyStrength2", critical: "damage1" }
      ],
      // Forme « Zeong Head » (carte DX01-U09A) prise via Emergency Escape ; l'Unité redevient Zeong quand la tête est détruite.
      headForm: {
        name: "Zeong Head", hp: 3, card: "assets/cards/units/dx01/unit-dx01-u09a-en.webp", icon: "assets/icons/icon-dx01-u09a.webp",
        weapons: [{ id: "zeong-head-cannon", name: "Head Mega Particle Cannon", timeline: 2, range: 3, strength: 4, accuracy: 1, critical: "damage2" }]
      },
      response: { id: "emergency-escape", name: "Emergency Escape", energy: 1, text: "Quand cette Unité devrait être détruite, retirez tous ses Dégâts : elle se transforme en Zeong Head (HP 3) à la place. Quand Zeong Head est détruit, l’Unité retourne en réserve sous sa forme Zeong", textEn: "Quand cette Unité devrait être détruite : retirez tous ses Dégâts et elle se transforme en Zeong Head à la place." },
      ongoing: { id: "judgement-of-zeon", name: "Judgement of Zeon", text: "Les Dégâts hors combat infligés aux ennemis par cette Unité et par les autres Unités Zeon alliées à 4 cases ou moins augmentent de 1", textEn: "Augmentez de 1 les Dégâts hors combat infligés aux ennemis par cette Unité et par les autres Unités Zeon alliées à 4 cases ou moins." },
      ongoing2: { id: "hover", name: "Hover", text: "Ignore les pénalités de déplacement dues au terrain", textEn: "Cette Unité ignore les pénalités de déplacement dues au terrain." }
    },
    {
      id: "zaku-minelayer", traits: ["trait-zeon"], team: "dx01-zeon", name: "Zaku Minelayer", model: "MS-06F", role: "Minefield Architect", spaceMines: 6,
      hp: 12, vp: 7, tl: 2, card: "assets/cards/units/dx01/unit-dx01-u10-en.webp", portrait: "right", icon: "assets/icons/icon-dx01-u10.webp",
      weapons: [
        { id: "minelayer-heat-hawk", name: "Heat Hawk", timeline: 2, range: 1, strength: 3, critical: "disarm" },
        { id: "minelayer-machine-gun", name: "Machine Gun", timeline: 3, range: 3, strength: 5, critical: "push2" }
      ],
      command: { id: "mine-cluster", name: "Mine Cluster", energy: 1, text: "Déployez jusqu’à 2 Space Mines sur des cases vides à Portée 3. Une mine explose quand un ennemi termine un déplacement dessus ou à côté : 2 Dégâts à chaque ennemi sur la mine ou adjacent, puis elle retourne dans la réserve de l’Unité (6 mines)", textEn: "Déployez jusqu’à 2 Space Mines sur des cases vides à Portée 3." },
      command2: { id: "mine-pack-thrusters", name: "Mine Pack Thrusters", energy: 0, text: "Déplacez-vous de 1 case vers ou à l’opposé d’une Space Mine alliée à Portée 3, puis reprenez les mines alliées sur votre case ou adjacentes", textEn: "Déplacez-vous de 1 case vers ou à l’opposé d’une Space Mine alliée à Portée 3. Ajoutez à sa réserve autant de Space Mines alliées que vous voulez parmi celles sur sa case ou adjacentes." }
    },
    // --- Paint Pack 01 : variantes de Gundam / Guncannon / Guntank (cartes officielles PA01-U01 à U03) ---
    {
      id: "pa-gundam", traits: ["trait-ef"], team: "pa01-fed", name: "Gundam [Elite Mobile Suit]", model: "RX-78-2", role: "Elite Mobile Suit", challenge: true,
      hp: 17, vp: 10, tl: 1, card: "assets/cards/units/pa01/unit-pa01-u01-en.webp", portrait: "right", icon: "assets/icons/icon-pa01-u01.webp",
      weapons: [
        { id: "pa-gundam-beam-saber", name: "Beam Saber", timeline: 2, range: 1, strength: 3, critical: "fracture", criticalTiming: "afterCombatDamage" },
        { id: "pa-gundam-beam-rifle", name: "Beam Rifle", timeline: 3, range: 3, strength: 5, critical: "disarm" }
      ],
      response: { id: "toss-away", name: "Toss Away", energy: 1, text: "Après le jet d’attaque, si cette Unité attaque, elle pousse la cible de 2 cases", textEn: "Après le jet d’attaque : si cette Unité attaque, elle pousse la cible de 2 cases." },
      response2: { id: "challenge", name: "Challenge", energy: 0, text: "Avant le jet d’attaque, si cette Unité n’est pas en défense, échangez sa position avec un allié en défense à Portée 2 ; elle devient le défenseur à sa place", textEn: "Avant le jet d’attaque : si cette Unité n’est pas en défense, échangez-la avec un allié en défense à Portée 2. Cette Unité devient le défenseur." },
      ongoing: { id: "inspiring-presence", name: "Inspiring Presence", text: "Réaction : après le jet d’attaque d’une autre Unité alliée à Portée 2, relancez jusqu’à 3 Ratés", textEn: "Après le jet d’attaque : si une autre Unité alliée à Portée 2 attaque, relancez jusqu’à 3 Ratés." }
    },
    {
      id: "pa-guncannon", traits: ["trait-ef"], team: "pa01-fed", name: "Guncannon [In Position]", model: "RX-77-2", role: "In Position",
      hp: 12, vp: 7, tl: 2, card: "assets/cards/units/pa01/unit-pa01-u02-en.webp", portrait: "right", icon: "assets/icons/icon-pa01-u02.webp",
      weapons: [
        { id: "pa-guncannon-240mm", name: "240mm Low-Recoil Cannon", timeline: 2, range: "SP", strength: 3, aoe: "cannonFan", critical: "fracture", criticalTiming: "afterCombatDamage" },
        { id: "pa-guncannon-beam-rifle", name: "Beam Rifle", timeline: 4, range: 4, strength: 7, effect: "splash", splashFull: true, critical: "damage1" }
      ],
      response: { id: "stunning-shot", name: "Stunning Shot", energy: 1, text: "Après les Dégâts de combat, si cette Unité a attaqué, chaque cible avance de 1 sur la Chronologie (elle rejouera plus tard)", textEn: "Après les Dégâts de combat : si cette Unité a attaqué, chaque cible avance de 1 sur la Chronologie." },
      ongoing: { id: "firing-line", name: "Firing Line", text: "Si cette Unité ne s’est pas déplacée pendant cette Activation, ses attaques gagnent Précision +1 et Force +1", textEn: "Si cette Unité ne s’est pas déplacée pendant cette Activation, ses attaques gagnent Précision +1 et Force +1." }
    },
    {
      id: "pa-guntank", traits: ["trait-ef"], team: "pa01-fed", name: "Guntank [Battlefield Bombarder]", model: "RX-75", role: "Battlefield Bombarder",
      hp: 13, vp: 7, tl: 2, card: "assets/cards/units/pa01/unit-pa01-u03-en.webp", portrait: "right", icon: "assets/icons/icon-pa01-u03.webp",
      weapons: [
        { id: "pa-guntank-120mm", name: "120mm Low-Recoil Cannons", timeline: 2, range: 4, strength: 2, ignoreLos: true, critical: "disarm" },
        { id: "pa-guntank-bop-missile", name: "Quadruple Bop Missile", timeline: 3, range: "SP", strength: 5, aoe: "bopMissile", critical: "damage1" }
      ],
      response: { id: "coordinated-payload", name: "Coordinated Payload", energy: 1, text: "Avant le jet d’attaque, si cette Unité attaque, elle gagne Force +2 pour cette attaque par autre Unité alliée à Portée 3", textEn: "Avant le jet d’attaque : si cette Unité attaque, elle gagne Force +2 pour cette attaque pour chaque autre Unité alliée à Portée 3." },
      response2: { id: "crowd-control", name: "Crowd Control", energy: 0, text: "Après les Dégâts de combat, si cette Unité a infligé des Dégâts à 2 ennemis ou plus lors de cette attaque, piochez 1 carte", textEn: "Après les Dégâts de combat : si cette Unité a infligé des Dégâts à 2 ennemis ou plus lors de cette attaque, piochez 1 carte." }
    },
    {
      id: "zaku-i", traits: ["trait-zeon"], team: "dx01-zeon", name: "Zaku I", model: "MS-05B", role: "Early Prototype", massProduced: true, basicModel: true,
      hp: 9, vp: 5, tl: 1, card: "assets/cards/units/dx01/unit-dx01-u07-en.webp", portrait: "right", icon: "assets/icons/icon-dx01-u07.webp",
      weapons: [
        { id: "zaku-i-knuckle-shield", name: "Knuckle Shield", timeline: 2, range: 1, strength: 3, critical: "push2" },
        { id: "zaku-i-bazooka", name: "Zaku Bazooka", timeline: 3, range: 3, strength: 5, critical: "damage1" }
      ],
      command: { id: "push-through", name: "Push Through", energy: 1, text: "Déplacez-vous de 1 case, puis poussez de 2 cases une Unité ennemie adjacente", textEn: "Déplacez-vous de 1 case. Poussez de 2 cases une Unité ennemie adjacente." },
      response: { id: "basic-model", name: "Basic Model", text: "Quand cette Unité est détruite, sa pénalité de Chronologie est réduite de 1", textEn: "Quand cette Unité est détruite : elle subit 1 de pénalité de Chronologie en moins." }
    },
    {
      id: "ball", traits: ["trait-ef"], team: "dx01-fed", name: "Ball", model: "RB-79", role: "Tactical Pod", massProduced: true, hover: true, reinforcementProfile: { hp: 5, vp: 5 },
      hp: 10, vp: 5, tl: 2, card: "assets/cards/units/dx01/unit-dx01-u05-en.webp", portrait: "right", icon: "assets/icons/icon-dx01-u05.webp",
      weapons: [
        { id: "ball-180mm-cannon", name: "180mm Cannon", timeline: 2, range: 3, strength: 3, critical: "gainEnergy1" }
      ],
      command: { id: "emergency-repairs", name: "Emergency Repairs", energy: 1, text: "Une autre Unité alliée à Portée 3 répare 1 Dégât par Garnison secourue par votre camp", textEn: "Une autre Unité alliée à Portée 3 répare 1 Dégât pour chaque Garnison que vous avez secourue." },
      response: { id: "attitude-control-vernier", name: "Attitude Control Vernier", text: "Après avoir secouru une Garnison, cette Unité peut se déplacer de 2 cases", textEn: "Après que cette Unité a secouru une Garnison : déplacez-vous de 2 cases." },
      ongoing: { id: "hover", name: "Hover", text: "Ignore les pénalités de déplacement dues au terrain", textEn: "Cette Unité ignore les pénalités de déplacement dues au terrain." }
    },
    {
      id: "rick-dom", traits: ["trait-zeon"], team: "dx01-zeon", name: "Rick Dom", model: "MS-09R", role: "Charging Bulwark", massProduced: true, hover: true,
      hp: 12, vp: 6, tl: 3, card: "assets/cards/units/dx01/unit-dx01-u08-en.webp", portrait: "right", icon: "assets/icons/icon-dx01-u08.webp",
      weapons: [
        { id: "rick-dom-heat-saber", name: "Heat Saber", timeline: 2, range: 1, strength: 4, critical: "slow" },
        { id: "rick-dom-giant-bazooka", name: "Giant Bazooka", timeline: 4, range: 4, strength: 7, effect: "destroyUpgrade", critical: "damage1" }
      ],
      response: { id: "tri-star-assault", name: "Tri-Star Assault", energy: 1, text: "Après les Dégâts de combat, si un ennemi à Portée 4 a attaqué un autre allié, infligez-lui 3 Dégâts", textEn: "Après les Dégâts de combat : si un ennemi à Portée 4 a attaqué un autre allié, infligez 3 Dégâts à cet ennemi." },
      ongoing: { id: "hover", name: "Hover", text: "Ignore les pénalités de déplacement dues au terrain", textEn: "Cette Unité ignore les pénalités de déplacement dues au terrain." }
    }
  ];

  const tactics = [
    { id: "built-to-last", team: "fed", name: "Built to Last", timing: "COMMAND", card: "assets/cards/tactics/classic/tactic-built-to-last.webp", text: "Réparez sur l’Unité active 1 Dégât par jeton Amélioration qu’elle porte" },
    { id: "entrenched-position", team: "fed", name: "Entrenched Position", timing: "COMMAND", card: "assets/cards/tactics/classic/tactic-entrenched-position.webp", text: "Guntank gagne 1 Amélioration Bouclier, puis capture immédiatement l’Objectif sur sa case ou sur une case adjacente" },
    { id: "forward-artillery", team: "fed", name: "Forward Artillery Position", timing: "COMMAND", card: "assets/cards/tactics/classic/tactic-forward-artillery.webp", text: "Guncannon gagne 1 Énergie, puis Force +1 par Garnison secourue ; ce bonus de Force expire à la fin du Tour de Guncannon" },
    { id: "last-shot-counts", team: "fed", name: "Last Shot Counts", timing: "COMMAND", card: "assets/cards/tactics/classic/tactic-last-shot-counts.webp", text: "Gundam gagne 1 Amélioration Force ; cette attaque de Gundam utilise Chronologie -1 et, si elle détruit une Unité ennemie, Gundam gagne 1 Amélioration Force supplémentaire" },
    { id: "return-fire", team: "fed", name: "Return Fire", timing: "RESPONSE", trigger: "Après les Dégâts de combat", card: "assets/cards/tactics/classic/tactic-return-fire.webp", text: "Après le calcul des Dégâts, si l’Unité en défense survit à l’attaque, elle contre-attaque immédiatement à Chronologie -1" },
    { id: "rookies-momentum", team: "fed", name: "Rookie’s Momentum", timing: "COMMAND", card: "assets/cards/tactics/classic/tactic-rookies-momentum.webp", text: "L’Unité active gagne Force +2 et ses attaques comptent les résultats 7 et 8 comme Critiques ; tous ces effets expirent à la fin du Tour de cette Unité" },
    { id: "lock-down", team: "fed", name: "Lock Down the Perimeter", timing: "COMMAND", card: "assets/cards/tactics/classic/tactic-lock-down.webp", text: "L’Unité active peut détruire 1 jeton Amélioration sur une Unité ennemie à Portée 3, puis cette Unité subit Ralenti" },
    { id: "shield-recovery", team: "fed", name: "Shield the Recovery", timing: "RESPONSE", trigger: "Après un Secours", card: "assets/cards/tactics/classic/tactic-shield-recovery.webp", text: "Après un Secours de Garnison réussi par une Unité alliée, cette Unité gagne 1 Amélioration Bouclier" },
    { id: "federation-shield", team: "fed", name: "Earth Federation Shield", timing: "RESPONSE", trigger: "Après le jet d’attaque", card: "assets/cards/tactics/classic/tactic-federation-shield.webp", text: "Après le jet d’attaque adverse, réduisez de 2 les Dégâts que votre Unité subira lors de cette attaque" },
    { id: "rescued-extraction", team: "zeon", name: "Rescued Extraction", timing: "COMMAND", card: "assets/cards/tactics/classic/tactic-rescued-extraction.webp", text: "Zaku II : Line Breaker secourt une Garnison alliée à Portée 3 à Chronologie 0, puis Zaku II gagne 1 Énergie" },
    { id: "logistics-relay", team: "zeon", name: "Logistics Relay", timing: "RESPONSE", trigger: "Après un Secours", card: "assets/cards/tactics/classic/tactic-logistics-relay.webp", text: "Après un Secours de Garnison réussi par une Unité alliée, cette Unité gagne 1 Amélioration Vitesse" },
    { id: "exploited-chaos", team: "zeon", name: "Exploited Chaos", timing: "RESPONSE", trigger: "Après les Dégâts de combat", card: "assets/cards/tactics/classic/tactic-exploited-chaos.webp", text: "À la fin de l’attaque d’une Unité alliée, l’Unité alliée attaquante gagne 1 Énergie et 1 Amélioration Force" },
    { id: "shattered-formation", team: "zeon", name: "Shattered Formation", timing: "RESPONSE", trigger: "Après les Dégâts de combat", card: "assets/cards/tactics/classic/tactic-shattered-formation.webp", text: "Après avoir subi des Dégâts de combat, si votre Unité en défense survit à l’attaque, elle inflige 2 Dégâts à l’attaquant" },
    { id: "drive-them-back", team: "zeon", name: "Drive Them Back", timing: "COMMAND", card: "assets/cards/tactics/classic/tactic-drive-them-back.webp", text: "L’Unité active se déplace de 2 cases supplémentaires, puis pousse une Unité ennemie adjacente d’1 case et lui inflige 1 Dégât" },
    { id: "iron-grip", team: "zeon", name: "Iron Grip", timing: "RESPONSE", trigger: "Après un déplacement ennemi", card: "assets/cards/tactics/classic/tactic-iron-grip.webp", text: "Quand une Unité ennemie termine son déplacement adjacente à Zaku II : Enforcer, infligez 3 Dégâts à cet ennemi" },
    { id: "sudden-pressure", team: "zeon", name: "Sudden Pressure", timing: "COMMAND", card: "assets/cards/tactics/classic/tactic-sudden-pressure.webp", text: "L’Unité active inflige 2 Dégâts à chaque Unité ennemie et à chaque Garnison ennemie à Portée 3" },
    { id: "breaking-line", team: "zeon", name: "Breaking the Line", timing: "COMMAND", card: "assets/cards/tactics/classic/tactic-breaking-line.webp", text: "L’Unité active peut détruire 1 jeton Amélioration sur une Unité ennemie à Portée 3, puis cette Unité subit Fracture" },
    { id: "crimson-execution", team: "zeon", sharedWith:["rival"], name: "Crimson Execution", timing: "COMMAND", card: "assets/cards/tactics/st01/st01-tactic-crimson-execution-en.webp", text: "Char’s Zaku II effectue 1 Sprint supplémentaire à Chronologie 0, puis attaque 1 fois de plus avec Heat Hawk à Chronologie 0" },

    // White Devil base cards and ST-01 common tactics
    { id: "iron-blooded-tenacity", team: "white-devil", name: "Iron-Blooded Tenacity", timing: "RESPONSE", trigger: "Lors de la destruction", unitOnly: "barbatos-lupus-rex", card: "assets/cards/tactics/st01/st01-tactic-iron-blooded-tenacity-en.webp", text: "Quand Gundam Barbatos Lupus Rex devrait être détruit, ses points de vie passent à 1 à la place, puis il se déplace de 2 cases et attaque avec Rex Claws à Chronologie 0" },
    { id: "heros-might", team: "st01-common", sharedWith:["white-devil","rival"], name: "Hero’s Might", timing: "COMMAND", card: "assets/cards/tactics/st01/st01-tactic-heros-might-en.webp", text: "Si votre camp a réussi au moins 3 Secours de Garnison, l’Unité active gagne 2 Énergie" },
    { id: "breaking-blow", team: "st01-common", sharedWith:["white-devil","rival"], name: "Breaking Blow", timing: "RESPONSE", trigger: "Avant le jet d’attaque", card: "assets/cards/tactics/st01/st01-tactic-breaking-blow-en.webp", text: "Avant le jet d’attaque, l’attaquant gagne Force +2 pour cette attaque et détruit 1 Amélioration sur chaque Unité ciblée" },
    { id: "armor-upgrade", team: "st01-common", sharedWith:["white-devil","rival"], name: "Armor Upgrade", timing: "COMMAND", card: "assets/cards/tactics/st01/st01-tactic-armor-upgrade-en.webp", text: "L’Unité active gagne 1 Amélioration Bouclier" },
    { id: "renewed-power", team: "st01-common", sharedWith:["white-devil","rival"], name: "Renewed Power", timing: "COMMAND", card: "assets/cards/tactics/st01/st01-tactic-renewed-power-en.webp", text: "L’Unité active gagne 1 Amélioration Force" },
    { id: "limiter-release", team: "st01-common", sharedWith:["white-devil","rival"], name: "Limiter Release", timing: "RESPONSE", trigger: "Avant le jet d’attaque", card: "assets/cards/tactics/st01/st01-tactic-limiter-release-en.webp", text: "Avant le jet d’attaque, l’attaquant gagne Force +3 pour cette attaque" },
    { id: "strikethrough", team: "st01-common", sharedWith:["white-devil","rival"], name: "Strikethrough", timing: "RESPONSE", trigger: "Après le jet d’attaque", card: "assets/cards/tactics/st01/st01-tactic-strikethrough-en.webp", text: "Après le jet d’attaque, cette attaque inflige Dégâts +1 à chaque cible" },
    { id: "epic-shot", team: "white-devil", name: "Epic Shot", timing: "ATTACK", unitOnly: "hero-gundam", card: "assets/cards/tactics/st01/st01-tactic-epic-shot-en.webp", text: "Gundam [Hero of Side 7] attaque avec Beam Rifle ; Force +2 par autre Unité alliée à Portée 3 et Critique : Dégâts +2", weapon:{id:"epic-shot-beam-rifle",name:"Epic Shot · Beam Rifle",timeline:3,range:5,strength:7,effect:"heroAlliesStrength",critical:"damage2",tacticAttack:true} },
    { id: "sacrificial-overload", team: "white-devil", name: "Sacrificial Overload", timing: "RESPONSE", trigger: "Après les Dégâts de combat", card: "assets/cards/tactics/st01/st01-tactic-sacrificial-overload-en.webp", text: "Après une attaque de Wing Gundam Zero, infligez 2 Dégâts à Wing Gundam Zero et à chaque cible" },

    // The Rival base cards and remaining ST-01 common tactics
    { id: "armor-shatter", team: "st01-common", sharedWith:["white-devil","rival"], name: "Armor Shatter", timing: "COMMAND", card: "assets/cards/tactics/st01/st01-tactic-armor-shatter-en.webp", text: "L’Unité active inflige Fracture à 1 Unité ennemie adjacente" },
    { id: "field-engineers", team: "st01-common", sharedWith:["white-devil","rival"], name: "Field Engineers", timing: "COMMAND", card: "assets/cards/tactics/st01/st01-tactic-field-engineers-en.webp", text: "L’Unité active répare 4 Dégâts" },
    { id: "thrust-boosters", team: "st01-common", sharedWith:["white-devil","rival"], name: "Thrust Boosters", timing: "COMMAND", card: "assets/cards/tactics/st01/st01-tactic-thrust-boosters-en.webp", text: "L’Unité active gagne 1 Amélioration Vitesse" },
    { id: "quick-block", team: "st01-common", sharedWith:["white-devil","rival"], name: "Quick Block", timing: "RESPONSE", trigger: "Après le jet d’attaque", card: "assets/cards/tactics/st01/st01-tactic-quick-block-en.webp", text: "Après le jet d’attaque, l’Unité en défense qui joue cette carte subit Dégâts -3 lors de cette attaque" },
    { id: "claiming-vengeance", team: "rival", name: "Claiming Vengeance", timing: "ATTACK", unitOnly: "gundam-vidar", card: "assets/cards/tactics/st01/st01-tactic-claiming-vengeance-en.webp", text: "Attaquez avec 110mm Rifle ; après le jet d’attaque, choisissez 1 Objectif sur la case de la cible ou adjacent à celle-ci et capturez-le immédiatement pour votre camp ; Critique : la cible subit Désarmement", weapon:{id:"claiming-vengeance-rifle",name:"Claiming Vengeance · 110mm Rifle",timeline:2,range:3,strength:4,effect:"claimObjectiveAfterRoll",critical:"disarm",tacticAttack:true} },
    { id: "ghost-step", team: "st01-common", sharedWith:["white-devil","rival"], name: "Ghost Step", timing: "COMMAND", card: "assets/cards/tactics/st01/st01-tactic-ghost-step-en.webp", text: "L’Unité active se déplace de 2 cases" },
    { id: "neutralize", team: "st01-common", sharedWith:["white-devil","rival"], name: "Neutralize", timing: "RESPONSE", trigger: "Avant le jet d’attaque", card: "assets/cards/tactics/st01/st01-tactic-neutralize-en.webp", text: "Avant le jet d’attaque, l’Unité en défense subit Dégâts -2 lors de cette attaque et détruit 1 Amélioration sur l’attaquant" },
    { id: "war-edge", team: "rival", name: "War Edge", timing: "ATTACK", unitOnly: "gundam-epyon", card: "assets/cards/tactics/st01/st01-tactic-war-edge-en.webp", text: "Gundam Epyon attaque avec Beam Sword en zone SP ; Critique : Dégâts +1", weapon:{id:"war-edge-beam-sword",name:"War Edge · Beam Sword",timeline:3,range:"SP",strength:8,aoe:"warEdge",critical:"damage1",tacticAttack:true} },

    { id: "berserk", team: "secret", name: "Berserk", timing: "COMMAND", unitOnly: "eva-01", card: "assets/cards/tactics/secret/tactic-berserk.webp", text: "Si EVA-01 a plus de 1 point de vie, réduisez ses points de vie à 1, puis il gagne Vitesse +3, Force +3 et Bouclier +3 ; quand il est détruit, retirez toutes ses Améliorations" },
    { id: "god-drill", team: "secret", name: "God Drill", timing: "ATTACK", unitOnly: "mechazawa", card: "assets/cards/tactics/secret/tactic-god-drill.webp", text: "Mechazawa attaque en zone SP ; Critique : Dégâts +1 par Critique, jusqu’à +4", weapon:{id:"god-drill-attack",name:"God Drill",timeline:4,range:"SP",strength:6,aoe:"godDrill",critical:"criticalDamageUpTo4",tacticAttack:true} },
    { id: "jet-scrander", team: "secret", name: "Jet Scrander", timing: "COMMAND", unitOnly: "mazinger-z", card: "assets/cards/tactics/secret/tactic-jet-scrander.webp", text: "Mazinger Z se déplace de 5 cases max vers une Unité ennemie, en ignorant les effets du terrain" },
    { id: "gundam-go", team: "gqx", name: "GUNDAM GO!", timing: "COMMAND", card: "assets/cards/tactics/gqx/tactic-gundam-go.webp", text: "Toutes les Unités alliées peuvent se déplacer d’1 case max" },
    { id: "kira-kira", team: "gqx", name: "KIRA KIRA!", timing: "COMMAND", card: "assets/cards/tactics/gqx/tactic-kira-kira.webp", text: "À jouer avant de déclarer l’attaque ; pour cette attaque, Dégâts +1 par Critique obtenu, sans limite" },
    { id: "another-timeline", team: "gqx", name: "Another Timeline", timing: "RESPONSE", trigger: "Après le jet d’attaque", card: "assets/cards/tactics/gqx/tactic-another-timeline.webp", text: "Après le lancer des dés d’attaque mais avant la résolution, vous pouvez relancer une fois tous les dés d’attaque et devez conserver tous les nouveaux résultats" },
    // --- Deluxe Set 01 / Paint Pack 01 : cartes Tactique officielles (premier lot) ---
    // team "dx01-common" = sans condition ; "trait-ef" / "trait-zeon" = au moins une Unité portant ce trait.
    { id: "patch-system", team: "dx01-common", name: "Patch System", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t14-en.webp", text: "L’Unité active répare 2 Dégâts et retire tous ses effets de statut" },
    { id: "focus", team: "dx01-common", name: "Focus", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t28-en.webp", text: "L’Unité active gagne 1 Énergie" },
    { id: "shoulder-bash-tactic", team: "dx01-common", name: "Shoulder Bash", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t29-en.webp", text: "L’Unité active pousse de 2 cases un ennemi adjacent (Unité ou Garnison)" },
    { id: "contest-ground", team: "dx01-common", name: "Contest Ground", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t13-en.webp", text: "L’Unité active conteste un Objectif sur sa case ou sur une case adjacente" },
    { id: "breaker-sweep", team: "dx01-common", name: "Breaker Sweep", timing: "COMMAND", card: "assets/cards/tactics/pa01/pa01-t06-en.webp", text: "L’Unité active détruit jusqu’à 2 Améliorations sur une Unité ennemie à Portée 2" },
    { id: "clean-shot", team: "trait-zeon", name: "Clean Shot", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t21-en.webp", text: "L’Unité active inflige 1 Dégât à une Unité ennemie à Portée 3. Si cela la détruit, piochez 1 carte" },
    { id: "pin-down", team: "trait-ef", name: "Pin Down", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t07-en.webp", text: "L’Unité active inflige Ralenti à une Unité ennemie à Portée 2. Puis l’Unité active et chaque autre Unité alliée à Portée 2 de cette ennemie gagnent 1 Énergie" },
    { id: "federation-fire", team: "trait-ef", name: "Federation Fire", timing: "RESPONSE", trigger: "Avant le jet d’attaque", card: "assets/cards/tactics/dx01/dx01-t10-en.webp", text: "L’Unité Earth Federation qui attaque gagne Force +4 pour cette attaque" },
    { id: "underdog-strike", team: "dx01-common", name: "Underdog Strike", timing: "RESPONSE", trigger: "Avant le jet d’attaque", card: "assets/cards/tactics/dx01/dx01-t30-en.webp", text: "L’attaquant gagne Force +4 pour cette attaque s’il vaut moins de PV que l’un des défenseurs" },
    { id: "systematic-elimination", team: "dx01-common", name: "Systematic Elimination", timing: "RESPONSE", trigger: "Avant le jet d’attaque", card: "assets/cards/tactics/pa01/pa01-t07-en.webp", text: "Si vous avez détruit au moins 3 Garnisons, l’attaquant gagne Force +4 pour cette attaque" },
    { id: "formation-defense", team: "trait-ef", name: "Formation Defense", timing: "RESPONSE", trigger: "Après le jet d’attaque", card: "assets/cards/tactics/dx01/dx01-t12-en.webp", text: "Chaque défenseur reçoit Dégâts -3 lors de cette attaque" },
    { id: "federation-shield-dx", team: "trait-ef", name: "Federation Shield", timing: "RESPONSE", trigger: "Après le jet d’attaque", card: "assets/cards/tactics/dx01/dx01-t11-en.webp", text: "Un défenseur Earth Federation allié reçoit Dégâts -2 lors de cette attaque et gagne 1 Amélioration Bouclier" },
    // --- deuxième lot ---
    { id: "dominion-of-zeong", team: "dx01-common", name: "Dominion of Zeong", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t18-en.webp", text: "Zeong inflige 1 Dégât à chaque ennemi à Portée 3" },
    { id: "zeonic-devotion", team: "trait-zeon", name: "Zeonic Devotion", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t24-en.webp", text: "Chaque Unité Zeon alliée inflige 1 Dégât à un ennemi à Portée 2" },
    { id: "through-the-debris", team: "trait-zeon", name: "Through the Debris", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t23-en.webp", text: "La prochaine attaque de votre Unité Zeon active pendant cette Activation gagne Force +2 et ignore la ligne de vue" },
    { id: "formative-strength", team: "trait-ef", name: "Formative Strength", timing: "RESPONSE", trigger: "Avant le jet d’attaque", card: "assets/cards/tactics/pa01/pa01-t04-en.webp", text: "L’attaquant gagne Précision +2 et Force +2 pour cette attaque s’il est à Portée 3 d’une autre Unité alliée" },
    { id: "defensive-matrix", team: "dx01-common", name: "Defensive Matrix", timing: "RESPONSE", trigger: "Après le jet d’attaque", card: "assets/cards/tactics/dx01/dx01-t15-en.webp", text: "Si cette attaque coûte 3 de Chronologie ou moins, elle inflige Dégâts -4" },
    { id: "zeon-fortification", team: "trait-zeon", name: "Zeon Fortification", timing: "RESPONSE", trigger: "Après le jet d’attaque", card: "assets/cards/tactics/dx01/dx01-t27-en.webp", text: "Un défenseur reçoit Dégâts -2 lors de cette attaque. Puis, s’il survit à l’attaque, il inflige 2 Dégâts à l’attaquant" },
    { id: "counter-attack", team: "dx01-common", name: "Counter Attack", timing: "RESPONSE", trigger: "Après les Dégâts de combat", card: "assets/cards/tactics/pa01/pa01-t08-en.webp", text: "Si le défenseur allié survit, il attaque l’Unité ennemie attaquante à Chronologie -1" },
    // --- Signatures : Paint Pack 01 et Deluxe Set 01 ---
    { id: "all-in", team: "dx01-common", name: "All In", timing: "COMMAND", card: "assets/cards/tactics/pa01/pa01-t02-en.webp", text: "Guncannon effectue une attaque supplémentaire de 240mm Low-Recoil Cannon à Chronologie 0" },
    { id: "bulwark-siege", team: "dx01-common", name: "Bulwark Siege", timing: "COMMAND", card: "assets/cards/tactics/pa01/pa01-t03-en.webp", text: "Guntank se déplace de 2 cases, puis inflige Fracture à chaque Unité ennemie à Portée 2" },
    { id: "dig-in", team: "dx01-common", name: "Dig In", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t03-en.webp", text: "Guntank capture un Objectif sur sa case ou adjacent, puis effectue une attaque supplémentaire de Quadruple Bop Missile à Chronologie 1" },
    // --- troisième lot ---
    { id: "interference", team: "dx01-common", name: "Interference", timing: "RESPONSE", trigger: "Avant le jet d’attaque", card: "assets/cards/tactics/pa01/pa01-t09-en.webp", text: "L’attaquant subit Précision -2 pour cette attaque" },
    { id: "saylas-encouragement", team: "trait-ef", name: "Sayla’s Encouragement", timing: "RESPONSE", trigger: "Après des Dégâts subis", card: "assets/cards/tactics/pa01/pa01-t05-en.webp", text: "Après qu’une Unité alliée a subi des Dégâts, elle gagne 2 Énergies" },
    // Operation Star One : cartes propres au scénario (scenario), jouables seulement dans ce scénario.
    { id: "hyperspeed", team: "trait-ef", scenario: "operation-star-one", name: "Hyperspeed", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t31-en.webp", text: "Pendant cette Activation, Hyper Bazooka de Gundam [Committed to the End] coûte Chronologie -3 (minimum 1)" },
    { id: "amuros-guidance", team: "trait-ef", scenario: "operation-star-one", name: "Amuro’s Guidance", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t32-en.webp", text: "Deux capsules d’évacuation alliées se déplacent de 2 cases. Puis piochez 1 carte" },
    { id: "n-field-assault", team: "trait-ef", scenario: "operation-star-one", name: "N Field Assault", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t33-en.webp", text: "Votre Unité active gagne 1 Amélioration au choix. Si vous contrôlez le point d’observation, elle gagne 1 Amélioration de chaque type à la place" },
    { id: "casvals-vengeance", team: "trait-zeon", scenario: "operation-star-one", name: "Casval’s Vengeance", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t34-en.webp", text: "Zeong se déplace de 2 cases. Si Zeong est alors adjacent au poste de commandement de Kycilia et que c’est la Phase 2, retirez le poste du champ de bataille et gagnez 10 PV" },
    { id: "kycilias-final-stand", team: "trait-zeon", scenario: "operation-star-one", name: "Kycilia’s Final Stand", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t35-en.webp", text: "Infligez 1 Dégât à jusqu’à deux Unités ennemies à Portée 3 d’un Objectif que vous contrôlez. Si le poste de commandement de Kycilia est encore sur le champ de bataille, piochez 1 carte" },
    { id: "n-field-defense", team: "trait-zeon", scenario: "operation-star-one", name: "N Field Defense", timing: "RESPONSE", trigger: "Quand une Unité alliée se redéploie", card: "assets/cards/tactics/dx01/dx01-t36-en.webp", text: "Elle se redéploie sur le point d’observation ou sur une case adjacente" },
    { id: "veteran-swing", team: "dx01-common", name: "Veteran Swing", timing: "RESPONSE", trigger: "Après le jet d’attaque", card: "assets/cards/tactics/dx01/dx01-t16-en.webp", text: "Si Zaku I attaque, placez 1 dé sur Critique. Les Dégâts de collision qu’il inflige pendant cette Activation augmentent de 1" },
    { id: "federation-advance", team: "trait-ef", name: "Federation Advance", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t06-en.webp", text: "Chaque Unité Earth Federation alliée se déplace de 1 case en ignorant l’Engagement et les pénalités de terrain. La prochaine attaque de l’Unité active pendant cette Activation gagne Force +2" },
    { id: "minefield-cascade", team: "dx01-common", name: "Minefield Cascade", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t19-en.webp", text: "Jusqu’à 2 Space Mines alliées se déplacent de 1 case en ignorant les pénalités de terrain. Puis faites exploser autant de Space Mines alliées que vous voulez" },
    { id: "cowardly-reflex", team: "dx01-common", name: "Cowardly Reflex", timing: "RESPONSE", trigger: "Après un déplacement ennemi", card: "assets/cards/tactics/dx01/dx01-t02-en.webp", text: "Après qu’un ennemi a terminé son déplacement à Portée 3 de Guncannon, Guncannon se déplace de 3 cases" },
    // --- quatrième lot : attaques hors de son tour ---
    { id: "protective-shot", team: "dx01-common", name: "Protective Shot", timing: "RESPONSE", trigger: "Après un déplacement ennemi", card: "assets/cards/tactics/pa01/pa01-t01-en.webp", text: "Après qu’un ennemi a terminé son déplacement à Portée 3 de Gundam, Gundam effectue immédiatement contre lui une attaque de Beam Rifle à Chronologie 1" },
    { id: "zaku-ambush-tactics", team: "trait-zeon", name: "Zaku Ambush Tactics", timing: "RESPONSE", trigger: "Après un déplacement ennemi", card: "assets/cards/tactics/dx01/dx01-t26-en.webp", text: "Après qu’un ennemi a terminé son déplacement à Portée 3 d’une Unité Zeon alliée, cette Unité alliée effectue une attaque contre lui" },
    { id: "last-shooting", team: "dx01-common", name: "Last Shooting", timing: "RESPONSE", trigger: "Quand Gundam devrait être détruit", card: "assets/cards/tactics/dx01/dx01-t01-en.webp", text: "Quand Gundam devrait être détruit par un attaquant, avant de retourner en réserve, il effectue cette attaque de Beam Rifle (Chronologie 0, Portée 4, Force 5) ; Critique : Dégâts +5", weapon:{id:"last-shooting-beam-rifle",name:"Last Shooting · Beam Rifle",timeline:0,range:4,strength:5,critical:"damage5",tacticAttack:true} },
    { id: "three-man-team", team: "trait-ef", name: "Three Man Team", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t08-en.webp", text: "Vos Gundam (RX-78-2), Guncannon (RX-77-2) et Guntank (RX-75) alliés peuvent chacun effectuer une attaque supplémentaire avec une arme de Chronologie 2, à Chronologie 1" },
    { id: "three-pronged-assault", team: "dx01-common", name: "Three-Pronged Assault", timing: "ATTACK", unitOnly: "rick-dom", card: "assets/cards/tactics/dx01/dx01-t17-en.webp", text: "Rick Dom attaque avec Bazooka (Chronologie 2, Portée 3, Force 5) ; après les Dégâts de combat, chaque autre Unité alliée à Portée 3 de Rick Dom se déplace de 2 cases vers la cible, puis peut l’attaquer ; Critique : Dégâts +2", weapon:{id:"three-pronged-bazooka",name:"Three-Pronged Assault · Bazooka",timeline:2,range:3,strength:5,effect:"threePronged",critical:"damage2",tacticAttack:true} },
    // --- cinquième lot : Garnisons mobiles, renforts, Bold Stand, Colony Suppression ---
    { id: "bold-stand", team: "dx01-common", name: "Bold Stand", timing: "RESPONSE", trigger: "Avant le jet d’attaque", card: "assets/cards/tactics/dx01/dx01-t04-en.webp", text: "GM peut utiliser Challenge sur une Unité à Portée 4 pour cette attaque. GM reçoit Dégâts -2 lors de cette attaque" },
    { id: "colony-suppression", team: "trait-zeon", name: "Colony Suppression", timing: "RESPONSE", trigger: "Après des Dégâts hors combat", card: "assets/cards/tactics/dx01/dx01-t25-en.webp", text: "Après qu’une Unité ennemie a subi des Dégâts hors combat, elle subit Fracture et Ralenti" },
    { id: "white-base-support", team: "trait-ef", name: "White Base Support", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t09-en.webp", text: "Une Garnison alliée se déplace de 2 cases. Puis, si elle est adjacente à une Unité alliée, cette Unité la secourt. Si vous avez secouru au moins 3 Garnisons, piochez 1 carte" },
    { id: "guerrilla-tactics", team: "trait-zeon", name: "Guerrilla Tactics", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t22-en.webp", text: "Une Garnison alliée se déplace de 2 cases. Puis elle inflige 2 Dégâts à un ennemi adjacent" },
    { id: "ball-reinforcements", team: "dx01-common", name: "Ball Reinforcements", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t05-en.webp", text: "Ajoutez un Ball de renfort (HP 5) à votre réserve ; son jeton de Chronologie est placé à la fin de la manche suivante. Une fois détruit, il est retiré du jeu" },
    { id: "oggo-reinforcements", team: "dx01-common", name: "Oggo Reinforcements", timing: "COMMAND", card: "assets/cards/tactics/dx01/dx01-t20-en.webp", text: "Ajoutez un Oggo de renfort (HP 4) à votre réserve ; son jeton de Chronologie est placé à la fin de la manche suivante. Une fois détruit, il est retiré du jeu" }
  ];

  // English reading aids only; these fields do not participate in game rules.
  const abilityEnglish = {
    "gundam": ["Choisissez une Unité alliée à Portée 3 ayant au plus 1 Amélioration. Donnez-lui 1 Amélioration de votre choix.", "Après votre jet d’attaque, vous pouvez relancer 1 dé raté."],
    "guncannon": ["Infligez Fracture à un ennemi à Portée 3.", "Tant que cette Unité a au moins 2 Améliorations, les résultats de 7 et 8 comptent aussi comme des Touches critiques."],
    "guntank": ["Lancez 5 dés. Pour chaque Critique obtenu, infligez 1 Dégât à chaque ennemi à Portée 4.", "Tant que cette Unité a au moins 2 Améliorations, gagnez Précision +1."],
    "chars-zaku": ["Effectuez une attaque supplémentaire avec Heat Hawk à Chronologie 0.", "Lors d’un Sprint, vous pouvez vous déplacer d’1 case supplémentaire.", "Après un Sprint, infligez 1 Dégât à une Unité ennemie ou une Garnison ennemie adjacente."],
    "zaku-line": ["Déplacez-vous de 5 cases max vers une Unité ennemie endommagée, en ignorant les pénalités de terrain.", "Après que cette Unité a secouru une Garnison, vous pouvez réparer 2 Dégâts sur 1 Unité alliée."],
    "zaku-enforcer": ["Capturez immédiatement un Objectif situé sur la case de cette Unité ou adjacent à celle-ci.", "Gagnez Force +1 en attaquant une Unité ennemie endommagée."],
    "wing-zero-ew": ["Gagnez Force +3 jusqu’à la fin de cette Activation.", "Les résultats de 7 et 8 comptent aussi comme des Touches critiques.", "Ignorez les pénalités de terrain et d’Élévation pendant le déplacement."],
    "gundam-vidar": ["Poussez une Unité ennemie adjacente de 2 cases max, puis infligez-lui 1 Dégât.", "Si vous contrôlez au moins 2 Objectifs, déplacez-vous de 2 cases et gagnez Force +1 pour cette Activation."],
    "barbatos-lupus-rex": ["Si cette Unité a attaqué avec Tail Blade durant cette Activation, elle effectue une attaque supplémentaire avec Rex Claws à Chronologie 0.", "Infligez 3 Dégâts à cette Unité pour la déplacer de 2 cases.", "Tant que cette Unité a subi au moins 6 Dégâts, gagnez Force +1. À 12 Dégâts ou plus, gagnez encore Force +1."],
    "hero-gundam": ["Déplacez-vous de 2 cases. Pour cette Activation, Beam Saber gagne Force +1 par Garnison secourue par votre camp.", "Après que cette Unité a secouru une Garnison, gagnez 1 Énergie."],
    "red-comet-zaku": ["Ses attaques gagnent Précision +2 et « [Après le jet d’attaque] Détruisez 1 Amélioration sur la cible » pour cette Activation.", "Lors d’un Sprint, vous pouvez vous déplacer d’1 case supplémentaire.", "Après un Sprint, infligez 1 Dégât à une Unité ennemie ou une Garnison ennemie adjacente."],
    "gundam-epyon": ["Infligez Ralenti à une Unité ennemie à Portée 2.", "Gagnez Force +2 en attaquant une Unité ennemie affectée par un statut.", "Ignorez les pénalités de terrain et d’Élévation pendant le déplacement."],
    "eva-01": ["Si cette Unité n’a aucune Amélioration Bouclier, gagnez 1 Amélioration Bouclier.", "Cette Unité ignore l’Engagement."],
    "mazinger-z": ["Les résultats de 6, 7 et 8 comptent aussi comme des Touches critiques pour cette Activation.", "Chaque fois que cette Unité se déploie depuis une Base, gagnez 1 Amélioration Bouclier."],
    "mechazawa": ["Déplacez-vous de 2 cases supplémentaires max, même si cette Unité s’est déjà déplacée ou a déjà fait un Sprint.", "Chaque fois que cette Unité détruit une Garnison ennemie ou secourt une Garnison alliée, réparez 1 Dégât sur 1 Unité alliée par Garnison."],
    "gquuuuuux": ["Gagnez Force +2 jusqu’à la fin de cette Activation.", "Ne subit aucun Dégât de collision lorsqu’elle est poussée ou attirée. Cette Unité peut tout de même être poussée ou attirée normalement.", "Après avoir résolu une attaque ayant obtenu au moins 1 Critique, vous pouvez vous déplacer de 2 cases max."],
    "gfred": ["Gagnez Précision +1 pour cette Activation. Les résultats de 8 comptent aussi comme des Touches critiques.", "Ne subit aucun Dégât de collision lorsqu’elle est poussée ou attirée. Cette Unité peut tout de même être poussée ou attirée normalement.", "Après avoir résolu une attaque ayant obtenu au moins 1 Critique, vous pouvez vous déplacer d’1 case max."],
    "red-gundam": ["Lors d’un Sprint, vous pouvez vous déplacer d’1 case supplémentaire.", "Après un Sprint, choisissez 1 Unité ennemie adjacente et poussez-la d’1 case max. Ne peut pas cibler de Garnison."]
  };
  // Figurines officielles (vue en relief) : image détourée de la figurine, par carte d'Unité.
  // Les Unités de la démo réutilisent la figurine du même Mobile Suit quand elle existe.
  const figureCards = {
    "hero-gundam": "st01-u01", "wing-zero-ew": "st01-u02", "barbatos-lupus-rex": "st01-u03", "red-comet-zaku": "st01-u04", "gundam-epyon": "st01-u05", "gundam-vidar": "st01-u06",
    "unicorn-gundam": "ex01-u01", "torohachi": "ex01-u02", "delta-plus": "ex01-u03", "aerial": "ex02-u01", "pharact": "ex02-u02", "darilbalde": "ex02-u03",
    "dx-gundam": "dx01-u01", "dx-guncannon": "dx01-u02", "dx-guntank": "dx01-u03", "gm": "dx01-u04", "ball": "dx01-u05", "zaku-i": "dx01-u07", "rick-dom": "dx01-u08",
    "zeong": "dx01-u09", "zaku-minelayer": "dx01-u10", "oggo": "dx01-u11", "pa-gundam": "pa01-u01", "pa-guncannon": "pa01-u02", "pa-guntank": "pa01-u03",
    "gundam": "dx01-u01", "guncannon": "dx01-u02", "guntank": "dx01-u03", "chars-zaku": "st01-u04", "white-base": "dx01-u06", "musai": "dx01-u12"
  };
  for (const unit of units) {
    const abilities = [unit.command, unit.command2, unit.ongoing, unit.ongoing2, unit.response].filter(Boolean);
    abilities.forEach((ability, index) => { ability.textEn = abilityEnglish[unit.id]?.[index] ?? ability.textEn; });
  }
  const tacticEnglish = {
    // DX01 / PA01 : traduction fidèle du texte imprimé (cartes officielles anglaises).
    "last-shooting": "Beam Rifle — Quand Gundam devrait être détruit par un attaquant, avant de le remettre dans votre Réserve, effectuez cette attaque. Critique : Dégâts +5.",
    "cowardly-reflex": "Après qu’un ennemi a terminé son déplacement à Portée 3 de Guncannon : Guncannon se déplace de 3 cases.",
    "dig-in": "Guntank capture un Objectif situé sur sa case ou adjacent. Puis il effectue une attaque supplémentaire de Quadruple Bop Missile à Chronologie 1.",
    "bold-stand": "[Avant le jet d’attaque] GM peut utiliser Challenge sur des Unités à Portée 4 pour cette attaque. GM subit Dégâts -2 lors de cette attaque.",
    "ball-reinforcements": "Ajoutez un Ball de renfort à votre Réserve et placez son jeton de Chronologie à la fin de la manche suivante. Quand il est détruit, retirez du jeu l’Unité et son jeton de Chronologie.",
    "federation-advance": "Chaque Unité alliée Earth Federation se déplace d’1 case, en ignorant l’Engagement et les pénalités de terrain. La prochaine attaque de votre Unité active pendant cette Activation gagne Force +2.",
    "pin-down": "Votre Unité active applique Ralenti à une Unité ennemie à Portée 2. Puis votre Unité active et chaque autre Unité alliée à Portée 2 de cette Unité gagnent 1 Énergie.",
    "three-man-team": "Vos Gundam (RX-78-2), Guncannon (RX-77-2) et Guntank (RX-75) alliés peuvent chacun effectuer une attaque supplémentaire d’une arme à Chronologie 2, pour Chronologie 1.",
    "white-base-support": "Une Garnison alliée se déplace de 2 cases. Puis, si elle est adjacente à une Unité alliée, cette Unité la secourt. Si vous avez secouru 3 Garnisons ou plus, piochez 1 carte.",
    "federation-fire": "[Avant le jet d’attaque] L’Unité Earth Federation qui attaque gagne Force +4 pour cette attaque.",
    "federation-shield-dx": "[Après le jet d’attaque] Un défenseur allié Earth Federation subit Dégâts -2 lors de cette attaque et gagne 1 Amélioration Bouclier.",
    "formation-defense": "[Après le jet d’attaque] Chaque défenseur subit Dégâts -3 lors de cette attaque.",
    "contest-ground": "Votre Unité active conteste un Objectif situé sur sa case ou adjacent.",
    "patch-system": "Votre Unité active répare 2 Dégâts et retire tous ses états.",
    "defensive-matrix": "[Après le jet d’attaque] Si cette attaque coûte Chronologie 3 ou moins, elle inflige Dégâts -4.",
    "veteran-swing": "[Après le jet d’attaque] Si Zaku I attaque, mettez 1 dé sur Critique. Les Dégâts de collision qu’il inflige augmentent de 1 pendant cette Activation.",
    "three-pronged-assault": "Bazooka — [Après les Dégâts de combat] Chaque autre Unité alliée à Portée 3 de cette Unité se déplace de 2 cases vers la cible, puis peut effectuer une attaque contre la cible. Critique : Dégâts +2.",
    "dominion-of-zeong": "Zeong inflige 1 Dégât à chaque ennemi à Portée 3.",
    "minefield-cascade": "Jusqu’à deux Space Mines alliées se déplacent d’1 case en ignorant les pénalités de terrain. Puis faites exploser autant de Space Mines alliées que vous le souhaitez.",
    "oggo-reinforcements": "Ajoutez un Oggo de renfort à votre Réserve et placez son jeton de Chronologie à la fin de la manche suivante. Quand il est détruit, retirez du jeu l’Unité et son jeton de Chronologie.",
    "clean-shot": "Votre Unité active inflige 1 Dégât à une Unité ennemie à Portée 3. Si elle la détruit, piochez 1 carte.",
    "guerrilla-tactics": "Une Garnison alliée se déplace de 2 cases. Puis elle inflige 2 Dégâts à un ennemi adjacent.",
    "through-the-debris": "La prochaine attaque de votre Unité Zeon active pendant cette Activation gagne Force +2 et ignore la ligne de vue.",
    "zeonic-devotion": "Chaque Unité alliée Zeon inflige 1 Dégât à un ennemi à Portée 2.",
    "colony-suppression": "Après qu’une Unité ennemie a subi des Dégâts hors combat : elle subit Fracture et Ralenti.",
    "zaku-ambush-tactics": "Après qu’un ennemi a terminé son déplacement à Portée 3 d’une Unité alliée Zeon : cette Unité alliée effectue une attaque contre cet ennemi.",
    "zeon-fortification": "[Après le jet d’attaque] Un défenseur subit Dégâts -2 lors de cette attaque. Puis, s’il survit à cette attaque, il inflige 2 Dégâts à l’attaquant.",
    "focus": "Votre Unité active gagne 1 Énergie.",
    "shoulder-bash-tactic": "Votre Unité active pousse de 2 cases un ennemi adjacent.",
    "underdog-strike": "[Avant le jet d’attaque] L’attaquant gagne Force +4 pour cette attaque s’il vaut moins de PV qu’un des défenseurs.",
    "protective-shot": "Après qu’un ennemi a terminé son déplacement à Portée 3 de cette Unité : Gundam effectue immédiatement une attaque de Beam Rifle à Chronologie 1 contre lui.",
    "all-in": "Guncannon effectue une attaque supplémentaire de 240mm Low-Recoil Cannon à Chronologie 0.",
    "bulwark-siege": "Guntank se déplace de 2 cases. Puis il applique Fracture à chaque Unité ennemie à Portée 2.",
    "formative-strength": "[Avant le jet d’attaque] L’attaquant gagne Précision +2 et Force +2 pour cette attaque s’il est à Portée 3 d’une autre Unité alliée.",
    "saylas-encouragement": "Après qu’une Unité alliée a subi des Dégâts : elle gagne 2 Énergies.",
    "breaker-sweep": "Votre Unité active détruit jusqu’à 2 Améliorations sur une Unité ennemie à Portée 2.",
    "systematic-elimination": "[Avant le jet d’attaque] Si vous avez détruit 3 Garnisons ou plus, l’attaquant gagne Force +4 pour cette attaque.",
    "counter-attack": "[Après les Dégâts de combat] Si le défenseur allié survit, il effectue une attaque contre l’Unité ennemie qui attaque, à Chronologie -1.",
    "interference": "[Avant le jet d’attaque] L’attaquant subit Précision -2 pour cette attaque.",
    "built-to-last": "Réparez 1 Dégât sur l’Unité active pour chaque jeton Amélioration qu’elle possède.",
    "entrenched-position": "Guntank gagne 1 Amélioration Bouclier, puis capture immédiatement un Objectif situé sur sa case ou adjacent à celle-ci.",
    "forward-artillery": "Guncannon gagne 1 Énergie, puis Force +1 par Garnison secourue par votre camp, jusqu’à la fin de son Activation.",
    "last-shot-counts": "Gundam gagne 1 Amélioration Force. Sa prochaine attaque coûte Chronologie -1. Si cette attaque détruit une Unité ennemie, il gagne 1 Amélioration Force supplémentaire.",
    "return-fire": "Après les Dégâts de combat, si l’Unité alliée en défense survit, elle contre-attaque immédiatement à Chronologie -1.",
    "rookies-momentum": "L’Unité active gagne Force +2, et les résultats de 7 et 8 comptent aussi comme des Touches critiques, jusqu’à la fin de son Activation.",
    "lock-down": "Vous pouvez détruire 1 Amélioration sur une Unité ennemie à Portée 3 de l’Unité active, puis infliger Ralenti à cette Unité ennemie.",
    "shield-recovery": "Après qu’une Unité alliée a secouru une Garnison, cette Unité gagne 1 Amélioration Bouclier.",
    "federation-shield": "Après le jet d’attaque adverse, réduisez de 2 les Dégâts qu’une Unité alliée subirait lors de cette attaque.",
    "rescued-extraction": "Zaku II : Line Breaker secourt une Garnison alliée à Portée 3 à Chronologie 0, puis gagne 1 Énergie.",
    "logistics-relay": "Après qu’une Unité alliée a secouru une Garnison, cette Unité gagne 1 Amélioration Vitesse.",
    "exploited-chaos": "Après la résolution de l’attaque d’une Unité alliée, l’Unité attaquante gagne 1 Énergie et 1 Amélioration Force.",
    "shattered-formation": "Après les Dégâts de combat, si l’Unité alliée en défense survit, elle inflige 2 Dégâts à l’attaquant.",
    "drive-them-back": "L’Unité active se déplace de 2 cases supplémentaires, puis pousse une Unité ennemie adjacente d’1 case max et lui inflige 1 Dégât.",
    "iron-grip": "Quand une Unité ennemie termine un déplacement adjacente à Zaku II : Enforcer, infligez 3 Dégâts à cette Unité ennemie.",
    "sudden-pressure": "L’Unité active inflige 2 Dégâts à chaque Unité ennemie et à chaque Garnison ennemie à Portée 3.",
    "breaking-line": "Vous pouvez détruire 1 Amélioration sur une Unité ennemie à Portée 3 de l’Unité active, puis infliger Fracture à cette Unité ennemie.",
    "crimson-execution": "Char’s Zaku II effectue un Sprint supplémentaire à Chronologie 0. Puis il effectue une attaque supplémentaire avec Heat Hawk à Chronologie 0.",
    "iron-blooded-tenacity": "Quand Gundam Barbatos Lupus Rex devrait être détruit : ramenez plutôt ses points de vie à 1. Il se déplace de 2 cases et attaque avec Rex Claws à Chronologie 0.",
    "heros-might": "Si vous avez secouru au moins 3 Garnisons, votre Unité active gagne 2 Énergie.",
    "breaking-blow": "Avant le jet d’attaque : l’attaquant gagne Force +2 pour cette attaque. Détruisez 1 Amélioration sur chacune des cibles.",
    "armor-upgrade": "Votre Unité active gagne 1 Amélioration Bouclier.",
    "limiter-release": "Avant le jet d’attaque : l’attaquant gagne Force +3 pour cette attaque.",
    "strikethrough": "Après le jet d’attaque : cette attaque inflige Dégâts +1.",
    "renewed-power": "Votre Unité active gagne 1 Amélioration Force.",
    "sacrificial-overload": "Après les Dégâts de combat : si Wing Gundam Zero (EW) a attaqué, infligez 2 Dégâts à celui-ci et à chaque cible.",
    "epic-shot": "Beam Rifle — Chronologie 3, Portée 5, Force 7. Force +2 pour chaque autre Unité alliée à Portée 3. Critique : Dégâts +2.",
    "war-edge": "Beam Sword — Chronologie 3, Portée SP, Force 8. Critique : Dégâts +1.",
    "armor-shatter": "Votre Unité active inflige Fracture à une Unité ennemie adjacente.",
    "field-engineers": "Votre Unité active répare 4 Dégâts.",
    "thrust-boosters": "Votre Unité active gagne 1 Amélioration Vitesse.",
    "quick-block": "Après le jet d’attaque : un défenseur subit Dégâts -3 lors de cette attaque.",
    "claiming-vengeance": "110mm Rifle — Chronologie 2, Portée 3, Force 4. Après le jet d’attaque : capturez un Objectif situé sur la case de la cible ou adjacent à celle-ci. Critique : la cible subit Désarmement.",
    "ghost-step": "Votre Unité active se déplace de 2 cases.",
    "neutralize": "Avant le jet d’attaque : un défenseur subit Dégâts -2 lors de cette attaque et détruit 1 Amélioration sur l’attaquant.",
    "berserk": "Si EVA-01 a plus de 1 point de vie, réduisez-les à 1, puis il gagne 3 Améliorations Vitesse, 3 Force et 3 Bouclier. Quand EVA-01 est détruit, retirez toutes ses Améliorations.",
    "god-drill": "Mechazawa effectue une attaque de zone selon le gabarit SP : Chronologie 4, Force 6. Critique : Dégâts +1 par Critique obtenu, jusqu’à +4.",
    "jet-scrander": "Mazinger Z se déplace de 5 cases max vers une Unité ennemie, en ignorant les pénalités de terrain.",
    "gundam-go": "Chaque Unité alliée peut se déplacer d’1 case max.",
    "kira-kira": "À jouer avant de déclarer une attaque. Pour cette attaque, Dégâts +1 par Critique obtenu, sans maximum.",
    "another-timeline": "Après votre jet d’attaque, avant sa résolution, vous pouvez relancer une fois l’ensemble des dés d’attaque. Vous devez conserver tous les nouveaux résultats."
  };
  tactics.forEach(card => { card.textEn = tacticEnglish[card.id]; });


  // EX-02 — supplied Thai art; official English wording.
  const rwsTypes = {
  "bit-stave": {
    "id": "bit-stave",
    "name": "BIT Stave",
    "hp": 1,
    "vp": 2,
    "range": 3,
    "text": "Blocking BIT : les alliés adjacents subissent Dégâts -1 contre les attaques ennemies",
    "textEn": "Blocking BIT : les alliés adjacents à ce RWS subissent Dégâts -1 contre les attaques ennemies.",
    "card": "assets/cards/rws/rws-bit-stave-en.webp",
    "icon": "assets/icons/rws-bit-stave.webp"
  },
  "corax": {
    "id": "corax",
    "name": "Corax",
    "hp": 1,
    "vp": 2,
    "range": 4,
    "text": "Hold In Position : les alliés gagnent Précision +1 en attaquant un ennemi adjacent à Corax",
    "textEn": "Hold In Position : les alliés gagnent Précision +1 en attaquant des ennemis adjacents à ce RWS.",
    "card": "assets/cards/rws/rws-corax-en.webp",
    "icon": "assets/icons/rws-corax.webp"
  },
  "isvara": {
    "id": "isvara",
    "name": "Íśvara B Type",
    "hp": 1,
    "vp": 2,
    "range": 2,
    "text": "Beam Saber Drones : après un déploiement ou un repositionnement, inflige 1 Dégât à 1 Unité ennemie adjacente",
    "textEn": "Beam Saber Drones : après son déploiement ou son repositionnement, infligez 1 Dégât à une Unité ennemie adjacente.",
    "card": "assets/cards/rws/rws-isvara-en.webp",
    "icon": "assets/icons/rws-isvara.webp"
  }
};
  units.push(...[
  {
    "id": "aerial",
    "team": "witch",
    "name": "Gundam Aerial",
    "model": "XVX-016",
    "role": "Protective Heroine",
    "hp": 16,
    "vp": 10,
    "tl": 1,
    "rwsType": "bit-stave",
    "card": "assets/cards/units/ex02/unit-aerial-en.webp",
    "icon": "assets/icons/icon-aerial.webp",
    "portrait": "right",
    "weapons": [
      {
        "id": "aerial-beam-sabers",
        "name": "Beam Sabers",
        "timeline": 2,
        "range": 1,
        "strength": 3,
        "critical": "aerialRepeat",
        "criticalTiming": "afterCombatDamage"
      },
      {
        "id": "aerial-beam-rifle",
        "name": "Beam Rifle",
        "timeline": 4,
        "range": 4,
        "strength": 6,
        "effect": "rwsAdjacentStrength",
        "critical": "damage2"
      }
    ],
    "command": {
      "id": "bit-stave-direct",
      "name": "BIT Stave Direct",
      "energy": 0,
      "text": "Déployez ou repositionnez le BIT Stave de cette Unité sur une case vide à Portée 3",
      "textEn": "Déployez ou repositionnez le BIT Stave de cette Unité sur une case vide à Portée 3."
    },
    "response": {
      "id": "permet-burst",
      "name": "Permet Burst",
      "energy": 1,
      "text": "Après le jet d’attaque de cette Unité ou d’une Unité alliée à Portée 3, changez 1 dé en Critique",
      "textEn": "Après le jet d’attaque : si cette Unité ou une autre Unité alliée à Portée 3 attaque, placez 1 dé sur Critique."
    },
    "response2": {
      "id": "challenge",
      "name": "Challenge",
      "energy": 0,
      "text": "Avant le jet d’attaque, si cette Unité n’est pas en défense, échangez sa position avec un allié en défense à Portée 2 ; elle devient le défenseur à sa place",
      "textEn": "Avant le jet d’attaque : si cette Unité n’est pas en défense, échangez-la avec un allié en défense à Portée 2. Cette Unité devient le défenseur."
    }
  },
  {
    "id": "pharact",
    "team": "witch",
    "name": "Gundam Pharact",
    "model": "FP/A-77",
    "role": "Silent Hunter",
    "hp": 12,
    "vp": 7,
    "tl": 2,
    "rwsType": "corax",
    "card": "assets/cards/units/ex02/unit-pharact-en.webp",
    "icon": "assets/icons/icon-pharact.webp",
    "portrait": "right",
    "weapons": [
      {
        "id": "beak-foot",
        "name": "Beak Foot",
        "timeline": 2,
        "range": 3,
        "strength": 3,
        "critical": "extraDice2"
      },
      {
        "id": "beam-arquebus",
        "name": "Beam Arquebus",
        "timeline": 4,
        "range": 5,
        "strength": 6,
        "effect": "disableAllShields",
        "critical": "move2IgnoreEngagement",
        "criticalTiming": "afterCombatDamage"
      }
    ],
    "hover": true,
    "command": {
      "id": "corax-direct",
      "name": "Corax Direct",
      "energy": 0,
      "text": "Déployez ou repositionnez le Corax de cette Unité sur une case vide à Portée 4",
      "textEn": "Déployez ou repositionnez le Corax de cette Unité sur une case vide à Portée 4."
    },
    "ongoing": {
      "id": "hover",
      "name": "Hover",
      "energy": 0,
      "text": "Ignore les effets du terrain pendant le déplacement",
      "textEn": "Cette Unité ignore les pénalités de déplacement du terrain."
    },
    "response": {
      "id": "lockdown",
      "name": "Lockdown",
      "energy": 1,
      "text": "Après les Dégâts de combat, si l’attaque visait un ennemi adjacent au Corax de cette Unité, cette Unité ennemie subit Ralenti",
      "textEn": "Après les Dégâts de combat : si cette Unité a attaqué un ennemi adjacent à son Corax, elle inflige Ralenti à cette Unité ennemie."
    }
  },
  {
    "id": "darilbalde",
    "team": "witch",
    "name": "Darilbalde",
    "model": "MD-0064",
    "role": "Frontline Duelist",
    "hp": 13,
    "vp": 8,
    "tl": 3,
    "rwsType": "isvara",
    "card": "assets/cards/units/ex02/unit-darilbalde-en.webp",
    "icon": "assets/icons/icon-darilbalde.webp",
    "portrait": "right",
    "weapons": [
      {
        "id": "shackle-claw",
        "name": "Shackle Claw",
        "timeline": 2,
        "range": 2,
        "strength": 4,
        "effect": "moveToward1",
        "critical": "disarm"
      },
      {
        "id": "darilbalde-beam-saber",
        "name": "Beam Saber",
        "timeline": 3,
        "range": 1,
        "strength": 7,
        "critical": "isvaraDamage2"
      }
    ],
    "command": {
      "id": "sundering-strike",
      "name": "Sundering Strike",
      "energy": 1,
      "text": "Une Unité ennemie adjacente subit Fracture",
      "textEn": "Infligez Fracture à une Unité ennemie adjacente."
    },
    "command2": {
      "id": "isvara-direct",
      "name": "Íśvara B Type Direct",
      "energy": 0,
      "text": "Déployez ou repositionnez l’Íśvara B Type de cette Unité sur une case vide à Portée 2",
      "textEn": "Déployez ou repositionnez l’Íśvara B Type de cette Unité sur une case vide à Portée 2."
    }
  }
]);
  tactics.push(...[
  {
    "id": "bit-assault",
    "team": "witch",
    "name": "Bit Assault",
    "timing": "COMMAND",
    "card": "assets/cards/tactics/ex02/tactic-bit-assault-en.webp",
    "text": "Aerial déplace les RWS alliés et ennemis sur n’importe quelles cases vides, puis chaque RWS inflige 1 Dégât à une Unité ennemie adjacente",
    "textEn": "Gundam Aerial repositionne tous les RWS alliés et ennemis sur n’importe quelles cases vides du champ de bataille. Chaque RWS inflige 1 Dégât à une Unité ennemie qui lui est adjacente.",
    "unitOnly": "aerial"
  },
  {
    "id": "cold-silence",
    "team": "witch",
    "name": "Cold Silence",
    "timing": "COMMAND",
    "card": "assets/cards/tactics/ex02/tactic-cold-silence-en.webp",
    "text": "Chaque Unité ennemie adjacente au Corax de Pharact décale sa position sur la Chronologie de +1",
    "textEn": "Toutes les Unités ennemies adjacentes au Corax de Gundam Pharact avancent de 1 sur la Chronologie.",
    "unitOnly": "pharact"
  },
  {
    "id": "isvara-assault",
    "team": "witch",
    "name": "Íśvara Assault",
    "timing": "COMMAND",
    "card": "assets/cards/tactics/ex02/tactic-isvara-assault-en.webp",
    "text": "Repositionnez Darilbalde au contact de son propre Íśvara B Type ; ses attaques infligent Dégâts +2 pour cette Activation",
    "textEn": "Repositionnez Darilbalde sur une case adjacente à son Íśvara B Type. Les attaques de Darilbalde infligent Dégâts +2 pour cette Activation.",
    "unitOnly": "darilbalde"
  },
  {
    "id": "dismantle",
    "team": "witch",
    "name": "Dismantle",
    "timing": "COMMAND",
    "card": "assets/cards/tactics/ex02/tactic-dismantle-en.webp",
    "text": "Détruisez toutes les Améliorations d’1 Unité ennemie adjacente à un RWS allié",
    "textEn": "Votre Unité active détruit toutes les Améliorations d’une Unité ennemie adjacente à un RWS allié."
  },
  {
    "id": "drone-assault",
    "team": "witch",
    "name": "Drone Assault",
    "timing": "COMMAND",
    "card": "assets/cards/tactics/ex02/tactic-drone-assault-en.webp",
    "text": "Chaque RWS allié inflige 1 Dégât à un ennemi adjacent",
    "textEn": "Chaque RWS allié inflige 1 Dégât à un ennemi adjacent."
  },
  {
    "id": "interference-pattern",
    "team": "witch",
    "name": "Interference Pattern",
    "timing": "COMMAND",
    "card": "assets/cards/tactics/ex02/tactic-interference-pattern-en.webp",
    "text": "L’Unité Asticassia active inflige Désarmement à chaque Unité ennemie à Portée 3",
    "textEn": "Votre Unité Asticassia active inflige Désarmement à chaque Unité ennemie à Portée 3."
  },
  {
    "id": "bit-shield",
    "team": "witch",
    "name": "BIT Shield",
    "timing": "RESPONSE",
    "card": "assets/cards/tactics/ex02/tactic-bit-shield-en.webp",
    "text": "Le défenseur subit Dégâts -3, et -1 de plus par RWS allié à Portée 2",
    "textEn": "Après le jet d’attaque : un défenseur subit Dégâts -3 lors de cette attaque, et Dégâts -1 supplémentaire par RWS allié à Portée 2.",
    "trigger": "Après le jet d’attaque"
  },
  {
    "id": "linked-strike",
    "team": "witch",
    "name": "Linked Strike",
    "timing": "RESPONSE",
    "card": "assets/cards/tactics/ex02/tactic-linked-strike-en.webp",
    "text": "L’attaquant gagne Force +3, et +1 de plus par RWS allié adjacent à la cible",
    "textEn": "Avant le jet d’attaque : l’attaquant gagne Force +3 pour cette attaque, et Force +1 supplémentaire par RWS allié adjacent à la cible.",
    "trigger": "Avant le jet d’attaque"
  },
  {
    "id": "interception",
    "team": "witch",
    "name": "Interception",
    "timing": "RESPONSE",
    "card": "assets/cards/tactics/ex02/tactic-interception-en.webp",
    "text": "L’Unité alliée gagne Challenge pour cette attaque",
    "textEn": "Avant le jet d’attaque : une Unité alliée gagne Challenge pour cette attaque. (Si cette Unité n’est pas en défense, échangez-la avec un allié en défense à Portée 2. Cette Unité devient le défenseur.)",
    "trigger": "Avant le jet d’attaque"
  }
]);

  units.push(...[
  {
    "id": "unicorn-gundam",
    "traits": ["trait-ef"],
    "team": "unicorn",
    "name": "Unicorn Gundam (Destroy Mode)",
    "model": "RX-0",
    "role": "Laplace’s Guardian",
    "hp": 14,
    "vp": 10,
    "tl": 3,
    "card": "assets/cards/units/ex01/unit-unicorn-gundam-en.webp",
    "icon": "assets/icons/icon-unicorn-gundam.webp",
    "portrait": "right",
    "weapons": [
      {
        "id": "unicorn-beam-saber",
        "name": "Beam Saber",
        "timeline": 2,
        "range": 1,
        "strength": 4,
        "critical": "gainStrength",
        "criticalTiming": "afterCombatDamage"
      },
      {
        "id": "beam-magnum",
        "name": "Beam Magnum",
        "timeline": 4,
        "range": 4,
        "strength": 8,
        "critical": "unicornUpgradeDamage"
      }
    ],
    "londoBell": true,
    "response": {
      "id": "psycho-frame-synchrony",
      "name": "Psycho-Frame Synchrony",
      "energy": 1,
      "text": "Avant le jet d’attaque : un autre attaquant allié à Portée 3 gagne Force +1 par Amélioration Force d’Unicorn",
      "textEn": "Avant le jet d’attaque : un autre attaquant à Portée 3 gagne Force +1 pour cette attaque par Amélioration Force sur cette Unité."
    },
    "ongoing": {
      "id": "newtype-destroyer",
      "name": "Newtype Destroyer",
      "energy": 0,
      "text": "Les ennemis ne peuvent pas jouer de Réaction quand cette Unité attaque ou est attaquée",
      "textEn": "Les ennemis ne peuvent pas utiliser de capacités de Réaction pendant que cette Unité attaque ou est attaquée."
    }
  },
  {
    "id": "delta-plus",
    "traits": ["trait-ef"],
    "team": "unicorn",
    "name": "Delta Plus",
    "model": "MSN-001A1",
    "role": "Rapid Response",
    "hp": 11,
    "vp": 7,
    "tl": 2,
    "card": "assets/cards/units/ex01/unit-delta-plus-en.webp",
    "icon": "assets/icons/icon-delta-plus.webp",
    "portrait": "right",
    "weapons": [
      {
        "id": "delta-grenade",
        "name": "Twin-Barreled Grenade Launcher",
        "timeline": 2,
        "range": 3,
        "strength": 3,
        "critical": "slow"
      },
      {
        "id": "delta-beam-rifle",
        "name": "Beam Rifle",
        "timeline": 4,
        "range": 5,
        "strength": 6,
        "effect": "speedStrength",
        "critical": "gainSpeed"
      }
    ],
    "londoBell": true,
    "response": {
      "id": "blitzing-slash",
      "name": "Blitzing Slash",
      "energy": 1,
      "text": "À la fin du déplacement, inflige 1 Dégât à chaque ennemi longé au contact pendant le déplacement",
      "textEn": "Quand cette Unité termine son déplacement : elle inflige 1 Dégât à chaque ennemi qu’elle a longé au contact."
    },
    "ongoing": {
      "id": "jet-through",
      "name": "Jet Through",
      "energy": 0,
      "text": "Avec au moins 1 Amélioration Vitesse, gagne Hover",
      "textEn": "Tant que cette Unité a au moins 1 Amélioration Vitesse, elle a Hover."
    }
  },
  {
    "id": "torohachi",
    "massProduced": true,
    "traits": ["trait-ef"],
    "team": "unicorn",
    "name": "Torohachi",
    "model": "TOLRO-800",
    "role": "Petite Mobile Suit",
    "hp": 8,
    "vp": 5,
    "tl": 1,
    "card": "assets/cards/units/ex01/unit-torohachi-en.webp",
    "icon": "assets/icons/icon-torohachi.webp",
    "portrait": "right",
    "weapons": [
      {
        "id": "armored-frame",
        "name": "Armored Frame",
        "timeline": 2,
        "range": 1,
        "strength": 3,
        "critical": "shieldUpgradeDamage"
      }
    ],
    "command": {
      "id": "rescue-maneuver",
      "name": "Rescue Maneuver",
      "energy": 1,
      "text": "Secourez une Garnison alliée à Portée 3",
      "textEn": "Secourez une Garnison alliée à Portée 3."
    },
    "command2": {
      "id": "material-transfer",
      "name": "Material Transfer",
      "energy": 0,
      "text": "Redistribuez les Améliorations entre Torohachi et une autre Unité alliée à Portée 3",
      "textEn": "Redistribuez les Améliorations entre cette Unité et une autre Unité alliée à Portée 3."
    },
    "response": {
      "id": "supply",
      "name": "Supply",
      "energy": 0,
      "text": "Après un Secours de Garnison, gagne 1 Amélioration Bouclier",
      "textEn": "Après que cette Unité a secouru une Garnison : gagnez 1 Amélioration Bouclier."
    }
  }
]);
  tactics.push(...[
  {
    "id": "psycho-frame-overload",
    "team": "unicorn",
    "name": "Psycho-Frame Overload",
    "timing": "COMMAND",
    "card": "assets/cards/tactics/ex01/tactic-psycho-frame-overload-en.webp",
    "text": "Unicorn inflige à 1 ennemi à Portée 2 autant de Dégâts que son nombre d’Améliorations",
    "textEn": "Unicorn Gundam inflige à un ennemi à Portée 2 autant de Dégâts que le nombre d’Améliorations qu’il porte.",
    "unitOnly": "unicorn-gundam"
  },
  {
    "id": "critical-rescue",
    "team": "unicorn",
    "name": "Critical Rescue",
    "timing": "COMMAND",
    "card": "assets/cards/tactics/ex01/tactic-critical-rescue-en.webp",
    "text": "Torohachi se déplace de 5 cases, puis secourt toutes les Garnisons alliées longées au contact pendant le déplacement",
    "textEn": "Torohachi se déplace de 5 cases. Quand il termine son déplacement, il secourt chaque Garnison alliée qu’il a longée au contact.",
    "unitOnly": "torohachi"
  },
  {
    "id": "swift-appropriation",
    "team": "unicorn",
    "name": "Swift Appropriation",
    "timing": "COMMAND",
    "card": "assets/cards/tactics/ex01/tactic-swift-appropriation-en.webp",
    "text": "Delta Plus prend 1 Énergie et 1 Amélioration à une Unité à Portée 3",
    "textEn": "Delta Plus prend 1 Énergie et 1 Amélioration à une Unité à Portée 3.",
    "unitOnly": "delta-plus"
  },
  {
    "id": "full-system-burn",
    "team": "unicorn",
    "name": "Full System Burn",
    "timing": "COMMAND",
    "card": "assets/cards/tactics/ex01/tactic-full-system-burn-en.webp",
    "text": "L’Unité Londo Bell active gagne Vitesse +3 et Hover pour cette Activation",
    "textEn": "Votre Unité Londo Bell active gagne Vitesse +3 et Hover pour cette Activation."
  },
  {
    "id": "on-site-integration",
    "team": "unicorn",
    "name": "On-Site Integration",
    "timing": "COMMAND",
    "card": "assets/cards/tactics/ex01/tactic-on-site-integration-en.webp",
    "text": "L’Unité active gagne 1 Amélioration au choix",
    "textEn": "Votre Unité active gagne 1 Amélioration de votre choix."
  },
  {
    "id": "salvage-systems",
    "team": "unicorn",
    "name": "Salvage Systems",
    "timing": "COMMAND",
    "card": "assets/cards/tactics/ex01/tactic-salvage-systems-en.webp",
    "text": "L’Unité active répare 3 Dégâts ; si ses points de vie sont au maximum, elle gagne 1 Énergie",
    "textEn": "Votre Unité active répare 3 Dégâts. Ensuite, si ses points de vie sont au maximum, elle gagne 1 Énergie."
  },
  {
    "id": "special-ops",
    "team": "unicorn",
    "name": "Special OPs",
    "timing": "COMMAND",
    "card": "assets/cards/tactics/ex01/tactic-special-ops-en.webp",
    "text": "Choisissez jusqu’à 3 Unités Londo Bell sur le terrain ; chacune gagne 1 Amélioration, de types différents",
    "textEn": "Jusqu’à trois de vos Unités Londo Bell sur le champ de bataille gagnent chacune 1 Amélioration différente de votre choix."
  },
  {
    "id": "target-reacquisition",
    "team": "unicorn",
    "name": "Target Reacquisition",
    "timing": "RESPONSE",
    "card": "assets/cards/tactics/ex01/tactic-target-reacquisition-en.webp",
    "text": "Relancez autant de Ratés que vous voulez ; si vous en relancez au moins 3, piochez 1 carte",
    "textEn": "Relancez autant de Ratés que vous le souhaitez. Si vous relancez au moins 3 Ratés, piochez 1 carte.",
    "trigger": "Après le jet d’attaque"
  },
  {
    "id": "grunts-guard",
    "team": "unicorn",
    "name": "Grunt’s Guard",
    "timing": "RESPONSE",
    "card": "assets/cards/tactics/ex01/tactic-grunts-guard-en.webp",
    "text": "1 défenseur subit Dégâts -4 lors de cette attaque s’il vaut moins de PV que l’attaquant",
    "textEn": "Un défenseur subit Dégâts -4 lors de cette attaque s’il rapporte moins de PV que l’attaquant.",
    "trigger": "Après le jet d’attaque"
  }
]);
  const featureCoordinates = {
    bases: [{ q: 7, r: 0, team: "zeon" }, { q: 7, r: 12, team: "fed" }],
    garrisons: {
      zeon: [[0,3],[13,3],[8,5],[3,6],[2,9],[11,9],[8,10]],
      fed: [[3,3],[6,3],[12,4],[11,6],[6,8],[1,10],[14,10]]
    },
    objectives: [[8,8],[6,5],[1,6],[13,6]],
    energy: [[12,5],[2,8]],
    upgrades: [[1,2],[11,2],[4,4],[7,6],[0,7],[14,6],[10,9],[3,10],[13,10]]
  };

  // Registered against the unobstructed Sleeping Leviathan terrain reference.
  // The terrain is rotationally symmetric around the center hex (7,6): dark crown = level 2, light mesas/ring = level 1.
  const elevation2 = [[7,5],[6,6],[7,6],[8,6],[6,7],[7,7],[8,7]];
  const elevation1 = [
    [1,2],[11,2],
    [1,3],[3,3],[4,3],[6,3],[10,3],
    [7,4],[12,4],
    [5,5],[6,5],[8,5],[9,5],[12,5],
    [3,6],[4,6],[5,6],[9,6],[10,6],[11,6],
    [4,7],[5,7],[9,7],[10,7],
    [2,8],[6,8],[7,8],[8,8],
    [2,9],[11,9],[13,9],
    [3,10],[4,10],[8,10],[10,10],[13,10]
  ];

  // Figurines : appliqué ici, une fois toutes les Unités ajoutées (EX-01 et EX-02 sont ajoutées plus haut par units.push).
  for (const unit of units) {
    if (figureCards[unit.id]) unit.figure = `assets/figures/${figureCards[unit.id]}.webp`;
    if (unit.headForm) unit.headForm.figure = "assets/figures/dx01-u09a.webp";
  }

  // Scenario data is intentionally separated from the renderer so new maps can be
  // added without duplicating combat logic. Sleeping Leviathan remains the default.
  const sleepingLeviathan = {
    id: "sleeping-leviathan", name: "Sleeping Leviathan", cols: 15, rows: 13,
    featureCoordinates, objectiveValues: [5,5,8,8], elevation1, elevation2, water: []
  };

  // Azure Fang reconstructed against the official board reference supplied for Beta14.
  // The printed board has 14 cells in even columns and 13 in odd columns; the seven
  // bottom odd-column coordinates are outside the physical board. Water is level 0
  // terrain, while every pink-marked/dark-green hill hex in the reference is level 1.
  const azureFangFeatures = {
    bases: [{ q: 14, r: 0, team: "zeon" }, { q: 0, r: 13, team: "fed" }],
    garrisons: {
      zeon: [[7,0],[0,5],[2,6],[7,5],[12,5],[3,10],[12,10],[9,12]],
      fed: [[5,0],[2,3],[11,2],[2,8],[7,7],[12,7],[14,8],[7,12]]
    },
    objectives: [[4,4],[8,5],[6,8],[10,9]],
    energy: [[2,7],[12,6]],
    upgrades: [[2,1],[7,2],[14,4],[5,5],[7,6],[9,7],[0,9],[7,10],[12,12]]
  };
  const azureFangWater = [
    [3,5],[3,6],[3,7],[3,8],
    [4,6],[4,7],[4,8],[4,9],
    [5,6],[5,7],[5,8],[5,9],
    [6,3],[6,4],[6,5],[6,6],[6,7],[6,8],[6,9],[6,10],
    [7,3],[7,4],[7,8],[7,9],
    [8,3],[8,4],[8,5],[8,6],[8,7],[8,8],[8,9],[8,10],
    [9,3],[9,4],[9,5],[9,6],
    [10,4],[10,5],[10,6],[10,7],
    [11,4],[11,5],[11,6],[11,7]
  ];
  const azureFangElevation1 = [
    [0,5],[0,6],[0,8],[0,9],[0,13],
    [2,1],[2,6],[2,7],[2,10],
    [3,4],[3,9],[3,10],
    [4,4],[4,10],
    [5,0],[5,3],
    [6,0],[6,1],
    [7,0],[7,2],[7,10],[7,12],
    [8,12],[8,13],
    [9,9],[9,12],
    [10,3],[10,9],
    [11,2],[11,3],[11,8],
    [12,3],[12,6],[12,7],[12,12],
    [14,0],[14,4],[14,5],[14,7],[14,8]
  ];
  const azureFangInvalidCells = [[1,13],[3,13],[5,13],[7,13],[9,13],[11,13],[13,13]];
  const azureFang = {
    id: "azure-fang", name: "Azure Fang", cols: 15, rows: 14, invalidCells: azureFangInvalidCells,
    featureCoordinates: azureFangFeatures, elevation1: azureFangElevation1, elevation2: [], water: azureFangWater
  };

  // Operation Lockdown (Deluxe Set 01, scénario 03) — retranscrit depuis la fiche officielle.
  // Même plateau 15 colonnes (14 cases en colonnes paires, 13 en impaires). Règles standard :
  // Objectif 1 (centre-ville) = 8 PV, Objectifs 2–4 (périphérie) = 5 PV.
  // Niveaux relevés par luminosité des cases : immeubles gris = niveau 1, tours noires = niveau 2.
  // `impassable` : terrain infranchissable (livret p.38) : traversable avec Hover seulement, arrêt interdit,
  // ne bloque pas la ligne de vue.
  const lockdownFeatures = {
    bases: [{ q: 7, r: 0, team: "zeon" }, { q: 7, r: 12, team: "fed" }],
    garrisons: {
      zeon: [[2,2],[12,2],[3,5],[12,6],[0,9],[8,9],[11,9]],
      fed: [[11,3],[0,4],[8,4],[3,7],[12,7],[2,11],[12,11]]
    },
    objectives: [[7,6],[1,2],[1,10],[11,6]],
    energy: [[1,6],[13,6]],
    upgrades: [[0,2],[11,2],[4,4],[9,5],[3,6],[9,7],[4,9],[11,10],[0,11]]
  };
  const lockdownImpassable = [[7,3],[5,4],[6,5],[5,6],[8,6],[8,7],[5,8],[6,8],[7,9]];
  const lockdownElevation1 = [
    [0,1],[1,1],[3,1],
    [0,2],[1,2],[2,2],[11,2],[12,2],
    [0,3],[1,3],[2,3],[11,3],[12,3],
    [2,4],[3,4],
    [9,5],
    [1,6],[2,6],[11,6],[12,6],[13,6],
    [2,7],[9,7],[12,7],
    [3,8],
    [1,9],[2,9],[11,9],
    [0,10],[1,10],[2,10],[11,10],[12,10],
    [0,11],[1,11],[2,11],[3,11],[12,11],
    [0,12]
  ];
  const lockdownElevation2 = [[3,2],[3,3],[11,5],[11,7],[3,9],[3,10]];
  const operationLockdown = {
    id: "operation-lockdown", name: "Operation Lockdown", cols: 15, rows: 14, invalidCells: azureFangInvalidCells,
    featureCoordinates: lockdownFeatures, objectiveValues: [8,5,5,5],
    elevation1: lockdownElevation1, elevation2: lockdownElevation2, water: [], impassable: lockdownImpassable
  };

  // Operation Gravedigger (Deluxe Set 01, scénario 04) — retranscrit depuis la fiche officielle et
  // validé par la symétrie centrale du plateau. Objectif 1 (centre, dans les Minovsky Particles) = 5 PV,
  // Objectifs 2 et 3 (bords) = 8 PV. 8 Améliorations, 6 terrains infranchissables, 2 points d'interaction.
  // Les cases bleu vif de la fiche (épaves) sont traitées comme du terrain de niveau 1.
  const gravediggerFeatures = {
    bases: [{ q: 7, r: 0, team: "zeon" }, { q: 7, r: 12, team: "fed" }],
    garrisons: {
      zeon: [[12,0],[4,2],[5,5],[1,7],[11,7],[2,10],[11,12]],
      fed: [[3,0],[12,3],[3,5],[13,5],[9,7],[10,11],[2,13]]
    },
    objectives: [[7,6],[0,6],[14,7]],
    energy: [[2,6],[12,7]],
    upgrades: [[11,0],[0,4],[8,4],[14,5],[0,8],[6,9],[14,9],[3,12]],
    interactionPoints: [[3,2],[11,10]]
  };
  const gravediggerImpassable = [[5,3],[7,3],[8,3],[7,9],[9,9],[6,10]];
  const gravediggerMinovsky = [
    [3,1],[2,2],[3,2],[2,3],[3,3],[4,3],
    [9,3],[7,4],[8,4],[9,4],[5,5],[6,5],[7,5],[8,5],[9,5],
    [5,6],[6,6],[7,6],[8,6],[9,6],[5,7],[6,7],[7,7],[8,7],[9,7],
    [5,8],[6,8],[7,8],[8,8],[5,9],[6,9],
    [11,9],[10,10],[11,10],[12,10],[11,11],[12,11]
  ];
  const gravediggerElevation1 = [
    [11,0],[11,3],
    [0,4],[1,4],[0,5],[1,5],[2,5],[0,6],[1,6],[2,6],[0,7],[2,7],
    [12,6],[13,6],[14,6],[12,7],[13,7],[14,7],[12,8],[13,8],[14,8],[14,9],
    [3,9],[3,12]
  ];
  const operationGravedigger = {
    id: "operation-gravedigger", name: "Operation Gravedigger", cols: 15, rows: 14, invalidCells: azureFangInvalidCells,
    featureCoordinates: gravediggerFeatures, objectiveValues: [5,8,8],
    elevation1: gravediggerElevation1, elevation2: [], water: [], impassable: gravediggerImpassable, minovsky: gravediggerMinovsky
  };

  // Operation Ghost Colony (Deluxe Set 01, scénario 02, 5 contre 5) — retranscrit case par case depuis la fiche
  // officielle et validé par la symétrie centrale du plateau (chaque élément a son pendant de l'autre camp).
  // Grand plateau 19 colonnes (18 cases en colonnes paires, 17 en impaires). Vaisseaux à la place des Bases :
  // Musaï (rouge) en haut, White Base (bleu) en bas ; cases données de l'avant vers l'arrière.
  // La fiche marque 5 cases autour de la White Base ; la règle des vaisseaux (p.41-42) n'en connaît que 3
  // (avant, milieu, arrière) : on garde les 3 cases alignées.
  // Silos 1 et 2 (près du centre) = 5 PV, silos 3 et 4 (bords) = 8 PV. Deux tours de commandement (points
  // d'interaction) : Force +1 aux attaques de toutes les Unités d'un camp par tour occupée par l'une d'elles.
  // Niveaux : cases brun foncé = niveau 1, colonne noire du centre = niveau 2.
  const ghostColonyInvalid = [[1,17],[3,17],[5,17],[7,17],[9,17],[11,17],[13,17],[15,17],[17,17]];
  const ghostColonyFeatures = {
    bases: [],
    carriers: [
      { team: "zeon", cells: [[8,2],[8,1],[8,0]] },
      { team: "fed", cells: [[10,15],[10,16],[10,17]] }
    ],
    garrisons: {
      fed: [[4,3],[0,4],[10,3],[12,5],[2,6],[9,6],[3,9],[12,13],[3,14],[18,10]],
      zeon: [[15,2],[6,4],[0,7],[15,7],[9,10],[16,11],[6,12],[18,13],[8,14],[14,14]]
    },
    objectives: [[7,9],[11,7],[0,9],[18,8]],
    energy: [[3,10],[15,6]],
    upgrades: [[9,5],[3,6],[16,4],[5,8],[9,8],[13,8],[15,10],[9,11],[2,13]],
    commandTowers: [[8,7],[10,10]]
  };
  const ghostColonyElevation1 = [
    [5,3],[13,13],[15,3],[3,13],[16,3],[2,14],[13,4],[5,12],[15,4],[3,12],[1,5],[17,11],
    [7,7],[11,9],[10,7],[8,10],[8,8],[10,9],[10,8],[8,9],
    [0,8],[18,9],[0,10],[18,7],[0,11],[18,6],
    [4,3],[14,14],[6,4],[12,13],[10,3],[8,14],[12,5],[6,12],[2,6],[16,11],[3,9],[15,7],[0,7],[18,10],
    [9,5],[9,11],[3,6],[15,10],[16,4],[2,13],[3,10],[15,6],[8,7],[10,10]
  ];
  const ghostColonyElevation2 = [[9,7],[9,8],[9,9]];
  const operationGhostColony = {
    id: "operation-ghost-colony", name: "Operation Ghost Colony", cols: 19, rows: 18, invalidCells: ghostColonyInvalid,
    squadSize: 5, carriers: true,
    featureCoordinates: ghostColonyFeatures, objectiveValues: [5,5,8,8],
    elevation1: ghostColonyElevation1, elevation2: ghostColonyElevation2, water: []
  };

  // Operation Star One (Deluxe Set 01, scénario d'épisode, 5 contre 5) — retranscrit case par case depuis la fiche
  // officielle (même grand plateau 19 × 18 que Ghost Colony). Plateau historique, non symétrique.
  // Forteresse d'A Baoa Qu : cases au contour doré = niveau 1 ; le sommet autour de l'Objectif 4 (cases au contour
  // blanc enclavées dans la forteresse) = niveau 2 (lecture de la fiche : elle ne chiffre pas les niveaux).
  // Contours turquoise = Minovsky Particles. Objectifs 1-3 (bas de la forteresse) = 5 PV, 4 (sommet) = 8 PV,
  // 5 = point d'observation, 5 PV (Sprint +1 pour le camp qui le contrôle). Poste de commandement de Kycilia en 9,7.
  // Vaisseaux : Musaï (rouge) en bas à gauche, White Base (bleu) en bas à droite (3 cases alignées sur les 5 marquées).
  const starOneFeatures = {
    bases: [],
    carriers: [
      { team: "zeon", cells: [[2,16],[1,16],[0,17]] },
      { team: "fed", cells: [[16,15],[17,15],[18,16]] }
    ],
    garrisons: {
      fed: [[8,6],[11,4],[10,6],[2,8],[2,11],[8,11],[14,9],[18,7],[16,11],[7,15]],
      zeon: [[3,5],[7,4],[3,7],[8,8],[10,8],[10,11],[13,11],[4,13],[11,15],[17,7]]
    },
    objectives: [[9,13],[6,9],[12,9],[9,4],[17,5]],
    energy: [[9,3],[9,9],[7,16],[11,16]],
    upgrades: [[5,5],[7,7],[11,7],[13,5],[7,10],[11,10],[0,11],[18,10],[9,15]],
    kyciliaPost: [9,7]
  };
  const starOneElevation1 = [
    [9,2],[8,3],[7,3],[10,3],[11,3],[6,4],[5,4],[12,4],[13,4],[6,5],[7,5],[11,5],[12,5],[6,6],[7,6],[11,6],[12,6],
    [8,7],[10,7],[7,8],[11,8],[7,9],[11,9],[8,10],[10,10],[9,10],[9,11],[9,12],
    [5,5],[7,4],[11,4],[8,6],[10,6],[9,7],[8,8],[10,8],[6,9],[12,9],[8,11],[10,11],[9,13]
  ];
  const starOneElevation2 = [[8,4],[8,5],[9,3],[9,4],[9,5],[10,4],[10,5],[9,6]];
  const operationStarOne = {
    id: "operation-star-one", name: "Operation Star One", cols: 19, rows: 18, invalidCells: ghostColonyInvalid,
    squadSize: 5, carriers: true, starOne: true,
    featureCoordinates: starOneFeatures, objectiveValues: [5,5,5,8,5], fortressObjectives: [1,2,3,4], vantagePoint: 5,
    elevation1: starOneElevation1, elevation2: starOneElevation2, water: [],
    impassable: [[2,7],[3,11],[4,12],[12,12],[17,8],[8,15],[9,16],[10,16]],
    minovsky: [[9,0],[7,1],[8,1],[9,1],[10,1],[11,1],[5,2],[6,2],[7,2],[8,2],[10,2],[11,2],[12,2],[13,2],[3,3],[4,3],[5,3],[6,3],[12,3],[13,3],[14,3],[15,3],[2,4],[3,4],[4,4],[14,4],[15,4],[16,4],[2,5],[3,5],[4,5],[13,5],[14,5],[15,5],[16,5],[2,6],[3,6],[4,6],[5,6],[13,6],[14,6],[15,6],[16,6],[3,7],[4,7],[5,7],[6,7],[7,7],[11,7],[12,7],[13,7],[14,7],[15,7],[16,7],[2,8],[3,8],[4,8],[5,8],[6,8],[9,8],[12,8],[13,8],[14,8],[15,8],[16,8],[3,9],[4,9],[5,9],[8,9],[9,9],[10,9],[13,9],[14,9],[15,9],[3,10],[4,10],[5,10],[6,10],[7,10],[11,10],[12,10],[13,10],[14,10],[15,10],[4,11],[5,11],[6,11],[7,11],[11,11],[12,11],[13,11],[14,11],[5,12],[6,12],[7,12],[8,12],[10,12],[11,12],[13,12],[14,12],[5,13],[6,13],[7,13],[8,13],[10,13],[11,13],[12,13],[13,13],[5,14],[6,14],[7,14],[8,14],[9,14],[10,14],[11,14],[12,14],[13,14],[6,15],[7,15],[9,15],[10,15],[11,15],[12,15],[8,16]],
    // Cartes Tactique propres au scénario : obligatoires dans le paquet (3 par camp) ; les 6 autres au choix.
    scenarioTactics: { fed: ["hyperspeed","amuros-guidance","n-field-assault"], zeon: ["casvals-vengeance","kycilias-final-stand","n-field-defense"] }
  };

  const maps = {
    "sleeping-leviathan": sleepingLeviathan,
    "azure-fang": azureFang,
    "operation-lockdown": operationLockdown,
    "operation-gravedigger": operationGravedigger,
    "operation-ghost-colony": operationGhostColony,
    "operation-star-one": operationStarOne
  };

  const data = {
    teams: {
      // Set de démonstration (cartes DM01) : jouable à part, jamais mélangé au jeu officiel.
      fed: { name: "Fédération Terrienne", short: "E.F.S.F.", color: "#36b7ff", phaseTwoTacticDraw: 3, demo: true },
      zeon: { name: "Principauté de Zeon", short: "ZEON", color: "#ff405a", phaseTwoTacticDraw: 3, demo: true },
      "white-devil": { name: "White Devil", short: "WHITE DEVIL", color: "#36b7ff", phaseTwoTacticDraw: 3 },
      rival: { name: "The Rival", short: "THE RIVAL", color: "#ff405a", phaseTwoTacticDraw: 3 },
      secret: { unofficial: true, name: "Secret", short: "SECRET", color: "#36b7ff", phaseTwoTacticDraw: 0 },
      gqx: { unofficial: true, name: "GQX", short: "GQX", color: "#bdf7ff", phaseTwoTacticDraw: 0 },
      witch: { name: "The Witch from Mercury", short: "WITCH", color: "#82dfcf", phaseTwoTacticDraw: 3 },
      unicorn: { name: "Unicorn Gundam", short: "UNICORN", color: "#e8bd75", phaseTwoTacticDraw: 3 },
      // Équipes libres (livret p.39) : une par camp, composées avant la partie (voir customSquads).
      // Équipes « réservoir » : Unités jouables uniquement via l'équipe libre (pas de trio prédéfini).
      "dx01-fed": { name: "Deluxe Set 01 · Fédération", short: "DX01 FED", color: "#36b7ff", phaseTwoTacticDraw: 3, builderOnly: true },
      "pa01-fed": { name: "Paint Pack 01 · Fédération", short: "PA01 FED", color: "#36b7ff", phaseTwoTacticDraw: 3, builderOnly: true },
      "dx01-zeon": { name: "Deluxe Set 01 · Zeon", short: "DX01 ZEON", color: "#ff405a", phaseTwoTacticDraw: 3, builderOnly: true },
      "trait-ef": { name: "Earth Federation", short: "E.F.", color: "#36b7ff", phaseTwoTacticDraw: 3, builderOnly: true },
      "trait-zeon": { name: "Zeon", short: "ZEON", color: "#ff405a", phaseTwoTacticDraw: 3, builderOnly: true },
      "custom-fed": { name: "Équipe libre 1", short: "LIBRE 1", color: "#36b7ff", phaseTwoTacticDraw: 3, custom: true },
      "custom-zeon": { name: "Équipe libre 2", short: "LIBRE 2", color: "#ff405a", phaseTwoTacticDraw: 3, custom: true },
      // Équipes issues du draft : à part, pour ne pas écraser les équipes libres dont le draft est parti.
      "draft-fed": { name: "Draft · Joueur 1", short: "DRAFT 1", color: "#36b7ff", phaseTwoTacticDraw: 3, custom: true },
      "draft-zeon": { name: "Draft · Joueur 2", short: "DRAFT 2", color: "#ff405a", phaseTwoTacticDraw: 3, custom: true },
      // Défi du jour : équipes tirées au sort à partir de la date (les mêmes pour tout le monde ce jour-là).
      "daily-fed": { name: "Défi du jour", short: "DÉFI", color: "#36b7ff", phaseTwoTacticDraw: 3, custom: true },
      "daily-zeon": { name: "Adversaire du jour", short: "ADV. DU JOUR", color: "#ff405a", phaseTwoTacticDraw: 3, custom: true },
      // Tournoi Challenger Cup : les 3 Unités et 9 cartes choisies dans le réservoir de chaque joueur.
      "cc-fed": { name: "Challenger Cup · Joueur 1", short: "CUP J1", color: "#36b7ff", phaseTwoTacticDraw: 3, custom: true },
      "cc-zeon": { name: "Challenger Cup · Joueur 2", short: "CUP J2", color: "#ff405a", phaseTwoTacticDraw: 3, custom: true }
    },
    // Unités choisies pour chaque équipe libre : { "custom-fed": [ids], "custom-zeon": [ids] }.
    customSquads: {},
    // Construction du paquet (livret p.39-40) : une carte Signature exige son Unité dans l'équipe ;
    // une carte à trait exige au moins une Unité de l'équipe d'origine correspondante (`team` de la carte).
    // Les cartes absentes de cette table et dont le `team` est "st01-common" n'ont aucune condition.
    // EX-01 : cartes au trait Londo Bell (livret p.39 : il faut au moins une Unité portant ce trait).
    tacticLondoBell: ["full-system-burn", "on-site-integration", "salvage-systems", "special-ops", "target-reacquisition"],
    tacticSignatures: {
      "epic-shot": "hero-gundam", "sacrificial-overload": "wing-zero-ew", "iron-blooded-tenacity": "barbatos-lupus-rex",
      "war-edge": "gundam-epyon", "claiming-vengeance": "gundam-vidar",
      "crimson-execution": ["chars-zaku", "red-comet-zaku"],
      "dominion-of-zeong": "zeong", "hyperspeed": "dx-gundam", "casvals-vengeance": "zeong",
      "all-in": "pa-guncannon", "bulwark-siege": "pa-guntank", "dig-in": "dx-guntank", "veteran-swing": "zaku-i", "minefield-cascade": "zaku-minelayer", "cowardly-reflex": "dx-guncannon", "protective-shot": "pa-gundam", "last-shooting": "dx-gundam", "three-pronged-assault": "rick-dom", "bold-stand": "gm", "ball-reinforcements": "ball", "oggo-reinforcements": "oggo",
      "psycho-frame-overload": "unicorn-gundam", "critical-rescue": "torohachi", "swift-appropriation": "delta-plus",
      "bit-assault": "aerial", "cold-silence": "pharact", "isvara-assault": "darilbalde"
    },
    tacticNoRequirement: ["grunts-guard", "interception"],
    factionOrder: ["fed", "zeon", "white-devil", "rival", "secret", "gqx", "witch", "unicorn"],
    // Ordre d'affichage dans l'écran de composition d'équipe libre.
    // Seules les boîtes officielles y figurent : ni le set de démonstration (fed / zeon), ni les équipes
    // maison de l'auteur (secret / gqx), qui se jouent à part.
    builderOrder: ["dx01-fed", "pa01-fed", "dx01-zeon", "white-devil", "rival", "witch", "unicorn"],
    // Each ST-01 side samples independently from this pool, then shuffles with its three base cards.
    st01CommonPool: ["armor-shatter","field-engineers","heros-might","thrust-boosters","breaking-blow","quick-block","armor-upgrade","ghost-step","renewed-power","limiter-release","neutralize","strikethrough"],
    st01CommonDraw: 6,
    tacticDecks: {
      fed: ["built-to-last","entrenched-position","forward-artillery","last-shot-counts","return-fire","rookies-momentum","lock-down","shield-recovery","federation-shield"],
      zeon: ["rescued-extraction","logistics-relay","exploited-chaos","shattered-formation","drive-them-back","iron-grip","sudden-pressure","breaking-line","crimson-execution"],
      "white-devil": ["epic-shot","sacrificial-overload","iron-blooded-tenacity"],
      rival: ["crimson-execution","war-edge","claiming-vengeance"],
      secret: ["berserk","god-drill","jet-scrander"],
      gqx: ["gundam-go","kira-kira","another-timeline"],
      witch: ["bit-assault", "cold-silence", "isvara-assault", "dismantle", "drone-assault", "interference-pattern", "bit-shield", "linked-strike", "interception"],
      unicorn: ["psycho-frame-overload", "critical-rescue", "swift-appropriation", "full-system-burn", "on-site-integration", "salvage-systems", "special-ops", "target-reacquisition", "grunts-guard"]
    },
    rules: {
      advance: { distance: 3, timeline: 0 },
      dash: { distance: 2, timeline: 2 },
      rescue: { timeline: 2, vp: 2 },
      movement: { garrisonsBlock: true },
      garrison: { defeatVp: 2 },
      objective: { phaseVp: 5 }
    },
    units,
    tactics,
    rwsTypes,
    maps,
    map: sleepingLeviathan,
    mysteryPool: ["shield","shield","shield","shield","shield","speed","speed","speed","speed","speed","strength","strength","strength","strength","strength"]
  };

  root.GA_DATA = data;
  if (typeof module !== "undefined" && module.exports) module.exports = data;
})(typeof window !== "undefined" ? window : globalThis);
