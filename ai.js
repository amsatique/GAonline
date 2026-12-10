(function (root) {
  "use strict";

  const keyOf = (engine, item) => engine.key(item.q, item.r);
  const sumUpgrades = unit => Object.values(unit.upgrades || {}).reduce((sum, value) => sum + value, 0);
  const hardMode = state => state?.aiMode === "hard";
  // Comportements propres au niveau Difficile, regroupés pour pouvoir les mesurer un par un (state.hardOff, parties automatiques).
  // Banc d'essai (parties automatiques, ?aiTweak=a,b) : si une liste est donnée, la Difficile = la Normale + exactement ces réglages.
  // La Difficile par défaut = la Normale + « tempo » (attaques jugées plus sévèrement sur leur coût en Chronologie)
  // + « legacy » : trois comportements historiques de game.js (aiTakePrimary, aiAdvance) — pas de Sprint de capture
  // d'Objectif hors ravitaillement, pression sur les Objectifs à partir de la Manche 8, prudence de Delta Plus quand il
  // porte un Objectif. La mesure ci-dessous a été faite avec ces deux réglages.
  // Mesuré le 2026-12-06 : 56,7 % de victoires contre la Normale sur 240 parties (IC 95 % 50–63 %), alors que les
  // quatre anciens groupes (primary, cards, target, position) faisaient 44 %. Ils restent disponibles pour les
  // essais, comme « lookahead », « obj », « rescue » et « dumb » (étalonnage : 1 victoire sur 80).
  const HARD_DEFAULT = ["tempo", "legacy"];
  const hardOn = (state, feature) => hardMode(state) && (state.aiTweaks?.length ? state.aiTweaks.includes(feature) : HARD_DEFAULT.includes(feature) && !(state.hardOff || []).includes(feature));

  // HARD only: use public board information, never the opponent's hand or future dice.
  function strategicContext(state, team, engine) {
    const opponent=team==="fed"?"zeon":"fed";
    const projected={fed:state.vp?.fed||0,zeon:state.vp?.zeon||0};
    for(const o of state.objectives||[]){
      if(o.owner&&(!engine.supplyScenario(state)||o.carrierId))projected[o.owner]+=engine.objectiveVp(o);
    }
    const margin=projected[team]-projected[opponent];
    const phase=state.phase||1, round=state.round||1;
    const remaining=Math.max(0,10-round);
    const urgency=Math.max(0,1-remaining/9)*(phase===2?1:0.75);
    const posture=margin>=5?"defend":margin<=-5?"attack":"balanced";
    const allies=state.units.filter(u=>u.team===team&&u.zone==="board");
    const enemies=state.units.filter(u=>u.team!==team&&u.zone==="board");
    const carriers=allies.filter(u=>engine.carriedObjective(state,u));
    const enemyCarriers=enemies.filter(u=>engine.carriedObjective(state,u));
    // A common target chosen from visible HP, value and allied proximity;
    // everyone uses the same target unless a different attack is substantially better.
    const focus=enemies.map(e=>{
      const distances=allies.map(a=>engine.distance(a,e));
      const nearest=Math.min(99,...distances);
      const nearby=distances.filter(d=>d<=4).length;
      const fraction=1-e.hp/Math.max(1,e.maxHp||e.hp);
      const carrier=engine.carriedObjective(state,e);
      const threatens=carriers.some(c=>engine.distance(c,e)<=4);
      const value=fraction*40+Math.max(0,10-e.hp)*3+(e.vp||0)*2+nearby*9-nearest*4+(carrier?(posture==="attack"?48:22)+urgency*20:0)+(threatens&&posture==="defend"?24:0);
      return {unit:e,value};
    }).sort((a,b)=>b.value-a.value||String(a.unit.id).localeCompare(String(b.unit.id)))[0]?.unit||null;
    return {projected,margin,posture,urgency,remaining,phase,allies,enemies,carriers,enemyCarriers,focus};
  }

  function weaponReach(weapon){return Number.isFinite(weapon.range)?weapon.range:weapon.aoe?3:0;}
  function exposureAt(state, unit, engine, strategy) {
    // Threat envelope, not a claim that an enemy can certainly reach every hex.
    const phaseEnd=strategy.phase*10;
    let risk=0;
    for(const enemy of strategy.enemies){
      if(Number.isFinite(enemy.nextAt)&&enemy.nextAt>phaseEnd&&strategy.phase===2)continue;
      const d=engine.distance(enemy,unit);
      const range=Math.max(0,...enemy.weapons.map(weaponReach));
      const strength=Math.max(1,...enemy.weapons.map(w=>w.strength||0))+(enemy.upgrades?.strength||0);
      const direct=enemy.weapons.some(w=>d<=weaponReach(w)&&(w.ignoreLos||(w.aoe?engine.hasTwinBusterLine(state,enemy,unit):engine.hasLineOfSight(state,enemy,unit))));
      const approach=Math.max(0,range+3+(enemy.upgrades?.speed||0)-d);
      risk+=(direct?9+strength*1.5:0)+Math.min(5,approach)*2;
    }
    return risk;
  }

  function escortAssignment(state,unit,engine,strategy){
    if(strategy.posture!=="defend"||engine.carriedObjective(state,unit))return null;
    // Assign at most one escort to each threatened carrier, rather than clumping the team.
    const available=strategy.allies.filter(a=>!engine.carriedObjective(state,a));
    const threatened=strategy.carriers.map(c=>({carrier:c,enemy:strategy.enemies.slice().sort((a,b)=>engine.distance(c,a)-engine.distance(c,b))[0]})).filter(x=>x.enemy&&engine.distance(x.carrier,x.enemy)<=6).sort((a,b)=>engine.distance(a.carrier,a.enemy)-engine.distance(b.carrier,b.enemy));
    for(const pair of threatened){
      available.sort((a,b)=>engine.distance(a,pair.carrier)-engine.distance(b,pair.carrier)||String(a.id).localeCompare(String(b.id)));
      const escort=available.shift();
      if(escort?.id===unit.id)return pair;
    }
    return null;
  }

  function hardPositionAdjustment(state,unit,probe,engine,strategy){
    const carrying=!!engine.carriedObjective(state,unit);
    const capturing=engine.supplyScenario(state)&&!carrying&&state.objectives.some(o=>!o.carrierId&&o.q===probe.q&&o.r===probe.r);
    const vulnerable=unit.hp<=unit.maxHp*.4;
    const risk=exposureAt(state,probe,engine,strategy);
    const protection=strategy.posture==="defend"?(carrying||capturing?2.7: vulnerable?1.9:1.15):strategy.posture==="attack"?(carrying?1.35:vulnerable?.85:.35):(carrying?1.8:vulnerable?1.1:.65);
    let score=-risk*protection*(1+strategy.urgency*.45);
    if(strategy.focus&&!carrying&&strategy.posture!=="defend")score-=engine.distance(probe,strategy.focus)*(strategy.posture==="attack"?6:2.5);
    const escort=escortAssignment(state,unit,engine,strategy);
    if(escort){
      const d=engine.distance(probe,escort.carrier),enemyDistance=engine.distance(probe,escort.enemy);
      const between=enemyDistance<engine.distance(escort.carrier,escort.enemy);
      score+=Math.max(0,4-d)*8+(between&&d<=3?12:0)-Math.max(0,d-3)*5;
    }
    if(strategy.posture==="defend"&&!engine.supplyScenario(state)){
      for(const o of state.objectives.filter(o=>o.owner===unit.team)){
        const threatened=strategy.enemies.some(e=>engine.distance(e,o)<=3);
        if(threatened&&engine.distance(probe,o)<=1)score+=engine.objectiveVp(o)*3*(1+strategy.urgency);
      }
    }
    return score;
  }

  function objectiveOpportunityAt(state, unit, q, r, data, engine) {
    const probe = { ...unit, q, r, zone: "board" };
    const units = state.units.map(candidate => candidate.id === unit.id ? probe : candidate);
    if(engine.supplyScenario(state)){
      if(engine.carriedObjective(state,unit))return {score:0,action:"hold",objective:engine.carriedObjective(state,unit),value:0};
      const o=state.objectives.find(o=>!o.carrierId&&o.q===q&&o.r===r);
      return o?{score:140,action:"capture",objective:o,value:140}:{score:0,action:"none",objective:null,value:0};
    }
    const lateUrgency = Math.max(0, (state.round || 1) - 6) * 10 + Math.max(0, (state.phase || 1) - 1) * 6;
    let score = 0;
    let bestAction = "none";
    let bestValue = 0;
    let bestObjective = null;
    for (const objective of state.objectives || []) {
      const phaseVp=engine.objectiveVp(objective);
      if (engine.distance(probe, objective) > 1) continue;
      const nearby = units.filter(candidate => candidate.zone === "board" && engine.distance(candidate, objective) <= 1);
      const friendly = nearby.filter(candidate => candidate.team === unit.team).length;
      const enemy = nearby.filter(candidate => candidate.team !== unit.team).length;
      let value = 0;
      let action = "contest";
      if (friendly > enemy) {
        if (objective.owner === unit.team) {
          action = "hold";
          value = 34 + enemy * 10 + lateUrgency * 0.25;
        } else if (objective.owner) {
          action = "neutralize";
          value = 105 + phaseVp * 6 + lateUrgency;
        } else {
          action = "capture";
          value = 92 + phaseVp * 6 + lateUrgency;
        }
      } else if (friendly === enemy) {
        action = "contest";
        value = objective.owner === unit.team ? 28 + enemy * 8 : objective.owner ? 22 : 14;
      } else if (objective.owner === unit.team) {
        action = "threatened";
        value = 10;
      }
      score += value;
      if (value > bestValue) { bestValue = value; bestAction = action; bestObjective = objective; }
    }
    return { score, action: bestAction, objective: bestObjective, value: bestValue };
  }

  function attackOutcomeStats(state, unit, target, weapon, engine) {
    const accuracy = engine.attackAccuracy(state,unit,target);
    const critFloor = Number.isFinite(unit.critFloorOverride)?unit.critFloorOverride:(unit.critBoost || unit.id === "wing-zero-ew" || (unit.id === "guncannon" && sumUpgrades(unit) >= 2)) ? 7 : 9;
    let hitFaces = 0;
    let criticalFaces = 0;
    for (let die = 1; die <= 10; die += 1) {
      if (die >= 9 || (die >= critFloor && die <= 8)) criticalFaces += 1;
      else if (die !== 1 && die + accuracy >= 4) hitFaces += 1;
    }
    const missFaces = Math.max(0, 10 - hitFaces - criticalFaces);
    const probabilities = {
      miss: missFaces / 10,
      hit: hitFaces / 10,
      critical: criticalFaces / 10
    };
    const dice = Math.max(1, weapon.strength + engine.attackStrengthBonus(state,unit,target,weapon));
    const rollDistribution = count => {
      let dist = new Map([["0,0", 1]]);
      for (let index = 0; index < count; index += 1) {
        const next = new Map();
        for (const [key, probability] of dist) {
          const [hits, criticals] = key.split(",").map(Number);
          const add = (h, c, p) => {
            if (p <= 0) return;
            const nextKey = `${h},${c}`;
            next.set(nextKey, (next.get(nextKey) || 0) + probability * p);
          };
          add(hits, criticals, probabilities.miss);
          add(hits + 1, criticals, probabilities.hit);
          add(hits, criticals + 1, probabilities.critical);
        }
        dist = next;
      }
      return dist;
    };
    let distribution = rollDistribution(dice);

    // Runtime order: Newtype Instincts resolves immediately after the initial roll.
    // The AI always rerolls one Miss when Gundam has one, so model that exact choice.
    if (unit.id === "gundam") {
      const rerolled = new Map();
      const add=(h,c,p)=>{if(p<=0)return;const key=`${h},${c}`;rerolled.set(key,(rerolled.get(key)||0)+p);};
      for (const [key, probability] of distribution) {
        const [hits, criticals] = key.split(",").map(Number);
        const misses=dice-hits-criticals;
        if(misses<=0){add(hits,criticals,probability);continue;}
        add(hits,criticals,probability*probabilities.miss);
        add(hits+1,criticals,probability*probabilities.hit);
        add(hits,criticals+1,probability*probabilities.critical);
      }
      distribution=rerolled;
    }

    // Vulcan Cannons adds exactly two dice if the post-Newtype roll contains a Critical.
    // It resolves before Disarm, matching offerWeaponAfterRollEffect -> resolveDisarmReroll.
    if (weapon.critical === "extraDice2" && !unit.statuses?.disarm) {
      const extra = rollDistribution(2);
      const combined = new Map();
      const addCombined=(h,c,p)=>{const key=`${h},${c}`;combined.set(key,(combined.get(key)||0)+p);};
      for (const [key, probability] of distribution) {
        const [hits, criticals] = key.split(",").map(Number);
        if (criticals <= 0) { addCombined(hits,criticals,probability); continue; }
        for (const [extraKey, extraProbability] of extra) {
          const [extraHits, extraCriticals]=extraKey.split(",").map(Number);
          addCombined(hits+extraHits,criticals+extraCriticals,probability*extraProbability);
        }
      }
      distribution=combined;
    }

    const disarmed=!!unit.statuses?.disarm;
    if(disarmed){
      // Disarm rerolls every Hit after attacker After-Attack-Roll effects have resolved.
      // Existing Criticals stay, while each Hit is independently rerolled with the same
      // accuracy/critical thresholds. Critical effects are disabled for this attack below.
      const resolved=new Map();
      const addResolved=(h,c,p)=>{const key=`${h},${c}`;resolved.set(key,(resolved.get(key)||0)+p);};
      for(const [key,probability] of distribution){
        const [hits,criticals]=key.split(",").map(Number);
        const reroll=rollDistribution(hits);
        for(const [rerollKey,rerollProbability] of reroll){
          const [rerolledHits,rerolledCriticals]=rerollKey.split(",").map(Number);
          addResolved(rerolledHits,criticals+rerolledCriticals,probability*rerollProbability);
        }
      }
      distribution=resolved;
    }

    const hp = Math.max(1, Number(target.hp) || 1);
    const totalShields = Math.max(0, target.upgrades?.shield || 0);
    const inactiveShields = Math.min(totalShields, Math.max(0, target.inactiveShields || 0));
    const activeShields = totalShields - inactiveShields;
    // Shield Break destroys one Shield token before Combat Damage. destroyUpgradeToken
    // effectively removes an active Shield first when one exists.
    const effectiveActiveShields = weapon.effect === "shieldBreak" ? Math.max(0, activeShields - 1) : weapon.effect==="disableAllShields"?0:activeShields;
    const objectiveBonus = weapon.effect === "objectiveBonus" && state.objectives.some(objective => engine.distance(target, objective) <= 1) ? 1 : 0;
    const adjacentBonus=weapon.effect==="adjacentDamage2"&&engine.distance(unit,target)===1?2:0;
    const rescuedBonus = Math.max(0, state.rescuedGarrisons?.[unit.team] || 0);
    let expectedIncoming = 0;
    let expectedTaken = 0;
    let usefulDamage = 0;
    let killChance = 0;
    let criticalChance = 0;
    let fractureChance = 0;

    for (const [key, probability] of distribution) {
      const [hits, criticals] = key.split(",").map(Number);
      const criticalEffectsActive=criticals>0&&!disarmed;
      let incoming = Math.max(0,hits + criticals + objectiveBonus+adjacentBonus+Math.max(0,Number(weapon.flatDamageBonus)||0)+Math.max(0,unit.tempDamage||0));
      if (criticalEffectsActive) {
        if (weapon.critical === "damage2") incoming += 2;
        incoming+=engine.upgradeCriticalDamage(unit,weapon);
        if (weapon.critical === "damage1") incoming += 1;
        if (weapon.critical === "criticalDamageUpTo4") incoming += Math.min(4, criticals);
        if (weapon.critical === "rescuedGarrisonDamage") incoming += rescuedBonus;
      }
      if (weapon.criticalOverdrivePerCrit) incoming += criticals * weapon.criticalOverdrivePerCrit;
      incoming=Math.max(0,incoming-engine.blockingBitReduction(state,unit,target));
      // Engine timing: Fracture modifies qualifying Combat Damage before Shield prevention.
      const fractured=!!(target.statuses?.fracture&&incoming>=3);
      const damageBeforeShield=incoming+(fractured?3:0);
      const taken = Math.max(0, damageBeforeShield - effectiveActiveShields);
      expectedIncoming += probability * incoming;
      expectedTaken += probability * taken;
      usefulDamage += probability * Math.min(hp, taken);
      if (taken >= hp) killChance += probability;
      if (criticalEffectsActive) criticalChance += probability;
      if (fractured) fractureChance += probability;
    }

    return { dice, accuracy, critFloor, expectedIncoming, expectedTaken, usefulDamage, killChance, criticalChance, fractureChance, activeShields:effectiveActiveShields };
  }

  function attackScore(state, unit, target, weapon, engine, isGarrison = false) {
    const stats = attackOutcomeStats(state, unit, target, weapon, engine);
    // Operation Star One : le poste de Kycilia vaut 10 PV (Phase 1) ou 5 PV (Phase 2) et en rapporte 5 à Zeon par Phase.
    const vp = isGarrison ? (target.kyciliaPost ? (state.phase===1?15:10) : 2) : (target.vp || 0);
    // Only reward damage that can actually matter.  Six damage into a 1 HP Garrison
    // is not six times as valuable as one damage, which prevents expensive weapons
    // from winning the heuristic purely through overkill.
    let score = stats.usefulDamage * 10 + stats.killChance * vp * 24 - weapon.timeline * (hardOn(state,"tempo")?10:6);
    if (isGarrison) score += 24;
    if (target.kyciliaPost) score += 12;
    if(engine.carriedObjective(state,target))score+=stats.killChance*100+(["push2","push1Slow"].includes(weapon.critical)?stats.criticalChance*65:0)+(weapon.preAttack==="pull1"?40:0);
    if (stats.killChance >= 0.5) score += 8;
    if (target.statuses?.fracture && stats.expectedTaken >= 3) score += 18;
    if (weapon.effect === "destroyUpgrade" && sumUpgrades(target)) score += 10 + sumUpgrades(target) * 2;
    if (weapon.effect === "shieldBreak" && target.upgrades?.shield) score += 8;
    if (weapon.effect === "disableAllShields" && target.upgrades?.shield) score += 7 + target.upgrades.shield * 7;
    if (["slow", "fracture", "push2", "push1Slow"].includes(weapon.critical)) score += 5 + stats.criticalChance * 5;
    if (weapon.critical === "disarm") {
      const threat=Math.max(0,...(target.weapons||[]).map(enemyWeapon=>enemyWeapon.strength||0));
      score += stats.criticalChance * (8 + threat * 1.4);
    }
    if (["repeatAtTimeline0","aerialRepeat"].includes(weapon.critical)) score += stats.criticalChance * (12 + stats.usefulDamage * 5);
    if (weapon.critical === "fractureRepeatTimeline0") score += stats.criticalChance * (18 + stats.usefulDamage * 5);
    if (weapon.critical === "extraDice2" && !unit.statuses?.disarm) score += 4; // damage expectation already includes the conditional dice
    if(hardOn(state,"target")&&!isGarrison){
      const strategy=strategicContext(state,unit.team,engine);
      const carrying=!!engine.carriedObjective(state,target);
      if(strategy.focus?.id===target.id)score+=Math.min(28,stats.usefulDamage*4+stats.killChance*12);
      if(carrying)score+=(stats.killChance*55+(["push2","push1Slow"].includes(weapon.critical)?stats.criticalChance*35:0)+(weapon.preAttack==="pull1"?20:0))*(1+strategy.urgency)*(strategy.posture==="attack"?1.3:0.7);
      if(strategy.posture==="defend"&&strategy.carriers.some(c=>engine.distance(c,target)<=4))score+=stats.usefulDamage*3+stats.killChance*22;
      if(!engine.supplyScenario(state)&&strategy.urgency>0&&strategy.posture==="attack"&&state.objectives.some(o=>o.owner!==unit.team&&engine.distance(o,target)<=1))score+=stats.killChance*30*strategy.urgency;
    }
    return { score, ...stats };
  }

  function applyHardGarrisonEfficiency(state, choices) {
    if (!hardOn(state,"target")) return;
    const groups = new Map();
    for (const choice of choices) {
      if (!choice.isGarrison || !choice.target?.id) continue;
      if (!groups.has(choice.target.id)) groups.set(choice.target.id, []);
      groups.get(choice.target.id).push(choice);
    }
    for (const group of groups.values()) {
      const reliable = group.filter(choice => !choice.weapon?.aoe && choice.killChance >= 0.45);
      if (!reliable.length) continue;
      const minTimeline = Math.min(...reliable.map(choice => choice.weapon.timeline));
      const economical = reliable
        .filter(choice => choice.weapon.timeline === minTimeline)
        .sort((a, b) => b.score - a.score)[0];
      if (!economical) continue;
      economical.score += 14;
      economical.garrisonEfficient = true;
      for (const choice of group) {
        if (choice === economical) continue;
        const enemyUnitHit = (choice.aoeTargets || []).some(id => state.units.some(unit => unit.id === id && unit.team === choice.target.team));
        const multiTarget = (choice.aoeTargets || []).length > 1;
        if (choice.weapon?.aoe && (enemyUnitHit || multiTarget)) continue;
        if (choice.weapon.timeline <= minTimeline) continue;
        choice.score = Math.min(choice.score, economical.score - 18 - (choice.weapon.timeline - minTimeline) * 5);
        choice.garrisonEfficiencySuppressed = true;
      }
    }
  }

  function applyTimelineEfficiency(choices) {
    const RISKY_FINISH_THRESHOLD = 0.50;
    const groups = new Map();
    for (const choice of choices) {
      // AOE weapons can create value across several targets, so do not force them
      // into the single-target economy rule.
      if (choice.weapon?.aoe) continue;
      const key = choice.target?.id;
      if (!key) continue;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(choice);
    }
    for (const group of groups.values()) {
      const riskyFinishes = group.filter(choice => choice.killChance >= RISKY_FINISH_THRESHOLD);
      if (!riskyFinishes.length) continue;
      const minTimeline = Math.min(...riskyFinishes.map(choice => choice.weapon.timeline));
      const economical = riskyFinishes
        .filter(choice => choice.weapon.timeline === minTimeline)
        .sort((a, b) => b.score - a.score)[0];
      if (!economical) continue;
      economical.score += 10;
      economical.timelineEfficient = true;
      for (const choice of riskyFinishes) {
        if (choice.weapon.timeline <= minTimeline) continue;
        // Once a cheaper attack already has at least a coin-flip chance to finish
        // this exact target, the AI deliberately accepts that risk instead of
        // buying certainty with more Timeline.
        choice.score = Math.min(choice.score, economical.score - 1 - (choice.weapon.timeline - minTimeline) * 0.1);
        choice.timelineEfficiencySuppressed = true;
      }
    }
  }

  function twinBusterPattern(unit, rotation, engine, weapon=null) {
    const source={x:unit.q,z:unit.r-(unit.q-(unit.q&1))/2};source.y=-source.x-source.z;
    const full=[
      {x:0,y:1,z:-1},{x:0,y:2,z:-2},{x:0,y:3,z:-3},
      {x:1,y:0,z:-1},{x:1,y:1,z:-2},{x:1,y:2,z:-3},
      {x:2,y:0,z:-2},{x:2,y:1,z:-3},{x:3,y:0,z:-3}
    ];
    const base=weapon?.aoe==="cannonFan"
      // PA01 Guncannon : éventail de 4 cases devant l'Unité (schéma de la carte).
      ?[{x:0,y:1,z:-1},{x:0,y:2,z:-2},{x:1,y:1,z:-2},{x:-1,y:2,z:-1}]
      :weapon?.aoe==="bopMissile"
      // Bop Missile (Guntank DX01/PA01, Arm Mega Particle Cannon de Zeong) : fleur de 7 cases en diagonale de l'Unité,
      // qui en touche deux cases (schéma de la carte : centre à 2 cases, hors des 6 lignes droites).
      ?[{x:1,y:1,z:-2},{x:2,y:0,z:-2},{x:2,y:1,z:-3},{x:1,y:2,z:-3},{x:0,y:2,z:-2},{x:0,y:1,z:-1},{x:1,y:0,z:-1}]
      :["warEdge","breastFire"].includes(weapon?.aoe)
      ?[full[0],full[1],full[3],full[4],full[6]]
        :full;
    const rotate=offset=>{let value={...offset};for(let i=0;i<rotation;i++)value={x:-value.z,y:-value.x,z:-value.y};return value;};
    return base.map(offset=>{const value=rotate(offset);const x=source.x+value.x,z=source.z+value.z;return {q:x,r:z+(x-(x&1))/2};}).filter(hex=>engine.inBounds(hex.q,hex.r));
  }

  function attacksFrom(state, unit, data, engine) {
    const choices = [];
    for (const baseWeapon of unit.weapons) {
      const weapon=unit.nextAttackCriticalOverdrive?{...baseWeapon,criticalOverdrivePerCrit:1}:baseWeapon;
      if(weapon.aoe){
        const engagedIds=new Set((engine.engagedTargets?.(state,unit)||[]).map(target=>target.id));
        for(let rotation=0;rotation<6;rotation+=1){
          const cells=new Set(twinBusterPattern(unit,rotation,engine,weapon).map(hex=>engine.key(hex.q,hex.r)));
          const targets=[...state.units.filter(target=>target.zone==="board"&&target.team!==unit.team),...(state.garrisons||[]).filter(target=>target.team!==unit.team),...engine.deployedRws(state).filter(target=>target.team!==unit.team)]
            .filter(target=>cells.has(engine.key(target.q,target.r))&&engine.hasTwinBusterLine(state,unit,target));
          if(!targets.length||(engagedIds.size&&!targets.some(target=>engagedIds.has(target.id))))continue;
          const priorAoeExploit=unit.aoeExploitWeakness;
          unit.aoeExploitWeakness=unit.id==="gundam-epyon"&&weapon.aoe==="warEdge"&&targets.some(target=>target.weapons&&Object.values(target.statuses||{}).some(Boolean));
          const evaluations=targets.map(target=>({target,isGarrison:!target.weapons,...attackScore(state,unit,target,weapon,engine,!target.weapons)}));
          unit.aoeExploitWeakness=priorAoeExploit;
          const target=evaluations.slice().sort((a,b)=>b.score-a.score)[0]?.target;
          // attackScore includes the Timeline cost. For one AoE roll the cost is paid
          // once, not once per target, so add back the duplicated penalties.
          const score=evaluations.reduce((sum,item)=>sum+item.score,0)+Math.max(0,evaluations.length-1)*weapon.timeline*6;
          choices.push({weapon,target,isGarrison:!target?.weapons,rotation,aoeTargets:targets.map(item=>item.id),score,killChance:Math.max(...evaluations.map(item=>item.killChance)),expectedDamage:evaluations.reduce((sum,item)=>sum+item.expectedIncoming,0),usefulDamage:evaluations.reduce((sum,item)=>sum+item.usefulDamage,0)});
        }
        continue;
      }
      for (const target of engine.legalWeaponTargets(state, unit, weapon)) {
        const isGarrison = !target.weapons;
        const evaluation=attackScore(state, unit, target, weapon, engine, isGarrison);
        choices.push({ weapon, target, isGarrison, score: evaluation.score, killChance:evaluation.killChance, expectedDamage:evaluation.expectedIncoming, usefulDamage:evaluation.usefulDamage });
      }
    }
    applyTimelineEfficiency(choices);
    applyHardGarrisonEfficiency(state, choices);
    return choices.sort((a, b) => b.score - a.score);
  }

  function chooseAttack(state, unit, data, engine) {
    // « dumb » : étalonnage du banc d'essai (une IA qui joue au hasard doit perdre nettement).
    if(hardOn(state,"dumb")){const all=attacksFrom(state,unit,data,engine);return all[Math.floor(Math.random()*all.length)]||null;}
    return attacksFrom(state, unit, data, engine)[0] || null;
  }

  function tacticAttacksFrom(state,unit,data,engine){
    if(state.activation?.tacticUsed?.[unit.team]||state.activation?.actionUsed)return [];
    const cards=(state.hands?.[unit.team]||[]).map(id=>data.tactics.find(card=>card.id===id)).filter(card=>card?.timing==="ATTACK"&&(!card.unitOnly||card.unitOnly===(unit.originalId||unit.id)));
    const normalChoices=attacksFrom(state,unit,data,engine);
    const original=unit.weapons;
    const choices=[];
    for(const card of cards){
      unit.weapons=[card.weapon];
      attacksFrom(state,unit,data,engine).forEach(choice=>{
        // A finite card is a resource: require meaningful gain over a repeatable weapon.
        let score=choice.score-(hardOn(state,"cards")?18:14);
        if(card.id==="claiming-vengeance"){
          const objectives=engine.objectiveCandidates(state,unit,choice.target);
          if(objectives.some(objective=>objective.owner&&objective.owner!==unit.team))score+=92;
          else if(objectives.some(objective=>!objective.owner))score+=70;
          if(hardOn(state,"cards")&&objectives.length){const strategy=strategicContext(state,unit.team,engine);score+=strategy.urgency*(strategy.posture==="attack"?45:20);}
        }
        // Three-Pronged Assault : chaque allié à Portée 3 se rapproche de 2 cases puis peut attaquer la même cible.
        if(card.weapon?.effect==="threePronged"&&choice.target&&!choice.isGarrison){
          const reach=ally=>Math.max(0,...(ally.weapons||[]).map(w=>Number.isFinite(w.range)?w.range:1));
          const helpers=state.units.filter(ally=>ally.team===unit.team&&ally!==unit&&ally.zone==="board"&&engine.distance(ally,unit)<=3&&(engine.distance(ally,unit)<=1||engine.hasLineOfSight(state,unit,ally))&&engine.distance(ally,choice.target)<=reach(ally)+2);
          // Chaque allié qui rejoint l'attaque vaut à peu près sa meilleure attaque contre la cible (pondérée : il doit
          // encore s'approcher, et la cible peut tomber avant).
          for(const ally of helpers){
            const gap=engine.distance(ally,choice.target);
            const follow=Math.max(0,...(ally.weapons||[]).filter(w=>!w.aoe&&(Number.isFinite(w.range)?w.range:1)>=gap-2).map(w=>attackScore(state,ally,choice.target,w,engine,false).score));
            score+=Math.max(24,follow*.6);
          }
        }
        if(hardOn(state,"target")&&choice.isGarrison){
          const aoeTargetCount=(choice.aoeTargets||[]).length;
          const hitsEnemyUnit=(choice.aoeTargets||[]).some(id=>state.units.some(target=>target.id===id&&target.team!==unit.team));
          const multiTargetValue=aoeTargetCount>1;
          const normalFinish=normalChoices.find(normal=>normal.target?.id===choice.target?.id&&normal.killChance>=0.45);
          if(normalFinish&&!hitsEnemyUnit&&!multiTargetValue)score-=72;
          else if(!hitsEnemyUnit&&!multiTargetValue)score-=10;
          if(card.weapon?.aoe&&aoeTargetCount<=1&&!hitsEnemyUnit)score-=24;
        }
        choices.push({...choice,tactic:card,score});
      });
    }
    unit.weapons=original;
    return choices.sort((a,b)=>b.score-a.score);
  }

  function pickupValue(state, unit, q, r) {
    let value = 0;
    const energyHere = state.energy.some(item => item.q === q && item.r === r);
    const upgradeHere = state.upgrades.some(item => item.q === q && item.r === r);
    if (energyHere) {
      const energy = Math.max(0, unit.energy || 0);
      const energyCommands = [unit.command, unit.command2].filter(command => (command?.energy || 0) > 0);
      const canSpendEnergy = energyCommands.length > 0;
      // Les Réactions payées en Énergie (Emergency Escape, Tri-Star Assault…) comptent comme un usage de l'Énergie.
      const energyResponses = [unit.response, unit.response2].some(response => (response?.energy || 0) > 0);
      value += !canSpendEnergy && !energyResponses ? 20 : energy === 0 ? 42 : energy === 1 ? 34 : energy === 2 ? 27 : 18;
    }
    if (upgradeHere) {
      // Mystery tokens stay hidden from the AI; only scarcity changes their value.
      const upgrades = sumUpgrades(unit);
      value += upgrades === 0 ? 42 : upgrades === 1 ? 36 : upgrades === 2 ? 30 : 22;
    }
    return { value, hasItem: energyHere || upgradeHere };
  }

  // HARD « lookahead » : riposte la plus probable de l'adversaire si l'Unité termine en (probe).
  // Pour chaque ennemi qui jouera encore dans la Phase : peut-il, après une Avance, tirer sur cette case ?
  // Si oui, on compte la valeur de sa meilleure attaque (dégâts utiles, chance de destruction × PV).
  // Les portées de déplacement ennemies sont mises en cache tant que le plateau ne change pas.
  let riposteCache={sig:"",reach:new Map(),value:new Map()};
  function boardSignature(state){return `${state.currentTick}|${state.units.map(u=>`${u.id}:${u.zone}:${u.q},${u.r}:${u.hp}`).join(";")}`;}
  function riposteValue(state, unit, probe, simulatedState, data, engine, ourAttack) {
    const sig=boardSignature(state);
    if(riposteCache.sig!==sig)riposteCache={sig,reach:new Map(),value:new Map()};
    const memo=`${unit.id}|${probe.q},${probe.r}`;
    let perEnemy=riposteCache.value.get(memo);
    if(!perEnemy){
      perEnemy=[];
      const phaseEnd=(state.phase||1)*10;
      for(const enemy of state.units){
        if(enemy.team===unit.team||enemy.zone!=="board"||!enemy.weapons?.length)continue;
        if(Number.isFinite(enemy.nextAt)&&enemy.nextAt>phaseEnd)continue;
        let hexes=riposteCache.reach.get(enemy.id);
        if(!hexes){
          const allowance=(data?.rules?.advance?.distance||3)+(enemy.upgrades?.speed||0)+(enemy.movementBonus||0);
          const reach=engine.reachable(state,enemy,allowance);
          hexes=[{q:enemy.q,r:enemy.r,cost:0},...[...reach.entries()].map(([k,cost])=>{const [q,r]=engine.fromKey(k);return {q,r,cost:Number(cost)||1};}).filter(h=>!(h.q===enemy.q&&h.r===enemy.r)&&!state.units.some(u=>u.zone==="board"&&u.id!==unit.id&&u.q===h.q&&u.r===h.r))];
          hexes.sort((a,b)=>a.cost-b.cost);
          riposteCache.reach.set(enemy.id,hexes);
        }
        let best=0;
        for(const weapon of enemy.weapons){
          const range=weaponReach(weapon);
          for(const h of hexes){
            if(h.q===probe.q&&h.r===probe.r)continue;
            if(engine.distance(h,probe)>range)continue;
            const moved={...enemy,q:h.q,r:h.r};
            const board={...simulatedState,units:simulatedState.units.map(u=>u.id===enemy.id?moved:u)};
            const clear=weapon.ignoreLos||(weapon.aoe?engine.hasTwinBusterLine(board,moved,probe):engine.hasLineOfSight(board,moved,probe));
            if(!clear)continue;
            const stats=attackOutcomeStats(board,moved,probe,weapon,engine);
            let value=stats.usefulDamage*10+stats.killChance*(probe.vp||0)*24;
            if(engine.carriedObjective(state,unit))value+=stats.killChance*100;
            best=Math.max(best,value*(h.cost?0.85:1));
            break; // cases triées par coût : la plus proche suffit pour cette arme
          }
        }
        if(best>0)perEnemy.push({id:enemy.id,value:best});
      }
      riposteCache.value.set(memo,perEnemy);
    }
    // Notre attaque depuis cette case peut supprimer la riposte de sa cible.
    const values=perEnemy.map(e=>ourAttack&&ourAttack.target?.id===e.id?e.value*(1-(ourAttack.killChance||0)):e.value).sort((a,b)=>b-a);
    // L'ennemi a d'autres cibles : on compte pleinement la pire riposte, puis de moins en moins les suivantes.
    return values.reduce((sum,v,i)=>sum+v*[1,.55,.35,.25,.2][Math.min(i,4)],0);
  }

  function positionScore(state, unit, q, r, data, engine) {
    const probe = { ...unit, q, r, zone: "board" };
    // Evaluate the hypothetical board, not a board that still contains this Unit at
    // its old hex. Otherwise the old position can falsely block an enemy sight-line.
    const simulatedState = {
      ...state,
      units: state.units.map(candidate => candidate.id === unit.id ? probe : candidate)
    };
    const strategy=hardOn(state,"position")?strategicContext(state,unit.team,engine):null;
    let score = 0;
    if(engine.supplyScenario(state)){
      const carrying=engine.carriedObjective(state,unit);
      if(carrying){const enemies=engine.livingEnemies(state,probe);score+=Math.min(6,...enemies.map(e=>engine.distance(probe,e)))*10;}
      else {
        const loose=state.objectives.filter(o=>!o.carrierId);
        for(const o of loose){const d=engine.distance(probe,o);score+=d===0?125:Math.max(0,24-d*4);}
        // Keep a non-zero approach gradient beyond six hexes. A flat score
        // used to make a short-range unit stay idle when all crates were far away.
        if(loose.length)score-=6*Math.min(...loose.map(o=>engine.distance(probe,o)));
        const carriers=engine.livingEnemies(state,probe).filter(e=>engine.carriedObjective(state,e));
        if(carriers.length&&strategy?.posture!=="defend")score-= (loose.length?2:7)*Math.min(...carriers.map(e=>engine.distance(probe,e)));
      }
    }else for (const objective of state.objectives) {
      const distance = engine.distance(probe, objective),weight=engine.objectiveVp(objective)/5;
      const objFactor=hardOn(state,"obj")?1.6:1;
      if (distance <= 1) score += (objective.owner === unit.team ? 25 : 72)*weight*objFactor;
      score -= distance * (objective.owner === unit.team ? 0.4 : 1.8)*weight*objFactor;
    }
    if (hardOn(state,"position")) {
      // HARD mode treats a real capture/neutralize at end of Activation as a
      // strategic action, not merely another positional bonus. This also scales
      // toward the end of a Phase when each Objective is about to score.
      score += objectiveOpportunityAt(state, unit, q, r, data, engine).score * 0.62;
    }
    // Operation Star One : les Unités de la Fédération vont secourir les capsules d'évacuation.
    if(!unit.carrier)for(const launch of state.evacLaunches||[]){if(launch.team!==unit.team||engine.evacPinned(state,launch))continue;const d=engine.distance(probe,launch);score+=d<=1?34:Math.max(0,14-d*2);}
    for (const garrison of state.garrisons) {
      const distance = engine.distance(probe, garrison);
      if (garrison.team === unit.team && distance <= 1) score += hardOn(state,"rescue")?64:44;
      if (garrison.team !== unit.team && distance <= 2) score += 12;
    }
    const pickup=pickupValue(state,unit,q,r);
    score += pickup.value;
    const attack = chooseAttack(simulatedState, probe, data, engine);
    // In the absence of a shot, close on an actionable target instead of
    // energizing forever. Carriers keep their separate retreat preference.
    if(!attack&&!engine.carriedObjective(state,unit)&&strategy?.posture!=="defend"){
      const enemies=engine.allEnemies(simulatedState,probe);
      const friendlyGarrisons=state.garrisons.filter(g=>g.team===unit.team&&!g.kyciliaPost);
      const distanceToGoal=Math.min(Infinity,...enemies.map(e=>Math.max(0,engine.distance(probe,e)-1)),...friendlyGarrisons.map(g=>Math.max(0,engine.distance(probe,g)-1)));
      if(Number.isFinite(distanceToGoal))score-=5*distanceToGoal;
    }
    if (attack) {
      score += Math.min(85, attack.score * 0.72);
      // Ending Advance on an item while still retaining a good attack is especially
      // efficient because the pickup costs no extra Timeline or action.
      if(pickup.hasItem)score += 9;
    }
    const threats = simulatedState.units.filter(enemy => enemy.team !== unit.team && enemy.zone === "board").filter(enemy =>
      enemy.weapons.some(weapon => {
        const range=Number.isFinite(weapon.range)?weapon.range:weapon.aoe?3:0;
        return engine.distance(enemy, probe) <= range && (weapon.aoe ? engine.hasTwinBusterLine(simulatedState,enemy,probe) : (weapon.ignoreLos || engine.hasLineOfSight(simulatedState, enemy, probe)));
      })
    );
    if(hardOn(state,"lookahead"))score-=riposteValue(state,unit,probe,simulatedState,data,engine,attack)*(Number.isFinite(state.hardK)?state.hardK:0.5);
    else score -= threats.length * (unit.hp <= unit.maxHp * 0.4 ? 9 : 3);
    if(strategy)score+=hardPositionAdjustment(simulatedState,unit,probe,engine,strategy);
    // Gravedigger : un point d'interaction donne 2 Fusion Charges à l'Unité qui s'y arrête ;
    // s'arrêter à côté d'une charge ou d'une mine ennemie la fait exploser.
    if((state.interactionPoints||[]).some(point=>point.q===q&&point.r===r)&&!(unit.fusionCharges>0))score+=22;
    for(const charge of state.fusionCharges||[])if(charge.team!==unit.team&&engine.distance(charge,probe)<=1)score-=charge.kind==="mine"?16:12;
    return score;
  }

  function chooseMove(state, unit, candidateKeys, data, engine, allowStay = false) {
    const candidates = [...candidateKeys].map(value => {
      const [q, r] = engine.fromKey(value);
      return { q, r, score: positionScore(state, unit, q, r, data, engine) };
    });
    if (allowStay) candidates.push({ q: unit.q, r: unit.r, score: positionScore(state, unit, unit.q, unit.r, data, engine) + 1 });
    if(hardOn(state,"dumb")&&candidates.length)return candidates[Math.floor(Math.random()*candidates.length)];
    const ranked=candidates.sort((a, b) => b.score - a.score || a.q - b.q || a.r - b.r);
    const best=ranked[0]||null;
    if(!best)return null;
    const pickupCandidates=ranked.filter(candidate=>
      state.energy.some(item=>item.q===candidate.q&&item.r===candidate.r)||
      state.upgrades.some(item=>item.q===candidate.q&&item.r===candidate.r)
    );
    const pickup=pickupCandidates[0];
    // If collecting an item is nearly as good as the absolute best destination,
    // take the free resource now. A clearly superior attack/objective position can
    // still override this bias, so the AI does not chase loot blindly.
    if(pickup&&pickup.score>=best.score-(hardOn(state,"position")&&strategicContext(state,unit.team,engine).posture==="defend"?3:18))return pickup;
    return best;
  }

  function chooseObjectiveMove(state, unit, candidateKeys, data, engine) {
    if (!hardOn(state,"position") && !engine.supplyScenario(state)) return null;
    const current = objectiveOpportunityAt(state, unit, unit.q, unit.r, data, engine);
    const candidates = [...candidateKeys].map(value => {
      const [q, r] = engine.fromKey(value);
      const opportunity = objectiveOpportunityAt(state, unit, q, r, data, engine);
      const gain = opportunity.score - current.score;
      const positional = positionScore(state, unit, q, r, data, engine);
      return { q, r, gain, objectiveScore: opportunity.score, action: opportunity.action, objective: opportunity.objective, score: positional + opportunity.score * 0.35 };
    }).filter(candidate => candidate.objectiveScore > 0 && candidate.gain > 0);
    return candidates.sort((a,b)=>b.objectiveScore-a.objectiveScore||b.gain-a.gain||b.score-a.score||a.q-b.q||a.r-b.r)[0]||null;
  }

  function canReachEnemy(state, unit, distance, data, engine, includeGarrisons = true) {
    const reachable = engine.reachable(state, unit, distance);
    reachable.set(engine.key(unit.q, unit.r), 0);
    const enemies = state.units.filter(target => target.team !== unit.team && target.zone === "board");
    if (includeGarrisons) enemies.push(...state.garrisons.filter(target => target.team !== unit.team));
    return [...reachable.keys()].some(value => {
      const [q, r] = engine.fromKey(value);
      return enemies.some(target => engine.distance({ q, r }, target) === 1);
    });
  }

  function commandTacticScore(state, unit, card, data, engine) {
    if (!card || card.timing !== "COMMAND" || state.activation?.tacticUsed?.[unit.team]) return -Infinity;
    const attacks = attacksFrom(state, unit, data, engine);
    const damaged = unit.maxHp - unit.hp;
    const adjacentObjective = engine.objectiveCandidates(state,unit).find(objective=>objective.owner!==unit.team);
    const visibleEnemyUnits = state.units.filter(enemy => enemy.team !== unit.team && enemy.zone === "board" && engine.distance(unit, enemy) <= 3 && engine.hasLineOfSight(state, unit, enemy));
    const visibleEnemyGarrisons = state.garrisons.filter(enemy => enemy.team !== unit.team && engine.distance(unit, enemy) <= 3 && engine.hasLineOfSight(state, unit, enemy));
    const suddenPressureTargets = visibleEnemyUnits.length + visibleEnemyGarrisons.length;
    const ownGarrisons = state.garrisons.filter(garrison => garrison.team === unit.team && engine.distance(unit, garrison) <= 3 && engine.hasLineOfSight(state, unit, garrison));
    const remote=engine.ownRws(state,unit),rwsAllies=engine.deployedRws(state,unit.team),enemyUnits=engine.livingEnemies(state,unit);
    const scores = {
      "psycho-frame-overload": sumUpgrades(unit)>0&&engine.allEnemies(state,unit).some(t=>engine.distance(unit,t)<=2&&engine.hasLineOfSight(state,unit,t))?32+sumUpgrades(unit)*14:-Infinity,
      "critical-rescue": card.id==="critical-rescue"?(()=>{const gs=state.garrisons.filter(g=>g.team===unit.team&&!g.kyciliaPost);const path=engine.bestMovementPath(state,unit,5,{},null,gs);return path&&engine.pathAdjacentTargets(path,gs).length?65+25*engine.pathAdjacentTargets(path,gs).length:-Infinity;})():-Infinity,
      "swift-appropriation": state.units.some(t=>t!==unit&&t.zone==="board"&&t.team!==unit.team&&engine.distance(unit,t)<=3&&engine.hasLineOfSight(state,unit,t)&&(t.energy||sumUpgrades(t)))?75:-Infinity,
      "full-system-burn": unit.londoBell&&!state.activation.advanced?48:-Infinity,
      // Une Amélioration gratuite : vaut plus sur une Unité qui en a peu (les mêmes seuils que les autres cartes de Commandement, 50+).
      "on-site-integration": sumUpgrades(unit)<2?56:sumUpgrades(unit)<4?50:40,
      "salvage-systems": damaged>=2?60:damaged===0&&unit.energy===0?38:damaged===1?40:-Infinity,
      // 1 Amélioration (de types différents) par Unité Londo Bell en jeu, jusqu'à 3 : une seule vaut déjà On-Site Integration.
      "special-ops": (n=>n?26+Math.min(3,n)*30:-Infinity)(state.units.filter(t=>t.team===unit.team&&t.zone==="board"&&t.londoBell).length),
      "bit-assault": unit.rwsType==="bit-stave"&&engine.deployedRws(state).length&&enemyUnits.length?46+rwsAllies.length*8:-Infinity,
      "cold-silence": unit.rwsType==="corax"&&remote?.zone==="board"&&enemyUnits.some(t=>engine.distance(remote,t)===1)?44+enemyUnits.filter(t=>engine.distance(remote,t)===1).length*8:-Infinity,
      "isvara-assault": unit.rwsType==="isvara"&&remote?.zone==="board"&&engine.neighbors(remote.q,remote.r).some(([q,r])=>engine.unitLandingHex(state,q,r))&&enemyUnits.some(t=>engine.distance(remote,t)<=2)?62:-Infinity,
      "dismantle": enemyUnits.some(t=>sumUpgrades(t)>0&&rwsAllies.some(r=>engine.distance(r,t)===1))?50+Math.max(...enemyUnits.filter(t=>rwsAllies.some(r=>engine.distance(r,t)===1)).map(sumUpgrades))*8:-Infinity,
      "drone-assault": rwsAllies.some(r=>engine.allEnemies(state,r).some(t=>engine.distance(r,t)===1))?38+rwsAllies.filter(r=>engine.allEnemies(state,r).some(t=>engine.distance(r,t)===1)).length*12:-Infinity,
      "interference-pattern": visibleEnemyUnits.some(t=>!t.statuses?.disarm)?35+visibleEnemyUnits.filter(t=>!t.statuses?.disarm).length*11:-Infinity,
      "built-to-last": damaged > 0 ? Math.min(damaged, sumUpgrades(unit)) * 18 : -Infinity,
      "entrenched-position": unit.id === "guntank" ? (adjacentObjective ? 105 : 24) : -Infinity,
      "forward-artillery": unit.id === "guncannon" ? 25 + (state.rescuedGarrisons?.[unit.team] || 0) * 14 : -Infinity,
      "last-shot-counts": unit.id === "gundam" && attacks.length ? 72 : -Infinity,
      "rookies-momentum": attacks.length ? 58 : -Infinity,
      "lock-down": visibleEnemyUnits.length ? 42 + Math.max(...visibleEnemyUnits.map(sumUpgrades)) * 4 : -Infinity,
      "rescued-extraction": unit.id === "zaku-line" && ownGarrisons.length ? 96 : -Infinity,
      "drive-them-back": canReachEnemy(state, unit, 2, data, engine, false) ? 46 : (engine.reachable(state,unit,2).size ? 18 : -Infinity),
      "sudden-pressure": suddenPressureTargets ? suddenPressureTargets * 30 : -Infinity,
      "breaking-line": visibleEnemyUnits.length ? 44 + Math.max(...visibleEnemyUnits.map(sumUpgrades)) * 4 : -Infinity,
      "crimson-execution": ["chars-zaku","red-comet-zaku"].includes(unit.id) && canReachEnemy(state, unit, data.rules.dash.distance + 1, data, engine) ? 76 : -Infinity,
      "berserk": unit.id==="eva-01"&&unit.hp>1&&unit.hp<=5?88:-Infinity,
      "jet-scrander": unit.id==="mazinger-z"&&state.units.some(enemy=>enemy.team!==unit.team&&enemy.zone==="board")?48:-Infinity,
      "gundam-go": card.id==="gundam-go"?(()=>{
        const allies=state.units.filter(ally=>ally.team===unit.team&&ally.zone==="board");
        const gain=allies.reduce((sum,ally)=>{
          const reachable=engine.reachable(state,ally,1);
          const current=positionScore(state,ally,ally.q,ally.r,data,engine);
          const best=chooseMove(state,ally,reachable.keys(),data,engine,true);
          return sum+Math.max(0,(best?.score??current)-current);
        },0);
        return allies.length>=2&&gain>4?52+Math.min(28,gain):-Infinity;
      })():-Infinity,
      "kira-kira": attacks.length ? 64 : -Infinity,
      // Deluxe Set 01 / Paint Pack 01
      "focus": [unit.command,unit.command2].some(c=>(c?.energy||0)>unit.energy) ? 60 : 30,
      "patch-system": unit.hp<=unit.maxHp-2||Object.values(unit.statuses||{}).some(Boolean) ? 56+(Object.values(unit.statuses||{}).filter(Boolean).length*6) : -Infinity,
      "shoulder-bash-tactic": 55,
      "contest-ground": 62,
      "breaker-sweep": 58,
      "clean-shot": state.units.some(enemy=>enemy.team!==unit.team&&enemy.zone==="board"&&enemy.hp<=1&&engine.distance(unit,enemy)<=3) ? 80 : 52,
      "pin-down": 60,
      // Operation Star One
      "hyperspeed": (unit.originalId||unit.id)==="dx-gundam"&&!state.activation?.actionUsed&&(unit.weapons||[]).some(w=>w.id==="dx-gundam-hyper-bazooka"&&engine.legalWeaponTargets(state,unit,w).length) ? 72 : -Infinity,
      "amuros-guidance": (state.evacLaunches||[]).filter(l=>l.team===unit.team&&!engine.evacPinned(state,l)).length ? 64 : -Infinity,
      "n-field-assault": engine.vantageController(state)===unit.team ? 84 : 50,
      "casvals-vengeance": state.phase===2&&engine.kyciliaPost(state)&&state.units.some(z=>z.team===unit.team&&z.zone==="board"&&(z.originalId||z.id)==="zeong"&&engine.distance(z,engine.kyciliaPost(state))<=3) ? 95 : -Infinity,
      "kycilias-final-stand": state.objectives.some(o=>o.owner===unit.team&&state.units.some(e=>e.team!==unit.team&&e.zone==="board"&&!e.disabled&&engine.distance(o,e)<=3)) ? 62 : -Infinity,
      "dominion-of-zeong": 66,
      "all-in": 70,
      "three-man-team": 76,
      "ball-reinforcements": 78,
      "oggo-reinforcements": 78,
      "white-base-support": 60,
      "guerrilla-tactics": 58,
      "federation-advance": attacks.length ? 62 : -Infinity,
      "minefield-cascade": 68,
      "bulwark-siege": 60,
      "dig-in": 74,
      "zeonic-devotion": 64,
      "through-the-debris": attacks.length ? 56 : 48,
      "renewed-power": attacks.length ? 54 : -Infinity,
      "armor-upgrade": unit.hp<=unit.maxHp*0.55 ? 58 : visibleEnemyUnits.length ? 52 : 28,
      "heros-might": (state.rescuedGarrisons?.[unit.team]||0)>=3 && [unit.command,unit.command2].some(c=>(c?.energy||0)>0) ? (unit.energy===0?72:unit.energy===1?62:44) : -Infinity,
      "field-engineers": damaged>0 ? Math.min(4,damaged)*18 : -Infinity,
      "thrust-boosters": (unit.upgrades?.speed||0)===0 && !attacks.length && !engine.carriedObjective(state,unit) ? 52 : 28,
      "armor-shatter": state.units.some(enemy=>enemy.team!==unit.team&&enemy.zone==="board"&&engine.distance(unit,enemy)===1&&!enemy.statuses?.fracture) ? 60 : -Infinity,
      "ghost-step": card.id==="ghost-step"?(()=>{const reachable=engine.reachable(state,unit,2);const current=positionScore(state,unit,unit.q,unit.r,data,engine);const best=chooseMove(state,unit,reachable.keys(),data,engine,false);return best&&best.score>=current+8?46+Math.min(24,best.score-current):-Infinity;})():-Infinity
    };
    let score=scores[card.id]??-Infinity;
    if(hardOn(state,"cards")){
      const strategy=strategicContext(state,unit.team,engine);
      const risk=exposureAt(state,unit,engine,strategy);
      const carrying=!!engine.carriedObjective(state,unit);
      if(card.id==="armor-upgrade"&&risk>0&&strategy.posture==="defend"&&(carrying||unit.hp<=unit.maxHp*.5))score+=16;
      if(card.id==="field-engineers"&&damaged>=2&&carrying&&risk>0)score+=20;
      if(card.id==="crimson-execution"&&carrying&&strategy.posture==="defend")score=-Infinity;
      if(strategy.phase===2&&strategy.remaining<=1){
        if(card.id==="thrust-boosters"&&state.activation?.advanced)score=-Infinity;
        if(card.id==="renewed-power"&&!attacks.length)score=-Infinity;
        if(card.id==="armor-upgrade"&&risk===0)score=-Infinity;
      }
    }
    return score;
  }

  function chooseCommandTactic(state, unit, data, engine, isLegal = () => true) {
    return (state.hands?.[unit.team] || [])
      .map(id => data.tactics.find(card => card.id === id))
      .filter(card=>card?.timing==="COMMAND"&&(!card.unitOnly||card.unitOnly===(unit.originalId||unit.id))&&isLegal(card))
      .map(card => ({ card, score: commandTacticScore(state, unit, card, data, engine) }))
      .filter(choice => choice.score >= (hardOn(state,"cards")?52:50))
      .sort((a, b) => b.score - a.score)[0]?.card || null;
  }

  function strategicPrimary(state,unit,attack,dashChoice,currentScore,data,engine){
    if(!hardOn(state,"primary"))return null;
    const strategy=strategicContext(state,unit.team,engine);
    const carrying=!!engine.carriedObjective(state,unit);
    const risk=exposureAt(state,unit,engine,strategy);
    // A safe carrier need not buy a low-value attack with Timeline. A threatening
    // enemy or a valuable kill/steal is still a reason to shoot.
    const attackValue=attack?.score??-Infinity;
    const targetCarrier=!!(attack&&engine.carriedObjective(state,attack.target));
    const highValue=attack&&(attack.killChance>=.35||targetCarrier&&strategy.posture==="attack"||attack.tactic?.id==="claiming-vengeance"&&engine.objectiveCandidates(state,unit,attack.target).length);
    if(dashChoice&&!carrying){
      const gain=dashChoice.score-currentScore;
      const dashValue=gain-14;
      if(gain>=20&&(!attack||!highValue&&dashValue>Math.max(0,attackValue)*.65))return "dash";
    }
    if(attack&&!highValue&&strategy.posture==="defend"&&strategy.urgency>=.65&&risk===0&&attackValue<18)return "hold";
    return null;
  }

  function chooseModeTarget(state, unit, mode, data, engine) {
    const targets = [...(mode.targets || [])].map(value => {
      const [q, r] = engine.fromKey(value);
      const targetUnit = state.units.find(candidate => candidate.zone !== "reserve" && candidate.q === q && candidate.r === r);
      const garrison = state.garrisons.find(candidate => candidate.q === q && candidate.r === r)||engine.rwsAt(state,q,r);
      const objective = state.objectives.find(candidate => candidate.q === q && candidate.r === r);
      let score = positionScore(state, unit, q, r, data, engine);
      if (targetUnit) {
        if (targetUnit.team === unit.team) score = (targetUnit.maxHp - targetUnit.hp) * 18 + (targetUnit.vp || 0);
        else score = (targetUnit.vp || 0) * 18 + (targetUnit.maxHp - targetUnit.hp) * 5 + sumUpgrades(targetUnit) * 4;
      }
      if (garrison) score = garrison.team === unit.team ? 80 : 70;
      if (objective) score = objective.owner === unit.team ? 12 : objective.owner ? 125 : 105;
      return { q, r, score };
    });
    return targets.sort((a, b) => b.score - a.score)[0] || null;
  }


  function choosePushDirection(state, source, target, options, steps, engine) {
    const scored=(options||[]).map(option=>{
      const cloneTarget={...target};
      let score=0;
      for(let i=0;i<Math.max(1,steps||1);i+=1){
        const step=engine.forcedPushStep(state,cloneTarget,option.direction);
        if(step.type==="move"){cloneTarget.q=step.q;cloneTarget.r=step.r;score+=4;continue;}
        score+=22;
        if(step.unit)score+=step.unit.team===source.team?-70:90+(step.unit.vp||0)*8;
        else if(step.garrison)score+=step.garrison.team===source.team?-60:80;
        else if(step.base||step.reason==="terrain")score+=28;
        break;
      }
      return {...option,score};
    });
    return scored.sort((a,b)=>b.score-a.score||a.q-b.q||a.r-b.r)[0]||null;
  }


  function choosePullDirection(state, source, target, options, engine) {
    // Pull is optional (up to 1). Include an explicit score-0 "do not move" choice
    // so the AI never has to cause a harmful Collision merely because Pull exists.
    const scored=(options||[]).map(option=>{
      const step=engine.forcedPushStep(state,target,option.direction);
      let score=0;
      if(step.type==="move")score=2;
      else if(step.type==="collision"){
        score=18;
        if(step.unit)score+=step.unit.team===source.team?-80:90+(step.unit.vp||0)*8;
        else if(step.garrison)score+=step.garrison.team===source.team?-70:80;
        else if(step.base||step.reason==="terrain")score+=28;
      }
      return {...option,score};
    });
    scored.push({score:0,stop:true});
    return scored.sort((a,b)=>b.score-a.score||(a.q??999)-(b.q??999)||(a.r??999)-(b.r??999))[0]||{score:0,stop:true};
  }

  function chooseUpgrade(target, defensive = false) {
    if (defensive) {
      if (target.hp <= target.maxHp * 0.5) return "shield";
      if ((target.upgrades?.speed || 0) === 0) return "speed";
      return "strength";
    }
    return ["strength", "shield", "speed"].sort((a, b) => (target.upgrades?.[b] || 0) - (target.upgrades?.[a] || 0))[0];
  }

  function attackBoostValue(state, attacker, targets, weapon, engine, extraDice=3, defense=false) {
    return targets.reduce((sum,target)=>{
      const base=attackOutcomeStats(state,attacker,target,weapon,engine);
      if(defense){
        // Expected useful prevention, with extra value for a threatened unit.
        return Math.min(2,base.expectedTaken)*10+base.killChance*(target.vp||2)*8;
      }
      const boosted=attackOutcomeStats(state,attacker,target,{...weapon,tacticStrengthBonus:(weapon.tacticStrengthBonus||0)+extraDice},engine);
      return sum+Math.max(0,boosted.usefulDamage-base.usefulDamage)*10+Math.max(0,boosted.killChance-base.killChance)*(target.vp||2)*24;
    },0);
  }

  function damageCardValue(target, rawDamage, delta, engine, state) {
    const shield=Math.max(0,(target.upgrades?.shield||0)-(target.inactiveShields||0));
    const hp=Math.max(0,target.hp||0);
    const before=Math.max(0,rawDamage-shield),after=Math.max(0,rawDamage+delta-shield);
    const swing=Math.abs(Math.min(hp,before)-Math.min(hp,after));
    const lethal=(before>=hp)!==(after>=hp);
    return swing*10+(lethal?(target.vp||2)*24+(engine.carriedObjective(state,target)?100:0):0);
  }

  function shouldUseResponse(card, context = {}) {
    if (!card) return false;
    if (card.id === "federation-shield") {
      const damage = Math.max(0, context.damage || 0);
      const activeShields = Math.max(0, context.activeShields || 0);
      const effectiveDamage = Math.max(0, context.effectiveDamage ?? (damage - activeShields));
      const hp = Number.isFinite(context.hp) ? Math.max(0, context.hp) : Infinity;
      if (effectiveDamage === 0) return false;
      return effectiveDamage >= 2 || effectiveDamage >= hp;
    }
    // Cowardly Reflex : le Guncannon ne recule que si l'ennemi qui vient de bouger le menace vraiment.
    if (card.id === "cowardly-reflex") return context.cowardThreat === true;
    if (card.id === "return-fire" || card.id === "counter-attack") return context.canAttack !== false;
    if (card.id === "shattered-formation") return context.attackerAlive !== false;
    if(card.id==="sacrificial-overload"){
      const selfDefeated=(context.attackerHp||0)<=2;
      return (context.sacrificialTargets||0)>0&&(!selfDefeated||(context.sacrificialKillVp||0)>(context.attackerVp||0));
    }
    if(card.id==="another-timeline"){
      const dice=Math.max(1,context.diceCount||1);
      const damage=Math.max(0,context.attackRollDamage??context.damage??0);
      return damage<Math.max(2,dice*0.55);
    }
    if(card.id==="breaking-blow")return (context.targets||1)>1||(context.targetUpgrades||0)>0||(context.breakingBlowValue||0)>=22;
    if(card.id==="limiter-release"||card.id==="linked-strike"||["federation-fire","underdog-strike","systematic-elimination","formative-strength"].includes(card.id))return context.attackBoostValue===undefined?true:context.attackBoostValue>=18;
    if(["interference","veteran-swing","saylas-encouragement","protective-shot","zaku-ambush-tactics","last-shooting","colony-suppression"].includes(card.id))return true;
    if(card.id==="bold-stand")return (context.challengeGain||0)>=3;
    if(card.id==="interception")return (context.challengeGain||0)>=3;
    if(card.id==="bit-shield")return context.blockValue===undefined?((context.damage||0)>=2||(context.damage||0)>=(context.hp??Infinity)):context.blockValue>=18;
    if(card.id==="strikethrough")return context.strikethroughValue===undefined?(context.damage||0)>0:context.strikethroughValue>=18;
    if(card.id==="target-reacquisition")return (context.misses||0)>=2;
    if(card.id==="grunts-guard"||["formation-defense","federation-shield-dx","zeon-fortification","defensive-matrix"].includes(card.id))return context.blockValue===undefined?((context.damage||0)>=2||(context.damage||0)>=(context.hp??Infinity)):context.blockValue>=18;
    if(card.id==="quick-block"){
      const damage=Math.max(0,context.damage||0), hp=Number.isFinite(context.hp)?context.hp:Infinity;
      return context.blockValue===undefined?(damage>=2||damage>=hp):context.blockValue>=18;
    }
    if(card.id==="neutralize")return context.attackerAlive!==false&&(context.neutralizeValue===undefined||context.neutralizeValue>=18);
    if(card.id==="iron-blooded-tenacity")return true;
    if (["iron-grip", "shield-recovery", "logistics-relay", "exploited-chaos", "n-field-defense"].includes(card.id)) return true;
    return false;
  }

  // DX01 Zeon : valeur d'1 Énergie pour une Unité qui n'en a plus. Ces Unités n'ont presque aucune source d'Énergie
  // (pas de Critique « Énergie +1 » comme Ball ou Guncannon), si bien que l'IA tirait toujours et ne pouvait plus jouer
  // Emergency Escape, Tri-Star Assault, Mine Cluster, Saturated Fire ni Push Through. Comparée au score d'attaque :
  // une attaque faible cède la place à une Recharge.
  function energyValue(state, unit, engine) {
    if (!unit || unit.zone !== "board" || (unit.energy || 0) > 0) return 0;
    const id = unit.originalId || unit.id;
    const foes = engine.livingEnemies(state, unit);
    const near = range => foes.some(foe => engine.distance(unit, foe) <= range);
    if (id === "zeong" && !unit.zeongHead) return 18 + (unit.hp <= 8 ? 16 : 0) + (near(5) ? 6 : 0);
    if (id === "rick-dom") return near(6) ? 20 : 8;
    if (id === "zaku-minelayer") return (unit.spaceMines || 0) > 0 && near(7) ? 24 : 6;
    if (id === "oggo") return foes.filter(foe => engine.distance(unit, foe) <= 4).length >= 2 ? 14 : 4;
    if (id === "zaku-i") return near(3) ? 10 : 4;
    return 0;
  }

  const api = { energyValue, attackOutcomeStats, hardOn, strategicContext, strategicPrimary, attackBoostValue, damageCardValue, attacksFrom, tacticAttacksFrom, chooseAttack, positionScore, chooseMove, chooseObjectiveMove, objectiveOpportunityAt, commandTacticScore, chooseCommandTactic, chooseModeTarget, choosePushDirection, choosePullDirection, chooseUpgrade, shouldUseResponse };
  root.GA_AI = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
