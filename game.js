(function () {
  "use strict";
  const D = window.GA_DATA;
  const E = window.GA_ENGINE;
  const A = window.GA_AI;
  const $ = selector => document.querySelector(selector);
  let state;
  let mode = null;
  let pendingAttack = null;
  let lastDice = null;
  let menuOpen = false;
  let menuView = "main";
  let menuPlacement = "right";
  let diceAnimationTimer = null;
  let diceRollInterval = null;
  let activationResumeTimer = null;
  let transitionBusy = false;
  let gameEpoch = 0;
  let matchMode = "hotseat";
  let matchAiMode = "normal";
  let humanTeam = null;
  let aiTeam = null;
  let matchFactions = { fed:"fed", zeon:"zeon" };
  let pendingResume = null;
  let pendingDaily = null; // date du défi du jour en cours de lancement
  let selectedScenarioId = D.map?.id || "sleeping-leviathan";
  let aiThinkingTimer = null;
  let aiBusy = false;
  let aiPerforming = false;
  let aiPreferredTargetKey = null;
  let aiResponsePending = false;
  let aiEffectPending = false;
  let attackTargetingBusy = false;
  let targetingFxTimer = null;
  let targetingFxFrame = null;
  let targetingFxFailsafeTimer = null;
  let targetingFxGroup = null;
  let targetingFxCompletion = null;
  let movementDraft = null;
  let advanceUndo = null;
  let responseModalRestoreFocus = null;
  let soundMuted = false;
  const MUTE_KEY = "ga.muted.v1"; // son coupé depuis l’écran titre ou le menu audio, mémorisé entre les visites
  let losInspection = { enabled:false };
  const AI_PACE = Object.freeze({ firstTurn: 1450, turnStart: 1200, target: 650, poll: 900, between: 620, finish: 820 });
  const AI_WATCHDOG_ATTEMPTS = 12;

  function activeUnit() { return state.units.find(unit => unit.id === state.activeUnitId); }
  function commandUsageMap() {
    const activation=state?.activation;
    if(!activation)return {};
    if(!activation.commandUsed||typeof activation.commandUsed!=="object"||Array.isArray(activation.commandUsed))activation.commandUsed={};
    return activation.commandUsed;
  }
  function commandAbilityUsed(ability) { return !!(ability?.id&&commandUsageMap()[ability.id]); }
  function hasPendingAttackOpportunity(unit) {
    if(!state?.activation?.actionUsed)return true;
    // Checkmate can still matter after the Primary Action if Red Comet can still
    // make Crimson Execution's free Heat Hawk attack in this activation.
    if(unit?.id==="red-comet-zaku"){
      const owner=unit.team;
      const crimsonReady=state.hands?.[owner]?.includes("crimson-execution")&&!state.usedTactics?.has(`${owner}:crimson-execution`)&&!state.activation.tacticUsed?.[owner];
      if(crimsonReady)return true;
    }
    return false;
  }
  function attackPrepCommandExpired(unit,ability) {
    return ["full-power","checkmate","mazin-power","machu-kira-kira","nyaan-focus"].includes(ability?.id)&&!hasPendingAttackOpportunity(unit);
  }
  function canUseCommandAbility(unit,ability) { return !!ability&&!commandAbilityUsed(ability)&&unit.energy>=Math.max(0,ability.energy||0)&&!attackPrepCommandExpired(unit,ability); }
  function pendingMovementEnergyGain(unit) {
    const draft=movementDraft;
    if(!unit||!draft?.placed||draft.unitId!==unit.id)return 0;
    return state?.energy?.some(item=>item.q===unit.q&&item.r===unit.r)?1:0;
  }
  function canUseCommandAbilityFromMenu(unit,ability) {
    if(!ability||commandAbilityUsed(ability)||attackPrepCommandExpired(unit,ability))return false;
    return unit.energy+pendingMovementEnergyGain(unit)>=Math.max(0,ability.energy||0);
  }
  function commandEnergyLabel(unit,ability) {
    const cost=Math.max(0,ability?.energy||0);
    if(!cost)return "COMMANDEMENT";
    const pending=pendingMovementEnergyGain(unit);
    return pending&&unit.energy<cost&&unit.energy+pending>=cost?`⚡${cost} · APRÈS DÉPLACEMENT`:`⚡${cost}`;
  }
  function clearAdvanceUndo(unit=null) {
    if(!advanceUndo)return false;
    if(unit&&advanceUndo.unitId!==unit.id)return false;
    advanceUndo=null;
    return true;
  }
  function captureAdvanceUndo(unit,draft) {
    if(!unit||!draft||draft.movementType!=="advance"||draft.origin?.zone!=="board"||isAiTeam(unit.team))return null;
    return {
      unitId:unit.id,
      origin:{q:draft.origin.q,r:draft.origin.r,zone:draft.origin.zone},
      energy:unit.energy,
      upgrades:{...unit.upgrades},
      inactiveShields:unit.inactiveShields||0,
      nextAt:unit.nextAt,
      activation:{
        advanced:!!(draft.activationBefore?.advanced),
        actionUsed:!!(draft.activationBefore?.actionUsed),
        timelineSpent:Number(draft.activationBefore?.timelineSpent)||0
      },
      objectives:(state.objectives||[]).map(item=>({...item})),
      energyTokens:(state.energy||[]).map(item=>({...item})),
      upgradeTokens:(state.upgrades||[]).map(item=>({...item})),
      log:[...(state.log||[])],
      justDeployedUnitId:state.justDeployedUnitId
    };
  }
  function canUndoAdvance(unit) {
    return !!(advanceUndo&&unit&&advanceUndo.unitId===unit.id&&state?.activeUnitId===unit.id&&unit.zone==="board"&&!movementDraft&&!mode&&!attackResolutionBusy());
  }
  function undoAdvanceMove() {
    const unit=activeUnit();
    if(!canUndoAdvance(unit))return false;
    const snapshot=advanceUndo;
    advanceUndo=null;
    unit.q=snapshot.origin.q;unit.r=snapshot.origin.r;unit.zone=snapshot.origin.zone;
    unit.energy=snapshot.energy;unit.upgrades={...snapshot.upgrades};unit.inactiveShields=snapshot.inactiveShields;unit.nextAt=snapshot.nextAt;
    if(snapshot.objectives)state.objectives=snapshot.objectives.map(item=>({...item}));
    state.energy=snapshot.energyTokens.map(item=>({...item}));
    state.upgrades=snapshot.upgradeTokens.map(item=>({...item}));
    state.activation.advanced=snapshot.activation.advanced;
    state.activation.actionUsed=snapshot.activation.actionUsed;
    state.activation.timelineSpent=snapshot.activation.timelineSpent;
    state.justDeployedUnitId=snapshot.justDeployedUnitId;
    state.log=[...snapshot.log];
    mode=null;menuOpen=true;menuView="main";
    addLog(`${unit.name} utilise ANNULER LE DÉPLACEMENT — annule l’Avancée et revient à la position d’origine`);
    renderAll();
    focusCameraOnUnit(unit);
    return true;
  }
  function markCommandAbilityUsed(ability) { if(ability?.id)commandUsageMap()[ability.id]=true; }
  function factionForSide(team) { return state?.factions?.[team] || matchFactions[team] || team; }
  function teamMeta(team) { return D.teams[factionForSide(team)] || D.teams[team]; }
  function teamName(team) { return teamMeta(team).name; }
  const SIDE_COLORS = Object.freeze({ blue:"#36b7ff", red:"#ff405a" });
  function sidePalette(team) { return E.matchSidePalette(state?.factions||matchFactions,team); }
  // Mode daltonien : Zeon passe en orange (bien distinct du bleu) et chaque camp reçoit une forme propre (CSS body.cb).
  const CB_KEY="ga.colorblind";
  let colorblindMode=(()=>{try{return localStorage.getItem(CB_KEY)==="1";}catch{return false;}})();
  const CB_SIDE_COLORS=Object.freeze({ blue:"#3c9dff", red:"#ff9a1f" });
  function sideColor(team) { return (colorblindMode?CB_SIDE_COLORS:SIDE_COLORS)[sidePalette(team)]; }
  function applyColorblindMode(){document.body.classList.toggle("cb",colorblindMode);const b=$("#cb-btn");if(b){b.setAttribute("aria-pressed",String(colorblindMode));b.title=colorblindMode?"Mode daltonien activé — cliquer pour le désactiver":"Activer le mode daltonien (formes en plus des couleurs)";}}
  function setColorblindMode(on){colorblindMode=!!on;try{localStorage.setItem(CB_KEY,colorblindMode?"1":"0");}catch{}applyColorblindMode();if(state)renderAll();}
  // Icônes vectorielles des boutons : les caractères (🔊, ⬡, ◐…) dépendent des polices de chaque appareil et se décentraient.
  const UI_ICON_INLINE=k=>`<svg class="ui-icon ui-icon-inline" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${({warn:`<path d="M12 4L21 19.5H3z"/><path d="M12 10v4.2"/><circle cx="12" cy="17" r="1.1" fill="currentColor" stroke="none"/>`,chevDown:`<path d="M6.5 9.5L12 15l5.5-5.5"/>`,chevLeft:`<path d="M14.5 6.5L9 12l5.5 5.5"/>`,chevRight:`<path d="M9.5 6.5L15 12l-5.5 5.5"/>`,refresh:`<path d="M19 12a7 7 0 1 1-2.1-5"/><path d="M19.4 4.4v3.9h-3.9"/>`,close:`<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>`,undo:`<path d="M9 14L4.5 9.5 9 5"/><path d="M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3"/>`,check:`<path d="M5 12.5l4.5 4.5L19 7.5"/>`})[k]}</svg>`;
  const UI_ICONS={sound:`<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 9.5h3.6L11.5 6v12l-4.4-3.5H3.5z" fill="currentColor"/><path d="M15 9.2a4 4 0 0 1 0 5.6M17.8 6.6a7.6 7.6 0 0 1 0 10.8"/></svg>`,mute:`<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 9.5h3.6L11.5 6v12l-4.4-3.5H3.5z" fill="currentColor"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/></svg>`};
  function addLog(message) { state.log.unshift(message); state.log = state.log.slice(0, 14); if (typeof window !== "undefined" && window.__gaTrace) { const used=/capacité de Commandement (.+)$/.exec(message); if (used) { const tally=(window.__gaAbilities ||= {}); tally[used[1]]=(tally[used[1]]||0)+1; } window.__gaTrace.push(message); if (window.__gaTrace.length > 400) window.__gaTrace.shift(); } }
  function totalUpgrades(unit) { return Object.values(unit.upgrades).reduce((a,b) => a+b, 0); }
  function getTactic(id,ownerTeam=null) {
    const card=D.tactics.find(item => item.id === id);
    return card&&ownerTeam?{...card,ownerTeam}:card;
  }
  function tacticOwner(card,fallback=null) { return card?.ownerTeam||fallback||activeUnit()?.team; }
  function factionHasTactic(side,id) { return E.tacticCardIds(factionForSide(side)).includes(id); }
  function isUsed(id,team=null) { return team ? state.usedTactics.has(`${team}:${id}`) : ["fed","zeon"].some(side=>state.usedTactics.has(`${side}:${id}`)); }
  function inHand(team,id) { return state.hands?.[team]?.includes(id); }
  function responseCardReady(team,id) {
    return !!team&&factionHasTactic(team,id)&&inHand(team,id)&&!isUsed(id,team)&&!state.activation.tacticUsed[team];
  }

  // EX-02 selections are explicit effects, not standard movement or extra activations.
  // Scope the Newtype lock to the attack resolution, including nested movement/defeat Responses.
  function uniCombatBlocked(team){return (state.uniCombatScopes||[]).some(scope=>E.responsesBlocked(scope.attacker,scope.targets,team));}
  function uniScopedOptions(attacker,targets,options){
    if(options.uniScoped||![attacker,...targets].some(u=>(u?.originalId||u?.id)==="unicorn-gundam"))return options;
    const scope={attacker,targets};(state.uniCombatScopes||(state.uniCombatScopes=[])).push(scope);let finished=false;
    return {...options,uniScoped:true,onComplete:()=>{if(finished)return;finished=true;state.uniCombatScopes=(state.uniCombatScopes||[]).filter(x=>x!==scope);options.onComplete?.();}};
  }
  function uniInRange(actor,target,range){return E.distance(actor,target)<=range&&E.hasLineOfSight(state,actor,target);}
  function uniTargets(unit){return state.units.filter(t=>t!==unit&&t.zone==="board"&&uniInRange(unit,t,3));}
  function uniType(unit,id){return (unit?.originalId||unit?.id)===id;}
  function uniRouteTargets(unit,label){return label==="Critical Rescue"?state.garrisons.filter(g=>g.team===unit.team&&!g.kyciliaPost):uniType(unit,"delta-plus")?E.allEnemies(state,unit):[];}
  // Route planning for Blitzing Slash is optional; normal Move/Dash keeps the
  // shared destination selection and preview flow. Energy can be picked up at the endpoint.
  function uniCanPlanBlitz(unit,original){
    return uniType(unit,"delta-plus")&&!isAiTeam(unit.team)&&!uniCombatBlocked(unit.team)&&original?.type==="move"&&original.targets.size>0&&E.allEnemies(state,unit).length>0&&(unit.energy>0||state.energy.some(h=>original.targets.has(E.key(h.q,h.r))));
  }
  function uniRouteMode(unit,original){
    const path=[{q:unit.q,r:unit.r}];mode={...original,type:"uni-path",original,path,pathCost:0};uniRefreshPath(unit);menuOpen=true;renderAll();return true;
  }
  function uniRefreshPath(unit){
    const opts=mode.original.reachOptions||{};const steps=E.pathSteps(state,unit,mode.path,mode.original.allowance,opts);
    mode.steps=steps;mode.targets=new Set(steps.map(h=>E.key(h.q,h.r)));mode.affected=E.pathAdjacentTargets(mode.path,uniRouteTargets(unit,mode.original.label));
    const end=mode.path.at(-1);mode.canEnd=mode.path.length>1&&mode.original.targets.has(E.key(end.q,end.r));
  }
  function uniPathClick(q,r){const unit=modeUnit(),step=mode.steps.find(h=>h.q===q&&h.r===r);if(!step)return;mode.path.push({q,r});mode.pathCost=step.cost;uniRefreshPath(unit);renderAll();}
  function uniPathBack(){if(mode.path.length<=1)return;const unit=modeUnit();mode.path.pop();let cost=0;for(let i=1;i<mode.path.length;i++){const next=mode.path[i];cost=E.pathSteps(state,unit,mode.path.slice(0,i),mode.original.allowance,mode.original.reachOptions||{}).find(h=>h.q===next.q&&h.r===next.r)?.cost||0;}mode.pathCost=cost;uniRefreshPath(unit);renderAll();}
  function uniPathConfirm(){if(!mode?.canEnd)return;const {path,original}=mode,end=path.at(-1);mode=original;mode.selectedPath=path;completeMove(end.q,end.r);}
  function uniPathNormal(){if(mode?.type!=="uni-path"||mode.original.label==="Critical Rescue")return;mode=mode.original;menuOpen=true;renderAll();}
  function uniPathCancel(){const original=mode.original;mode=null;menuOpen=true;menuView=original.returnMenu||"main";original.onCancel?.();renderAll();}
  function uniChooseRoute(unit,original,q,r){
    const opts=original.reachOptions||{},destination={q,r};
    if(original.label==="Critical Rescue"||(uniType(unit,"delta-plus")&&isAiTeam(unit.team)&&unit.energy>0&&!uniCombatBlocked(unit.team)))return E.bestMovementPath(state,unit,original.allowance,opts,destination,uniRouteTargets(unit,original.label))||E.shortestMovementPath(state,unit,original.allowance,opts,destination);
    return E.shortestMovementPath(state,unit,original.allowance,opts,destination);
  }
  function uniBlitz(unit,path,done){
    if(!uniType(unit,"delta-plus")||unit.zone!=="board"||unit.energy<1||uniCombatBlocked(unit.team)){done();return;}
    const targets=E.pathAdjacentTargets(path,E.allEnemies(state,unit));if(!targets.length){done();return;}
    const play=()=>{clearAdvanceUndo(unit);unit.energy--;addLog(`Blitzing Slash : Dégâts 1 × ${targets.length}`);const queue=targets.slice().sort((a,b)=>Number(b.entityType==="rws")-Number(a.entityType==="rws"));const next=()=>{const t=queue.shift();if(!t){renderAll();done();return;}if(t.weapons&&t.zone!=="board"||t.entityType==="rws"&&t.zone!=="board"||!t.weapons&&!t.entityType&&!state.garrisons.includes(t)){next();return;}exDeal(unit,t,1,"Blitzing Slash",next);};next();};
    clearAdvanceUndo(unit);if(isAiTeam(unit.team)){play();return;}
    exChoose(unit.team,[{name:`Dégâts 1 × ${targets.length} (${targets.map(t=>t.name||"Garnison").join(", ")})`}],"Blitzing Slash · Énergie 1",play,done);
  }
  function uniSupply(unit,done){if(!uniType(unit,"torohachi")||unit.zone!=="board"||uniCombatBlocked(unit.team)){done();return;}const play=()=>{grantUpgrade(unit,"shield",1);addLog("Supply : Amélioration Bouclier +1");renderAll();done();};if(isAiTeam(unit.team)){play();return;}exChoose(unit.team,[{name:"Amélioration Bouclier +1"}],"Supply · Après Secours",play,done);}
  function uniRescuePath(unit,path,done){
    const targets=E.pathAdjacentTargets(path,state.garrisons.filter(g=>g.team===unit.team&&!g.kyciliaPost));const next=()=>{const target=targets.shift();if(!target||unit.zone!=="board"){renderAll();done();return;}if(!state.garrisons.includes(target)){next();return;}state.garrisons=state.garrisons.filter(g=>g!==target);state.vp[unit.team]+=D.rules.rescue.vp;E.recordGarrisonRescue(state,unit);addLog(`Critical Rescue : +${D.rules.rescue.vp} PV`);uniSupply(unit,next);};next();
  }
  function uniUpgradeChoice(unit,types,label,done,skip=null){exChoose(unit.team,types.map(type=>({name:frUpgradeLabel(type),type})),label,x=>done(x.type),skip,x=>x.name,x=>A.chooseUpgrade(unit,false)===x.type?2:1);}
  function uniTransfer(unit,target,spend){
    const types=["shield","speed","strength"],initial={...unit.upgrades},totals=Object.fromEntries(types.map(t=>[t,(unit.upgrades[t]||0)+(target.upgrades[t]||0)])),draft={...initial};
    const apply=()=>{
      // Livret p.37 : un Bouclier qui change d'Unité est réactivé. Chacun garde l'état de ses propres Boucliers ;
      // ceux qu'il cède partent face cachée d'abord (les jetons reçus arrivent face visible).
      const keepInactive=(who,before,after)=>Math.max(0,Math.min(after,(who.inactiveShields||0)-Math.max(0,before-after)));
      const unitBefore=unit.upgrades.shield||0,targetBefore=target.upgrades.shield||0;spend();
      for(const t of types){unit.upgrades[t]=draft[t];target.upgrades[t]=totals[t]-draft[t];}
      unit.inactiveShields=keepInactive(unit,unitBefore,unit.upgrades.shield||0);target.inactiveShields=keepInactive(target,targetBefore,target.upgrades.shield||0);addLog(`Material Transfer : ${unit.name} ↔ ${target.name}`);closeModal();renderAll();};
    if(isAiTeam(unit.team)){draft.strength=0;draft.speed=Math.min(1,totals.speed);draft.shield=Math.min(2,totals.shield);apply();return;}
    const modal=ensureModal();const render=()=>{modal.innerHTML=`<div class="modal-card"><span class="eyebrow">TRANSFERT DE MATÉRIEL</span><h2>${unit.name} ↔ ${target.name}</h2><p>Répartissez les Améliorations sans changer le total de chaque type</p>${types.map(t=>`<div class="modal-actions"><button class="action-btn" data-transfer="${t}:1" ${draft[t]>=totals[t]?"disabled":""} aria-label="Vers ${unit.name}">${UI_ICON_INLINE("chevLeft")}</button><span>${draft[t]} · ${frUpgradeLabel(t)} · ${totals[t]-draft[t]}</span><button class="action-btn" data-transfer="${t}:-1" ${draft[t]<=0?"disabled":""} aria-label="Vers ${target.name}">${UI_ICON_INLINE("chevRight")}</button></div>`).join("")}<div class="modal-actions"><button class="primary-btn" data-transfer-confirm>Confirmer</button><button class="action-btn" data-transfer-cancel>Annuler</button></div></div>`;modal.classList.add("show");lockResolutionModal(modal);modal.querySelectorAll("[data-transfer]").forEach(b=>b.onclick=()=>{const [t,d]=b.dataset.transfer.split(":");draft[t]=Math.max(0,Math.min(totals[t],draft[t]+Number(d)));render();});modal.querySelector("[data-transfer-confirm]").onclick=apply;modal.querySelector("[data-transfer-cancel]").onclick=()=>{closeModal();renderAll();};};render();
  }
  function uniCommandIssue(card,unit){
    if(card.id==="full-system-burn"&&!unit.londoBell)return "Londo Bell uniquement";
    if(card.id==="special-ops"&&!state.units.some(t=>t.team===unit.team&&t.zone==="board"&&t.londoBell))return "Aucune Unité Londo Bell sur le champ de bataille";
    if(card.id==="psycho-frame-overload"&&(!totalUpgrades(unit)||!E.allEnemies(state,unit).some(t=>uniInRange(unit,t,2))))return "Aucun ennemi / aucune Amélioration éligible";
    if(card.id==="swift-appropriation"&&!uniTargets(unit).some(t=>t.energy||totalUpgrades(t)))return "Aucune Unité éligible";
    if(card.id==="critical-rescue"&&!E.reachable(state,unit,5).size)return "Aucun déplacement légal";
    return "";
  }
  function uniUseTactic(card,unit){
    if(uniCommandIssue(card,unit))return;const commit=()=>markCommand(card),types=["shield","speed","strength"];
    if(card.id==="psycho-frame-overload"){exChoose(unit.team,E.allEnemies(state,unit).filter(t=>uniInRange(unit,t,2)),card.name,t=>{commit();exDeal(unit,t,totalUpgrades(unit),card.name,()=>renderAll());},()=>renderAll(),t=>t.name||"Garnison",exEnemyScore);return;}
    if(card.id==="critical-rescue"){startMoveFor(unit,5,0,card.name,moved=>{if(!moved)return;commit();const path=unit.lastMovePath||[{q:unit.q,r:unit.r}];afterUnitMove(unit,"tactic",()=>uniRescuePath(unit,path,()=>renderAll()),moved);},{pathTracking:true});return;}
    if(card.id==="swift-appropriation"){exChoose(unit.team,uniTargets(unit).filter(t=>t.energy||totalUpgrades(t)),card.name,t=>{const eligible=types.filter(k=>t.upgrades[k]>0);const take=k=>{commit();if(t.energy>0){t.energy--;unit.energy++;}if(k){t.upgrades[k]--;if(k==="shield"&&t.inactiveShields>t.upgrades.shield)t.inactiveShields--; /* p.37 : le Bouclier pris arrive actif */grantUpgrade(unit,k,1);}renderAll();};if(eligible.length)uniUpgradeChoice(unit,eligible,card.name,take,()=>renderAll());else take(null);},()=>renderAll(),t=>`${t.name} · É${t.energy} · A${totalUpgrades(t)}`,t=>Number(t.team!==unit.team)*10+totalUpgrades(t)+t.energy);return;}
    if(card.id==="on-site-integration"){uniUpgradeChoice(unit,types,card.name,t=>{commit();grantUpgrade(unit,t,1);renderAll();},()=>renderAll());return;}
    if(card.id==="salvage-systems"){commit();unit.hp=Math.min(unit.maxHp,unit.hp+3);if(unit.hp===unit.maxHp)unit.energy++;renderAll();return;}
    if(card.id==="full-system-burn"){commit();unit.movementBonus=(unit.movementBonus||0)+3;unit.temporaryHover=true;renderAll();return;}
    if(card.id==="special-ops"){
      const allies=state.units.filter(t=>t.team===unit.team&&t.zone==="board"&&t.londoBell),draft=[];const choose=()=>{const remaining=allies.filter(t=>!draft.some(x=>x.unit===t)),available=types.filter(t=>!draft.some(x=>x.type===t));const finish=()=>{if(draft.length){commit();draft.forEach(x=>grantUpgrade(x.unit,x.type,1));}renderAll();};if(!remaining.length||!available.length||draft.length>=3){finish();return;}exChoose(unit.team,remaining,card.name,t=>uniUpgradeChoice(t,available,card.name,k=>{draft.push({unit:t,type:k});choose();},choose),finish,t=>t.name,t=>t.vp);};choose();return;
    }
  }
  function uniOfferSynchrony(attacker,targets,weapon,done){
    if(E.responsesBlocked(attacker,targets,attacker.team)){done();return;}
    const sources=state.units.filter(u=>uniType(u,"unicorn-gundam")&&u!==attacker&&u.team===attacker.team&&u.zone==="board"&&u.energy>0&&u.upgrades.strength>0&&uniInRange(u,attacker,3));
    if(!sources.length){done();return;}
    exChoose(attacker.team,sources,"Psycho-Frame Synchrony · Énergie 1",u=>{u.energy--;weapon.tacticStrengthBonus=(weapon.tacticStrengthBonus||0)+u.upgrades.strength;addLog(`Psycho-Frame Synchrony : Force +${u.upgrades.strength}`);renderAll();done();},done,u=>`${u.name} +${u.upgrades.strength}`,u=>u.upgrades.strength);
  }
  function uniReacquisition(attacker,defender,weapon,result,done){
    if(!result||result.reacquisitionOffered){done();return;}result.reacquisitionOffered=true;
    const targets=result.sharedThreshold?(attacker.lastAoeTargets||[defender]):[defender];
    if(!state.hands?.[attacker.team]?.includes("target-reacquisition")||E.responsesBlocked(attacker,targets,attacker.team)||!responseCardReady(attacker.team,"target-reacquisition")){done();return;}
    const classifications=targets.map(t=>E.attackResultFromDice(state,attacker,t,weapon,result.dice).results);
    const choices=result.dice.map((d,i)=>i).filter(i=>classifications.every(r=>r[i]==="miss"));if(!choices.length){done();return;}
    const card=getTactic("target-reacquisition",attacker.team),apply=indices=>{if(!indices.length){done();return;}useResponse(card);const dice=[...result.dice];indices.forEach(i=>dice[i]=Math.floor(Math.random()*10)+1);const fresh=E.attackResultFromDice(state,attacker,defender,weapon,dice,{criticalEffectsDisabled:result.criticalEffectsDisabled});Object.assign(result,{dice:fresh.dice,results:fresh.results,hits:fresh.hits,criticals:fresh.criticals,damage:fresh.damage,criticalBonusDamage:fresh.criticalBonusDamage});if(result.sharedThreshold)result.aoeDisplay=sharedAoeDiceDisplay(attacker,weapon,result.dice,targets);if(indices.length>=3&&state.tacticDecks[attacker.team].length){state.hands[attacker.team].push(state.tacticDecks[attacker.team].shift());addLog("Target Reacquisition : Pioche 1");}lastDice=result;addLog(`Target Reacquisition : Relance ${indices.length}`);renderAll();showDiceRoll(result,"TARGET REACQUISITION",done,{sharedThreshold:!!result.sharedThreshold,aoeDisplay:result.aoeDisplay,manualClose:!isAiTeam(attacker.team),aiRoll:isAiTeam(attacker.team)});};
    openResponse([card],()=>{closeModal();if(isAiTeam(attacker.team)){apply(choices);return;}const selected=new Set(choices),modal=ensureModal();modal.innerHTML=`<div class="modal-card newtype-modal"><h2>Target Reacquisition</h2><p>Choisissez les Ratés à relancer</p><div class="reroll-picker">${choices.map(i=>`<button class="selected" data-reacq="${i}"><span class="die miss">${result.dice[i]}</span><small>Dé ${i+1}</small></button>`).join("")}</div><div class="modal-actions"><button class="primary-btn" data-reacq-confirm>Confirmer la relance</button><button class="action-btn" data-reacq-cancel>Annuler</button></div></div>`;modal.classList.add("show");lockResolutionModal(modal);modal.querySelectorAll("[data-reacq]").forEach(b=>b.onclick=()=>{const i=Number(b.dataset.reacq);if(selected.has(i))selected.delete(i);else selected.add(i);b.classList.toggle("selected",selected.has(i));});modal.querySelector("[data-reacq-confirm]").onclick=()=>{closeModal();apply([...selected]);};modal.querySelector("[data-reacq-cancel]").onclick=()=>{closeModal();done();};},done,{misses:choices.length,damage:result.damage});
  }
  function exUnitId(unit){return unit?.originalId||unit?.id;}
  function exChoose(owner,options,label,onChoose,onSkip=null,format=x=>x.name||`${x.q},${x.r}`,score=x=>0){
    if(!options.length){if(onSkip)onSkip();return false;}
    if(isAiTeam(owner)){const sorted=options.slice().sort((a,b)=>score(b)-score(a));onChoose(sorted[0]);return true;}
    const modal=ensureModal();modalOwnerTeam=owner;
    modal.innerHTML=`<div class="modal-card"><span class="eyebrow">${label}</span><h2>Choisir</h2><div class="modal-actions">${options.map((x,i)=>`<button class="primary-btn" data-ex-choice="${i}">${format(x)}</button>`).join("")}${onSkip?'<button class="action-btn" data-ex-skip>‹ Retour / Passer</button>':""}</div></div>`;
    modal.classList.add("show");lockResolutionModal(modal);
    modal.querySelectorAll("[data-ex-choice]").forEach(btn=>btn.addEventListener("click",()=>{closeModal();onChoose(options[Number(btn.dataset.exChoice)]);}));
    modal.querySelector("[data-ex-skip]")?.addEventListener("click",()=>{closeModal();onSkip();});return true;
  }
  // Choix de plusieurs éléments (« any number of… ») : cases à cocher, puis Confirmer. L'IA prend aiPick(options).
  function exChooseSubset(owner,options,label,onConfirm,onSkip=null,format=x=>x.name||`${x.q},${x.r}`,initial=options=>options,aiPick=initial){
    if(!options.length){if(onSkip)onSkip();return false;}
    if(isAiTeam(owner)){onConfirm(aiPick(options));return true;}
    const chosen=new Set(initial(options).map(x=>options.indexOf(x)).filter(i=>i>=0));
    const modal=ensureModal();modalOwnerTeam=owner;
    const render=()=>{
      modal.innerHTML=`<div class="modal-card"><span class="eyebrow">${label}</span><h2>Choisissez (plusieurs possibles)</h2><div class="modal-actions">${options.map((x,i)=>`<button class="action-btn ${chosen.has(i)?"selected":""}" aria-pressed="${chosen.has(i)}" data-ex-toggle="${i}">${chosen.has(i)?UI_ICON_INLINE("check")+" ":""}${format(x)}</button>`).join("")}</div><div class="modal-actions"><button class="primary-btn" data-ex-confirm>Confirmer (${chosen.size})</button>${onSkip?'<button class="action-btn" data-ex-skip>‹ Retour / Passer</button>':""}</div></div>`;
      modal.querySelectorAll("[data-ex-toggle]").forEach(btn=>btn.addEventListener("click",()=>{const i=Number(btn.dataset.exToggle);if(chosen.has(i))chosen.delete(i);else chosen.add(i);render();}));
      modal.querySelector("[data-ex-confirm]").addEventListener("click",()=>{closeModal();onConfirm(options.filter((_,i)=>chosen.has(i)));});
      modal.querySelector("[data-ex-skip]")?.addEventListener("click",()=>{closeModal();onSkip();});
    };
    render();modal.classList.add("show");lockResolutionModal(modal);return true;
  }
  function exSelectHex(actor,cells,label,onChoose,onCancel=null,score=null,previewRws=null){
    if(!cells.length){if(onCancel)onCancel();return false;}
    if(isAiTeam(actor.team)){const choice=cells.slice().sort((a,b)=>(score?score(b)-score(a):A.positionScore(state,actor,b.q,b.r,D,E)-A.positionScore(state,actor,a.q,a.r,D,E)))[0];onChoose(choice);return true;}
    mode={type:"ex-hex",unitId:actor.id,targets:new Set(cells.map(h=>E.key(h.q,h.r))),hint:label,callback:onChoose,onCancel,required:!onCancel,returnMenu:"main",previewRws,previewHex:null};menuOpen=true;renderAll();return true;
  }
  // Selecting an RWS destination is a draft; only Confirm invokes the effect.
  function exPickHex(q,r){
    if(mode?.type!=="ex-hex"||!mode.targets.has(E.key(q,r)))return false;
    if(mode.previewRws){mode.previewHex={q,r};renderAll();return true;}
    const cb=mode.callback;mode=null;cb({q,r});renderAll();return true;
  }
  function exConfirmRwsMove(){
    if(mode?.type!=="ex-hex"||!mode.previewRws||!mode.previewHex)return false;
    const draft=mode,hex=draft.previewHex;
    if(!draft.targets.has(E.key(hex.q,hex.r))||!E.emptyHex(state,hex.q,hex.r)){draft.previewHex=null;renderAll();return false;}
    mode=null;draft.callback(hex);renderAll();return true;
  }
  function exAdjustRwsMove(){
    if(mode?.type!=="ex-hex"||!mode.previewRws)return false;
    mode.previewHex=null;renderAll();return true;
  }
  function exCancelRwsMove(){
    if(mode?.type!=="ex-hex"||!mode.previewRws||mode.required)return false;
    const onCancel=mode.onCancel,back=mode.returnMenu||"main";
    mode=null;menuOpen=true;menuView=back;onCancel?.();renderAll();return true;
  }
  function exEnemyScore(target){return (target.hp===1?30:0)+(target.vp||2)*3+Math.max(0,(target.maxHp||1)-target.hp);}
  function exDeal(source,target,amount,label,done=()=>{}){
    if(target.entityType==="rws"||!target.weapons){damageGarrison(source,target,amount,label);renderAll();done();return;}
    if(target.zone!=="board"){done();return;}
    damageUnitResolved(source,target,amount,label,"ability",done);
  }
  function exAdjacentDamage(actor,rws,includeAll,label,done){
    if(rws.zone!=="board"){done();return;}
    const targets=(includeAll?E.allEnemies(state,rws):E.livingEnemies(state,rws)).filter(t=>E.distance(rws,t)===1);
    if(!targets.length){done();return;}
    exChoose(actor.team,targets,label,t=>exDeal(rws,t,1,label,done),null,t=>t.name||"Garnison",exEnemyScore);
  }
  function exDroneResponse(actor,rws,done){
    if(rws.rwsType!=="isvara"||rws.zone!=="board"||uniCombatBlocked(rws.team)){done();return;}
    const targets=E.livingEnemies(state,rws).filter(t=>E.distance(rws,t)===1);
    if(!targets.length){done();return;}
    exChoose(rws.team,targets,`BEAM SABER DRONES · ${rws.team==="fed"?"JOUEUR 1":"JOUEUR 2"} · RÉACTION · DÉGÂTS 1`,target=>{
      addLog(`Beam Saber Drones · RÉACTION : ${target.name} · Dégâts 1`);
      exDeal(rws,target,1,"Beam Saber Drones",()=>{renderAll();done();});
    },done,t=>`${t.name} · Dégâts 1`,exEnemyScore);
  }
  function exPlacementScore(actor,rws,h){
    const friends=state.units.filter(u=>u.team===rws.team&&u.zone==="board"), foes=E.livingEnemies(state,rws);
    const nearFriends=friends.filter(u=>E.distance(u,h)===1).length,nearFoes=foes.filter(u=>E.distance(u,h)===1).length;
    const distanceToFoe=foes.length?Math.min(...foes.map(u=>E.distance(u,h))):9;
    const distanceToFriend=friends.length?Math.min(...friends.map(u=>E.distance(u,h))):9;
    let value=rws.rwsType==="bit-stave"?nearFriends*16+nearFoes*2-distanceToFriend:nearFoes*18+nearFriends*2-distanceToFoe;
    if(rws.team!==actor.team)value=-value-nearFoes*12;return value;
  }
  // Operation Gravedigger — COMMAND accordé par les Fusion Charges : poser jusqu'à 2 charges à Portée 3.
  function fusionPlacementScore(unit,h){
    const foes=E.livingEnemies(state,unit);
    let value=0;
    for(const foe of foes){const d=E.distance(foe,h);value+=d<=1?3:d<=3?12-d:d<=5?3:0;}
    for(const o of state.objectives||[])if(!o.carrierId&&E.distance(o,h)<=1)value+=o.owner===unit.team?4:9;
    for(const c of state.fusionCharges||[])if(E.distance(c,h)<=1)value-=6;
    return value;
  }
  // kind "fusion" (Gravedigger) ou "mine" (Zaku Minelayer — Mine Cluster) ; onFirst est appelé à la première pose (paiement).
  function useFusionCharges(unit,onDone=()=>{menuOpen=true;renderAll();},kind="fusion",onFirst=null){
    let placed=0;const label=kind==="mine"?"Space Mine":"Fusion Charge";
    const finish=()=>{if(placed&&kind==="fusion")state.activation.fusionUsed=true;onDone();};
    const step=()=>{
      const cells=E.fusionChargeDestinations(state,unit,kind);
      if(placed>=2||!cells.length||!(E.chargeSupply(unit,kind)>0)){finish();return;}
      exSelectHex(unit,cells,`${label}s : choisissez une case vide à Portée 3 (${placed+1}/2)`,h=>{
        if(E.placeFusionCharge(state,unit,h.q,h.r,kind)){if(!placed&&onFirst)onFirst();placed++;clearAdvanceUndo(unit);addLog(`${unit.name} pose une ${label} en ${h.q},${h.r}`);}
        renderAll();step();
      },finish,h=>fusionPlacementScore(unit,h));
    };
    if(!E.fusionChargeDestinations(state,unit,kind).length){addLog(`${label}s : aucune case vide à portée`);onDone();return;}
    step();
  }
  function exDirect(unit,ability,spend){
    const remote=E.ownRws(state,unit),cells=E.rwsDestinations(state,unit,remote);
    if(!cells.length){addLog(`${ability.name} : aucune case vide à portée (Portée / LdV)`);renderAll();return false;}
    return exSelectHex(unit,cells,ability.name,h=>{
      if(!E.placeRws(state,remote,h.q,h.r)){renderAll();return;}
      spend();addLog(`${ability.name} : ${remote.name} → ${h.q},${h.r}`);renderAll();exDroneResponse(unit,remote,()=>renderAll());
    },()=>renderAll(),h=>exPlacementScore(unit,remote,h),remote);
  }
  function exCommandIssue(card,unit){
    // Dismantle (« Your active unit… ») et Drone Assault (« Each allied RWS… ») : le trait Asticassia ne sert qu'à
    // la construction du paquet ; n'importe quelle Unité active peut les jouer.
    if(!unit?.rwsType&&!["dismantle","drone-assault"].includes(card.id))return "Unité Asticassia requise";
    const remote=E.ownRws(state,unit),allies=E.deployedRws(state,unit.team),enemies=E.livingEnemies(state,unit);
    if(card.id==="bit-assault"&&!E.deployedRws(state).length)return "Aucun RWS déployé";
    if(card.id==="cold-silence"&&(!remote||remote.zone!=="board"||!enemies.some(t=>E.distance(remote,t)===1)))return "Aucune Unité ennemie adjacente à Corax";
    if(card.id==="isvara-assault"&&(!remote||remote.zone!=="board"||!E.neighbors(remote.q,remote.r).some(([q,r])=>E.unitLandingHex(state,q,r))))return "Aucune case d’atterrissage légale adjacente à Íśvara";
    if(card.id==="dismantle"&&!enemies.some(t=>totalUpgrades(t)>0&&allies.some(r=>E.distance(r,t)===1)))return "Aucune Unité ennemie améliorée adjacente à un RWS allié";
    if(card.id==="drone-assault"&&!allies.some(r=>E.allEnemies(state,r).some(t=>E.distance(r,t)===1)))return "Aucun ennemi adjacent";
    if(card.id==="interference-pattern"&&!enemies.some(t=>E.distance(unit,t)<=3&&E.hasLineOfSight(state,unit,t)))return "Aucune Unité ennemie à Portée 3";
    return "";
  }
  function exUseTactic(card,unit){
    const issue=exCommandIssue(card,unit);if(issue){showCard(card,issue);return;}
    const remote=E.ownRws(state,unit),allies=E.deployedRws(state,unit.team),enemies=E.livingEnemies(state,unit);
    const commit=()=>markCommand(card),finish=()=>renderAll();
    if(card.id==="cold-silence"){commit();enemies.filter(t=>E.distance(remote,t)===1).forEach(t=>E.advanceUnitTimeline(state,t,1));finish();return;}
    if(card.id==="interference-pattern"){commit();enemies.filter(t=>E.distance(unit,t)<=3&&E.hasLineOfSight(state,unit,t)).forEach(t=>applyDebuff(t,"disarm"));finish();return;}
    if(card.id==="dismantle"){
      const targets=enemies.filter(t=>totalUpgrades(t)>0&&allies.some(r=>E.distance(r,t)===1));
      exChoose(unit.team,targets,card.name,t=>{commit();for(const k of ["shield","speed","strength"])while(t.upgrades[k]>0)destroyUpgradeToken(t,k,card.name);finish();},finish,t=>`${t.name} · ${totalUpgrades(t)} améliorations`,totalUpgrades);return;
    }
    if(card.id==="isvara-assault"){
      const cells=E.neighbors(remote.q,remote.r).filter(([q,r])=>E.unitLandingHex(state,q,r)).map(([q,r])=>({q,r}));
      exSelectHex(unit,cells,card.name,h=>{
        commit();const moved=unit.q!==h.q||unit.r!==h.r;unit.q=h.q;unit.r=h.r;
        // Reposition is movement. Resolve the opposing response before applying the remainder.
        afterUnitMove(unit,"reposition",()=>{if(unit.zone==="board"){unit.tempDamage=(unit.tempDamage||0)+2;addLog(`${card.name} : Dégâts +2 pendant cette activation`);}finish();},moved);
      },finish);return;
    }
    if(card.id==="drone-assault"){
      commit();const queue=allies.slice();const next=()=>{const r=queue.shift();if(!r){finish();return;}exAdjacentDamage(unit,r,true,card.name,next);};next();return;
    }
    if(card.id==="bit-assault"){
      const queue=E.deployedRws(state).slice(),moved=[];let committed=false;
      const resolve=()=>{const drones=moved.slice(),damage=moved.slice();const nextDamage=()=>{const r=damage.shift();if(!r){finish();return;}exAdjacentDamage(unit,r,false,card.name,nextDamage);};const nextDrone=()=>{const r=drones.shift();if(!r){nextDamage();return;}exDroneResponse(unit,r,nextDrone);};nextDrone();};
      const next=()=>{const r=queue.shift();if(!r){resolve();return;}const cells=E.rwsDestinations(state,unit,r,true);if(!cells.length){next();return;}exSelectHex(unit,cells,`${card.name} : ${r.name} · ${teamName(r.team)}`,h=>{if(!committed){commit();committed=true;}if(E.placeRws(state,r,h.q,h.r))moved.push(r);renderAll();next();},committed?null:finish,h=>exPlacementScore(unit,r,h),r);};next();return;
    }
  }
  function exOfferChallenge(attacker,targets,done){
    const side=targets[0]?.team;if(!side||E.responsesBlocked(attacker,targets,side)){done();return;}
    state.units.forEach(u=>{u.guardReady=false;u.boldStand=false;});
    const native=E.challengePairs(state,targets,side,true);
    const usePair=(pair,next)=>{
      const a={q:pair.unit.q,r:pair.unit.r},b={q:pair.defender.q,r:pair.defender.r};E.swapChallenge(pair.unit,pair.defender);E.syncObjective(state,pair.unit);E.syncObjective(state,pair.defender);pair.unit.lastMovePath=[a,b];pair.defender.lastMovePath=[b,a];targets[targets.indexOf(pair.defender)]=pair.unit;
      clearAdvanceUndo(pair.unit);clearAdvanceUndo(pair.defender);
      if((pair.unit.originalId||pair.unit.id)==="gm")pair.unit.guardReady=true;
      addLog(`Challenge : ${pair.unit.name} défend à la place de ${pair.defender.name||"Garnison"}`);renderAll();
      // Swap is simultaneous; both units have ended movement, even though only one is the new defender.
      afterUnitMove(pair.unit,"swap",()=>{if(pair.defender.weapons)afterUnitMove(pair.defender,"swap",next,true);else next();},true);
    };
    const tactic=()=>{
      // DX01 — Bold Stand (Signature de GM) : Challenge jusqu'à Portée 4, et GM reçoit Dégâts -2 lors de cette attaque.
      const boldPairs=state.hands?.[side]?.includes("bold-stand")&&responseCardReady(side,"bold-stand")?E.challengePairs(state,targets,side,false,4).filter(p=>(p.unit.originalId||p.unit.id)==="gm"):[];
      if(boldPairs.length&&!targets.boldStandOffered){
        targets.boldStandOffered=true;
        const boldCard=getTactic("bold-stand",side);
        openResponse([boldCard],()=>{closeModal();exChoose(side,boldPairs,"Bold Stand",pair=>{useResponse(boldCard);pair.unit.boldStand=true;addLog(`Bold Stand : ${pair.unit.name} recevra Dégâts -2 lors de cette attaque`);usePair(pair,done);},tactic,p=>`${p.unit.name} → ${p.defender.name||"Garnison"}`,p=>p.unit.hp-p.defender.hp);},tactic,{challengeGain:Math.max(...boldPairs.map(p=>p.unit.hp-p.defender.hp))+2});
        return;
      }
      const pairs=E.challengePairs(state,targets,side).filter(p=>p.unit.rwsType!=="bit-stave"&&!p.unit.challenge);
      if(!pairs.length||!responseCardReady(side,"interception")){done();return;}
      const card=getTactic("interception",side);openResponse([card],()=>{closeModal();exChoose(side,pairs,"Interception",pair=>{useResponse(card);usePair(pair,done);},done,p=>`${p.unit.name} → ${p.defender.name||"Garnison"}`,p=>p.unit.hp-p.defender.hp);},done,{challengeGain:Math.max(...pairs.map(p=>p.unit.hp-p.defender.hp))});
    };
    if(!native.length){tactic();return;}
    if(isAiTeam(side)&&Math.max(...native.map(p=>p.unit.hp-p.defender.hp))<3){tactic();return;}
    exChoose(side,native,"Challenge",pair=>usePair(pair,done),tactic,p=>`${p.unit.name} → ${p.defender.name||"Garnison"}`,p=>p.unit.hp-p.defender.hp);
  }
  // DX01 Gundam — Newtype Reflexes (RESPONSE, Énergie 1) : après son jet d'attaque, place 2 dés sur Critique.
  // Attaque hors de son tour (Protective Shot, Zaku Ambush Tactics, Last Shooting, Three-Pronged Assault) :
  // `unit` attaque `target` avec `weapon`, hors de sa propre Activation, sur le modèle d'Iron-Blooded Tenacity.
  // La cible est imposée ; `cost` est le coût de Chronologie payé par l'attaquant.
  function dxOutOfTurnAttack(unit,target,weapon,cost,label,done=()=>{},options={}){
    if(!unit||unit.zone!=="board"||!target||target.zone!=="board"||usesSpecialAoeLine(weapon)||!E.legalWeaponTargets(state,unit,weapon).some(t=>t.id===target.id)){done(false);return false;}
    if(cost>0)E.advanceUnitTimeline(state,unit,cost);
    addLog(`${label} : ${unit.name} attaque ${target.name} avec ${weapon.name}${cost>0?` · Chronologie ${cost}`:""}`);
    // Hors de son tour, personne ne surveille les choix de l'IA (cible, Sprint, Char Kick, poussée…) : on le fait ici
    // jusqu'à la fin de l'attaque.
    let finished=false;
    const watch=()=>{
      if(finished)return;
      const actor=mode?modeUnit():null;
      if(actor&&isAiTeam(actor.team))scheduleAiResolveMode();
      scheduleAiCallback(watch,AI_PACE.poll*2);
    };
    const started=beginAttackFor(unit,{...weapon},{free:true,required:true,onComplete:()=>{finished=true;done(true);}});
    if(!started){finished=true;done(false);return false;}
    if(mode?.type==="attack"&&!options.anyTarget){mode.targets=new Set([E.key(target.q,target.r)]);mode.hint=`${label} : confirmez l’attaque de ${unit.name} contre ${target.name}`;}
    else if(mode?.type==="attack")mode.hint=`${label} : choisissez la cible de ${unit.name}`;
    renderAll();
    if(matchMode==="ai")watch();
    return true;
  }
  function dxAttackOptions(unit,target){
    return (unit?.weapons||[]).filter(w=>!usesSpecialAoeLine(w)&&E.legalWeaponTargets(state,unit,w).some(t=>t.id===target.id)).map(weapon=>({unit,weapon}));
  }
  // DX01 — Veteran Swing (Signature de Zaku I) : 1 dé sur Critique, Dégâts de collision +1 pendant cette Activation.
  function dxVeteranSwing(attacker,defender,weapon,result,done){
    if(!result||result.veteranSwingOffered||(attacker?.originalId||attacker?.id)!=="zaku-i"||!state.hands?.[attacker.team]?.includes("veteran-swing")||!responseCardReady(attacker.team,"veteran-swing")||E.responsesBlocked(attacker,[defender],attacker.team)){done();return;}
    result.veteranSwingOffered=true;
    const order={miss:0,hit:1};
    const die=(result.dice||[]).map((d,i)=>({d,i,result:result.results[i]})).filter(x=>x.result!=="critical").sort((a,b)=>order[a.result]-order[b.result])[0];
    openResponse([getTactic("veteran-swing",attacker.team)],played=>{
      useResponse(played);closeModal();attacker.veteranSwing=true;
      if(die)E.setCriticalDie(state,attacker,defender,weapon,result,die.i);
      addLog(`Veteran Swing : ${die?"1 dé placé sur Critique, ":""}Dégâts de collision +1 pour cette Activation`);lastDice=result;renderAll();done();
    },done,{misses:(result.results||[]).filter(r=>r==="miss").length,damage:result.damage});
  }
  // PA01 Gundam — Inspiring Presence (RESPONSE) : après le jet d'attaque d'une autre Unité alliée à Portée 2, relance jusqu'à 3 Ratés.
  function dxInspiringPresence(attacker,defender,weapon,result,done){
    const shared=result?.sharedThreshold?(attacker.lastAoeTargets||[defender]):null;
    if(!result||result.inspiringOffered||E.responsesBlocked(attacker,shared||[defender],attacker.team)){done();return;}
    const leader=state.units.find(u=>(u.originalId||u.id)==="pa-gundam"&&u.team===attacker.team&&u!==attacker&&u.zone==="board"&&E.distance(u,attacker)<=2&&(E.distance(u,attacker)<=1||E.hasLineOfSight(state,u,attacker)));
    // Attaque de zone (un seul jet pour toutes les cibles) : on ne relance que les dés ratés contre toutes les cibles.
    const missFor=target=>{const surrogate=target.weapons?target:{...target,upgrades:{shield:0,speed:0,strength:0},statuses:{slow:false,fracture:false,disarm:false}};return E.attackResultFromDice(state,attacker,surrogate,weapon,result.dice).results;};
    const sharedResults=shared?shared.map(missFor):null;
    const misses=(result.results||[]).map((r,i)=>(shared?sharedResults.every(list=>list[i]==="miss"):r==="miss")?i:-1).filter(i=>i>=0).slice(0,3);
    if(!leader||!misses.length){done();return;}
    result.inspiringOffered=true;
    const apply=()=>{
      const dice=[...result.dice];misses.forEach(i=>dice[i]=Math.floor(Math.random()*10)+1);
      const fresh=E.attackResultFromDice(state,attacker,defender,weapon,dice,{criticalEffectsDisabled:result.criticalEffectsDisabled});
      Object.assign(result,{dice:fresh.dice,results:fresh.results,hits:fresh.hits,criticals:fresh.criticals,damage:fresh.damage,criticalBonusDamage:fresh.criticalBonusDamage});
      if(shared)result.aoeDisplay=sharedAoeDiceDisplay(attacker,weapon,result.dice,shared);
      lastDice=result;addLog(`Inspiring Presence : ${leader.name} fait relancer ${misses.length} Raté(s)`);renderAll();
      showDiceRoll(result,"INSPIRING PRESENCE",done,{manualClose:!isAiTeam(attacker.team),aiRoll:isAiTeam(attacker.team)});
    };
    if(isAiTeam(attacker.team)){apply();return;}
    exChoose(attacker.team,[{name:`Relancer ${misses.length} Raté(s)`}],"RÉACTION D’UNITÉ // INSPIRING PRESENCE",apply,done);
  }
  function dxNewtypeReflexes(attacker,defender,weapon,result,done){
    if(!result||result.dxReflexesOffered||(attacker?.originalId||attacker?.id)!=="dx-gundam"||attacker.energy<1||E.responsesBlocked(attacker,result.sharedThreshold?(attacker.lastAoeTargets||[defender]):[defender],attacker.team)){done();return;}
    result.dxReflexesOffered=true;
    const order={miss:0,hit:1};
    const dice=(result.dice||[]).map((d,i)=>({d,i,result:result.results[i]})).filter(x=>x.result!=="critical").sort((a,b)=>order[a.result]-order[b.result]).slice(0,2);
    if(!dice.length){done();return;}
    const apply=()=>{
      attacker.energy--;clearAdvanceUndo(attacker);
      for(const x of dice)E.setCriticalDie(state,attacker,defender,weapon,result,x.i);
      addLog(`Newtype Reflexes : ${attacker.name} place ${dice.length} dé(s) sur Critique`);lastDice=result;renderAll();done();
    };
    if(isAiTeam(attacker.team)){if(dice.some(x=>x.result==="miss")||!result.criticals)apply();else done();return;}
    exChoose(attacker.team,[{name:`Placer ${dice.length} dé(s) sur Critique (${dice.map(x=>x.d).join(", ")}) · Énergie 1`}],"RÉACTION D’UNITÉ // NEWTYPE REFLEXES",apply,done);
  }
  function inspiringThenPermet(attacker,defender,weapon,result,done){dxInspiringPresence(attacker,defender,weapon,result,()=>exPermet(attacker,defender,weapon,result,done));}
  function exPermet(attacker,defender,weapon,result,done){
    if(!result||result.exPermetOffered||E.responsesBlocked(attacker,result.sharedThreshold?(attacker.lastAoeTargets||[defender]):[defender],attacker.team)){done();return;}result.exPermetOffered=true;
    const aerial=state.units.find(u=>u.rwsType==="bit-stave"&&u.team===attacker.team&&u.zone==="board"&&u.energy>=1&&(u===attacker||(E.distance(u,attacker)<=3&&E.hasLineOfSight(state,u,attacker))));
    const dice=(result.dice||[]).map((d,i)=>({d,i,result:result.results[i]})).filter(x=>x.result!=="critical");
    if(!aerial||!dice.length){done();return;}
    const apply=x=>{aerial.energy--;clearAdvanceUndo(aerial);E.setCriticalDie(state,attacker,defender,weapon,result,x.i);if(result.sharedThreshold)result.aoeDisplay=sharedAoeDiceDisplay(attacker,weapon,result.dice,attacker.lastAoeTargets||[]);addLog(`Permet Burst : ${aerial.name} change le dé ${x.d} en Critique`);lastDice=result;renderAll();done();};
    if(isAiTeam(attacker.team)){const miss=dice.find(x=>x.result==="miss");if(miss||(!result.criticals&&weapon.critical))apply(miss||dice[0]);else done();return;}
    exChoose(attacker.team,dice,"Permet Burst · Énergie 1",apply,done,x=>`Dé ${x.i+1} : ${x.d} (${({miss:"Raté",hit:"Touche",critical:"Critique"})[x.result]||x.result}) → Critique`);
  }
  function exLockdown(attacker,defender,done){
    const r=E.ownRws(state,attacker);if(E.responsesBlocked(attacker,[defender],attacker.team)||attacker.rwsType!=="corax"||attacker.zone!=="board"||attacker.energy<1||!defender?.weapons||defender.zone!=="board"||r?.zone!=="board"||E.distance(r,defender)!==1){done();return;}
    const apply=()=>{attacker.energy--;clearAdvanceUndo(attacker);applyDebuff(defender,"slow");addLog(`Lockdown : ${defender.name} subit Ralenti`);renderAll();done();};
    if(isAiTeam(attacker.team)){if(!defender.statuses.slow)apply();else done();return;}
    exChoose(attacker.team,[defender],"Lockdown · Énergie 1",apply,done,t=>`${t.name} → Ralenti`);
  }
  function showRwsCard(rws){
    const modal=ensureModal();modal.innerHTML=`<div class="modal-card unit-card-modal"><button class="modal-close" aria-label="Fermer">×</button><img class="modal-card-image unit-sheet" src="${rws.card}" alt="${rws.name}"><div class="unit-card-summary"><span class="eyebrow">SYSTÈME D’ARMES À DISTANCE · HP 1 · PV 2</span><h2>${rws.name}</h2>${cardTextHtml(rws)}<p>Retour du RWS : retourne dans la réserve quand le RWS ou son Unité propriétaire est détruit<small class="card-translation" lang="fr">Remettez ce RWS dans la réserve de son propriétaire quand ce RWS ou son propriétaire est vaincu.</small></p></div></div>`;modal.classList.add("show");lockResolutionModal(modal,".modal-close");modal.querySelector(".modal-close").addEventListener("click",closeModal);
  }

  function chooseUpgradeForTactic(ownerTeam,target,label,onComplete=()=>{}) {
    const choices=["shield","speed","strength"].filter(type=>(target?.upgrades?.[type]||0)>0);
    if(!choices.length){onComplete(null);return false;}
    const apply=type=>{
      if(type)destroyUpgradeToken(target,type,label);
      closeModal();renderAll();onComplete(type||null);
    };
    if(isAiTeam(ownerTeam)){
      const selected=A.chooseUpgrade(target,false);
      apply(choices.includes(selected)?selected:choices[0]);return true;
    }
    const modal=ensureModal();
    modal.innerHTML=`<div class="modal-card"><span class="eyebrow">${label.toUpperCase()} // DÉTRUIRE UNE AMÉLIORATION</span><h2>Choisissez l’Amélioration à détruire</h2><p>${target.name} — le camp qui joue la carte choisit 1 Amélioration</p><div class="modal-actions">${choices.map(type=>`<button class="primary-btn" data-tactic-upgrade="${type}">${frUpgradeLabel(type)} · ${target.upgrades[type]}</button>`).join("")}</div></div>`;
    modal.classList.add("show");lockResolutionModal(modal);
    modal.querySelectorAll("[data-tactic-upgrade]").forEach(button=>button.addEventListener("click",()=>apply(button.dataset.tacticUpgrade)));
    return true;
  }

  function destroyBreakingBlowUpgrades(ownerTeam,targets,onComplete=()=>{}) {
    const queue=targets.filter(target=>target?.weapons&&target.zone==="board");
    const next=()=>{
      const target=queue.shift();
      if(!target){onComplete();return;}
      if(!["shield","speed","strength"].some(type=>(target.upgrades?.[type]||0)>0)){next();return;}
      chooseUpgradeForTactic(ownerTeam,target,"Breaking Blow",next);
    };
    next();
  }

  function offerBeforeAttackRollTactics(attacker,targets,weapon,onComplete=()=>{}) {
    offerBeforeAttackRollTacticsCore(attacker,targets,weapon,onComplete);
  }
  function offerBeforeAttackRollTacticsCore(attacker,targets,weapon,onComplete=()=>{}) {
    const finishWindow=()=>{
      // A movement Response during Challenge can destroy the replacement defender.
      for(let i=targets.length-1;i>=0;i--)if(targets[i]?.weapons&&targets[i].zone!=="board")targets.splice(i,1);
      onComplete(attacker.zone==="board"&&targets.length>0);
    };
    const defendingWindow=next=>{if(E.responsesBlocked(attacker,targets,targets[0]?.team)){next();return;}
      // PA01 — Interference : l'attaquant subit Précision -2 pour cette attaque.
      const interferenceTeam=targets.find(Boolean)?.team;
      if(interferenceTeam&&!weapon.interferenceOffered&&state.hands?.[interferenceTeam]?.includes("interference")&&responseCardReady(interferenceTeam,"interference")){
        weapon.interferenceOffered=true;
        openResponse([getTactic("interference",interferenceTeam)],played=>{useResponse(played);closeModal();weapon.accuracy=(Number(weapon.accuracy)||0)-2;addLog(`Interference : ${attacker.name} subit Précision -2 pour cette attaque`);renderAll();defendingWindow(next);},()=>defendingWindow(next));
        return;
      }
      exOfferChallenge(attacker,targets,()=>{
      if(attacker.zone!=="board"){onComplete(false);return;}
      const defenders=targets.filter(target=>target?.weapons&&target.zone==="board");
      const defendingTeam=defenders[0]?.team;
      if(!defendingTeam||!responseCardReady(defendingTeam,"neutralize")){next();return;}
      const card=getTactic("neutralize",defendingTeam);
      openResponse([card],played=>{
        const resolveWith=defender=>{
          useResponse(played);closeModal();
          weapon.neutralizeReductionByTarget=weapon.neutralizeReductionByTarget||{};
          weapon.neutralizeReductionByTarget[defender.id]=(weapon.neutralizeReductionByTarget[defender.id]||0)+2;
          addLog(`Neutralize : ${defender.name} reçoit Dégâts -2 de cette attaque, et 1 Amélioration de ${attacker.name} est détruite`);
          const finish=()=>{renderAll();next();};
          if(attacker.zone!=="board"){finish();return;}
          chooseUpgradeForTactic(defendingTeam,attacker,"Neutralize",finish);
        };
        if(defenders.length===1||isAiTeam(defendingTeam)){
          const defender=isAiTeam(defendingTeam)?defenders.slice().sort((a,b)=>b.hp-a.hp)[0]:defenders[0];
          resolveWith(defender);return;
        }
        closeModal();
        const modal=ensureModal();
        modal.innerHTML=`<div class="modal-card"><span class="eyebrow">NEUTRALIZE // DÉFENSEUR</span><h2>Choisissez l’Unité en défense</h2><p>L’Unité choisie reçoit Dégâts -2 de cette attaque, et 1 Amélioration de l’attaquant est détruite</p><div class="modal-actions">${defenders.map(unit=>`<button class="primary-btn" data-neutralize-defender="${unit.id}">${unit.name}</button>`).join("")}</div></div>`;
        modal.classList.add("show");lockResolutionModal(modal);
        modal.querySelectorAll("[data-neutralize-defender]").forEach(button=>button.addEventListener("click",()=>{
          const defender=defenders.find(unit=>unit.id===button.dataset.neutralizeDefender);closeModal();resolveWith(defender);
        }));
      },next,{attackerAlive:attacker.zone==="board",attackerHp:attacker.hp,attackerVp:attacker.vp||0,attackerUpgrades:totalUpgrades(attacker),neutralizeValue:isAiTeam(defendingTeam)&&Number.isFinite(weapon.strength)&&A.attackBoostValue?Math.max(...defenders.map(t=>A.attackBoostValue(state,attacker,[t],weapon,E,0,true)))+totalUpgrades(attacker)*18:undefined});
    });};
    const attackingWindow=afterAttacker=>{
    if(attacker.zone!=="board"){onComplete(false);return;}
    if(!targets.some(t=>!t.weapons||t.zone==="board")){finishWindow();return;}
    if(E.responsesBlocked(attacker,targets,attacker.team)){afterAttacker();return;}
    const afterSynchrony=()=>{
    // DX01 / PA01 : Force +4 sous condition (Federation Fire, Underdog Strike, Systematic Elimination).
    const dxBoostOk={
      "federation-fire":()=>E.hasTrait(attacker,"trait-ef"),
      "underdog-strike":()=>targets.some(t=>(t.weapons?t.vp:t.vp??D.rules.rescue.vp)>attacker.vp),
      "systematic-elimination":()=>(state.destroyedGarrisons?.[attacker.team]||0)>=3,
      "formative-strength":()=>state.units.some(ally=>ally.team===attacker.team&&ally!==attacker&&ally.zone==="board"&&E.distance(attacker,ally)<=3&&(E.distance(attacker,ally)<=1||E.hasLineOfSight(state,attacker,ally)))
    };
    const attackerCards=["breaking-blow","limiter-release","linked-strike",...Object.keys(dxBoostOk)]
      .filter(id=>responseCardReady(attacker.team,id)&&(!dxBoostOk[id]||dxBoostOk[id]())).map(id=>getTactic(id,attacker.team));
    if(!attackerCards.length){afterAttacker();return;}
    openResponse(attackerCards,card=>{
      useResponse(card);closeModal();
      if(card.id==="linked-strike"){
        const nearby=E.deployedRws(state,attacker.team).filter(r=>targets.some(t=>E.distance(r,t)===1)).length;
        weapon.tacticStrengthBonus=(weapon.tacticStrengthBonus||0)+3+nearby;
        addLog(`Linked Strike : Force +${3+nearby}`);renderAll();afterAttacker();return;
      }
      if(dxBoostOk[card.id]){
        const formative=card.id==="formative-strength",gain=formative?2:4;
        weapon.tacticStrengthBonus=(weapon.tacticStrengthBonus||0)+gain;
        if(formative)weapon.accuracy=(Number(weapon.accuracy)||0)+2;
        addLog(`${card.name} : ${attacker.name} gagne ${formative?"Précision +2 et ":""}Force +${gain} pour cette attaque`);renderAll();afterAttacker();return;
      }
      if(card.id==="limiter-release"){
        weapon.tacticStrengthBonus=(weapon.tacticStrengthBonus||0)+3;
        addLog(`Limiter Release : ${attacker.name} gagne Force +3 pour cette attaque`);renderAll();afterAttacker();return;
      }
      weapon.tacticStrengthBonus=(weapon.tacticStrengthBonus||0)+2;
      addLog(`Breaking Blow : ${attacker.name} gagne Force +2 et détruit les Améliorations de toutes les Unités ciblées`);
      renderAll();destroyBreakingBlowUpgrades(attacker.team,targets,afterAttacker);
    },afterAttacker,{targets:targets.length,targetUpgrades:targets.filter(t=>t?.weapons&&t.zone==="board").reduce((sum,t)=>sum+totalUpgrades(t),0),attackBoostValue:isAiTeam(attacker.team)&&Number.isFinite(weapon.strength)&&A.attackBoostValue?A.attackBoostValue(state,attacker,targets,weapon,E,3):undefined,breakingBlowValue:isAiTeam(attacker.team)&&Number.isFinite(weapon.strength)&&A.attackBoostValue?A.attackBoostValue(state,attacker,targets,weapon,E,2):undefined});
    };
    const afterEnergyBoost=()=>{if(state.units.some(u=>(u.originalId||u.id)==="unicorn-gundam"&&u.team===attacker.team&&u.zone==="board"))uniOfferSynchrony(attacker,targets,weapon,afterSynchrony);else afterSynchrony();};
    // PA01 Guntank — Coordinated Payload (RESPONSE, Énergie 1) : Force +2 par autre Unité alliée à Portée 3.
    const payloadAllies=(attacker.originalId||attacker.id)==="pa-guntank"&&attacker.energy>=1&&!weapon.payloadOffered?state.units.filter(ally=>ally.team===attacker.team&&ally!==attacker&&ally.zone==="board"&&E.distance(attacker,ally)<=3&&(E.distance(attacker,ally)<=1||E.hasLineOfSight(state,attacker,ally))).length:0;
    if(payloadAllies>0){
      weapon.payloadOffered=true;
      exChoose(attacker.team,[{name:`Force +${payloadAllies*2} pour cette attaque · Énergie 1`}],"RÉACTION D’UNITÉ // COORDINATED PAYLOAD",()=>{attacker.energy-=1;weapon.tacticStrengthBonus=(weapon.tacticStrengthBonus||0)+payloadAllies*2;addLog(`Coordinated Payload : ${attacker.name} gagne Force +${payloadAllies*2}`);renderAll();afterEnergyBoost();},afterEnergyBoost);
      return;
    }
    // DX01 Zeong — Arm Mega Particle Cannon : [Before Attack Roll] dépenser 1 Énergie pour Force +2.
    // L'IA garde sa dernière Énergie pour Emergency Escape.
    if(weapon.effect==="energyStrength2"&&attacker.energy>=(isAiTeam(attacker.team)?2:1)&&!weapon.energyBoostOffered){
      weapon.energyBoostOffered=true;
      exChoose(attacker.team,[{name:"Dépenser 1 Énergie : Force +2 pour cette attaque"}],`${weapon.name.toUpperCase()} // AVANT LE JET D’ATTAQUE`,()=>{attacker.energy-=1;weapon.tacticStrengthBonus=(weapon.tacticStrengthBonus||0)+2;addLog(`${weapon.name} : Énergie 1 dépensée — Force +2`);renderAll();afterEnergyBoost();},afterEnergyBoost);
    }else afterEnergyBoost();
    };
    // The activating side has priority, even for a Return Fire attack by the other side.
    const activeTeam=activeUnit()?.team||attacker.team;
    if(activeTeam!==attacker.team)defendingWindow(()=>attackingWindow(finishWindow));
    else attackingWindow(()=>defendingWindow(finishWindow));
  }

  function offerStrikethrough(attacker,targets,weapon,result,onComplete=()=>{}) {
    if(E.responsesBlocked(attacker,targets,attacker.team)||!responseCardReady(attacker.team,"strikethrough")){onComplete();return;}
    const card=getTactic("strikethrough",attacker.team);
    openResponse([card],()=>{
      useResponse(card);closeModal();
      weapon.flatDamageBonus=(weapon.flatDamageBonus||0)+1;
      if(result)result.damage=Math.max(0,(result.damage||0)+1);
      addLog(`Strikethrough : cette attaque a Dégâts +1${targets.length>1?` sur chacune des ${targets.length} cibles`:""}`);
      renderAll();onComplete();
    },onComplete,{damage:result?.damage||0,targets:targets.length,strikethroughValue:isAiTeam(attacker.team)&&A.damageCardValue?targets.reduce((sum,t)=>sum+A.damageCardValue(t,result?.damage||0,1,E,state),0):undefined});
  }

  function offerClaimingVengeanceObjective(attacker,target,weapon,onComplete=()=>{}) {
    if(weapon?.effect!=="claimObjectiveAfterRoll"||!target){onComplete();return;}
    const objectives=E.objectiveCandidates(state,attacker,target);
    if(!objectives.length){addLog("Claiming Vengeance : aucun Objectif sous la cible ou adjacent");onComplete();return;}
    const capture=objective=>{
      const previous=objective.owner;
      if(!E.captureObjective(state,attacker,objective)){closeModal();onComplete();return;}
      addLog(`Claiming Vengeance : ${teamName(attacker.team)} prend immédiatement l’Objectif ${objective.id}${previous&&previous!==attacker.team?" à l’adversaire":""}`);
      closeModal();renderAll();onComplete();
    };
    if(isAiTeam(attacker.team)){
      const choice=objectives.slice().sort((a,b)=>((b.owner&&b.owner!==attacker.team)?2:b.owner?0:1)*E.objectiveVp(b)-((a.owner&&a.owner!==attacker.team)?2:a.owner?0:1)*E.objectiveVp(a))[0];
      capture(choice);return;
    }
    if(objectives.length===1){capture(objectives[0]);return;}
    const modal=ensureModal();
    modal.innerHTML=`<div class="modal-card"><span class="eyebrow">CLAIMING VENGEANCE // APRÈS LE JET D’ATTAQUE</span><h2>Choisissez 1 Objectif</h2><p>Un Objectif sous la cible ou adjacent passe immédiatement à votre camp, sans devoir être neutralisé avant</p><div class="modal-actions">${objectives.map(objective=>`<button class="primary-btn" data-claim-objective="${objective.id}">${objective.id} · ${objective.owner?teamMeta(objective.owner).short:"NEUTRE"}</button>`).join("")}</div></div>`;
    modal.classList.add("show");lockResolutionModal(modal);
    modal.querySelectorAll("[data-claim-objective]").forEach(button=>button.addEventListener("click",()=>capture(objectives.find(objective=>objective.id===button.dataset.claimObjective))));
  }

  function offerQuickBlock(attacker,entries,reductions,onComplete=()=>{}) {
    // DX01 GM — Guard (RESPONSE, Énergie 1) : après le jet d'attaque, si GM a utilisé Challenge pour cette attaque, +1 Bouclier.
    for(const entry of entries)if(entry.target?.boldStand){entry.target.boldStand=false;reductions[entry.target.id]=(reductions[entry.target.id]||0)+2;addLog(`Bold Stand : ${entry.target.name} reçoit Dégâts -2 de cette attaque`);}
    const guard=entries.map(entry=>entry.target).find(target=>target?.guardReady&&target.zone==="board");
    if(guard){
      guard.guardReady=false;
      if(guard.energy>=1&&!E.responsesBlocked(attacker,entries.map(e=>e.target),guard.team)){
        const again=()=>offerQuickBlock(attacker,entries,reductions,onComplete);
        exChoose(guard.team,[{name:"Gagner 1 Amélioration Bouclier · Énergie 1"}],"RÉACTION D’UNITÉ // GUARD",()=>{guard.energy--;grantUpgrade(guard,"shield",1);addLog(`Guard : ${guard.name} gagne 1 Amélioration Bouclier`);renderAll();again();},again);
        return;
      }
    }
    // Livret p.29 : le défenseur choisit librement parmi ses cartes « après le jet » jouables (une seule par
    // Activation). Zeon Fortification (riposte) et Federation Shield (Bouclier) gardent un effet à 0 Dégât.
    const pool=entries.filter(entry=>entry.target);
    const defendingTeam=pool[0]?.target?.team;
    if(!defendingTeam||E.responsesBlocked(attacker,entries.map(e=>e.target),defendingTeam)){onComplete();return;}
    const ZERO_DAMAGE_OK=new Set(["federation-shield-dx","zeon-fortification"]);
    const targetsFor=id=>pool.filter(e=>(ZERO_DAMAGE_OK.has(id)||(e.result?.damage||0)>0)&&(id==="grunts-guard"?E.gruntEligible(attacker,e.target):e.target.weapons&&e.target.zone==="board"&&(id!=="federation-shield-dx"||E.hasTrait(e.target,"trait-ef"))));
    const cardReady=id=>responseCardReady(defendingTeam,id)&&(id!=="defensive-matrix"||Number.isFinite(attacker.lastWeaponTimeline)&&attacker.lastWeaponTimeline<=3)&&targetsFor(id).length>0;
    const readyIds=["quick-block","bit-shield","grunts-guard","formation-defense","federation-shield-dx","zeon-fortification","defensive-matrix"].filter(cardReady);
    if(!readyIds.length){onComplete();return;}
    const readyCards=readyIds.map(id=>getTactic(id,defendingTeam));
    const baseReduction=id=>id==="grunts-guard"||id==="defensive-matrix"?4:id==="federation-shield-dx"||id==="zeon-fortification"?2:3;
    const benefitFor=(card,entry)=>{
      const extra=card.id==="bit-shield"?E.deployedRws(state,defendingTeam).filter(r=>E.distance(r,entry.target)<=2&&E.hasLineOfSight(state,entry.target,r)).length:0;
      const reduction=baseReduction(card.id)+extra;
      return A.damageCardValue?A.damageCardValue(entry.target,Math.max(0,(entry.result?.damage||0)-(reductions[entry.target.id]||0)),-reduction,E,state):(entry.result?.damage||0);
    };
    // L'IA examine d'abord la carte la plus rentable (gain total sur les défenseurs qu'elle protège).
    if(isAiTeam(defendingTeam)&&A.damageCardValue){
      const total=card=>{const targets=targetsFor(card.id);const all=["formation-defense","defensive-matrix"].includes(card.id);const values=targets.map(entry=>benefitFor(card,entry));return all?values.reduce((a,b)=>a+b,0):Math.max(0,...values);};
      readyCards.sort((a,b)=>total(b)-total(a));
    }
    const playCard=played=>{
    const card=readyCards.find(c=>c.id===played?.id)||readyCards[0];
    const candidates=targetsFor(card.id),dxBase=baseReduction(card.id);
    const blockBenefit=entry=>benefitFor(card,entry);
      const apply=entry=>{
        useResponse(card);closeModal();const extra=card.id==="bit-shield"?E.deployedRws(state,defendingTeam).filter(r=>E.distance(r,entry.target)<=2&&E.hasLineOfSight(state,entry.target,r)).length:0;
        const reduction=dxBase+extra;
        // Formation Defense protège tous les défenseurs ; Federation Shield (DX01) donne aussi 1 Bouclier.
        const protectedEntries=["formation-defense","defensive-matrix"].includes(card.id)?candidates:[entry];
        if(card.id==="zeon-fortification")entry.target.fortifiedAgainst=attacker.id;
        for(const item of protectedEntries)reductions[item.target.id]=(reductions[item.target.id]||0)+reduction;
        if(card.id==="federation-shield-dx")grantUpgrade(entry.target,"shield",1);
        addLog(`${card.name} : ${protectedEntries.map(item=>item.target.name||"Garnison").join(", ")} — Dégâts -${reduction} de cette attaque${card.id==="federation-shield-dx"?" et 1 Amélioration Bouclier":""}`);renderAll();onComplete();
      };
      if(candidates.length===1||isAiTeam(defendingTeam)||["formation-defense","defensive-matrix"].includes(card.id)){
        const entry=isAiTeam(defendingTeam)?candidates.slice().sort((a,b)=>blockBenefit(b)-blockBenefit(a))[0]:candidates[0];
        apply(entry);return;
      }
      closeModal();
      const modal=ensureModal();
      modal.innerHTML=`<div class="modal-card"><span class="eyebrow">${card.name.toUpperCase()} // APRÈS LE JET D’ATTAQUE</span><h2>Choisissez le défenseur à protéger</h2><p>${card.name} réduit les Dégâts d’un seul défenseur lors de cette attaque</p><div class="modal-actions">${candidates.map(entry=>`<button class="primary-btn" data-quick-block="${entry.target.id}">${entry.target.name||"Garnison"} · Dégâts ${entry.result.damage}</button>`).join("")}</div></div>`;
      modal.classList.add("show");lockResolutionModal(modal);
      modal.querySelectorAll("[data-quick-block]").forEach(button=>button.addEventListener("click",()=>apply(candidates.find(entry=>entry.target.id===button.dataset.quickBlock))));
    };
    openResponse(readyCards,playCard,onComplete,{damage:Math.max(0,...pool.map(entry=>entry.result?.damage||0)),hp:Math.min(...pool.map(entry=>entry.target.hp??99)),blockValue:isAiTeam(defendingTeam)&&A.damageCardValue?Math.max(...readyCards.flatMap(card=>targetsFor(card.id).map(entry=>benefitFor(card,entry)))):undefined});
  }

  // Livret p.25, étape 6 : l'attaquant résout d'abord ses capacités « après le jet » (Strikethrough, Claiming
  // Vengeance), puis Disarm se déclenche (6a), puis le défenseur répond (Quick Block).
  function deferDisarmReroll(attacker,defender,weapon,result,onComplete=()=>{}){
    if(result?.disarmedPending)result.deferredDisarm={attackerId:attacker.id,defender,weapon};
    onComplete();
  }
  function runDeferredDisarm(attacker,result,onComplete){
    const pending=result?.deferredDisarm;if(!pending){onComplete();return;}
    result.deferredDisarm=null;resolveDisarmReroll(attacker,pending.defender,pending.weapon,result,onComplete);
  }
  function offerAfterAttackRollTactics(attacker,target,weapon,result,reductions,onComplete=()=>{}) {
    offerStrikethrough(attacker,[target],weapon,result,()=>offerClaimingVengeanceObjective(attacker,target,weapon,()=>runDeferredDisarm(attacker,result,()=>offerQuickBlock(attacker,[{target,result}],reductions,onComplete))));
  }


  function resolveUnitDefeatWithTactics(unit,byTeam,onComplete=()=>{},attackSource=null) {
    if(!unit||unit.hp>0){onComplete(false);return false;}
    // DX01 Zeong — Emergency Escape est une Réaction (Énergie 1) : le joueur choisit de la jouer ou non. L'IA la joue toujours.
    if((unit.originalId||unit.id)==="zeong"&&!unit.zeongHead&&unit.zone==="board"&&unit.energy>=1&&!unit.emergencyEscapeDecided){
      if(E.responsesBlocked(attackSource,[unit],unit.team)||uniCombatBlocked(unit.team))unit.declineEmergencyEscape=true;
      else if(!isAiTeam(unit.team)){
        const resume=()=>{unit.emergencyEscapeDecided=true;resolveUnitDefeatWithTactics(unit,byTeam,(...args)=>{unit.emergencyEscapeDecided=false;onComplete(...args);},attackSource);};
        exChoose(unit.team,[{name:"Emergency Escape · Énergie 1 : Zeong devient Zeong Head (HP 3)"}],"RÉACTION D’UNITÉ // EMERGENCY ESCAPE",resume,()=>{unit.declineEmergencyEscape=true;resume();});
        return false;
      }
    }
    // DX01 — Last Shooting (Signature du Gundam « Committed to the End ») : avant d'être détruit par un attaquant,
    // Gundam effectue l'attaque de Beam Rifle de la carte, sur la cible de son choix (la carte ne l'impose pas).
    const lastShooting=!unit.lastShootingPending&&(unit.originalId||unit.id)==="dx-gundam"&&unit.zone==="board"&&attackSource?.weapons&&attackSource.zone==="board"&&attackSource.team!==unit.team&&!uniCombatBlocked(unit.team)&&!E.responsesBlocked(attackSource,[unit],unit.team)&&state.hands?.[unit.team]?.includes("last-shooting")&&responseCardReady(unit.team,"last-shooting")?getTactic("last-shooting",unit.team):null;
    const lastShootingTargets=lastShooting?E.legalWeaponTargets(state,unit,lastShooting.weapon):[];
    if(lastShooting&&lastShootingTargets.length){
      const finishDefeat=()=>{unit.lastShootingPending=false;const defeated=unit.hp<=0?E.defeatUnit(state,unit,byTeam):false;renderAll();onComplete(defeated);};
      openResponse([lastShooting],played=>{
        useResponse(played);closeModal();unit.lastShootingPending=true;
        dxOutOfTurnAttack(unit,lastShootingTargets.find(t=>t.id===attackSource.id)||lastShootingTargets[0],lastShooting.weapon,0,"Last Shooting",finishDefeat,{anyTarget:true});
      },()=>{const defeated=E.defeatUnit(state,unit,byTeam);onComplete(defeated);});
      return false;
    }
    const canTenacity=!uniCombatBlocked(unit.team)&&!E.responsesBlocked(attackSource,[unit],unit.team)&&unit.id==="barbatos-lupus-rex"&&unit.zone==="board"&&responseCardReady(unit.team,"iron-blooded-tenacity");
    if(!canTenacity){
      const defeated=E.defeatUnit(state,unit,byTeam);
      onComplete(defeated);return defeated;
    }
    const card=getTactic("iron-blooded-tenacity",unit.team);
    const completeDefeat=()=>{
      const defeated=E.defeatUnit(state,unit,byTeam);
      renderAll();onComplete(defeated);
    };
    openResponse([card],()=>{
      useResponse(card);closeModal();
      unit.hp=1;
      addLog(`Iron-Blooded Tenacity : ${unit.name} passe à 1 HP au lieu d’être détruit`);
      renderAll();
      const attackAfterMove=()=>{
        if(unit.zone!=="board"){onComplete(false);return;}
        const rex=unit.weapons.find(weapon=>weapon.id==="rex-claws");
        if(!rex){addLog("Iron-Blooded Tenacity : Rex Claws introuvable");renderAll();onComplete(false);return;}
        const started=beginAttackFor(unit,rex,{free:true,required:true,attackAgainPrompt:true,onComplete:()=>onComplete(false)});
        if(!started){addLog("Iron-Blooded Tenacity : aucune cible légale pour Rex Claws — fin de l’effet");renderAll();onComplete(false);return;}
        if(isAiTeam(unit.team))scheduleAiResolveMode();
      };
      const started=startMoveFor(unit,2,0,"Iron-Blooded Tenacity",moved=>afterUnitMove(unit,"tactic",attackAfterMove,moved),{allowStay:true,returnMenu:"main",onCancel:attackAfterMove});
      if(!started)attackAfterMove();
      else if(isAiTeam(unit.team))scheduleAiResolveMode();
    },completeDefeat,{hp:0,attackerAlive:true});
    return true;
  }
  function assetPath(path) { return window.GA_ASSETS?.[path] || path; }
  // Mode de test « ?autoplay » : l'IA joue les deux camps d'une partie 1 joueur, pour enchaîner des parties
  // complètes dans un navigateur piloté (voir tests/autoplay.js). Sans ce paramètre, rien ne change.
  function autoplayMode() { return typeof location !== "undefined" && /[?&]autoplay\b/.test(location.search || ""); }
  // Parties automatiques : niveau d'IA propre à chaque camp (?aiFed=hard&aiZeon=normal), pour comparer Difficile et Normale.
  function autoplayTeamMode(team){if(!autoplayMode())return null;const m=(location.search.match(new RegExp(`[?&]ai${team==="fed"?"Fed":"Zeon"}=(hard|normal)`))||[])[1];return m||null;}
  function applyTeamAiMode(team){const m=autoplayTeamMode(team);if(m&&state){state.aiMode=m;const off=(location.search.match(/[?&]hardOff=([a-z,]+)/)||[])[1];state.hardOff=m==="hard"&&off?off.split(","):[];const k=Number((location.search.match(/[?&]hardK=([0-9.]+)/)||[])[1]);if(Number.isFinite(k)&&k>0)state.hardK=k;const tw=(location.search.match(/[?&]aiTweak=([a-z,]+)/)||[])[1];state.aiTweaks=m==="hard"&&tw?tw.split(","):[];}}
  function isAiTeam(team) { return matchMode === "ai" && (team === aiTeam || autoplayMode()); }
  function isAiTurn() { return !!state?.activeUnitId && isAiTeam(activeUnit()?.team); }
  function modeUnit() { return mode?.unitId ? state?.units?.find(unit=>unit.id===mode.unitId) : activeUnit(); }
  function weaponRange(weapon) { return Number.isFinite(weapon?.range)?weapon.range:weapon?.aoe?3:0; }
  // Coût en Chronologie d'une attaque ; Hyperspeed (Star One) : Hyper Bazooka -3, minimum 1.
  function attackTimelineCost(attacker,weapon){const base=Math.max(0,weapon.timeline-(attacker.nextAttackDiscount||0));return attacker.hyperspeed&&weapon.id==="dx-gundam-hyper-bazooka"?Math.max(1,base-3):base;}
  function dashBonus(unit) { return Math.max(0, Number(unit?.dashBonus)||(["chars-zaku","red-comet-zaku"].includes(unit?.id)?1:0))+(state&&unit&&E.vantageController(state)===unit.team?1:0); }
  function usesSpecialAoeLine(weapon){return ["twinBuster","warEdge","godDrill","breastFire","bopMissile","cannonFan"].includes(weapon?.aoe);}
  function inspectionWeaponsFor(unit){
    const tacticWeapons=(state?.hands?.[unit?.team]||[]).map(id=>getTactic(id,unit.team)).filter(card=>card?.timing==="ATTACK"&&(!card.unitOnly||card.unitOnly===(unit.originalId||unit.id))).map(card=>card.weapon);
    return [...(unit?.weapons||[]),...tacticWeapons];
  }
  function visualRandom() {
    if(globalThis.crypto?.getRandomValues){const value=new Uint32Array(1);globalThis.crypto.getRandomValues(value);return value[0]/4294967296;}
    visualRandom.seed=(Math.imul(1664525,visualRandom.seed||0x51f15e5d)+1013904223)>>>0;
    return visualRandom.seed/4294967296;
  }


  const SFX = (() => {
    let ctx = null;
    let master = null;

    function ensure() {
      if (ctx) return ctx;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = soundMuted ? 0 : 0.28;
      master.connect(ctx.destination);
      return ctx;
    }

    // Son coupé : on ne crée ni ne relance le moteur audio. Sur iPhone, un moteur audio actif (même silencieux)
    // prend la main sur le son du téléphone et coupe la musique des autres applis.
    function unlock() {
      if (soundMuted) return null;
      const audio = ensure();
      if (audio?.state === "suspended") audio.resume().catch(()=>{});
      return audio;
    }

    function tone({type="sine",from=440,to=220,duration=.12,gain=.12,delay=0}) {
      const audio=unlock(); if(!audio||!master)return;
      const start=audio.currentTime+delay;
      const osc=audio.createOscillator();
      const amp=audio.createGain();
      osc.type=type;
      osc.frequency.setValueAtTime(Math.max(20,from),start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20,to),start+duration);
      amp.gain.setValueAtTime(.0001,start);
      amp.gain.exponentialRampToValueAtTime(Math.max(.0002,gain),start+.008);
      amp.gain.exponentialRampToValueAtTime(.0001,start+duration);
      osc.connect(amp);amp.connect(master);
      osc.start(start);osc.stop(start+duration+.02);
    }

    function noise({duration=.14,gain=.12,cutoff=1400,delay=0}) {
      const audio=unlock(); if(!audio||!master)return;
      const sampleRate=audio.sampleRate;
      const buffer=audio.createBuffer(1,Math.max(1,Math.floor(sampleRate*duration)),sampleRate);
      const data=buffer.getChannelData(0);
      for(let i=0;i<data.length;i++) data[i]=(visualRandom()*2-1)*(1-i/data.length);
      const source=audio.createBufferSource();source.buffer=buffer;
      const filter=audio.createBiquadFilter();filter.type="lowpass";filter.frequency.value=cutoff;
      const amp=audio.createGain();const start=audio.currentTime+delay;
      amp.gain.setValueAtTime(gain,start);amp.gain.exponentialRampToValueAtTime(.0001,start+duration);
      source.connect(filter);filter.connect(amp);amp.connect(master);
      source.start(start);source.stop(start+duration+.02);
    }

    function shot() {
      tone({type:"sawtooth",from:920,to:170,duration:.11,gain:.075});
      noise({duration:.07,gain:.045,cutoff:3200});
    }
    function hit() {
      noise({duration:.12,gain:.14,cutoff:1100});
      tone({type:"triangle",from:150,to:68,duration:.13,gain:.10});
    }
    function explosion() {
      noise({duration:.52,gain:.24,cutoff:760});
      noise({duration:.22,gain:.12,cutoff:2200,delay:.025});
      tone({type:"sine",from:105,to:35,duration:.48,gain:.18});
    }
    function capture() {
      tone({type:"sine",from:330,to:660,duration:.18,gain:.09});
      tone({type:"sine",from:440,to:880,duration:.22,gain:.08,delay:.11});
      tone({type:"triangle",from:660,to:990,duration:.28,gain:.065,delay:.22});
      noise({duration:.18,gain:.025,cutoff:4200,delay:.08});
    }
    function upgrade() {
      tone({type:"triangle",from:420,to:700,duration:.12,gain:.075});
      tone({type:"sine",from:620,to:980,duration:.16,gain:.07,delay:.09});
      tone({type:"sine",from:880,to:1320,duration:.18,gain:.05,delay:.17});
    }
    function debuff() {
      tone({type:"sawtooth",from:360,to:120,duration:.2,gain:.07});
      tone({type:"square",from:190,to:72,duration:.18,gain:.035,delay:.05});
      noise({duration:.16,gain:.045,cutoff:900,delay:.02});
    }
    function dash() {
      // Short thruster burst: airy ignition + rising engine whine.
      noise({duration:.22,gain:.095,cutoff:2400});
      tone({type:"sawtooth",from:95,to:310,duration:.2,gain:.06});
      tone({type:"triangle",from:210,to:520,duration:.14,gain:.035,delay:.055});
    }
    function objectiveScore() {
      tone({type:"sine",from:520,to:780,duration:.16,gain:.075});
      tone({type:"triangle",from:780,to:1040,duration:.2,gain:.06,delay:.10});
      noise({duration:.10,gain:.018,cutoff:3600,delay:.03});
    }
    function phaseShift() {
      tone({type:"triangle",from:220,to:440,duration:.22,gain:.055});
      tone({type:"sine",from:440,to:880,duration:.32,gain:.06,delay:.14});
    }
    function menuConfirm() {
      tone({type:"square",from:520,to:760,duration:.075,gain:.045});
      tone({type:"triangle",from:760,to:1120,duration:.11,gain:.05,delay:.055});
    }
    // Partie en ligne : c'est à vous de jouer (carillon court, distinct des menus).
    function yourTurn() {
      tone({type:"sine",from:660,to:660,duration:.12,gain:.06});
      tone({type:"sine",from:990,to:990,duration:.18,gain:.06,delay:.13});
    }
    function menuDenied() {
      tone({type:"square",from:220,to:150,duration:.09,gain:.035});
      tone({type:"square",from:170,to:120,duration:.11,gain:.028,delay:.07});
    }
    function setMuted(muted) {
      soundMuted=!!muted;
      if(master)master.gain.value=soundMuted?0:0.28;
      if(soundMuted&&ctx&&ctx.state==="running")ctx.suspend().catch(()=>{});
    }
    function suspend(){if(ctx&&ctx.state==="running")ctx.suspend().catch(()=>{});}
    function resume(){if(!soundMuted&&ctx&&ctx.state==="suspended")ctx.resume().catch(()=>{});}
    return { unlock, setMuted, suspend, resume, shot, hit, explosion, capture, upgrade, debuff, dash, objectiveScore, phaseShift, menuConfirm, menuDenied, yourTurn };
  })();

  const BGM = (() => {
    const sources = {
      song1: "assets/audio/battle-bgm.mp3",
      song2: "assets/audio/title-bgm.mp3",
      getter: "assets/audio/getter-robo-bgm.mp3?v=beta15-0-rc-en",
      beyond: "assets/audio/beyond-the-time-bgm.mp3?v=beta15-0-rc-en",
      secret: "assets/audio/secret-mazinger-z-bgm.mp3"
    };
    const tracks = new Map();
    let selection = "song1";

    function ensure(key=selection) {
      if (!sources[key]) return null;
      if (tracks.has(key)) return tracks.get(key);
      const audio = new Audio(sources[key]);
      audio.loop = true;
      audio.preload = "auto";
      audio.volume = 0.05;
      audio.muted = soundMuted;
      audio.setAttribute("playsinline", "");
      tracks.set(key,audio);
      return audio;
    }
    function pauseOthers(except=null) {
      tracks.forEach((track,key)=>{
        if(key===except)return;
        track.pause();
      });
    }
    function start() {
      if(selection==="off" || soundMuted)return;
      const track=ensure(selection);
      if(!track)return;
      pauseOthers(selection);
      const promise=track.play();
      if(promise?.catch)promise.catch(()=>{});
    }
    function stop() {
      tracks.forEach(track=>{
        track.pause();
        track.currentTime=0;
      });
    }
    function select(next) {
      selection=sources[next]?next:"off";
      pauseOthers(selection);
      if(selection==="off")return;
      const track=ensure(selection);
      if(track)track.muted=soundMuted;
      start();
    }
    function setMuted(muted,{play=true}={}) {
      tracks.forEach(track=>{track.muted=!!muted;if(muted)track.pause();});
      if(!muted&&play)start();
    }
    function getSelection(){ return selection; }
    // Arrière-plan (autre app, écran verrouillé) : pause, puis reprise de la même piste au retour.
    let suspended=[];
    function suspend(){suspended=[];tracks.forEach(track=>{if(!track.paused){suspended.push(track);track.pause();}});}
    function resume(){const list=suspended;suspended=[];if(soundMuted)return;list.forEach(track=>{const promise=track.play();if(promise?.catch)promise.catch(()=>{});});}
    return { start, stop, select, setMuted, getSelection, suspend, resume };
  })();

  const TitleBGM = (() => {
    let audio = null;
    function ensure() {
      if (audio) return audio;
      audio = new Audio("assets/audio/title-bgm.mp3");
      audio.loop = true;
      audio.preload = "auto";
      audio.volume = 0.12;
      audio.muted = soundMuted;
      audio.setAttribute("playsinline", "");
      return audio;
    }
    function start() {
      if(soundMuted)return;
      const track=ensure();
      if(!track.paused)return;
      const promise=track.play();
      if(promise?.catch)promise.catch(()=>{});
    }
    function stop() {
      if(!audio)return;
      audio.pause();
      audio.currentTime=0;
    }
    function setMuted(muted) { const track=ensure();track.muted=!!muted;if(muted)track.pause(); }
    let wasPlaying=false;
    function suspend(){wasPlaying=!!audio&&!audio.paused;if(wasPlaying)audio.pause();}
    function resume(){if(!wasPlaying||soundMuted)return;wasPlaying=false;const promise=audio.play();if(promise?.catch)promise.catch(()=>{});}
    return { start, stop, setMuted, suspend, resume };
  })();

  // Couper tout le son quand la page passe en arrière-plan (autre application, onglet caché, écran verrouillé).
  {
    const pauseAll=()=>{BGM.suspend();TitleBGM.suspend();SFX.suspend();};
    const resumeAll=()=>{SFX.resume();BGM.resume();TitleBGM.resume();};
    document.addEventListener("visibilitychange",()=>{if(document.hidden)pauseAll();else resumeAll();});
    addEventListener("pagehide",pauseAll);
    addEventListener("pageshow",event=>{if(!document.hidden&&event.persisted)resumeAll();});
  }

  function buildTitleStars() {
    const field=$("#title-stars");
    if(!field||field.childElementCount)return;
    const stars=[
      [8,7,.9,.1],[20,13,.65,.7],[34,5,.75,1.2],[52,11,1,.3],[71,7,.7,1.6],[88,14,.85,.9],
      [13,23,.7,1.4],[29,26,.95,.2],[61,22,.7,1.1],[82,27,1,.5],[94,34,.65,1.8],
      [7,41,.75,.9],[21,48,1,.15],[76,44,.8,1.35],[91,52,.7,.45],
      [12,58,.7,1.7],[86,61,.95,.25],[6,73,.75,.6],[18,80,.9,1.25],[78,77,.7,.1],[94,84,.85,1.5]
    ];
    stars.forEach(([x,y,scale,delay],index)=>{
      const star=document.createElement("i");
      star.className=`title-star ${index%5===0?"cross":""}`;
      star.style.setProperty("--x",`${x}%`);
      star.style.setProperty("--y",`${y}%`);
      star.style.setProperty("--scale",scale);
      star.style.setProperty("--delay",`${delay}s`);
      field.appendChild(star);
    });
  }

  function initTitle() {
    const screen=$("#title-screen");
    if(!screen){resetGame();return;}
    buildTitleStars();
    const notice=$("#title-notice");
    const one=$("#title-one-player");
    const two=$("#title-two-player");
    const download=$("#title-download-assets");
    download?.addEventListener("click",()=>{SFX.menuConfirm?.();showCardGallery();});
    const factionSelect=$("#faction-select");
    const scenarioSelect=$("#scenario-select");
    const scenarioButtons=[...document.querySelectorAll("[data-scenario]")];
    const gameShell=$(".game-shell");
    const clearNotice=()=>{notice?.classList.remove("show","warning");};
    const resumeTitleMusic=()=>{
      if(screen.classList.contains("show")&&!screen.classList.contains("leaving"))TitleBGM.start();
    };
    document.addEventListener("pointerdown",resumeTitleMusic,true);
    document.addEventListener("keydown",resumeTitleMusic,true);
    if(storeGet(MUTE_KEY,false)){soundMuted=true;SFX.setMuted(true);TitleBGM.setMuted(true);BGM.setMuted(true,{play:false});}
    renderTitleSoundButton();
    $("#title-sound")?.addEventListener("click",event=>{event.stopPropagation();setAllSoundMuted(!soundMuted);if(!soundMuted)SFX.menuConfirm?.();});
    TitleBGM.start();
    let selectingMode=null;
    let firstFaction=null;
    let selectedAiMode="normal";
    const selectTitle=$("#faction-select-title");
    const selectDescription=$("#faction-select-description");
    const selectEyebrow=$("#faction-select-eyebrow");
    const factionButtons=[...factionSelect.querySelectorAll("[data-faction]")];
    const secretToggle=$("#secret-team-toggle");
    const secretDrawer=$("#secret-team-drawer");
    const secretButtons=[...factionSelect.querySelectorAll("#secret-team-drawer [data-faction]")];
    const aiModeSelect=$("#ai-mode-select");
    const aiModeButtons=[...factionSelect.querySelectorAll("[data-ai-mode]")];
    const setAiMode=value=>{
      selectedAiMode=value==="hard"?"hard":"normal";
      aiModeButtons.forEach(button=>{const selected=button.dataset.aiMode===selectedAiMode;button.classList.toggle("selected",selected);button.setAttribute("aria-pressed",selected?"true":"false");});
    };
    aiModeButtons.forEach(button=>button.addEventListener("click",()=>{SFX.menuConfirm();setAiMode(button.dataset.aiMode);}));
    // Draft d'Unités (option) : après le choix des deux équipes, leurs Unités forment un pool commun pioché à tour de rôle.
    let draftEnabled=false;
    const draftSelect=$("#draft-select");
    const draftButtons=[...factionSelect.querySelectorAll("[data-draft]")];
    const setDraft=on=>{draftEnabled=!!on;draftButtons.forEach(button=>{const selected=(button.dataset.draft==="on")===draftEnabled;button.classList.toggle("selected",selected);button.setAttribute("aria-pressed",selected?"true":"false");});};
    draftButtons.forEach(button=>button.addEventListener("click",()=>{SFX.menuConfirm();setDraft(button.dataset.draft==="on");}));
    const setSecretRevealed=(revealed,{focus=false}={})=>{
      factionSelect.classList.toggle("secret-revealed",revealed);
      secretToggle?.setAttribute("aria-expanded",revealed?"true":"false");
      secretToggle?.setAttribute("aria-label",revealed?"Masquer Secret / GQX":"Afficher Secret / GQX");
      if(secretToggle)secretToggle.innerHTML=UI_ICON_INLINE(revealed?"chevLeft":"chevRight");
      secretDrawer?.setAttribute("aria-hidden",revealed?"false":"true");
      secretButtons.forEach(button=>button.tabIndex=revealed?0:-1);
      if(focus&&revealed)secretButtons.find(button=>!button.disabled)?.focus();
    };
    secretToggle?.addEventListener("click",()=>{
      SFX.menuConfirm();
      const revealed=!factionSelect.classList.contains("secret-revealed");
      setSecretRevealed(revealed,{focus:revealed});
    });
    const showFactionStep=(nextMode,step=1)=>{
      selectingMode=nextMode;
      // En « Non officiel », le tiroir Secret / GQX est le seul contenu : il reste ouvert.
      setSecretRevealed(selectedEdition==="unofficial");
      factionSelect.classList.toggle("opponent-step",step===2);
      const showAiMode=nextMode==="ai"&&step===2;
      if(aiModeSelect)aiModeSelect.hidden=!showAiMode;
      // En ligne, l'hôte choisit les deux équipes ; avec le draft, l'invité pioche ensuite ses Unités sur son appareil.
      if(draftSelect)draftSelect.hidden=step!==2||squadSize!==3;
      if(squadSize!==3)setDraft(false);
      // Deux camps ne peuvent pas aligner la même Unité, sauf celles qui gèrent le miroir (EX-01 / EX-02).
      const firstIds=step===2&&firstFaction?squadUnitIds(firstFaction):[];
      factionButtons.forEach(button=>{button.disabled=step===2&&button.dataset.faction!=="custom"&&squadUnitIds(button.dataset.faction).some(id=>firstIds.includes(id)&&!E.mirrorSafeUnit(id));});
      const backButton=$("#faction-select-back");if(backButton)backButton.textContent=step===2?"‹ Retour à l’équipe du Joueur 1":"‹ Retour au choix du terrain";
      selectEyebrow.textContent=nextMode==="ai"?(step===1?"1 JOUEUR // VOTRE ÉQUIPE":"1 JOUEUR // ADVERSAIRE IA"):(step===1?"2 JOUEURS // JOUEUR 1":"2 JOUEURS // JOUEUR 2");
      selectTitle.textContent=step===1?"Choisissez votre équipe":nextMode==="ai"?"Choisissez l’équipe adverse":"Joueur 2 : choisissez votre équipe";
      selectDescription.textContent=nextMode==="ai"&&step===2?"L’IA joue l’équipe choisie en se fondant uniquement sur les informations publiques":nextMode==="ai"?"Vous choisirez ensuite l’équipe à affronter":"Chaque joueur choisit son équipe (EX-01 et EX-02 peuvent s’affronter en match miroir)";
      factionSelect.classList.add("show");
      factionSelect.setAttribute("aria-hidden","false");
      factionButtons.find(button=>!button.disabled&&button.offsetParent)?.focus();
    };
    // Après le nombre de joueurs : jeu officiel (boîtes sorties) ou set de démonstration d'origine.
    let selectedEdition="standard";
    // Format 5 contre 5 (Deluxe Set 01) : équipe libre ou coffret complet, puis seulement les scénarios 5 contre 5.
    let squadSize=3;
    const formatTexts=[[".dx01-group .faction-group-title small","3 CONTRE 3 · 3 UNITÉS SUR LES 5 DU CAMP","5 CONTRE 5 · LES 5 UNITÉS DU CAMP + LE VAISSEAU"],
      ["[data-faction=\"dx01-box-fed\"] em","Choisissez 3 Unités du coffret · paquet de 9 Tactiques légal","Les 5 Unités du coffret, avec la White Base · paquet de 9 Tactiques légal"],
      ["[data-faction=\"dx01-box-zeon\"] em","Choisissez 3 Unités du coffret · paquet de 9 Tactiques légal","Les 5 Unités du coffret, avec le Musaï · paquet de 9 Tactiques légal"],
      ["[data-faction=\"custom\"] .faction-option-copy > span","3 UNITÉS AU CHOIX","5 UNITÉS AU CHOIX + LE VAISSEAU DU CAMP"]];
    const setFormatTexts=()=>{for(const [selector,three,five] of formatTexts){const el=factionSelect.querySelector(selector);if(el)el.textContent=squadSize===5?five:three;}};
    // Le terrain fixe le format (3 contre 3 ou 5 contre 5) et donc les équipes proposées ensuite.
    const applyFormat=()=>{
      squadSize=D.map?.squadSize||3;
      const edition=squadSize===5?"five":selectedEdition;
      for(const name of ["standard","demo","unofficial","five"])factionSelect.classList.toggle(`edition-${name}`,name===edition);
      setFormatTexts();
    };
    const chooseEdition=nextMode=>{
      const overlay=openExtras(`<span class="eyebrow">${nextMode==="ai"?"1 JOUEUR":nextMode==="online"?"EN LIGNE":"2 JOUEURS"} // CHOISIR LE JEU</span><h2>À quoi voulez-vous jouer ?</h2><div class="edition-options"><button type="button" class="edition-option" data-edition="standard"><strong>JEU OFFICIEL</strong><small>Starter Set, extensions et Deluxe Set · cartes officielles Bandai en anglais · équipes toutes faites ou équipe libre</small></button><button type="button" class="edition-option cc-option" data-edition="challenger"><strong>TOURNOI · CHALLENGER CUP</strong><small>Format officiel de tournoi : chaque joueur compose un réservoir de 4 Unités et 12 cartes, puis choisit en secret 3 Unités et 9 cartes en voyant le réservoir adverse</small></button><button type="button" class="edition-option" data-edition="unofficial"><strong>NON OFFICIEL</strong><small>Les équipes créées par l’auteur du jeu : Secret (EVA-01, Mazinger Z, Mechazawa) et GQX. Cartes maison en thaï, texte français à côté</small></button><button type="button" class="edition-option" data-edition="demo"><strong>DÉMO</strong><small>Le duel d’initiation d’origine : Fédération contre Zeon, avec les cartes du set de démonstration (en thaï, texte français à côté)</small></button>${nextMode==="ai"?`<button type="button" class="edition-option daily-option" data-edition="daily"><strong>DÉFI DU JOUR</strong><small>${new Date().getDay()===0?"Dimanche, 5 contre 5 : carte aléatoire 5 contre 5, un camp du coffret Deluxe Set 01 contre l’autre, chacun avec son vaisseau":"Carte et équipes tirées au sort"}, les mêmes pour tout le monde aujourd’hui · contre l’IA Difficile · ${esc(dailySummaryText(dailyChallenge().key))}</small></button>`:""}</div><div class="extras-actions"><button type="button" class="action-btn" data-edition-back>‹ Retour</button></div>`,"Choix du jeu");
      // Revenir au titre depuis « Créer une partie en ligne » ferme le salon (et le bandeau EN LIGNE).
      overlay.querySelector("[data-edition-back]").addEventListener("click",()=>{if(nextMode==="online"&&net.role)netLeave();closeExtras();one.inert=false;two.inert=false;if(download)download.inert=false;});
      overlay.querySelectorAll("[data-edition]").forEach(button=>button.addEventListener("click",()=>{
        SFX.menuConfirm();
        if(button.dataset.edition==="daily"){
          closeExtras();
          const daily=dailyChallenge();
          D.customSquads["daily-fed"]=daily.player;D.tacticDecks["daily-fed"]=daily.playerDeck;
          D.customSquads["daily-zeon"]=daily.ai;D.tacticDecks["daily-zeon"]=daily.aiDeck;
          ensureMap(daily.mapId);selectedScenarioId=daily.mapId;D.map=D.maps[daily.mapId];
          setAiMode("hard");pendingDaily=daily.key;
          launch("ai",{fed:"daily-fed",zeon:"daily-zeon"},daily.carriers?{carriers:daily.carriers}:undefined);
          return;
        }
        selectedEdition=button.dataset.edition;
        closeExtras();showScenarioStep(nextMode);
      }));
      overlay.dataset.locked="1";overlay.querySelector("[data-edition]")?.focus();
    };
    // Ordre des écrans : nombre de joueurs > jeu > terrain > équipes.
    const showScenarioStep=nextMode=>{
      selectingMode=nextMode;firstFaction=null;
      // Démo et non officiel : équipes de 3, donc pas de scénario 5 contre 5 (ni de carte aléatoire 5 contre 5).
      scenarioSelect?.classList.toggle("edition-limited",selectedEdition!=="standard");
      if(selectedEdition!=="standard"&&randomFormat===5)setRandomFormat(3);
      if(!randomMapChoice)setRandomMapChoice(GA_MAPGEN.randomSeed());
      factionSelect?.classList.remove("show","opponent-step","secret-revealed");
      factionSelect?.setAttribute("aria-hidden","true");
      scenarioSelect?.classList.add("show");
      scenarioSelect?.setAttribute("aria-hidden","false");
      scenarioButtons[0]?.focus();
    };
    const launch=(nextMode,factions,extras={})=>{
      matchCarriers=extras.carriers||null;matchScenarioDecks=extras.decks||null;
      if(screen.classList.contains("leaving"))return;
      matchMode=nextMode;
      matchAiMode=nextMode==="ai"?selectedAiMode:"normal";
      matchFactions={...factions};
      humanTeam=nextMode==="ai"||nextMode==="online"?"fed":null;
      aiTeam=nextMode==="ai"?"zeon":null;
      factionSelect?.classList.remove("show","opponent-step","secret-revealed");
      factionSelect?.setAttribute("aria-hidden","true");
      one.inert=false;if(download)download.inert=false;
      two.inert=false;
      document.removeEventListener("pointerdown",resumeTitleMusic,true);
      document.removeEventListener("keydown",resumeTitleMusic,true);
      TitleBGM.stop();
      SFX.unlock();
      SFX.menuConfirm();
      // Secret Team receives its dedicated theme only once when the match launches.
      // After this point the player's manual music/off choice is never overridden.
      if(Object.values(matchFactions).includes("secret"))BGM.select("secret");
      else BGM.start();
      screen.classList.add("leaving");
      document.body.classList.remove("title-active");
      setTimeout(()=>{
        screen.classList.remove("show","leaving");
        gameShell?.removeAttribute("inert");
        gameShell?.setAttribute("aria-hidden","false");
        resetGame();
        if(nextMode==="online")netStartHost();
        if(nextMode==="ai")gameShell?.focus();
      },460);
    };
    one?.addEventListener("click",()=>{
      SFX.unlock();
      SFX.menuConfirm();
      clearNotice();
      one.inert=true;if(download)download.inert=true;
      two.inert=true;
      firstFaction=null;
      setAiMode("normal");setDraft(false);
      chooseEdition("ai");
    });
    factionButtons.forEach(button=>button.addEventListener("click",()=>{
      SFX.menuConfirm();
      const proceed=faction=>{
        if(!firstFaction){firstFaction=faction;showFactionStep(selectingMode,2);return;}
        if(draftEnabled){
          const mode=selectingMode,first=firstFaction;
          factionSelect?.classList.remove("show");factionSelect?.setAttribute("aria-hidden","true");
          openUnitDraft(mode,first,faction,factions=>launch(mode,factions),()=>showFactionStep(mode,2));
          return;
        }
        const factions={fed:firstFaction,zeon:faction},mode=selectingMode;
        if(D.map?.carriers){factionSelect?.classList.remove("show");factionSelect?.setAttribute("aria-hidden","true");openFivePrep(mode,factions,extras=>launch(mode,factions,extras),()=>showFactionStep(mode,2));return;}
        launch(mode,factions);
      };
      if(button.dataset.faction==="custom"){
        const side=firstFaction?"zeon":"fed";
        const taken=firstFaction?squadUnitIds(firstFaction).filter(id=>!E.mirrorSafeUnit(id)):[];
        openSquadBuilder(side,taken,selectingMode==="ai"&&side==="zeon",proceed,squadSize);return;
      }
      // Deluxe Set 01 (coffret 5 contre 5) : en 3 contre 3, on choisit 3 des 5 Unités d'un camp (livret p.39).
      const box={"dx01-box-fed":{team:"dx01-fed",label:"DELUXE SET 01 · FÉDÉRATION",suggestion:["dx-gundam","dx-guncannon","dx-guntank"],suggestionLabel:"Trio classique (Gundam, Guncannon, Guntank)"},
        "dx01-box-zeon":{team:"dx01-zeon",label:"DELUXE SET 01 · ZEON",suggestion:["zeong","rick-dom","zaku-i"],suggestionLabel:"Trio conseillé (Zeong, Rick Dom, Zaku I)"}}[button.dataset.faction];
      if(box){
        const side=firstFaction?"zeon":"fed";
        const taken=firstFaction?squadUnitIds(firstFaction).filter(id=>!E.mirrorSafeUnit(id)):[];
        const pool=D.units.filter(u=>u.team===box.team&&!u.carrier).map(u=>u.id);
        // 5 contre 5 : le coffret a exactement 5 Unités, il n'y a rien à choisir — équipe toute faite, paquet légal tiré au sort.
        if(squadSize===5&&pool.length===5&&!pool.some(id=>taken.includes(id))){proceed(E.registerCustomSquad(side,pool,E.buildCustomDeck(pool,Math.random)));return;}
        openSquadBuilder(side,taken,selectingMode==="ai"&&side==="zeon",proceed,squadSize,squadSize===5?{pool,label:box.label,suggestion:pool,suggestionLabel:"Les 5 Unités du coffret"}:{pool,label:box.label,suggestion:box.suggestion,suggestionLabel:box.suggestionLabel});return;
      }
      proceed(button.dataset.faction);
    }));
    // Partie d'entraînement : lancée depuis le Guide, avec un état préparé (voir startTutorial).
    // Revanche : mêmes équipes et même terrain (contre l'IA ou sur un même écran), camps éventuellement inversés.
    // Un défi du jour rejoué sans inverser les camps compte comme un nouvel essai.
    rematchLauncher=swap=>{
      const mode=matchMode,aiLevel=matchAiMode,scenario=selectedScenarioId,daily=state?.dailyChallenge||null,extras={carriers:matchCarriers,decks:matchScenarioDecks};
      const factions=swap?{fed:matchFactions.zeon,zeon:matchFactions.fed}:{...matchFactions};
      returnToTitle();
      selectedScenarioId=scenario;if(ensureMap(scenario))D.map=D.maps[scenario];
      setAiMode(aiLevel);setDraft(false);
      if(daily&&!swap&&daily===dailyChallenge().key)pendingDaily=daily;
      launch(mode,factions,swap?{carriers:extras.carriers&&{fed:extras.carriers.zeon,zeon:extras.carriers.fed},decks:extras.decks&&{fed:extras.decks.zeon,zeon:extras.decks.fed}}:extras);
    };
    tutorialLauncher=(save,factions)=>{selectedScenarioId=save.scenario;D.map=D.maps[selectedScenarioId];setAiMode("normal");pendingResume=save;launch("ai",factions);};
    $("#title-resume")?.addEventListener("click",()=>{
      const save=loadGameSnapshot();if(!save){refreshResumeButton();return;}
      for(const [faction,squad] of Object.entries(save.custom||{})){D.customSquads[faction]=squad.units;D.tacticDecks[faction]=squad.deck;}
      ensureMap(save.scenario);selectedScenarioId=save.scenario;D.map=D.maps[selectedScenarioId];
      setAiMode(save.matchAiMode);pendingResume=save;
      launch(save.matchMode,save.matchFactions);
    });
    refreshResumeButton();
    const toTeams=()=>{
      scenarioSelect?.classList.remove("show");scenarioSelect?.setAttribute("aria-hidden","true");
      if(selectedEdition==="challenger"){const mode=selectingMode;openChallengerCup(mode,factions=>launch(mode,factions),()=>{netCc=null;closeExtras();showScenarioStep(mode);});return;}
      applyFormat();showFactionStep(selectingMode,1);
    };
    scenarioButtons.forEach(button=>button.addEventListener("click",()=>{
      if(!selectingMode)return;
      SFX.menuConfirm();
      if(button.dataset.scenario==="random"&&randomMapChoice){D.maps[randomMapChoice.id]=randomMapChoice;selectedScenarioId=randomMapChoice.id;D.map=randomMapChoice;randomMapChoice=null;toTeams();return;}
      selectedScenarioId=D.maps?.[button.dataset.scenario]?button.dataset.scenario:"sleeping-leviathan";
      D.map=D.maps?.[selectedScenarioId]||D.map;
      toTeams();
    }));
    $("#scenario-select-back")?.addEventListener("click",()=>{
      SFX.menuConfirm();
      scenarioSelect?.classList.remove("show");
      scenarioSelect?.setAttribute("aria-hidden","true");
      chooseEdition(selectingMode);
    });
    $("#faction-select-back")?.addEventListener("click",()=>{
      SFX.menuConfirm();
      if(firstFaction){firstFaction=null;showFactionStep(selectingMode,1);return;}
      showScenarioStep(selectingMode);
    });
    // Deux joueurs : sur le même écran, ou en ligne (créer une partie / rejoindre avec un code).
    const enterAsGuest=()=>{
      matchMode="online";humanTeam="zeon";aiTeam=null;matchAiMode="normal";
      closeExtras();factionSelect?.classList.remove("show","opponent-step","secret-revealed");factionSelect?.setAttribute("aria-hidden","true");
      one.inert=false;two.inert=false;if(download)download.inert=false;
      document.removeEventListener("pointerdown",resumeTitleMusic,true);document.removeEventListener("keydown",resumeTitleMusic,true);
      TitleBGM.stop();SFX.unlock();BGM.start();
      screen.classList.add("leaving");document.body.classList.remove("title-active");document.body.classList.add("net-guest");
      setTimeout(()=>{screen.classList.remove("show","leaving");gameShell?.removeAttribute("inert");gameShell?.setAttribute("aria-hidden","false");
        if(!state){const board=$("#board");if(board)board.innerHTML=`<text x="390" y="320" text-anchor="middle" fill="#9fb4c5" font-size="18">En attente de l’hôte… (code ${esc(net.code)})</text>`;}},460);
    };
    // Fenêtre « Rejoindre » ; prefill vient d'un lien d'invitation (?join=CODE, QR code de l'hôte).
    const openJoinBox=(prefill="")=>{
      const box=openExtras(`<span class="eyebrow">2 JOUEURS // REJOINDRE</span><h2>Code de la partie</h2><p class="squad-hint">${prefill?"Vous avez été invité à cette partie : appuyez sur « Rejoindre ».":"Le joueur 1 voit ce code en haut de son écran après avoir créé la partie."}</p><input class="net-code-input" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD" aria-label="Code de la partie"><p class="net-error" role="alert"></p><div class="extras-actions"><button class="action-btn" data-join-back>‹ Retour</button><button class="primary-btn" data-join-go>Rejoindre</button></div>`,"Rejoindre une partie");
      box.dataset.locked="1";
      const input=box.querySelector(".net-code-input"),error=box.querySelector(".net-error");if(prefill){input.value=prefill;box.querySelector("[data-join-go]").focus();}else input.focus();
      const go=()=>{const code=input.value.toUpperCase().replace(/[^A-Z]/g,"");if(code.length!==4){error.textContent="Le code fait 4 lettres";return;}
        error.textContent="Connexion…";netJoin(code,()=>enterAsGuest(),message=>{error.textContent=message||"Connexion impossible";});};
      box.querySelector("[data-join-go]").addEventListener("click",go);input.addEventListener("keydown",e=>{if(e.key==="Enter")go();});
      box.querySelector("[data-join-back]").addEventListener("click",()=>{closeExtras();chooseOnline();});
    };
    const chooseOnline=()=>{
      const overlay=openExtras(`<span class="eyebrow">2 JOUEURS // COMMENT JOUER ?</span><h2>Deux joueurs</h2><div class="edition-options">
        <button type="button" class="edition-option" data-two="local"><strong>SUR CET ÉCRAN</strong><small>Chacun son tour sur le même appareil</small></button>
        <button type="button" class="edition-option" data-two="host"><strong>CRÉER UNE PARTIE EN LIGNE</strong><small>Vous êtes le joueur 1 : vous choisissez les équipes et le terrain, puis donnez le code à votre adversaire</small></button>
        <button type="button" class="edition-option" data-two="join"><strong>REJOINDRE UNE PARTIE</strong><small>Entrez le code à 4 lettres donné par le joueur 1</small></button>
      </div><div class="extras-actions"><button class="action-btn" data-two-back>‹ Retour</button></div>`,"Deux joueurs");
      overlay.dataset.locked="1";
      overlay.querySelector("[data-two-back]").addEventListener("click",()=>{closeExtras();one.inert=false;two.inert=false;if(download)download.inert=false;});
      overlay.querySelector('[data-two="local"]').addEventListener("click",()=>{SFX.menuConfirm();closeExtras();chooseEdition("hotseat");});
      overlay.querySelector('[data-two="host"]').addEventListener("click",()=>{SFX.menuConfirm();closeExtras();netHost(()=>showInvite());chooseEdition("online");});
      overlay.querySelector('[data-two="join"]').addEventListener("click",()=>{SFX.menuConfirm();openJoinBox();});
      overlay.querySelector("[data-two]")?.focus();
    };
    two?.addEventListener("click",()=>{
      SFX.unlock();SFX.menuConfirm();clearNotice();one.inert=true;if(download)download.inert=true;two.inert=true;firstFaction=null;chooseOnline();
    });
    const invited=inviteCodeFromUrl();
    if(invited&&two){one.inert=true;if(download)download.inert=true;two.inert=true;firstFaction=null;openJoinBox(invited);}
  }

  // Position à l'écran d'une case, dans le repère du plateau. En vue en relief, c'est la position projetée
  // (rotation, inclinaison, hauteur de la case) : les effets de combat (visée, tirs, impacts) s'y placent.
  function boardPoint(q,r) {
    const size=27,x0=72,y0=32,dx=size*1.5,dy=Math.sqrt(3)*size;
    const flat={x:x0+q*dx,y:y0+(r+(q&1)*.5)*dy};
    if(typeof isoView==="undefined"||!isoView||!D.map)return flat;
    const theta=isoAngle*Math.PI/180,cos=Math.cos(theta),sin=Math.sin(theta);
    const mid={x:x0+(D.map.cols-1)*dx/2,y:y0+(D.map.rows-.5)*dy/2};
    const x=mid.x+(flat.x-mid.x)*cos-(flat.y-mid.y)*sin,y=mid.y+(flat.x-mid.x)*sin+(flat.y-mid.y)*cos;
    const e=state?.board?.[E.key(q,r)]?.elevation||0;
    return {x,y:mid.y+(y-mid.y)*ISO.tilt-e*ISO.level-6};
  }

  function clearAttackTargetingFx({complete=false}={}) {
    if(targetingFxTimer){clearTimeout(targetingFxTimer);targetingFxTimer=null;}
    if(targetingFxFailsafeTimer){clearTimeout(targetingFxFailsafeTimer);targetingFxFailsafeTimer=null;}
    if(targetingFxFrame){cancelAnimationFrame(targetingFxFrame);targetingFxFrame=null;}
    targetingFxGroup?.remove();targetingFxGroup=null;
    const callback=complete?targetingFxCompletion:null;
    targetingFxCompletion=null;attackTargetingBusy=false;aiEffectPending=false;
    if(callback)callback();
  }

  function playAttackTargetingFx({from,to,team="fed",garrison=false,onComplete=()=>{}}) {
    const svg=$("#board");
    if(!svg||from?.q==null||to?.q==null){onComplete();return;}
    clearAttackTargetingFx();
    combatCameraFocus(from,to);
    const a=boardPoint(from.q,from.r),b=boardPoint(to.q,to.r);
    const ns="http://www.w3.org/2000/svg";
    const group=document.createElementNS(ns,"g");
    group.classList.add("attack-targeting-fx");
    group.classList.add(team==="zeon"?"team-zeon":"team-fed");
    if(garrison)group.classList.add("garrison-target");
    group.innerHTML=`<line class="targeting-guide" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"></line><g class="targeting-reticle" transform="translate(${a.x} ${a.y})"><circle class="targeting-ring outer" r="19"></circle><circle class="targeting-ring inner" r="9"></circle><path class="targeting-cross" d="M-25 0H-12 M12 0H25 M0-25V-12 M0 12V25"></path><path class="targeting-corners" d="M-20-12V-20H-12 M12-20H20V-12 M20 12V20H12 M-12 20H-20V12"></path></g><g transform="translate(${b.x} ${b.y})"><g class="target-lock-mark"><circle r="22"></circle><path d="M-28 0H-18 M18 0H28 M0-28V-18 M0 18V28"></path></g></g>`;
    const reduced=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const travelTime=reduced?70:470;
    const lockTime=reduced?70:190;
    const epoch=gameEpoch;
    attackTargetingBusy=true;
    if(isAiTurn())aiEffectPending=true;
    menuOpen=false;menuView="main";renderAll();
    svg.appendChild(group);targetingFxGroup=group;targetingFxCompletion=()=>{if(epoch===gameEpoch)onComplete();};
    const reticle=group.querySelector(".targeting-reticle");
    const lock=group.querySelector(".target-lock-mark");
    const started=performance.now();
    const ease=t=>1-Math.pow(1-t,3);
    const step=now=>{
      if(epoch!==gameEpoch){clearAttackTargetingFx();return;}
      const t=Math.min(1,(now-started)/travelTime);
      const e=ease(t);
      const x=a.x+(b.x-a.x)*e,y=a.y+(b.y-a.y)*e;
      reticle.setAttribute("transform",`translate(${x} ${y})`);
      if(t<1){targetingFxFrame=requestAnimationFrame(step);return;}
      targetingFxFrame=null;reticle.classList.add("locked");lock.classList.add("show");
      targetingFxTimer=setTimeout(()=>clearAttackTargetingFx({complete:true}),lockTime);
    };
    // requestAnimationFrame may stop entirely in a background tab. This wall-clock
    // fallback resolves the visual step independently, and the AI watchdog can also
    // cancel the same state safely if browser timer throttling delays this callback.
    targetingFxFailsafeTimer=setTimeout(()=>clearAttackTargetingFx({complete:true}),travelTime+lockTime+900);
    targetingFxFrame=requestAnimationFrame(step);
  }

  function spawnShotFx(from,to) {
    const svg=$("#board"); if(!svg||from?.q==null||to?.q==null)return;
    const a=boardPoint(from.q,from.r),b=boardPoint(to.q,to.r);
    const ns="http://www.w3.org/2000/svg";
    const group=document.createElementNS(ns,"g");group.classList.add("combat-shot-fx");
    group.innerHTML=`<line class="combat-shot-glow" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"></line><line class="combat-shot-line" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"></line>`;
    svg.appendChild(group);setTimeout(()=>group.remove(),420);
  }

  function spawnImpactFx(q,r,destroyed=false,garrison=false) {
    const svg=$("#board"); if(!svg||q==null||r==null)return;
    const {x,y}=boardPoint(q,r);const ns="http://www.w3.org/2000/svg";
    const group=document.createElementNS(ns,"g");
    group.setAttribute("transform",`translate(${x} ${y})`);
    group.classList.add(destroyed?"combat-explosion-fx":"combat-impact-fx");
    if(garrison)group.classList.add("garrison-fx");
    if(destroyed){
      const explosionSrc=assetPath("assets/fx/explosion.gif");
      const spriteSize=garrison?124:96;
      const spriteOffset=-spriteSize/2;
      group.innerHTML=`<circle class="explosion-backflash" r="12"></circle><image class="explosion-sprite" href="${explosionSrc}" x="${spriteOffset}" y="${spriteOffset}" width="${spriteSize}" height="${spriteSize}" preserveAspectRatio="xMidYMid meet"></image><circle class="explosion-shockwave" r="18"></circle><g class="explosion-embers">${Array.from({length:12},(_,i)=>`<line transform="rotate(${i*30})" x1="0" y1="-18" x2="0" y2="-${30+(i%3)*6}"></line>`).join("")}</g>`;
    }else{
      group.innerHTML=`<circle class="impact-flash" r="8"></circle><circle class="impact-ring" r="9"></circle><path class="impact-spark" d="M-17 0 H17 M0 -17 V17 M-12 -12 L12 12 M12 -12 L-12 12"></path>`;
    }
    svg.appendChild(group);setTimeout(()=>group.remove(),destroyed?900:440);
  }

  function shakeDamageTarget({targetUnitId,q,r,garrison=false}) {
    const node=targetUnitId
      ? document.querySelector(`.unit-node[data-unit-id="${targetUnitId}"]`)
      : garrison?document.querySelector(`.hex[data-q="${q}"][data-r="${r}"] .feature-token.garrison`):null;
    if(!node)return;
    node.classList.remove("combat-hit");
    void node.getBoundingClientRect?.();
    node.classList.add("combat-hit");
    setTimeout(()=>node.classList.remove("combat-hit"),420);
  }

  function playDamageFeedback({to,targetUnitId=null,garrison=false,destroyed=false},epoch=gameEpoch) {
    if(!to||to.q==null)return;
    requestAnimationFrame(()=>{
      if(epoch!==gameEpoch)return;
      spawnImpactFx(to.q,to.r,destroyed,garrison);
      if(destroyed)SFX.explosion();
      else { shakeDamageTarget({targetUnitId,q:to.q,r:to.r,garrison});SFX.hit(); }
    });
  }

  function playCombatFeedback({from,to,targetUnitId=null,garrison=false,destroyed=false}) {
    if(!to||to.q==null)return;
    const epoch=gameEpoch;
    requestAnimationFrame(()=>{
      if(epoch!==gameEpoch)return;
      spawnShotFx(from,to);SFX.shot();
      setTimeout(()=>{if(epoch===gameEpoch)playDamageFeedback({to,targetUnitId,garrison,destroyed},epoch);},115);
    });
  }

  function spawnBazookaBonusFx(q,r,index,total) {
    const svg=$("#board"); if(!svg||q==null||r==null)return;
    const {x,y}=boardPoint(q,r);const ns="http://www.w3.org/2000/svg";
    const group=document.createElementNS(ns,"g");
    group.setAttribute("transform",`translate(${x} ${y})`);
    group.classList.add("bazooka-bonus-fx");
    group.innerHTML=`<circle class="bazooka-bonus-flash" r="10"></circle><circle class="bazooka-bonus-ring" r="12"></circle><g class="bazooka-bonus-popup"><rect x="-38" y="-55" width="76" height="20" rx="5"></rect><text x="0" y="-41">+1 DÉGÂTS</text><text class="bazooka-bonus-count" x="0" y="-65">BONUS ${index}/${total}</text></g>`;
    svg.appendChild(group);
    setTimeout(()=>group.remove(),650);
  }

  function playBazookaCriticalVolley({from,to,targetUnitId=null,garrison=false,destroyed=false,count=0}) {
    const bonus=Math.max(0,Number(count)||0);
    if(!bonus){playCombatFeedback({from,to,targetUnitId,garrison,destroyed});return;}
    const epoch=gameEpoch;
    // Let the normal attack land first, then visibly fire one extra shell per rescued Garrison.
    playCombatFeedback({from,to,targetUnitId,garrison,destroyed:false});
    const step=310;
    for(let i=0;i<bonus;i++){
      setTimeout(()=>{
        if(epoch!==gameEpoch)return;
        spawnShotFx(from,to);SFX.shot();
        setTimeout(()=>{
          if(epoch!==gameEpoch)return;
          spawnImpactFx(to.q,to.r,false,garrison);
          spawnBazookaBonusFx(to.q,to.r,i+1,bonus);
          SFX.hit();
        },105);
      },step*(i+1));
    }
    if(destroyed){
      setTimeout(()=>{
        if(epoch!==gameEpoch)return;
        spawnImpactFx(to.q,to.r,true,garrison);SFX.explosion();
      },step*(bonus+1)+80);
    }
  }

  function playResolvedAttackFeedback({attacker,weapon,result,from,to,targetUnitId=null,garrison=false,destroyed=false}) {
    const bonus=weapon?.critical==="rescuedGarrisonDamage"&&result?.criticals>0?Math.max(0,Number(result.criticalBonusDamage)||0):0;
    if(bonus>0){
      addLog(`Bazooka Critical : ${bonus} Garnison(s) secourue(s) — Dégâts bonus +${bonus}`);
      playBazookaCriticalVolley({from,to,targetUnitId,garrison,destroyed,count:bonus});
    }else{
      playCombatFeedback({from,to,targetUnitId,garrison,destroyed});
    }
  }

  function escapeFxText(text) {
    return String(text ?? "").replace(/[&<>"]/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch]));
  }

  function spawnUnitStateFx(unit,kind,label) {
    const svg=$("#board");
    if(!svg||!unit||unit.q==null||unit.r==null)return;
    const {x,y}=boardPoint(unit.q,unit.r);
    const ns="http://www.w3.org/2000/svg";
    const group=document.createElementNS(ns,"g");
    group.setAttribute("transform",`translate(${x} ${y})`);
    group.classList.add("unit-state-fx",kind);
    group.innerHTML=`<circle class="state-fx-aura" r="20"></circle><circle class="state-fx-ring" r="24"></circle><path class="state-fx-rays" d="M0-30V-42 M0 30V42 M-30 0H-42 M30 0H42 M-22-22L-31-31 M22-22L31-31 M-22 22L-31 31 M22 22L31 31"></path><g class="state-fx-popup"><rect x="-39" y="-58" width="78" height="20" rx="5"></rect><text x="0" y="-44">${escapeFxText(label)}</text></g>`;
    svg.appendChild(group);
    if(kind==="upgrade")SFX.upgrade();else SFX.debuff();
    setTimeout(()=>group.remove(),1050);
  }

  function queueUnitStateFx(unit,kind,label,delay=35) {
    const unitId=unit?.id;
    const epoch=gameEpoch;
    setTimeout(()=>{
      if(epoch!==gameEpoch)return;
      const latest=unitId?state?.units?.find(candidate=>candidate.id===unitId):unit;
      spawnUnitStateFx(latest||unit,kind,label);
    },delay);
  }

  function spawnObjectiveCaptureFx(objective,team) {
    const svg=$("#board");
    if(!svg||!objective||objective.q==null||objective.r==null)return;
    const {x,y}=boardPoint(objective.q,objective.r);
    const ns="http://www.w3.org/2000/svg";
    const group=document.createElementNS(ns,"g");
    group.setAttribute("transform",`translate(${x} ${y})`);
    group.classList.add("objective-capture-fx",team);
    group.innerHTML=`<circle class="capture-flash" r="13"></circle><circle class="capture-ring ring-a" r="20"></circle><circle class="capture-ring ring-b" r="29"></circle><path class="capture-beam" d="M0 42V-62"></path><g class="capture-popup"><rect x="-58" y="-72" width="116" height="22" rx="5"></rect><text x="0" y="-57">OBJECTIF CAPTURÉ</text></g>`;
    svg.appendChild(group);
    const flag=document.querySelector(`.hex[data-q="${objective.q}"][data-r="${objective.r}"] .objective-flag`);
    if(flag){flag.classList.add("capture-pulse");setTimeout(()=>flag.classList.remove("capture-pulse"),900);}
    SFX.capture();
    setTimeout(()=>group.remove(),1250);
  }

  function queueObjectiveCaptureFx(objective,team,delay=40) {
    const epoch=gameEpoch;
    setTimeout(()=>{if(epoch===gameEpoch)spawnObjectiveCaptureFx(objective,team);},delay);
  }

  function spawnObjectiveScoreFx(objective,team) {
    const svg=$("#board");
    if(!svg||!objective||objective.q==null||objective.r==null)return;
    const {x,y}=boardPoint(objective.q,objective.r);
    const ns="http://www.w3.org/2000/svg";
    const group=document.createElementNS(ns,"g");
    group.setAttribute("transform",`translate(${x} ${y})`);
    group.classList.add("objective-score-fx",team);
    const points=E.objectiveVp(objective);
    group.innerHTML=`<circle class="score-flash" r="13"></circle><circle class="score-ring ring-a" r="20"></circle><circle class="score-ring ring-b" r="30"></circle><path class="score-beam" d="M0 46V-68"></path><g class="score-popup"><rect x="-32" y="-74" width="64" height="23" rx="6"></rect><text x="0" y="-58">+${points} PV</text></g>`;
    svg.appendChild(group);
    const flag=document.querySelector(`.hex[data-q="${objective.q}"][data-r="${objective.r}"] .objective-flag`);
    if(flag){flag.classList.add("score-pulse");setTimeout(()=>flag.classList.remove("score-pulse"),900);}
    SFX.objectiveScore();
    setTimeout(()=>group.remove(),1200);
  }

  function wait(ms) { return new Promise(resolve=>setTimeout(resolve,ms)); }

  function scheduleStartActivation(delay=0) {
    if(activationResumeTimer)clearTimeout(activationResumeTimer);
    const epoch=gameEpoch;
    activationResumeTimer=setTimeout(()=>{
      activationResumeTimer=null;
      if(epoch!==gameEpoch||state?.status!=="playing"||state.activeUnitId)return;
      startActivation();
    },Math.max(0,delay));
  }

  function clearActivationTemporaryEffects(unit) {
    if(!unit)return;
    if(unit.longRangeAssault){unit.weapons=unit.weapons.map(w=>w.lraBase||w);unit.longRangeAssault=false;}
    unit.veteranSwing=false;unit.hyperspeed=false;unit.saturatedFire=false;
    if(unit.nextAttackIgnoreLos)unit.weapons=unit.weapons.map(w=>w.debris?w.lraBase:w);
    unit.nextAttackStrength=0;unit.nextAttackIgnoreLos=false;unit.nextAttackSpent=false;
    unit.tempStrength=0;
    unit.tempDamage=0;
    unit.tempAccuracy=0;
    unit.movementBonus=0;unit.temporaryHover=false;unit.lastMovePath=null;
    unit.critFloorOverride=null;
    unit.heroBeamSaberBonus=0;
    unit.destroyUpgradeAfterAttack=false;
    unit.critBoost=false;
    unit.nextAttackDiscount=0;
    unit.lastShotBonus=false;
    unit.nextAttackCriticalOverdrive=false;
  }

  function finishDefeatedActiveActivation(unit,source="Réaction") {
    if(!unit||unit.id!==state.activeUnitId||unit.zone!=="reserve")return false;
    state.resolvedThisTick.add(unit.id);
    state.lastActivatedTeam=unit.team;
    state.activeUnitId=null;
    state.uniCombatScopes=[];
    clearActivationTemporaryEffects(unit);
    mode=null;
    movementDraft=null;
    menuOpen=false;
    menuView="main";
    pendingAttack=null;
    aiBusy=false;
    aiPreferredTargetKey=null;
    aiResponsePending=false;
    aiEffectPending=false;
    state.justDeployedUnitId=null;
    closeModal();
    addLog(`${unit.name} est détruit pendant son Activation (${source}) — fin immédiate de l’Activation`);
    renderAll();
    scheduleStartActivation(360);
    return true;
  }

  function ensurePhaseTransitionOverlay() {
    let overlay=$("#phase-transition-overlay");
    if(!overlay){
      overlay=document.createElement("div");
      overlay.id="phase-transition-overlay";
      overlay.className="phase-transition-overlay";
      document.body.appendChild(overlay);
    }
    return overlay;
  }

  function showPhaseTransition({eyebrow,title,subtitle="",winner=null}) {
    const overlay=ensurePhaseTransitionOverlay();
    overlay.innerHTML=`<div class="phase-transition-card ${winner?`winner ${winner}`:""}"><span class="phase-transition-eyebrow">${escapeFxText(eyebrow)}</span><h2>${escapeFxText(title)}</h2>${subtitle?`<p>${escapeFxText(subtitle)}</p>`:""}</div>`;
    overlay.classList.add("show");
    SFX.phaseShift();
    return overlay;
  }

  function updatePhaseTransition({eyebrow,title,subtitle="",winner=null}) {
    const overlay=ensurePhaseTransitionOverlay();
    overlay.innerHTML=`<div class="phase-transition-card winner-reveal ${winner||""}"><span class="phase-transition-eyebrow">${escapeFxText(eyebrow)}</span><h2>${escapeFxText(title)}</h2>${subtitle?`<p>${escapeFxText(subtitle)}</p>`:""}</div>`;
    overlay.classList.add("show");
  }

  function hidePhaseTransition() {
    const overlay=$("#phase-transition-overlay");
    if(overlay)overlay.classList.remove("show");
  }

  async function scoreClaimedObjectives(claimed,epoch=gameEpoch) {
    if(!claimed.length){
      await wait(720);
      return epoch===gameEpoch;
    }
    await wait(420);
    if(epoch!==gameEpoch)return false;
    for(const entry of claimed){
      if(epoch!==gameEpoch)return false;
      const objective=state.objectives.find(item=>item.id===entry.id);
      if(!objective)continue;
      const points=E.objectiveVp(objective);
      state.vp[entry.team]+=points;
      E.noteMatchEvent(state,{kind:"score",team:entry.team,objective:objective.number??objective.id,vp:points});
      renderHeader();
      addLog(`${teamName(entry.team)} contrôle un Objectif — +${points} PV`);
      spawnObjectiveScoreFx(objective,entry.team);
      await wait(680);
    }
    await wait(360);
    return epoch===gameEpoch;
  }

  // Operation Star One : tant que le poste de commandement de Kycilia tient, Zeon marque 5 PV en fin de Phase.
  function scoreKyciliaPost(){
    const post=E.kyciliaPost(state);if(!post)return;
    state.vp[post.team]+=5;addLog(`Le poste de commandement de Kycilia tient — ${teamMeta(post.team).short} +5 PV`);
    E.noteMatchEvent(state,{kind:"score",team:post.team,objective:"poste",vp:5});renderHeader();
  }
  async function runPhaseTransition(finalPhase=false) {
    if(transitionBusy)return;
    const epoch=gameEpoch;
    transitionBusy=true;
    state.activeUnitId=null;
    mode=null;
    movementDraft=null;
    menuOpen=false;
    menuView="main";
    const scoredPhase=state.phase;
    const claimed=state.objectives.filter(objective=>objective.owner&&(!E.supplyScenario(state)||objective.carrierId)).map(objective=>({id:objective.id,team:objective.owner}));
    renderAll();

    if(finalPhase){
      showPhaseTransition({eyebrow:"DÉCOMPTE FINAL DES OBJECTIFS",title:"FIN DE PARTIE",subtitle:"Décompte des points d’Objectif de la Phase 2"});
      if(!await scoreClaimedObjectives(claimed,epoch))return;
      scoreKyciliaPost();
      noteVpHistory();
      state.status="finished";
      state.winner=state.vp.fed===state.vp.zeon?(state.lastActivatedTeam||"zeon"):state.vp.fed>state.vp.zeon?"fed":"zeon";
      recordMatchResult();
      addLog(`Fin de la Phase ${scoredPhase} : points d’Objectif décomptés`);
      const winnerTitle=`VICTOIRE · ${teamName(state.winner)}`;
      updatePhaseTransition({eyebrow:"MISSION ACCOMPLIE",title:winnerTitle,subtitle:`${teamMeta("fed").short} ${state.vp.fed} PV  •  ${teamMeta("zeon").short} ${state.vp.zeon} PV`,winner:state.winner});
      renderHeader();
      await wait(1500);
      if(epoch!==gameEpoch)return;
      hidePhaseTransition();
      transitionBusy=false;
      renderAll();
      showResult();
      return;
    }

    showPhaseTransition({eyebrow:"PHASE 1 TERMINÉE",title:"PHASE 2",subtitle:"Décompte des points d’Objectif avant la Phase 2"});
    if(!await scoreClaimedObjectives(claimed,epoch))return;
    scoreKyciliaPost();
    noteVpHistory();
    addLog(`Fin de la Phase ${scoredPhase} : points d’Objectif décomptés`);
    state.phase=2;
    state.currentTick=11;
    state.round=1;
    const phaseTwoDraw=dealPendingPhaseTwoTactics();
    updatePhaseTransition({
      eyebrow:"PHASE 2 PRÊTE",
      title:"PHASE 2",
      subtitle:`Contrôle des Objectifs conservé • Tactiques non piochées réapprovisionnées +${phaseTwoDraw.fed} / +${phaseTwoDraw.zeon}`
    });
    addLog("Entrée en Phase 2 — les Objectifs conservent leur état");
    renderAll();
    await wait(820);
    if(epoch!==gameEpoch)return;
    hidePhaseTransition();
    transitionBusy=false;
    scheduleStartActivation();
  }

  function frUpgradeLabel(type) { const key=String(type||""); return ({shield:"BOUCLIER",speed:"VITESSE",strength:"FORCE",slow:"RALENTI",disarm:"DÉSARMEMENT",fracture:"FRACTURE"})[key]||key.toUpperCase(); }
  function grantUpgrade(unit,type,amount=1) {
    if(!unit?.upgrades||!type||amount<=0)return;
    unit.upgrades[type]=(unit.upgrades[type]||0)+amount;
    queueUnitStateFx(unit,"upgrade",`+${frUpgradeLabel(type)}`);
  }

  function applyDebuff(unit,type) {
    if(!unit?.statuses||!type||unit.entityType==="rws")return;
    unit.statuses[type]=true;
    queueUnitStateFx(unit,"debuff",frUpgradeLabel(type));
  }

  function playPickupFeedback(unit,pickups=[]) {
    pickups.filter(event=>event.type==="upgrade").forEach((event,index)=>queueUnitStateFx(unit,"upgrade",`+${frUpgradeLabel(event.upgrade)}`,45+index*140));
  }

  function returnToTitle() {
    if(net.role)netLeave();
    document.body.classList.remove("dice-kept");
    if(typeof refreshResumeButton==="function")setTimeout(refreshResumeButton,0);
    gameEpoch+=1;
    if(aiThinkingTimer){clearTimeout(aiThinkingTimer);aiThinkingTimer=null;}
    aiBusy=false;
    aiPerforming=false;
    aiPreferredTargetKey=null;
    aiResponsePending=false;
    aiEffectPending=false;
    if(activationResumeTimer){clearTimeout(activationResumeTimer);activationResumeTimer=null;}
    if(diceAnimationTimer){clearTimeout(diceAnimationTimer);diceAnimationTimer=null;}
    if(diceRollInterval){clearInterval(diceRollInterval);diceRollInterval=null;}
    clearAttackTargetingFx();
    document.querySelectorAll(".attack-targeting-fx,.combat-shot-fx,.combat-impact-fx,.combat-explosion-fx,.bazooka-bonus-fx,.unit-state-fx").forEach(node=>node.remove());
    {const diceOverlay=$("#dice-roll-overlay");if(diceOverlay){releaseResolutionModalLock(diceOverlay);diceOverlay.classList.remove("show");}}
    $("#pass-overlay")?.classList.remove("show");
    closeModal();
    hidePhaseTransition();
    state=null;
    lastDice=null;
    mode=null;
    pendingAttack=null;
    movementDraft=null;
    losInspection={ enabled:false };
    menuOpen=false;
    menuView="main";
    transitionBusy=false;
    matchMode="hotseat";
    matchAiMode="normal";
    humanTeam=null;
    aiTeam=null;
    matchFactions={ fed:"fed", zeon:"zeon" };
    BGM.stop();
    const screen=$("#title-screen");
    const factionSelect=$("#faction-select");
    const scenarioSelect=$("#scenario-select");
    const gameShell=$(".game-shell");
    factionSelect?.classList.remove("show","opponent-step","secret-revealed");
    factionSelect?.setAttribute("aria-hidden","true");
    if($("#ai-mode-select"))$("#ai-mode-select").hidden=true;
    scenarioSelect?.classList.remove("show");
    scenarioSelect?.setAttribute("aria-hidden","true");
    $("#secret-team-toggle")?.setAttribute("aria-expanded","false");
    $("#secret-team-drawer")?.setAttribute("aria-hidden","true");
    document.querySelectorAll("#secret-team-drawer [data-faction]").forEach(button=>button.tabIndex=-1);
    $("#title-one-player")?.removeAttribute("inert");
    $("#title-two-player")?.removeAttribute("inert");
    $("#title-download-assets")?.removeAttribute("inert");
    if(gameShell){gameShell.inert=true;gameShell.setAttribute("aria-hidden","true");}
    document.body.classList.add("title-active");
    screen?.classList.remove("leaving");
    screen?.classList.add("show");
    TitleBGM.start();
    $("#title-one-player")?.focus();
  }

  let tutorialLauncher=null,tutorial=null,rematchLauncher=null;
  function resetGame() {
    gameEpoch+=1;if(combatCamera){clearInterval(combatCamera.timer);combatCamera=null;}boardZoom.k=1;boardZoom.cx=boardZoom.cy=null;
    if(aiThinkingTimer){clearTimeout(aiThinkingTimer);aiThinkingTimer=null;}
    aiBusy=false;
    aiPerforming=false;
    aiPreferredTargetKey=null;
    aiResponsePending=false;
    aiEffectPending=false;
    if(activationResumeTimer){clearTimeout(activationResumeTimer);activationResumeTimer=null;}
    if(diceAnimationTimer){clearTimeout(diceAnimationTimer);diceAnimationTimer=null;}
    if(diceRollInterval){clearInterval(diceRollInterval);diceRollInterval=null;}
    clearAttackTargetingFx();
    document.querySelectorAll(".attack-targeting-fx,.combat-shot-fx,.combat-impact-fx,.combat-explosion-fx,.bazooka-bonus-fx,.unit-state-fx").forEach(node=>node.remove());
    {const diceOverlay=$("#dice-roll-overlay");if(diceOverlay){releaseResolutionModalLock(diceOverlay);diceOverlay.classList.remove("show");}}
    closeModal();
    const resumed=pendingResume;pendingResume=null;
    state = resumed?resumed.state:E.setupGame(Math.random,matchFactions,{carriers:matchCarriers,scenarioDecks:matchScenarioDecks});
    if(!resumed&&pendingDaily)state.dailyChallenge=pendingDaily;
    pendingDaily=null;
    state.aiMode = matchMode==="ai"?matchAiMode:"normal";
    lastDice = null;
    mode = null;
    pendingAttack = null;
    movementDraft = null;
    advanceUndo = null;
    losInspection = { enabled:false };
    menuOpen = false;
    menuView = "main";
    transitionBusy = false;
    hidePhaseTransition();
    const boardEl=$("#board");
    boardEl?.setAttribute("aria-label",`Plateau ${D.map.name}`);
    if(resumed){addLog(tutorial?"Partie d’entraînement — suivez le panneau en bas de l’écran":"Partie reprise depuis la sauvegarde");renderAll();startActivation(!!resumed.first);return;}
    addLog(`Début de la mission ${D.map.name} — ${state.upgrades.length} Améliorations mystère tirées au hasard sur 15`);
    if(matchMode==="ai")addLog(`MODE · ${matchAiMode==="hard"?"DIFFICILE":"NORMAL"}`);
    renderAll();
    chooseInitialStackOrder(()=>startActivation(true));
  }

  function chooseInitialStackOrder(done) {
    const groups=[];
    for(const team of ["fed","zeon"]){
      const ticks=[...new Set(state.units.filter(u=>u.team===team).map(u=>u.nextAt))];
      for(const tick of ticks){const units=state.units.filter(u=>u.team===team&&u.nextAt===tick);if(units.length>1)groups.push({team,tick,units});}
    }
    const nextGroup=()=>{
      const group=groups.shift();if(!group){done();return;}
      const seqs=group.units.map(u=>u.timelineSeq).sort((a,b)=>a-b);
      const remaining=group.units.slice();let index=0;
      const chooseNext=()=>{
        const select=unit=>{unit.timelineSeq=seqs[index++];remaining.splice(remaining.indexOf(unit),1);if(remaining.length)chooseNext();else nextGroup();};
        if(remaining.length===1){select(remaining[0]);return;}
        exChoose(group.team,remaining,`${group.team==="fed"?"JOUEUR 1":"JOUEUR 2"} · ${teamName(group.team)} · TL ${group.tick} · CHOISIR L’ORDRE DE LA PILE`,select,null,u=>u.name,u=>(u.weapons||[]).reduce((best,w)=>Math.max(best,(Number(w.range)||1)+(w.strength||0)),0)+(u.hp||0)*.1);
      };chooseNext();
    };nextGroup();
  }

  function startActivation(first = false) {
    state.uniCombatScopes=[];
    if (state.status !== "playing") return;
    if(typeof saveGameSnapshot==="function")saveGameSnapshot(first);
    const unit = E.chooseNextUnit(state);
    if (!unit) return advanceTimeline();
    if(state.initialInitiative&&!state.initialInitiativeShown&&!state.lastActivatedTeam){
      state.initialInitiativeShown=true;
      const result=state.initialInitiative,roll=result.rolls.at(-1);
      const text=result.rolls.map(r=>`${r.fed} vs ${r.zeon}`).join(" → ");
      addLog(`JET D’INITIATIVE : ${text} · ${teamName(result.winner)} commence`);renderAll();
      const modal=ensureModal();modal.innerHTML=`<div class="modal-card"><span class="eyebrow">JET D’INITIATIVE · D10</span><h2>${result.winner==="fed"?"LE JOUEUR 1":"LE JOUEUR 2"} COMMENCE</h2><p>JOUEUR 1 (${teamName("fed")}) ${roll.fed} · JOUEUR 2 (${teamName("zeon")}) ${roll.zeon}</p><p>${result.rolls.length>1?`Égalités relancées : ${text}`:""}</p><div class="modal-actions"><button class="primary-btn" id="initiative-continue">CONTINUER</button></div></div>`;modal.classList.add("show");lockResolutionModal(modal);modal.querySelector("#initiative-continue").onclick=()=>{closeModal();startActivation(true);};return;
    }
    let deployed = false;
    let fromCarrier=false,redeploying=false;
    if (unit.zone === "reserve") {
      const shieldsBefore=unit.upgrades?.shield||0;
      fromCarrier=state.units.some(u=>u.carrier&&u.team===unit.team);
      if(fromCarrier){
        // Livret p.41 : à côté de la case du milieu du vaisseau (le niveau ne compte pas) ; sans case libre,
        // l'Unité ne peut pas se déployer (comme une Base bloquée : Recharge et Chronologie +2).
        const hexes=E.carrierDeployHexes(state,unit.team);
        if(!hexes.length){state.activeUnitId=unit.id;state.activation={advanced:false,actionUsed:false,commandUsed:{},tacticUsed:{fed:false,zeon:false},timelineSpent:0};resolveBlockedDeployment(unit,true);return;}
        const best=hexes.slice().sort((a,b)=>A.positionScore(state,unit,b.q,b.r,D,E)-A.positionScore(state,unit,a.q,a.r,D,E))[0];
        redeploying=!!unit.hasDeployed;
        E.beginDeploy(state,unit,best);
        state.carrierDeployChoice={unitId:unit.id};
        deployPickup(unit);
      }else E.beginDeploy(state, unit);
      deployed = true;
      if(unit.id==="mazinger-z"&&(unit.upgrades?.shield||0)>shieldsBefore){
        addLog("Super Alloy Z : Mazinger Z reçoit 1 Amélioration Bouclier grâce au Déploiement");
        queueUnitStateFx(unit,"upgrade","+BOUCLIER");
      }
    }
    state.activeUnitId = unit.id;
    state.activation = { advanced: false, actionUsed: false, commandUsed: {}, tacticUsed: { fed: false, zeon: false }, timelineSpent: 0 };
    const reactivatedShields = E.reactivateShields(unit);
    if (reactivatedShields > 0) addLog(`${unit.name} : ${reactivatedShields} Amélioration(s) Bouclier redevien(nen)t active(s)`);
    clearActivationTemporaryEffects(unit);
    unit.progressiveRepeatUsed = false;
    unit.attackedWithTailBlade = false;
    unit.attackedWithMachineGun = false;unit.machineGunTargetId = null;
    unit.movedThisActivation = false;unit.aiSaturatedTried = false;
    unit.handgunRepeatUsed = false;
    mode = null;
    movementDraft = null;
    advanceUndo = null;
    menuOpen = false;
    menuView = "main";
    state.justDeployedUnitId = deployed ? unit.id : null;
    if(!fromCarrier)state.carrierDeployChoice=null;
    if(redeploying)offerNFieldDefense(unit);
    addLog(`${teamName(unit.team)} — ${unit.name} ${deployed ? (fromCarrier?"se déploie depuis son vaisseau":"se déploie sur la Base") : "commence son Activation"}`);
    // Livret p.12 : sans aucune case où Avancer une fois déployée, l'Unité Recharge (+1 Énergie, Chronologie +2)
    // et reste en Réserve.
    if(deployed&&!fromCarrier&&!E.reachable(state,unit,D.rules.advance.distance+(unit.upgrades?.speed||0)+(unit.movementBonus||0)).size&&resolveBlockedDeployment(unit))return;
    renderAll();
    if(isAiTeam(unit.team)) {
      $("#pass-overlay")?.classList.remove("show");setPassControlLock(false);
      addLog(`IA ${teamMeta(unit.team).short} évalue le champ de bataille`);
      renderAll();
      focusCameraOnUnit(unit);
      scheduleAiTurn(unit,first?AI_PACE.firstTurn:AI_PACE.turnStart);
    } else if(matchMode==="hotseat") showPassOverlay(unit, first);
    else {
      $("#pass-overlay")?.classList.remove("show");setPassControlLock(false);
      focusCameraOnUnit(unit);
    }
  }

  function setPassControlLock(locked) {
    const shell=$(".game-shell");
    if(shell)shell.inert=!!locked;
  }

  function showPassOverlay(unit, first) {
    const overlay = $("#pass-overlay");
    overlay.innerHTML = `<div class="pass-card" style="--team:${sideColor(unit.team)}">
      <span class="eyebrow">${first ? "DÉBUT DE MISSION" : "MÊME ÉCRAN // PASSEZ LA MAIN"}</span>
      <h2 id="pass-team-title">${teamName(unit.team)}</h2>
      <p>Passez l’appareil à ce joueur, puis appuyez sur Prêt quand l’autre joueur ne peut plus voir la main</p>
      <button class="primary-btn" id="ready-btn">Prêt — activer ${unit.name}</button>
    </div>`;
    overlay.setAttribute("aria-labelledby","pass-team-title");
    overlay.classList.add("show");
    setPassControlLock(true);
    const ready=$("#ready-btn");
    ready.addEventListener("click", () => {
      overlay.classList.remove("show");
      setPassControlLock(false);
      $(".game-shell")?.focus();
      focusCameraOnUnit(unit);
    });
    ready.focus();
  }

  // Score à la fin de chaque case de la Chronologie (1 à 20), pour la courbe du bilan de fin de partie.
  function noteVpHistory(){
    if(!state)return;
    const list=Array.isArray(state.vpHistory)?state.vpHistory:(state.vpHistory=[]);
    const t=state.currentTick||1,entry={t,fed:state.vp.fed,zeon:state.vp.zeon},last=list[list.length-1];
    if(last&&last.t===t)list[list.length-1]=entry;else list.push(entry);
  }
  function advanceTimeline() {
    if(transitionBusy)return;
    noteVpHistory();
    state.resolvedThisTick.clear();
    if(state.currentTick===10){
      runPhaseTransition(false);
      return;
    }
    if(state.currentTick===20){
      runPhaseTransition(true);
      return;
    }
    state.currentTick += 1;
    state.round = ((state.currentTick - 1) % 10) + 1;
    addLog(`Chronologie à la case ${state.round}`);
    startActivation();
  }

  // Azure Fang (fiche du scénario) : une Unité qui termine son déplacement sur une caisse « peut » la ramasser.
  // L'IA la ramasse d'office ; un joueur choisit avec « Ramasser l'Objectif » dans le menu (action gratuite).
  // Unité tout juste déployée et encore sur la case de sa Base : elle doit la quitter avant la fin de son Activation.
  function leavingBase(unit){return !!unit&&unit.zone==="board"&&!!unit.mustLeaveBase&&E.baseAt(unit.q,unit.r)?.team===unit.team;}
  function autoPickupCrate(unit){
    if(!isAiTeam(unit?.team)){
      if(E.supplyScenario(state)&&unit?.zone==="board"&&!E.carriedObjective(state,unit)&&state.objectives.some(o=>!o.carrierId&&o.q===unit.q&&o.r===unit.r))addLog(`${unit.name} est sur une caisse : « Ramasser l’Objectif » dans le menu pour la prendre`);
      return null;
    }
    return E.pickupObjective(state,unit);
  }
  function endActivation() {
    for(const u of state?.units||[])if(u.aoeSharedTargets)u.aoeSharedTargets=null;
    if (!state.activeUnitId || state.status !== "playing") return;
    if(movementDraft){commitMovementDraft(()=>endActivation());return;}
    const unit = activeUnit();
    if (leavingBase(unit)) { addLog("Vous devez quitter la Base (Avancée ou Sprint) avant de finir l’Activation"); renderAll(); return; }
    unit.mustLeaveBase=false;
    if (!state.activation.actionUsed) { addLog("Vous devez choisir une Action principale avant de finir l’Activation"); renderAll(); return; }
    clearAdvanceUndo(unit);
    const objectiveResults=E.contestObjectives(state,unit);
    const capturedObjectives=[];
    if(E.supplyScenario(state)&&!state.activation.droppedObjective){const picked=autoPickupCrate(unit);if(picked)capturedObjectives.push(picked);}
    objectiveResults.forEach(result=>{
      if(result.action==="captured"){
        addLog(`${unit.name} remporte la contestation ${result.friendly}-${result.enemy} : Objectif pris pour ${teamMeta(unit.team).short}`);
        capturedObjectives.push(result.objective);
      }
      else if(result.action==="neutralized")addLog(`${unit.name} remporte la contestation ${result.friendly}-${result.enemy} : l’Objectif ennemi redevient neutre`);
      else if(result.action==="blocked")addLog(`${unit.name} échoue à contester l’Objectif (${result.friendly}-${result.enemy})`);
    });
    clearActivationTemporaryEffects(unit);
    state.resolvedThisTick.add(unit.id);
    state.lastActivatedTeam=unit.team;
    state.activeUnitId = null;
    mode = null;
    movementDraft = null;
    menuOpen = false;
    if(capturedObjectives.length){
      renderAll();
      capturedObjectives.forEach((objective,index)=>queueObjectiveCaptureFx(objective,unit.team,40+index*180));
      scheduleStartActivation(880);
    }else scheduleStartActivation();
  }

  function dealPendingPhaseTwoTactics() {
    const teams=["fed","zeon"];
    const before={fed:state.hands.fed.length,zeon:state.hands.zeon.length};
    for(const team of teams){
      if(state.tacticCycles[team]!==1) continue;
      E.dealTacticHand(state,team);
      state.tacticCycles[team]=2;
    }
    const fedDrawn=state.hands.fed.length-before.fed;
    const zeonDrawn=state.hands.zeon.length-before.zeon;
    if(fedDrawn||zeonDrawn)addLog(`Entrée en Phase 2 — cartes Tactique non piochées réapprovisionnées : ${teamMeta("fed").short} +${fedDrawn}, ${teamMeta("zeon").short} +${zeonDrawn}`);
    return {fed:fedDrawn,zeon:zeonDrawn};
  }

  function payTimeline(unit, amount) {
    const cost=Math.max(0,amount);
    E.advanceUnitTimeline(state,unit,cost);
    state.activation.timelineSpent += cost;
  }

  function renderAll() {
    renderHeader();
    renderLosButton();
    renderTimeline();
    renderBoard();
    renderUnitCard();
    renderActions();
    renderHand();
    renderLog();
  }

  function renderHeader() {
    $("#fed-vp").textContent = state.vp.fed;
    $("#zeon-vp").textContent = state.vp.zeon;
    $("#phase-label").textContent = `PHASE ${state.phase}`;
    $("#round-label").textContent = `MANCHE ${state.round} / 10`;
    $("#timeline-phase").textContent = `PHASE ${state.phase}`;
    const fedMeta=teamMeta("fed"),zeonMeta=teamMeta("zeon");
    $("#fed-team-name").textContent=fedMeta.short;
    $("#zeon-team-name").textContent=zeonMeta.short;
    const fedColor=sideColor("fed"),zeonColor=sideColor("zeon");
    $("#fed-team-name").style.color=fedColor;
    $("#zeon-team-name").style.color=zeonColor;
    document.documentElement.style.setProperty("--fed",fedColor);
    document.documentElement.style.setProperty("--zeon",zeonColor);
    $("#fed-score").style.borderColor=fedColor;
    $("#zeon-score").style.borderColor=zeonColor;
    const fedController=$("#fed-controller"),zeonController=$("#zeon-controller");
    const controller=team=>matchMode==="ai"?(humanTeam===team?"VOUS":"IA"):matchMode==="online"?(humanTeam===team?"VOUS":"ADVERSAIRE"):"";
    if(fedController)fedController.textContent=controller("fed");
    if(zeonController)zeonController.textContent=controller("zeon");
  }

  function renderTimeline() {
    const timelineIcon = unit => `<button type="button" class="timeline-icon side-${sidePalette(unit.team)} ${unit.id===state.activeUnitId?"active":""} ${state.resolvedThisTick.has(unit.id)?"acted":""} ${unit.zone==="reserve"?"reserve":""}" style="--team:${sideColor(unit.team)}" data-timeline-unit-id="${unit.id}" title="Voir la carte et l’état · ${unit.name}${unit.weaponBadge?` ${unit.weaponBadge}`:""}" aria-label="Voir la carte et l’état ${unit.name}${unit.weaponBadge?` ${unit.weaponBadge}`:""}"><img src="${unit.icon}" alt=""></button>`;
    const timeline=$("#timeline");
    timeline.innerHTML = Array.from({length:10},(_,index)=>{
      const slot=index+1;
      const units=state.units.filter(unit=>E.timelineSlot(unit.nextAt)===slot);
      const stackOrder=(a,b)=>(a.timelineSeq??0)-(b.timelineSeq??0);
      const fedUnits=units.filter(unit=>unit.team==="fed").sort(stackOrder);
      const zeonUnits=units.filter(unit=>unit.team==="zeon").sort(stackOrder);
      return `<div class="timeline-slot ${slot===state.round?"current":""}"><div class="slot-number">${slot}</div><div class="timeline-stack"><div class="timeline-team-row fed">${fedUnits.map(timelineIcon).join("")}</div><div class="timeline-team-row zeon">${zeonUnits.map(timelineIcon).join("")}</div></div></div>`;
    }).join("");
    timeline.querySelectorAll("[data-timeline-unit-id]").forEach(button=>button.addEventListener("click",()=>{
      if($("#game-modal")?.classList.contains("show"))return;
      const unit=state.units.find(candidate=>candidate.id===button.dataset.timelineUnitId);
      if(unit)showUnitCard(unit,{inspection:true});
    }));
  }

  function hexPoints(cx, cy, size) {
    return Array.from({length:6}, (_,i) => {
      const angle = Math.PI / 180 * (60*i);
      return `${(cx + size*Math.cos(angle)).toFixed(1)},${(cy + size*Math.sin(angle)).toFixed(1)}`;
    }).join(" ");
  }

  function featureAt(q, r) {
    const base = D.map.featureCoordinates.bases.find(x => x.q===q && x.r===r);
    if (base) {
      const faction=factionForSide(base.team);
      const palette=sidePalette(base.team);
      return { type:"base", team:base.team, faction, icon:assetPath(`assets/tokens/base-${palette}.webp`) };
    }
    const garrison = state.garrisons.find(x => x.q===q && x.r===r);
    if (garrison) {
      const faction=factionForSide(garrison.team);
      const palette=sidePalette(garrison.team);
      return { type:"garrison", id:garrison.id, team:garrison.team, faction, q:garrison.q, r:garrison.r, hp:garrison.hp, kyciliaPost:!!garrison.kyciliaPost, icon:assetPath(garrison.kyciliaPost?"assets/tokens/kycilia-post.webp":`assets/tokens/garrison-${palette}.webp`) };
    }
    const objective = state.objectives.find(x => !x.carrierId&&x.q===q && x.r===r);
    if (objective&&!E.supplyScenario(state)) return { type:"objective", team:objective.owner || "neutral", objective };
    if (state.energy.some(x => x.q===q && x.r===r)) return { type:"energy", team:"neutral", icon:assetPath("assets/tokens/energy.webp") };
    if (state.upgrades.some(x => x.q===q && x.r===r)) return { type:"upgrade", team:"neutral", icon:assetPath("assets/tokens/mystery.webp") };
    if(objective)return {type:"objective",team:objective.owner||"neutral",objective};
    return null;
  }

  function isTargetable(q, r) {
    if(!mode?.targets)return false;
    if(mode.targets.has(E.key(q,r)))return true;
    if(mode.type==="carrier-move")return false;
    const hull=E.unitAt(state,q,r);return !!hull?.carrierCells&&mode.targets.has(E.key(hull.q,hull.r));
  }
  // N Field Defense (Star One, Réaction de Zeon) : une Unité alliée qui se redéploie le fait sur le point
  // d'observation ou à côté.
  function offerNFieldDefense(unit){
    const card=getTactic("n-field-defense",unit.team),vantage=E.vantageObjective(state);
    if(!card||!vantage||!inHand(unit.team,card.id)||isUsed(card.id,unit.team)||state.activation.tacticUsed?.[unit.team])return;
    const hexes=[{q:vantage.q,r:vantage.r},...E.neighbors(vantage.q,vantage.r).map(([q,r])=>({q,r}))].filter(h=>(h.q===unit.q&&h.r===unit.r)||(!E.unitAt(state,h.q,h.r)&&!E.garrisonAt(state,h.q,h.r)&&!E.rwsAt(state,h.q,h.r)));
    if(!hexes.length)return;
    openResponse([card],played=>{
      useResponse(played);closeModal();
      const best=hexes.slice().sort((a,b)=>A.positionScore(state,unit,b.q,b.r,D,E)-A.positionScore(state,unit,a.q,a.r,D,E))[0];
      undoDeployPickup(unit);unit.q=best.q;unit.r=best.r;state.carrierDeployChoice={unitId:unit.id,hexes};deployPickup(unit);
      addLog(`N Field Defense : ${unit.name} se redéploie sur le point d’observation ou à côté`);renderAll();
    },()=>{closeModal();},{unit});
  }
  // Cases de sortie encore proposées à l'Unité qui vient de se déployer depuis son vaisseau (rien fait d'autre).
  function carrierDeployChoices(){
    const choice=state?.carrierDeployChoice,unit=choice&&activeUnit();
    if(!unit||unit.id!==choice.unitId||mode||movementDraft||state.activation.advanced||state.activation.actionUsed||state.activation.timelineSpent||Object.keys(state.activation.commandUsed||{}).length)return null;
    if(choice.hexes)return choice.hexes.filter(h=>(h.q===unit.q&&h.r===unit.r)||(!E.unitAt(state,h.q,h.r)&&!E.garrisonAt(state,h.q,h.r)));
    return E.carrierDeployHexes(state,unit.team).concat([{q:unit.q,r:unit.r}]);
  }
  // Livret v1.2 : une Unité qui se déploie directement sur une Amélioration ou une Énergie la ramasse.
  // Si le joueur change ensuite de case de sortie, le ramassage précédent est annulé.
  function deployPickup(unit){
    const choice=state.carrierDeployChoice;
    const before={energy:[...state.energy],upgrades:[...state.upgrades],ip:[...(state.interactionPoints||[])],uE:unit.energy,uU:{...unit.upgrades},uF:unit.fusionCharges||0};
    const events=E.pickupAt(state,unit);
    if(choice?.unitId===unit.id)choice.undo=events.length?before:null;
    if(events.length&&typeof playPickupFeedback==="function")playPickupFeedback(unit,events);
  }
  function undoDeployPickup(unit){
    const u=state.carrierDeployChoice?.undo;if(!u)return;
    state.energy=u.energy;state.upgrades=u.upgrades;state.interactionPoints=u.ip;unit.energy=u.uE;unit.upgrades=u.uU;unit.fusionCharges=u.uF;state.carrierDeployChoice.undo=null;
  }
  function carrierDeployRepick(q,r){
    const options=carrierDeployChoices(),unit=activeUnit();
    if(!options||isAiTeam(unit.team)||!options.some(h=>h.q===q&&h.r===r)||(unit.q===q&&unit.r===r))return false;
    undoDeployPickup(unit);unit.q=q;unit.r=r;deployPickup(unit);addLog(`${unit.name} se déploie finalement sur une autre case à côté de son vaisseau`);renderAll();return true;
  }

  function unitMapEffects(unit) {
    const effects = [];
    const upgradeLabels = { shield:"Bouclier", speed:"Vitesse", strength:"Force" };
    const statusLabels = { fracture:"Fracture", slow:"Ralenti", disarm:"Désarmement" };
    for (const type of ["shield","speed","strength"]) {
      const count = unit.upgrades?.[type] || 0;
      if (!count) continue;
      if (type === "shield") {
        const inactive=Math.min(count,unit.inactiveShields||0);
        const active=count-inactive;
        if(active) effects.push({ type, kind:"buff", icon:assetPath(`assets/tokens/${type}.webp`), count:active, title:`Amélioration Bouclier active ×${active}` });
        if(inactive) effects.push({ type:"shield-inactive", kind:"temporary", icon:assetPath(`assets/tokens/${type}.webp`), count:inactive, title:`Amélioration Bouclier face cachée ×${inactive} — redevient active au début de la prochaine Activation` });
      } else effects.push({ type, kind:"buff", icon:assetPath(`assets/tokens/${type}.webp`), count, title:`Amélioration ${upgradeLabels[type]} ×${count}` });
    }
    for (const type of ["fracture","slow","disarm"]) {
      if (unit.statuses?.[type]) effects.push({ type, kind:"status", icon:assetPath(`assets/tokens/${type}.webp`), title:statusLabels[type] });
    }
    if (unit.tempStrength > 0) effects.push({ type:"temp-strength", kind:"temporary", icon:assetPath("assets/tokens/strength.webp"), count:`+${unit.tempStrength}`, title:`Force temporaire +${unit.tempStrength}` });
    if (unit.tempAccuracy > 0) effects.push({ type:"temp-accuracy", kind:"temporary", text:`PRÉC+${unit.tempAccuracy}`, title:`Précision temporaire +${unit.tempAccuracy}` });
    if (unit.destroyUpgradeAfterAttack) effects.push({ type:"checkmate", kind:"temporary", text:"AMÉ−1", title:"Checkmate — après le jet d’attaque, détruit 1 Amélioration de la cible" });
    if (Number.isFinite(unit.critFloorOverride)) {
      const critFloorSource=unit.id==="gfred"?"Nyaan Focus":unit.id==="mazinger-z"?"Mazin Power":"Critical Threshold";
      effects.push({ type:"crit-floor", kind:"temporary", text:`C${unit.critFloorOverride}+`, title:`${critFloorSource} — les résultats de ${unit.critFloorOverride} ou plus sont des Critiques pendant cette Activation` });
    }
    if (unit.heroBeamSaberBonus > 0) effects.push({ type:"hero-saber", kind:"temporary", text:`SAB+${unit.heroBeamSaberBonus}`, title:`Frenzied Charge — Force du Beam Saber +${unit.heroBeamSaberBonus} pendant cette Activation` });
    if (unit.critBoost) effects.push({ type:"critical", kind:"temporary", text:"C7", title:"Les résultats 7–8 sont des Critiques" });
    if (unit.nextAttackDiscount > 0) effects.push({ type:"timeline", kind:"temporary", text:"TL−1", title:"La prochaine attaque coûte 1 case de Chronologie de moins" });
    return effects;
  }

  function renderUnitEffectBadges(unit, cx, cy) {
    const effects = unitMapEffects(unit);
    if (!effects.length) return "";
    const badgeSize = 16, gap = 2, perRow = 4;
    const topEdge = cy - 47 - (Math.ceil(effects.length/perRow)-1)*(badgeSize+gap);
    const placeRight = topEdge < 3;
    return `<g class="map-effect-strip">${effects.map((effect,index)=>{
      const row=Math.floor(index/perRow), col=index%perRow;
      const rowCount=Math.min(perRow,effects.length-row*perRow);
      const x=placeRight ? cx+23+col*(badgeSize+gap) : cx-(rowCount*badgeSize+(rowCount-1)*gap)/2+col*(badgeSize+gap);
      const y=placeRight ? cy-18+row*(badgeSize+gap) : cy-47-row*(badgeSize+gap);
      const content=effect.icon
        ? `<image class="effect-icon" href="${effect.icon}" x="${x+1}" y="${y+1}" width="14" height="14" preserveAspectRatio="xMidYMid meet"></image>`
        : `<text class="effect-text" x="${x+badgeSize/2}" y="${y+badgeSize/2}">${effect.text}</text>`;
      const counter=effect.count!==undefined
        ? `<circle class="effect-count-bg" cx="${x+badgeSize-1}" cy="${y+badgeSize-1}" r="5"></circle><text class="effect-count" x="${x+badgeSize-1}" y="${y+badgeSize-1}">${effect.count}</text>`
        : "";
      return `<g class="map-effect-badge ${effect.kind} ${effect.type}" aria-label="${effect.title}"><title>${effect.title}</title><rect class="effect-back" x="${x}" y="${y}" width="${badgeSize}" height="${badgeSize}" rx="3"></rect>${content}${counter}</g>`;
    }).join("")}</g>`;
  }

  function engagedMarker(cx,cy,text,kind) {
    const width=text==="ENGAGÉ"?82:64;
    const height=22;
    const y=Math.max(4,Math.min(624,cy-67));
    return `<g class="engaged-marker ${kind}" transform="translate(${cx-width/2} ${y})" aria-label="${text}"><rect width="${width}" height="${height}" rx="5"></rect><text x="${width/2}" y="${height/2}" dominant-baseline="central" text-anchor="middle">${text}</text></g>`;
  }

  function sameInspectionTarget(a,b) {
    if(!a||!b)return false;
    if(a===b)return true;
    if(a.id&&b.id)return a.id===b.id;
    return a.q===b.q&&a.r===b.r&&a.team===b.team;
  }

  function specialAoeCanAffectInspectionTarget(source,target,weapon,{ignoreEngagement=false}={}) {
    const engaged=ignoreEngagement?[]:E.engagedTargets(state,source);
    const engagedIds=new Set(engaged.map(item=>item.id));
    for(let rotation=0;rotation<6;rotation+=1){
      const targets=twinBusterTargets(source,rotation,weapon);
      if(!targets.some(candidate=>sameInspectionTarget(candidate,target)))continue;
      if(!engaged.length||targets.some(candidate=>engagedIds.has(candidate.id)))return true;
    }
    return false;
  }

  function inspectionWeaponGeometryAllowsTarget(source,target,weapon) {
    if(E.distance(source,target)>weaponRange(weapon))return false;
    if(usesSpecialAoeLine(weapon))return specialAoeCanAffectInspectionTarget(source,target,weapon,{ignoreEngagement:true});
    return weapon.ignoreLos||E.hasLineOfSight(state,source,target);
  }

  function inspectionWeaponCanAttackTarget(source,target,weapon) {
    if(E.distance(source,target)>weaponRange(weapon))return false;
    if(usesSpecialAoeLine(weapon))return specialAoeCanAffectInspectionTarget(source,target,weapon);
    return E.legalWeaponTargets(state,source,weapon).some(candidate=>sameInspectionTarget(candidate,target));
  }

  function losInspectionAssessment(source,target) {
    const distance=E.distance(source,target);
    const inRangeWeapons=inspectionWeaponsFor(source).filter(weapon=>distance<=weaponRange(weapon));
    const canAttack=inRangeWeapons.some(weapon=>inspectionWeaponCanAttackTarget(source,target,weapon));
    const geometricClear=inRangeWeapons.some(weapon=>inspectionWeaponGeometryAllowsTarget(source,target,weapon));
    const engagementBlocked=!canAttack&&geometricClear&&E.engagedTargets(state,source).length>0;
    return {distance,inRangeWeapons,canAttack,geometricClear,engagementBlocked,status:canAttack?"clear":engagementBlocked?"engaged":"blocked"};
  }

  function renderLosInspection(source,x0,y0,dx,dy) {
    if(!losInspection.enabled||!source||source.zone==="reserve")return "";
    const inspectionWeapons=inspectionWeaponsFor(source);
    const maximumRange=Math.max(0,...inspectionWeapons.map(weaponRange));
    const point=hex=>{const p=boardPoint(hex.q,hex.r);return `${p.x},${p.y}`;};
    const targets=[
      ...E.livingEnemies(state,source),
      ...state.garrisons.filter(garrison=>garrison.team!==source.team),
      ...E.deployedRws(state).filter(r=>r.team!==source.team)
    ];
    return targets
      .filter(target=>E.distance(source,target)<=maximumRange)
      .map(target=>{
        const assessment=losInspectionAssessment(source,target);
        const {distance,inRangeWeapons,canAttack,engagementBlocked,status}=assessment;
        const details=E.lineOfSightDetails(state,source,target);
        const specialAoeClear=inRangeWeapons.some(weapon=>usesSpecialAoeLine(weapon)&&specialAoeCanAffectInspectionTarget(source,target,weapon,{ignoreEngagement:true}));
        const ignoresLos=!details.clear&&inRangeWeapons.some(weapon=>weapon.ignoreLos);
        // Green now means the target is actually legal under both LOS and Engagement.
        // Orange means geometry/LOS is clear but Engagement forces the attack elsewhere.
        const route=details.paths.find(candidate=>candidate.clear)||details.paths[0];
        const {x:targetX,y:targetY}=boardPoint(target.q,target.r);
        const aria=engagementBlocked?"Ligne de vue dégagée. Ciblage impossible en étant engagé.":canAttack?"Cible d’attaque légale":"Ligne de vue bloquée";
        const title=engagementBlocked?"LDV DÉGAGÉE · Ciblage impossible — ENGAGÉ":specialAoeClear&&!details.clear?"La ligne de zone spéciale atteint cette cible même si la ligne de vue normale est bloquée":ignoresLos?"Cible légale avec une Arme qui ignore la ligne de vue":canAttack?"Cible légale avec au moins une Arme":"Aucune Arme à portée ne peut légalement cibler cet ennemi";
        return `<g aria-label="${aria}"><title>${title}</title><polyline class="los-path ${status}" points="${[route.path[0],route.path.at(-1)].map(point).join(" ")}"></polyline><circle class="los-endpoint ${status}" cx="${targetX}" cy="${targetY}" r="25"></circle><g class="los-range-badge ${status}" transform="translate(${targetX+20} ${targetY-21})"><circle r="8"></circle><text y=".5">${distance}</text></g></g>`;
      }).join("");
  }

  function blockedForEveryInRangeWeapon(source,target) {
    return losInspectionAssessment(source,target).status==="blocked";
  }

  function engagementBlockedForLosInspection(source,target) {
    return losInspectionAssessment(source,target).status==="engaged";
  }

  // Grands plateaux (19 × 18) sur téléphone : une case ne ferait qu'environ 18 pixels. À chaque Activation, la caméra
  // se centre sur l'Unité active avec un zoom d'au moins ×1,9 ; on peut toujours dézoomer ou se déplacer à la main.
  function phoneFollowCamera(unit){
    const board=$("#board");if(!board||!unit||unit.q==null||(D.map?.cols||0)<=15)return;
    const width=board.getBoundingClientRect().width;if(!width||width>560)return;
    const at=unit.carrierCells?unit.carrierCells[1]:unit,p=boardPoint(at.q,at.r);
    animateBoardZoom({k:Math.max(boardZoom.k,1.9),cx:p.x,cy:p.y},400);
  }
  function focusCameraOnUnit(unit) {
    if(!unit)return;
    phoneFollowCamera(unit);
    requestAnimationFrame(()=>{
      const node=document.querySelector(`.unit-node[data-unit-id="${unit.id}"]`);
      const wrap=$("#board-wrap");
      if(!node||!wrap)return;
      const nodeBox=node.getBoundingClientRect();
      const wrapBox=wrap.getBoundingClientRect();
      wrap.scrollTo({
        left:Math.max(0,wrap.scrollLeft+nodeBox.left+nodeBox.width/2-wrapBox.left-wrapBox.width/2),
        top:Math.max(0,wrap.scrollTop+nodeBox.top+nodeBox.height/2-wrapBox.top-wrapBox.height/2),
        behavior:"smooth"
      });
      node.scrollIntoView?.({behavior:"smooth",block:"center",inline:"center"});
      node.classList.add("turn-camera-focus");
      setTimeout(()=>node.classList.remove("turn-camera-focus"),1500);
    });
  }

  function renderAttackAgainPrompt(cx,cy) {
    const width=104,height=34;
    const x=Math.max(4,Math.min(780-width-4,cx-width/2));
    const y=Math.max(4,cy-84);
    const anchorX=Math.max(x+16,Math.min(x+width-16,cx));
    return `<g class="attack-again-prompt" aria-label="Attaquez à nouveau. Choisissez une cible.">
      <path class="attack-again-pointer" d="M ${anchorX-6} ${y+height-1} L ${cx} ${Math.max(y+height+5,cy-25)} L ${anchorX+6} ${y+height-1} Z"></path>
      <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="7"></rect>
      <text class="attack-again-title" x="${x+width/2}" y="${y+13}">Attaquer encore</text>
      <text class="attack-again-subtitle" x="${x+width/2}" y="${y+26}">Choisir une cible</text>
    </g>`;
  }

  function rwsTargetStatus(target){
    if(!target||!target.team||target.q==null||target.r==null)return {bit:0,corax:0};
    return {bit:E.adjacentRws(state,target.team,target,"bit-stave").length,corax:E.adjacentRws(state,target.team==="fed"?"zeon":"fed",target,"corax").length};
  }
  function rwsStatusBadge(target,cx,cy,radius=20){
    const {bit,corax}=rwsTargetStatus(target);
    if(!bit&&!corax)return "";
    const label=bit&&corax?"BIT · CORAX":bit?"PROTÉGÉ BIT":"VERROU CORAX";
    const tip=[bit?`Blocking BIT · Dégâts -${bit} des attaques ennemies`:"",corax?`Hold In Position · Précision ennemie +${corax} contre cette cible`:""].filter(Boolean).join(" / ");
    const width=bit&&corax?48:bit?58:47;
    return `<g class="rws-status-marker ${bit?"bit-protected":""} ${corax?"corax-locked":""}" aria-label="${tip}"><title>${tip}</title>${bit?`<circle class="rws-bit-outline" cx="${cx}" cy="${cy}" r="${radius+1.3}"/>`:""}${corax?`<circle class="rws-corax-outline" cx="${cx}" cy="${cy}" r="${radius+3.1}"/>`:""}<rect x="${cx-width/2}" y="${cy+radius-11}" width="${width}" height="10" rx="3"/><text x="${cx}" y="${cy+radius-6}">${label}</text></g>`;
  }
  // ---------------------------------------------------------------------------
  // Vue isométrique (bouton « 3D ») : le plateau est incliné et chaque case est extrudée selon son niveau.
  // On repart du plateau 2D déjà dessiné : les clics, surbrillances et effets restent ceux du rendu normal.
  // ---------------------------------------------------------------------------
  let isoView=(()=>{try{return localStorage.getItem("ga.isoView")==="1";}catch{return false;}})();
  const ISO={tilt:.58,level:16};
  let isoAngle=(()=>{try{return Number(localStorage.getItem("ga.isoAngle"))||0;}catch{return 0;}})();
  // Rotation à la souris ou au doigt : glisser horizontalement sur le plateau, à tout moment (même pendant
  // une action). Un glissement de plus de quelques pixels n'est pas un clic.
  // Zoom et déplacement du plateau : on réduit la zone visible (viewBox) autour d'un centre, sans toucher au rendu.
  // Pincer (deux doigts) ou Ctrl + molette / pincement du trackpad pour zoomer ; glisser pour se déplacer
  // (en 2D quand le plateau est zoomé ; en relief, un doigt fait tourner le plateau, deux doigts le déplacent).
  const boardZoom={k:1,cx:null,cy:null};
  const ZOOM_MAX=4;
  function boardBaseBox(){const b=$("#board");return (b?.dataset.baseViewBox||b?.getAttribute("viewBox")||"0 0 780 650").split(/\s+/).map(Number);}
  function applyBoardZoom(){const b=$("#board");if(!b)return;b.dataset.baseViewBox=b.getAttribute("viewBox")||"0 0 780 650";setBoardViewBox();}
  function setBoardViewBox(){
    const b=$("#board");if(!b)return;
    const [x,y,w,h]=boardBaseBox();
    if(boardZoom.k<=1.001){boardZoom.k=1;boardZoom.cx=boardZoom.cy=null;b.setAttribute("viewBox",`${x} ${y} ${w} ${h}`);b.classList.remove("zoomed");renderZoomButtons();return;}
    const vw=w/boardZoom.k,vh=h/boardZoom.k;
    const cx=Math.min(x+w-vw/2,Math.max(x+vw/2,boardZoom.cx??x+w/2)),cy=Math.min(y+h-vh/2,Math.max(y+vh/2,boardZoom.cy??y+h/2));
    boardZoom.cx=cx;boardZoom.cy=cy;
    b.setAttribute("viewBox",`${(cx-vw/2).toFixed(1)} ${(cy-vh/2).toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`);b.classList.add("zoomed");renderZoomButtons();
  }
  function boardPointFromClient(clientX,clientY){const b=$("#board");const p=b.createSVGPoint();p.x=clientX;p.y=clientY;return p.matrixTransform(b.getScreenCTM().inverse());}
  function zoomBoardAt(factor,clientX=null,clientY=null){
    const b=$("#board");if(!b)return;
    const [x,y,w,h]=boardBaseBox(),k0=boardZoom.k,k1=Math.min(ZOOM_MAX,Math.max(1,k0*factor));if(Math.abs(k1-k0)<.001)return;
    const c0={x:boardZoom.cx??x+w/2,y:boardZoom.cy??y+h/2};
    const rect=b.getBoundingClientRect();
    const at=boardPointFromClient(clientX??rect.left+rect.width/2,clientY??rect.top+rect.height/2);
    // Le point sous les doigts reste sous les doigts.
    boardZoom.cx=at.x+(c0.x-at.x)*(k0/k1);boardZoom.cy=at.y+(c0.y-at.y)*(k0/k1);boardZoom.k=k1;
    setBoardViewBox();
  }
  function panBoard(dxPx,dyPx){
    const b=$("#board");if(!b||boardZoom.k<=1)return;
    const rect=b.getBoundingClientRect(),[, , w,h]=boardBaseBox();
    const scale=Math.max(w/boardZoom.k/rect.width,h/boardZoom.k/rect.height);
    boardZoom.cx-=dxPx*scale;boardZoom.cy-=dyPx*scale;setBoardViewBox();
  }
  // Transition douce de la zone visible (caméra), par interpolation du zoom et du centre.
  let zoomAnimation=0;
  function animateBoardZoom(target,duration=450){
    const [x,y,w,h]=boardBaseBox();
    const from={k:boardZoom.k,cx:boardZoom.cx??x+w/2,cy:boardZoom.cy??y+h/2},to={k:target.k,cx:target.cx??x+w/2,cy:target.cy??y+h/2};
    cancelAnimationFrame(zoomAnimation);const start=performance.now();
    const step=now=>{const t=Math.min(1,(now-start)/duration),e=t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
      boardZoom.k=from.k+(to.k-from.k)*e;boardZoom.cx=from.cx+(to.cx-from.cx)*e;boardZoom.cy=from.cy+(to.cy-from.cy)*e;setBoardViewBox();
      if(t<1)zoomAnimation=requestAnimationFrame(step);};
    zoomAnimation=requestAnimationFrame(step);
  }
  // Vue en relief : pendant une attaque, la caméra se rapproche de l'attaquant et de sa cible, puis revient
  // à la vue d'avant quand l'attaque est entièrement résolue. Elle ne touche pas à un zoom choisi par le joueur.
  let combatCamera=null;
  function combatCameraFocus(from,to){
    if(!isoView||window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)return;
    if(!combatCamera&&boardZoom.k>1.001)return;
    const [, , w,h]=boardBaseBox(),a=boardPoint(from.q,from.r),b=boardPoint(to.q,to.r);
    const span=Math.max(Math.abs(a.x-b.x)+190,(Math.abs(a.y-b.y)+190)*w/h);
    const k=Math.max(1,Math.min(2.4,w/span));if(k<1.15)return;
    if(!combatCamera)combatCamera={prev:{k:boardZoom.k,cx:boardZoom.cx,cy:boardZoom.cy},timer:0};
    animateBoardZoom({k,cx:(a.x+b.x)/2,cy:(a.y+b.y)/2-18});
    clearInterval(combatCamera.timer);
    combatCamera.timer=setInterval(()=>{
      if(!combatCamera||attackResolutionBusy()||mode?.type==="attack"||$("#game-modal.show"))return;
      clearInterval(combatCamera.timer);const prev=combatCamera.prev;combatCamera=null;animateBoardZoom(prev,550);
    },350);
  }
  function resetBoardZoom(){if(combatCamera){clearInterval(combatCamera.timer);combatCamera=null;}cancelAnimationFrame(zoomAnimation);boardZoom.k=1;boardZoom.cx=boardZoom.cy=null;setBoardViewBox();}
  function renderZoomButtons(){
    const box=$("#board-zoom");if(!box)return;
    box.querySelector('[data-zoom="out"]')?.toggleAttribute("disabled",boardZoom.k<=1);
    box.querySelector('[data-zoom="reset"]')?.toggleAttribute("disabled",boardZoom.k<=1);
    box.querySelector('[data-zoom="in"]')?.toggleAttribute("disabled",boardZoom.k>=ZOOM_MAX);
  }
  function setupIsoRotation(){
    const board=$("#board");if(!board||board.dataset.isoRotation)return;board.dataset.isoRotation="1";
    const pointers=new Map();
    let drag=null,pinch=null,frame=0;
    const redraw=()=>{frame=0;renderBoard();};
    const suppress=()=>{board.dataset.suppressClick="1";setTimeout(()=>{delete board.dataset.suppressClick;},0);};
    const pinchInfo=()=>{const [a,b]=[...pointers.values()];return {d:Math.hypot(a.x-b.x,a.y-b.y)||1,x:(a.x+b.x)/2,y:(a.y+b.y)/2};};
    board.addEventListener("pointerdown",event=>{
      if(event.button>0)return;
      pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
      if(pointers.size===2){drag=null;board.classList.remove("rotating");pinch={...pinchInfo(),moved:false};return;}
      if(pointers.size>2)return;
      drag={id:event.pointerId,x:event.clientX,y:event.clientY,lastX:event.clientX,lastY:event.clientY,angle:isoAngle,moved:false,pan:!isoView||event.shiftKey||event.ctrlKey};
    });
    board.addEventListener("pointermove",event=>{
      if(!pointers.has(event.pointerId))return;
      pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
      if(pinch&&pointers.size===2){
        const now=pinchInfo();
        if(!pinch.moved&&Math.abs(now.d-pinch.d)<6&&Math.hypot(now.x-pinch.x,now.y-pinch.y)<6)return;
        pinch.moved=true;
        zoomBoardAt(now.d/pinch.d,now.x,now.y);panBoard(now.x-pinch.x,now.y-pinch.y);
        pinch={...now,moved:true};return;
      }
      if(!drag||event.pointerId!==drag.id)return;
      const dxPx=event.clientX-drag.x,dyPx=event.clientY-drag.y;
      // En 2D, glisser ne sert qu'une fois zoomé (sinon on laisse la page défiler).
      if(drag.pan&&boardZoom.k<=1)return;
      if(!drag.moved&&Math.hypot(dxPx,dyPx)<7)return;
      if(!drag.moved){drag.moved=true;board.setPointerCapture?.(event.pointerId);board.classList.add("rotating");}
      if(drag.pan){panBoard(event.clientX-drag.lastX,event.clientY-drag.lastY);}
      else{
        isoAngle=((drag.angle-dxPx*.45)%360+360)%360;
        if(boardZoom.k>1)panBoard(0,event.clientY-drag.lastY);
        if(!frame)frame=requestAnimationFrame(redraw);
      }
      drag.lastX=event.clientX;drag.lastY=event.clientY;
    });
    const end=event=>{
      pointers.delete(event.pointerId);
      if(pinch){if(pinch.moved)suppress();if(pointers.size<2)pinch=null;drag=null;board.classList.remove("rotating");return;}
      if(!drag||event.pointerId!==drag.id)return;
      if(drag.moved){if(!drag.pan){try{localStorage.setItem("ga.isoAngle",String(Math.round(isoAngle)));}catch{}}board.classList.remove("rotating");suppress();}
      drag=null;
    };
    board.addEventListener("pointerup",end);board.addEventListener("pointercancel",end);
    // Le clic qui termine un glissement ne doit pas sélectionner de case.
    board.addEventListener("click",event=>{if(board.dataset.suppressClick){event.stopPropagation();event.preventDefault();}},true);
    // Pincement du trackpad (ou Ctrl + molette) : zoom. La molette seule fait toujours défiler la page.
    board.addEventListener("wheel",event=>{if(!event.ctrlKey)return;event.preventDefault();zoomBoardAt(Math.exp(-event.deltaY*.01),event.clientX,event.clientY);},{passive:false});
    // Double-clic sur le fond du plateau : retour à l'orientation d'origine et au plateau entier.
    board.addEventListener("dblclick",event=>{if(event.target.closest("[data-q],[data-info-q]"))return;resetBoardZoom();if(isoView){isoAngle=0;try{localStorage.setItem("ga.isoAngle","0");}catch{}renderBoard();}});
    $("#board-zoom")?.addEventListener("click",event=>{const b=event.target.closest("[data-zoom]");if(!b)return;const action=b.dataset.zoom;if(action==="in")zoomBoardAt(1.5);else if(action==="out")zoomBoardAt(1/1.5);else resetBoardZoom();});
    renderZoomButtons();
  }
  function setIsoView(on){
    isoView=!!on;try{localStorage.setItem("ga.isoView",isoView?"1":"0");}catch{}
    const button=$("#iso-btn");if(button){button.setAttribute("aria-pressed",String(isoView));button.textContent=isoView?"2D":"3D";button.title=isoView?"Revenir à la vue de dessus":"Vue en relief (isométrique)";}
    renderAll();
  }
  // Figurine debout à la place du pion rond : l'anneau du pion devient un socle aplati (couleur du camp,
  // surbrillance de l'Unité active), le portrait est masqué, les marqueurs passent au-dessus de la figurine.
  const ISO_FIGURE={height:80,width:92,foot:9};
  function isoFigure(node,inner,cx,cy,tilt){
    const unit=state.units.find(u=>u.id===node.dataset.unitId);if(!unit?.figure||node.classList.contains("rws-node"))return;
    const ns="http://www.w3.org/2000/svg",{height,width,foot}=ISO_FIGURE;
    node.classList.add("iso-figure");
    const ring=inner.querySelector(".unit-base");
    if(ring)ring.setAttribute("transform",`translate(${cx} ${cy+foot}) scale(1 ${tilt}) translate(${-cx} ${-cy})`);
    for(const el of inner.querySelectorAll(".engaged-outline"))el.setAttribute("transform",`translate(${cx} ${cy+foot}) scale(1 ${tilt}) translate(${-cx} ${-cy})`);
    const image=document.createElementNS(ns,"image");
    image.setAttribute("class","unit-figure");image.setAttribute("href",assetPath(unit.figure));
    image.setAttribute("x",(cx-width/2).toFixed(1));image.setAttribute("y",(cy+foot+4-height).toFixed(1));
    image.setAttribute("width",String(width));image.setAttribute("height",String(height));image.setAttribute("preserveAspectRatio","xMidYMax meet");
    // Les figurines sont des photos vues de face : pour qu'elles « tournent » avec le plateau, on les traite comme
    // des silhouettes en carton qui pivotent sur leur socle. Vue de côté (90°), elles s'amincissent ; vue de dos
    // (au-delà de 90°), l'image est retournée.
    const turn=Math.cos(isoAngle*Math.PI/180),squash=Math.sign(turn||1)*(0.28+0.72*Math.abs(turn));
    image.setAttribute("transform",`translate(${cx} 0) scale(${squash.toFixed(3)} 1) translate(${-cx} 0)`);
    if(ring)ring.after(image);else inner.appendChild(image);
    for(const el of inner.querySelectorAll(".active-turn-marker,.engaged-persistent-badge,.weapon-badge,.carried-flag"))el.setAttribute("transform",`translate(0 ${-(height-34)})`+(el.getAttribute("transform")?` ${el.getAttribute("transform")}`:""));
    for(const el of inner.querySelectorAll(".unit-hp-bg,.unit-hp,.unit-name"))el.setAttribute("transform",`translate(0 ${foot})`+(el.getAttribute("transform")?` ${el.getAttribute("transform")}`:""));
  }
  function applyIsoView(size,x0,y0,dx,dy){
    const board=$("#board");if(!board)return;
    const ns="http://www.w3.org/2000/svg",{tilt,level}=ISO;
    // Rotation du plateau autour de son centre (glisser horizontalement sur le plateau), puis inclinaison.
    const theta=isoAngle*Math.PI/180,cos=Math.cos(theta),sin=Math.sin(theta);
    const centre=(q,r)=>({x:x0+q*dx,y:y0+(r+(q&1)*.5)*dy});
    const mid={x:x0+(D.map.cols-1)*dx/2,y:y0+(D.map.rows-.5)*dy/2};
    const rot=(x,y)=>({x:mid.x+(x-mid.x)*cos-(y-mid.y)*sin,y:mid.y+(x-mid.x)*sin+(y-mid.y)*cos});
    const projY=(y,e)=>mid.y+(y-mid.y)*tilt-e*level;
    const fmt=points=>points.map(([x,y])=>`${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    // Murs : pour chaque arête de la face supérieure tournée vers le spectateur, un pan vertical jusqu'au sol.
    const wallFor=(px,py,e)=>{
      const rad=size-1,drop=e*level;
      const corners=Array.from({length:6},(_,i)=>{const a=Math.PI/3*i+theta;return [px+rad*Math.cos(a),py+rad*Math.sin(a)*tilt,Math.sin(a)];});
      const group=document.createElementNS(ns,"g");group.setAttribute("class","hex-wall-group");
      for(let i=0;i<6;i++){
        const a=corners[i],b=corners[(i+1)%6],normal=Math.sin(Math.PI/3*i+Math.PI/6+theta);
        if(normal<=0)continue;
        const wall=document.createElementNS(ns,"polygon");wall.setAttribute("class","hex-wall");
        wall.setAttribute("points",fmt([[a[0],a[1]],[b[0],b[1]],[b[0],b[1]+drop],[a[0],a[1]+drop]]));group.appendChild(wall);
      }
      return group;
    };
    const place=(q,r,e)=>{const {x,y}=centre(q,r),p=rot(x,y);return {x,y,px:p.x,py:projY(p.y,e),depth:p.y};};
    // Cases : face supérieure tournée, aplatie et soulevée ; murs dessous ; contenu debout.
    const tiles=[...board.querySelectorAll(":scope > g.hex[data-q], :scope > g.hex-impassable[data-info-q]")];
    for(const tile of tiles){
      const q=Number(tile.dataset.q??tile.dataset.infoQ),r=Number(tile.dataset.r??tile.dataset.infoR);
      const impassable=tile.classList.contains("hex-impassable");
      const e=impassable?2.4:(state.board[E.key(q,r)]?.elevation||0);
      const {x:cx,y:cy,px,py,depth}=place(q,r,e);
      tile.dataset.isoDepth=String(depth+e*.01);
      const children=[...tile.children];
      const face=children.find(child=>child.tagName==="polygon");
      for(const child of children){
        if(child===face||(child.tagName==="polygon"&&child.classList.contains("rws-field")))child.setAttribute("transform",`translate(${px.toFixed(1)} ${py.toFixed(1)}) scale(1 ${tilt}) rotate(${isoAngle.toFixed(1)}) translate(${-cx} ${-cy})`);
        else child.setAttribute("transform",`translate(${(px-cx).toFixed(1)} ${(py-cy).toFixed(1)})`+(child.getAttribute("transform")?` ${child.getAttribute("transform")}`:""));
      }
      if(face)face.classList.add("hex-top");
      if(e>0)tile.insertBefore(wallFor(px,py,e),tile.firstChild);
    }
    // Ordre d'affichage : de l'arrière vers l'avant, pour que les reliefs proches masquent ceux du fond.
    tiles.sort((a,b)=>Number(a.dataset.isoDepth)-Number(b.dataset.isoDepth));
    const firstOther=board.querySelector(":scope > g:not(.hex):not(.hex-impassable)");
    for(const tile of tiles)board.insertBefore(tile,firstOther);
    // Jetons posés au sol (points d'interaction, charges) et Unités : déplacés à la position de leur case.
    for(const node of board.querySelectorAll("[data-iso-q], g.unit-node[data-q]")){
      const q=Number(node.dataset.isoQ??node.dataset.q),r=Number(node.dataset.isoR??node.dataset.r);
      const e=state.board[E.key(q,r)]?.elevation||0,{x,y,px,py,depth}=place(q,r,e);
      const lift=node.classList.contains("unit-node")?6:0;
      // Les Unités ont des animations CSS sur leur propre `transform` (déploiement, focus caméra) : on déplace un
      // groupe intérieur pour que ces animations ne remplacent pas la position en relief.
      const move=`translate(${(px-x).toFixed(1)} ${(py-y-lift).toFixed(1)})`;
      if(node.classList.contains("unit-node")){
        const inner=document.createElementNS(ns,"g");inner.setAttribute("transform",move);
        while(node.firstChild)inner.appendChild(node.firstChild);node.appendChild(inner);
        node.dataset.isoDepth=String(depth);
        isoFigure(node,inner,x,y,tilt);
      }else node.setAttribute("transform",move);
    }
    const unitsNodes=[...board.querySelectorAll(":scope > g.unit-node")].sort((a,b)=>Number(a.dataset.isoDepth)-Number(b.dataset.isoDepth));
    const afterUnits=board.querySelector(":scope > g.los-overlay-layer");
    for(const node of unitsNodes)board.insertBefore(node,afterUnits);
    // Calques de surcouche (lignes de vue, Engagement, avertissements) : même rotation, projetés au niveau du sol.
    // (Les calques de lignes de vue, d'Engagement et d'avertissement sont déjà dessinés avec boardPoint(), qui
    // tient compte de la vue en relief : aucune transformation supplémentaire ici.)
    // Cadre fixe, indépendant de l'angle : le cercle qui contient tout le plateau quelle que soit sa rotation.
    // Le zoom ne varie donc pas quand on fait tourner le terrain.
    let reach=0;
    for(let q=0;q<D.map.cols;q++)for(let r=0;r<D.map.rows;r++){const c=centre(q,r);reach=Math.max(reach,Math.hypot(c.x-mid.x,c.y-mid.y));}
    reach+=size;
    const top=mid.y-reach*tilt-2.4*level-64,bottom=mid.y+reach*tilt+12;
    board.setAttribute("viewBox",`${(mid.x-reach-8).toFixed(0)} ${top.toFixed(0)} ${(2*reach+16).toFixed(0)} ${(bottom-top).toFixed(0)}`);
  }

  // Carte des menaces : cases que les Unités ennemies peuvent attaquer à leur prochaine Activation (Avancée puis
  // attaque avec une de leurs armes, Portée et ligne de vue comprises). Point de vue : le joueur humain (ou celui
  // dont c'est le tour sur un même écran).
  let threatMapOn=false,threatCache={key:"",hexes:null};
  function threatenedHexes(viewer){
    const enemies=state.units.filter(u=>u.zone==="board"&&u.team!==viewer&&u.weapons?.length&&!u.entityType);
    const key=JSON.stringify([viewer,D.map.id,state.units.map(u=>[u.id,u.zone,u.q,u.r,u.upgrades?.speed||0]),(state.garrisons||[]).map(g=>[g.q,g.r])]);
    if(threatCache.key===key)return threatCache.hexes;
    const hexes=new Set(),board=Object.values(state.board);
    for(const enemy of enemies){
      const allowance=D.rules.advance.distance+(enemy.upgrades?.speed||0)+(enemy.movementBonus||0);
      const positions=[{q:enemy.q,r:enemy.r},...[...E.reachable(state,enemy,allowance).keys()].map(k=>{const [q,r]=E.fromKey(k);return {q,r};})];
      for(const weapon of enemy.weapons){
        const range=weaponRange(weapon);if(!range)continue;
        for(const pos of positions){
          const from={q:pos.q,r:pos.r,team:enemy.team};
          for(const h of board){
            const k=E.key(h.q,h.r);if(hexes.has(k))continue;
            const d=E.distance(from,h);if(d<1||d>range)continue;
            if(weapon.ignoreLos||E.hasLineOfSight(state,from,h,weapon.aoe?{ignorePieces:true}:{}))hexes.add(k);
          }
        }
      }
    }
    threatCache={key,hexes};return hexes;
  }
  function renderThreatMap(){
    if(!threatMapOn||!state||state.status!=="playing")return "";
    const viewer=matchMode==="hotseat"?(activeUnit()?.team||"fed"):(humanTeam||"fed");
    let out="";
    for(const k of threatenedHexes(viewer)){const [q,r]=E.fromKey(k);const p=boardPoint(q,r);out+=`<polygon class="threat-hex" points="${hexPoints(p.x,p.y,24)}"></polygon>`;}
    // Hachures rouges, distinctes des reliefs (bruns / orangés) du plateau.
    return out?`<pattern id="threat-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="rgba(255,60,70,.18)"></rect><line x1="0" y1="0" x2="0" y2="8" stroke="rgba(255,70,80,.55)" stroke-width="3"></line></pattern>${out}`:"";
  }
  function toggleThreatMap(){threatMapOn=!threatMapOn;const button=$("#threat-btn");if(button){button.setAttribute("aria-pressed",String(threatMapOn));button.classList.toggle("active",threatMapOn);}renderAll();}
  function renderBoard() {
    const size = 27, x0 = 72, y0 = 32, dx = size*1.5, dy = Math.sqrt(3)*size;
    // Grands plateaux (5 contre 5, 19 × 18) : le cadre suit la taille de la carte.
    const boardW=Math.max(780,Math.ceil(2*x0+(D.map.cols-1)*dx)),boardH=Math.max(D.map.rows>13?680:650,Math.ceil(2*y0+(D.map.rows-.5)*dy));
    $("#board")?.setAttribute("viewBox",`0 0 ${boardW} ${boardH}`);
    const deployChoices=carrierDeployChoices();
    $("#board")?.classList.toggle("attack-mode",mode?.type==="attack"||mode?.type==="aoe-confirm");
    const active = activeUnit();
    const losMaximumRange=active?Math.max(0,...inspectionWeaponsFor(active).map(weaponRange)):0;
    const engagedTargets=active?E.engagedTargets(state,active):[];
    const hasEngagement=engagedTargets.length>0;
    let defs = "";
    let cells = "";
    const remoteFields=E.deployedRws(state);
    const attackSource=mode?.type==="attack"?modeUnit():null;
    const humanAttack=attackSource&&!isAiTeam(attackSource.team);
    for (let q=0;q<D.map.cols;q++) for (let r=0;r<D.map.rows;r++) {
      if(E.impassableAt(q,r)){
        const ix=x0+q*dx, iy=y0+(r+(q&1)*.5)*dy;
        // Poussée / Attraction : la case est proposée (collision avec le terrain, 2 Dégâts) et devient cliquable.
        const collisionChoice=(mode?.type==="push-direction"||mode?.type==="pull-target")&&isTargetable(q,r);
        cells += `<g class="hex-impassable map-${D.map.id}${collisionChoice?" targetable forced-collision":""}" data-info-q="${q}" data-info-r="${r}"${collisionChoice?` data-q="${q}" data-r="${r}"`:""} aria-label="Terrain infranchissable${collisionChoice?" — collision possible":""}"><title>Terrain infranchissable — traversable uniquement avec Hover, arrêt interdit</title><polygon points="${hexPoints(ix,iy,size-1)}"></polygon><path d="M ${ix-9} ${iy-9} L ${ix+9} ${iy+9} M ${ix+9} ${iy-9} L ${ix-9} ${iy+9}"></path></g>`;
        continue;
      }
      if(!E.inBounds(q,r))continue;
      const cx=x0+q*dx, cy=y0+(r+(q&1)*.5)*dy;
      const hex=state.board[E.key(q,r)];
      const cls=["hex",`elevation-${hex.elevation}`,`map-${D.map.id}`];if(D.map.random){cls.push("map-random");if(D.map.decorCss)cls.push(`map-${D.map.decorCss}`);}
      if(hex.terrain==="water")cls.push("terrain-water");
      if(hex.terrain==="minovsky")cls.push("terrain-minovsky");
      if ((mode?.type === "move" || mode?.type === "ex-hex"||mode?.type==="uni-path"||mode?.type==="carrier-move") && mode.targets.has(E.key(q,r))) cls.push("reachable");
      if(deployChoices&&!isAiTeam(active?.team)&&deployChoices.some(h=>h.q===q&&h.r===r)&&!(active.q===q&&active.r===r))cls.push("reachable","deploy-choice");
      if(mode?.type==="uni-path"&&mode.path.some(h=>h.q===q&&h.r===r))cls.push("uni-path-trail");
      if(mode?.type==="uni-path"&&mode.affected?.some(h=>h.q===q&&h.r===r))cls.push("uni-path-affected");
      if (mode?.type === "aoe-confirm" && mode.blockedTargets?.has(E.key(q,r))) cls.push("aoe-blocked");
      if (mode?.type === "aoe-confirm" && mode.previewTargets?.has(E.key(q,r))) cls.push("aoe-visible");
      if(humanAttack&&E.distance(attackSource,{q,r})>0&&E.distance(attackSource,{q,r})<=mode.weapon.range)cls.push("attack-range-preview");
      if(humanAttack&&mode.losBlockedTargets?.has(E.key(q,r)))cls.push("attack-los-blocked");
      if (isTargetable(q,r)) cls.push("targetable");
      if (mode?.type === "char-kick" && isTargetable(q,r)) cls.push("char-kick-target");
      if (active?.q===q && active?.r===r) cls.push("selected");
      const f=featureAt(q,r);
      const groundObjectives=state.objectives.filter(o=>!o.carrierId&&o.q===q&&o.r===r);
      const remoteOverlay=!!E.rwsAt(state,q,r)||(mode?.previewRws&&mode?.previewHex?.q===q&&mode?.previewHex?.r===r);
      const featureTransform=remoteOverlay&&["objective","energy","upgrade"].includes(f?.type)?`translate(${cx-13} ${cy+13}) scale(.62) translate(${-cx} ${-cy})`:"";
      const losGarrison=losInspection.enabled&&active&&f?.type==="garrison"&&f.team!==active.team&&E.distance(active,{q,r})<=losMaximumRange;
      const losGarrisonBlocked=losGarrison&&blockedForEveryInRangeWeapon(active,f);
      const losGarrisonEngaged=losGarrison&&engagementBlockedForLosInspection(active,f);
      cells += `<g class="${cls.join(" ")}" data-q="${q}" data-r="${r}">
        <polygon points="${hexPoints(cx,cy,size-1)}"></polygon>
        ${remoteFields.filter(remote=>E.distance(remote,{q,r})===1).map(remote=>`<polygon class="rws-field rws-field-${remote.rwsType}" points="${hexPoints(cx,cy,size-5)}"/>`).join("")}
        <text class="elevation-label" x="${cx-18}" y="${cy-14}">L${hex.elevation}</text>
        ${hex.terrain==="water"?`<text class="water-mark" x="${cx}" y="${cy+4}" text-anchor="middle">≈</text>`:""}
        ${f ? `<g transform="${featureTransform}">${f.icon
          ? `<image class="feature-token ${f.type} ${mode?.type === "char-kick" && isTargetable(q,r) ? "char-kick-victim" : ""} ${losGarrison?"los-inspectable":""} ${losGarrisonBlocked?"los-blocked-target":""} ${losGarrisonEngaged?"los-engagement-target":""}" href="${f.icon}" x="${cx-14}" y="${cy-14}" width="28" height="28" preserveAspectRatio="xMidYMid meet"></image>${f.hp!==undefined?`<circle class="token-counter-bg ${f.team}" cx="${cx+11}" cy="${cy+10}" r="7"></circle><text class="token-counter" x="${cx+11}" y="${cy+10}">${f.hp}</text>`:""}`
          : `<g class="objective-flag ${f.team}" aria-label="Objectif ${f.team === "neutral" ? "sans propriétaire" : `contrôlé par ${teamName(f.team)}`}"><title>Objectif · ${E.objectiveVp(f.objective)} PV en fin de Phase</title><path class="objective-pole" d="M ${cx-7} ${cy+13} V ${cy-12}"></path><path class="objective-cloth" d="M ${cx-6} ${cy-11} L ${cx+11} ${cy-6} L ${cx-6} ${cy+1} Z"></path><path class="objective-base" d="M ${cx-13} ${cy+13} H ${cx-1}"></path><text class="obj-number" x="${cx+1}" y="${cy-5}">${f.objective.number??""}</text><g class="obj-vp"><rect x="${cx-18}" y="${cy+14}" width="36" height="12" rx="3"/><text x="${cx}" y="${cy+23}">${E.objectiveVp(f.objective)} PV</text></g></g>`}</g>` : ""}
        ${f?.type==="garrison"?rwsStatusBadge(f,cx,cy,14):""}
        ${E.supplyScenario(state)&&groundObjectives.length&&(f?.type!=="objective"||groundObjectives.length>1)?`<g class="ground-objective-tag"><rect x="${cx-24}" y="${cy+10}" width="${Math.max(23,groundObjectives.length*11+12)}" height="12" rx="3"/><text x="${cx-19}" y="${cy+19}">⚑ ${groundObjectives.map(o=>o.number).join("/")}</text></g>`:""}
      </g>`;
    }
    for(const ip of state.interactionPoints||[]){
      const ix=x0+ip.q*dx, iy=y0+(ip.r+(ip.q&1)*.5)*dy;
      cells+=`<g class="interaction-point" data-iso-q="${ip.q}" data-iso-r="${ip.r}" aria-label="Point d’interaction"><title>Point d’interaction — terminez un déplacement ici pour récupérer 2 Fusion Charges</title><polygon points="${hexPoints(ix,iy,13)}"></polygon><text x="${ix}" y="${iy+3.5}" text-anchor="middle">FC</text></g>`;
    }
    for(const tower of state.commandTowers||[]){
      const tx=x0+tower.q*dx, ty=y0+(tower.r+(tower.q&1)*.5)*dy,holder=E.unitAt(state,tower.q,tower.r);
      cells+=`<g class="command-tower ${holder&&!holder.disabled?holder.team:""}" data-iso-q="${tower.q}" data-iso-r="${tower.r}" aria-label="Tour de commandement"><title>Tour de commandement — tant qu’une de vos Unités est sur cette case, toutes vos Unités ont Force +1 en attaque (+2 avec les deux tours)</title><polygon points="${hexPoints(tx,ty,13)}"></polygon><text x="${tx}" y="${ty+3.5}" text-anchor="middle">TC</text></g>`;
    }
    for(const launch of state.evacLaunches||[]){
      const lx=x0+launch.q*dx, ly=y0+(launch.r+(launch.q&1)*.5)*dy;
      cells+=`<g class="evac-launch ${E.evacPinned(state,launch)?"pinned":""}" data-iso-q="${launch.q}" data-iso-r="${launch.r}" aria-label="Capsule d’évacuation"><title>Capsule d’évacuation de la White Base — une Unité de la Fédération dessus ou à côté la secourt (TL2, +5 PV)${E.evacPinned(state,launch)?" · bloquée : une Unité de Zeon est dessus":""}</title><image href="${assetPath("assets/tokens/evacuation-launch.webp")}" x="${lx+2}" y="${ly-22}" width="20" height="20"></image></g>`;
    }
    const vantage=E.vantageObjective(state);
    if(vantage){const vx=x0+vantage.q*dx,vy=y0+(vantage.r+(vantage.q&1)*.5)*dy;cells+=`<g class="vantage-tag" data-iso-q="${vantage.q}" data-iso-r="${vantage.r}"><title>Point d’observation : son contrôleur gagne Sprint +1 pour toutes ses Unités</title><text x="${vx}" y="${vy-17}" text-anchor="middle">VUE · SPRINT +1</text></g>`;}
    // Coques des vaisseaux : les trois cases, la proue marquée d'un chevron tourné dans le sens de la marche.
    const bowAngle=ship=>{const [f,m]=ship.carrierCells;const fx=f.q*dx,fy=(f.r+(f.q&1)*.5)*dy,mx=m.q*dx,my=(m.r+(m.q&1)*.5)*dy;return Math.atan2(fy-my,fx-mx)*180/Math.PI+90;};
    for(const ship of state.units.filter(u=>u.carrierCells&&u.zone==="board")){
      ship.carrierCells.forEach((c,i)=>{
        const hx=x0+c.q*dx,hy=y0+(c.r+(c.q&1)*.5)*dy;
        cells+=`<g class="carrier-hull ${ship.team} side-${sidePalette(ship.team)} ${ship.disabled?"disabled":""} ${i===0?"bow":""} ${ship.id===state.activeUnitId?"active":""}" data-iso-q="${c.q}" data-iso-r="${c.r}" data-q="${c.q}" data-r="${c.r}"><title>${esc(ship.name)} · ${["proue (portée et ligne de vue)","milieu (déploiement autour)","poupe"][i]}${ship.disabled?" · désactivé":""}</title><polygon points="${hexPoints(hx,hy,size-3)}"></polygon>${i===0?`<path class="bow-mark" transform="rotate(${bowAngle(ship).toFixed(0)} ${hx} ${hy})" d="M ${hx-7} ${hy+5} L ${hx} ${hy-6} L ${hx+7} ${hy+5}"></path>`:""}</g>`;
      });
    }
    // Choix d'orientation d'un vaisseau : silhouette de chaque position possible.
    if(mode?.type==="carrier-move"&&mode.step==="orient")for(const m of mode.choices||[])for(const c of m.cells){const hx=x0+c.q*dx,hy=y0+(c.r+(c.q&1)*.5)*dy;cells+=`<polygon class="carrier-ghost" pointer-events="none" points="${hexPoints(hx,hy,size-6)}"></polygon>`;}
    for(const charge of state.fusionCharges||[]){
      const fx=x0+charge.q*dx, fy=y0+(charge.r+(charge.q&1)*.5)*dy;
      cells+=`<g class="fusion-charge ${charge.kind==="mine"?"space-mine":""} ${charge.team}" data-iso-q="${charge.q}" data-iso-r="${charge.r}" aria-label="${charge.kind==="mine"?"Space Mine":"Fusion Charge"}"><title>${charge.kind==="mine"?"Space Mine":"Fusion Charge"} (${teamName(charge.team)}) — explose si un ennemi termine un déplacement ici ou à côté : ${charge.kind==="mine"?"2 Dégâts":"1 Dégât + Fracture"}</title><path d="M ${fx} ${fy-11} L ${fx+10} ${fy} L ${fx} ${fy+11} L ${fx-10} ${fy} Z"></path><circle cx="${fx}" cy="${fy}" r="3"></circle></g>`;
    }
    let units = "";
    for (const unit of state.units.filter(u=>u.zone==="board"||u.zone==="deploying")) {
      const at=unit.carrierCells?unit.carrierCells[1]:unit;
      const cx=x0+at.q*dx, cy=y0+(at.r+(at.q&1)*.5)*dy;
      const clip=`clip-${unit.id}`;
      defs += `<clipPath id="${clip}"><circle cx="${cx}" cy="${cy-2}" r="17"></circle></clipPath>`;
      const teamClass=unit.team;
      const engagedTargets=E.engagedTargets(state,unit);
      const isEngaged=engagedTargets.length>0;
      const losInspectable=losInspection.enabled&&active&&unit.team!==active.team&&E.distance(active,unit)<=losMaximumRange;
      const losBlocked=losInspectable&&blockedForEveryInRangeWeapon(active,unit);
      const losEngagementBlocked=losInspectable&&engagementBlockedForLosInspection(active,unit);
      units += `<g class="unit-node ${unit.carrier?"carrier-node":""} ${unit.disabled?"disabled":""} ${unit.id===state.activeUnitId?"active":""} ${(mode?.type==="attack"||mode?.type==="aoe-confirm")&&isTargetable(unit.q,unit.r)?"is-target":""} ${unit.id===state.justDeployedUnitId?"deploying":""} ${isEngaged?"engaged":""} ${mode?.type === "char-kick" && isTargetable(unit.q,unit.r) ? "char-kick-victim" : ""} ${losInspectable?"los-inspectable":""} ${losBlocked?"los-blocked-target":""} ${losEngagementBlocked?"los-engagement-target":""}" data-unit-id="${unit.id}" data-q="${at.q}" data-r="${at.r}">
        <circle class="unit-base ${teamClass}" cx="${cx}" cy="${cy}" r="20"></circle>
        ${isEngaged?`<circle class="engaged-outline" cx="${cx}" cy="${cy}" r="22.25"></circle>`:""}
        <image class="unit-portrait" href="${unit.icon}" x="${cx-18}" y="${cy-20}" width="36" height="36" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clip})"></image>
        ${isEngaged?`<g class="engaged-persistent-badge" aria-label="ENGAGÉ · Déplacement -1"><rect x="${cx-21}" y="${cy-29}" width="42" height="11" rx="4"></rect><text x="${cx}" y="${cy-23.4}">ENGAGÉ</text></g>`:""}
        ${unit.id===state.activeUnitId ? `<g class="active-turn-marker" aria-hidden="true">
          <path class="active-turn-triangle" d="M ${cx-7} ${cy-31} L ${cx+7} ${cy-31} L ${cx} ${cy-22} Z"></path>
        </g>` : ""}
        ${mode?.type==="attack"&&mode.attackAgainPrompt&&mode.unitId===unit.id&&!isAiTeam(unit.team) ? renderAttackAgainPrompt(cx,cy) : ""}
        ${unit.weaponBadge ? `<rect class="weapon-badge" x="${cx+8}" y="${cy-21}" width="23" height="11" rx="2"></rect><text class="weapon-badge-text" x="${cx+19.5}" y="${cy-15.5}">${unit.weaponBadge}</text>` : ""}
        ${E.carriedObjective(state,unit)?`<g class="carried-flag ${unit.team}" aria-label="Porte l’Objectif ${E.carriedObjective(state,unit).number}"><title>Porte l’Objectif ${E.carriedObjective(state,unit).number} · 5 PV</title><path d="M ${cx+13} ${cy-8} V ${cy-32}" stroke="white" stroke-width="2.5"/><path class="objective-cloth" d="M ${cx+14} ${cy-32} l18 6 -18 9 Z"/><text x="${cx+21}" y="${cy-23}">${E.carriedObjective(state,unit).number}</text></g>`:""}
        ${E.supplyScenario(state)&&state.objectives.some(o=>!o.carrierId&&o.q===unit.q&&o.r===unit.r)?`<g class="ground-objective-tag"><rect x="${cx-25}" y="${cy+7}" width="${Math.max(23,state.objectives.filter(o=>!o.carrierId&&o.q===unit.q&&o.r===unit.r).length*11+12)}" height="12" rx="3"/><text x="${cx-20}" y="${cy+16}">⚑ ${state.objectives.filter(o=>!o.carrierId&&o.q===unit.q&&o.r===unit.r).map(o=>o.number).join("/")}</text></g>`:""}
        ${renderUnitEffectBadges(unit,cx,cy)}
        ${rwsStatusBadge(unit,cx,cy)}
        <rect class="unit-hp-bg" x="${cx-20}" y="${cy+20}" width="40" height="5" rx="2"></rect>
        <rect class="unit-hp" x="${cx-19}" y="${cy+21}" width="${38*unit.hp/unit.maxHp}" height="3" rx="1"></rect>
        <g class="team-glyph side-${sidePalette(unit.team)}" aria-hidden="true">${sidePalette(unit.team)==="red"?`<path d="M ${cx-20} ${cy+9} l6 6 -6 6 -6 -6 Z"></path>`:`<circle cx="${cx-20}" cy="${cy+15}" r="5.5"></circle>`}</g>
        <text class="unit-name" x="${cx}" y="${cy+34}">${unit.name === "Zaku II" ? unit.role : unit.name}</text>
      </g>`;
    }
    for(const remote of E.deployedRws(state)){
      const cx=x0+remote.q*dx,cy=y0+(remote.r+(remote.q&1)*.5)*dy,clip=`clip-${remote.id}`;
      defs+=`<clipPath id="${clip}"><circle cx="${cx}" cy="${cy}" r="10.6"></circle></clipPath>`;
      units+=`<g class="unit-node rws-node" data-q="${remote.q}" data-r="${remote.r}" data-rws-id="${remote.id}"><title>${remote.name} · HP 1 · PV 2</title><circle cx="${cx}" cy="${cy}" r="12" fill="#29323c" stroke="${sideColor(remote.team)}" stroke-width="2.5"/><image href="${remote.icon}" x="${cx-12}" y="${cy-12}" width="24" height="24" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clip})"/><text class="rws-name" x="${cx}" y="${cy+19}" text-anchor="middle">${remote.name}</text>${rwsStatusBadge(remote,cx,cy,12)}</g>`;
    }
    if(mode?.type==="ex-hex"&&mode.previewRws&&mode.previewHex){
      const remote=mode.previewRws,{q,r}=mode.previewHex,cx=x0+q*dx,cy=y0+(r+(q&1)*.5)*dy;
      const clip="rws-preview-clip";
      defs+=`<clipPath id="${clip}"><circle cx="${cx}" cy="${cy}" r="10.6"/></clipPath>`;
      units+=`<g pointer-events="none" opacity="0.85" aria-label="Aperçu du déplacement RWS"><circle cx="${cx}" cy="${cy}" r="18" fill="#152c35" stroke="#ffe08a" stroke-width="2" stroke-dasharray="4 3"/><circle cx="${cx}" cy="${cy}" r="12" fill="#29323c" stroke="${sideColor(remote.team)}" stroke-width="2.5"/><image href="${remote.icon}" x="${cx-12}" y="${cy-12}" width="24" height="24" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clip})"/><text x="${cx}" y="${cy+25}" text-anchor="middle" font-size="9" fill="#ffe08a">APERÇU</text></g>`;
    }
    let engagedLayer="";
    if(active&&hasEngagement){
      const {x:activeCx,y:activeCy}=boardPoint(active.q,active.r);
      engagedLayer+=engagedMarker(activeCx,activeCy,"DÉPL. -1","penalty");
      engagedTargets.forEach(target=>{
        const {x:targetCx,y:targetCy}=boardPoint(target.q,target.r);
        engagedLayer+=engagedMarker(targetCx,targetCy,"ENGAGÉ","target");
      });
    }
    const losLayer=renderLosInspection(active,x0,y0,dx,dy);
    // Chances d'attaque : au-dessus de chaque cible légale, Dégâts attendus et probabilité de la détruire (même calcul que l'IA).
    let attackOddsLayer="";
    if(humanAttack&&mode.weapon&&A.attackOutcomeStats){
      for(const key of mode.targets||[]){
        const [q,r]=E.fromKey(key);
        const target=E.unitAt(state,q,r)||E.garrisonAt(state,q,r)||E.rwsAt(state,q,r);if(!target)continue;
        let stats=null;try{stats=A.attackOutcomeStats(state,attackSource,target,mode.weapon,E);}catch{}
        if(!stats)continue;
        const p=boardPoint(q,r),kill=Math.round(100*stats.killChance),dmg=stats.expectedTaken.toFixed(1).replace(".",",");
        attackOddsLayer+=`<g class="attack-odds ${kill>=60?"likely":kill>=25?"maybe":""}" transform="translate(${p.x} ${p.y-40})" aria-label="Dégâts attendus ${dmg}, ${kill} % de chances de détruire"><title>Dégâts attendus ${dmg} (après Boucliers)${stats.activeShields?` · ${stats.activeShields} Bouclier(s) actif(s)`:""} · ${kill} % de chances de détruire</title><rect x="-34" y="-11" width="68" height="20" rx="4"></rect><text x="0" y="4" text-anchor="middle">≈${dmg} · ${kill}%</text></g>`;
      }
    }
    const threatLayer=renderThreatMap();
    let attackWarningLayer="";
    if(humanAttack&&mode.losWarningKey&&mode.losBlockedTargets?.has(mode.losWarningKey)){
      const [q,r]=E.fromKey(mode.losWarningKey);
      const warning=boardPoint(q,r);attackWarningLayer=attackLosWarningMarker(warning.x,warning.y);
    }
    $("#board").innerHTML=`<defs>${defs}</defs>${cells}<g class="threat-layer">${threatLayer}</g>${units}<g class="los-overlay-layer">${losLayer}</g><g class="engaged-overlay-layer">${engagedLayer}</g><g class="attack-warning-layer">${attackWarningLayer}</g><g class="attack-odds-layer">${attackOddsLayer}</g>`;
    $("#board").classList.toggle("iso",isoView);
    if(isoView)applyIsoView(size,x0,y0,dx,dy);
    applyBoardZoom();
    $("#board").querySelectorAll("[data-q]").forEach(node => node.addEventListener("click", event => handleHexClick(Number(node.dataset.q),Number(node.dataset.r),event)));
    $("#board").querySelectorAll("[data-info-q]").forEach(node => node.addEventListener("click", event => {if(!mode)showHexInfo(Number(node.dataset.infoQ),Number(node.dataset.infoR),event);}));
  }

  function unitHudHtml(unit,{showAi=false}={}) {
    const effects=[...unitMapEffects(unit)];
    if(unit.zone==="board"){
      const {bit,corax}=rwsTargetStatus(unit);
      if(bit)effects.push({type:"bit-protected",kind:"buff",text:"BIT",title:`PROTÉGÉ BIT · Blocking BIT · Dégâts -${bit}`});
      if(corax)effects.push({type:"corax-locked",kind:"status",text:"VERROU",title:`VERROU CORAX · Précision ennemie +${corax}`});
    }
    if(unit.zone!=="reserve"&&E.engagedTargets(state,unit).length)effects.push({type:"engaged",kind:"status",text:"E",title:"Engagement — Déplacement -1, et l’attaque doit viser au moins 1 cible engagée"});
    if(unit.spaceMines!==undefined)effects.push({type:"fusion",kind:"buff",text:`MINE×${unit.spaceMines}`,title:"Space Mines en réserve — Mine Cluster en pose jusqu’à 2 à Portée 3"});
    if(unit.fusionCharges>0)effects.push({type:"fusion",kind:"buff",text:`FC×${unit.fusionCharges}`,title:"Fusion Charges en réserve — à poser via le menu de l’Unité (Portée 3)"});
    if(unit.zone!=="reserve"&&E.terrainAt(state,unit.q,unit.r)==="minovsky")effects.push({type:"minovsky",kind:"status",text:"MP",title:"Minovsky Particles — Précision -2 pour toute attaque non adjacente depuis ou vers cette zone"});
    if(unit.zone!=="reserve"&&E.terrainAt(state,unit.q,unit.r)==="water")effects.push({type:"water",kind:"status",text:"≈",title:"Eau — Déplacement -1 en partant de l’eau · Précision -1 par camp dans l’eau (cumulable)"});
    if(unit.berserkActive)effects.push({type:"berserk",kind:"temporary",text:"BZK",title:"Berserk actif"});
    if(unit.movementBonus>0)effects.push({type:"move-bonus",kind:"temporary",text:`M+${unit.movementBonus}`,title:`Bonus de déplacement +${unit.movementBonus} pendant cette Activation`});
    const effectHtml=effects.map(effect=>{
      const count=effect.count!==undefined&&effect.count!==null?`<b>${effect.count}</b>`:"";
      const content=effect.icon?`<img src="${effect.icon}" alt="">${count}`:`<strong>${effect.text||"•"}</strong>${count}`;
      return `<span class="hud-effect ${effect.kind||""} effect-${effect.type}" title="${effect.title||effect.type}" aria-label="${effect.title||effect.type}">${content}</span>`;
    }).join("");
    const destroyed=state.destroyedGarrisons?.[unit.team]||0;
    const rescued=state.rescuedGarrisons?.[unit.team]||0;
    const enemyTeam=unit.team==="fed"?"zeon":"fed";
    const destroyedIcon=assetPath(`assets/tokens/garrison-${sidePalette(enemyTeam)}.webp`);
    const rescuedIcon=assetPath(`assets/tokens/garrison-${sidePalette(unit.team)}.webp`);
    return `<div class="active-hud-inner" style="--team:${sideColor(unit.team)}">
      <div class="active-unit-pane">
        <div class="active-unit-main">
          <div class="active-hud-portrait"><img src="${unit.icon}" alt=""></div>
          <div class="active-unit-copy"><span class="eyebrow">${unit.model}</span><h2>${unit.name}</h2><p>${unit.zone==="reserve"?"RÉSERVE":unit.role}</p><div class="hp-line"><span>HP</span><div class="bar"><i style="width:${unit.hp/unit.maxHp*100}%"></i></div><b>${unit.hp}/${unit.maxHp}</b></div></div>
        </div>
        <div class="active-hud-stats">${showAi&&isAiTeam(unit.team)?`<span class="hud-effect ai-thinking-chip" title="L’IA RÉFLÉCHIT"><strong>IA</strong></span>`:""}<span class="hud-effect energy-effect" title="Énergie ${unit.energy}" aria-label="Énergie ${unit.energy}"><span class="energy-glyph">⚡</span><b>${unit.energy}</b></span>${effectHtml||'<span class="hud-effect empty-effect" title="Aucun état"><strong>—</strong></span>'}</div>
      </div>
      <aside class="garrison-hud-pane" aria-label="Bilan des Garnisons">
        <span class="garrison-hud-title">DONNÉES GARNISON</span>
        <div class="garrison-record-grid">
          <div class="garrison-record destroyed" title="Garnisons ennemies détruites par ce camp"><img src="${destroyedIcon}" alt=""><span><small>DÉTRUITES</small><b>${destroyed}</b></span></div>
          <div class="garrison-record rescued" title="Garnisons alliées secourues par ce camp"><img src="${rescuedIcon}" alt=""><span><small>SECOURUES</small><b>${rescued}</b></span></div>
        </div>
      </aside>
    </div>`;
  }

  function renderUnitCard() {
    const unit=activeUnit();
    if (!unit) { $("#active-hud").innerHTML=""; return; }
    $("#active-hud").innerHTML=unitHudHtml(unit,{showAi:true});
  }

  function hasOwnGarrisonInRange(unit, range=1, requireLos=false) { return state.garrisons.some(g=>g.team===unit.team&&!g.kyciliaPost && E.distance(unit,g)<=range && (!requireLos||E.hasLineOfSight(state,unit,g))); }
  function adjacentObjectives(unit) { return E.objectiveCandidates(state,unit); }

  function captureObjective(unit,objective,label) {
    if(!unit||!objective)return false;
    if(!E.captureObjective(state,unit,objective))return false;
    addLog(`${label} : ${teamMeta(unit.team).short} prend l’Objectif`);
    queueObjectiveCaptureFx(objective,unit.team);
    renderAll();return true;
  }

  function selectObjective(unit,label,onChoose,onCancel=()=>{},required=false) {
    const targets=adjacentObjectives(unit);
    if(!targets.length){onCancel();return false;}
    if(targets.length===1){onChoose(targets[0]);return true;}
    mode={type:"select-objective",unitId:unit.id,targets:new Set(targets.map(target=>E.key(target.q,target.r))),returnMenu:"main",required,hint:`${label} : choisissez un Objectif sur la même case ou une case adjacente`,callback:onChoose,onCancel};
    menuOpen=true;renderAll();return true;
  }

  let weaponMenuWarning="";
  function renderActions() {
    const unit=modeUnit(); const menu=$("#command-menu");
    menu.classList.toggle("char-kick-menu",mode?.type==="char-kick");
    if(unit&&isAiTeam(unit.team)){menu.innerHTML="";return;}
    if (!unit||!menuOpen) { menu.innerHTML=""; return; }
    if (mode) {
      if(mode.type==="uni-path"){
        const affected=mode.affected||[],budget=E.movementBudget(state,unit,mode.original.allowance,mode.original.reachOptions||{});
        menu.innerHTML=`<div class="command-caption"><span>${mode.original.label}</span><span>TRAJET</span></div><div class="dash-preview-note"><strong>${mode.pathCost} / ${budget} DÉPL.</strong><small>${affected.length} ${mode.original.label==="Critical Rescue"?"GARNISON":"ENNEMI"} · ${mode.canEnd?"PRÊT":"CHOISIR UNE CASE"}</small></div><div class="command-list">${mode.canEnd?`<button class="command-item confirm-move" id="uni-confirm"><span>${mode.original.label==="Critical Rescue"?"Confirmer le déplacement":"Confirmer le trajet"}</span><small>${mode.original.adjustableMovement?"CHOISIR LA DESTINATION":"RÉSOUDRE"}</small></button>`:""}<button class="command-item" id="uni-back" ${mode.path.length<=1?"disabled":""}><span>‹ Retour</span><small>CASE PRÉCÉDENTE</small></button>${mode.original.label!=="Critical Rescue"?'<button class="command-item" id="uni-normal"><span>Choisir la destination</span><small>DÉPLACEMENT NORMAL</small></button>':""}<button class="command-item danger" id="uni-cancel"><span>Annuler le déplacement</span></button></div>`;
        menu.querySelector("#uni-confirm")?.addEventListener("click",uniPathConfirm);menu.querySelector("#uni-back").addEventListener("click",uniPathBack);menu.querySelector("#uni-cancel").addEventListener("click",uniPathCancel);menu.querySelector("#uni-normal")?.addEventListener("click",uniPathNormal);positionCommandMenu(unit);return;
      }
      if(mode.type==="ex-hex"&&mode.previewRws){
        const picked=!!mode.previewHex;
        menu.innerHTML=`<div class="command-caption"><span>DÉPLACEMENT RWS</span><span>${picked?"APERÇU":"SÉLECTION"}</span></div><div class="dash-preview-note"><strong>${mode.hint}</strong><small>${picked?"Confirmez la position ou choisissez une autre case · le RWS n’a pas encore bougé":"Choisissez une case vide pour prévisualiser avant de confirmer"}</small></div><div class="command-list">${picked?'<button class="command-item confirm-move" id="confirm-rws-move"><span>Confirmer le déplacement</span><small>Confirmer la position du RWS</small></button><button class="command-item" id="adjust-rws-move"><span>‹ Retour</span><small>RECHOISIR UNE CASE</small></button>':""}${mode.required?"":'<button class="command-item danger" id="cancel-rws-move"><span>Annuler le déplacement</span><small>RETOUR SANS UTILISER</small></button>'}</div>`;
        menu.querySelector("#confirm-rws-move")?.addEventListener("click",exConfirmRwsMove);
        menu.querySelector("#adjust-rws-move")?.addEventListener("click",exAdjustRwsMove);
        menu.querySelector("#cancel-rws-move")?.addEventListener("click",exCancelRwsMove);
        positionCommandMenu(unit);return;
      }
      const draftKick=mode.type==="char-kick"&&mode.fromDashDraft;
      const kickUnitTargets=mode.type==="char-kick"?[...state.units].filter(target=>target.zone==="board"&&target.team!==unit.team&&mode.targets?.has(E.key(target.q,target.r))):[];
      const kickGarrisonTargets=mode.type==="char-kick"?state.garrisons.filter(target=>target.team!==unit.team&&mode.targets?.has(E.key(target.q,target.r))):[];
      const dropWarning=mode.type==="move"&&/dash/i.test(mode.label||"")&&E.carriedObjective(state,unit)?'<div class="attack-range-note"><strong>ATTENTION · OBJECTIF LÂCHÉ</strong><small>Le Sprint laisse le drapeau porté sur la case de départ.</small></div>':"";
      const charKickAlert=mode.type==="char-kick"?`<div class="char-kick-alert"><strong>CHAR KICK</strong><span>DÉGÂTS 1</span><small>${draftKick?`Infligez les Dégâts pour confirmer le Sprint · TL${movementDraft?.cost??0}`:"Choisissez une UNITÉ ou GARNISON ennemie adjacente"}</small></div>`:"";
      const kickButtons=mode.type==="char-kick"?[
        ...kickUnitTargets.map(target=>`<button class="command-item char-kick-damage" data-char-kick-unit="${target.id}"><span>Infliger 1 Dégât</span><small>${target.name}</small></button>`),
        ...kickGarrisonTargets.map(target=>`<button class="command-item char-kick-damage" data-char-kick-garrison="${target.id}"><span>Infliger 1 Dégât</span><small>Garnison ${teamMeta(target.team).short}</small></button>`)
      ].join(""):"";
      const pushAlert=mode.type==="push-direction"?`<div class="char-kick-alert push-direction-alert"><strong>POUSSER</strong><span>JUSQU’À ${mode.remaining} CASE(S)</span><small>Choisissez une case rouge, une case plus loin de l’origine à chaque fois · ou arrêtez-vous à tout moment</small></div>`:"";
      const pullAlert=mode.type==="pull-target"?`<div class="char-kick-alert push-direction-alert"><strong>ATTIRER</strong><span>JUSQU’À 1 CASE</span><small>Choisissez une case rouge plus proche du tireur · ou Attirer 0 pour ne pas bouger</small></div>`:"";
      const attackAlert=mode.type==="attack"?`<div class="attack-range-note"><strong>PORTÉE ${mode.weapon.range} · ${mode.targets.size} CIBLE${mode.targets.size===1?"":"S"} VALIDE${mode.targets.size===1?"":"S"}</strong><small>Rouge sombre : portée d’attaque · Rouge vif : cible valide${mode.losBlockedTargets?.size?" · Pointillés : LdV bloquée":""}</small>${mode.losWarningKey?'<span class="attack-los-note" role="status">${UI_ICON_INLINE("warn")} LDV BLOQUÉE — Impossible d’attaquer cette cible.</span>':""}</div>`:"";
      const aoeConfirm=mode.type==="aoe-confirm";
      const backText=draftKick?"‹ Retour · changer le point de Sprint":aoeConfirm?"‹ Retour · changer de direction":"‹ Retour";
      const backSub=draftKick?"RECHOISIR LA CASE DE SPRINT":aoeConfirm?"RECHOISIR LA DIRECTION":"ANNULER";
      const cancelButton=mode.required?"":`<button class="command-item" id="cancel-mode"><span>${backText}</span><small>${backSub}</small></button>`;
      const stopPushButton=mode.type==="push-direction"&&mode.canStop?`<button class="command-item" id="stop-push"><span>Arrêter la poussée</span><small>Confirmer la distance actuelle</small></button>`:"";
      const stopPullButton=mode.type==="pull-target"&&mode.canStop?`<button class="command-item" id="stop-pull"><span>Attirer 0</span><small>Pas de déplacement · l’attaque continue</small></button>`:"";
      const twinDirectionButtons=mode.type==="aoe-direction"?(mode.directionChoices||[]).map(choice=>`<button class="command-item" data-aoe-rotation="${choice.rotation}"><span>Ligne de tir ${choice.rotation+1}</span><small>${choice.legal?`${choice.targets.length} CIBLE${choice.targets.length===1?"":"S"}`:"APERÇU"}</small></button>`).join(""):"";
      menu.innerHTML=`<div class="command-caption"><span>${mode.type==="ex-hex"?mode.hint:({move:"DÉPLACEMENT",attack:"ATTAQUE","push-direction":"POUSSÉE","pull-target":"ATTIRER","aoe-confirm":"ZONE","aoe-direction":"DIRECTION","char-kick":"CHAR KICK","select-objective":"OBJECTIF","select-unit":"UNITÉ","select-garrison":"GARNISON"})[mode.type]||mode.type.toUpperCase()}</span><span>${draftKick?"DÉCISION DE SPRINT":"SÉLECTION"}</span></div>${dropWarning}${charKickAlert}${pushAlert}${pullAlert}${attackAlert}<div class="command-list">${kickButtons}${twinDirectionButtons}${uniCanPlanBlitz(unit,mode)?'<button class="command-item" id="uni-plan-route"><span>Choisir le trajet</span><small>FACULTATIF · BLITZING SLASH</small></button>':""}${mode.type==="move"&&mode.allowStay?`<button class="command-item" id="stay-in-place"><span>Rester sur place</span><small>0 CASE</small></button>`:""}${stopPushButton}${stopPullButton}${cancelButton}</div>`;
      menu.querySelectorAll("[data-char-kick-unit]").forEach(button=>button.addEventListener("click",()=>{
        const target=state.units.find(candidate=>candidate.id===button.dataset.charKickUnit);
        const continuation=mode?.callback||null;
        if(target)resolveCharKickTarget(unit,target,continuation);
      }));
      menu.querySelectorAll("[data-char-kick-garrison]").forEach(button=>button.addEventListener("click",()=>{
        const target=state.garrisons.find(candidate=>candidate.id===button.dataset.charKickGarrison);
        const continuation=mode?.callback||null;
        if(target)resolveCharKickGarrisonTarget(unit,target,continuation);
      }));
      menu.querySelectorAll("[data-aoe-rotation]").forEach(button=>button.addEventListener("click",()=>previewTwinBusterDirection(Number(button.dataset.aoeRotation))));
      menu.querySelector("#uni-plan-route")?.addEventListener("click",()=>uniRouteMode(unit,mode));
      menu.querySelector("#stay-in-place")?.addEventListener("click",()=>completeMove(unit.q,unit.r));
      menu.querySelector("#stop-push")?.addEventListener("click",()=>mode?.stopCallback?.());
      menu.querySelector("#stop-pull")?.addEventListener("click",()=>mode?.stopCallback?.());
      menu.querySelector("#cancel-mode")?.addEventListener("click",()=>{const back=mode.returnMenu||"main";const onCancel=mode.onCancel;mode=null;menuOpen=true;menuView=back;if(onCancel)onCancel();renderAll();});
      positionCommandMenu(unit);
      return;
    }
    const a=state.activation;
    const deploying=leavingBase(unit);
    const annihilateUnavailable=unit.id==="barbatos-lupus-rex"&&unit.command?.id==="annihilate"&&(!unit.attackedWithTailBlade||!unit.weapons?.some(weapon=>weapon.id==="rex-claws"&&E.legalWeaponTargets(state,unit,weapon).length));
    const moveDistance=D.rules.advance.distance+unit.upgrades.speed+(unit.movementBonus||0);
    const dashDistance=D.rules.dash.distance+dashBonus(unit);
    const item=(label,sub,action,disabled=false,cls="")=>`<button class="command-item ${cls}" data-menu-action="${action}" ${disabled?"disabled":""}><span>${label}</span><small>${sub}</small></button>`;
    const adjustingMove=movementDraft?.unitId===unit.id&&movementDraft.movementType==="advance";
    const adjustingDash=movementDraft?.unitId===unit.id&&movementDraft.movementType==="dash";
    if(adjustingDash&&movementDraft?.placed){
      const freeNote=movementDraft.cost===0?" · GRATUIT TL0":"";
      const dashFollowUp=unit.id==="red-gundam"?"Shuji Kick sera vérifié après confirmation":(["chars-zaku","red-comet-zaku"].includes(unit.id)?"Char Kick sera vérifié après confirmation":"Les capacités post-Sprint se résolvent normalement");
      menu.innerHTML=`<div class="command-caption"><span>APERÇU DU SPRINT</span><span>${unit.weaponBadge||unit.model}</span></div><div class="dash-preview-note"><strong>Prêt à confirmer la position du Sprint</strong><small>Confirmez pour terminer le Sprint${freeNote} ou changez de position pour chercher une nouvelle cible · ${E.carriedObjective(state,unit)?"ATTENTION : OBJECTIF LÂCHÉ AU DÉPART · ":""}${dashFollowUp}</small></div><div class="command-list">${item("Confirmer le Sprint",`TL${movementDraft.cost}${freeNote}`,"confirm-dash",false,"confirm-move")} ${item("Changer de position","RECHOISIR UNE CASE","adjust-dash")} ${item("Annuler le Sprint","RETOUR AU DÉPART","cancel-dash",false,"danger")}</div>`;
      menu.querySelectorAll("[data-menu-action]").forEach(btn=>btn.addEventListener("click",()=>{
        const action=btn.dataset.menuAction;
        if(action==="confirm-dash"){
          const afterEffects=movementDraft?.afterEffects;const skipCharKick=!!movementDraft?.charDash;
          menuOpen=false;commitMovementDraft(()=>{if(afterEffects)afterEffects();else menuOpen=true;renderAll();},{skipCharKick});return;
        }
        if(action==="adjust-dash"){openMovementDraft(unit);return;}
        if(action==="cancel-dash"){cancelMovementDraft();return;}
      }));
      positionCommandMenu(unit);
      return;
    }
    const moveAvailable=adjustingMove||unit.statuses.slow||(unit.carrier?E.carrierMoves(state,unit,moveDistance).size>0:E.reachable(state,unit,moveDistance).size>0);
    const dashAvailable=adjustingDash||(unit.carrier?E.carrierMoves(state,unit,dashDistance).size>0:E.reachable(state,unit,["chars-zaku","red-comet-zaku"].includes(unit.id)?D.rules.dash.distance+1:dashDistance).size>0);
    const main=([
      item(adjustingMove?"Ajuster l’Avancée":deploying?"Déploiement":"Avancée",adjustingMove?"Rechoisir dans la même zone":unit.statuses.slow?"RETIRER RALENTI":!moveAvailable?"AUCUNE CASE LÉGALE":`${moveDistance} CASES`,"advance",(a.advanced&&!adjustingMove)||!moveAvailable),
      canUndoAdvance(unit)?item(`${UI_ICON_INLINE("undo")} Annuler le déplacement`,"AVANCÉE UNIQUEMENT · RETOUR AU DÉPART","undo-move",false,"undo-move"):"",
      item("Attaque","ARME","attack-menu",a.actionUsed),
      item(adjustingDash?"Ajuster le Sprint":"Sprint",adjustingDash?"Rechoisir dans la même zone":!dashAvailable?"AUCUNE CASE LÉGALE":`${dashDistance} CASES · TL${D.rules.dash.timeline}${E.carriedObjective(state,unit)?" · LÂCHE OBJ":""}`,"dash",(a.actionUsed&&!adjustingDash)||!dashAvailable),
      E.carriedObjective(state,unit)?item("Lâcher l’Objectif","GRATUIT · LÂCHER ICI","drop-objective"):E.supplyScenario(state)&&state.objectives.some(o=>!o.carrierId&&o.q===unit.q&&o.r===unit.r)?item("Ramasser l’Objectif","GRATUIT · RAMASSER ICI","pickup-objective"):"",
      unit.fusionCharges>0?item("Fusion Charges",a.fusionUsed?"DÉJÀ POSÉES CE TOUR":`POSER · ${unit.fusionCharges} EN RÉSERVE · PORTÉE 3`,"fusion-charge",!!a.fusionUsed||!E.fusionChargeDestinations(state,unit).length):"",
      item("Recharger","+1 ÉNERGIE · TL2","energize",a.actionUsed),
      item("Secourir","GARNISON · TL2","rescue",a.actionUsed||!hasOwnGarrisonInRange(unit)),
      E.evacRescueTargets(state,unit).length?item("Secourir une capsule","WHITE BASE · +5 PV · TL2","evac-rescue",a.actionUsed):"",
      amuroAvailable(unit)?item("Guidage d’Amuro","CAPSULE · 3 CASES","amuro"):"",
      unit.command?item(unit.command.name,attackPrepCommandExpired(unit,unit.command)?"PLUS D’ATTAQUE":commandEnergyLabel(unit,unit.command),"ability",!canUseCommandAbilityFromMenu(unit,unit.command)||annihilateUnavailable):"",
      unit.command2?item(unit.command2.name,attackPrepCommandExpired(unit,unit.command2)?"PLUS D’ATTAQUE":commandEnergyLabel(unit,unit.command2),"ability2",!canUseCommandAbilityFromMenu(unit,unit.command2)):"",
      item("Tactique",`${state.hands[unit.team].filter(id=>!isUsed(id,unit.team)).length} CARTES`,"tactics"),
      item("Carte d’Unité","INFO","info"),
      item("Attendre",deploying?"QUITTEZ D’ABORD LA BASE":a.actionUsed?"FIN":"ACTION PRINCIPALE REQUISE","end",!a.actionUsed||deploying,"danger")
    ]).join("");
    const weapons=unit.weapons.map((weapon,index)=>item(weapon.name,`P${weapon.range}${weapon.ignoreLos?" · IGNORE LA LDV":""} · F${weapon.strength} · TL${weapon.timeline}`,`weapon-${index}`,a.actionUsed)).join("")+item("‹ Retour","COMMANDEMENT","back");
    const energizeMenu=item("Confirmer la recharge","+1 ÉNERGIE · TL2","confirm-energize")+item("‹ Retour","COMMANDEMENT","back");
    const menuLabel=menuView==="weapons"?"ARME":menuView==="energize"?"RECHARGE":"COMMANDEMENT";
    const menuItems=menuView==="weapons"?weapons:menuView==="energize"?energizeMenu:main;
    const warning=menuView==="weapons"&&weaponMenuWarning?`<div class="dash-preview-note menu-warning"><strong>${esc(weaponMenuWarning)}</strong></div>`:"";
    weaponMenuWarning="";
    menu.innerHTML=`<div class="command-caption"><span>${menuLabel}</span><span>${unit.weaponBadge||unit.model}</span></div>${warning}<div class="command-list">${menuItems}</div>`;
    menu.querySelectorAll("[data-menu-action]").forEach(btn=>btn.addEventListener("click",()=>{
      if(isAiTeam(unit.team))return;
      const action=btn.dataset.menuAction;
      if(action==="undo-move"){undoAdvanceMove();return;}
      if(action==="attack-menu"){menuView="weapons";renderActions();return;}
      if(action==="energize"){menuView="energize";renderActions();return;}
      if(action==="confirm-energize"){menuOpen=false;menuView="main";handleAction("energize");return;}
      if(action==="back"){menuView="main";renderActions();return;}
      if(action.startsWith("weapon-")){
        const weapon=unit.weapons[Number(action.split("-")[1])];
        menuOpen=false;
        // Aucune cible : le menu des armes reste ouvert et dit pourquoi, au lieu de se refermer sans rien montrer.
        const start=()=>{if(!beginAttack(weapon)&&!mode&&unit.id===state.activeUnitId){weaponMenuWarning=state.log[0]||`${weapon.name} : aucune cible`;menuOpen=true;menuView="weapons";renderActions();}};
        if(movementDraft)commitMovementDraft(start);else start();
        return;
      }
      if(action==="info"){showUnitCard(unit);return;}
      if(action==="tactics"){menuOpen=false;renderActions();$("#tactics-panel")?.scrollIntoView({behavior:"smooth",block:"nearest"});return;}
      if(action==="end"){endActivation();return;}
      menuOpen=false;menuView="main";handleAction(action);
    }));
    positionCommandMenu(unit);
  }

  // Placement du menu de commandement.
  // - Pendant un choix de case (déplacement, cible…), il s'écarte : barre en bas de l'écran sur téléphone, sinon
  //   rangé au bord de l'écran, du côté qui cache le moins de cases proposées.
  // - Menu principal : à côté de l'Unité, à l'emplacement (droite, gauche, dessus, dessous…) qui cache le moins de
  //   cases utiles (l'Unité elle-même, les Unités, Garnisons et Objectifs proches, les cases voisines).
  function commandMenuHotspots(unit,svg){
    const ctm=svg.getScreenCTM();if(!ctm)return [];
    const scale=Math.hypot(ctm.a,ctm.b)||1,radius=27*scale;
    const p=svg.createSVGPoint();
    const at=(q,r,weight)=>{const b=boardPoint(q,r);p.x=b.x;p.y=b.y;const s=p.matrixTransform(ctm);return {x:s.x-radius,y:s.y-radius,w:radius*2,h:radius*2,weight};};
    const spots=[];
    if(mode){
      const keys=new Set();
      for(const set of [mode.targets,mode.previewTargets,mode.blockedTargets])for(const key of set?.keys?.()||[])keys.add(key);
      for(const h of [...(mode.path||[]),...(mode.affected||[])])keys.add(E.key(h.q,h.r));
      for(const key of keys){if(typeof key!=="string")continue;const [q,r]=E.fromKey(key);if(Number.isFinite(q)&&Number.isFinite(r))spots.push(at(q,r,3));}
      if(unit.zone==="board")spots.push(at(unit.q,unit.r,3));
      return spots;
    }
    if(unit.zone!=="board")return spots;
    spots.push(at(unit.q,unit.r,6));
    const near=(item,max)=>item&&Number.isFinite(item.q)&&E.distance(unit,item)<=max;
    for(const other of state.units)if(other!==unit&&other.zone==="board"&&near(other,4))spots.push(at(other.q,other.r,2));
    for(const item of [...(state.garrisons||[]),...(state.objectives||[])])if(near(item,4))spots.push(at(item.q,item.r,1.5));
    for(const [q,r] of E.neighbors(unit.q,unit.r))spots.push(at(q,r,.6));
    return spots;
  }
  function positionCommandMenu(unit) {
    requestAnimationFrame(()=>{
      const svg=$("#board"), menu=$("#command-menu"); if(!svg||!menu.innerHTML)return;
      const phone=window.innerWidth<=680;
      menu.classList.toggle("menu-docked",!!mode);
      menu.classList.toggle("menu-docked-bottom",!!mode&&phone);
      if(mode&&phone){menu.style.left="";menu.style.top="";return;}
      const p=svg.createSVGPoint();const at=boardPoint(unit.q,unit.r);p.x=at.x;p.y=at.y;
      const screen=unit.zone==="board"?p.matrixTransform(svg.getScreenCTM()):{x:window.innerWidth/2,y:window.innerHeight/2};
      const w=menu.offsetWidth||190,h=menu.offsetHeight||200,W=window.innerWidth,H=window.innerHeight,gap=30;
      const clampBox=(left,top)=>({left:Math.min(W-w-8,Math.max(8,left)),top:Math.min(H-h-8,Math.max(8,top))});
      const candidates=mode
        ?[clampBox(8,screen.y-h/2),clampBox(W-w-8,screen.y-h/2),clampBox(8,8),clampBox(W-w-8,8),clampBox(8,H-h-8),clampBox(W-w-8,H-h-8)]
        :[clampBox(menuPlacement==="right"?screen.x+gap:screen.x-w-gap,screen.y),clampBox(menuPlacement==="right"?screen.x-w-gap:screen.x+gap,screen.y),
          clampBox(screen.x+gap,screen.y-h),clampBox(screen.x-w-gap,screen.y-h),clampBox(screen.x-w/2,screen.y+gap+10),clampBox(screen.x-w/2,screen.y-h-gap-10),
          clampBox(screen.x+gap*3,screen.y-h/2),clampBox(screen.x-w-gap*3,screen.y-h/2)];
      const spots=commandMenuHotspots(unit,svg);
      const overlap=(a,b)=>Math.max(0,Math.min(a.left+w,b.x+b.w)-Math.max(a.left,b.x))*Math.max(0,Math.min(a.top+h,b.y+b.h)-Math.max(a.top,b.y));
      // Coût : cases cachées (pondérées), puis distance à l'Unité ; à égalité, l'ordre de la liste (placement habituel d'abord).
      const cost=c=>spots.reduce((sum,s)=>sum+s.weight*overlap(c,s)/(s.w*s.h),0)+Math.hypot(c.left+w/2-screen.x,c.top+h/2-screen.y)/(mode?4000:900);
      let best=candidates[0],bestCost=cost(best);
      for(const c of candidates.slice(1)){const value=cost(c);if(value<bestCost-1e-6){best=c;bestCost=value;}}
      menu.style.left=`${best.left}px`;menu.style.top=`${best.top}px`;
    });
  }

  function attackResolutionBusy() {
    return !!(attackTargetingBusy || pendingAttack || diceAnimationTimer || diceRollInterval || $("#dice-roll-overlay")?.classList.contains("show"));
  }

  function renderHand() {
    const unit=activeUnit(); if (!unit) return;
    const handTeam=matchMode==="ai"||matchMode==="online"?humanTeam:unit.team;
    if(!handTeam)return;
    const deckSize=E.tacticDeckSize(factionForSide(handTeam));
    $("#hand-title").textContent=`${teamName(handTeam)} · ${matchMode==="ai"||matchMode==="online"?"VOTRE ":""}MAIN ${state.hands[handTeam].length} / ${deckSize}`;
    const hand=state.hands[handTeam].map(id=>getTactic(id,handTeam));
    $("#tactic-hand").innerHTML=hand.map(card=>{
      const used=isUsed(card.id,handTeam);
      const humanCommandTurn=unit.team===handTeam&&!isAiTeam(unit.team);
      const legal=!used && humanCommandTurn && !tacticPlayIssue(card,unit,handTeam);
      const stateLabel=used?"UTILISÉE · VOIR":legal?"VOIR · CONFIRMER":card.timing==="RESPONSE"?"VOIR · RÉACTION":"VOIR · INDISPONIBLE";
      return `<button class="tactic-card ${used?"used":legal?"legal":""}" data-card="${card.id}" aria-label="${card.name}"><img src="${card.card}" alt="Carte réelle ${card.name}"><span class="card-state">${stateLabel}</span></button>`;
    }).join("");
    $("#tactic-hand").querySelectorAll("[data-card]").forEach(card=>card.addEventListener("click",()=>handleTactic(card.dataset.card)));
  }

  function renderLog() {
    const log=$("#battle-log");
    log.replaceChildren(...state.log.map(item=>{const li=document.createElement("li");li.textContent=String(item);return li;}));
    $("#dice-tray").innerHTML=lastDice?lastDice.dice.map((die,i)=>{
      const sharedClass=lastDice.aoeDisplay?.dice?.[i]?.visualClass||(lastDice.results?.[i]==="critical"?"critical":"");
      const outcomeClass=lastDice.sharedThreshold?sharedClass:lastDice.results[i];
      return `<span class="die ${outcomeClass||""}">${die}</span>`;
    }).join("")+(lastDice.sharedThreshold?(lastDice.aoeDisplay?.targets||[]).filter(t=>t.coraxAccuracy).map(t=>`<span class="chip rws-corax-dice">${escapeFxText(t.name)} · CORAX +${t.coraxAccuracy} PRÉC</span>`).join(""):lastDice.coraxAccuracy?`<span class="chip rws-corax-dice">Hold In Position · Précision +${lastDice.coraxAccuracy}</span>`:""):"<span class=\"chip\">Aucun jet d’attaque pour l’instant</span>";
  }

  function sharedAoeDiceDisplay(attacker,weapon,dice,targets) {
    const entries=(targets||[]).filter(Boolean).map((target,index)=>{
      const surrogate=target.weapons?target:{...target,upgrades:{shield:0,speed:0,strength:0},statuses:{slow:false,fracture:false,disarm:false}};
      const result=E.attackResultFromDice(state,attacker,surrogate,weapon,dice,{criticalEffectsDisabled:false});
      return {index:index+1,target,result,name:target.name||`Garnison ${index+1}`};
    });
    const diceMeta=dice.map((die,dieIndex)=>{
      const groups={critical:[],hit:[],miss:[]};
      entries.forEach(entry=>groups[entry.result.results[dieIndex]]?.push(entry.index));
      const parts=[];
      if(groups.critical.length)parts.push(`CRIT ${groups.critical.join(",")}`);
      if(groups.hit.length)parts.push(`TOUCHE ${groups.hit.join(",")}`);
      if(groups.miss.length)parts.push(`RATÉ ${groups.miss.join(",")}`);
      const visualClass=groups.critical.length?"critical":groups.hit.length&&groups.miss.length?"split":groups.hit.length?"hit":"miss";
      return {die,visualClass,label:parts.join(" · ")||"—",groups};
    });
    return {targets:entries.map(entry=>({index:entry.index,name:entry.name,hits:entry.result.hits,criticals:entry.result.criticals,coraxAccuracy:entry.result.coraxAccuracy||0})),dice:diceMeta};
  }

  function diceTargetLegendHtml(display) {
    if(!display?.targets?.length)return "";
    return `<div class="dice-target-legend" aria-label="Numéros des cibles de la zone">${display.targets.map(target=>`<span><b>${target.index}</b>${escapeFxText(target.name)}${target.coraxAccuracy?` <small class="rws-corax-dice">CORAX +${target.coraxAccuracy} PRÉC</small>`:""}</span>`).join("")}</div>`;
  }

  function diceItemHtml(die,index) {
    return `<div class="dice-result-item" data-dice-item="${index}"><div class="rolling-d10" data-index="${index}" data-final="${die}"><span class="dice-face">?</span></div><small class="dice-outcome">JET</small></div>`;
  }

  function revealDiceNode(node,result,index,sharedThreshold,display) {
    const item=node.closest(".dice-result-item");
    const outcome=item?.querySelector(".dice-outcome");
    node.querySelector(".dice-face").textContent=String(result.dice[index]);
    const meta=display?.dice?.[index];
    if(sharedThreshold&&meta){
      node.classList.add("revealed",meta.visualClass);
      item?.classList.add(meta.visualClass);
      if(outcome)outcome.textContent=meta.label;
      node.setAttribute("aria-label",`Dé ${index+1} : ${result.dice[index]} — ${meta.label}`);
      return;
    }
    const classification=result.results[index];
    node.classList.add("revealed",classification);
    item?.classList.add(classification);
    if(outcome)outcome.textContent=classification==="critical"?"CRIT":classification==="hit"?"TOUCHE":classification==="miss"?"RATÉ":classification.toUpperCase();
    node.setAttribute("aria-label",`Dé ${index+1} : ${result.dice[index]} ${classification==="critical"?"critique":classification==="hit"?"touche":classification==="miss"?"raté":classification}`);
  }

  function showDiceRoll(result, label, onComplete=()=>{}, options={}) {
    const sharedThreshold=!!(options.sharedThreshold||result?.sharedThreshold);
    const display=options.aoeDisplay||result?.aoeDisplay||null;
    const manualClose=!!options.manualClose;
    let overlay=$("#dice-roll-overlay");
    if(!overlay){
      overlay=document.createElement("div");
      overlay.id="dice-roll-overlay";
      overlay.className="dice-roll-overlay";
      overlay.setAttribute("role","dialog");
      overlay.setAttribute("aria-modal","true");
      overlay.setAttribute("aria-label","Résultats des dés d’attaque");
      document.body.appendChild(overlay);
    }
    if(diceAnimationTimer)clearTimeout(diceAnimationTimer);
    if(diceRollInterval)clearInterval(diceRollInterval);
    document.body.classList.remove("dice-kept");
    const dice=result.dice.map((die,index)=>diceItemHtml(die,index)).join("");
    overlay.innerHTML=`<div class="dice-roll-card"><button type="button" class="dice-roll-close" aria-label="Fermer les résultats des dés" title="Fermer" disabled>×</button><span class="eyebrow">D10 // ${escapeFxText(label)}</span><h2 class="dice-roll-title">JET EN COURS…</h2><div class="animated-dice-grid">${dice}</div>${diceTargetLegendHtml(display)}${!sharedThreshold&&result.coraxAccuracy?`<div class="rws-dice-note">Hold In Position · Précision +${result.coraxAccuracy} (Corax)</div>`:""}<div class="dice-roll-summary" aria-live="polite">JET EN COURS</div><div class="dice-roll-actions"><button type="button" class="primary-btn dice-roll-ok" ${manualClose?"":"hidden"} disabled>OK</button></div></div>`;
    overlay.classList.add("show");
    overlay.tabIndex=-1;
    lockResolutionModal(overlay,".dice-roll-close:not(:disabled),.dice-roll-ok:not(:disabled)");
    overlay.focus({preventScroll:true});
    const nodes=[...overlay.querySelectorAll(".rolling-d10")];
    const closeButton=overlay.querySelector(".dice-roll-close");
    const okButton=overlay.querySelector(".dice-roll-ok");
    const reduced=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const rollTime=reduced?80:850;
    const holdTime=(reduced?220:700)+(options.aiRoll?1000:0);
    const epoch=gameEpoch;
    let completed=false;
    const finish=()=>{
      // Dés laissés affichés (Vulcan Guns en attente de leurs dés bonus) : le × les ferme vraiment ;
      // le jet suivant les rouvrira (appendDiceRoll repart alors d'un affichage complet).
      if(completed){if(options.keepOpen&&overlay.classList.contains("show")){releaseResolutionModalLock(overlay);overlay.classList.remove("show");document.body.classList.remove("dice-kept");}return;}
      completed=true;
      if(diceAnimationTimer){clearTimeout(diceAnimationTimer);diceAnimationTimer=null;}
      if(diceRollInterval){clearInterval(diceRollInterval);diceRollInterval=null;}
      releaseResolutionModalLock(overlay);
      overlay.classList.remove("show");
      onComplete();
    };
    closeButton?.addEventListener("click",finish);
    okButton?.addEventListener("click",finish);
    diceRollInterval=setInterval(()=>nodes.forEach(node=>{node.querySelector(".dice-face").textContent=String(Math.floor(visualRandom()*10)+1);}),reduced?80:65);
    diceAnimationTimer=setTimeout(()=>{
      if(epoch!==gameEpoch){if(diceRollInterval)clearInterval(diceRollInterval);diceRollInterval=null;return;}
      clearInterval(diceRollInterval);
      diceRollInterval=null;
      nodes.forEach((node,index)=>revealDiceNode(node,result,index,sharedThreshold,display));
      closeButton.disabled=false;
      if(manualClose&&okButton){okButton.hidden=false;okButton.disabled=false;}
      overlay.querySelector(".dice-roll-title").textContent=sharedThreshold?"JET D’ATTAQUE PARTAGÉ":result.criticals?"CRITIQUE !":"JET D’ATTAQUE";
      overlay.querySelector(".dice-roll-summary").textContent=sharedThreshold?`${result.criticals} CRITIQUE(S) · RÉSULTATS PAR CIBLE`:`${result.hits} TOUCHE(S) · ${result.criticals} CRITIQUE(S)`;
      if(manualClose&&!options.keepOpen){
        diceAnimationTimer=null;
        (okButton||closeButton).focus({preventScroll:true});
        return;
      }
      diceAnimationTimer=setTimeout(()=>{
        if(epoch!==gameEpoch||completed)return;
        completed=true;
        if(!options.keepOpen){releaseResolutionModalLock(overlay);overlay.classList.remove("show");}
        // Les dés restent affichés pendant la suite de l'attaque : une fenêtre ouverte entre-temps (Réaction,
        // carte révélée par l'IA, choix de relance…) doit passer au-dessus, sinon personne ne peut la fermer.
        else document.body.classList.add("dice-kept");
        diceAnimationTimer=null;
        onComplete();
      },holdTime);
    },rollTime);
  }

  function appendDiceRoll(result,startIndex,label,onComplete=()=>{},options={}) {
    const overlay=$("#dice-roll-overlay");
    const grid=overlay?.querySelector(".animated-dice-grid");
    const existing=grid?[...grid.querySelectorAll(".rolling-d10")]:[];
    if(!overlay?.classList.contains("show")||!grid||existing.length!==startIndex){
      showDiceRoll(result,label,onComplete,{manualClose:!!options.manualClose,aiRoll:!!options.aiRoll});
      return;
    }
    if(diceAnimationTimer)clearTimeout(diceAnimationTimer);
    if(diceRollInterval)clearInterval(diceRollInterval);
    document.body.classList.remove("dice-kept");
    const extra=result.dice.slice(startIndex);
    if(!extra.length){releaseResolutionModalLock(overlay);overlay.classList.remove("show");onComplete();return;}
    extra.forEach((die,offset)=>{
      const index=startIndex+offset;
      grid.insertAdjacentHTML("beforeend",diceItemHtml(die,index));
    });
    const newNodes=[...grid.querySelectorAll(".rolling-d10")].slice(startIndex);
    const priorResults=result.results.slice(0,startIndex);
    const priorHits=priorResults.filter(outcome=>outcome==="hit").length;
    const priorCriticals=priorResults.filter(outcome=>outcome==="critical").length;
    overlay.querySelector(".eyebrow").textContent=`D10 // ${label}`;
    overlay.querySelector(".dice-roll-title").textContent=`CRITIQUE · +${extra.length} DÉS`;
    overlay.querySelector(".dice-roll-summary").textContent=`${priorHits} TOUCHE(S) · ${priorCriticals} CRITIQUE(S) · +${extra.length} DÉS`;
    const oldClose=overlay.querySelector(".dice-roll-close");
    const oldOk=overlay.querySelector(".dice-roll-ok");
    if(oldClose)oldClose.disabled=true;
    if(oldOk){oldOk.disabled=true;if(options.manualClose)oldOk.hidden=false;}
    const reduced=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const rollTime=reduced?80:850;
    const holdTime=(reduced?220:700)+(options.aiRoll?1000:0);
    const epoch=gameEpoch;
    let completed=false;
    const finish=()=>{
      if(completed)return;
      completed=true;
      if(diceAnimationTimer){clearTimeout(diceAnimationTimer);diceAnimationTimer=null;}
      if(diceRollInterval){clearInterval(diceRollInterval);diceRollInterval=null;}
      releaseResolutionModalLock(overlay);
      overlay.classList.remove("show");
      onComplete();
    };
    const replacement=oldClose?.cloneNode(true);
    if(oldClose&&replacement){oldClose.replaceWith(replacement);replacement.addEventListener("click",finish);}
    const okReplacement=oldOk?.cloneNode(true);
    if(oldOk&&okReplacement){oldOk.replaceWith(okReplacement);okReplacement.addEventListener("click",finish);}
    diceRollInterval=setInterval(()=>newNodes.forEach(node=>{node.querySelector(".dice-face").textContent=String(Math.floor(visualRandom()*10)+1);}),reduced?80:65);
    diceAnimationTimer=setTimeout(()=>{
      if(epoch!==gameEpoch){if(diceRollInterval)clearInterval(diceRollInterval);diceRollInterval=null;return;}
      clearInterval(diceRollInterval);
      diceRollInterval=null;
      newNodes.forEach(node=>{const index=Number(node.dataset.index);revealDiceNode(node,result,index,false,null);});
      const closeButton=overlay.querySelector(".dice-roll-close");
      const okButton=overlay.querySelector(".dice-roll-ok");
      if(closeButton)closeButton.disabled=false;
      if(options.manualClose&&okButton){okButton.hidden=false;okButton.disabled=false;}
      overlay.querySelector(".dice-roll-title").textContent=result.criticals?"CRITIQUE ! · DÉS SUPPLÉMENTAIRES":"JET D’ATTAQUE · DÉS SUPPLÉMENTAIRES";
      overlay.querySelector(".dice-roll-summary").textContent=`${result.hits} TOUCHE(S) · ${result.criticals} CRITIQUE(S)`;
      if(options.manualClose){
        diceAnimationTimer=null;
        (okButton||closeButton)?.focus({preventScroll:true});
        return;
      }
      diceAnimationTimer=setTimeout(()=>{
        if(epoch!==gameEpoch||completed)return;
        completed=true;releaseResolutionModalLock(overlay);overlay.classList.remove("show");diceAnimationTimer=null;onComplete();
      },holdTime);
    },rollTime);
  }

  function keepVulcanDiceOpen(weapon,result){
    return weapon?.id==="hero-vulcan"&&weapon.critical==="extraDice2"&&!result?.disarmedPending&&criticalEffectsActive(result)&&!result.extraDiceResolved;
  }

  function showAttackDiceRoll(result,weapon,label,onComplete=()=>{},attacker=null){
    const keepOpen=keepVulcanDiceOpen(weapon,result);
    const ownerTeam=attacker?.team||result?.displayOwnerTeam||activeUnit()?.team||null;lastDiceOwner=ownerTeam;
    showDiceRoll(result,label,onComplete,{keepOpen,manualClose:!!ownerTeam&&!isAiTeam(ownerTeam)&&!keepOpen,aiRoll:!!ownerTeam&&isAiTeam(ownerTeam)});
  }

  function offerAnotherTimeline(attacker,defender,weapon,result,onComplete=()=>{}) {
    const owner=attacker?.team;
    if(!owner||E.responsesBlocked(attacker,[defender],owner)||!factionHasTactic(owner,"another-timeline")||!inHand(owner,"another-timeline")||isUsed("another-timeline",owner)||state.activation.tacticUsed[owner]){onComplete();return;}
    const card=getTactic("another-timeline",owner);
    const reroll=()=>{
      useResponse(card);closeModal();
      const fresh=E.rerollAttackPool(state,attacker,defender,weapon,result);
      Object.keys(result).forEach(key=>delete result[key]);
      Object.assign(result,fresh);
      lastDice=result;
      if(pendingAttack)pendingAttack.result=result;
      addLog(`Another Timeline : ${attacker.name} relance tous les dés d’attaque et garde le nouveau résultat`);
      renderAll();showAttackDiceRoll(result,weapon,"ANOTHER TIMELINE",onComplete,attacker);
    };
    openResponse([card],()=>reroll(),onComplete,{attackRollDamage:result.damage,criticals:result.criticals,hits:result.hits,diceCount:result.dice.length});
  }

  function offerNewtypeReroll(attacker, defender, weapon, result, onComplete) {
    const choices=result.rerollEligible ? result.results.map((outcome,index)=>outcome==="miss"?index:-1).filter(index=>index>=0) : [];
    if(!choices.length){onComplete();return;}
    if(isAiTeam(attacker.team)){
      const index=choices.sort((a,b)=>result.dice[a]-result.dice[b])[0];
      const previous=result.dice[index];
      E.rerollAttackDie(state,attacker,defender,weapon,result,index);
      const rerollView={dice:[result.dice[index]],results:[result.results[index]],hits:result.results[index]==="hit"?1:0,criticals:result.results[index]==="critical"?1:0};
      lastDice=result;addLog(`IA · Newtype Instincts : relance le dé ${index+1} ${previous} → ${result.dice[index]}`);renderAll();
      showDiceRoll(rerollView,"NEWTYPE INSTINCTS",onComplete,{manualClose:!isAiTeam(attacker.team),aiRoll:isAiTeam(attacker.team)});
      return;
    }
    const modal=ensureModal();
    modal.innerHTML=`<div class="modal-card newtype-modal"><span class="eyebrow">PERMANENT // APRÈS LE JET D’ATTAQUE</span><h2>Newtype Instincts</h2><p>Relancez uniquement 1 dé Raté, ou gardez le résultat</p><div class="reroll-picker">${choices.map(index=>`<button data-reroll-index="${index}" aria-label="Relancer le dé ${index+1} (résultat ${result.dice[index]})"><span class="die ${result.results[index]}">${result.dice[index]}</span><small>Dé ${index+1} · RELANCER</small></button>`).join("")}</div><div class="modal-actions"><button class="action-btn" id="skip-newtype">Ne pas relancer <span>GARDER LE JET</span></button></div></div>`;
    modal.classList.add("show");lockResolutionModal(modal);
    modal.querySelectorAll("[data-reroll-index]").forEach(button=>button.addEventListener("click",()=>{
      const index=Number(button.dataset.rerollIndex);const previous=result.dice[index];
      E.rerollAttackDie(state,attacker,defender,weapon,result,index);
      const rerollView={dice:[result.dice[index]],results:[result.results[index]],hits:result.results[index]==="hit"?1:0,criticals:result.results[index]==="critical"?1:0};
      lastDice=result;addLog(`Newtype Instincts : Gundam relance le dé ${index+1} ${previous} → ${result.dice[index]}`);closeModal();renderAll();
      showDiceRoll(rerollView,"NEWTYPE INSTINCTS",onComplete,{manualClose:!isAiTeam(attacker.team),aiRoll:isAiTeam(attacker.team)});
    }));
    modal.querySelector("#skip-newtype").addEventListener("click",()=>{result.rerollEligible=false;closeModal();onComplete();});
  }

  function resolveDisarmReroll(attacker,defender,weapon,result,onComplete=()=>{}) {
    if(!result?.disarmedPending){onComplete();return;}
    const before=result.dice.slice();
    const sharedTargets=result.sharedThreshold?(attacker.lastAoeTargets||[]):[];
    if(sharedTargets.length)E.resolveSharedDisarmAttack(state,attacker,sharedTargets,weapon,result);
    else E.resolveDisarmAttack(state,attacker,defender,weapon,result);
    if(sharedTargets.length)result.aoeDisplay=sharedAoeDiceDisplay(attacker,weapon,result.dice,sharedTargets);
    lastDice=result;
    const changes=(result.disarmRerolled||[]).map(index=>`${before[index]}→${result.dice[index]}`);
    addLog(`${attacker.name} : Désarmement ${changes.length?`relance les Touches ${changes.join(", ")}`:"aucune Touche à relancer"} et annule l’effet Critique de cette attaque`);
    renderAll();
    if(changes.length)showDiceRoll(result,"DÉSARMEMENT",onComplete,{sharedThreshold:!!result.sharedThreshold,aoeDisplay:result.aoeDisplay,manualClose:!isAiTeam(attacker.team),aiRoll:isAiTeam(attacker.team)});
    else onComplete();
  }

  function handleAction(action) {
    if(attackTargetingBusy)return;
    const unit=activeUnit(); if (!unit || mode) return;
    if(movementDraft){
      if(action===movementDraft.movementType){openMovementDraft(unit);return;}
      commitMovementDraft(()=>handleAction(action));return;
    }
    if(action==="drop-objective"){clearAdvanceUndo(unit);if(E.dropObjective(state,unit))state.activation.droppedObjective=true;menuOpen=true;renderAll();return;}
    if(action==="fusion-charge"){useFusionCharges(unit);return;}
    if(action==="pickup-objective"){clearAdvanceUndo(unit);E.pickupObjective(state,unit);menuOpen=true;renderAll();return;}
    if(unit.carrier&&(action==="advance"||action==="dash")&&!unit.statuses.slow){beginCarrierMove(unit,action);return;}
    if (action==="advance") {
      if (unit.statuses.slow) {
        unit.statuses.slow=false; state.activation.advanced=true; payTimeline(unit,D.rules.advance.timeline);
        addLog(`${unit.name} utilise son Avancée pour retirer Ralenti, sans se déplacer (TL 0)`); renderAll(); return;
      }
      if(!isAiTeam(unit.team)){beginAdjustableAdvance(unit);return;}
      startMove(D.rules.advance.distance+unit.upgrades.speed+(unit.movementBonus||0),D.rules.advance.timeline,"Advance",moved=>afterUnitMove(unit,"advance",null,moved));
    } else if (action==="dash") {
      if(!isAiTeam(unit.team)){
        if(["chars-zaku","red-comet-zaku"].includes(unit.id))beginAdjustableCharDash(unit,D.rules.dash.timeline,"Dash",null,{primaryAction:true});
        else beginAdjustableDash(unit);
        return;
      }
      startMove(D.rules.dash.distance+dashBonus(unit),D.rules.dash.timeline,"Dash",moved=>afterUnitMove(unit,"dash",null,moved),{primaryAction:true});
    } else if (action==="energize") {
      clearAdvanceUndo(unit);
      state.activation.actionUsed=true; payTimeline(unit,2); unit.energy+=1;
      addLog(`${unit.name} se recharge : Énergie +1`); renderAll();
    } else if (action==="rescue") rescueGarrison(unit,1,true);
    else if (action==="evac-rescue") rescueEvac(unit);
    else if (action==="amuro") amuroGuide(unit);
    else if (action==="ability") useUnitAbility(unit,1);
    else if (action==="ability2") useUnitAbility(unit,2);
  }

  // --- Vaisseaux : Avancée et Sprint (livret p.42) --------------------------------------------------------
  // Le joueur choisit la case de la proue, puis, s'il y a plusieurs orientations possibles, la case du milieu.
  function carrierAllowance(unit,kind){return kind==="dash"?D.rules.dash.distance+dashBonus(unit):D.rules.advance.distance+(unit.upgrades?.speed||0)+(unit.movementBonus||0);}
  function beginCarrierMove(unit,kind,onDone=null){
    const moves=E.carrierMoves(state,unit,carrierAllowance(unit,kind));
    if(!moves.size){addLog(`${unit.name} : aucune position d’arrivée légale`);menuOpen=true;renderAll();onDone?.();return false;}
    clearAdvanceUndo(unit);
    if(isAiTeam(unit.team)){const best=aiCarrierMove(unit,moves);if(best)applyCarrierMove(unit,best,kind,onDone);else onDone?.();return !!best;}
    const fronts=new Set([...moves.values()].map(m=>E.key(m.cells[0].q,m.cells[0].r)));
    mode={type:"carrier-move",unitId:unit.id,kind,moves,targets:fronts,step:"front",returnMenu:"main",onDone,
      hint:`${kind==="dash"?"Sprint":"Avancée"} du vaisseau : choisissez la case de sa proue (case avant)`};
    menuOpen=true;renderAll();return true;
  }
  function carrierMoveClick(q,r){
    const unit=modeUnit();if(!unit||mode?.type!=="carrier-move")return;
    if(mode.step==="front"){
      const list=[...mode.moves.values()].filter(m=>m.cells[0].q===q&&m.cells[0].r===r);
      if(list.length===1){const {kind,onDone}=mode;mode=null;applyCarrierMove(unit,list[0],kind,onDone);return;}
      mode={...mode,step:"orient",choices:list,targets:new Set(list.map(m=>E.key(m.cells[1].q,m.cells[1].r))),
        hint:"Orientation : choisissez la case du milieu du vaisseau (l’arrière suit dans l’alignement)"};
      renderAll();return;
    }
    const pick=mode.choices.find(m=>m.cells[1].q===q&&m.cells[1].r===r);const {kind,onDone}=mode;mode=null;
    if(pick)applyCarrierMove(unit,pick,kind,onDone);else renderAll();
  }
  function applyCarrierMove(unit,move,kind,onDone=null){
    E.placeCarrier(unit,move.cells);
    if(kind==="dash"){state.activation.actionUsed=true;payTimeline(unit,D.rules.dash.timeline);}
    else{state.activation.advanced=true;payTimeline(unit,D.rules.advance.timeline);}
    addLog(`${unit.name} ${kind==="dash"?"sprinte":"avance"} de ${move.cost} case${move.cost>1?"s":""} (${move.lead==="back"?"poupe":"proue"} en tête)`);
    SFX.dash?.();menuOpen=true;menuView="main";
    const proceed=()=>{afterUnitMove(unit,kind,onDone,true);renderAll();};
    if(E.whiteBaseCanCrash(state,unit)){offerCarrierCrash(unit,proceed);return;}
    proceed();
  }
  // Operation Star One : en fin de déplacement près d'un Objectif de la forteresse, la Fédération peut échouer la
  // White Base volontairement (désactivée, aucun PV pour Zeon, capsules d'évacuation sur les 4 Objectifs).
  function offerCarrierCrash(unit,proceed){
    const crash=()=>{E.crashWhiteBase(state,unit);state.activation.actionUsed=true;state.activation.advanced=true;renderAll();proceed();};
    if(isAiTeam(unit.team)){addLog(`IA · ${unit.name} s’échoue sur la forteresse`);crash();return;}
    const modal=ensureModal();
    modal.innerHTML=`<div class="modal-card"><span class="eyebrow">OPERATION STAR ONE // WHITE BASE</span><h2>Échouer la White Base ?</h2><p>La White Base est sur un Objectif de la forteresse ou à côté. Échouée, elle est désactivée (son jeton quitte la Chronologie, Zeon ne marque pas ses 15 PV) et ses 4 capsules d’évacuation apparaissent sur les Objectifs 1 à 4 : chacune rapporte 5 PV une fois secourue.</p><div class="modal-actions"><button class="action-btn" id="crash-no">Non, rester opérationnelle</button><button class="primary-btn" id="crash-yes">Échouer la White Base</button></div></div>`;
    modal.classList.add("show");lockResolutionModal(modal,"#crash-no");
    modal.querySelector("#crash-yes").addEventListener("click",()=>{closeModal();crash();});
    modal.querySelector("#crash-no").addEventListener("click",()=>{closeModal();proceed();});
  }
  // IA : une position d'où le vaisseau a une cible, sinon la plus proche des ennemis et des Objectifs, sans s'exposer
  // inutilement au contact (les Unités ennemies au corps à corps l'entourent vite).
  function aiCarrierPositionScore(unit,cells){
    const saved={cells:unit.carrierCells,q:unit.q,r:unit.r};E.placeCarrier(unit,cells);
    let score=0;
    try{
      const targets=unit.weapons.flatMap(w=>E.legalWeaponTargets(state,unit,w));
      score+=targets.length?30+Math.max(...targets.map(t=>(t.weapons?20:6)+(t.vp||0)+(t.hp<=10?8:0))):0;
      const foes=E.livingEnemies(state,unit).filter(f=>!f.carrier);
      const near=foes.length?Math.min(...foes.map(f=>E.distance(f,unit))):6;
      score-=Math.abs(near-4)*3;
      score-=foes.filter(f=>E.distance(f,unit)<=1).length*6;
      const objectives=state.objectives.filter(o=>o.owner!==unit.team);
      if(objectives.length)score-=Math.min(...objectives.map(o=>E.distance(o,unit)))*1.5;
    }finally{unit.carrierCells=saved.cells;unit.q=saved.q;unit.r=saved.r;}
    return score;
  }
  function aiCarrierMove(unit,moves){
    const current=aiCarrierPositionScore(unit,unit.carrierCells);
    let best=null,bestScore=current+3;
    for(const m of moves.values()){const sc=aiCarrierPositionScore(unit,m.cells)-m.cost*.5;if(sc>bestScore){best=m;bestScore=sc;}}
    return best;
  }

  function startMove(allowance, cost, label, afterMove, options={}) {
    const unit=activeUnit();
    return startMoveFor(unit,allowance,cost,label,afterMove,options);
  }

  function beginAdjustableAdvance(unit) {
    const allowance=D.rules.advance.distance+(unit.upgrades.speed||0)+(unit.movementBonus||0);
    return beginAdjustableMovement(unit,allowance,D.rules.advance.timeline,"Advance","advance",false);
  }

  function beginAdjustableDash(unit) {
    const allowance=D.rules.dash.distance+dashBonus(unit);
    return beginAdjustableMovement(unit,allowance,D.rules.dash.timeline,"Dash","dash",true);
  }

  function beginAdjustableCharDash(unit,cost,label,onComplete=null,options={}) {
    const started=beginAdjustableMovement(unit,D.rules.dash.distance+1,cost,label,"dash",!!options.primaryAction);
    if(started&&movementDraft?.unitId===unit.id){
      movementDraft.charDash=true;
      movementDraft.afterEffects=onComplete;
      movementDraft.onCommit=options.onCommit||null;
      movementDraft.onCancel=options.onCancel||onComplete||null;
    }
    return started;
  }

  function resolveBlockedDeployment(unit,force=false) {
    if(!leavingBase(unit)&&!force)return false;
    unit.zone="reserve";unit.mustLeaveBase=false;unit.q=null;unit.r=null;
    unit.energy+=1;
    payTimeline(unit,2);
    state.resolvedThisTick.add(unit.id);
    state.lastActivatedTeam=unit.team;
    state.activeUnitId=null;
    state.justDeployedUnitId=null;
    mode=null;movementDraft=null;menuOpen=false;menuView="main";
    aiBusy=false;
    addLog(`${unit.name} n’a aucune case de déploiement légale : Recharge +1, Chronologie +2 et retour en Réserve`);
    renderAll();scheduleStartActivation();
    return true;
  }

  function beginAdjustableMovement(unit,allowance,cost,label,movementType,primaryAction) {
    if(!unit||unit.zone==="reserve")return false;
    if(movementDraft?.unitId===unit.id&&movementDraft.movementType===movementType)return openMovementDraft(unit);
    const engaged=E.engagedTargets(state,unit);
    const hasHover=E.hasHover(unit);
    const waterPenalty=!hasHover&&E.terrainAt(state,unit.q,unit.r)==="water"?1:0;
    const reachable=E.reachable(state,unit,allowance);
    const wasDeploying=leavingBase(unit);
    if(!reachable.size){
      if(wasDeploying){resolveBlockedDeployment(unit);return false;}
      menuOpen=true;menuView="main";
      addLog(`${({Advance:"Avancée",Dash:"Sprint"})[label]||label} : aucune case de destination valide`);renderAll();return false;
    }
    movementDraft={
      unitId:unit.id,
      origin:{q:unit.q,r:unit.r,zone:unit.zone},
      targets:new Set(reachable.keys()),
      allowance,
      effectiveAllowance:Math.max(0,allowance-(engaged.length?1:0)-waterPenalty),
      engaged:engaged.length>0, waterPenalty:waterPenalty>0,
      placed:false,
      activationBefore:{advanced:!!state.activation.advanced,actionUsed:!!state.activation.actionUsed,timelineSpent:state.activation.timelineSpent||0},
      cost,label,movementType,primaryAction
    };
    return openMovementDraft(unit);
  }

  function openMovementDraft(unit) {
    const draft=movementDraft;
    if(!draft||draft.unitId!==unit?.id)return false;
    // Adjustable movement targets are always calculated from the original hex.
    // If the unit was already previewed elsewhere, restore it to the origin while
    // selecting again so the highlighted range cannot look like extra movement.
    if(draft.placed&&(unit.q!==draft.origin.q||unit.r!==draft.origin.r)){
      unit.q=draft.origin.q; unit.r=draft.origin.r; unit.zone=draft.origin.zone;
      draft.placed=false;
      if(draft.primaryAction)state.activation.actionUsed=false;
      if(draft.movementType==="advance")state.activation.advanced=false;
    }
    // Rebuild the legal area from the saved origin every time the preview is reopened.
    // This prevents a previewed position from ever becoming a new movement origin
    // (most noticeable on Barbatos when several movement-capable actions are available).
    const refreshedTargets=E.reachable(state,unit,draft.allowance);
    if(!refreshedTargets.size){cancelMovementDraft();return false;}
    draft.targets=new Set(refreshedTargets.keys());
    mode={
      type:"move",unitId:unit.id,targets:new Set(draft.targets),cost:0,label:draft.label,afterMove:null,
      primaryAction:draft.primaryAction,allowStay:false,adjustableMovement:true,returnMenu:"main",
      origin:{q:draft.origin.q,r:draft.origin.r},allowance:draft.allowance,reachOptions:{},onCancel:()=>cancelMovementDraft(),
      hint:`${({Advance:"Avancée",Dash:"Sprint"})[draft.label]||draft.label} : choisissez une nouvelle position dans la même zone (budget ${draft.effectiveAllowance}${draft.engaged||draft.waterPenalty?` sur ${draft.allowance}${draft.engaged?" · ENGAGÉ -1":""}${draft.waterPenalty?" · EAU -1":""}`:""}) — confirmé dès qu’une autre Action est choisie`
    };
    menuOpen=true;renderAll();return true;
  }

  function cancelMovementDraft() {
    const draft=movementDraft;
    if(!draft)return false;
    const unit=state.units.find(candidate=>candidate.id===draft.unitId);
    movementDraft=null;
    if(unit)unit.lastMovePath=null;
    if(!unit){if(draft.onCancel)draft.onCancel();return false;}
    unit.q=draft.origin.q;unit.r=draft.origin.r;unit.zone=draft.origin.zone;
    if(draft.movementType==="dash"&&draft.primaryAction)state.activation.actionUsed=false;
    if(draft.movementType==="advance")state.activation.advanced=false;
    mode=null;menuOpen=true;menuView="main";
    addLog(`${unit.name} annule ${draft.label} et revient à sa position d'origine`);
    renderAll();
    if(draft.onCancel)draft.onCancel();
    return true;
  }

  function commitMovementDraft(onComplete=()=>{},options={}) {
    const draft=movementDraft;
    if(!draft){onComplete();return;}
    const unit=state.units.find(candidate=>candidate.id===draft.unitId);
    movementDraft=null;
    if(!unit){onComplete();return;}
    const moved=unit.q!==draft.origin.q||unit.r!==draft.origin.r;
    unit.lastMovePath=draft.path||null;
    const undoCandidate=moved?captureAdvanceUndo(unit,draft):null;
    if(!moved){
      unit.q=draft.origin.q;unit.r=draft.origin.r;unit.zone=draft.origin.zone;
      if(draft.primaryAction)state.activation.actionUsed=false;
      if(draft.movementType==="advance")state.activation.advanced=false;
      addLog(`${unit.name} : ${draft.label} doit se terminer sur une autre case que la case de départ`);renderAll();onComplete();return;
    }
    if(draft.movementType!=="advance")clearAdvanceUndo(unit);
    if(moved&&draft.movementType==="dash")E.dropObjective(state,unit,draft.origin);
    E.syncObjective(state,unit);
    if(moved)autoPickupCrate(unit);
    payTimeline(unit,draft.cost);
    const pickups=E.pickupAt(state,unit);
    playPickupFeedback(unit,pickups);
    // Standard Advance may be undone until the player commits another effect.
    // A Mystery Upgrade reveals hidden information, so that pickup intentionally
    // closes the undo window; known Energy pickups are safely rolled back.
    if(undoCandidate&&!pickups.some(event=>event.type==="upgrade"))advanceUndo=undoCandidate;
    else if(undoCandidate)clearAdvanceUndo(unit);
    if(draft.movementType==="dash")SFX.dash();
    if(draft.primaryAction)state.activation.actionUsed=true;
    if(draft.movementType==="advance")state.activation.advanced=true;
    state.justDeployedUnitId=null;
    if(draft.onCommit)draft.onCommit();
    addLog(`${unit.name} confirme ${draft.label} sur la case ${unit.q},${unit.r}`);
    const finish=()=>{renderAll();onComplete();};
    const resolveResponses=()=>afterUnitMove(unit,draft.movementType,finish,moved,{skipCharKick:!!options.skipCharKick});
    // The active player's committed Char Kick resolves before the opponent's
    // movement Responses, but all costs and pickups must already be committed.
    if(options.beforeMovementResponses)options.beforeMovementResponses(resolveResponses);
    else resolveResponses();
    renderAll();
  }

  function startMoveFor(unit,allowance,cost,label,afterMove,options={}) {
    if(!unit||unit.zone==="reserve")return false;
    const engaged=options.ignoreEngagement?[]:E.engagedTargets(state,unit);
    const hasHover=E.hasHover(unit);
    const waterPenalty=!options.ignoreWater&&!hasHover&&E.terrainAt(state,unit.q,unit.r)==="water"?1:0;
    const effectiveAllowance=Math.max(0,allowance-(engaged.length?1:0)-waterPenalty);
    const reachable=E.reachable(state,unit,allowance,{ignoreElevation:!!options.ignoreElevation||unit.id==="wing-zero-ew"||unit.id==="gundam-epyon",ignoreEngagement:!!options.ignoreEngagement,ignoreWater:!!options.ignoreWater});
    if(options.destinationFilter){for(const target of [...reachable.keys()]){const [q,r]=E.fromKey(target);if(!options.destinationFilter({q,r}))reachable.delete(target);}}
    if(!reachable.size&&leavingBase(unit)){
      resolveBlockedDeployment(unit);return false;
    }
    // Once a Move/Dash is chosen it must end in another hex (p.14). Optional
    // Critical follow-ups opt into staying explicitly so declining them remains legal.
    const allowStay=options.allowStay??false;
    if(!reachable.size&&!allowStay){addLog(`${({Advance:"Avancée",Dash:"Sprint"})[label]||label} : aucune case de destination valide`);renderAll();return false;}
    mode={type:"move",unitId:unit.id,targets:new Set(reachable.keys()),cost,label,afterMove,primaryAction:!!options.primaryAction,allowStay,returnMenu:options.returnMenu||"main",onCancel:options.onCancel,origin:{q:unit.q,r:unit.r},allowance,reachOptions:{ignoreElevation:!!options.ignoreElevation||unit.id==="wing-zero-ew"||unit.id==="gundam-epyon",ignoreEngagement:!!options.ignoreEngagement,ignoreWater:!!options.ignoreWater},hint:`${label} : choisissez une case bleue (déplacement disponible ${effectiveAllowance}${engaged.length||waterPenalty?` sur ${allowance}${engaged.length?" · ENGAGÉ -1":""}${waterPenalty?" · EAU -1":""}`:""}${hasHover?"; HOVER : ignore les effets du terrain pendant le déplacement":"; monter en hauteur coûte 1 de plus par niveau"})`};
    if(options.pathTracking&&!isAiTeam(unit.team)&&reachable.size)return uniRouteMode(unit,mode);
    menuOpen=true;
    renderAll();
    return true;
  }

  function previewTwinBusterDirection(rotation) {
    const unit=modeUnit();
    if(!unit||mode?.type!=="aoe-direction")return false;
    const choice=mode.directionChoices?.find(entry=>entry.rotation===rotation);
    const callback=mode.callback;
    if(!choice||!callback)return false;
    const directionMode=mode;
    const preview=twinBusterPreview(unit,choice.rotation,mode.weapon);
    const weaponName=mode.weapon?.name||"Attaque de zone";
    const canFire=!!choice.legal;
    mode={
      type:"aoe-confirm",unitId:unit.id,
      previewTargets:new Set(preview.visible.map(hex=>E.key(hex.q,hex.r))),
      targets:canFire?new Set(preview.visible.map(hex=>E.key(hex.q,hex.r))):new Set(),
      blockedTargets:new Set(preview.blocked.map(hex=>E.key(hex.q,hex.r))),
      hint:canFire
        ?`${weaponName} : rouge = à portée · gris = masqué derrière un relief · ${choice.targets.length} cible(s) — cliquez sur une case rouge pour confirmer`
        :`${weaponName} : rouge = ligne de tir · gris = masqué derrière un relief · aucune cible atteignable dans cette direction — Retour pour changer de direction`,
      callback:canFire?()=>callback(choice.rotation):null,required:false,returnMenu:directionMode.returnMenu||"weapons",
      onCancel:()=>{mode=directionMode;menuOpen=true;}
    };
    menuOpen=true;renderAll();return true;
  }

  // ---------------------------------------------------------------------------
  // Fiche d'une case : cliquer sur une case (hors action en cours) affiche ce qu'elle contient et ses effets.
  // ---------------------------------------------------------------------------
  function hideHexInfo(){const panel=document.getElementById("hex-info");if(panel)panel.classList.remove("show");}
  function hexInfoLines(q,r){
    const lines=[],side=team=>teamMeta(team)?.short||team;
    if(E.impassableAt(q,r)){lines.push(["Terrain infranchissable","Aucune Unité ne peut s’y arrêter. Seule une Unité avec Hover peut le traverser. Y être poussé ou attiré est une collision (2 Dégâts). Ne bloque pas la ligne de vue."]);return lines;}
    const hex=state.board[E.key(q,r)];if(!hex)return lines;
    lines.push([`Niveau ${hex.elevation}`,hex.elevation===0?"Sol. Aucun effet.":"Terrain surélevé : y monter coûte 1 déplacement de plus par niveau gagné. Tirer vers une cible plus basse donne Précision +1, vers une cible plus haute Précision -1. Un relief plus haut que le tireur et sa cible bloque la ligne de vue."]);
    if(hex.terrain==="water")lines.push(["Eau","Un déplacement commencé dans l’eau perd 1 case. Précision -1 si l’attaquant est dans l’eau, et -1 si la cible y est."]);
    if(hex.terrain==="minovsky")lines.push(["Minovsky Particles","Précision -2 pour toute attaque contre une cible non adjacente si l’attaquant ou la cible se trouve dans les particules (non cumulable)."]);
    const base=D.map.featureCoordinates.bases.find(b=>b.q===q&&b.r===r);
    if(base)lines.push([`Base · ${side(base.team)}`,"Les Unités de ce camp s’y déploient et doivent avancer pour en sortir. Personne ne peut s’y arrêter ; une Base ennemie bloque le passage."]);
    for(const o of state.objectives.filter(o=>!o.carrierId&&o.q===q&&o.r===r))lines.push([`Objectif ${o.number} · ${E.objectiveVp(o)} PV`,E.supplyScenario(state)?"Caisse de ravitaillement : une Unité qui termine son action sur cette case peut la ramasser. 5 PV par caisse portée en fin de Phase.":`${o.owner?`Contrôlé par ${side(o.owner)}.`:"Sans propriétaire."} On le conteste en terminant une Activation dessus ou sur une case adjacente, avec plus d’Unités que l’adversaire autour. Rapporte ses PV à la fin de chaque Phase.`]);
    const garrison=state.garrisons.find(g=>g.q===q&&g.r===r);
    if(garrison)lines.push([`Garnison · ${side(garrison.team)} · ${garrison.hp} HP`,`La détruire rapporte ${D.rules.rescue.vp} PV à l’adversaire ; son propre camp peut la secourir (action Secourir, Portée 1) pour ${D.rules.rescue.vp} PV. Une Garnison ennemie bloque le passage.`]);
    const upgrade=state.upgrades.find(u=>u.q===q&&u.r===r);
    if(upgrade)lines.push([upgrade.revealed?`Amélioration ${({shield:"Bouclier",speed:"Vitesse",strength:"Force"})[upgrade.type]||upgrade.type}`:"Amélioration mystère","Récupérée par l’Unité qui passe ou s’arrête sur la case. Bouclier : bloque 1 Dégât puis se retourne. Force : +1 dé d’attaque. Vitesse : Avancée +1 case."]);
    if(state.energy.some(e=>e.q===q&&e.r===r))lines.push(["Jeton Énergie","Récupéré par l’Unité qui passe ou s’arrête sur la case. L’Énergie paie les capacités de Commandement et certaines Réactions."]);
    if((state.interactionPoints||[]).some(p=>p.q===q&&p.r===r))lines.push(["Point d’interaction","Une Unité qui termine un déplacement ici le retire et reçoit 2 Fusion Charges, à poser ensuite depuis son menu (Portée 3)."]);
    for(const c of (state.fusionCharges||[]).filter(c=>c.q===q&&c.r===r))lines.push([`${c.kind==="mine"?"Space Mine":"Fusion Charge"} · ${side(c.team)}`,`Explose quand un ennemi de ce camp termine un déplacement sur cette case ou à côté : ${c.kind==="mine"?"2 Dégâts à chaque ennemi sur la case ou adjacent, puis la mine retourne en réserve.":"1 Dégât et Fracture à chaque ennemi sur la case ou adjacent, puis la charge est retirée du jeu."}`]);
    const remote=E.rwsAt(state,q,r);if(remote)lines.push([`${remote.name} · ${side(remote.team)}`,"Système d’armes à distance : 1 HP, 2 PV. Voir sa carte pour ses effets."]);
    const unit=state.units.find(u=>u.zone!=="reserve"&&u.q===q&&u.r===r);
    if(unit){const status=Object.entries(unit.statuses||{}).filter(([,on])=>on).map(([k])=>({slow:"Ralenti",fracture:"Fracture",disarm:"Désarmement"})[k]||k);lines.push([`${unit.name} · ${side(unit.team)}`,`HP ${unit.hp}/${unit.maxHp} · ${unit.vp} PV · Énergie ${unit.energy}${status.length?` · ${status.join(", ")}`:""}`]);}
    for(const rws of E.deployedRws(state).filter(x=>E.distance(x,{q,r})===1))lines.push([`Zone de ${rws.name} (${side(rws.team)})`,"Cette case est adjacente à un système d’armes à distance et subit son effet permanent."]);
    return lines;
  }
  function showHexInfo(q,r,event=null){
    const lines=hexInfoLines(q,r);if(!lines.length){hideHexInfo();return;}
    let panel=document.getElementById("hex-info");
    if(!panel){
      panel=document.createElement("aside");panel.id="hex-info";panel.className="hex-info";panel.setAttribute("aria-live","polite");
      panel.addEventListener("click",e=>{if(e.target.closest("[data-hex-info-close]"))hideHexInfo();});
      document.addEventListener("keydown",e=>{if(e.key==="Escape")hideHexInfo();});
      document.body.appendChild(panel);
    }
    panel.innerHTML=`<button type="button" class="modal-close hex-info-close" data-hex-info-close aria-label="Fermer">×</button><span class="eyebrow">CASE ${q},${r}</span>${lines.map(([title,text])=>`<div class="hex-info-row"><b>${esc(title)}</b><p>${esc(text)}</p></div>`).join("")}`;
    panel.classList.add("show");
    // Près du clic sur grand écran ; en bandeau bas sur mobile (géré en CSS).
    const x=event?.clientX,y=event?.clientY;
    if(Number.isFinite(x)&&Number.isFinite(y)&&window.innerWidth>640){
      const w=panel.offsetWidth||300,h=panel.offsetHeight||160;
      panel.style.left=`${Math.max(8,Math.min(window.innerWidth-w-8,x+18))}px`;panel.style.top=`${Math.max(8,Math.min(window.innerHeight-h-8,y+12))}px`;
    }else{panel.style.left="";panel.style.top="";}
  }

  function handleHexClick(q,r,event=null) {
    if(typeof hideHexInfo==="function")hideHexInfo();
    if(event?.currentTarget?.classList?.contains("unit-node"))event.stopPropagation();
    if(attackTargetingBusy)return;
    const controllingUnit=modeUnit();
    if(controllingUnit&&isAiTeam(controllingUnit.team)&&!aiPerforming)return;
    if (!mode) {
      const clicked=state.units.find(x=>x.zone!=="reserve"&&(x.q===q&&x.r===r||!!x.carrierCells?.some(c=>c.q===q&&c.r===r)));
      // Déploiement depuis un vaisseau : tant que l'Unité n'a rien fait, le joueur peut changer de case de sortie.
      if(!clicked&&carrierDeployRepick(q,r))return;
      if(clicked?.id===state.activeUnitId){
        const boardBounds=$("#board")?.getBoundingClientRect?.();
        const unitBounds=event?.currentTarget?.getBoundingClientRect?.();
        const unitCenter=unitBounds?.width?unitBounds.left+unitBounds.width/2:event?.clientX;
        if(boardBounds?.width&&Number.isFinite(unitCenter))menuPlacement=unitCenter<boardBounds.left+boardBounds.width/2?"right":"left";
        menuOpen=true;
        menuView="main";
        renderActions();
      }
      else if(clicked){
        menuOpen=false;
        menuView="main";
        renderActions();
        showUnitCard(clicked);
      }
      else if(E.rwsAt(state,q,r)){menuOpen=false;renderActions();showRwsCard(E.rwsAt(state,q,r));}
      else{
        if(menuOpen){menuOpen=false;menuView="main";renderActions();}
        if(typeof showHexInfo==="function"&&event&&!aiPerforming)showHexInfo(q,r,event);
      }
      return;
    }
    let k=E.key(q,r);
    // Clic sur la coque d'un vaisseau : la cible est le vaisseau, repéré par sa case avant.
    if(mode.type!=="carrier-move"&&!mode.targets?.has(k)){const hull=E.unitAt(state,q,r);if(hull?.carrierCells&&mode.targets?.has(E.key(hull.q,hull.r))){q=hull.q;r=hull.r;k=E.key(q,r);}}
    if(mode.type==="attack"&&!mode.targets?.has(k)&&mode.losBlockedTargets?.has(k)){
      mode.losWarningKey=k;
      renderBoard();renderActions();
      return;
    }
    if (!mode.targets?.has(k)) return;
    const unit=modeUnit();
    if(mode.type==="carrier-move"){carrierMoveClick(q,r);}
    else if(mode.type==="uni-path"){uniPathClick(q,r);}
    else if (mode.type==="ex-hex") {exPickHex(q,r);
    } else if (mode.type==="move") {
      completeMove(q,r);
    } else if (mode.type==="attack") {
      SFX.unlock();
      const target=E.unitAt(state,q,r);
      const garrison=state.garrisons.find(g=>g.q===q&&g.r===r&&g.team!==unit.team)||E.rwsAt(state,q,r);
      const weapon=mode.weapon; const free=mode.free; const onDeclare=mode.onDeclare; const onComplete=mode.onComplete; mode=null;
      const fire=w=>{
        if (target) {if(onDeclare)onDeclare();resolveAttack(unit,target,w,{free,onComplete});}
        else if (garrison) {if(onDeclare)onDeclare();resolveGarrisonAttack(unit,garrison,w,{free,onComplete});}
      };
      if(unit.saturatedFire&&weapon.id==="oggo-120mm-machine-gun"&&!weapon.saturatedExtraId&&(target||garrison)){
        chooseSaturatedExtra(unit,target||garrison,extra=>fire(extra?{...weapon,effect:"splash",splashFull:true,saturatedExtraId:extra.id}:weapon));
      }else fire(weapon);
    } else if (mode.type==="select-unit") {
      const target=E.unitAt(state,q,r)||(mode.includeGarrisons&&mode.targets?.has(E.key(q,r))?state.garrisons.find(g=>g.q===q&&g.r===r):null); const callback=mode.callback; mode=null;
      if (target) callback(target);
      renderAll();
    } else if (mode.type==="select-garrison") {
      const target=state.garrisons.find(g=>g.q===q&&g.r===r);const callback=mode.callback;mode=null;
      if(target)callback(target);
      renderAll();
    } else if (mode.type==="select-objective") {
      const target=adjacentObjectives(unit).find(objective=>objective.q===q&&objective.r===r);const callback=mode.callback;mode=null;
      if(target)callback(target);
      renderAll();
    } else if (mode.type==="char-kick") {
      const target=E.unitAt(state,q,r);
      const garrison=state.garrisons.find(item=>item.q===q&&item.r===r&&item.team!==unit.team);
      const callback=mode.callback;
      if(target&&target.team!==unit.team){
        if(resolveCharKickTarget(unit,target,callback))return;
      }
      if(garrison){
        if(resolveCharKickGarrisonTarget(unit,garrison,callback))return;
      }
      mode=null;if(callback)callback();renderAll();
    } else if (mode.type==="push-direction") {
      const option=mode.pushOptions?.find(candidate=>candidate.q===q&&candidate.r===r);
      const callback=mode.callback;
      if(!option||!callback)return;
      callback(option);
    } else if(mode.type==="pull-target"){
      const callback=mode.callback;mode=null;
      callback({q,r});
    } else if(mode.type==="aoe-direction"){
      const matching=mode.directionChoices?.filter(entry=>entry.q===q&&entry.r===r)||[];
      // Ambiguous map anchors are intentionally not clickable. At map edges two
      // rotations can project onto the same in-bounds Hex; the direction buttons in
      // the command panel remain the canonical six-way selector.
      if(matching.length===1)previewTwinBusterDirection(matching[0].rotation);
    } else if(mode.type==="aoe-confirm"){
      const callback=mode.callback;mode=null;if(callback)callback();
    }
  }

  function completeMove(q,r) {
    const unit=state.units.find(candidate=>candidate.id===mode?.unitId);if(!unit||mode?.type!=="move")return;
    const adjustableMovement=!!mode.adjustableMovement;const primaryAction=mode.primaryAction;const wasDeploying=leavingBase(unit);const callback=mode.afterMove;const label=mode.label;const cost=mode.cost;
    const moved=unit.q!==q||unit.r!==r;
    const staying=!moved;
    // Never trust a stale highlighted target: validate the destination again against
    // the movement budget immediately before committing the move. This hard guard
    // keeps every individual Barbatos Move/Exertion (and every other unit move)
    // inside its own printed allowance even after preview/reselection UI changes.
    if(!staying&&Number.isFinite(mode.allowance)){
      const legalNow=E.reachable(state,unit,mode.allowance,mode.reachOptions||{});
      if(!legalNow.has(E.key(q,r))){
        addLog(`${unit.name} : la position de ${label} dépasse le déplacement disponible — choisissez à nouveau`);
        if(adjustableMovement&&movementDraft){openMovementDraft(unit);}else renderAll();
        return;
      }
    }
    if(staying&&!mode.allowStay)return;
    const trackPath=(unit.originalId||unit.id)==="delta-plus"||label==="Critical Rescue";
    // Si aucun itinéraire n'est reconstitué (cas imprévu), on ne bloque plus le jeu : le déplacement reste légal
    // (vérifié ci-dessus) et les effets « le long du trajet » ne prennent en compte que l'arrivée.
    const chosenPath=trackPath&&moved?(mode.selectedPath||uniChooseRoute(unit,mode,q,r)||[{q:unit.q,r:unit.r},{q,r}]):null;
    unit.lastMovePath=chosenPath;
    if(adjustableMovement){
      if(movementDraft)movementDraft.path=chosenPath;
      unit.q=q;unit.r=r;unit.zone="board";
      if(movementDraft?.movementType==="advance")state.activation.advanced=true;
      if(movementDraft?.primaryAction)state.activation.actionUsed=true;
      if(movementDraft)movementDraft.placed=true;
      mode=null;menuOpen=true;menuView="main";
      addLog(`${unit.name} place ${label} sur la case ${q},${r} — la Chronologie n’est comptée qu’à la confirmation`);
      if(movementDraft?.charDash&&offerCharKickDraft(unit)){renderAll();return;}
      renderAll();return;
    }
    if(label!=="Advance")clearAdvanceUndo(unit);
    if(moved&&/dash/i.test(label))E.dropObjective(state,unit);
    payTimeline(unit,cost);unit.q=q;unit.r=r;unit.zone="board";E.syncObjective(state,unit);if(moved)autoPickupCrate(unit);const pickups=moved?E.pickupAt(state,unit):[];playPickupFeedback(unit,pickups);
    if(/dash/i.test(label)) SFX.dash();
    if(primaryAction)state.activation.actionUsed=true;
    if(label==="Advance")state.activation.advanced=true;
    if(wasDeploying)state.justDeployedUnitId=null;
    mode=null;addLog(`${unit.name} utilise ${label} sur la case ${q},${r}`);if(callback)callback(moved);renderAll();
    // Keep the camera attached to the active AI after every committed movement.
    // The turn-start focus alone is not enough for long Advance/Dash/Command moves,
    // because the unit can otherwise leave the current board viewport.
    if(isAiTeam(unit.team)&&unit.zone==="board")focusCameraOnUnit(unit);
  }

  function adjacentCharKickTargets(unit) {
    const units=E.livingEnemies(state,unit).filter(target=>E.distance(unit,target)===1);
    const garrisons=state.garrisons.filter(target=>target.team!==unit.team&&E.distance(unit,target)===1);
    return {units,garrisons,all:[...units,...garrisons]};
  }

  function offerCharKickDraft(unit) {
    const draft=movementDraft;
    if(!draft?.charDash||draft.unitId!==unit.id)return false;
    const targets=adjacentCharKickTargets(unit);
    if(!targets.all.length)return false;
    addLog(`Char Kick : choisissez une Unité ou une Garnison ennemie adjacente pour lui infliger 1 Dégât, ou Retour pour changer le point de Sprint`);
    mode={
      type:"char-kick",unitId:unit.id,targets:new Set(targets.all.map(target=>E.key(target.q,target.r))),
      returnMenu:"main",fromDashDraft:true,
      hint:`Char Kick : infligez 1 Dégât pour confirmer ${draft.label} (TL${draft.cost}) ou Retour pour changer le point de Sprint`,
      onCancel:()=>openMovementDraft(unit)
    };
    menuOpen=true;menuView="main";
    return true;
  }

  function resolveCharKickTarget(unit,target,continuation=null) {
    if(!unit||!target||target.team===unit.team)return false;
    const draft=movementDraft?.charDash&&movementDraft.unitId===unit.id?movementDraft:null;
    const dealKick=done=>{
      if(target.zone!=="board"){done();return;}
      damageUnitResolved(unit,target,1,"Char Kick","direct",()=>done());
    };
    const finishKick=()=>{
      const afterEffects=draft?.afterEffects||continuation;
      if(afterEffects)afterEffects();
      else {menuOpen=true;menuView="main";}
      renderAll();
    };
    mode=null;
    if(draft){
      addLog(`${unit.name} confirme ${draft.label}${draft.cost===0?" gratuit":""} avec Char Kick — Chronologie +${draft.cost}`);
      commitMovementDraft(finishKick,{skipCharKick:true,beforeMovementResponses:next=>dealKick(next)});
    }else dealKick(finishKick);
    return true;
  }

  function resolveCharKickGarrisonTarget(unit,garrison,continuation=null) {
    if(!unit||!garrison||garrison.team===unit.team)return false;
    const draft=movementDraft?.charDash&&movementDraft.unitId===unit.id?movementDraft:null;
    const dealKick=()=>{
      if(!state.garrisons.some(target=>target.id===garrison.id))return;
      const info=damageGarrison(unit,garrison,1,"Char Kick");
      playDamageFeedback({to:{q:info.q,r:info.r},garrison:true,destroyed:info.destroyed});
    };
    const finishKick=()=>{
      const afterEffects=draft?.afterEffects||continuation;
      if(afterEffects)afterEffects();
      else {menuOpen=true;menuView="main";}
      renderAll();
    };
    mode=null;
    if(draft){
      addLog(`${unit.name} confirme ${draft.label}${draft.cost===0?" gratuit":""} avec Char Kick — Chronologie +${draft.cost}`);
      commitMovementDraft(finishKick,{skipCharKick:true,beforeMovementResponses:next=>{dealKick();next();}});
    }else {dealKick();finishKick();}
    return true;
  }

  function adjacentShujiKickTargets(unit) {
    return E.livingEnemies(state,unit).filter(target=>E.distance(unit,target)===1);
  }

  function offerShujiKick(unit,afterEffects=null,movementOccurred=true) {
    const continueDash=()=>resolveMovementResponses(unit,"dash",afterEffects,movementOccurred);
    if(!unit||unit.id!=="red-gundam"||!movementOccurred){continueDash();return false;}
    const targets=adjacentShujiKickTargets(unit);
    if(!targets.length){continueDash();return false;}
    const resolveTarget=target=>{
      addLog(`Shuji Kick : ${target.name} est poussé jusqu’à 1 case`);
      beginPushDirection(unit,target,1,continueDash,"Shuji Kick");
    };
    if(isAiTeam(unit.team)){
      const target=targets.slice().sort((a,b)=>(b.vp||0)-(a.vp||0)||(a.hp||0)-(b.hp||0))[0];
      resolveTarget(target);
      return true;
    }
    mode={
      type:"select-unit",unitId:unit.id,targets:new Set(targets.map(target=>E.key(target.q,target.r))),
      hint:"Shuji Kick : choisissez une Unité ennemie adjacente à pousser jusqu’à 1 case, ou annulez la Réaction",
      callback:resolveTarget,onCancel:continueDash,returnMenu:"main"
    };
    menuOpen=true;menuView="main";renderAll();return true;
  }

  function resolveMovementResponses(unit, movementType, afterEffects=null, movementOccurred=true, fusionResolved=false, reactiveResolved=false, reflexResolved=false, ambushResolved=false) {
    const continueMovement=()=>{if(afterEffects)afterEffects();};
    if(!unit||!movementOccurred||unit.zone!=="board"){continueMovement();return;}
    // Operation Gravedigger : une Fusion Charge ennemie explose quand l'Unité termine un déplacement dessus ou à côté.
    const fusionCharges=fusionResolved||unit.entityType||!unit.weapons?[]:E.fusionDetonations(state,unit);
    if(fusionCharges.length){
      clearAdvanceUndo(unit);
      const chargeQueue=fusionCharges.slice();
      const nextCharge=()=>{
        const charge=chargeQueue.shift();
        if(!charge){
          renderAll();
          if(unit.zone==="reserve"&&finishDefeatedActiveActivation(unit,"Explosion"))return;
          resolveMovementResponses(unit,movementType,afterEffects,movementOccurred,true,reactiveResolved);return;
        }
        if(!state.fusionCharges.includes(charge)){nextCharge();return;}
        const owner=state.units.find(u=>u.id===charge.ownerId&&u.team===charge.team)||{team:charge.team,name:"Fusion Charge"};
        const victims=E.fusionVictims(state,charge);
        E.removeFusionCharge(state,charge);
        const mine=charge.kind==="mine",chargeName=mine?"Space Mine":"Fusion Charge";
        if(mine&&owner.spaceMines!==undefined)owner.spaceMines+=1;
        addLog(mine?`Space Mine : explosion en ${charge.q},${charge.r} — 2 Dégâts pour ${victims.length} ennemi(s), la mine retourne en réserve`:`Fusion Charge : explosion en ${charge.q},${charge.r} — 1 Dégât et Fracture pour ${victims.length} ennemi(s)`);
        const victimQueue=victims.slice();
        const nextVictim=()=>{
          const victim=victimQueue.shift();
          if(!victim){nextCharge();return;}
          exDeal(owner,victim,mine?2:1,chargeName,()=>{if(!mine&&victim.weapons&&!victim.entityType&&victim.zone==="board")applyDebuff(victim,"fracture");nextVictim();});
        };
        nextVictim();
      };
      nextCharge();return;
    }
    // DX01 Guncannon — Reactive Fire (RESPONSE) : 2 Dégâts à un ennemi qui termine son déplacement adjacent.
    const reactors=reactiveResolved||unit.entityType||!unit.weapons?[]:state.units.filter(g=>(g.originalId||g.id)==="dx-guncannon"&&g.team!==unit.team&&g.zone==="board"&&E.distance(g,unit)===1&&!uniCombatBlocked(g.team));
    if(reactors.length){
      clearAdvanceUndo(unit);
      const nextReactor=()=>{
        const reactor=reactors.shift();
        if(!reactor||unit.zone!=="board"){
          renderAll();
          if(unit.zone==="reserve"&&finishDefeatedActiveActivation(unit,"Reactive Fire"))return;
          resolveMovementResponses(unit,movementType,afterEffects,movementOccurred,true,true,reflexResolved);return;
        }
        addLog(`Reactive Fire : ${reactor.name} inflige 2 Dégâts à ${unit.name}`);
        damageUnitResolved(reactor,unit,2,"Reactive Fire","ability",nextReactor);
      };
      nextReactor();return;
    }
    // DX01 — Cowardly Reflex (Signature du Guncannon « Bastion of Fire ») : après un déplacement ennemi à Portée 3, Guncannon se déplace de 3 cases.
    const coward=reflexResolved||unit.entityType||!unit.weapons?null:state.units.find(g=>(g.originalId||g.id)==="dx-guncannon"&&g.team!==unit.team&&g.zone==="board"&&state.hands?.[g.team]?.includes("cowardly-reflex")&&responseCardReady(g.team,"cowardly-reflex")&&E.distance(g,unit)<=3&&(E.distance(g,unit)<=1||E.hasLineOfSight(state,g,unit))&&E.reachable(state,g,3).size>0);
    if(coward){
      clearAdvanceUndo(unit);
      const resume=()=>resolveMovementResponses(unit,movementType,afterEffects,movementOccurred,true,true,true,ambushResolved);
      openResponse([getTactic("cowardly-reflex",coward.team)],played=>{
        useResponse(played);closeModal();
        const started=startMoveFor(coward,3,0,"Cowardly Reflex",moved=>afterUnitMove(coward,"tactic",resume,moved),{allowStay:true,onCancel:resume});
        if(!started)resume();else if(isAiTeam(coward.team))scheduleAiResolveMode();
      },resume,{movementType,cowardThreat:E.distance(coward,unit)<=2||coward.hp<=Math.ceil(coward.maxHp/2)});
      return;
    }
    // Attaques déclenchées par un déplacement ennemi à Portée 3 :
    // Protective Shot (Signature du Gundam « Elite Mobile Suit », Beam Rifle à Chronologie 1) et Zaku Ambush Tactics (Unité Zeon alliée).
    if(!ambushResolved&&!unit.entityType&&unit.weapons){
      const foeTeam=unit.team==="fed"?"zeon":"fed",ambushes=[];
      const near=g=>g.team===foeTeam&&g.zone==="board"&&E.distance(g,unit)<=3&&(E.distance(g,unit)<=1||E.hasLineOfSight(state,g,unit));
      if(!uniCombatBlocked(foeTeam)&&!state.activation.tacticUsed[foeTeam]){
        if(state.hands?.[foeTeam]?.includes("protective-shot")&&responseCardReady(foeTeam,"protective-shot")){
          const gundam=state.units.find(g=>(g.originalId||g.id)==="pa-gundam"&&near(g)),rifle=gundam?.weapons.find(w=>w.id==="pa-gundam-beam-rifle");
          if(gundam&&rifle&&E.legalWeaponTargets(state,gundam,rifle).some(t=>t.id===unit.id))ambushes.push({card:getTactic("protective-shot",foeTeam),options:[{unit:gundam,weapon:rifle}],cost:()=>1});
        }
        if(state.hands?.[foeTeam]?.includes("zaku-ambush-tactics")&&responseCardReady(foeTeam,"zaku-ambush-tactics")){
          const options=state.units.filter(g=>near(g)&&E.hasTrait(g,"trait-zeon")).flatMap(g=>dxAttackOptions(g,unit));
          if(options.length)ambushes.push({card:getTactic("zaku-ambush-tactics",foeTeam),options,cost:option=>option.weapon.timeline});
        }
      }
      if(ambushes.length){
        clearAdvanceUndo(unit);
        const resume=()=>{
          renderAll();
          if(unit.zone==="reserve"&&finishDefeatedActiveActivation(unit,"Embuscade"))return;
          resolveMovementResponses(unit,movementType,afterEffects,movementOccurred,true,true,true,true);
        };
        openResponse(ambushes.map(a=>a.card),played=>{
          const ambush=ambushes.find(a=>a.card.id===played.id)||ambushes[0];
          useResponse(played);closeModal();
          exChoose(foeTeam,ambush.options,`${played.name.toUpperCase()} // CHOISIR L’ATTAQUE`,option=>{dxOutOfTurnAttack(option.unit,unit,option.weapon,ambush.cost(option),played.name,resume);},resume,option=>`${option.unit.name} · ${option.weapon.name} · TL ${ambush.cost(option)}`,option=>option.weapon.strength-ambush.cost(option)*.35);
        },resume,{movementType});
        return;
      }
    }
    const enforcer=state.units.find(x=>(x.originalId||x.id)==="zaku-enforcer"&&x.team!==unit.team&&x.zone==="board");
    if (enforcer&&!uniCombatBlocked(enforcer.team)&&unit.team!==enforcer.team&&E.distance(unit,enforcer)===1&&inHand(enforcer.team,"iron-grip")&&!isUsed("iron-grip",enforcer.team)&&!state.activation.tacticUsed[enforcer.team]) {
      // A Response window reveals new tactical information; do not allow rewinding
      // the triggering Advance after that information has been exposed.
      clearAdvanceUndo(unit);
      openResponse([getTactic("iron-grip",enforcer.team)], card=>{
        useResponse(card);closeModal();
        damageUnitResolved(enforcer,unit,3,"Iron Grip","direct",({defeated})=>{
          renderAll();
          if(defeated&&finishDefeatedActiveActivation(unit,"Iron Grip"))return;
          continueMovement();
        });
      },continueMovement,{movementType});
      return;
    }
    continueMovement();
  }

  function afterUnitMove(unit, movementType, afterEffects=null, movementOccurred=true, options={}) {
    if(movementOccurred&&unit&&unit.id===state.activeUnitId&&!["push","pull","swap"].includes(movementType))unit.movedThisActivation=true;
    if(movementOccurred&&unit.zone==="board"&&!unit.entityType){E.syncObjective(state,unit);if(["reposition","swap"].includes(movementType)){autoPickupCrate(unit);playPickupFeedback(unit,E.pickupAt(state,unit));}}
    if(movementOccurred&&unit.zone==="board"&&["push","pull"].includes(movementType)){
      playPickupFeedback(unit,E.pickupAt(state,unit));
    }
    if(unit.id==="red-gundam"&&movementType==="dash"&&!options.skipShujiKick&&!uniCombatBlocked(unit.team)){
      if(offerShujiKick(unit,afterEffects,movementOccurred))return;
      return;
    }
    if (!options.skipCharKick && ["chars-zaku","red-comet-zaku"].includes(unit.id) && movementType==="dash"&&!uniCombatBlocked(unit.team)) {
      const targets=adjacentCharKickTargets(unit);
      if (targets.all.length) {
        addLog(`Char Kick disponible après le Sprint — choisissez une Unité ou une Garnison ennemie adjacente pour lui infliger 1 Dégât`);
        mode={type:"char-kick",unitId:unit.id,targets:new Set(targets.all.map(target=>E.key(target.q,target.r))),returnMenu:"main",hint:"Char Kick : choisissez une Unité ou une Garnison ennemie adjacente pour lui infliger 1 Dégât",callback:()=>resolveMovementResponses(unit,movementType,afterEffects,movementOccurred),onCancel:()=>resolveMovementResponses(unit,movementType,afterEffects,movementOccurred)};
        menuOpen=true;
        return;
      }
    }
    if((unit.originalId||unit.id)==="delta-plus"&&movementOccurred&&unit.zone==="board"){
      const path=unit.lastMovePath||[{q:unit.q,r:unit.r},{q:unit.q,r:unit.r}];unit.lastMovePath=null;
      const slash=next=>uniBlitz(unit,path,next);
      if(activeUnit()?.team===unit.team){slash(()=>resolveMovementResponses(unit,movementType,afterEffects,movementOccurred));}
      else resolveMovementResponses(unit,movementType,()=>slash(()=>afterEffects?.()),movementOccurred);
      return;
    }
    resolveMovementResponses(unit,movementType,afterEffects,movementOccurred);
  }

  function consumeCriticalOverdrive(unit,weapon) {
    if(!unit?.nextAttackCriticalOverdrive)return weapon;
    unit.nextAttackCriticalOverdrive=false;
    addLog(`KIRA KIRA! : ${unit.name} gagne +1 Dégât par Critique pour chaque dé de cette attaque`);
    return {...weapon,criticalOverdrivePerCrit:1};
  }

  // Preview only: keep illegal LOS targets separate from the engine's legal target set.
  function attackLosBlockedTargets(unit,weapon,legalTargets) {
    const blocked=new Map();
    if(weapon.ignoreLos)return blocked;
    const legal=new Set(legalTargets.map(t=>E.key(t.q,t.r)));
    const enemies=[...E.livingEnemies(state,unit),...state.garrisons.filter(t=>t.team!==unit.team),...E.deployedRws(state).filter(t=>t.team!==unit.team)];
    for(const target of enemies){
      const key=E.key(target.q,target.r);
      if(legal.has(key)||E.distance(unit,target)>weapon.range)continue;
      const details=E.lineOfSightDetails(state,unit,target);
      if(!details.clear)blocked.set(key,details);
    }
    return blocked;
  }

  function attackLosWarningMarker(cx,cy) {
    return `<g class="attack-los-warning-marker" transform="translate(${cx} ${Math.max(12,cy-30)})" role="img" aria-label="LdV bloquée"><title>Ligne de vue bloquée — attaque impossible</title><rect x="-43" y="-11" width="86" height="21" rx="5"/><path d="M-36 0 Q-30 -7 -24 0 Q-30 7 -36 0 M-36 -7 L-24 7"/><text x="5" y="0">LdV BLOQUÉE</text></g>`;
  }

  function beginAttackFor(unit,weapon,options={}) {
    if(!unit||unit.zone!=="board")return false;
    if(usesSpecialAoeLine(weapon))return beginTwinBusterAttack(unit,weapon,options);
    const engaged=E.engagedTargets(state,unit);
    const targets=E.legalWeaponTargets(state,unit,weapon);
    const human=!isAiTeam(unit.team);
    const losBlockedTargets=human?attackLosBlockedTargets(unit,weapon,targets):new Map();
    // Optional human attacks may inspect LOS even if all targets are blocked.
    // Required follow-up attacks and AI retain the existing no-target exit.
    if (!targets.length && !(human&&!options.required&&losBlockedTargets.size)) {
      addLog(weapon.ignoreLos
        ?`${weapon.name} : aucune cible ennemie à Portée ${weapon.range} — cette arme ignore la ligne de vue`
        :`${weapon.name} : aucune cible à portée et en ligne de vue`);
      renderAll();return false;
    }
    const normalHint=weapon.ignoreLos
      ?`${weapon.name} : IGNORE LA LIGNE DE VUE — choisissez une Unité ou une Garnison ennemie à Portée ${weapon.range}`
      :weapon.effect==="splash"
      ? `${weapon.name} : choisissez la cible principale — ${weapon.splashFull?"chaque ennemi adjacent à la cible subit aussi les Dégâts de cette attaque":"après les Dégâts de combat, chaque ennemi adjacent à la cible subit 0 Dégât (Critique = 1)"}`
      : `${weapon.name} : choisissez une Unité ou une Garnison en rouge`;
    mode={type:"attack",unitId:unit.id,weapon,free:!!options.free,onDeclare:options.onDeclare,onComplete:options.onComplete,required:!!options.required,attackAgainPrompt:!!options.attackAgainPrompt,targets:new Set(targets.map(t=>E.key(t.q,t.r))),losBlockedTargets,losWarningKey:null,returnMenu:"weapons",hint:engaged.length?`${weapon.name} : ENGAGÉ — vous devez cibler une Unité ou une Garnison engagée avec cette Unité`:normalHint};
    menuOpen=true;
    renderAll();
    return true;
  }

  function beginAttack(weapon, options={}) {
    return beginAttackFor(activeUnit(),weapon,options);
  }

  function twinBusterRawPattern(unit,rotation=0,weapon=null) {
    const source={x:unit.q,z:unit.r-(unit.q-(unit.q&1))/2};source.y=-source.x-source.z;
    const fullPattern=[
      {x:0,y:1,z:-1},{x:0,y:2,z:-2},{x:0,y:3,z:-3},
      {x:1,y:0,z:-1},{x:1,y:1,z:-2},{x:1,y:2,z:-3},
      {x:2,y:0,z:-2},{x:2,y:1,z:-3},{x:3,y:0,z:-3}
    ];
    // Each SP attack preserves the footprint printed on its card. Breast Fire is
    // the compact five-hex pattern, like War Edge; Twin
    // Buster and God Drill use the complete triangular nine-hex diagram.
    const base=weapon?.aoe==="cannonFan"
      // PA01 Guncannon : éventail de 4 cases devant l'Unité (schéma de la carte).
      ?[{x:0,y:1,z:-1},{x:0,y:2,z:-2},{x:1,y:1,z:-2},{x:-1,y:2,z:-1}]
      :weapon?.aoe==="bopMissile"
      // Bop Missile (Guntank DX01/PA01, Arm Mega Particle Cannon de Zeong) : fleur de 7 cases en diagonale de l'Unité,
      // qui en touche deux cases (schéma de la carte : centre à 2 cases, hors des 6 lignes droites).
      ?[{x:1,y:1,z:-2},{x:2,y:0,z:-2},{x:2,y:1,z:-3},{x:1,y:2,z:-3},{x:0,y:2,z:-2},{x:0,y:1,z:-1},{x:1,y:0,z:-1}]
      :["warEdge","breastFire"].includes(weapon?.aoe)
      ?[fullPattern[0],fullPattern[1],fullPattern[3],fullPattern[4],fullPattern[6]]
        :fullPattern;
    const rotate=offset=>{let value={...offset};for(let i=0;i<rotation;i++)value={x:-value.z,y:-value.x,z:-value.y};return value;};
    return base.map(offset=>{
      const value=rotate(offset);const x=source.x+value.x,z=source.z+value.z;
      return {q:x,r:z+(x-(x&1))/2};
    });
  }

  function twinBusterPattern(unit,rotation=0,weapon=null) {
    return twinBusterRawPattern(unit,rotation,weapon).filter(hex=>E.inBounds(hex.q,hex.r));
  }

  function twinBusterDirectionAnchor(unit,rotation,weapon=null) {
    const raw=twinBusterRawPattern(unit,rotation,weapon);
    // Keep the six rotations stable even at the edge of the map.  Using E.neighbors()
    // here used to delete out-of-bounds directions first, shifting the remaining
    // rotation indexes and making the visible AoE disagree with the chosen direction.
    const adjacent=raw[0];
    if(adjacent&&E.inBounds(adjacent.q,adjacent.r))return adjacent;
    return raw.find(hex=>E.inBounds(hex.q,hex.r))||null;
  }

  function twinBusterPreview(attacker,rotation,weapon=null) {
    const visible=[],blocked=[];
    twinBusterPattern(attacker,rotation,weapon).forEach(hex=>{
      (E.hasTwinBusterLine(state,attacker,hex)?visible:blocked).push(hex);
    });
    return {visible,blocked};
  }

  function twinBusterTargets(attacker,rotation,weapon=null) {
    const visibleCells=new Set(twinBusterPreview(attacker,rotation,weapon).visible.map(hex=>E.key(hex.q,hex.r)));
    return [
      ...state.units.filter(target=>target.zone==="board"&&target.team!==attacker.team&&visibleCells.has(E.key(target.q,target.r))),
      ...state.garrisons.filter(target=>target.team!==attacker.team&&visibleCells.has(E.key(target.q,target.r))),
      ...E.deployedRws(state).filter(target=>target.team!==attacker.team&&visibleCells.has(E.key(target.q,target.r)))
    ];
  }

  function beginTwinBusterAttack(attacker,weapon,options={}) {
    const engaged=E.engagedTargets(state,attacker);
    const engagedIds=new Set(engaged.map(target=>target.id));
    const choices=Array.from({length:6},(_,rotation)=>{
      const anchor=twinBusterDirectionAnchor(attacker,rotation,weapon);
      if(!anchor)return null;
      const targets=twinBusterTargets(attacker,rotation,weapon);
      const legal=!!targets.length&&(!engaged.length||targets.some(target=>engagedIds.has(target.id)));
      return {q:anchor.q,r:anchor.r,rotation,targets,legal};
    }).filter(Boolean);
    const legalChoices=choices.filter(choice=>choice.legal);
    const fire=rotation=>resolveTwinBusterAttack(attacker,weapon,rotation,options);
    if(isAiTeam(attacker.team)){
      if(!legalChoices.length)return false;
      const preferred=legalChoices.find(choice=>choice.rotation===options.rotation);
      const best=preferred||legalChoices.slice().sort((a,b)=>b.targets.reduce((sum,target)=>sum+(target.vp||D.rules.garrison?.defeatVp||2),0)-a.targets.reduce((sum,target)=>sum+(target.vp||D.rules.garrison?.defeatVp||2),0))[0];
      fire(best.rotation);return true;
    }
    // Human players can inspect all six fixed directions even when every current
    // target is blocked. This makes the red/gray Twin Buster footprint an aiming
    // aid instead of hiding the weapon entirely when LOS is unavailable.
    if(!choices.length){renderAll();return false;}
    const hint=legalChoices.length
      ?`${weapon.name} : choisissez une direction parmi les cases rouges autour de l’Unité`
      :engaged.length
        ?`${weapon.name} : aucune ligne ne permet encore d’attaquer la cible engagée — choisissez une direction pour voir la ligne de tir/les obstacles`
        :`${weapon.name} : aucune cible à portée pour l'instant — choisissez une direction pour voir la ligne de tir et les reliefs qui bloquent`;
    const anchorCounts=choices.reduce((counts,choice)=>{const key=E.key(choice.q,choice.r);counts.set(key,(counts.get(key)||0)+1);return counts;},new Map());
    const uniqueAnchors=choices.filter(choice=>anchorCounts.get(E.key(choice.q,choice.r))===1);
    mode={type:"aoe-direction",unitId:attacker.id,weapon,required:!!options.required,directionChoices:choices,targets:new Set(uniqueAnchors.map(choice=>E.key(choice.q,choice.r))),hint:`${hint} · ou choisissez la ligne de tir 1–6 dans le menu`,callback:fire};
    menuOpen=true;renderAll();return true;
  }

  function resolveTwinBusterAttack(attacker,weapon,rotation,options={}) {
    weapon={...weapon};
    weapon=consumeCriticalOverdrive(attacker,weapon);
    const targets=twinBusterTargets(attacker,rotation,weapon);
    if(!targets.length){addLog(`${weapon.name} : aucune cible attaquable dans cette direction`);beginTwinBusterAttack(attacker,weapon,options);return;}
    options=uniScopedOptions(attacker,targets,options);
    clearAdvanceUndo(attacker);
    if(options.onDeclare)options.onDeclare();
    if(!options.free){state.activation.actionUsed=true;payTimeline(attacker,attackTimelineCost(attacker,weapon));}
    attacker.nextAttackDiscount=0;
    let first=targets[0];
    let surrogate=first.weapons?first:{...first,upgrades:{shield:0,speed:0,strength:0},statuses:{slow:false,fracture:false,disarm:false}};
    offerBeforeAttackRollTactics(attacker,targets,weapon,canContinue=>{
      if(!canContinue||attacker.zone!=="board"){
        addLog(`${weapon.name} : l’attaque de zone se termine avant le jet d’attaque`);renderAll();
        if(options.onComplete)options.onComplete();
        return;
      }
      first=targets[0];surrogate=first.weapons?first:{...first,upgrades:{shield:0,speed:0,strength:0},statuses:{slow:false,fracture:false,disarm:false}};
      const priorAoeExploit=attacker.aoeExploitWeakness;
      attacker.aoeExploitWeakness=attacker.id==="gundam-epyon"&&weapon.aoe==="warEdge"&&targets.some(target=>target.weapons&&Object.values(target.statuses||{}).some(Boolean));
      attacker.aoeSharedTargets=targets.map(t=>({q:t.q,r:t.r}));
      const master=E.rollAttack(state,attacker,surrogate,weapon);
      master.sharedThreshold=true;
      attacker.aoeExploitWeakness=priorAoeExploit;
      attacker.lastAoeTargets=targets;
      master.aoeDisplay=sharedAoeDiceDisplay(attacker,weapon,master.dice,targets);
      lastDice=master;
      addLog(`${attacker.name} utilise ${weapon.name} sur ${targets.length} cible(s) avec un seul jet d’attaque`);
      renderAll();
      showDiceRoll(master,weapon.name.toUpperCase(),()=>inspiringThenPermet(attacker,surrogate,weapon,master,()=>uniReacquisition(attacker,surrogate,weapon,master,()=>offerStrikethrough(attacker,targets,weapon,master,()=>{
        // Livret p.25, étape 6a : Disarm se déclenche après les capacités « après le jet » de l'attaquant.
        resolveDisarmReroll(attacker,surrogate,weapon,master,()=>{
          const results=targets.map(target=>{
            const targetSurrogate=target.weapons?target:{...target,upgrades:{shield:0,speed:0,strength:0},statuses:{slow:false,fracture:false,disarm:false}};
            const result=E.attackResultFromDice(state,attacker,targetSurrogate,weapon,master.dice,{criticalEffectsDisabled:!!master.criticalEffectsDisabled});
            return {target,result,reduction:0};
          });
          attacker.aoeSharedTargets=null;
          const tacticReductions={...(weapon.neutralizeReductionByTarget||{})};
          offerQuickBlock(attacker,results,tacticReductions,()=>{
            results.forEach(entry=>{entry.reduction=tacticReductions[entry.target.id]||0;});
            const offerShieldAt=index=>{
              if(index>=results.length)return applyAll();
              const entry=results[index];
              const reductions={[entry.target.id]:entry.reduction||0};
              offerFederationShield(attacker,entry.target,weapon,entry.result,reductions,()=>{entry.reduction=reductions[entry.target.id]||0;offerShieldAt(index+1);});
            };
            const applyAll=()=>{
              const survivingDefenders=[];
              const queue=[...results];
              // Snapshot Blocking BIT for the entire shared attack. Resolve destroyed RWS
              // before owners return their RWS to supply, so simultaneous kills score both.
              queue.forEach(entry=>{entry.bitReduction=E.blockingBitReduction(state,attacker,entry.target);});
              queue.sort((a,b)=>Number(b.target.entityType==="rws")-Number(a.target.entityType==="rws"));
              const finishAll=()=>{
                renderAll();
                const attackerResponses=availablePostCombat(attacker,"attacker");
                const defenderResponses=survivingDefenders.length?availablePostCombat(survivingDefenders[0],"defender"):[];
                openPostCombatResponses([
                  {cards:attackerResponses,role:"attacker",responders:[attacker]},
                  {cards:defenderResponses,role:"defender",responders:survivingDefenders}
                ],attacker,survivingDefenders[0]||surrogate,0,()=>{
                  attacker.lastAoeTargets=null;
                  renderAll();
                  offerOmegaPsycommuMove(attacker,master,()=>offerHackingSystem(attacker,()=>{finishDefeatedActiveActivation(attacker,"Sacrificial Overload");options.onComplete?.();}));
                });
              };
              const applyNext=()=>{
                const entry=queue.shift();
                if(!entry){finishAll();return;}
                const {target,result,reduction}=entry;
                if(!target.weapons){
                  const impact=damageGarrison(attacker,target,reducedAttackDamage(attacker,target,Math.max(0,result.damage-(reduction||0)),entry.bitReduction||0),weapon.name);
                  if(result.damage>0)playDamageFeedback({to:{q:impact.q,r:impact.r},garrison:true,destroyed:impact.destroyed});
                  applyNext();return;
                }
                // Critique d'état : avant les Dégâts (livret p.25, étape 7), sauf « [After Combat Damage] » imprimé sur
                // la carte (240mm du Guncannon PA01) : la Fracture vaut alors pour la prochaine attaque, pas celle-ci.
                const lateCritical=weapon.criticalTiming==="afterCombatDamage";
                const applyStatusCritical=()=>{if(!criticalEffectsActive(result)||target.zone!=="board")return;if(weapon.critical==="fracture")applyDebuff(target,"fracture");if(weapon.critical==="disarm")applyDebuff(target,"disarm");};
                if(!lateCritical)applyStatusCritical();
                const amount=reducedAttackDamage(attacker,target,Math.max(0,result.damage-(reduction||0)),entry.bitReduction||0);
                const impact={q:target.q,r:target.r};
                const applied=E.applyDamage(target,amount,{sourceType:"attack"});noteAttackDamage(attacker,target,applied);
                if(lateCritical&&target.hp>0)applyStatusCritical();
                addLog(`${weapon.name} : ${target.name} subit ${applied.taken} Dégâts${applied.fractured?" (Fracture +3)":""}`);
                resolveUnitDefeatWithTactics(target,attacker.team,defeated=>{
                  if(!defeated&&target.zone==="board")survivingDefenders.push(target);
                  if(result.damage>0)playDamageFeedback({to:impact,targetUnitId:target.id,destroyed:defeated});
                  applyNext();
                },attacker);
              };
              applyNext();
            };
            offerShieldAt(0);
          });
        });
      }))),{sharedThreshold:true,aoeDisplay:master.aoeDisplay,manualClose:!isAiTeam(attacker.team),aiRoll:isAiTeam(attacker.team)});
    });
  }

  function resolveGarrisonAttack(attacker,garrison,weapon,options={}) {
    options=uniScopedOptions(attacker,[garrison],options);
    // Garrison attacks use the same Before/After Attack Roll Tactic windows as Unit attacks.
    if(!options.attackCommitted)weapon={...weapon};
    if(!options.attackCommitted)weapon=consumeCriticalOverdrive(attacker,weapon);
    const committedOptions=options.attackCommitted?options:{...options,attackCommitted:true};
    if(!options.attackCommitted){
      clearAdvanceUndo(attacker);
      if(!options.free){state.activation.actionUsed=true;payTimeline(attacker,attackTimelineCost(attacker,weapon));}
      attacker.nextAttackDiscount=0;attacker.lastShotBonus=false;
      if(weapon.id==="tail-blade")attacker.attackedWithTailBlade=true;
      attacker.lastWeaponTimeline=weapon.timeline;attacker.attackDamagedIds=[];attacker.lastWeaponEffect=weapon.effect||null;
      if(attacker.nextAttackStrength||attacker.nextAttackIgnoreLos)attacker.nextAttackSpent=true;
      if(weapon.id==="oggo-120mm-machine-gun"){attacker.attackedWithMachineGun=true;attacker.machineGunTargetId=(typeof defender!=="undefined"?defender?.id:null)??null;}
    }
    const garrisonPresent=()=>garrison.entityType==="rws"?garrison.zone==="board":state.garrisons.some(item=>item.id===garrison.id);
    if(weapon.preAttack==="pull1"&&!committedOptions.pullResolved){
      return beginPullToward(attacker,garrison,()=>resolveGarrisonAttack(attacker,garrison,weapon,{...committedOptions,pullResolved:true}),weapon.name);
    }
    if(state?.status!=="playing"||attacker.zone!=="board"||!garrisonPresent()){
      if(committedOptions.onComplete)committedOptions.onComplete();
      return false;
    }
    const from={q:attacker.q,r:attacker.r};
    const to={q:garrison.q,r:garrison.r};
    playAttackTargetingFx({from,to,team:attacker.team,garrison:true,onComplete:()=>{
      if(state?.status!=="playing"||attacker.zone!=="board"||!garrisonPresent()){
        if(committedOptions.onComplete)committedOptions.onComplete();
        return;
      }
      const declaredDefenders=[garrison];
      offerBeforeAttackRollTactics(attacker,declaredDefenders,weapon,canContinue=>{
        const replacement=declaredDefenders[0];
        if(canContinue&&replacement?.weapons&&replacement!==garrison){
          resolveAttack(attacker,replacement,weapon,{...committedOptions,beforeRollResolved:true,pullResolved:true});return;
        }
        if(!canContinue||attacker.zone!=="board"||!garrisonPresent()){
          addLog(`${weapon.name} : l’attaque sur la Garnison se termine avant le jet d’attaque`);renderAll();
          if(committedOptions.onComplete)committedOptions.onComplete();
          return;
        }
        const surrogate={...garrison,upgrades:{shield:0,speed:0,strength:0},statuses:{slow:false,fracture:false,disarm:false}};
        const result=E.rollAttack(state,attacker,surrogate,weapon);
        lastDice=result;
        renderAll();
        showAttackDiceRoll(result,weapon,weapon.name,()=>{
          offerAnotherTimeline(attacker,surrogate,weapon,result,()=>{
            offerNewtypeReroll(attacker,surrogate,weapon,result,()=>{
              offerWeaponAfterRollEffect(attacker,surrogate,weapon,()=>{
                deferDisarmReroll(attacker,surrogate,weapon,result,()=>{
                  const reductions={};
                  offerAfterAttackRollTactics(attacker,garrison,weapon,result,reductions,()=>offerFederationShield(attacker,garrison,weapon,result,reductions,()=>{
                    const dealDamageAndFinish=()=>{
                      if(!garrisonPresent()){
                        renderAll();
                        resolveAfterCombatCritical(attacker,garrison,weapon,result,()=>offerOmegaPsycommuMove(attacker,result,()=>offerHackingSystem(attacker,()=>{if(committedOptions.onComplete)committedOptions.onComplete();})));
                        return;
                      }
                      const splashPlan=weapon.effect==="splash"?planSplashDamage(attacker,garrison,weapon,result,reductions):null;
                      const impact=damageGarrison(attacker,garrison,reducedAttackDamage(attacker,garrison,Math.max(0,result.damage-(reductions[garrison.id]||0))),`${attacker.name} utilise ${weapon.name}`);
                      resolveSplashDamage(attacker,garrison,weapon,result,reductions,()=>{
                        renderAll();
                        if(result.damage>0)playResolvedAttackFeedback({attacker,weapon,result,from,to:{q:impact.q,r:impact.r},garrison:true,destroyed:impact.destroyed});
                        resolveAfterCombatCritical(attacker,garrison,weapon,result,()=>{
                          const attackerResponses=availablePostCombat(attacker,"attacker");
                          openPostCombatResponses([
                            {cards:attackerResponses,role:"attacker",responders:[attacker]}
                          ],attacker,garrison,0,()=>offerOmegaPsycommuMove(attacker,result,()=>offerHackingSystem(attacker,()=>{finishDefeatedActiveActivation(attacker,"Sacrificial Overload");if(committedOptions.onComplete)committedOptions.onComplete();})));
                        });
                      },splashPlan);
                    };
                    if(criticalEffectsActive(result)&&weapon.criticalTiming!=="afterCombatDamage")applyCritical(attacker,garrison,weapon,result,dealDamageAndFinish);
                    else dealDamageAndFinish();
                  }));
                });
              });
            });
          });
        });
      });
    }});
    return true;
  }

  function damageGarrison(source,garrison,amount,label) {
    if(amount>0&&Array.isArray(source?.attackDamagedIds)&&!source.attackDamagedIds.includes(garrison.id))source.attackDamagedIds.push(garrison.id);
    const q=garrison.q,r=garrison.r;
    if(garrison.entityType==="rws"){
      if(garrison.zone!=="board")return {damage:0,destroyed:false,q,r};
      const damage=Math.max(0,amount);garrison.hp=Math.max(0,garrison.hp-damage);
      const destroyed=E.defeatRws(state,garrison);addLog(`${label} : ${garrison.name} subit ${damage} Dégâts${destroyed?" · retour du RWS (+2 PV)":""}`);return {damage,destroyed,q,r};
    }
    const damage=Math.max(0,amount);
    garrison.hp=Math.max(0,garrison.hp-damage);
    if(garrison.kyciliaPost){
      // Operation Star One : poste de commandement de Kycilia (10 HP). Détruit : 10 PV en Phase 1, 5 PV en Phase 2.
      addLog(`${label} : le poste de commandement de Kycilia subit ${damage} Dégâts (${garrison.hp}/${garrison.maxHp})`);
      const destroyed=garrison.hp===0;
      if(destroyed){
        const vp=state.phase===1?10:5,scoringTeam=garrison.team==="fed"?"zeon":"fed";
        state.garrisons=state.garrisons.filter(g=>g.id!==garrison.id);state.vp[scoringTeam]+=vp;
        addLog(`Poste de commandement de Kycilia détruit — ${teamMeta(scoringTeam).short} +${vp} PV`);
        E.noteMatchEvent(state,{kind:"post",team:scoringTeam,unit:source?.name||"",vp});
      }
      return {damage,destroyed,q,r};
    }
    addLog(`${label} : ${garrison.team===source.team?"la Garnison alliée":"la Garnison ennemie"} subit ${damage} Dégâts`);
    const destroyed=garrison.hp===0;
    if(destroyed){
      const vp=D.rules.garrison?.defeatVp ?? D.rules.rescue.vp;
      state.garrisons=state.garrisons.filter(g=>g.id!==garrison.id);
      // A defeated Garrison always awards its VP to the opposing player, including
      // collision damage caused during the owner's own Push.
      const scoringTeam=garrison.team==="fed"?"zeon":"fed";
      state.vp[scoringTeam]+=vp;
      if(!state.destroyedGarrisons)state.destroyedGarrisons={fed:0,zeon:0};
      state.destroyedGarrisons[scoringTeam]=(state.destroyedGarrisons[scoringTeam]||0)+1;
      addLog(`Garnison détruite — ${teamMeta(scoringTeam).short} +${vp} PV`);
      E.noteMatchEvent(state,{kind:"garrison",team:scoringTeam,unit:source?.name||"",vp});
      if(source?.id==="mechazawa"&&garrison.team!==source.team)queueHackingSystem(source.team);
    }
    return {damage,destroyed,q,r};
  }



  // Unités ayant subi des Dégâts de l'attaque en cours (Sayla's Encouragement, Crowd Control…).
  function noteAttackDamage(attacker,target,applied){recordCombatStat(attacker,target,applied);if(applied?.taken>0&&target?.weapons&&attacker?.weapons)target.lastHitBy=attacker.id;if(applied?.taken>0&&Array.isArray(attacker?.attackDamagedIds)&&target&&!attacker.attackDamagedIds.includes(target.id))attacker.attackDamagedIds.push(target.id);}
  // Bilan par Unité pour l'image de fin de partie : Dégâts infligés en attaque et Unités ennemies détruites.
  function recordCombatStat(attacker,target,applied){
    if(!state||!attacker?.weapons||!target||!(applied?.taken>0))return;
    const stats=(state.unitStats||={});const entry=(stats[attacker.id]||={damage:0,kills:0});
    entry.damage+=applied.taken;if(target.weapons&&!target.entityType&&target.hp<=0)entry.kills+=1;
    if(target.weapons&&!target.entityType){const hit=(stats[target.id]||={damage:0,kills:0});hit.taken=(hit.taken||0)+applied.taken;}
  }
  function applyUnitDamagePending(source,target,amount,label,sourceType="direct") {
    if(sourceType==="collision"&&amount>0&&source?.veteranSwing){amount+=1;addLog("Veteran Swing : Dégâts de collision +1");}
    if(sourceType!=="attack"&&amount>0&&E.judgementOfZeonBonus(state,source,target)){amount+=1;addLog(`Judgement of Zeon : ${label} inflige 1 Dégât de plus`);}
    const to={q:target.q,r:target.r};
    const applied=E.applyDamage(target,amount,{sourceType});
    if(sourceType==="attack")noteAttackDamage(source,target,applied);
    if(applied.blocked)addLog(`${label} : le Bouclier de ${target.name} bloque ${applied.blocked} Dégâts`);
    addLog(`${label} : ${target.name} subit ${applied.taken} Dégâts${applied.fractured?" (Fracture +3)":""}`);
    const scoringTeam=source?.team&&source.team!==target.team?source.team:(target.team==="fed"?"zeon":"fed");
    return {source,target,label,sourceType,to,scoringTeam,...applied};
  }

  function resolvePendingUnitDamage(pending,onComplete=()=>{}) {
    if(!pending?.target){onComplete({...pending,defeated:false});return;}
    const {target,to,scoringTeam}=pending;
    resolveUnitDefeatWithTactics(target,scoringTeam,defeated=>{
      if(pending.taken>0)playDamageFeedback({to,targetUnitId:target.id,destroyed:defeated});
      renderAll();
      const finished=()=>onComplete({...pending,defeated,to});
      // PA01 — Sayla's Encouragement : « After an allied unit is dealt Damage » (tous Dégâts, pas seulement en combat ;
      // les Dégâts d'attaque passent par dxSaylasEncouragement) : l'Unité gagne 2 Énergies.
      const done=()=>{
        const ally=target.team;
        if(pending.sourceType==="attack"||!(pending.taken>0)||defeated||target.zone!=="board"||!target.weapons||target.entityType||!state.hands?.[ally]?.includes("saylas-encouragement")||!responseCardReady(ally,"saylas-encouragement")){finished();return;}
        openResponse([getTactic("saylas-encouragement",ally)],played=>{useResponse(played);closeModal();target.energy+=2;addLog(`Sayla’s Encouragement : ${target.name} gagne 2 Énergies`);renderAll();finished();},finished);
      };
      // DX01 — Colony Suppression : après des Dégâts hors combat (capacités, cartes, collisions — glossaire du livret)
      // subis par une Unité ennemie qui survit, elle subit Fracture et Ralenti.
      const suppressor=target?.team==="fed"?"zeon":"fed";
      const offer=pending.sourceType!=="attack"&&pending.taken>0&&!defeated&&target?.weapons&&!target.entityType&&target.zone==="board"
        &&!(target.statuses?.fracture&&target.statuses?.slow)&&responseCardReady(suppressor,"colony-suppression");
      if(!offer){done();return;}
      openResponse([getTactic("colony-suppression",suppressor)],played=>{useResponse(played);closeModal();applyDebuff(target,"fracture");applyDebuff(target,"slow");addLog(`Colony Suppression : ${target.name} subit Fracture et Ralenti`);renderAll();done();},done);
    });
  }

  function damageUnitResolved(source,target,amount,label,sourceType="direct",onComplete=()=>{}) {
    const pending=applyUnitDamagePending(source,target,amount,label,sourceType);
    resolvePendingUnitDamage(pending,onComplete);
    return {...pending,pendingDefeat:target.hp<=0};
  }

  function damageUnitsResolved(entries,onComplete=()=>{}) {
    const queue=[...(entries||[])];
    const next=()=>{
      const entry=queue.shift();
      if(!entry){onComplete();return;}
      const {source,target,amount,label,sourceType="direct"}=entry;
      if(!target||target.zone!=="board"){next();return;}
      damageUnitResolved(source,target,amount,label,sourceType,()=>next());
    };
    next();
  }

  function reducedAttackDamage(attacker,defender,amount,bitReduction=E.blockingBitReduction(state,attacker,defender)){
    const prevented=Math.min(Math.max(0,amount),bitReduction);
    if(prevented>0)addLog(`Blocking BIT · ${defender.name||"Garnison"} : Dégâts -${prevented}`);
    return Math.max(0,amount-prevented);
  }

  function destroyUpgradeToken(target,type,label) {
    if(!type||!target?.upgrades||target.upgrades[type]<=0)return false;
    target.upgrades[type]-=1;
    if(type==="shield")target.inactiveShields=Math.min(target.inactiveShields||0,target.upgrades.shield);
    addLog(`${label} : ${target.name} perd 1 Amélioration ${({shield:"BOUCLIER",speed:"VITESSE",strength:"FORCE"})[type]||type.toUpperCase()}`);
    return true;
  }

  function offerWeaponAfterRollEffect(attacker,defender,weapon,onComplete=()=>{}) {
    dxVeteranSwing(attacker,defender,weapon,lastDice,()=>dxNewtypeReflexes(attacker,defender,weapon,lastDice,()=>dxInspiringPresence(attacker,defender,weapon,lastDice,()=>exPermet(attacker,defender,weapon,lastDice,()=>{if(state.hands?.[attacker.team]?.includes("target-reacquisition"))uniReacquisition(attacker,defender,weapon,lastDice,()=>offerWeaponAfterRollEffectCore(attacker,defender,weapon,onComplete));else offerWeaponAfterRollEffectCore(attacker,defender,weapon,onComplete);}))));
  }
  function offerWeaponAfterRollEffectCore(attacker,defender,weapon,onComplete=()=>{},checkmateDone=false) {
    // Checkmate (Char's Zaku II) : « [After Attack Roll] Destroy 1 Upgrade on the target » — avant les Dégâts.
    if(!checkmateDone&&attacker?.destroyUpgradeAfterAttack&&defender?.weapons){offerCheckmateUpgrade(attacker,defender,()=>offerWeaponAfterRollEffectCore(attacker,defender,weapon,onComplete,true));return;}
    // « [After Attack Roll] Deactivate all Shield Upgrades on the target » (Beam Saber de Gundam, Beam Arquebus
    // de Pharact / Corax) : avant les Dégâts, donc les Boucliers ne protègent pas de cette attaque.
    if(weapon.effect==="disableAllShields"){
      if(defender.upgrades?.shield>0){defender.inactiveShields=defender.upgrades.shield;addLog(`${weapon.name} : toutes les Améliorations Bouclier sont désactivées`);renderAll();}onComplete();return;
    }
    if(weapon.effect==="moveToward1"){
      const started=startMoveFor(attacker,1,0,"Shackle Claw",moved=>afterUnitMove(attacker,"weapon",onComplete,moved),{ignoreElevation:true,ignoreWater:true,allowStay:true,destinationFilter:h=>E.distance(h,defender)<E.distance(attacker,defender)});
      if(!started)onComplete();else {mode.required=true;renderAll();if(isAiTeam(attacker.team))scheduleAiResolveMode();}return;
    }
    if(weapon.critical==="extraDice2"&&!lastDice?.disarmedPending&&criticalEffectsActive(lastDice)&&!lastDice.extraDiceResolved){
      const previousDiceCount=lastDice.dice.length;
      lastDice.extraDiceResolved=true;
      E.addAttackDice(state,attacker,defender,weapon,lastDice,2);
      addLog(`Critique ${weapon.name} : lancez 2 dés supplémentaires`);
      renderAll();appendDiceRoll(lastDice,previousDiceCount,`${weapon.name.toUpperCase()} · DÉS SUPPLÉMENTAIRES`,onComplete,{manualClose:!isAiTeam(attacker.team),aiRoll:isAiTeam(attacker.team)});return;
    }
    if(weapon.effect==="shieldBreak"){
      if(defender.upgrades?.shield>0)destroyUpgradeToken(defender,"shield",weapon.name);
      onComplete();return;
    }
    // PA01 Gundam — Toss Away (RESPONSE, Énergie 1) : après son jet d'attaque, pousse la cible de 2 cases.
    if((attacker?.originalId||attacker?.id)==="pa-gundam"&&attacker.energy>=1&&!weapon.tossAwayOffered&&defender&&(defender.zone==="board"||state.garrisons.some(g=>g.id===defender.id))&&!E.responsesBlocked(attacker,[defender],attacker.team)){
      weapon.tossAwayOffered=true;
      const again=()=>offerWeaponAfterRollEffectCore(attacker,defender,weapon,onComplete);
      exChoose(attacker.team,[{name:`Pousser ${defender.name||"la Garnison"} de 2 cases · Énergie 1`}],"RÉACTION D’UNITÉ // TOSS AWAY",()=>{attacker.energy-=1;addLog(`Toss Away : ${attacker.name} pousse ${defender.name||"la Garnison"} de 2 cases`);beginPushDirection(attacker,defender,2,again,"Toss Away");},again,x=>x.name,()=>0);
      return;
    }
    // DX01 Guncannon Beam Rifle : [After Attack Roll] Push 2 the target.
    if(weapon.effect==="pushAfterRoll2"){
      if(defender&&(defender.zone==="board"||state.garrisons.some(g=>g.id===defender.id)))beginPushDirection(attacker,defender,2,()=>onComplete(),weapon.name);else onComplete();
      return;
    }
    if(weapon.effect!=="destroyUpgrade"){onComplete();return;}
    const choices=["shield","speed","strength"].filter(type=>defender.upgrades?.[type]>0);
    if(!choices.length){addLog(`${weapon.name} : la cible n’a aucun jeton Amélioration à détruire`);onComplete();return;}
    if(choices.length===1){destroyUpgradeToken(defender,choices[0],weapon.name);renderAll();onComplete();return;}
    if(isAiTeam(attacker.team)){
      const selected=A.chooseUpgrade(defender,false);
      destroyUpgradeToken(defender,choices.includes(selected)?selected:choices[0],weapon.name);renderAll();onComplete();return;
    }
    const modal=ensureModal();
    modal.innerHTML=`<div class="modal-card"><span class="eyebrow">${weapon.name.toUpperCase()} // APRÈS LE JET D’ATTAQUE</span><h2>Choisissez le jeton Amélioration à détruire</h2><p>${defender.name} a plusieurs types d’Amélioration — ${weapon.name} peut en détruire 1</p><div class="modal-actions">${choices.map(type=>`<button class="primary-btn" data-weapon-upgrade="${type}">${({shield:"BOUCLIER",speed:"VITESSE",strength:"FORCE"})[type]||type.toUpperCase()} · ${defender.upgrades[type]}</button>`).join("")}</div></div>`;
    modal.classList.add("show");lockResolutionModal(modal);
    modal.querySelectorAll("[data-weapon-upgrade]").forEach(button=>button.addEventListener("click",()=>{
      destroyUpgradeToken(defender,button.dataset.weaponUpgrade,weapon.name);closeModal();renderAll();onComplete();
    }));
  }

  function beginPullToward(attacker,defender,onComplete=()=>{},label="Tail Blade") {
    if(attacker?.team!==defender?.team&&E.entrenchedUnit(state,defender)){addLog(`Entrenched : ${defender.name} ne peut pas être déplacé par un ennemi`);renderAll();onComplete();return;}
    const isGarrison=()=>state.garrisons.some(garrison=>garrison.id===defender.id);
    const isUnit=()=>defender.zone==="board";
    const targetPresent=()=>isUnit()||isGarrison();
    const targetName=()=>defender.name||`Garnison ${teamMeta(defender.team).short}`;
    const options=E.pullDirectionOptions(state,attacker,defender);
    const finish=()=>{mode=null;menuOpen=false;renderAll();onComplete();};
    if(!options.length){addLog(`${label} : aucune case plus proche de l’attireur — Attirer 0, l’attaque continue`);finish();return true;}
    const collide=step=>{
      const targetPos={q:defender.q,r:defender.r};
      const movingWasGarrison=isGarrison();
      if(isUnit()&&E.dropObjective(state,defender)&&state.activeUnitId===defender.id)state.activation.droppedObjective=true;
      const movingName=targetName();
      const pulledPending=movingWasGarrison
        ? null
        : applyUnitDamagePending(attacker,defender,2,"Collision (Attirer)","collision");
      const pulledGarrison=movingWasGarrison
        ? {garrison:true,...damageGarrison(attacker,defender,2,"Collision (Attirer)")}
        : null;
      const collidedPending=step.unit
        ? applyUnitDamagePending(attacker,step.unit,2,"Collision (Attirer)","collision")
        : null;
      const collidedGarrison=step.garrison
        ? damageGarrison(attacker,step.garrison,2,"Collision (Attirer)")
        : null;
      const finishCollision=()=>{
        const pulledAmount=pulledPending?.taken??pulledGarrison?.damage??0;
        if(step.unit){
          addLog(`${label} : ${movingName} percute ${step.unit.name} — ${movingName} subit ${pulledAmount} Dégâts, ${step.unit.name} subit ${collidedPending?.taken??0} Dégâts`);
        }else if(step.garrison){
          addLog(`${label} : ${movingName} percute une Garnison — ${movingName} subit ${pulledAmount} Dégâts, la Garnison subit ${collidedGarrison?.damage??0} Dégâts`);
          if(collidedGarrison)playDamageFeedback({to:{q:collidedGarrison.q,r:collidedGarrison.r},garrison:true,destroyed:collidedGarrison.destroyed});
        }else if(step.base){
          addLog(`${label} : ${movingName} percute la Base de ${teamMeta(step.base.team).short} — subit ${pulledAmount} Dégâts`);
        }else{
          addLog(`${label} : ${movingName} percute un relief — subit ${pulledAmount} Dégâts`);
        }
        if(movingWasGarrison)playDamageFeedback({to:targetPos,garrison:true,destroyed:!state.garrisons.some(garrison=>garrison.id===defender.id)});
        finish();
      };
      const resolveCollided=()=>{
        if(collidedPending)resolvePendingUnitDamage(collidedPending,finishCollision);
        else finishCollision();
      };
      if(pulledPending)resolvePendingUnitDamage(pulledPending,resolveCollided);
      else resolveCollided();
    };
    const choose=hex=>{
      const option=options.find(candidate=>candidate.q===hex.q&&candidate.r===hex.r);
      if(!option){finish();return;}
      const step=E.forcedPushStep(state,defender,option.direction);
      if(step.type==="collision"){collide(step);return;}
      // Board edge and other blocked steps simply stop forced movement with no Damage.
      if(step.type!=="move"){finish();return;}
      if(isUnit()&&E.dropObjective(state,defender)&&state.activeUnitId===defender.id)state.activation.droppedObjective=true;
      defender.lastMovePath=[{q:defender.q,r:defender.r},{q:step.q,r:step.r}];defender.q=step.q;defender.r=step.r;
      addLog(`${label} : ${targetName()} est attiré de 1 case`);
      mode=null;menuOpen=false;renderAll();
      if(isUnit()&&defender.entityType!=="rws")afterUnitMove(defender,"pull",onComplete,true);else onComplete();
    };
    if(isAiTeam(attacker.team)){
      const choice=A.choosePullDirection?.(state,attacker,defender,options,E)||null;
      if(!choice||choice.score<=0){addLog(`IA · ${attacker.name} choisit Attirer 0`);finish();return true;}
      choose(choice);return true;
    }
    mode={type:"pull-target",unitId:attacker.id,targets:new Set(options.map(hex=>E.key(hex.q,hex.r))),hint:`${label} : choisissez une case plus proche de 1 de l’attireur, ou Attirer 0 · Collision uniquement contre relief/Unité/Garnison/Base`,callback:choose,required:true,canStop:true,stopCallback:()=>{addLog(`${label} : Attirer 0 choisi — la cible ne bouge pas`);finish();}};
    menuOpen=true;renderAll();return true;
  }

  function resolveAttack(attacker,defender,weapon,options={}) {
    options=uniScopedOptions(attacker,[defender],options);
    // Clone the printed weapon for this declared attack so temporary Tactic modifiers
    // never leak into later attacks from the Unit card.
    if(!options.attackCommitted)weapon={...weapon};
    if(!options.attackCommitted)weapon=consumeCriticalOverdrive(attacker,weapon);
    const committedOptions=options.attackCommitted?options:{...options,attackCommitted:true};
    if(!options.attackCommitted){
      clearAdvanceUndo(attacker);
      if(!options.free){
        state.activation.actionUsed=true;
        payTimeline(attacker,attackTimelineCost(attacker,weapon));
      }
      attacker.nextAttackDiscount=0;
      if(weapon.id==="tail-blade")attacker.attackedWithTailBlade=true;
      attacker.lastWeaponTimeline=weapon.timeline;attacker.attackDamagedIds=[];attacker.lastWeaponEffect=weapon.effect||null;
      if(attacker.nextAttackStrength||attacker.nextAttackIgnoreLos)attacker.nextAttackSpent=true;
      if(weapon.id==="oggo-120mm-machine-gun"){attacker.attackedWithMachineGun=true;attacker.machineGunTargetId=(typeof defender!=="undefined"?defender?.id:null)??null;}
    }
    if(weapon.preAttack==="pull1"&&!committedOptions.pullResolved){
      return beginPullToward(attacker,defender,()=>resolveAttack(attacker,defender,weapon,{...committedOptions,pullResolved:true}),weapon.name);
    }
    if(state?.status!=="playing"||attacker.zone!=="board"||defender.zone!=="board"){
      if(attacker.zone==="reserve"&&finishDefeatedActiveActivation(attacker,`${weapon.name} · Collision (Attirer)`))return false;
      if(committedOptions.onComplete)committedOptions.onComplete();
      return false;
    }
    const from={q:attacker.q,r:attacker.r};
    const to={q:defender.q,r:defender.r};
    playAttackTargetingFx({from,to,team:attacker.team,onComplete:()=>{
      if(state?.status!=="playing"||attacker.zone!=="board"||defender.zone!=="board"){
        if(committedOptions.onComplete)committedOptions.onComplete();
        return;
      }
      const declaredDefenders=[defender];
      const beforeRoll=callback=>committedOptions.beforeRollResolved?callback(true):offerBeforeAttackRollTactics(attacker,declaredDefenders,weapon,callback);
      beforeRoll(canContinue=>{
        defender=declaredDefenders[0];
        if(!canContinue||state?.status!=="playing"||attacker.zone!=="board"||defender.zone!=="board"){
          addLog(`${weapon.name} : l’attaque se termine avant le jet d’attaque`);renderAll();
          if(committedOptions.onComplete)committedOptions.onComplete();
          return;
        }
        const result=E.rollAttack(state,attacker,defender,weapon);
        lastDice=result;
        pendingAttack={attacker,defender,weapon,result,reductions:{...(weapon.neutralizeReductionByTarget||{})},continuation:options.onComplete||null};
        const attackRecord=pendingAttack;
        addLog(`${attacker.name} utilise ${weapon.name} : ${result.hits} Touche(s) · ${result.criticals} Critique(s)`);
        renderAll();
        showAttackDiceRoll(result,weapon,weapon.name,()=>offerAnotherTimeline(attacker,defender,weapon,result,()=>offerNewtypeReroll(attacker,defender,weapon,result,()=>offerWeaponAfterRollEffect(attacker,defender,weapon,()=>deferDisarmReroll(attacker,defender,weapon,result,()=>{
          // Le garde-fou de l'IA peut abandonner une attaque bloquée (pendingAttack remis à zéro) : sa suite ne doit pas s'exécuter.
          if(pendingAttack!==attackRecord)return;
          offerAfterAttackRollTactics(attacker,defender,weapon,result,attackRecord.reductions,()=>offerFederationShield(attacker,defender,weapon,result,attackRecord.reductions,finishAttack));
        })))));
      });
    }});
  }

  function offerCheckmateUpgrade(attacker,defender,onComplete=()=>{}) {
    if(!attacker?.destroyUpgradeAfterAttack||defender?.zone!=="board"){onComplete();return;}
    const choices=["shield","speed","strength"].filter(type=>defender.upgrades?.[type]>0);
    if(!choices.length){addLog("Checkmate : la cible n’a aucune Amélioration à détruire");onComplete();return;}
    const apply=type=>{destroyUpgradeToken(defender,type,"Checkmate");closeModal();renderAll();onComplete();};
    if(choices.length===1){apply(choices[0]);return;}
    if(isAiTeam(attacker.team)){
      const selected=A.chooseUpgrade(defender,false);
      apply(choices.includes(selected)?selected:choices[0]);return;
    }
    const modal=ensureModal();
    modal.innerHTML=`<div class="modal-card"><span class="eyebrow">CHECKMATE // APRÈS LE JET D’ATTAQUE</span><h2>Choisissez l’Amélioration à détruire</h2><p>${defender.name} — Checkmate détruit 1 Amélioration de la cible</p><div class="modal-actions">${choices.map(type=>`<button class="primary-btn" data-checkmate-upgrade="${type}">${({shield:"BOUCLIER",speed:"VITESSE",strength:"FORCE"})[type]||type.toUpperCase()} · ${defender.upgrades[type]}</button>`).join("")}</div></div>`;
    modal.classList.add("show");lockResolutionModal(modal);
    modal.querySelectorAll("[data-checkmate-upgrade]").forEach(button=>button.addEventListener("click",()=>apply(button.dataset.checkmateUpgrade)));
  }

  function finishAttack() {
    closeModal();
    if (!pendingAttack) return;
    const {attacker,defender,weapon,result,reductions={},continuation=null}=pendingAttack;
    const from={q:attacker.q,r:attacker.r};
    const to={q:defender.q,r:defender.r};
    const dealDamageAndFinish=()=>{
      let applied={incoming:0,blocked:0,taken:0,fractured:false};
      const afterSplash=()=>{
        
        pendingAttack=null;
        resolveUnitDefeatWithTactics(defender,attacker.team,defeated=>{
          if (attacker.lastShotBonus) {
            if (defeated) {
              grantUpgrade(attacker,"strength",1);
              addLog(`Last Shot Counts : ${attacker.name} reçoit 1 Amélioration Force supplémentaire`);
            }
            attacker.lastShotBonus=false;
          }
          const continueAfterCheckmate=()=>{
            renderAll();
            if(result.damage>0)playResolvedAttackFeedback({attacker,weapon,result,from,to,targetUnitId:defender.id,destroyed:defeated});
            resolveAfterCombatCritical(attacker,defender,weapon,result,()=>{
              const defenderResponders=defeated?[]:[defender].filter(unit=>unit.zone==="board");
              const defenderResponses=defenderResponders.length?availablePostCombat(defenderResponders[0],"defender"):[];
              const attackerResponses=availablePostCombat(attacker,"attacker");
              openPostCombatResponses([
                {cards:attackerResponses,role:"attacker",responders:[attacker]},
                {cards:defenderResponses,role:"defender",responders:defenderResponders}
              ],attacker,defender,0,()=>{
                offerOmegaPsycommuMove(attacker,result,()=>offerHackingSystem(attacker,()=>{
                  finishDefeatedActiveActivation(attacker,"Réaction de combat");
                  if(continuation)continuation();
                }));
              });
            });
          };
          continueAfterCheckmate();
        },attacker);
      };
      if(defender.zone==="board"){
        const splashPlan=weapon.effect==="splash"?planSplashDamage(attacker,defender,weapon,result,reductions):null;
        const damage=Math.max(0,result.damage-(reductions[defender.id]||0));
        applied=E.applyDamage(defender,reducedAttackDamage(attacker,defender,damage),{sourceType:"attack"});noteAttackDamage(attacker,defender,applied);
        if (applied.blocked) addLog(`Le Bouclier bloque ${applied.blocked} Dégâts`);
        addLog(`${defender.name} subit ${applied.taken} Dégâts${applied.fractured?" (Fracture +3)":""}`);
        resolveSplashDamage(attacker,defender,weapon,result,reductions,afterSplash,splashPlan);
      } else afterSplash();
    };
    if (criticalEffectsActive(result) && weapon.criticalTiming!=="afterCombatDamage") applyCritical(attacker,defender,weapon,result,dealDamageAndFinish);
    else dealDamageAndFinish();
  }

  function criticalEffectsActive(result) {
    return !!result && result.criticals>0 && !result.criticalEffectsDisabled;
  }

  function offerOmegaPsycommuMove(attacker,result,onComplete=()=>{}) {
    const allowance=Math.max(0,Number(attacker?.omegaPsycommuMove)||0);
    // Omega Psycommu Active keys off the presence of a Critical result, not the
    // weapon's Critical Hit Effect. A Disarmed attack can therefore still trigger it.
    if(!allowance||attacker?.zone!=="board"||!(result?.criticals>0)){onComplete();return false;}
    addLog(`Omega Psycommu Active : ${attacker.name} peut se déplacer jusqu’à ${allowance} case(s)`);
    const started=startMoveFor(attacker,allowance,0,"Omega Psycommu Active",moved=>afterUnitMove(attacker,"omega-psycommu",onComplete,moved),{allowStay:true,returnMenu:"main",onCancel:onComplete});
    if(!started){onComplete();return false;}
    if(isAiTeam(attacker.team))scheduleAiResolveMode();
    return true;
  }

  function resolveAfterCombatCritical(attacker,defender,weapon,result,onComplete=()=>{}) {
    exLockdown(attacker,defender,()=>resolveAfterCombatCriticalCore(attacker,defender,weapon,result,onComplete));
  }
  function resolveAfterCombatCriticalCore(attacker,defender,weapon,result,onComplete=()=>{}) {
    if(criticalEffectsActive(result)&&weapon.critical==="aerialRepeat"&&attacker.zone==="board"){
      const repeat={...attacker.weapons.find(w=>w.id===weapon.id),critical:null,criticalTiming:null,timeline:0};
      const started=beginAttackFor(attacker,repeat,{free:true,required:true,attackAgainPrompt:true,onComplete});
      if(!started)onComplete();else if(isAiTeam(attacker.team))scheduleAiResolveMode();return;
    }
    // Effet [After Combat Damage] qui ne dépend pas d'un Critique (Zaku Bazooka de Char's Zaku II : Sprint à Chronologie 0).
    if(weapon.afterCombat==="dashTimeline0"&&!weapon.afterCombatDone&&attacker.zone==="board"){
      weapon.afterCombatDone=true;
      offerWeaponCriticalFollowUp(attacker,{...weapon,critical:"dashTimeline0",followUpLabel:weapon.name},{criticals:1,criticalEffectsDisabled:false},()=>resolveAfterCombatCriticalCore(attacker,defender,weapon,result,onComplete));
      return;
    }
    if(!criticalEffectsActive(result)||weapon.criticalTiming!=="afterCombatDamage"){onComplete();return;}
    if(weapon.critical==="gainStrength"){applyAttackerCritical(attacker,weapon,result);onComplete();return;}
    if(weapon.critical==="fracture"){
      if(defender?.zone==="board")applyDebuff(defender,"fracture");
      onComplete();return;
    }
    if(weapon.critical==="dashTimeline0"||weapon.critical==="dashRescueTimeline0"){
      offerWeaponCriticalFollowUp(attacker,weapon,result,onComplete);return;
    }
    if(weapon.critical==="move2IgnoreEngagement"){
      addLog(`Critique ${weapon.name} : déplacement de 2 cases en ignorant l’Engagement`);
      const started=startMoveFor(attacker,2,0,`Déplacement Critique ${weapon.name}`,moved=>afterUnitMove(attacker,"critical",onComplete,moved),{allowStay:true,ignoreEngagement:true,onCancel:onComplete});
      if(started&&isAiTeam(attacker.team))scheduleAiResolveMode();
      if(!started)onComplete();
      return;
    }
    if(weapon.critical==="repeatAtTimeline0"&&!attacker.handgunRepeatUsed){
      attacker.handgunRepeatUsed=true;
      addLog("Critique Handguns : 1 attaque supplémentaire aux Handguns pour Chronologie 0");
      const started=beginAttack(weapon,{free:true,required:true,attackAgainPrompt:true,onComplete});
      if(!started)onComplete();
      else if(isAiTeam(attacker.team))scheduleAiResolveMode();
      return;
    }
    if(weapon.critical==="fractureRepeatTimeline0"){
      // Every Progressive Knife Critical applies Fracture. Only the first Critical in
      // this Activation grants the free repeat, preventing an infinite repeat chain.
      if(defender?.zone==="board")applyDebuff(defender,"fracture");
      if(!attacker.progressiveRepeatUsed){
        attacker.progressiveRepeatUsed=true;
        addLog("Critique Progressive Knife : la cible subit Fracture et 1 attaque supplémentaire pour Chronologie 0");
        const started=beginAttack(weapon,{free:true,required:true,attackAgainPrompt:true,onComplete});
        if(!started)onComplete();else if(isAiTeam(attacker.team))scheduleAiResolveMode();
        return;
      }
      addLog("Critique Progressive Knife : la cible subit Fracture (l’attaque supplémentaire ne génère pas de 3e attaque)");
      onComplete();return;
    }
    onComplete();
  }

  function applyCritical(attacker,defender,weapon,result,onComplete=()=>{}) {
    if(!criticalEffectsActive(result)){onComplete();return;}
    if(weapon.critical==="isvaraDamage2"){
      const remote=E.ownRws(state,attacker);if(remote?.zone!=="board"){onComplete();return;}
      const queue=E.allEnemies(state,remote).filter(t=>E.distance(remote,t)===1).sort((a,b)=>Number(b.entityType==="rws")-Number(a.entityType==="rws"));
      const next=()=>{const t=queue.shift();if(!t){onComplete();return;}exDeal(attacker,t,2,"Critique Beam Saber",next);};next();return;
    }
    if(weapon.critical==="destroyUpgradeCrit"&&defender?.weapons&&defender.zone==="board"&&totalUpgrades(defender)>0){addLog(`Critique ${weapon.name} : 1 Amélioration détruite sur ${defender.name}`);destroyBreakingBlowUpgrades(attacker.team,[defender],onComplete);return;}
    if(weapon.critical==="push1"){beginPushDirection(attacker,defender,1,onComplete,`Critique ${weapon.name}`);return;}
    if(weapon.critical==="gainEnergy1"){attacker.energy+=1;addLog(`Critique ${weapon.name} : Énergie +1`);}
    if(weapon.critical==="gainSpeed"){grantUpgrade(attacker,"speed",1);addLog("Critique Beam Rifle : Amélioration Vitesse +1");}
    if (weapon.critical==="slow") applyDebuff(defender,"slow");
    if (weapon.critical==="fracture") applyDebuff(defender,"fracture");
    if (weapon.critical==="disarm") applyDebuff(defender,"disarm");
    if (weapon.critical==="push2") { beginPushDirection(attacker,defender,2,onComplete,"Critique Shoulder Bash"); return; }
    if (weapon.critical==="push1Slow") { applyDebuff(defender,"slow");beginPushDirection(attacker,defender,1,onComplete,`Critique ${weapon.name}`);return; }
    onComplete();
  }

  function applyAttackerCritical(attacker,weapon,result) {
    if (!criticalEffectsActive(result)||weapon.critical!=="gainStrength") return;
    grantUpgrade(attacker,"strength",1);
    addLog(`Critique Beam Saber : ${attacker.name} reçoit 1 Amélioration Force`);
  }

  // Saturated Fire : la seconde cible désignée (au lieu des ennemis adjacents).
  function saturatedExtraTargets(unit,primary){
    return [...E.livingEnemies(state,unit),...state.garrisons.filter(g=>g.team!==unit.team),...E.deployedRws(state).filter(r=>r.team!==unit.team)]
      .filter(t=>t.id!==primary.id&&E.distance(E.attackOrigin(unit),t)<=3&&(E.distance(unit,t)<=1||E.hasLineOfSight(state,unit,t)));
  }
  function chooseSaturatedExtra(unit,primary,done){
    const options=saturatedExtraTargets(unit,primary);
    if(!options.length){addLog("Saturated Fire : aucun ennemi supplémentaire à Portée 3 en ligne de vue");done(null);return;}
    const value=t=>t.weapons?(t.hp<=3?40+(t.vp||0):20-t.hp*.5+(t.vp||0)*.5):t.kyciliaPost?15:12;
    const name=t=>t.name||`Garnison ${teamMeta(t.team).short}`;
    if(isAiTeam(unit.team)){const best=options.slice().sort((a,b)=>value(b)-value(a))[0];addLog(`IA · Saturated Fire vise aussi ${name(best)}`);done(best);return;}
    exChoose(unit.team,options,"SATURATED FIRE · CIBLE SUPPLÉMENTAIRE (MÊME JET)",t=>done(t),()=>done(null),name,value);
  }
  function splashUnitTargets(attacker,target,weapon) {
    if(weapon.saturatedExtraId)return E.livingEnemies(state,attacker).filter(unit=>unit.id===weapon.saturatedExtraId);
    if(weapon.effect!=="splash")return [];
    return E.livingEnemies(state,attacker).filter(unit=>unit.id!==target.id&&E.distance(unit,target)===1);
  }

  function offerFederationShield(attacker,target,weapon,result,reductions,onComplete=()=>{}) {
    // The card protects the defending Unit from this attack. Cracker Grenade's
    // adjacent After Combat Damage is a separate direct-damage effect, not another
    // defending Unit for Earth Federation Shield.
    const owner=target?.team;
    if(E.responsesBlocked(attacker,[target],owner)||!target?.weapons||result.damage<=0||!factionHasTactic(owner,"federation-shield")||!inHand(owner,"federation-shield")||isUsed("federation-shield",owner)||state.activation.tacticUsed[owner]){onComplete();return;}
    const card=getTactic("federation-shield",owner);
    const totalShields=Math.max(0,target.upgrades?.shield||0);
    const inactiveShields=Math.min(totalShields,Math.max(0,target.inactiveShields||0));
    const activeShields=Math.max(0,totalShields-inactiveShields);
    openResponse([card],()=>{useResponse(card);reductions[target.id]=2;closeModal();renderAll();onComplete();},onComplete,{damage:result.damage,effectiveDamage:Math.max(0,result.damage-activeShields),activeShields,hp:target.hp});
  }

  function planSplashDamage(attacker,target,weapon,result,reductions={}) {
    const amount=weapon.splashFull?Math.max(0,result?.damage||0):weapon.critical==="splashDamage1"&&criticalEffectsActive(result)?1:0;
    const adjacentUnits=splashUnitTargets(attacker,target,weapon);
    const extraId=weapon.saturatedExtraId;
    const adjacentGarrisons=state.garrisons.filter(garrison=>garrison.team!==attacker.team&&garrison.id!==target.id&&(extraId?garrison.id===extraId:E.distance(garrison,target)===1));
    const adjacentRemote=E.deployedRws(state).filter(r=>r.team!==attacker.team&&r.id!==target.id&&(extraId?r.id===extraId:E.distance(r,target)===1));
    const entries=[...adjacentRemote,...adjacentGarrisons,...adjacentUnits].map(t=>({target:t,bitReduction:E.blockingBitReduction(state,attacker,t),amount:Math.max(0,amount-(reductions[t.id]||0))}));
    return {entries,adjacentUnits,adjacentGarrisons,adjacentRemote,amount};
  }
  function resolveSplashDamage(attacker,target,weapon,result,reductions={},onComplete=()=>{},plan=null) {
    if(weapon.effect!=="splash"){onComplete({units:[],garrisons:[]});return {units:[],garrisons:[]};}
    // Snapshot prior to the primary hit: the central RWS may already have returned to supply.
    const {entries,adjacentUnits,adjacentGarrisons,adjacentRemote,amount}=plan||planSplashDamage(attacker,target,weapon,result,reductions);
    const queue=[...entries];
    const finish=()=>{
      if(entries.length&&weapon.saturatedExtraId)addLog(`Saturated Fire : le même jet inflige ${amount} Dégâts à la cible supplémentaire`);
      else if(entries.length)addLog(`${weapon.name} : ${amount} Dégâts répartis sur ${entries.length} ennemi(s) autour de la cible`);
      onComplete({units:adjacentUnits,garrisons:adjacentGarrisons,rws:adjacentRemote});
    };
    const next=()=>{
      const entry=queue.shift();if(!entry){finish();return;}
      const unit=entry.target;
      const reducedAmount=reducedAttackDamage(attacker,unit,entry.amount,entry.bitReduction);
      if(!unit.weapons){
        const info=damageGarrison(attacker,unit,reducedAmount,weapon.saturatedExtraId?"Saturated Fire":"Cracker Grenade (zone)");
        if(reducedAmount>0)playDamageFeedback({to:{q:info.q,r:info.r},garrison:true,destroyed:info.destroyed});
        next();return;
      }
      if(unit.zone!=="board"){next();return;}
      // Saturated Fire : le Critique (Désarmement) touche aussi la cible supplémentaire.
      if(weapon.saturatedExtraId&&weapon.critical==="disarm"&&criticalEffectsActive(result)&&unit.statuses){unit.statuses.disarm=true;addLog(`Saturated Fire : ${unit.name} est Désarmé`);}
      damageUnitResolved(attacker,unit,reducedAmount,weapon.saturatedExtraId?"Saturated Fire":"Cracker Grenade (zone)","attack",()=>next());
    };
    next();return {units:adjacentUnits,garrisons:adjacentGarrisons,rws:adjacentRemote};
  }

  function offerWeaponCriticalFollowUp(attacker,weapon,result,onComplete=()=>{}) {
    if(!criticalEffectsActive(result)||attacker.zone!=="board"){onComplete();return;}
    if(["chars-zaku","red-comet-zaku"].includes(attacker.id)&&weapon.critical==="dashTimeline0"){
      const criticalLabel=weapon.followUpLabel||`Critique ${weapon.name}`;
      addLog(`${criticalLabel} : Char’s Zaku II peut faire un Sprint pour Chronologie 0`);
      if(!isAiTeam(attacker.team)){
        const started=beginAdjustableCharDash(attacker,0,`${criticalLabel} Dash`,onComplete,{primaryAction:false,onCancel:onComplete});
        if(!started)onComplete();
        return;
      }
      const started=startMoveFor(attacker,D.rules.dash.distance+1,0,`${criticalLabel} Dash`,moved=>afterUnitMove(attacker,"dash",onComplete,moved),{allowStay:true,returnMenu:"main",onCancel:onComplete});
      if(started)scheduleAiResolveMode();
      if(!started)onComplete();
      return;
    }
    if(attacker.id==="guncannon"&&weapon.critical==="dashRescueTimeline0"){
      addLog("Critique 240mm : Guncannon peut faire un Sprint pour Chronologie 0 puis secourir à Portée 1");
      const started=startMoveFor(attacker,D.rules.dash.distance,0,"240mm Critical Dash",moved=>afterUnitMove(attacker,"dash",()=>offerGuncannonCriticalRescue(attacker,onComplete),moved),{allowStay:true,returnMenu:"main",onCancel:onComplete});
      if(started&&isAiTeam(attacker.team))scheduleAiResolveMode();
      if(!started)onComplete();
      return;
    }
    onComplete();
  }

  function offerGuncannonCriticalRescue(unit,onComplete=()=>{}) {
    if(unit.zone!=="board"||!hasOwnGarrisonInRange(unit,1)){onComplete();return;}
    if(isAiTeam(unit.team)){
      addLog("IA · Critique 240mm : Secours d’une Garnison à Portée 1");
      rescueGarrison(unit,1,false,null,onComplete);
      if(mode?.type==="select-garrison")scheduleAiResolveMode();
      return;
    }
    const modal=ensureModal();
    modal.innerHTML=`<div class="modal-card tactic-confirm-modal"><div class="tactic-confirm-layout"><img class="modal-card-image" src="${unit.card}" alt="Carte d’Unité ${unit.name}"><div><span class="eyebrow">CRITIQUE // APRÈS LE SPRINT</span><h2>240mm Low-Recoil Cannon</h2><p>Secourez une Garnison alliée à Portée 1 pour Chronologie 0, ou ignorez cet effet</p><div class="modal-actions"><button class="primary-btn" id="confirm-critical-rescue">Secourir</button><button class="action-btn" id="skip-critical-rescue">Passer</button></div></div></div></div>`;
    modal.classList.add("show");lockResolutionModal(modal);
    modal.querySelector("#confirm-critical-rescue").addEventListener("click",()=>{closeModal();rescueGarrison(unit,1,false,null,onComplete);});
    modal.querySelector("#skip-critical-rescue").addEventListener("click",()=>{closeModal();renderAll();onComplete();});
  }

  function beginPushDirection(source,target,steps,onComplete=()=>{},label="POUSSÉE") {
    if(source?.team!==target?.team&&E.entrenchedUnit(state,target)){addLog(`Entrenched : ${target.name} ne peut pas être déplacé par un ennemi`);renderAll();onComplete();return;}
    const targetIsGarrison=()=>state.garrisons.some(garrison=>garrison.id===target.id);
    const targetIsUnit=()=>target.zone==="board";
    const targetPresent=()=>targetIsUnit()||targetIsGarrison();
    const targetName=()=>target.name||`Garnison ${teamMeta(target.team).short}`;
    if(!source||!target||!targetPresent()||target.hp<=0){onComplete();return false;}
    let remaining=Math.max(0,steps);
    let movedAny=false;
    const forcedPath=[{q:target.q,r:target.r}];
    let finished=false;
    const finish=()=>{
      if(finished)return;
      finished=true;mode=null;menuOpen=false;renderAll();
      if(movedAny&&targetIsUnit()&&target.entityType!=="rws"){target.lastMovePath=forcedPath;afterUnitMove(target,"push",onComplete,true);}
      else onComplete();
    };
    const collide=step=>{
      const targetPos={q:target.q,r:target.r};
      const movingWasGarrison=targetIsGarrison();
      if(targetIsUnit()&&E.dropObjective(state,target)&&state.activeUnitId===target.id)state.activation.droppedObjective=true;
      const movingName=targetName();
      const pushedPending=movingWasGarrison
        ? null
        : applyUnitDamagePending(source,target,2,"Collision (Pousser)","collision");
      const pushedGarrison=movingWasGarrison
        ? {garrison:true,...damageGarrison(source,target,2,"Collision (Pousser)")}
        : null;
      const collidedPending=step.unit
        ? applyUnitDamagePending(source,step.unit,2,"Collision (Pousser)","collision")
        : null;
      const collidedGarrison=step.garrison
        ? damageGarrison(source,step.garrison,2,"Collision (Pousser)")
        : null;
      const finishCollision=()=>{
        const pushedAmount=pushedPending?.taken??pushedGarrison?.damage??0;
        if(step.unit){
          addLog(`${movingName} percute ${step.unit.name} — ${movingName} subit ${pushedAmount} Dégâts, ${step.unit.name} subit ${collidedPending?.taken??0} Dégâts`);
        }else if(step.garrison){
          addLog(`${movingName} percute une Garnison — ${movingName} subit ${pushedAmount} Dégâts, la Garnison subit ${collidedGarrison?.damage??0} Dégâts`);
          if(collidedGarrison)playDamageFeedback({to:{q:collidedGarrison.q,r:collidedGarrison.r},garrison:true,destroyed:collidedGarrison.destroyed});
        }else if(step.base){
          addLog(`${movingName} percute la Base de ${teamMeta(step.base.team).short} — subit ${pushedAmount} Dégâts`);
        }else{
          addLog(`${movingName} percute un relief — subit ${pushedAmount} Dégâts`);
        }
        if(movingWasGarrison)playDamageFeedback({to:targetPos,garrison:true,destroyed:!state.garrisons.some(garrison=>garrison.id===target.id)});
        finish();
      };
      const resolveCollided=()=>{
        if(collidedPending)resolvePendingUnitDamage(collidedPending,finishCollision);
        else finishCollision();
      };
      if(pushedPending)resolvePendingUnitDamage(pushedPending,resolveCollided);
      else resolveCollided();
    };
    const offerStep=()=>{
      if(remaining<=0||!targetPresent()||target.hp<=0){finish();return;}
      const options=E.pushDirectionOptions(state,source,target);
      if(!options.length){addLog(`${label} : aucune case plus éloignée de la source — fin de la Poussée`);finish();return;}
      const choose=option=>{
        if(!option)return finish();
        mode=null;menuOpen=false;
        const step=E.forcedPushStep(state,target,option.direction);
        if(step.type==="collision"){collide(step);return;}
        if(step.type!=="move"){finish();return;}
        if(targetIsUnit()&&E.dropObjective(state,target)&&state.activeUnitId===target.id)state.activation.droppedObjective=true;
        target.q=step.q;target.r=step.r;forcedPath.push({q:step.q,r:step.r});movedAny=true;remaining-=1;
        addLog(`${label} : ${targetName()} est poussé sur la case ${target.q},${target.r} (${remaining} case(s) restante(s))`);
        renderAll();offerStep();
      };
      if(isAiTeam(source.team)){
        const choice=A.choosePushDirection?.(state,source,target,options,remaining,E)||options[0];
        if(!choice||choice.score<=0){addLog(`IA · ${source.name} choisit d’arrêter la Poussée`);finish();return;}
        addLog(`IA · ${source.name} choisit la case suivante de la Poussée`);choose(choice);return;
      }
      mode={
        type:"push-direction",unitId:source.id,pushTargetId:target.id,remaining,label,required:true,canStop:true,
        targets:new Set(options.map(option=>E.key(option.q,option.r))),pushOptions:options,
        hint:`${label} : choisissez une case rouge plus éloignée de la source, ou arrêtez la Poussée (${remaining} case(s) restante(s))`,
        callback:choose,stopCallback:finish
      };
      menuOpen=true;menuView="main";renderAll();
    };
    offerStep();return true;
  }

  function availablePostCombat(unit,role) {
    if (unit.zone!=="board"||state.activation.tacticUsed[unit.team]) return [];
    const ids=role==="attacker"?["exploited-chaos","sacrificial-overload"]:["return-fire","counter-attack","shattered-formation"];
    return ids.filter(id=>factionHasTactic(unit.team,id))
      .filter(id=>id!=="sacrificial-overload"||unit.id==="wing-zero-ew")
      .map(id=>getTactic(id,unit.team))
      .filter(card=>inHand(unit.team,card.id)&&!isUsed(card.id,unit.team));
  }

  // DX01 Rick Dom — Tri-Star Assault (RESPONSE, Énergie 1) : après les Dégâts de combat, si un ennemi
  // à Portée 4 a attaqué un autre allié, Rick Dom lui inflige 3 Dégâts.
  // DX01 Guncannon — Cowardly Shot (RESPONSE, Énergie 1) : après les Dégâts de combat, si elle a attaqué, la cible subit Ralenti.
  // Bonus « prochaine attaque » (Through the Debris, Federation Advance) : retirés une fois cette attaque résolue.
  function dxExpireNextAttackBonus(unit){
    if(!unit?.nextAttackSpent)return;
    unit.tempStrength=Math.max(0,(unit.tempStrength||0)-(unit.nextAttackStrength||0));
    if(unit.nextAttackIgnoreLos)unit.weapons=unit.weapons.map(w=>w.debris?w.lraBase:w);
    unit.nextAttackStrength=0;unit.nextAttackIgnoreLos=false;unit.nextAttackSpent=false;
  }
  // DX01 — Three-Pronged Assault (Signature de Rick Dom) : après les Dégâts de combat du Bazooka, chaque autre Unité alliée
  // à Portée 3 de Rick Dom se déplace de 2 cases vers la cible, puis peut l'attaquer.
  function dxThreeProngedAssault(attacker,defender,onComplete=()=>{}) {
    if(attacker?.lastWeaponEffect!=="threePronged"){onComplete();return;}
    attacker.lastWeaponEffect=null;
    if(!defender?.weapons||defender.entityType||defender.zone!=="board"||attacker.zone!=="board"){onComplete();return;}
    const allies=state.units.filter(a=>a.team===attacker.team&&a!==attacker&&a.zone==="board"&&E.distance(a,attacker)<=3&&(E.distance(a,attacker)<=1||E.hasLineOfSight(state,attacker,a)));
    const next=()=>{
      const ally=allies.shift();
      if(!ally||defender.zone!=="board"){renderAll();onComplete();return;}
      if(ally.zone!=="board"){next();return;}
      const strike=()=>{
        const options=ally.zone==="board"&&defender.zone==="board"?dxAttackOptions(ally,defender):[];
        if(!options.length){next();return;}
        exChoose(ally.team,options,`THREE-PRONGED ASSAULT // ${ally.name.toUpperCase()}`,option=>{dxOutOfTurnAttack(ally,defender,option.weapon,option.weapon.timeline,"Three-Pronged Assault",next);},next,option=>`${option.weapon.name} · TL ${option.weapon.timeline}`,option=>option.weapon.strength-option.weapon.timeline*.35);
      };
      // L'IA attaque depuis sa position si elle le peut ; sinon elle se rapproche vers une case d'où l'attaque devient possible.
      if(isAiTeam(ally.team)&&dxAttackOptions(ally,defender).length){strike();return;}
      const started=startMoveFor(ally,2,0,`Three-Pronged Assault · ${ally.name}`,moved=>afterUnitMove(ally,"tactic",strike,moved),{allowStay:true,onCancel:strike,destinationFilter:h=>(h.q===ally.q&&h.r===ally.r)||E.distance(h,defender)<E.distance(ally,defender)});
      if(!started){strike();return;}
      if(isAiTeam(ally.team)){
        const origin={q:ally.q,r:ally.r};
        const firing=[...mode.targets].find(key=>{const [q,r]=E.fromKey(key);ally.q=q;ally.r=r;const ok=dxAttackOptions(ally,defender).length>0;ally.q=origin.q;ally.r=origin.r;return ok;});
        aiPreferredTargetKey=firing||null;
        if(!firing){aiPerforming=true;try{completeMove(ally.q,ally.r);}finally{aiPerforming=false;}return;}
        scheduleAiResolveMode();
      }
    };
    next();
  }
  // PA01 — Sayla's Encouragement : une Unité alliée qui vient de subir des Dégâts gagne 2 Énergies.
  // (Ici après les Dégâts d'une attaque ; les Dégâts hors combat passent par resolvePendingUnitDamage.)
  function dxSaylasEncouragement(attacker,defender,onComplete=()=>{}) {
    const hurt=state.units.filter(u=>u.team!==attacker?.team&&u.zone==="board"&&(attacker?.attackDamagedIds||[]).includes(u.id));
    const team=hurt[0]?.team;
    if(!team||!state.hands?.[team]?.includes("saylas-encouragement")||!responseCardReady(team,"saylas-encouragement")||E.responsesBlocked(attacker,hurt,team)){onComplete();return;}
    openResponse([getTactic("saylas-encouragement",team)],played=>{
      closeModal();
      exChoose(team,hurt,"SAYLA’S ENCOURAGEMENT",ally=>{useResponse(played);ally.energy+=2;addLog(`Sayla’s Encouragement : ${ally.name} gagne 2 Énergies`);renderAll();onComplete();},onComplete,ally=>`${ally.name} · Énergie +2`,ally=>-ally.energy);
    },onComplete);
  }
  // DX01 — Zeon Fortification : le défenseur protégé qui survit inflige 2 Dégâts à l'attaquant.
  function dxZeonFortification(attacker,onComplete=()=>{}) {
    const avengers=state.units.filter(u=>u.fortifiedAgainst===attacker?.id);
    state.units.forEach(u=>{if(u.fortifiedAgainst)u.fortifiedAgainst=null;});
    const next=()=>{
      const avenger=avengers.shift();
      if(!avenger){onComplete();return;}
      if(avenger.zone!=="board"||attacker.zone!=="board"||!attacker.weapons){next();return;}
      addLog(`Zeon Fortification : ${avenger.name} a survécu et inflige 2 Dégâts à ${attacker.name}`);
      damageUnitResolved(avenger,attacker,2,"Zeon Fortification","tactic",()=>{renderAll();next();});
    };
    next();
  }
  // PA01 — Guntank « Crowd Control » (pioche 1 si 2 ennemis ou plus ont subi des Dégâts) et
  // Guncannon « Stunning Shot » (Énergie 1 : chaque cible recule de 1 sur la Chronologie).
  function dxPaintPackPostCombat(attacker,defender,onComplete=()=>{}) {
    const targets=(attacker?.lastAoeTargets?.length?attacker.lastAoeTargets:[defender]).filter(Boolean);
    if(!attacker||attacker.zone!=="board"||E.responsesBlocked(attacker,targets,attacker.team)){onComplete();return;}
    if((attacker.originalId||attacker.id)==="pa-guntank"&&(attacker.attackDamagedIds||[]).length>=2&&state.tacticDecks[attacker.team].length){
      state.hands[attacker.team].push(state.tacticDecks[attacker.team].shift());addLog("Crowd Control : 2 ennemis ou plus touchés — Pioche 1");attacker.attackDamagedIds=[];renderAll();
    }
    const stunned=targets.filter(t=>t.weapons&&!t.entityType&&t.zone==="board");
    if((attacker.originalId||attacker.id)!=="pa-guncannon"||attacker.energy<1||!stunned.length){onComplete();return;}
    exChoose(attacker.team,[{name:`${stunned.map(t=>t.name).join(", ")} : Chronologie +1 · Énergie 1`}],"RÉACTION D’UNITÉ // STUNNING SHOT",()=>{attacker.energy-=1;stunned.forEach(t=>E.advanceUnitTimeline(state,t,1));addLog(`Stunning Shot : ${stunned.map(t=>t.name).join(", ")} recule(nt) de 1 sur la Chronologie`);renderAll();onComplete();},onComplete);
  }
  function dxCowardlyShot(attacker,defender,onComplete=()=>{}) {
    if((attacker?.originalId||attacker?.id)!=="dx-guncannon"||attacker.zone!=="board"||attacker.energy<1||!defender?.weapons||defender.entityType||defender.zone!=="board"||defender.statuses?.slow||E.responsesBlocked(attacker,[defender],attacker.team)){onComplete();return;}
    exChoose(attacker.team,[{name:`${defender.name} subit Ralenti · Énergie 1`}],"RÉACTION D’UNITÉ // COWARDLY SHOT",()=>{attacker.energy-=1;applyDebuff(defender,"slow");addLog(`Cowardly Shot : ${defender.name} subit Ralenti`);renderAll();onComplete();},onComplete);
  }
  // DX01 Oggo — Artillery Support (RESPONSE) : après les Dégâts de combat, 1 Dégât à chaque ennemi à Portée 3 attaqué par un autre allié.
  function dxArtillerySupport(attacker,defender,onComplete=()=>{}) {
    const targets=(attacker?.lastAoeTargets?.length?attacker.lastAoeTargets:[defender]).filter(t=>t&&t.team!==attacker?.team&&(t.weapons?t.zone==="board":state.garrisons.some(g=>g.id===t.id)));
    if(!attacker||!targets.length||E.responsesBlocked(attacker,targets,attacker.team)){onComplete();return;}
    const shots=[];
    for(const oggo of state.units.filter(u=>(u.originalId||u.id)==="oggo"&&u.team===attacker.team&&u!==attacker&&u.zone==="board"))
      for(const target of targets)if(E.distance(oggo,target)<=3&&(E.distance(oggo,target)<=1||E.hasLineOfSight(state,oggo,target)))shots.push({oggo,target});
    if(!shots.length){onComplete();return;}
    const next=()=>{const shot=shots.shift();if(!shot){renderAll();onComplete();return;}addLog(`Artillery Support : ${shot.oggo.name} inflige 1 Dégât à ${shot.target.name||"Garnison"}`);exDeal(shot.oggo,shot.target,1,"Artillery Support",next);};
    next();
  }
  // Tri-Star Assault : une fois par attaque et par Rick Dom (registre hors de l'état sauvegardé).
  const triStarRolls=new WeakMap();
  function offerTriStarAssault(attacker,defender,onComplete=()=>{}) {
    const targets=attacker?.lastAoeTargets?.length?attacker.lastAoeTargets:[defender];
    const team=defender?.team;
    if(!attacker||!team||attacker.team===team||attacker.zone!=="board"||!attacker.weapons||E.responsesBlocked(attacker,targets,team)){onComplete();return;}
    const doms=state.units.filter(u=>(u.originalId||u.id)==="rick-dom"&&u.team===team&&u.zone==="board"&&u.energy>=1&&!(lastDice&&triStarRolls.get(lastDice)?.has(u.id))&&targets.some(t=>t&&t!==u)&&E.distance(u,attacker)<=4&&(E.distance(u,attacker)<=1||E.hasLineOfSight(state,u,attacker)));
    if(!doms.length){onComplete();return;}
    exChoose(team,doms,"RÉACTION D’UNITÉ // TRI-STAR ASSAULT",dom=>{
      dom.energy-=1;/* une fois par attaque, pas par Activation (rien sur la carte ne l'en limite) */if(lastDice){if(!triStarRolls.has(lastDice))triStarRolls.set(lastDice,new Set());triStarRolls.get(lastDice).add(dom.id);}
      addLog(`Tri-Star Assault : ${dom.name} inflige 3 Dégâts à ${attacker.name}`);
      damageUnitResolved(dom,attacker,3,"Tri-Star Assault","ability",()=>{renderAll();onComplete();});
    },onComplete,dom=>`${dom.name} : 3 Dégâts à ${attacker.name} · Énergie 1`,()=>1);
  }

  function openPostCombatResponses(windows,attacker,defender,index=0,onComplete=()=>{}) {
    const next=windows.slice(index).findIndex(responseWindow=>responseWindow.cards.length);
    if(next<0){dxExpireNextAttackBonus(attacker);dxThreeProngedAssault(attacker,defender,()=>dxSaylasEncouragement(attacker,defender,()=>dxZeonFortification(attacker,()=>dxPaintPackPostCombat(attacker,defender,()=>dxCowardlyShot(attacker,defender,()=>dxArtillerySupport(attacker,defender,()=>offerTriStarAssault(attacker,defender,onComplete)))))));return;}
    const actualIndex=index+next; const responseWindow=windows[actualIndex];
    const continueQueue=()=>openPostCombatResponses(windows,attacker,defender,actualIndex+1,onComplete);
    const responders=(responseWindow.responders||[responseWindow.role==="defender"?defender:attacker]).filter(unit=>unit?.zone==="board");
    if(!responders.length)return continueQueue();
    const opposingUnit=responseWindow.role==="defender"?attacker:defender;
    // Riposte = une attaque contre l'attaquant : jamais avec une arme SP (elles n'attaquent qu'en zone).
    const canAttack=responders.some(respondingUnit=>respondingUnit.weapons.some(weapon=>!usesSpecialAoeLine(weapon)&&E.legalWeaponTargets(state,respondingUnit,weapon).some(target=>target.id===opposingUnit.id)));
    const legalCards=responseWindow.cards.filter(card=>
      !E.responsesBlocked(attacker,attacker.lastAoeTargets||[defender],tacticOwner(card))&&
      inHand(tacticOwner(card),card.id)&&
      !isUsed(card.id,tacticOwner(card))&&
      !state.activation.tacticUsed[tacticOwner(card)]&&
      (!["return-fire","counter-attack"].includes(card.id)||canAttack)&&
      (card.id!=="shattered-formation"||opposingUnit?.zone==="board")
    );
    if(!legalCards.length)return continueQueue();
    const sacrificialTargets=[...new Map((attacker.lastAoeTargets||[defender]).filter(target=>target&&(
      target.weapons||target.entityType==="rws"?target.zone==="board":state.garrisons.some(garrison=>garrison.id===target.id)
    )).map(target=>[target.id,target])).values()];
    const sacrificialKillVp=sacrificialTargets.reduce((total,target)=>{
      const activeShields=target.weapons?Math.max(0,(target.upgrades?.shield||0)-(target.inactiveShields||0)):0;
      const remainingHp=(target.hp||0)+activeShields;
      return total+(remainingHp<=2?(target.vp||D.rules.garrison?.defeatVp||2):0);
    },0);
    openResponse(legalCards,card=>resolvePostCombat(card,attacker,defender,responseWindow.role,continueQueue,responders),continueQueue,{
      canAttack,attackerAlive:attacker.zone==="board",attackerHp:attacker.hp,attackerVp:attacker.vp||0,
      sacrificialTargets:sacrificialTargets.length,sacrificialKillVp
    });
  }

  function resolvePostCombat(card,attacker,defender,role,done=()=>{},responders=[]) {
    useResponse(card);
    if (["return-fire","counter-attack"].includes(card.id)) {
      const returnOptions=(responders.length?responders:[defender]).flatMap(unit=>unit.weapons
        .filter(weapon=>!usesSpecialAoeLine(weapon)&&E.legalWeaponTargets(state,unit,weapon).some(target=>target.id===attacker.id))
        .map(weapon=>({unit,weapon})));
      if (!returnOptions.length) {
        addLog("Return Fire : aucune arme ne peut atteindre l’attaquant");closeModal();renderAll();done();return;
      }
      const fireReturnWeapon=(returningUnit,weapon)=>{
        weapon={...weapon};
        E.advanceUnitTimeline(state,returningUnit,Math.max(0,weapon.timeline-1));
        closeModal();renderAll();
        const returnTargets=[attacker];
        offerBeforeAttackRollTactics(returningUnit,returnTargets,weapon,canContinue=>{
          const returnTarget=returnTargets[0];
          if(!canContinue||returningUnit.zone!=="board"||returnTarget.zone!=="board"){
            addLog(`Return Fire · ${weapon.name} : l’attaque se termine avant le jet d’attaque`);renderAll();done();return;
          }
          const result=E.rollAttack(state,returningUnit,returnTarget,weapon);
          result.displayOwnerTeam=returningUnit.team;
          lastDice=result;renderAll();
          showAttackDiceRoll(result,weapon,`RETURN FIRE · ${weapon.name}`,()=>offerNewtypeReroll(returningUnit,returnTarget,weapon,result,()=>offerWeaponAfterRollEffect(returningUnit,returnTarget,weapon,()=>deferDisarmReroll(returningUnit,returnTarget,weapon,result,()=>{
            const reductions={...(weapon.neutralizeReductionByTarget||{})};
            offerAfterAttackRollTactics(returningUnit,returnTarget,weapon,result,reductions,()=>offerFederationShield(returningUnit,returnTarget,weapon,result,reductions,()=>{
              const from={q:returningUnit.q,r:returningUnit.r};
              const to={q:returnTarget.q,r:returnTarget.r};
              const finishReturnFire=()=>{
                let applied={incoming:0,blocked:0,taken:0,fractured:false};
                const afterSplash=()=>{
                  addLog(`Return Fire confirmé : ${returningUnit.name} riposte avec ${weapon.name} et inflige ${applied.taken} Dégâts${applied.fractured?" (Fracture +3)":""}`);
                  resolveUnitDefeatWithTactics(returnTarget,returningUnit.team,defeated=>{
                    renderAll();
                    if(result.damage>0)playCombatFeedback({from,to,targetUnitId:returnTarget.id,destroyed:defeated});
                    resolveAfterCombatCritical(returningUnit,returnTarget,weapon,result,()=>{
                      // Only the actual defending Unit receives defender Response windows; splash
                      // recipients are secondary targets and cannot Return Fire/Shattered Formation.
                      const returnDefenderResponders=defeated?[]:[returnTarget].filter(unit=>unit.zone==="board");
                      const returnDefenderResponses=returnDefenderResponders.length?availablePostCombat(returnDefenderResponders[0],"defender"):[];
                      const returnAttackerResponses=availablePostCombat(returningUnit,"attacker");
                      openPostCombatResponses([
                        {cards:returnAttackerResponses,role:"attacker",responders:[returningUnit]},
                        {cards:returnDefenderResponses,role:"defender",responders:returnDefenderResponders}
                      ],returningUnit,returnTarget,0,done);
                    });
                  },returningUnit);
                };
                if(returnTarget.zone==="board"){
                  const splashPlan=weapon.effect==="splash"?planSplashDamage(returningUnit,returnTarget,weapon,result,reductions):null;
                  const damage=Math.max(0,result.damage-(reductions[returnTarget.id]||0));
                  applied=E.applyDamage(returnTarget,reducedAttackDamage(returningUnit,returnTarget,damage),{sourceType:"attack"});noteAttackDamage(returningUnit,returnTarget,applied);
                  if(applied.blocked)addLog(`Return Fire : le Bouclier bloque ${applied.blocked} Dégâts`);
                  resolveSplashDamage(returningUnit,returnTarget,weapon,result,reductions,afterSplash,splashPlan);
                }else afterSplash();
              };
              if(criticalEffectsActive(result)&&weapon.criticalTiming!=="afterCombatDamage")applyCritical(returningUnit,returnTarget,weapon,result,finishReturnFire);
              else finishReturnFire();
            }));
          }))));
        });
      };
      if(isAiTeam(tacticOwner(card))){
        const choice=returnOptions.slice().sort((a,b)=>(b.weapon.strength-b.weapon.timeline*.35)-(a.weapon.strength-a.weapon.timeline*.35))[0];
        addLog(`IA · Return Fire choisit ${choice.unit.name} · ${choice.weapon.name}`);renderAll();fireReturnWeapon(choice.unit,choice.weapon);return;
      }
      const modal=ensureModal();
      modal.innerHTML=`<div class="modal-card"><span class="eyebrow">RETURN FIRE // CHOISIR UNITÉ ET ARME</span><h2>Choisissez qui riposte</h2><p>Choisissez une Unité ayant subi des Dégâts de combat et une arme pouvant attaquer ${attacker.name}</p><div class="modal-actions">${returnOptions.map((choice,index)=>`<button class="primary-btn" data-return-option="${index}">${choice.unit.name} · ${choice.weapon.name} · TL ${Math.max(0,choice.weapon.timeline-1)}</button>`).join("")}</div></div>`;
      modal.classList.add("show");lockResolutionModal(modal);
      modal.querySelectorAll("[data-return-option]").forEach(button=>button.addEventListener("click",()=>{
        const choice=returnOptions[Number(button.dataset.returnOption)];
        fireReturnWeapon(choice.unit,choice.weapon);
      }));
      return;
    } else if (card.id==="exploited-chaos") { attacker.energy+=1;grantUpgrade(attacker,"strength",1);addLog(`${attacker.name} reçoit 1 Énergie et 1 Amélioration Force`); }
    else if(card.id==="sacrificial-overload"){
      const targets=[...new Map((attacker.lastAoeTargets||[defender]).filter(Boolean).map(target=>[target.id,target])).values()];
      const unitEntries=[];
      if(attacker.zone==="board")unitEntries.push({source:attacker,target:attacker,amount:2,label:"Sacrificial Overload",sourceType:"tactic"});
      targets.forEach(target=>{
        if(target.weapons&&target.zone==="board")unitEntries.push({source:attacker,target,amount:2,label:"Sacrificial Overload",sourceType:"tactic"});
        else {
          const garrison=target.entityType==="rws"&&target.zone==="board"?target:state.garrisons.find(item=>item.id===target.id);
          if(garrison)damageGarrison(attacker,garrison,2,"Sacrificial Overload");
        }
      });
      addLog(`Sacrificial Overload : Wing Gundam Zero et ${targets.length} cible(s) subissent 2 Dégâts`);
      closeModal();renderAll();
      damageUnitsResolved(unitEntries,()=>{renderAll();done();});
      return;
    }
    else if (card.id==="shattered-formation") {
      const responseUnit=responders[0]||defender;
      if(attacker.zone!=="board"){addLog("Shattered Formation : l’attaquant est déjà détruit — aucune cible");closeModal();renderAll();done();return;}
      closeModal();renderAll();
      damageUnitResolved(responseUnit,attacker,2,"Shattered Formation","tactic",()=>{renderAll();done();});
      return;
    }
    closeModal();renderAll();done();
  }

  function useUnitAbility(unit,slot=1) {
    const ability=slot===2?unit.command2:unit.command;
    const energyCost=Math.max(0,ability?.energy||0);
    if (!canUseCommandAbility(unit,ability)) {
      if(typeof attackPrepCommandExpired==="function"&&attackPrepCommandExpired(unit,ability)){addLog(`${ability.name} : plus aucune attaque dans cette Activation — aucune Énergie dépensée`);menuOpen=true;renderAll();}
      return;
    }
    const spend=()=>{clearAdvanceUndo(unit);unit.energy-=energyCost;markCommandAbilityUsed(ability);};
    if(ability.id==="push-through"){
      startMoveFor(unit,1,0,"Push Through",moved=>{spend();afterUnitMove(unit,"ability",()=>{
        if(unit.zone!=="board"){renderAll();return;}
        const adjacent=E.livingEnemies(state,unit).filter(enemy=>E.distance(unit,enemy)===1);
        if(!adjacent.length){addLog("Push Through : aucune Unité ennemie adjacente à pousser");menuOpen=true;renderAll();return;}
        selectEnemy(unit,1,"Push Through : choisissez une Unité ennemie adjacente à pousser de 2 cases",target=>beginPushDirection(unit,target,2,()=>renderAll(),"Push Through"),enemy=>adjacent.includes(enemy),{required:true});
      },moved);},{allowStay:true});
      return;
    }
    if(ability.id==="mine-cluster"){
      if(!(unit.spaceMines>0)||!E.fusionChargeDestinations(state,unit,"mine").length){addLog(unit.spaceMines>0?"Mine Cluster : aucune case vide à Portée 3":"Mine Cluster : plus de Space Mine en réserve");menuOpen=true;renderAll();return;}
      useFusionCharges(unit,()=>{menuOpen=true;renderAll();},"mine",spend);return;
    }
    if(ability.id==="mine-pack-thrusters"){
      const mines=()=>(state.fusionCharges||[]).filter(c=>c.kind==="mine"&&c.team===unit.team&&c.ownerId===unit.id);
      if(!mines().some(c=>E.distance(unit,c)<=3)){addLog("Mine Pack Thrusters : aucune Space Mine alliée à Portée 3");menuOpen=true;renderAll();return;}
      const collect=()=>{
        const near=mines().filter(c=>E.distance(unit,c)<=1);
        if(!near.length){menuOpen=true;renderAll();return;}
        exChooseSubset(unit.team,near,"MINE PACK THRUSTERS",picked=>{picked.forEach(c=>{E.removeFusionCharge(state,c);unit.spaceMines+=1;});if(picked.length)addLog(`Mine Pack Thrusters : ${picked.length} Space Mine(s) reprise(s)`);menuOpen=true;renderAll();},()=>{menuOpen=true;renderAll();},c=>`Mine en ${c.q},${c.r}`);
      };
      const anchors=mines().filter(c=>E.distance(unit,c)<=3);
      const started=startMoveFor(unit,1,0,"Mine Pack Thrusters",moved=>{spend();afterUnitMove(unit,"ability",collect,moved);},{allowStay:true,destinationFilter:h=>(h.q===unit.q&&h.r===unit.r)||anchors.some(c=>E.distance(h,c)!==E.distance(unit,c))});
      if(!started){spend();collect();}
      return;
    }
    if(ability.id==="long-range-assault"){
      spend();unit.longRangeAssault=true;
      unit.weapons=unit.weapons.map(w=>w.id==="dx-guntank-120mm"&&!w.lraBase?{...w,range:w.range+3,ignoreLos:true,lraBase:w}:w);
      addLog("Long Range Assault : 120mm Low-Recoil Cannons gagne Portée +3 et ignore la ligne de vue pour cette Activation");menuOpen=true;renderAll();return;
    }
    // DX01 Oggo, Saturated Fire : pour cette Activation, 120mm Machine Gun cible un ennemi supplémentaire à Portée 3.
    // Une seule attaque, un seul jet appliqué aux deux cibles (Critique compris), comme une attaque à plusieurs cibles.
    if(ability.id==="saturated-fire-dx"){
      if(unit.saturatedFire){addLog("Saturated Fire est déjà actif pour cette Activation");menuOpen=true;renderAll();return;}
      if(state.activation.actionUsed){addLog("Saturated Fire : à utiliser avant l’attaque de 120mm Machine Gun");menuOpen=true;renderAll();return;}
      spend();unit.saturatedFire=true;
      addLog("Saturated Fire : pendant cette Activation, 120mm Machine Gun vise aussi un ennemi supplémentaire à Portée 3 (même jet de dés)");
      menuOpen=true;renderAll();return;
    }
    if(ability.id==="federation-icon"){
      const allies=state.units.filter(x=>x.team===unit.team&&x!==unit&&x.zone==="board"&&E.hasTrait(x,"trait-ef")&&E.distance(unit,x)<=4&&E.reachable(state,x,2).size>0);
      if(!allies.length){addLog("Federation Icon : aucune autre Unité Earth Federation alliée à 4 cases ou moins");menuOpen=true;renderAll();return;}
      exChoose(unit.team,allies,"FEDERATION ICON",ally=>{
        const started=startMoveFor(ally,2,0,"Federation Icon",moved=>{spend();afterUnitMove(ally,"ability",()=>{menuOpen=true;renderAll();},moved);},{allowStay:true,onCancel:()=>{menuOpen=true;renderAll();}});
        if(!started){addLog("Federation Icon : aucune case accessible");menuOpen=true;renderAll();}
      },()=>{menuOpen=true;renderAll();},ally=>`${ally.name} · se déplace de 2 cases`);
      return;
    }
    if(ability.id==="emergency-repairs"){
      const amount=state.rescuedGarrisons?.[unit.team]||0;
      const allies=state.units.filter(x=>x.team===unit.team&&x!==unit&&x.zone==="board"&&x.hp<x.maxHp&&E.distance(unit,x)<=3&&(E.distance(unit,x)<=1||E.hasLineOfSight(state,unit,x)));
      if(!amount||!allies.length){addLog(amount?"Emergency Repairs : aucun allié endommagé à Portée 3":"Emergency Repairs : aucune Garnison secourue, rien à réparer");menuOpen=true;renderAll();return;}
      exChoose(unit.team,allies,"EMERGENCY REPAIRS",ally=>{spend();const repair=Math.min(amount,ally.maxHp-ally.hp);ally.hp+=repair;addLog(`Emergency Repairs : ${ally.name} répare ${repair} Dégât(s)`);menuOpen=true;renderAll();},()=>{menuOpen=true;renderAll();},ally=>`${ally.name} · répare ${Math.min(amount,ally.maxHp-ally.hp)}`,ally=>Math.min(amount,ally.maxHp-ally.hp));
      return;
    }
    // DX01 White Base, Battlefield Assistance : une autre Unité alliée à 4 cases ou moins Répare 2 Dégâts.
    if(ability.id==="battlefield-assistance"){
      const allies=state.units.filter(x=>x.team===unit.team&&x!==unit&&x.zone==="board"&&!x.disabled&&x.hp<x.maxHp&&E.distance(unit,x)<=4);
      if(!allies.length){addLog("Battlefield Assistance : aucun allié endommagé à 4 cases ou moins");menuOpen=true;renderAll();return;}
      exChoose(unit.team,allies,"BATTLEFIELD ASSISTANCE",ally=>{spend();const repair=Math.min(2,ally.maxHp-ally.hp);ally.hp+=repair;addLog(`Battlefield Assistance : ${ally.name} répare ${repair} Dégât(s)`);menuOpen=true;renderAll();},()=>{menuOpen=true;renderAll();},ally=>`${ally.name} · répare ${Math.min(2,ally.maxHp-ally.hp)}`,ally=>Math.min(2,ally.maxHp-ally.hp)+(ally.vp||0)*.05);
      return;
    }
    // DX01 Musaï, Call to Arms : une autre Unité alliée à 4 cases ou moins inflige 2 Dégâts à une Unité ennemie à Portée 2 d'elle.
    if(ability.id==="call-to-arms"){
      const foesOf=ally=>E.livingEnemies(state,ally).filter(foe=>E.distance(ally,foe)<=2&&(E.distance(ally,foe)<=1||E.hasLineOfSight(state,ally,foe)));// FAQ Q.62/Q.108 : une Portée exige la ligne de vue
      const allies=state.units.filter(x=>x.team===unit.team&&x!==unit&&x.zone==="board"&&!x.disabled&&E.distance(unit,x)<=4&&foesOf(x).length);
      if(!allies.length){addLog("Call to Arms : aucun allié à 4 cases ou moins n’a d’ennemi à Portée 2");menuOpen=true;renderAll();return;}
      const foeScore=foe=>(foe.hp<=2?40+(foe.vp||0):10-foe.hp*.3);
      exChoose(unit.team,allies,"CALL TO ARMS · ALLIÉ",ally=>{
        exChoose(unit.team,foesOf(ally),`CALL TO ARMS · CIBLE DE ${ally.name.toUpperCase()}`,foe=>{spend();damageUnitResolved(ally,foe,2,`Call to Arms (${ally.name})`,"direct",()=>{menuOpen=true;renderAll();});},()=>{menuOpen=true;renderAll();},foe=>`${foe.name} · HP ${foe.hp}`,foeScore);
      },()=>{menuOpen=true;renderAll();},ally=>`${ally.name} · ${foesOf(ally).length} cible(s)`,ally=>Math.max(...foesOf(ally).map(foeScore)));
      return;
    }
    if(ability.id==="rescue-maneuver"){rescueGarrison(unit,3,false,spend,()=>renderAll(),{requireLos:true});return;}
    if(ability.id==="material-transfer"){exChoose(unit.team,uniTargets(unit).filter(t=>t.team===unit.team),ability.name,t=>uniTransfer(unit,t,spend),()=>renderAll(),t=>t.name,t=>t.upgrades.strength);return;}
    if(unit.rwsType){
      if(ability.id==="sundering-strike"){selectEnemy(unit,1,ability.name,t=>{spend();applyDebuff(t,"fracture");renderAll();},()=>true,{ignoreLos:true});return;}
      exDirect(unit,ability,spend);return;
    }
    if (unit.id==="gundam") {
      const allies=state.units.filter(x=>x.team===unit.team&&x.zone==="board"&&E.distance(unit,x)<=3&&E.hasLineOfSight(state,unit,x)&&totalUpgrades(x)<=1);
      if (!allies.length) { addLog("White Base Unity : aucun allié à Portée 3 et en ligne de vue");menuOpen=true;renderAll();return; }
      mode={type:"select-unit",unitId:unit.id,targets:new Set(allies.map(x=>E.key(x.q,x.r))),hint:"White Base Unity : choisissez un allié en ligne de vue avec au plus 1 Amélioration",callback:target=>chooseWhiteBaseUpgrade(target,spend)};
    } else if (unit.id==="guncannon") {
      selectEnemy(unit,3,"Critical Shot : choisissez un ennemi",target=>{spend();applyDebuff(target,"fracture");addLog(`${target.name} subit Fracture`);});
    } else if (unit.id==="guntank") {
      spend(); const dice=Array.from({length:5},()=>Math.floor(Math.random()*10)+1); const crit=dice.filter(x=>x>=9).length; lastDice={dice,results:dice.map(x=>x>=9?"critical":"miss"),hits:0,criticals:crit,damage:crit,accuracy:0};
      renderAll();showDiceRoll(lastDice,"SATURATED FIRE",()=>{const targets=E.livingEnemies(state,unit).filter(x=>E.distance(unit,x)<=4&&E.hasLineOfSight(state,unit,x));const entries=targets.map(target=>({source:unit,target,amount:crit,label:"Saturated Fire"}));addLog(`Saturated Fire : ${crit} Critique(s) — inflige ${crit} Dégâts à ${targets.length} ennemi(s) à Portée 4 et en ligne de vue`);damageUnitsResolved(entries,()=>renderAll());},{manualClose:!isAiTeam(unit.team),aiRoll:isAiTeam(unit.team)});return;
    } else if (unit.id==="chars-zaku") {
      beginAttack(unit.weapons[0],{free:true,onDeclare:spend});
    }
    else if(unit.id==="hero-gundam"){
      const started=startMoveFor(unit,2,0,"Frenzied Charge",moved=>{spend();unit.heroBeamSaberBonus=state.rescuedGarrisons?.[unit.team]||0;afterUnitMove(unit,"ability",()=>{addLog(`Frenzied Charge : Beam Saber gagne Force +${unit.heroBeamSaberBonus}`);renderAll();},moved);});
      if(!started){menuOpen=true;renderAll();return;}
    }
    else if(unit.id==="red-comet-zaku"){
      spend();unit.tempAccuracy=2;unit.destroyUpgradeAfterAttack=true;addLog("Checkmate : Précision +2, détruira une Amélioration après l’attaque");
    }
    else if(unit.id==="gundam-epyon"){
      const started=selectEnemy(unit,2,"No Escape : choisissez une Unité ennemie à Portée 2 et en ligne de vue",target=>{spend();applyDebuff(target,"slow");addLog(`${target.name} subit Ralenti`);renderAll();},()=>true,{required:true});
      if(!started){menuOpen=true;renderAll();return;}
    }
    else if(unit.id==="eva-01"){
      if(unit.upgrades.shield>0){addLog("AT Field : EVA-01 a déjà une Amélioration Bouclier");menuOpen=true;renderAll();return;}
      spend();grantUpgrade(unit,"shield",1);addLog("AT Field : EVA-01 reçoit 1 Amélioration Bouclier");
    }
    else if(unit.id==="mazinger-z"){
      spend();unit.critFloorOverride=6;addLog("Mazin Power : les résultats de 6–8 sont des Critiques jusqu’à la fin de l’Activation");
    }
    else if(unit.id==="gquuuuuux"){
      spend();unit.tempStrength+=2;addLog("Machu Kira Kira : GQuuuuuuX gagne Force +2 jusqu’à la fin de l’Activation");
    }
    else if(unit.id==="gfred"){
      spend();unit.tempAccuracy+=1;unit.critFloorOverride=8;addLog("Nyaan Focus : Précision +1 et les résultats de 8 sont des Critiques jusqu’à la fin de l’Activation");
    }
    else if(unit.id==="mechazawa"){
      const before={energy:unit.energy,commandUsed:{...commandUsageMap()}};
      const rollback=()=>{
        unit.energy=before.energy;state.activation.commandUsed={...before.commandUsed};
        addLog("Motorcycle : déplacement annulé — Énergie et Commandement rendus");
        menuOpen=true;menuView="main";renderAll();
      };
      const started=startMoveFor(unit,2,0,"Motorcycle",moved=>{
        addLog("Motorcycle : Mechazawa se déplace en plus sans utiliser d’Action principale");
        afterUnitMove(unit,"motorcycle",()=>{menuOpen=true;menuView="main";renderAll();},moved);
      },{allowStay:false,onCancel:rollback});
      if(!started){menuOpen=true;renderAll();return;}
      spend();
    }
    else if (unit.id==="zaku-line") {
      const damagedEnemies=E.livingEnemies(state,unit).filter(enemy=>enemy.hp<enemy.maxHp);
      if(!damagedEnemies.length){addLog("Zeon Zealotry : aucune Unité ennemie ayant subi des Dégâts");menuOpen=true;renderAll();return;}
      startMove(5,0,"Zeon Zealotry",moved=>{spend();afterUnitMove(unit,"ability",null,moved);},{ignoreElevation:true,allowStay:false,destinationFilter:hex=>damagedEnemies.some(enemy=>E.distance(hex,enemy)<E.distance(unit,enemy))});
    }
    else if (unit.id==="zaku-enforcer") {
      if(!adjacentObjectives(unit).length){addLog("Domination : aucun Objectif sur la même case ou une case adjacente");menuOpen=true;renderAll();return;}
      selectObjective(unit,"Domination",objective=>{spend();captureObjective(unit,objective,"Domination");},()=>{menuOpen=true;renderAll();});
    }
    else if(unit.id==="wing-zero-ew"){
      spend();unit.tempStrength+=3;addLog("Full Power : Wing Gundam Zero gagne Force +3 jusqu’à la fin de l’Activation");
    }
    else if(unit.id==="gundam-vidar"&&slot===2){
      const controlled=state.objectives.filter(objective=>objective.owner===unit.team).length;
      if(controlled<2){addLog("Alaya-Vijnana Type E System : vous devez contrôler au moins 2 Objectifs");menuOpen=true;renderAll();return;}
      startMoveFor(unit,2,0,"Alaya-Vijnana Type E",moved=>{spend();unit.tempStrength+=1;afterUnitMove(unit,"ability",()=>{addLog("Alaya-Vijnana Type E : Force +1 jusqu’à la fin de l’Activation");renderAll();},moved);},{allowStay:true});
    }
    else if(unit.id==="gundam-vidar"){
      // « Push 2 an adjacent enemy and deal [Damage 1] to it » : Unité ou Garnison ennemie.
      const adjacent=[...E.livingEnemies(state,unit),...state.garrisons.filter(g=>g.team!==unit.team)].filter(enemy=>E.distance(unit,enemy)===1);
      if(!adjacent.length){addLog("Hunter’s Edge : aucune Unité ennemie adjacente");menuOpen=true;renderAll();return;}
      selectEnemy(unit,1,"Hunter’s Edge : choisissez une Unité ennemie adjacente",target=>{
        spend();
        beginPushDirection(unit,target,2,()=>{
          if(!target.weapons){if(state.garrisons.includes(target))damageGarrison(unit,target,1,"Hunter’s Edge");renderAll();return;}
          if(target.zone!=="board"){renderAll();return;}
          damageUnitResolved(unit,target,1,"Hunter’s Edge","direct",()=>renderAll());
        },"Hunter’s Edge");
      },enemy=>adjacent.includes(enemy),{required:true,includeGarrisons:true});
    }
    else if(unit.id==="barbatos-lupus-rex"&&slot===2){
      const legalMove=E.reachable(state,unit,2);
      if(!legalMove.size){addLog("Alaya-Vijnana Exertion : aucune case de déplacement légale");menuOpen=true;renderAll();return;}
      const before={hp:unit.hp,inactiveShields:unit.inactiveShields||0,energy:unit.energy,commandUsed:{...commandUsageMap()}};
      const rollback=()=>{
        unit.hp=before.hp;
        unit.inactiveShields=before.inactiveShields;
        unit.energy=before.energy;
        state.activation.commandUsed={...before.commandUsed};
        menuOpen=true;menuView="main";
        addLog("Alaya-Vijnana Exertion : déplacement annulé — Dégâts/Bouclier et Commandement restitués");
        renderAll();
      };
      spend();
      damageUnitResolved(unit,unit,3,"Alaya-Vijnana Exertion","ability",({defeated})=>{
        if(defeated){finishDefeatedActiveActivation(unit,"Alaya-Vijnana Exertion");return;}
        const started=startMoveFor(unit,2,0,"Alaya-Vijnana Exertion",moved=>afterUnitMove(unit,"ability",null,moved),{allowStay:false,onCancel:rollback});
        if(!started)rollback();
        else if(isAiTeam(unit.team))scheduleAiResolveMode();
      });
    }
    else if(unit.id==="barbatos-lupus-rex"){
      if(!unit.attackedWithTailBlade){addLog("Annihilate : vous devez d’abord attaquer avec Tail Blade pendant cette Activation");menuOpen=true;renderAll();return;}
      const rex=unit.weapons.find(weapon=>weapon.id==="rex-claws");
      const legalTargets=rex?E.legalWeaponTargets(state,unit,rex):[];
      if(!rex||!legalTargets.length){addLog("Annihilate : aucune cible attaquable pour Rex Claws — ni Énergie ni Commandement dépensés");menuOpen=true;renderAll();return;}
      spend();beginAttack(rex,{free:true,required:true,attackAgainPrompt:true});
    }
    renderAll();
  }

  function selectEnemy(unit,range,hint,callback,filter=()=>true,options={}) {
    // options.includeGarrisons : « an enemy » au sens du livret (Unités et Garnisons ennemies).
    const pool=[...E.livingEnemies(state,unit),...(options.includeGarrisons?state.garrisons.filter(g=>g.team!==unit.team):[])];
    const targets=pool.filter(x=>E.distance(unit,x)<=range&&(options.ignoreLos||E.hasLineOfSight(state,unit,x))&&filter(x));
    if (!targets.length) { addLog(`${hint} : aucune cible légale`); renderAll(); return false; }
    mode={type:"select-unit",unitId:unit.id,targets:new Set(targets.map(x=>E.key(x.q,x.r))),returnMenu:"main",hint,callback,onCancel:options.onCancel,required:!!options.required,includeGarrisons:!!options.includeGarrisons};menuOpen=true;renderAll();return true;
  }

  function chooseWhiteBaseUpgrade(target,onChoose) {
    if(isAiTeam(activeUnit()?.team)){
      const type=A.chooseUpgrade(target,true);
      onChoose();grantUpgrade(target,type,1);addLog(`IA · White Base Unity : ${target.name} reçoit 1 Amélioration ${({shield:"BOUCLIER",speed:"VITESSE",strength:"FORCE"})[type]}`);renderAll();return;
    }
    const modal=ensureModal();
    modal.innerHTML=`<div class="modal-card"><span class="eyebrow">WHITE BASE UNITY</span><h2>Choisissez une Amélioration pour ${target.name}</h2><div class="modal-actions">${["shield","speed","strength"].map(type=>`<button class="primary-btn" data-white-base-upgrade="${type}">${({shield:"BOUCLIER",speed:"VITESSE",strength:"FORCE"})[type]}</button>`).join("")}<button class="action-btn" id="cancel-white-base">Annuler</button></div></div>`;
    modal.classList.add("show");lockResolutionModal(modal);
    modal.querySelectorAll("[data-white-base-upgrade]").forEach(button=>button.addEventListener("click",()=>{onChoose();grantUpgrade(target,button.dataset.whiteBaseUpgrade,1);addLog(`White Base Unity : ${target.name} reçoit 1 Amélioration ${({shield:"BOUCLIER",speed:"VITESSE",strength:"FORCE"})[button.dataset.whiteBaseUpgrade]}`);closeModal();renderAll();}));
    modal.querySelector("#cancel-white-base").addEventListener("click",closeModal);
  }

  function selectAlly(unit,range,hint,callback,filter=()=>true,options={}) {
    const targets=state.units.filter(target=>target.team===unit.team&&target.zone==="board"&&E.distance(unit,target)<=range&&filter(target));
    if(!targets.length){addLog(`${hint} : aucune cible légale`);renderAll();return false;}
    mode={type:"select-unit",unitId:unit.id,targets:new Set(targets.map(target=>E.key(target.q,target.r))),returnMenu:"main",hint,callback,onCancel:options.onCancel};menuOpen=true;renderAll();return true;
  }

  function offerRescueMechanics(unit,onComplete=()=>{}) {
    const damagedAllies=state.units.filter(target=>target.team===unit.team&&target.zone==="board"&&target.hp<target.maxHp);
    if(unit.id!=="zaku-line"||!damagedAllies.length){onComplete();return;}
    if(isAiTeam(unit.team)){
      const ally=damagedAllies.sort((a,b)=>(b.maxHp-b.hp)-(a.maxHp-a.hp))[0];
      const repaired=Math.min(2,ally.maxHp-ally.hp);ally.hp+=repaired;
      addLog(`IA · Rescue the Mechanics : ${ally.name} répare ${repaired} Dégâts`);renderAll();onComplete();return;
    }
    const modal=ensureModal();
    modal.innerHTML=`<div class="modal-card tactic-confirm-modal"><div class="tactic-confirm-layout"><img class="modal-card-image" src="${unit.card}" alt="Carte Unité ${unit.name}"><div><span class="eyebrow">RÉACTION D’UNITÉ // APRÈS SECOURS</span><h2>Rescue the Mechanics</h2>${cardTextHtml(unit.response)}<div class="modal-actions"><button class="primary-btn" id="confirm-rescue-mechanics">Utiliser la Réaction</button><button class="action-btn" id="skip-rescue-mechanics">Ne pas utiliser la Réaction</button></div></div></div></div>`;
    modal.classList.add("show");lockResolutionModal(modal);
    modal.querySelector("#confirm-rescue-mechanics").addEventListener("click",()=>{
      closeModal();
      selectAlly(unit,Infinity,"Rescue the Mechanics : choisissez 1 Unité alliée",ally=>{
        const repaired=Math.min(2,ally.maxHp-ally.hp);
        ally.hp+=repaired;
        addLog(`Rescue the Mechanics : ${ally.name} répare ${repaired} Dégâts`);
        renderAll();
        onComplete();
      },target=>target.hp<target.maxHp,{onCancel:()=>offerRescueMechanics(unit,onComplete)});
    });
    modal.querySelector("#skip-rescue-mechanics").addEventListener("click",()=>{closeModal();renderAll();onComplete();});
  }

  function hackingUnitForTeam(team){
    return state.units.find(candidate=>candidate.id==="mechazawa"&&candidate.team===team&&candidate.zone==="board")||null;
  }

  function queueHackingSystem(team){
    const mechazawa=hackingUnitForTeam(team);
    if(!mechazawa)return false;
    mechazawa.hackingPending=(mechazawa.hackingPending||0)+1;
    return true;
  }

  function offerHackingSystem(triggerUnit,onComplete=()=>{}){
    const unit=hackingUnitForTeam(triggerUnit?.team);
    const pending=Math.max(0,Number(unit?.hackingPending)||0);
    if(!unit||pending<=0){onComplete();return;}
    if(uniCombatBlocked(unit.team)){unit.hackingPending=0;onComplete();return;}
    const continuePending=()=>offerHackingSystem(triggerUnit,onComplete);
    const damaged=state.units.filter(target=>target.team===unit.team&&target.zone==="board"&&target.hp<target.maxHp);
    const consumeTrigger=()=>{unit.hackingPending=Math.max(0,(unit.hackingPending||0)-1);};
    if(!damaged.length){consumeTrigger();addLog("Hacking System : aucune Unité alliée n’a subi de Dégâts — Réaction ignorée");continuePending();return;}
    const repair=target=>{consumeTrigger();const amount=Math.min(1,target.maxHp-target.hp);target.hp+=amount;addLog(`Hacking System : ${target.name} répare ${amount} Dégâts`);renderAll();continuePending();};
    if(isAiTeam(unit.team)){repair(damaged.sort((a,b)=>(b.maxHp-b.hp)-(a.maxHp-a.hp))[0]);return;}
    const modal=ensureModal();
    modal.innerHTML=`<div class="modal-card tactic-confirm-modal"><div class="tactic-confirm-layout"><img class="modal-card-image" src="${unit.card}" alt="${unit.name}"><div><span class="eyebrow">RÉACTION // ÉVÉNEMENT DE GARNISON</span><h2>Hacking System</h2><p>Déclenchement ${pending} : réparez 1 Dégât sur 1 Unité alliée, ou ignorez cette Réaction</p><div class="modal-actions"><button class="primary-btn" id="use-hacking">UTILISER</button><button class="action-btn" id="skip-hacking">PASSER</button></div></div></div></div>`;
    modal.classList.add("show");lockResolutionModal(modal);
    modal.querySelector("#use-hacking").addEventListener("click",()=>{
      closeModal();
      selectAlly(unit,Infinity,`Hacking System (${pending}) : choisissez une Unité alliée pour réparer 1 Dégât`,repair,target=>target.hp<target.maxHp,{onCancel:()=>offerHackingSystem(unit,onComplete)});
    });
    modal.querySelector("#skip-hacking").addEventListener("click",()=>{consumeTrigger();addLog("Hacking System : ignoré");closeModal();renderAll();continuePending();});
  }

  function offerEscapeFromSide7(unit,onComplete=()=>{}){
    if(unit.id!=="hero-gundam"||uniCombatBlocked(unit.team)){onComplete();return;}
    if(isAiTeam(unit.team)){unit.energy+=1;addLog("IA · Escape from Side 7 : Énergie +1");renderAll();onComplete();return;}
    const modal=ensureModal();
    modal.innerHTML=`<div class="modal-card tactic-confirm-modal"><div class="tactic-confirm-layout"><img class="modal-card-image" src="${unit.card}" alt="${unit.name}"><div><span class="eyebrow">RÉACTION D’UNITÉ // APRÈS SECOURS</span><h2>Escape from Side 7</h2><p>Gagnez 1 Énergie ou ignorez cette Réaction</p><div class="modal-actions"><button class="primary-btn" id="use-escape">Utiliser la Réaction</button><button class="action-btn" id="skip-escape">Ignorer</button></div></div></div></div>`;
    modal.classList.add("show");lockResolutionModal(modal);
    modal.querySelector("#use-escape").addEventListener("click",()=>{unit.energy+=1;addLog("Escape from Side 7 : Énergie +1");closeModal();renderAll();onComplete();});
    modal.querySelector("#skip-escape").addEventListener("click",()=>{closeModal();onComplete();});
  }

  function rescueGarrison(unit,range,useAction,onSuccess=null,onComplete=()=>{},options={}) {
    const targets=state.garrisons.filter(g=>g.team===unit.team&&!g.kyciliaPost&&(!options.onlyId||g.id===options.onlyId)&&E.distance(unit,g)<=range&&(!options.requireLos||E.hasLineOfSight(state,unit,g))).sort((a,b)=>E.distance(unit,a)-E.distance(unit,b));
    if (!targets.length) { addLog("Aucune Garnison alliée à portée de Secours");renderAll();return false; }
    const commit=target=>{
      clearAdvanceUndo(unit);
      if(useAction){state.activation.actionUsed=true;payTimeline(unit,D.rules.rescue.timeline);}
      state.garrisons=state.garrisons.filter(g=>g.id!==target.id);state.vp[unit.team]+=D.rules.rescue.vp;E.recordGarrisonRescue(state,unit);
      if(unit.id==="mechazawa")queueHackingSystem(unit.team);
      if(onSuccess)onSuccess();
      addLog(`${unit.name} secourt une Garnison — +${D.rules.rescue.vp} PV`);
      const continueResponses=()=>{const next=()=>offerEscapeFromSide7(unit,()=>offerRescueMechanics(unit,()=>offerHackingSystem(unit,onComplete)));if((unit.originalId||unit.id)==="torohachi")uniSupply(unit,next);else if((unit.originalId||unit.id)==="ball"&&unit.zone==="board"){addLog("Attitude Control Vernier : déplacement de 2 cases possible");const started=startMoveFor(unit,2,0,"Attitude Control Vernier",moved=>afterUnitMove(unit,"ability",next,moved),{allowStay:true});if(!started)next();else if(isAiTeam(unit.team))scheduleAiResolveMode();}else next();};
      const rescueCards=["shield-recovery","logistics-relay"].filter(id=>factionHasTactic(unit.team,id)&&inHand(unit.team,id)&&!isUsed(id,unit.team)).map(id=>getTactic(id,unit.team));
      if(rescueCards.length&&!state.activation.tacticUsed[unit.team])openResponse(rescueCards,card=>{useResponse(card);if(card.id==="shield-recovery")grantUpgrade(unit,"shield",1);else grantUpgrade(unit,"speed",1);closeModal();renderAll();continueResponses();},continueResponses);
      else continueResponses();
      renderAll();
    };
    if(targets.length===1){commit(targets[0]);return true;}
    mode={type:"select-garrison",unitId:unit.id,targets:new Set(targets.map(target=>E.key(target.q,target.r))),returnMenu:"main",hint:`Secours : choisissez une Garnison alliée à Portée ${range}`,callback:commit,onCancel:onComplete};menuOpen=true;renderAll();return true;
  }

  function handleTactic(id) {
    const unit=activeUnit();
    const owner=matchMode==="ai"?humanTeam:unit?.team;
    const card=getTactic(id,owner); if (!card||!inHand(owner,id)) return;
    const issue=tacticPlayIssue(card,unit,owner);
    showCard(card,issue||"Vérifiez la capacité puis appuyez sur Confirmer pour jouer la carte",!issue?()=>{
      const use=()=>card.timing==="ATTACK"?useAttackTactic(card):useCommandTactic(card);
      if(movementDraft)commitMovementDraft(use);else use();
    }:null);
  }

  function tacticPlayIssue(card,unit,owner) {
    if(isUsed(card.id,owner))return "Cette carte a déjà été utilisée";
    if(!["COMMAND","ATTACK"].includes(card.timing))return "Une Réaction ne peut être jouée que lorsque son déclencheur se produit";
    if(state.activation.tacticUsed[owner])return "Ce camp a déjà joué une Tactique pendant cette Activation";
    if(attackResolutionBusy())return "Attendez que l’attaque en cours soit entièrement résolue";
    if(mode)return "Annulez d’abord la sélection de cible en cours";
    if(card.timing==="ATTACK"&&state.activation.actionUsed)return "Action principale déjà utilisée";
    return commandTacticIssue(card,unit);
  }

  function commandTacticIssue(card,unit) {
    if(!unit||unit.team!==tacticOwner(card))return "Utilisable uniquement pendant une Activation du camp propriétaire de la carte";
    if(card.unitOnly&&exUnitId(unit)!==card.unitOnly)return `Utilisable uniquement par ${D.units.find(candidate=>candidate.id===card.unitOnly)?.name||"l’Unité désignée"}`;
    if(card.team==="witch"&&card.timing==="COMMAND")return exCommandIssue(card,unit);
    if(card.team==="unicorn"&&card.timing==="COMMAND")return uniCommandIssue(card,unit);
    if(["dx01-common","trait-ef","trait-zeon"].includes(card.team))return dxCommandIssue(card,unit);
    if(card.id==="entrenched-position"&&unit.id!=="guntank")return "Utilisable uniquement quand Guntank est actif";
    if(card.id==="forward-artillery"&&unit.id!=="guncannon")return "Utilisable uniquement quand Guncannon est actif";
    if(card.id==="last-shot-counts"&&unit.id!=="gundam")return "Utilisable uniquement quand Gundam est actif";
    if(card.id==="rescued-extraction"&&unit.id!=="zaku-line")return "Utilisable uniquement quand Zaku II : Line Breaker est actif";
    if(card.id==="rescued-extraction"&&!hasOwnGarrisonInRange(unit,3,true))return "Aucune Garnison alliée à Portée 3 et en ligne de vue";
    if(card.id==="crimson-execution"&&!['chars-zaku','red-comet-zaku'].includes(unit.id))return "Utilisable uniquement quand Char’s Zaku II est actif";
    if(card.id==="heros-might"&&(state.rescuedGarrisons?.[unit.team]||0)<3)return "Vous devez d’abord avoir secouru au moins 3 Garnisons au total";
    if(card.id==="field-engineers"&&unit.hp>=unit.maxHp)return "Cette Unité n’a aucun Dégât à réparer";
    if(card.id==="ghost-step"&&(unit.zone==="reserve"||!E.reachable(state,unit,2).size))return "Aucune case de destination légale pour Ghost Step";
    if(card.id==="armor-shatter"&&!E.livingEnemies(state,unit).some(target=>E.distance(unit,target)===1))return "Aucune Unité ennemie adjacente";
    if(card.id==="berserk"&&unit.hp<=1)return "EVA-01 doit avoir plus de 1 HP";
    if(card.id==="kira-kira"&&state.activation.actionUsed)return "KIRA KIRA! doit être joué avant de déclarer l’attaque, et l’Action principale doit encore être disponible";
    if(card.id==="lock-down"&&!E.livingEnemies(state,unit).some(target=>E.distance(unit,target)<=3&&E.hasLineOfSight(state,unit,target)))return "Aucune Unité ennemie à Portée 3 et en ligne de vue";
    if(card.id==="breaking-line"&&!E.livingEnemies(state,unit).some(target=>E.distance(unit,target)<=3&&E.hasLineOfSight(state,unit,target)))return "Aucune Unité ennemie à Portée 3 et en ligne de vue";
    if(card.id==="sudden-pressure"){
      const hasUnit=E.livingEnemies(state,unit).some(target=>E.distance(unit,target)<=3&&E.hasLineOfSight(state,unit,target));
      const hasGarrison=state.garrisons.some(target=>target.team!==unit.team&&E.distance(unit,target)<=3&&E.hasLineOfSight(state,unit,target));
      if(!hasUnit&&!hasGarrison)return "Aucune Unité ni Garnison ennemie à Portée 3 et en ligne de vue";
    }
    return "";
  }

  function markCommand(card) { const team=tacticOwner(card);const unit=activeUnit();if(unit?.team===team)clearAdvanceUndo(unit);E.retireTacticCard(state,team,card.id);state.activation.tacticUsed[team]=true;addLog(`Tactique jouée : ${card.name}`); }
  function useResponse(card) { const team=tacticOwner(card);E.retireTacticCard(state,team,card.id);state.activation.tacticUsed[team]=true;addLog(`Réaction : ${card.name}`); }

  function continueCrimsonExecution(card,unit) {
    if(!unit||unit.id!==state.activeUnitId||unit.zone!=="board")return false;
    if(!isUsed(card.id,tacticOwner(card)))markCommand(card);
    const heatHawk=unit.weapons.find(weapon=>weapon.id==="char-heat-hawk"||weapon.id==="red-comet-heat-hawk");
    if(!heatHawk){addLog("Crimson Execution : données de Heat Hawk introuvables");renderAll();return false;}
    addLog("Crimson Execution : Attaque Heat Hawk · Chronologie 0");
    const started=beginAttack(heatHawk,{free:true,required:true,attackAgainPrompt:true});
    if(!started){
      // The Attack is mandatory only when a legal target exists. If the Dash ends
      // with no legal Heat Hawk target, the committed Tactic resolves safely here.
      addLog("Crimson Execution : aucune cible légale pour Heat Hawk après le Sprint — partie Attaque ignorée, fin de l’effet");
      mode=null;menuOpen=true;menuView="main";renderAll();
      return true;
    }
    return true;
  }

  function useAttackTactic(card){
    const unit=activeUnit();
    if(commandTacticIssue(card,unit)||!card.weapon)return false;
    const started=beginAttack({...card.weapon},{onDeclare:()=>markCommand(card)});
    if(!started)addLog(`${card.name} : aucune ligne ni cible attaquable`);
    return started;
  }

  function resolveGundamGo(card) {
    const unit=activeUnit();
    const owner=tacticOwner(card);
    const allies=state.units.filter(candidate=>candidate.team===owner&&candidate.zone==="board");
    markCommand(card);
    if(!allies.length){addLog("GUNDAM GO! : aucune Unité sur le terrain à déplacer");renderAll();return;}
    const remaining=new Set(allies.map(candidate=>candidate.id));
    const finish=()=>{mode=null;menuOpen=true;menuView="main";renderAll();};
    const moveOne=(ally,onDone)=>{
      if(!ally||ally.zone!=="board"){onDone();return;}
      const started=startMoveFor(ally,1,0,"GUNDAM GO!",moved=>afterUnitMove(ally,"tactic",onDone,moved),{allowStay:true,returnMenu:"main",onCancel:onDone});
      if(!started){onDone();return;}
      if(isAiTeam(owner)){
        const reachable=E.reachable(state,ally,1);
        const choice=A.chooseMove(state,ally,reachable.keys(),D,E,true);
        if(choice)aiPreferredTargetKey=E.key(choice.q,choice.r);
        scheduleAiResolveMode();
      }
    };
    if(isAiTeam(owner)){
      const queue=[...allies];
      const next=()=>{const ally=queue.shift();if(!ally){finish();return;}remaining.delete(ally.id);moveOne(ally,next);};
      next();return;
    }
    const chooseNext=()=>{
      const choices=[...remaining].map(id=>state.units.find(candidate=>candidate.id===id)).filter(candidate=>candidate?.zone==="board");
      if(!choices.length){finish();return;}
      const modal=ensureModal();
      modal.innerHTML=`<div class="modal-card"><span class="eyebrow">GUNDAM GO! // DÉPLACEMENT D’ÉQUIPE</span><h2>Choisissez l’Unité qui se déplace jusqu’à 1 case</h2><p>Chaque Unité ne peut en profiter qu’une fois ; il s’agit d’un déplacement normal</p><div class="modal-actions">${choices.map(ally=>`<button class="primary-btn" data-gundam-go-unit="${ally.id}">${ally.name}</button>`).join("")}<button class="action-btn" id="finish-gundam-go">Terminer l’effet</button></div></div>`;
      modal.classList.add("show");lockResolutionModal(modal);
      modal.querySelectorAll("[data-gundam-go-unit]").forEach(button=>button.addEventListener("click",()=>{
        const ally=state.units.find(candidate=>candidate.id===button.dataset.gundamGoUnit);
        if(!ally)return;
        remaining.delete(ally.id);closeModal();moveOne(ally,chooseNext);
      }));
      modal.querySelector("#finish-gundam-go").addEventListener("click",()=>{closeModal();finish();});
    };
    chooseNext();
  }

  // --- Deluxe Set 01 / Paint Pack 01 : cartes COMMAND ---
  // (les tests chargent les fonctions une à une : pas de constante partagée ici, on se fie au `team` de la carte)
  function dxInRange(unit,target,range){return E.distance(unit,target)<=range&&(E.distance(unit,target)<=1||E.hasLineOfSight(state,unit,target));}
  // Déplacement d'une Garnison (White Base Support, Guerrilla Tactics) : jusqu'à 2 cases, à travers des cases libres,
  // arrivée sur une case vide.
  // « Move 2 » d'une Garnison (White Base Support, Guerrilla Tactics) : glossaire du livret, le déplacement est
  // soumis aux ennemis et au terrain comme tout autre (dénivelé, eau, engagement), et traverse les alliés.
  // On réutilise le calcul des Unités avec un pion fictif ; la Garnison finit sur une case vide.
  function dxGarrisonMoves(garrison){
    const mover={id:`garrison-move-${garrison.id}`,team:garrison.team,q:garrison.q,r:garrison.r,zone:"board",upgrades:{shield:0,speed:0,strength:0},statuses:{},hp:1};
    return [...E.reachable(state,mover,2).keys()].map(k=>{const [q,r]=E.fromKey(k);return {q,r};}).filter(h=>!(h.q===garrison.q&&h.r===garrison.r)&&E.emptyHex(state,h.q,h.r));
  }
  function dxMoveGarrison(unit,label,score,after){
    const movable=state.garrisons.filter(g=>g.team===unit.team&&!g.kyciliaPost&&dxGarrisonMoves(g).length);
    exChoose(unit.team,movable,`${label.toUpperCase()} // CHOISIR UNE GARNISON`,garrison=>{
      exSelectHex(unit,dxGarrisonMoves(garrison),`${label} : choisissez la nouvelle case de la Garnison (2 cases max)`,h=>{garrison.q=h.q;garrison.r=h.r;addLog(`${label} : une Garnison se déplace en ${h.q},${h.r}`);renderAll();after(garrison);},()=>after(garrison),h=>score(garrison,h));
    },()=>{menuOpen=true;renderAll();},g=>`Garnison en ${g.q},${g.r}`,g=>Math.max(...dxGarrisonMoves(g).map(h=>score(g,h))));
  }
  // Three Man Team : Unités RX-78-2 / RX-77-2 / RX-75 alliées ayant une arme de Chronologie 2 avec une cible.
  function dxThreeManOptions(team){
    return state.units.filter(u=>u.team===team&&u.zone==="board"&&["RX-78-2","RX-77-2","RX-75"].includes(u.model))
      .map(u=>({unit:u,weapons:u.weapons.filter(w=>w.timeline===2&&(usesSpecialAoeLine(w)||E.legalWeaponTargets(state,u,w).length))})).filter(entry=>entry.weapons.length);
  }
  function dxCommandIssue(card,unit){
    if(!unit||unit.zone!=="board")return "L’Unité active doit être sur le plateau";
    const foes=E.livingEnemies(state,unit);
    if(card.id==="patch-system"&&unit.hp>=unit.maxHp&&!Object.values(unit.statuses||{}).some(Boolean))return "Aucun Dégât ni effet de statut à retirer";
    if(card.id==="shoulder-bash-tactic"&&![...foes,...state.garrisons.filter(g=>g.team!==unit.team)].some(t=>E.distance(unit,t)===1))return "Aucune Unité ennemie adjacente";
    if(card.id==="contest-ground"&&(E.supplyScenario(state)||!state.objectives.some(o=>E.distance(unit,o)<=1)))return "Aucun Objectif à contester sur cette case ou à côté";
    if(card.id==="breaker-sweep"&&!foes.some(t=>dxInRange(unit,t,2)&&totalUpgrades(t)>0))return "Aucune Unité ennemie améliorée à Portée 2";
    if(card.id==="clean-shot"&&!foes.some(t=>dxInRange(unit,t,3)))return "Aucune Unité ennemie à Portée 3";
    if(card.id==="pin-down"&&!foes.some(t=>dxInRange(unit,t,2)))return "Aucune Unité ennemie à Portée 2";
    if(card.id==="dominion-of-zeong"&&(unit.originalId||unit.id)!=="zeong")return "Utilisable uniquement quand Zeong est actif";
    if(card.id==="hyperspeed"&&(unit.originalId||unit.id)!=="dx-gundam")return "Utilisable uniquement quand Gundam [Committed to the End] est actif";
    if(card.id==="amuros-guidance"&&!(state.evacLaunches||[]).some(l=>l.team===unit.team&&!E.evacPinned(state,l)))return "Aucune capsule d’évacuation alliée ne peut se déplacer";
    if(card.id==="casvals-vengeance"&&!state.units.some(z=>z.team===unit.team&&z.zone==="board"&&(z.originalId||z.id)==="zeong"))return "Zeong n’est pas sur le champ de bataille";
    if(card.id==="kycilias-final-stand"&&!kyciliaStandTargets(unit.team).length)return "Aucune Unité ennemie à Portée 3 d’un Objectif que vous contrôlez";
    if(["white-base-support","guerrilla-tactics"].includes(card.id)&&!state.garrisons.some(g=>g.team===unit.team&&!g.kyciliaPost&&dxGarrisonMoves(g).length))return "Aucune Garnison alliée ne peut se déplacer";
    if(card.id==="three-pronged-assault"&&(unit.originalId||unit.id)!=="rick-dom")return "Utilisable uniquement quand Rick Dom est actif";
    if(card.id==="three-man-team"&&!dxThreeManOptions(unit.team).length)return "Aucun Gundam, Guncannon ou Guntank allié ne peut attaquer avec une arme de Chronologie 2";
    if(card.id==="minefield-cascade"){
      if((unit.originalId||unit.id)!=="zaku-minelayer")return "Utilisable uniquement quand Zaku Minelayer est actif";
      if(!(state.fusionCharges||[]).some(c=>c.kind==="mine"&&c.team===unit.team))return "Aucune Space Mine alliée sur le plateau";
    }
    if(card.id==="all-in"){
      if((unit.originalId||unit.id)!=="pa-guncannon")return "Utilisable uniquement quand Guncannon « In Position » est actif";
      const cannon=unit.weapons.find(w=>w.id==="pa-guncannon-240mm");
      if(!cannon||!E.legalWeaponTargets(state,unit,cannon).length)return "Aucune cible pour 240mm Low-Recoil Cannon";
    }
    if(card.id==="bulwark-siege"&&(unit.originalId||unit.id)!=="pa-guntank")return "Utilisable uniquement quand Guntank « Battlefield Bombarder » est actif";
    if(card.id==="dig-in"){
      if((unit.originalId||unit.id)!=="dx-guntank")return "Utilisable uniquement quand Guntank « Long-Range Support » est actif";
      // « Guntank captures an Objective it is on or adjacent to. Then, it makes an additional attack » : jouable dès qu'un
      // Objectif est à côté, même déjà à vous (pour l'attaque supplémentaire).
      if(E.supplyScenario(state)||!state.objectives.some(o=>E.distance(unit,o)<=1))return "Aucun Objectif à capturer sur cette case ou à côté";
    }
    if(card.id==="dominion-of-zeong"&&!E.allEnemies(state,unit).some(t=>dxInRange(unit,t,3)))return "Aucun ennemi à Portée 3";
    if(card.id==="through-the-debris"&&!E.hasTrait(unit,"trait-zeon"))return "Utilisable uniquement quand une Unité Zeon est active";
    if(card.id==="zeonic-devotion"&&!state.units.some(z=>z.team===unit.team&&z.zone==="board"&&E.hasTrait(z,"trait-zeon")&&E.allEnemies(state,z).some(t=>dxInRange(z,t,2))))return "Aucune Unité Zeon alliée n’a d’ennemi à Portée 2";
    return "";
  }
  // --- Operation Star One : cartes, capsules d'évacuation, guidage d'Amuro --------------------------------
  const drawOne=(team,label)=>{if(state.tacticDecks[team]?.length){state.hands[team].push(state.tacticDecks[team].shift());addLog(`${label} : Pioche 1`);}};
  function kyciliaStandTargets(team){return E.livingEnemies(state,{team}).filter(e=>!e.carrier&&state.objectives.some(o=>o.owner===team&&E.distance(o,e)<=3));}
  // Une capsule est mieux près des Unités alliées et loin des ennemis.
  function evacScore(team,h){const allies=state.units.filter(u=>u.team===team&&u.zone==="board"&&!u.carrier),foes=E.livingEnemies(state,{team}).filter(u=>!u.carrier);
    return -(allies.length?Math.min(...allies.map(u=>E.distance(u,h))):9)*2+(foes.length?Math.min(...foes.map(u=>E.distance(u,h))):9);}
  // Déplace des capsules l'une après l'autre (count capsules, steps cases chacune), puis next().
  function moveEvacLaunches(actor,count,steps,label,next){
    const used=new Set();
    const step=left=>{
      const movable=(state.evacLaunches||[]).filter(l=>l.team===actor.team&&!E.evacPinned(state,l)&&!used.has(l.id));
      if(!left||!movable.length){renderAll();next();return;}
      exChoose(actor.team,movable,`${label.toUpperCase()} · CAPSULE`,launch=>{
        used.add(launch.id);
        exSelectHex(actor,E.evacDestinations(state,launch,steps),`${label} : nouvelle case de la capsule (${steps} cases au plus)`,h=>{launch.q=h.q;launch.r=h.r;addLog(`${label} : une capsule d’évacuation se déplace`);step(left-1);},()=>step(left-1),h=>evacScore(actor.team,h));
      },()=>{renderAll();next();},l=>`Capsule en ${l.q},${l.r}`,l=>-evacScore(actor.team,l));
    };
    step(count);
  }
  function starOneTactic(card,unit,done){
    if(card.id==="hyperspeed"){markCommand(card);unit.hyperspeed=true;addLog("Hyperspeed : Hyper Bazooka coûte Chronologie -3 (minimum 1) pendant cette Activation");done();return;}
    if(card.id==="amuros-guidance"){markCommand(card);moveEvacLaunches(unit,2,2,"Amuro’s Guidance",()=>{drawOne(unit.team,"Amuro’s Guidance");done();});return;}
    if(card.id==="n-field-assault"){
      markCommand(card);
      const label={shield:"Bouclier",speed:"Vitesse",strength:"Force"};
      if(E.vantageController(state)===unit.team){for(const type of ["shield","speed","strength"])grantUpgrade(unit,type,1);addLog(`N Field Assault : ${unit.name} gagne 1 Amélioration de chaque type (point d’observation contrôlé)`);done();return;}
      exChoose(unit.team,["shield","speed","strength"],"N FIELD ASSAULT · AMÉLIORATION",type=>{grantUpgrade(unit,type,1);addLog(`N Field Assault : ${unit.name} gagne 1 Amélioration ${label[type]}`);done();},null,type=>label[type],type=>type===A.chooseUpgrade(unit,true)?2:1);
      return;
    }
    if(card.id==="casvals-vengeance"){
      const zeong=state.units.find(z=>z.team===unit.team&&z.zone==="board"&&(z.originalId||z.id)==="zeong");markCommand(card);
      const finish=()=>{
        const post=E.kyciliaPost(state);
        if(post&&state.phase===2&&E.distance(zeong,post)===1){state.garrisons=state.garrisons.filter(g=>g!==post);state.vp[unit.team]+=10;addLog("Casval’s Vengeance : Zeong détruit le poste de commandement de Kycilia — +10 PV");E.noteMatchEvent(state,{kind:"post",team:unit.team,unit:zeong.name,vp:10});}
        done();
      };
      const started=E.reachable(state,zeong,2).size&&startMoveFor(zeong,2,0,"Casval’s Vengeance",moved=>afterUnitMove(zeong,"ability",finish,moved),{allowStay:true});
      if(!started){finish();return;}
      if(isAiTeam(unit.team)){const post=E.kyciliaPost(state);const keys=[...E.reachable(state,zeong,2).keys()].map(k=>{const [q,r]=E.fromKey(k);return {q,r};});
        const best=post?keys.sort((a,b)=>E.distance(a,post)-E.distance(b,post))[0]:keys.sort((a,b)=>A.positionScore(state,zeong,b.q,b.r,D,E)-A.positionScore(state,zeong,a.q,a.r,D,E))[0];
        if(best)aiPreferredTargetKey=E.key(best.q,best.r);scheduleAiResolveMode();}
      return;
    }
    if(card.id==="kycilias-final-stand"){
      markCommand(card);
      const struck=[];
      const hit=(left,next)=>{const options=kyciliaStandTargets(unit.team).filter(e=>!struck.includes(e.id));if(!left||!options.length){next();return;}
        exChoose(unit.team,options,`KYCILIA’S FINAL STAND · CIBLE ${3-left}/2`,foe=>{struck.push(foe.id);damageUnitResolved(unit,foe,1,"Kycilia’s Final Stand","direct",()=>hit(left-1,next));},()=>next(),foe=>`${foe.name} · HP ${foe.hp}`,foe=>foe.hp<=1?50+(foe.vp||0):10-foe.hp*.2);};
      hit(2,()=>{if(E.kyciliaPost(state))drawOne(unit.team,"Kycilia’s Final Stand");done();});
      return;
    }
  }
  function rescueEvac(unit){
    const targets=E.evacRescueTargets(state,unit);if(!targets.length)return;
    const commit=launch=>{clearAdvanceUndo(unit);state.activation.actionUsed=true;payTimeline(unit,2);state.evacLaunches=state.evacLaunches.filter(l=>l!==launch);state.vp[unit.team]+=5;
      addLog(`${unit.name} secourt une capsule d’évacuation de la White Base — +5 PV`);E.noteMatchEvent(state,{kind:"evac",team:unit.team,unit:unit.name,vp:5});menuOpen=true;renderAll();};
    if(targets.length===1){commit(targets[0]);return;}
    exChoose(unit.team,targets,"SECOURIR UNE CAPSULE",commit,()=>{menuOpen=true;renderAll();},l=>`Capsule en ${l.q},${l.r}`,()=>1);
  }
  // Guidage d'Amuro : pendant chaque Activation du RX-78-2, COMMAND : une capsule alliée se déplace de 3 cases.
  function amuroAvailable(unit){return !!D.map.starOne&&(unit?.originalId||unit?.id)==="dx-gundam"&&unit.zone==="board"&&!state.activation.amuroUsed&&(state.evacLaunches||[]).some(l=>l.team===unit.team&&!E.evacPinned(state,l));}
  function amuroGuide(unit){if(!amuroAvailable(unit))return;state.activation.amuroUsed=true;clearAdvanceUndo(unit);moveEvacLaunches(unit,1,3,"Guidage d’Amuro",()=>{menuOpen=true;renderAll();});}

  function dxUseTactic(card,unit){
    const done=()=>{menuOpen=true;renderAll();};
    if(["hyperspeed","amuros-guidance","n-field-assault","casvals-vengeance","kycilias-final-stand"].includes(card.id)){starOneTactic(card,unit,done);return;}
    if(card.id==="patch-system"){
      markCommand(card);const repair=Math.min(2,unit.maxHp-unit.hp);unit.hp+=repair;unit.statuses={slow:false,fracture:false,disarm:false};
      addLog(`Patch System : ${unit.name} répare ${repair} Dégât(s) et retire ses effets de statut`);done();return;
    }
    if(card.id==="focus"){markCommand(card);unit.energy+=1;addLog(`Focus : ${unit.name} gagne 1 Énergie`);done();return;}
    if(card.id==="contest-ground"){
      markCommand(card);
      const labels={captured:"Objectif pris",neutralized:"Objectif neutralisé",held:"Objectif conservé",blocked:"contestation perdue"};
      for(const result of E.contestObjectives(state,unit))addLog(`Contest Ground : Objectif ${result.objective.number} — ${labels[result.action]||result.action} (${result.friendly}-${result.enemy})`);
      done();return;
    }
    if(card.id==="shoulder-bash-tactic"){
      selectEnemy(unit,1,"Shoulder Bash : choisissez une Unité ennemie adjacente à pousser de 2 cases",target=>{markCommand(card);beginPushDirection(unit,target,2,()=>renderAll(),"Shoulder Bash");},()=>true,{ignoreLos:true,includeGarrisons:true});return;
    }
    if(card.id==="breaker-sweep"){
      selectEnemy(unit,2,"Breaker Sweep : choisissez une Unité ennemie améliorée à Portée 2",target=>{
        markCommand(card);addLog(`Breaker Sweep : jusqu’à 2 Améliorations détruites sur ${target.name}`);
        destroyBreakingBlowUpgrades(unit.team,[target],()=>destroyBreakingBlowUpgrades(unit.team,[target],()=>renderAll()));
      },target=>totalUpgrades(target)>0);return;
    }
    if(card.id==="clean-shot"){
      selectEnemy(unit,3,"Clean Shot : choisissez une Unité ennemie à Portée 3",target=>{
        markCommand(card);
        damageUnitResolved(unit,target,1,"Clean Shot","direct",({defeated}={})=>{
          if(defeated&&state.tacticDecks[unit.team].length){state.hands[unit.team].push(state.tacticDecks[unit.team].shift());addLog("Clean Shot : Unité détruite — Pioche 1");}
          renderAll();
        });
      });return;
    }
    if(card.id==="ball-reinforcements"||card.id==="oggo-reinforcements"){
      markCommand(card);
      const added=E.addReinforcement(state,card.id==="ball-reinforcements"?"ball":"oggo",unit.team);
      addLog(added?`${card.name} : ${added.name} entre en réserve et jouera à la fin de la manche suivante`:`${card.name} : renfort indisponible`);done();return;
    }
    if(card.id==="guerrilla-tactics"){
      markCommand(card);
      const foesNear=h=>E.allEnemies(state,{team:unit.team}).filter(t=>t.q!==null&&t.q!==undefined&&(t.zone===undefined||t.zone==="board")&&E.distance(t,h)===1);
      dxMoveGarrison(unit,"Guerrilla Tactics",(g,h)=>foesNear(h).length*10,garrison=>{
        const victims=foesNear(garrison);
        if(!victims.length){addLog("Guerrilla Tactics : aucun ennemi adjacent à la Garnison");done();return;}
        exChoose(unit.team,victims,"GUERRILLA TACTICS // CIBLE",victim=>exDeal({team:garrison.team,name:"Garnison",q:garrison.q,r:garrison.r},victim,2,"Guerrilla Tactics",()=>{renderAll();done();}),done,v=>`${v.name||"Garnison"} · 2 Dégâts`,v=>(v.weapons?10:4)-(v.hp||1));
      });
      return;
    }
    if(card.id==="white-base-support"){
      markCommand(card);
      const alliesNear=h=>state.units.filter(a=>a.team===unit.team&&a.zone==="board"&&E.distance(a,h)===1);
      dxMoveGarrison(unit,"White Base Support",(g,h)=>alliesNear(h).length*10,garrison=>{
        const finish=()=>{
          if((state.rescuedGarrisons?.[unit.team]||0)>=3&&state.tacticDecks[unit.team].length){state.hands[unit.team].push(state.tacticDecks[unit.team].shift());addLog("White Base Support : 3 Garnisons secourues ou plus — Pioche 1");}
          done();
        };
        const rescuers=alliesNear(garrison);
        if(!rescuers.length||!state.garrisons.includes(garrison)){addLog("White Base Support : aucune Unité alliée adjacente à la Garnison");finish();return;}
        exChoose(unit.team,rescuers,"WHITE BASE SUPPORT // SECOURS",rescuer=>{if(!rescueGarrison(rescuer,1,false,null,finish,{onlyId:garrison.id}))finish();},finish,a=>`${a.name} secourt la Garnison`);
      });
      return;
    }
    if(card.id==="three-man-team"){
      markCommand(card);
      const entries=dxThreeManOptions(unit.team);
      const next=()=>{
        const entry=entries.shift();
        if(!entry){menuOpen=true;renderAll();return;}
        if(entry.unit.zone!=="board"){next();return;}
        const weapons=entry.weapons.filter(w=>usesSpecialAoeLine(w)||E.legalWeaponTargets(state,entry.unit,w).length);
        if(!weapons.length){next();return;}
        exChoose(unit.team,weapons,`THREE MAN TEAM // ${entry.unit.name.toUpperCase()}`,weapon=>{
          E.advanceUnitTimeline(state,entry.unit,1);addLog(`Three Man Team : ${entry.unit.name} attaque avec ${weapon.name} · Chronologie 1`);
          const started=beginAttackFor(entry.unit,{...weapon},{free:true,required:true,onComplete:next});
          if(!started){next();return;}
          renderAll();if(isAiTeam(entry.unit.team))scheduleAiResolveMode();
        },next,weapon=>`${weapon.name} · Chronologie 1`,weapon=>weapon.strength);
      };
      next();return;
    }
    if(card.id==="federation-advance"){
      markCommand(card);unit.tempStrength=(unit.tempStrength||0)+2;unit.nextAttackStrength=(unit.nextAttackStrength||0)+2;
      addLog(`Federation Advance : la prochaine attaque de ${unit.name} gagne Force +2`);
      const movers=state.units.filter(ally=>ally.team===unit.team&&ally.zone==="board"&&E.hasTrait(ally,"trait-ef"));
      const next=()=>{
        const ally=movers.shift();
        if(!ally){menuOpen=true;renderAll();return;}
        if(ally.zone!=="board"){next();return;}
        const started=startMoveFor(ally,1,0,`Federation Advance · ${ally.name}`,moved=>afterUnitMove(ally,"tactic",next,moved),{allowStay:true,ignoreEngagement:true,ignoreElevation:true,ignoreWater:true,onCancel:next});
        if(!started)next();else if(isAiTeam(ally.team))scheduleAiResolveMode();
      };
      next();return;
    }
    if(card.id==="minefield-cascade"){
      markCommand(card);
      const mines=()=>(state.fusionCharges||[]).filter(c=>c.kind==="mine"&&c.team===unit.team);
      const detonate=()=>{
        // « Detonate any number of allied Space Mines » : le joueur choisit lesquelles (une mine sans ennemi autour
        // revient simplement dans la réserve). Proposées d'office : celles qui touchent un ennemi.
        const all=mines(),armed=all.filter(c=>E.fusionVictims(state,c).length);
        if(!all.length){done();return;}
        const blow=selected=>{
          if(!selected.length){done();return;}
          const queue=selected.slice();
          const nextMine=()=>{
            const charge=queue.shift();
            if(!charge){renderAll();return;}
            if(!state.fusionCharges.includes(charge)){nextMine();return;}
            const owner=state.units.find(u=>u.id===charge.ownerId&&u.team===charge.team)||unit,victims=E.fusionVictims(state,charge);
            E.removeFusionCharge(state,charge);if(owner.spaceMines!==undefined)owner.spaceMines+=1;
            addLog(`Minefield Cascade : explosion en ${charge.q},${charge.r} — 2 Dégâts pour ${victims.length} ennemi(s)`);
            const nextVictim=()=>{const victim=victims.shift();if(!victim){nextMine();return;}exDeal(owner,victim,2,"Space Mine",nextVictim);};nextVictim();
          };
          nextMine();
        };
        exChooseSubset(unit.team,all,"MINEFIELD CASCADE // EXPLOSION",blow,done,c=>`Mine en ${c.q},${c.r} · ${E.fusionVictims(state,c).length} ennemi(s)`,()=>armed);
      };
      let moved=0;
      const moveStep=()=>{
        const movable=isAiTeam(unit.team)||moved>=2?[]:mines().filter(c=>E.neighbors(c.q,c.r).some(([q,r])=>E.emptyHex(state,q,r)));
        if(!movable.length){detonate();return;}
        exChoose(unit.team,movable,`MINEFIELD CASCADE // DÉPLACER UNE MINE (${moved+1}/2)`,mine=>{
          const cells=E.neighbors(mine.q,mine.r).filter(([q,r])=>E.emptyHex(state,q,r)).map(([q,r])=>({q,r}));
          exSelectHex(unit,cells,"Minefield Cascade : choisissez la nouvelle case de la mine",h=>{mine.q=h.q;mine.r=h.r;moved++;addLog(`Minefield Cascade : une Space Mine se déplace en ${h.q},${h.r}`);renderAll();moveStep();},moveStep);
        },detonate,mine=>`Mine en ${mine.q},${mine.r}`);
      };
      moveStep();return;
    }
    if(card.id==="all-in"){
      markCommand(card);addLog("All In : attaque supplémentaire de 240mm Low-Recoil Cannon · Chronologie 0");
      if(!beginAttack(unit.weapons.find(w=>w.id==="pa-guncannon-240mm"),{free:true,required:true}))renderAll();
      return;
    }
    if(card.id==="bulwark-siege"){
      const fracture=()=>{
        if(unit.zone!=="board"){renderAll();return;}
        const victims=E.livingEnemies(state,unit).filter(t=>dxInRange(unit,t,2));victims.forEach(t=>applyDebuff(t,"fracture"));
        addLog(`Bulwark Siege : Fracture pour ${victims.length?victims.map(t=>t.name).join(", "):"aucune Unité ennemie à Portée 2"}`);menuOpen=true;renderAll();
      };
      const started=startMoveFor(unit,2,0,"Bulwark Siege",moved=>{markCommand(card);afterUnitMove(unit,"tactic",fracture,moved);},{allowStay:true});
      if(!started){markCommand(card);fracture();}
      return;
    }
    if(card.id==="dig-in"){
      markCommand(card);
      const nearby=state.objectives.filter(o=>E.distance(unit,o)<=1);
      const attackAfter=()=>{
      const missile=unit.weapons.find(w=>w.id==="dx-guntank-bop-missile");
      if(missile&&E.legalWeaponTargets(state,unit,missile).length){
        payTimeline(unit,1);addLog("Dig In : attaque supplémentaire de Quadruple Bop Missile · Chronologie 1");
        if(!beginAttack(missile,{free:true,required:true}))renderAll();
      }else{addLog("Dig In : aucune cible pour Quadruple Bop Missile");done();}
      };
      // Le joueur choisit l'Objectif (l'IA prend le plus rentable qui n'est pas déjà à elle).
      exChoose(unit.team,nearby,"DIG IN // OBJECTIF À CAPTURER",objective=>{
        if(objective.owner!==unit.team&&E.captureObjective(state,unit,objective))addLog(`Dig In : ${unit.name} capture l’Objectif ${objective.number}`);
        renderAll();attackAfter();
      },null,o=>`Objectif ${o.number} · ${E.objectiveVp(o)} PV${o.owner===unit.team?" (déjà à vous)":""}`,o=>(o.owner===unit.team?0:10)+E.objectiveVp(o));
      return;
    }
    if(card.id==="dominion-of-zeong"){
      markCommand(card);
      const victims=E.allEnemies(state,unit).filter(t=>dxInRange(unit,t,3)).sort((a,b)=>Number(!!a.weapons)-Number(!!b.weapons));
      addLog(`Dominion of Zeong : 1 Dégât à ${victims.length} ennemi(s) à Portée 3`);
      const next=()=>{const victim=victims.shift();if(!victim){renderAll();return;}exDeal(unit,victim,1,"Dominion of Zeong",next);};next();return;
    }
    if(card.id==="through-the-debris"){
      markCommand(card);unit.tempStrength=(unit.tempStrength||0)+2;unit.nextAttackStrength=(unit.nextAttackStrength||0)+2;unit.nextAttackIgnoreLos=true;
      unit.weapons=unit.weapons.map(w=>w.lraBase||w.ignoreLos?w:{...w,ignoreLos:true,lraBase:w,debris:true});
      addLog(`Through the Debris : la prochaine attaque de ${unit.name} gagne Force +2 et ignore la ligne de vue`);done();return;
    }
    if(card.id==="zeonic-devotion"){
      markCommand(card);
      const shooters=state.units.filter(z=>z.team===unit.team&&z.zone==="board"&&E.hasTrait(z,"trait-zeon"));
      const next=()=>{
        const shooter=shooters.shift();if(!shooter){renderAll();return;}
        const options=E.allEnemies(state,shooter).filter(t=>dxInRange(shooter,t,2));
        if(shooter.zone!=="board"||!options.length){next();return;}
        exChoose(unit.team,options,`ZEONIC DEVOTION // ${shooter.name.toUpperCase()}`,victim=>exDeal(shooter,victim,1,"Zeonic Devotion",next),next,t=>`${t.name||"Garnison"} · 1 Dégât`,t=>(t.weapons?10:4)-(t.hp||1));
      };
      next();return;
    }
    if(card.id==="pin-down"){
      selectEnemy(unit,2,"Pin Down : choisissez une Unité ennemie à Portée 2",target=>{
        markCommand(card);applyDebuff(target,"slow");
        const gainers=state.units.filter(ally=>ally.team===unit.team&&ally.zone==="board"&&(ally===unit||dxInRange(ally,target,2)));
        gainers.forEach(ally=>ally.energy+=1);
        addLog(`Pin Down : ${target.name} subit Ralenti — Énergie +1 pour ${gainers.map(ally=>ally.name).join(", ")}`);renderAll();
      });return;
    }
  }

  function useCommandTactic(card) {
    const unit=activeUnit();
    if(card.team==="witch"){exUseTactic(card,unit);return;}
    if(card.team==="unicorn"){uniUseTactic(card,unit);return;}
    if(["dx01-common","trait-ef","trait-zeon"].includes(card.team)){dxUseTactic(card,unit);return;}
    if(card.id==="gundam-go"){resolveGundamGo(card);return;}
    if(card.id==="kira-kira"){markCommand(card);unit.nextAttackCriticalOverdrive=true;addLog(`KIRA KIRA! : ${unit.name} prépare son attaque — Dégâts +1 par Critique`);}
    else if (card.id==="built-to-last") { markCommand(card);const repair=totalUpgrades(unit);unit.hp=Math.min(unit.maxHp,unit.hp+repair);addLog(`${unit.name} répare ${repair} HP`); }
    else if(card.id==="renewed-power"){markCommand(card);grantUpgrade(unit,"strength",1);addLog(`Renewed Power : ${unit.name} reçoit 1 Amélioration Force`);}
    else if(card.id==="armor-upgrade"){markCommand(card);grantUpgrade(unit,"shield",1);addLog(`Armor Upgrade : ${unit.name} reçoit 1 Amélioration Bouclier`);}
    else if(card.id==="heros-might"){
      const rescued=state.rescuedGarrisons?.[unit.team]||0;
      if(rescued<3)return showCard(card,"Vous devez d’abord avoir secouru au moins 3 Garnisons au total");
      markCommand(card);unit.energy+=2;addLog(`Hero’s Might : ${unit.name} reçoit 2 Énergie (Secours : ${rescued})`);
    }
    else if(card.id==="field-engineers"){
      const repair=Math.min(4,Math.max(0,unit.maxHp-unit.hp));
      if(repair<=0)return showCard(card,"Cette Unité n’a aucun Dégât à réparer");
      markCommand(card);unit.hp=Math.min(unit.maxHp,unit.hp+4);addLog(`Field Engineers : ${unit.name} répare ${repair} Dégâts`);
    }
    else if(card.id==="thrust-boosters"){markCommand(card);grantUpgrade(unit,"speed",1);addLog(`Thrust Boosters : ${unit.name} reçoit 1 Amélioration Vitesse`);}
    else if(card.id==="armor-shatter"){
      const valid=selectEnemy(unit,1,"Armor Shatter : choisissez une Unité ennemie adjacente",target=>{markCommand(card);applyDebuff(target,"fracture");addLog(`Armor Shatter : ${target.name} subit Fracture`);renderAll();},()=>true,{ignoreLos:true});
      if(!valid)return;
    }
    else if(card.id==="ghost-step"){
      const started=startMove(2,0,"Ghost Step",moved=>{markCommand(card);afterUnitMove(unit,"tactic",null,moved);},{returnMenu:"main"});
      if(!started)addLog("Ghost Step : aucune case accessible");
    }
    else if(card.id==="berserk"){
      if(unit.id!=="eva-01"||unit.hp<=1)return showCard(card,"EVA-01 doit avoir plus de 1 HP");
      markCommand(card);unit.hp=1;grantUpgrade(unit,"speed",3);grantUpgrade(unit,"strength",3);grantUpgrade(unit,"shield",3);unit.berserkActive=true;
      addLog("Berserk : EVA-01 tombe à 1 HP et reçoit Vitesse/Force/Bouclier +3");
    }
    else if(card.id==="jet-scrander"){
      if(unit.id!=="mazinger-z")return showCard(card,"Utilisable uniquement par Mazinger Z");
      const enemies=E.livingEnemies(state,unit);
      const closer=hex=>enemies.some(enemy=>E.distance(hex,enemy)<E.distance(unit,enemy));
      const started=startMoveFor(unit,5,0,"Jet Scrander",moved=>{markCommand(card);afterUnitMove(unit,"tactic",null,moved);},{ignoreElevation:true,destinationFilter:closer});
      if(!started)addLog("Jet Scrander : aucune case accessible plus proche d’un ennemi");
    }
    else if (card.id==="entrenched-position") {
      if(unit.id!=="guntank")return showCard(card,"Utilisable uniquement quand Guntank est actif");
      markCommand(card);grantUpgrade(unit,"shield",1);
      if(adjacentObjectives(unit).length)selectObjective(unit,"Entrenched Position",objective=>captureObjective(unit,objective,"Entrenched Position"),()=>{},true);
    }
    else if (card.id==="forward-artillery") { if(unit.id!=="guncannon")return showCard(card,"Utilisable uniquement quand Guncannon est actif");markCommand(card);unit.energy+=1;const rescued=state.rescuedGarrisons?.[unit.team]||0;unit.tempStrength+=rescued;addLog(`Forward Artillery : Force temporaire +${rescued} (Garnisons secourues par l’E.F.S.F.)`); }
    else if (card.id==="last-shot-counts") { if(unit.id!=="gundam")return showCard(card,"Utilisable uniquement quand Gundam est actif");markCommand(card);grantUpgrade(unit,"strength",1);unit.nextAttackDiscount=1;unit.lastShotBonus=true; }
    else if (card.id==="rookies-momentum") { markCommand(card);unit.tempStrength+=2;unit.critBoost=true; }
    else if (card.id==="lock-down"||card.id==="breaking-line") {
      const valid=selectEnemy(unit,3,`${card.name} : choisissez une Unité ennemie en ligne de vue`,target=>chooseUpgradeToDestroy(card,target));
      if(!valid)return;
    }
    else if (card.id==="rescued-extraction") { if(unit.id!=="zaku-line"||!hasOwnGarrisonInRange(unit,3,true))return showCard(card,"Doit être joué par Zaku II : Line Breaker avec une Garnison à Portée 3 et en ligne de vue");rescueGarrison(unit,3,false,()=>{markCommand(card);unit.energy+=1;},()=>{},{requireLos:true}); }
    else if (card.id==="drive-them-back") {
      const canPushFrom=hex=>E.livingEnemies(state,unit).some(enemy=>E.distance(hex,enemy)===1);
      startMove(2,0,"Drive Them Back",moved=>{
        markCommand(card);
        afterUnitMove(unit,"tactic",()=>{
          const started=selectEnemy(unit,1,"Drive Them Back : choisissez une Unité ennemie adjacente",enemy=>{
            beginPushDirection(unit,enemy,1,()=>{
              if(enemy.zone!=="board"){renderAll();return;}
              damageUnitResolved(unit,enemy,1,"Drive Them Back","tactic",()=>renderAll());
            },"Drive Them Back");
          },()=>true,{required:true});
          // Required resolution applies only when a legal target exists. A target can
          // disappear during an intervening Response, so never leave an empty required mode.
          if(!started){
            addLog("Drive Them Back : aucune Unité ennemie légale à repousser — partie Poussée/Dégâts ignorée, fin de l’effet");
            mode=null;menuOpen=true;menuView="main";renderAll();
          }
        },moved);
      },{allowStay:canPushFrom(unit)});
    }
    else if (card.id==="sudden-pressure") {
      markCommand(card);
      const enemyUnits=E.livingEnemies(state,unit).filter(target=>E.distance(unit,target)<=3&&E.hasLineOfSight(state,unit,target));
      const enemyGarrisons=state.garrisons.filter(target=>target.team!==unit.team&&E.distance(unit,target)<=3&&E.hasLineOfSight(state,unit,target));
      enemyGarrisons.slice().forEach(target=>damageGarrison(unit,target,2,"Sudden Pressure"));
      addLog(`Sudden Pressure : cibles à Portée 3 et en ligne de vue — Unités ${enemyUnits.length}, Garnisons ${enemyGarrisons.length} subissent 2 Dégâts`);
      damageUnitsResolved(enemyUnits.map(target=>({source:unit,target,amount:2,label:"Sudden Pressure",sourceType:"tactic"})),()=>renderAll());
    }
    else if (card.id==="crimson-execution") {
      if(!["chars-zaku","red-comet-zaku"].includes(unit.id))return showCard(card,"Utilisable uniquement quand Char’s Zaku II est actif");
      const commitCard=()=>{if(!isUsed(card.id,tacticOwner(card)))markCommand(card);};
      const attackAfterDash=()=>continueCrimsonExecution(card,unit);
      if(isAiTeam(unit.team)){
        startMove(D.rules.dash.distance+1,0,"Crimson Dash",moved=>{commitCard();afterUnitMove(unit,"dash",attackAfterDash,moved);});
      }else{
        const started=beginAdjustableCharDash(unit,0,"Crimson Dash",attackAfterDash,{primaryAction:false,onCommit:commitCard,onCancel:()=>{menuOpen=true;menuView="main";renderAll();}});
        if(!started){menuOpen=true;menuView="main";renderAll();}
      }
    }
    renderAll();
  }

  function chooseUpgradeToDestroy(card,target) {
    const choices=["shield","speed","strength"].filter(type=>target.upgrades[type]>0);
    const apply=type=>{markCommand(card);if(type){target.upgrades[type]-=1;if(type==="shield")target.inactiveShields=Math.min(target.inactiveShields||0,target.upgrades.shield);}const status=card.id==="lock-down"?"slow":"fracture";applyDebuff(target,status);addLog(`${target.name}${type?` perd 1 Amélioration ${({shield:"Bouclier",speed:"Vitesse",strength:"Force"})[type]} et`:""} subit ${status==="slow"?"Ralenti":"Fracture"}`);closeModal();renderAll();};
    if(!choices.length){apply(null);return;}
    if(isAiTeam(tacticOwner(card))){const selected=A.chooseUpgrade(target,false);apply(choices.includes(selected)?selected:choices[0]);return;}
    const modal=ensureModal();
    modal.innerHTML=`<div class="modal-card"><button class="modal-close" aria-label="Fermer">×</button><span class="eyebrow">${card.name.toUpperCase()}</span><h2>Choisissez l’Amélioration à détruire</h2><p>${target.name} — détruire une Amélioration est facultatif, mais l’état s’applique toujours</p><div class="modal-actions">${choices.map(type=>`<button class="primary-btn" data-upgrade-choice="${type}">${({shield:"BOUCLIER",speed:"VITESSE",strength:"FORCE"})[type]} · ${target.upgrades[type]}</button>`).join("")}<button class="action-btn" id="skip-upgrade-destroy">Ne détruire aucune Amélioration</button></div></div>`;
    modal.classList.add("show");lockResolutionModal(modal);modal.querySelector(".modal-close").addEventListener("click",()=>apply(null));modal.querySelectorAll("[data-upgrade-choice]").forEach(button=>button.addEventListener("click",()=>apply(button.dataset.upgradeChoice)));modal.querySelector("#skip-upgrade-destroy").addEventListener("click",()=>apply(null));
  }

  function openResponse(cards,onPlay,onSkip=closeModal,decisionContext={}) {
    cards=cards.filter(c=>!uniCombatBlocked(tacticOwner(c)));if(!cards.length){onSkip();return;}
    const aiCards=cards.filter(card=>isAiTeam(tacticOwner(card)));
    if(aiCards.length){
      const responseTarget=pendingAttack?.defender;
      const damage=Math.max(0,pendingAttack?.result?.damage||0);
      const totalShields=Math.max(0,responseTarget?.upgrades?.shield||0);
      const inactiveShields=Math.min(totalShields,Math.max(0,responseTarget?.inactiveShields||0));
      const activeShields=Math.max(0,totalShields-inactiveShields);
      const context={damage,effectiveDamage:Math.max(0,damage-activeShields),activeShields,hp:responseTarget?.hp,attackerAlive:decisionContext.attackerAlive??(pendingAttack?pendingAttack.attacker?.zone==="board":true),canAttack:true,...decisionContext};
      // Evaluate every legal AI Response in this timing window. Previously only the
      // first card was checked, so declining Breaking Blow could incorrectly skip a
      // usable Limiter Release in the same Before Attack Roll window.
      const aiCard=aiCards.find(card=>A.shouldUseResponse(card,context));
      // Once the AI commits to a Response, reveal the played card and pause the
      // resolution until the human closes it. Declined cards remain private.
      if(aiCard)showAiTacticCard(aiCard,()=>onPlay(aiCard));
      else onSkip();
      return;
    }
    const modal=ensureModal();
    let selected=cards[0];modalOwnerTeam=tacticOwner(selected);
    const render=()=>{
      modal.innerHTML=`<div class="modal-card tactic-confirm-modal"><span class="eyebrow">FENÊTRE DE RÉACTION // ${teamName(tacticOwner(selected))}</span><h2>Vérifiez la carte avant de confirmer</h2>${cards.length>1?`<div class="response-picker">${cards.map(card=>`<button class="${card.id===selected.id?"selected":""}" data-response-preview="${card.id}">${card.name}</button>`).join("")}</div>`:""}<div class="tactic-confirm-layout"><img class="modal-card-image" src="${selected.card}" alt="${selected.name}"><div><h3>${selected.name}</h3>${cardTextHtml(selected)}<div class="modal-actions"><button class="primary-btn" id="confirm-response">Confirmer : utiliser la Réaction</button><button class="action-btn" id="skip-response">Ne pas utiliser la Réaction</button></div></div></div></div>`;
      modal.classList.add("show");lockResponseModal(modal);
      modal.querySelectorAll("[data-response-preview]").forEach(btn=>btn.addEventListener("click",()=>{selected=getTactic(btn.dataset.responsePreview,tacticOwner(selected));render();}));
      modal.querySelector("#confirm-response").addEventListener("click",()=>onPlay(selected));
      modal.querySelector("#skip-response").addEventListener("click",()=>{closeModal();onSkip();});
    };
    render();
  }

  function showAiTacticCard(card,onContinue=()=>{}) {
    const modal=ensureModal();
    let continued=false;
    const proceed=()=>{
      if(continued)return;
      continued=true;
      closeModal();renderAll();onContinue();
    };
    modal.innerHTML=`<div class="modal-card tactic-confirm-modal ai-tactic-reveal"><button class="modal-close" id="close-ai-tactic" aria-label="Fermer et continuer">×</button><span class="eyebrow">IA · ${({COMMAND:"COMMANDEMENT",ATTACK:"ATTAQUE",RESPONSE:"RÉACTION"})[card.timing]||card.timing} // TACTIQUE RÉVÉLÉE</span><h2>L’IA joue ${card.name}</h2><div class="tactic-confirm-layout"><img class="modal-card-image" src="${card.card}" alt="Carte Tactique ${card.name}"><div><h3>${card.name}</h3>${cardTextHtml(card)}<p class="chip">La partie est en pause jusqu’à ce que le joueur ferme cette carte</p><div class="modal-actions"><button class="primary-btn" id="continue-ai-tactic">Fermer et continuer</button></div></div></div></div>`;
    modal.classList.add("show");
    lockResolutionModal(modal,"#continue-ai-tactic,#close-ai-tactic");
    modal.querySelector("#continue-ai-tactic").addEventListener("click",proceed);
    modal.querySelector("#close-ai-tactic").addEventListener("click",proceed);
  }

  function ensureModal() {
    let modal=$("#game-modal"); if(!modal){modal=document.createElement("div");modal.id="game-modal";modal.className="overlay";document.body.appendChild(modal);}return modal;
  }
  function lockResolutionModal(modal,preferredSelector="button,[href],[tabindex]:not([tabindex='-1'])") {
    if(!modal)return;
    if(modal.dataset.modalLock!=="true")responseModalRestoreFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;
    modal.dataset.modalLock="true";modal.setAttribute("role","dialog");modal.setAttribute("aria-modal","true");document.body.classList.add("modal-open");
    const shell=$(".game-shell");if(shell)shell.inert=true;
    requestAnimationFrame(()=>{const focusable=modal.querySelector(preferredSelector)||modal.querySelector("button:not([disabled]),[href],[tabindex]:not([tabindex='-1'])");if(focusable&&!focusable.disabled)focusable.focus?.({preventScroll:true});else{if(!modal.hasAttribute("tabindex"))modal.tabIndex=-1;modal.focus?.({preventScroll:true});}});
  }
  function lockResponseModal(modal) {
    if(!modal)return;
    modal.dataset.responseLock="true";
    lockResolutionModal(modal,"#confirm-response,[data-response-preview],#skip-response,button,[href],[tabindex]:not([tabindex='-1'])");
  }
  function releaseResolutionModalLock(modal) {
    if(!modal||modal.dataset.modalLock!=="true")return;
    delete modal.dataset.modalLock;delete modal.dataset.responseLock;document.body.classList.remove("modal-open");
    const shell=$(".game-shell");if(shell&&!document.body.classList.contains("title-active"))shell.inert=false;
    const restore=responseModalRestoreFocus;responseModalRestoreFocus=null;
    if(restore?.isConnected&&!restore.closest?.("[inert]"))restore.focus?.({preventScroll:true});
  }
  // En ligne : camp qui doit répondre à la fenêtre ouverte (Réaction, choix…) ; sinon le camp actif décide.
  let modalOwnerTeam=null,lastDiceOwner=null;
  function closeModal(){modalOwnerTeam=null;const m=$("#game-modal");if(m){releaseResolutionModalLock(m);m.classList.remove("show");}}

  function scheduleAiCallback(callback,delay=AI_PACE.between) {
    const epoch=gameEpoch;
    const timer=setTimeout(()=>{
      if(epoch!==gameEpoch||state?.status!=="playing")return;
      if(aiThinkingTimer===timer)aiThinkingTimer=null;
      callback();
    },delay);
    aiThinkingTimer=timer;
    return timer;
  }

  function scheduleAiTurn(unit,delay=AI_PACE.turnStart) {
    const unitId=unit?.id;
    scheduleAiCallback(()=>{
      const current=activeUnit();
      if(!current||current.id!==unitId||!isAiTeam(current.team))return;
      runAiTurn(current);
    },delay);
  }

  function aiClickHex(q,r) {
    aiPerforming=true;
    try{handleHexClick(q,r);}finally{aiPerforming=false;}
  }

  function scheduleAiResolveMode(delay=AI_PACE.target) {
    scheduleAiCallback(()=>{
      const unit=modeUnit();
      if(!unit||!isAiTeam(unit.team)||!mode)return;
      applyTeamAiMode(unit.team);
      const preferred=aiPreferredTargetKey&&mode.targets?.has(aiPreferredTargetKey)?aiPreferredTargetKey:null;
      let choice=null;
      if(preferred){const [q,r]=E.fromKey(preferred);choice={q,r};}
      else if(mode.type==="move"){
        if(mode.label==="Critical Rescue"){
          const path=E.bestMovementPath(state,unit,mode.allowance,mode.reachOptions, null,uniRouteTargets(unit,mode.label),h=>A.positionScore(state,unit,h.q,h.r,D,E)*.15);
          if(path){mode.selectedPath=path;const h=path.at(-1);aiPreferredTargetKey=null;aiClickHex(h.q,h.r);return;}
        }
        const aggressive=/Drive Them Back|Crimson Dash/.test(mode.label||"");
        const enemyPieces=aggressive?[
          ...state.units.filter(target=>target.team!==unit.team&&target.zone==="board"),
          ...(/Drive Them Back/.test(mode.label||"")?[]:state.garrisons.filter(target=>target.team!==unit.team))
        ]:[];
        const attackKeys=aggressive?[...mode.targets].filter(value=>{const [q,r]=E.fromKey(value);return enemyPieces.some(target=>E.distance({q,r},target)===1);}):[];
        choice=A.chooseMove(state,unit,attackKeys.length?attackKeys:mode.targets,D,E,!!mode.allowStay);
      }
      else choice=A.chooseModeTarget(state,unit,mode,D,E);
      aiPreferredTargetKey=null;
      if(choice){
        // A.chooseMove may legitimately decide that staying put is best when the
        // movement mode allows zero displacement (notably Guncannon/Char Critical
        // Dash follow-ups). The current hex is intentionally not in mode.targets,
        // so routing that decision through handleHexClick used to leave the AI
        // stuck in MOVE mode indefinitely. Commit the stay directly instead.
        if(mode.type==="move"&&mode.allowStay&&choice.q===unit.q&&choice.r===unit.r){
          addLog(`IA · ${unit.name} reste en place pour ${mode.label||"le déplacement"}`);
          aiPerforming=true;try{completeMove(unit.q,unit.r);}finally{aiPerforming=false;}return;
        }
        aiClickHex(choice.q,choice.r);return;
      }
      if(mode.type==="move"&&mode.allowStay){aiPerforming=true;try{completeMove(unit.q,unit.r);}finally{aiPerforming=false;}return;}
      const onCancel=mode.onCancel;mode=null;menuOpen=false;if(onCancel)onCancel();renderAll();
    },delay);
  }

  function aiWaitForSettled(unit,next,attempt=0) {
    if(!unit||unit.id!==state.activeUnitId||!isAiTeam(unit.team)){aiBusy=false;return;}
    if(mode){
      const actor=modeUnit();
      const aiOwned=!!actor&&isAiTeam(actor.team);
      if(aiOwned&&attempt>AI_WATCHDOG_ATTEMPTS){
        const onCancel=mode.onCancel;mode=null;menuOpen=false;
        addLog("L’IA annule une sélection de cible anormalement longue");
        renderAll();
        // La sélection annulée peut appartenir à une autre Unité (Sprint offert hors de son tour…) : après son
        // annulation, on attend de nouveau que tout soit réglé avant de reprendre l'Activation, sinon elle reste figée.
        if(onCancel){onCancel();scheduleAiCallback(()=>aiWaitForSettled(unit,next,0),AI_PACE.poll);}else next();
        return;
      }
      if(aiOwned)scheduleAiResolveMode(AI_PACE.target);
      scheduleAiCallback(()=>aiWaitForSettled(unit,next,attempt+(aiOwned?1:0)),AI_PACE.poll);
      return;
    }
    const modal=$("#game-modal");
    if(modal?.classList.contains("show")){
      scheduleAiCallback(()=>aiWaitForSettled(unit,next,attempt),AI_PACE.poll);return;
    }
    if(diceAnimationTimer||pendingAttack||transitionBusy||aiResponsePending||aiEffectPending||attackTargetingBusy){
      if(attempt>AI_WATCHDOG_ATTEMPTS){
        addLog("L’IA interrompt une étape interne anormalement longue");
        clearAttackTargetingFx();mode=null;pendingAttack=null;aiResponsePending=false;aiEffectPending=false;closeModal();renderAll();aiFinishTurn(unit);return;
      }
      scheduleAiCallback(()=>aiWaitForSettled(unit,next,attempt+1),AI_PACE.poll);return;
    }
    scheduleAiCallback(next,AI_PACE.between);
  }

  function aiUsePreMoveAbility(unit,onComplete) {
    if(unit?.londoBell&&unit.zone==="board"&&!state.activation.tacticUsed[unit.team]&&inHand(unit.team,"full-system-burn")&&!isUsed("full-system-burn",unit.team)){
      const standard=E.reachable(state,unit,D.rules.advance.distance+(unit.upgrades.speed||0));const boosted={...unit,temporaryHover:true};const extra=E.reachable(state,boosted,D.rules.advance.distance+(unit.upgrades.speed||0)+3);
      const score=keys=>A.chooseMove(state,unit,keys,D,E,true)?.score??-Infinity;
      if(score(extra.keys())>score(standard.keys())+20){const card=getTactic("full-system-burn",unit.team);showAiTacticCard(card,()=>{uniUseTactic(card,unit);aiWaitForSettled(unit,onComplete);});return;}
    }
    if(unit?.id!=="mechazawa"||!canUseCommandAbility(unit,unit.command)){onComplete();return;}
    const choice=aiMotorcycleChoice(unit);
    if(!choice){onComplete();return;}
    aiPreferredTargetKey=E.key(choice.q,choice.r);
    addLog(`IA · utilise la capacité de Commandement ${unit.command.name} pour se déplacer séparément avant l’Avancée`);renderAll();
    useUnitAbility(unit,1);
    aiWaitForSettled(unit,onComplete);
  }

  function aiMotorcycleChoice(unit){
    if(unit?.id!=="mechazawa"||unit.zone!=="board")return null;
    const reachable=E.reachable(state,unit,2);
    const choice=A.chooseMove(state,unit,reachable.keys(),D,E,false);
    const currentScore=A.positionScore(state,unit,unit.q,unit.r,D,E);
    return choice&&choice.score>=currentScore+6?choice:null;
  }

  function aiAdvance(unit,onComplete) {
    if(unit.carrier&&!unit.statuses.slow){
      const moves=E.carrierMoves(state,unit,carrierAllowance(unit,"advance")),best=moves.size?aiCarrierMove(unit,moves):null;
      if(!best){onComplete();return;}
      applyCarrierMove(unit,best,"advance",()=>scheduleAiCallback(onComplete,AI_PACE.between));return;
    }
    if(unit.statuses.slow){handleAction("advance");scheduleAiCallback(onComplete,AI_PACE.between);return;}
    const allowance=D.rules.advance.distance+(unit.upgrades.speed||0)+(unit.movementBonus||0);
    const reachable=E.reachable(state,unit,allowance);
    let choice=A.chooseMove(state,unit,reachable.keys(),D,E,!leavingBase(unit));
    if((unit.originalId||unit.id)==="delta-plus"&&unit.energy>0&&!uniCombatBlocked(unit.team)&&reachable.size){const path=E.bestMovementPath(state,unit,allowance,{},null,E.allEnemies(state,unit),h=>A.positionScore(state,unit,h.q,h.r,D,E)*.3);if(path){const h=path.at(-1),targets=E.pathAdjacentTargets(path,E.allEnemies(state,unit));if(targets.length){const candidate={...h,score:A.positionScore(state,unit,h.q,h.r,D,E)+targets.length*24};if(!A.hardOn(state,"legacy")||(!E.carriedObjective(state,unit)||A.strategicContext(state,unit.team,E).posture!=="defend")&&candidate.score>(choice?.score??-Infinity))choice=candidate;}}}
    const currentScore=unit.zone==="board"?A.positionScore(state,unit,unit.q,unit.r,D,E):-Infinity;
    const mustMove=leavingBase(unit);
    if(!choice&&mustMove){resolveBlockedDeployment(unit);return;}
    if(!choice||(!mustMove&&choice.q===unit.q&&choice.r===unit.r)||(!mustMove&&choice.score<currentScore+4)){
      onComplete();return;
    }
    const started=startMove(allowance,D.rules.advance.timeline,"Advance",moved=>afterUnitMove(unit,"advance",onComplete,moved));
    if(!started){onComplete();return;}
    aiPreferredTargetKey=E.key(choice.q,choice.r);
    scheduleAiResolveMode();
  }

  function aiUseTactic(unit,onComplete) {
    if(state.activation.tacticUsed[unit.team]){onComplete();return;}
    const card=A.chooseCommandTactic(state,unit,D,E,candidate=>!commandTacticIssue(candidate,unit));
    if(!card||commandTacticIssue(card,unit)){onComplete();return;}
    const specialAttack=A.tacticAttacksFrom(state,unit,D,E)[0],ordinary=A.chooseAttack(state,unit,D,E);
    // Do not spend a generic Command before a high-value special attack.
    // Une attaque Signature propre à l'Unité (Three-Pronged Assault, Claiming Vengeance…) passe avant une carte générique dès qu'elle bat l'attaque normale.
    if(specialAttack?.tactic?.unitOnly&&specialAttack.score>(ordinary?.score??0)+5){onComplete();return;}
    if(specialAttack&&specialAttack.score>(ordinary?.score??0)+25&&specialAttack.score-(ordinary?.score??0)>A.commandTacticScore(state,unit,card,D,E)*0.65){onComplete();return;}
    addLog(`IA · choisit de jouer la Tactique ${card.name} — en attente que le joueur ferme la carte`);renderAll();
    showAiTacticCard(card,()=>{
      addLog(`IA · joue la Tactique ${card.name}`);renderAll();
      useCommandTactic(card);
      aiWaitForSettled(unit,onComplete);
    });
  }

  function aiAbilityChoice(unit) {
    const command1=unit.command;
    const command2=unit.command2;
    const can1=canUseCommandAbility(unit,command1);
    if((unit.originalId||unit.id)==="torohachi"){
      if(can1&&state.garrisons.some(g=>g.team===unit.team&&!g.kyciliaPost&&uniInRange(unit,g,3)))return {slot:1,score:82};
      if(canUseCommandAbility(unit,command2)&&unit.upgrades.strength>0&&uniTargets(unit).some(t=>t.team===unit.team&&t.londoBell))return {slot:2,score:44};return null;
    }
    if(unit.rwsType){
      const remote=E.ownRws(state,unit),slot=unit.rwsType==="isvara"?2:1,ability=slot===2?unit.command2:unit.command;
      if(canUseCommandAbility(unit,ability)){
        const cells=E.rwsDestinations(state,unit,remote);const best=Math.max(-Infinity,...cells.map(h=>exPlacementScore(unit,remote,h)));
        const current=remote?.zone==="board"?exPlacementScore(unit,remote,remote):-Infinity;
        if(cells.length&&(remote.zone!=="board"||best>current+4))return {slot,score:remote.zone!=="board"?58:49};
      }
      if(unit.rwsType==="isvara"&&can1&&E.livingEnemies(state,unit).some(t=>E.distance(unit,t)===1&&!t.statuses.fracture))return {slot:1,score:45};return null;
    }
    // Deluxe Set 01 / Paint Pack 01
    const baseId=unit.originalId||unit.id;
    // Vaisseaux : réparer un allié bien entamé ; Call to Arms dès qu'un allié peut achever ou entamer un ennemi.
    if(baseId==="white-base")return can1&&state.units.some(x=>x.team===unit.team&&x!==unit&&x.zone==="board"&&!x.disabled&&x.maxHp-x.hp>=2&&E.distance(unit,x)<=4)?{slot:1,score:52}:null;
    if(baseId==="musai")return can1&&state.units.some(x=>x.team===unit.team&&x!==unit&&x.zone==="board"&&!x.disabled&&E.distance(unit,x)<=4&&E.livingEnemies(state,x).some(f=>E.distance(x,f)<=2&&(E.distance(x,f)<=1||E.hasLineOfSight(state,x,f))))?{slot:1,score:56}:null;
    if(baseId==="dx-gundam")return can1&&state.units.some(x=>x.team===unit.team&&x!==unit&&x.zone==="board"&&E.hasTrait(x,"trait-ef")&&E.distance(unit,x)<=4&&E.reachable(state,x,2).size>0)?{slot:1,score:40}:null;
    if(baseId==="zaku-i")return can1&&E.livingEnemies(state,unit).some(target=>E.distance(unit,target)<=2)?{slot:1,score:48}:null;
    if(baseId==="ball")return can1&&(state.rescuedGarrisons?.[unit.team]||0)>0&&state.units.some(x=>x.team===unit.team&&x!==unit&&x.zone==="board"&&x.hp<=x.maxHp-2&&E.distance(unit,x)<=3&&(E.distance(unit,x)<=1||E.hasLineOfSight(state,unit,x)))?{slot:1,score:50}:null;
    if(baseId==="dx-guntank"){
      const cannon=unit.weapons.find(w=>w.id==="dx-guntank-120mm");
      const reachNow=cannon&&E.legalWeaponTargets(state,unit,cannon).length>0;
      return can1&&!state.activation.actionUsed&&cannon&&!cannon.lraBase&&!reachNow&&E.livingEnemies(state,unit).some(target=>E.distance(unit,target)<=cannon.range+3)?{slot:1,score:55}:null;
    }
    if(baseId==="oggo"){const gun=unit.weapons.find(w=>w.id==="oggo-120mm-machine-gun");const targets=gun&&!state.activation.actionUsed?E.legalWeaponTargets(state,unit,gun):[];
      return can1&&!unit.saturatedFire&&targets.some(t=>saturatedExtraTargets(unit,t).length)?{slot:1,score:60}:null;}
    if(["zaku-minelayer","gm","rick-dom","zeong","dx-guncannon","pa-gundam","pa-guncannon","pa-guntank"].includes(baseId))return null;
    const can2=canUseCommandAbility(unit,command2);
    if(unit.id==="gundam-vidar"){
      if(can2&&state.objectives.filter(objective=>objective.owner===unit.team).length>=2)return {slot:2,score:55};
      if(can1&&E.livingEnemies(state,unit).some(target=>E.distance(unit,target)===1))return {slot:1,score:52};
      return null;
    }
    if(unit.id==="barbatos-lupus-rex"){
      const rexReady=A.attacksFrom(state,unit,D,E).some(choice=>choice.weapon.id==="rex-claws");
      return can2&&!rexReady&&unit.hp>3&&E.livingEnemies(state,unit).length?{slot:2,score:40}:null;
    }
    if(!can1)return null;
    if(unit.id==="gundam")return state.units.some(target=>target.team===unit.team&&target.zone==="board"&&E.distance(unit,target)<=3&&E.hasLineOfSight(state,unit,target)&&totalUpgrades(target)<=1)?{slot:1,score:42}:null;
    if(unit.id==="guncannon")return E.livingEnemies(state,unit).some(target=>E.distance(unit,target)<=3&&E.hasLineOfSight(state,unit,target))?{slot:1,score:48}:null;
    if(unit.id==="guntank"){const score=E.livingEnemies(state,unit).filter(target=>E.distance(unit,target)<=4&&E.hasLineOfSight(state,unit,target)).length*24;return score?{slot:1,score}:null;}
    if(unit.id==="chars-zaku")return A.attacksFrom(state,unit,D,E).some(choice=>choice.weapon.id===unit.weapons[0].id)?{slot:1,score:58}:null;
    if(unit.id==="zaku-line"){
      const damaged=E.livingEnemies(state,unit).filter(target=>target.hp<target.maxHp);
      const reachable=E.reachable(state,unit,5,{ignoreElevation:true});
      return [...reachable.keys()].some(value=>{const [q,r]=E.fromKey(value);return damaged.some(target=>E.distance({q,r},target)<E.distance(unit,target));})?{slot:1,score:38}:null;
    }
    if(unit.id==="zaku-enforcer")return adjacentObjectives(unit).some(objective=>objective.owner!==unit.team)?{slot:1,score:95}:null;
    if(unit.id==="wing-zero-ew")return A.attacksFrom(state,unit,D,E).length?{slot:1,score:62}:null;
    if(unit.id==="hero-gundam")return E.livingEnemies(state,unit).length?{slot:1,score:44}:null;
    if(unit.id==="red-comet-zaku")return A.attacksFrom(state,unit,D,E).length?{slot:1,score:56}:null;
    if(unit.id==="gundam-epyon")return E.livingEnemies(state,unit).some(target=>E.distance(unit,target)<=2&&E.hasLineOfSight(state,unit,target)&&!Object.values(target.statuses||{}).some(Boolean))?{slot:1,score:48}:null;
    if(unit.id==="eva-01")return unit.upgrades.shield===0?{slot:1,score:46}:null;
    if(unit.id==="mazinger-z")return A.attacksFrom(state,unit,D,E).length?{slot:1,score:55}:null;
    if(unit.id==="gquuuuuux")return A.attacksFrom(state,unit,D,E).length?{slot:1,score:58}:null;
    if(unit.id==="gfred")return A.attacksFrom(state,unit,D,E).length?{slot:1,score:57}:null;
    if(unit.id==="mechazawa")return aiMotorcycleChoice(unit)?{slot:1,score:40}:null;
    return null;
  }


  function aiUseAbility(unit,onComplete,chainDepth=0) {
    const choice=aiAbilityChoice(unit);
    if(!choice||choice.score<38){onComplete();return;}
    const slot=choice.slot;
    const ability=slot===2?unit.command2:unit.command;
    if(unit.id==="mechazawa"){
      const choice=aiMotorcycleChoice(unit);
      if(!choice){onComplete();return;}
      aiPreferredTargetKey=E.key(choice.q,choice.r);
    }
    addLog(`IA · utilise la capacité de Commandement ${ability.name}`);renderAll();
    useUnitAbility(unit,slot);
    aiWaitForSettled(unit,()=>{
      if((unit.id==="gundam-vidar"||unit.rwsType==="isvara"||(unit.originalId||unit.id)==="torohachi")&&chainDepth<1&&aiAbilityChoice(unit)?.score>=38){aiUseAbility(unit,onComplete,chainDepth+1);return;}
      onComplete();
    });
  }

  function aiTakePrimary(unit) {
    if(!unit||unit.id!==state.activeUnitId||unit.zone!=="board"){aiBusy=false;return;}
    if(unit.disabled){aiFinishTurn(unit);return;}
    if(state.activation.actionUsed){aiFinishTurn(unit);return;}
    const normalAttack=A.chooseAttack(state,unit,D,E);
    const tacticAttack=A.tacticAttacksFrom?.(state,unit,D,E)?.[0]||null;
    const attack=tacticAttack&&(!normalAttack||tacticAttack.score>normalAttack.score)?tacticAttack:normalAttack;
    const dashAllowance=D.rules.dash.distance+dashBonus(unit);
    const dashReachable=E.reachable(state,unit,dashAllowance);
    const carrying=!!E.carriedObjective(state,unit);
    const hardPrimary=A.hardOn(state,"primary");
    // Deux comportements historiques de la Difficile, regroupés sous le réglage « legacy » (mesurables séparément) :
    // pas de Sprint de capture d'Objectif hors ravitaillement, et pression sur les Objectifs à partir de la Manche 8.
    const hardLegacy=A.hardOn(state,"legacy");
    const hardObjective=carrying||(hardLegacy&&!hardPrimary&&!E.supplyScenario(state))?null:A.chooseObjectiveMove?.(state,unit,dashReachable.keys(),D,E)||null;
    const strategy=hardLegacy?A.strategicContext(state,unit.team,E):null;
    const lateObjective=hardLegacy&&(state.round||1)>=8;
    const objectiveUrgency=lateObjective&&strategy?.posture==="attack"?24:0;
    const objectiveBeatsAttack=hardObjective&&["capture","neutralize"].includes(hardObjective.action)&&hardObjective.gain>=18&&hardObjective.objectiveScore+objectiveUrgency>=(attack?.score??0)+(lateObjective?-6:8);
    if(objectiveBeatsAttack){
      addLog(`IA ${state.aiMode==="hard"?"DIFFICILE":"NORMALE"} · ${unit.name} choisit de ${hardObjective.action==="capture"?"capturer":"neutraliser"} un Objectif au lieu d’attaquer`);renderAll();
      const started=startMove(dashAllowance,D.rules.dash.timeline,"Dash",moved=>afterUnitMove(unit,"dash",null,moved),{primaryAction:true});
      if(started){
        aiPreferredTargetKey=E.key(hardObjective.q,hardObjective.r);
        scheduleAiResolveMode();
        aiWaitForSettled(unit,()=>aiFinishTurn(unit));return;
      }
    }
    if(E.evacRescueTargets(state,unit).length&&(!attack||attack.score<140)){
      addLog(`IA · ${unit.name} secourt une capsule d’évacuation`);renderAll();rescueEvac(unit);
      aiWaitForSettled(unit,()=>aiFinishTurn(unit));return;
    }
    const rescue=state.garrisons.filter(garrison=>garrison.team===unit.team&&!garrison.kyciliaPost&&E.distance(unit,garrison)<=1).sort((a,b)=>E.distance(unit,a)-E.distance(unit,b))[0];
    if(rescue&&(!attack||attack.score<(A.hardOn(state,"rescue")?95:68))){
      addLog(`IA · ${unit.name} choisit le Secours pour marquer des points`);renderAll();
      rescueGarrison(unit,1,true);
      if(mode)scheduleAiResolveMode();
      aiWaitForSettled(unit,()=>aiFinishTurn(unit));
      return;
    }
    const strategicDash=hardPrimary?A.chooseMove(state,unit,dashReachable.keys(),D,E,false):null;
    const strategicCurrent=hardPrimary?A.positionScore(state,unit,unit.q,unit.r,D,E):0;
    const strategyAction=hardPrimary?A.strategicPrimary(state,unit,attack,strategicDash,strategicCurrent,D,E):null;
    if(strategyAction==="dash"&&!carrying&&strategicDash){
      const started=startMove(dashAllowance,D.rules.dash.timeline,"Dash",moved=>afterUnitMove(unit,"dash",null,moved),{primaryAction:true});
      if(started){
        aiPreferredTargetKey=E.key(strategicDash.q,strategicDash.r);scheduleAiResolveMode();aiWaitForSettled(unit,()=>aiFinishTurn(unit));return;
      }
    }
    if(strategyAction==="hold"){
      handleAction("energize");scheduleAiCallback(()=>aiFinishTurn(unit),AI_PACE.between);return;
    }
    // DX01 Zeon : une attaque faible cède la place à une Recharge quand l'Énergie débloque une capacité clé (A.energyValue).
    const energyWorth=A.energyValue(state,unit,E);
    if(energyWorth>0&&attack&&!attack.tactic&&attack.score<energyWorth){
      addLog(`IA · ${unit.name} se recharge pour garder une capacité disponible`);
      handleAction("energize");scheduleAiCallback(()=>aiFinishTurn(unit),AI_PACE.between);return;
    }
    if(attack){
      const beginChosenAttack=()=>{
        addLog(`IA · ${unit.name} choisit ${attack.weapon.name}`);renderAll();
        aiPreferredTargetKey=E.key(attack.target.q,attack.target.r);
        beginAttack(attack.weapon,{rotation:attack.rotation,onDeclare:attack.tactic?()=>markCommand({...attack.tactic,ownerTeam:unit.team}):null});
        scheduleAiResolveMode();
        aiWaitForSettled(unit,()=>aiUseAnnihilateFollowUp(unit));
      };
      if(attack.tactic){
        addLog(`IA · choisit de jouer la Tactique ${attack.tactic.name} — en attente que le joueur ferme la carte`);renderAll();
        showAiTacticCard(attack.tactic,beginChosenAttack);
      }else beginChosenAttack();
      return;
    }
    const dashChoice=hardPrimary?strategicDash:A.chooseMove(state,unit,dashReachable.keys(),D,E,false);
    const currentScore=hardPrimary?strategicCurrent:A.positionScore(state,unit,unit.q,unit.r,D,E);
    // Dash costs real Timeline, so the AI only spends it when the destination is
    // materially better than staying put. Item pickups and objective pressure are
    // already reflected in positionScore and can justify the spend.
    if(!carrying&&dashChoice&&dashChoice.score>=currentScore+14){
      const started=startMove(dashAllowance,D.rules.dash.timeline,"Dash",moved=>afterUnitMove(unit,"dash",null,moved),{primaryAction:true});
      if(started){
        aiPreferredTargetKey=E.key(dashChoice.q,dashChoice.r);
        scheduleAiResolveMode();
        aiWaitForSettled(unit,()=>aiFinishTurn(unit));return;
      }
    }
    handleAction("energize");
    scheduleAiCallback(()=>aiFinishTurn(unit),AI_PACE.between);
  }

  function aiUseAnnihilateFollowUp(unit) {
    if(unit?.id!=="barbatos-lupus-rex"||!unit.attackedWithTailBlade||!canUseCommandAbility(unit,unit.command)){aiFinishTurn(unit);return;}
    const rex=unit.weapons.find(weapon=>weapon.id==="rex-claws");
    if(!rex||!E.legalWeaponTargets(state,unit,rex).length){aiFinishTurn(unit);return;}
    addLog(`IA · utilise la capacité de Commandement ${unit.command.name} : Attaque supplémentaire avec Rex Claws à Chronologie 0`);renderAll();
    useUnitAbility(unit,1);
    aiWaitForSettled(unit,()=>aiFinishTurn(unit));
  }

  function aiFinishTurn(unit) {
    if(!unit||unit.id!==state.activeUnitId){aiBusy=false;return;}
    if(!state.activation.actionUsed){handleAction("energize");}
    aiBusy=false;
    addLog(`IA · ${unit.name} termine son Activation`);renderAll();
    scheduleAiCallback(()=>{if(state.activeUnitId===unit.id)endActivation();},AI_PACE.finish);
  }

  function runAiTurn(unit) {
    if(aiBusy||!unit||unit.id!==state.activeUnitId||!isAiTeam(unit.team))return;
    applyTeamAiMode(unit.team);
    aiBusy=true;
    menuOpen=false;mode=null;renderAll();
    const takePrimary=()=>aiWaitForSettled(unit,()=>aiTakePrimary(unit));
    // L'IA pose ses Fusion Charges (Gravedigger) avant son Action principale.
    const primary=()=>{
      if(unit.zone==="board"&&(unit.originalId||unit.id)==="zaku-minelayer"&&unit.spaceMines>0&&canUseCommandAbility(unit,unit.command)&&E.fusionChargeDestinations(state,unit,"mine").length&&E.livingEnemies(state,unit).some(foe=>E.distance(unit,foe)<=6)){
        addLog("IA · utilise la capacité de Commandement Mine Cluster");useUnitAbility(unit,1);aiWaitForSettled(unit,takePrimary);return;
      }
      // Mine Pack Thrusters : réserve vide, des mines alliées « mortes » (aucun ennemi autour) à reprendre en 1 pas.
      if(unit.zone==="board"&&(unit.originalId||unit.id)==="zaku-minelayer"&&!(unit.spaceMines>0)&&canUseCommandAbility(unit,unit.command2)){
        const foes=E.livingEnemies(state,unit);
        const idle=(state.fusionCharges||[]).filter(c=>c.kind==="mine"&&c.team===unit.team&&c.ownerId===unit.id&&E.distance(unit,c)<=2&&!foes.some(f=>E.distance(f,c)<=2));
        if(idle.length){
          const anchors=(state.fusionCharges||[]).filter(c=>c.kind==="mine"&&c.team===unit.team&&c.ownerId===unit.id&&E.distance(unit,c)<=3);
          const cells=[...E.reachable(state,unit,1).keys()].map(k=>{const [q,r]=E.fromKey(k);return {q,r};}).filter(h=>anchors.some(c=>E.distance(h,c)!==E.distance(unit,c)));
          const gain=h=>idle.filter(c=>E.distance(h,c)<=1).length;
          const best=[{q:unit.q,r:unit.r},...cells].sort((a,b)=>gain(b)-gain(a))[0];
          if(gain(best)>0){
            addLog("IA · utilise la capacité de Commandement Mine Pack Thrusters");
            if(best.q!==unit.q||best.r!==unit.r)aiPreferredTargetKey=E.key(best.q,best.r);
            useUnitAbility(unit,2);
            if(mode?.type==="move"&&mode.unitId===unit.id&&best.q===unit.q&&best.r===unit.r){aiPerforming=true;try{completeMove(unit.q,unit.r);}finally{aiPerforming=false;}}
            aiWaitForSettled(unit,takePrimary);return;
          }
        }
      }
      if(amuroAvailable(unit)){addLog("IA · Guidage d’Amuro");amuroGuide(unit);aiWaitForSettled(unit,takePrimary);return;}
      if(unit.zone==="board"&&unit.fusionCharges>0&&!state.activation.fusionUsed&&E.fusionChargeDestinations(state,unit).length){
        addLog("IA · pose des Fusion Charges");useFusionCharges(unit,takePrimary);return;
      }
      takePrimary();
    };
    const afterAdvance=()=>aiWaitForSettled(unit,()=>{if(unit.rwsType)aiUseAbility(unit,()=>aiWaitForSettled(unit,()=>aiUseTactic(unit,primary)));else aiUseTactic(unit,()=>aiWaitForSettled(unit,()=>aiUseAbility(unit,primary)));});
    aiUsePreMoveAbility(unit,()=>aiWaitForSettled(unit,()=>aiAdvance(unit,afterAdvance)));
  }

  // Texte de carte en français : la traduction fidèle du texte imprimé (textEn) est mise en avant ;
  // à défaut, le résumé de règle (text).
  function cardTextHtml(item,title="") {
    const body=item?.textEn||item?.text||"";
    const head=title?`<strong class="card-text-title">${title}</strong>`:"";
    return `<div class="card-text-fr">${head}<p>${body}</p></div>`;
  }

  function showCard(card,note="",onConfirm=null) {
    const modal=ensureModal();
    modal.innerHTML=`<div class="modal-card tactic-confirm-modal"><button class="modal-close" aria-label="Fermer">×</button><div class="tactic-confirm-layout"><img class="modal-card-image" src="${card.card}" alt="${card.name}"><div><span class="eyebrow">${({COMMAND:"COMMANDEMENT",ATTACK:"ATTAQUE",RESPONSE:"RÉACTION"})[card.timing]||card.timing}${card.trigger?` // ${card.trigger}`:""}</span><h2>${card.name}</h2>${cardTextHtml(card)}${note?`<p class="chip ${onConfirm?"good":"bad"}">${note}</p>`:""}<div class="modal-actions">${onConfirm?`<button class="primary-btn" id="confirm-tactic">Confirmer : jouer la carte</button>`:""}<button class="action-btn" id="close-tactic">Retour</button></div></div></div></div>`;
    modal.classList.add("show");
    lockResolutionModal(modal,"#confirm-tactic,#close-tactic,.modal-close");
    modal.querySelector(".modal-close").addEventListener("click",closeModal);modal.querySelector("#close-tactic").addEventListener("click",closeModal);
    if(onConfirm)modal.querySelector("#confirm-tactic").addEventListener("click",()=>{closeModal();onConfirm();});
  }

  function showUnitCard(unit,{inspection=false}={}) {
    const modal=ensureModal();
    modal.innerHTML=`<div class="modal-card unit-card-modal ${inspection?"timeline-inspection-modal":""}"><button class="modal-close" aria-label="Fermer">×</button>${inspection?'<span class="eyebrow timeline-inspection-label">CHRONOLOGIE // DONNÉES D’UNITÉ</span>':""}<img class="modal-card-image unit-sheet" src="${unit.card}" alt="Carte Unité ${unit.name}"><div class="unit-inspection-hud" aria-label="État actuel de ${unit.name}">${unitHudHtml(unit)}</div><div class="unit-card-summary"><span class="eyebrow">${unit.model} // ${unit.role}</span><h2>${unit.name}${unit.weaponBadge?` · ${unit.weaponBadge}`:""}</h2>${unit.command?`${cardTextHtml(unit.command,unit.command.name)}`:""}${unit.command2?`${cardTextHtml(unit.command2,unit.command2.name)}`:""}${unit.ongoing?`${cardTextHtml(unit.ongoing,unit.ongoing.name)}`:""}${unit.ongoing2?`${cardTextHtml(unit.ongoing2,unit.ongoing2.name)}`:""}${unit.response?`${cardTextHtml(unit.response,unit.response.name)}`:""}${unit.response2?`${cardTextHtml(unit.response2,unit.response2.name)}`:""}${unit.rwsType?`<div class="modal-actions"><button class="action-btn" data-show-rws>CARTE RWS · ${D.rwsTypes[unit.rwsType].name}</button></div>`:""}</div></div>`;
    modal.classList.add("show");
    lockResolutionModal(modal,".modal-close");
    modal.querySelector(".modal-close").addEventListener("click",closeModal);
    modal.querySelector("[data-show-rws]")?.addEventListener("click",()=>showRwsCard(E.ownRws(state,unit)||D.rwsTypes[unit.rwsType]));
  }

  // ---------------------------------------------------------------------------
  // Guide « Première partie » et statistiques locales.
  // Fenêtre dédiée (#extras-overlay), indépendante de la modale de jeu, pour ne
  // jamais interférer avec les verrous de résolution d'une partie en cours.
  // ---------------------------------------------------------------------------
  const STATS_KEY="ga.stats.v1",GUIDE_SEEN_KEY="ga.guideSeen.v1",STATS_MAX=300;
  function storeGet(key,fallback){try{const raw=localStorage.getItem(key);return raw==null?fallback:JSON.parse(raw);}catch{return fallback;}}
  function storeSet(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}}
  function esc(value){return String(value??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);}
  function factionLabel(id){return D.teams?.[id]?.name||id||"?";}
  function scenarioLabel(id){const r=/^random(5?)-(\d+)$/.exec(id||"");return D.maps?.[id]?.name||(r?`Carte aléatoire${r[1]?" 5 contre 5":""} n°${r[2]}`:id||"?");}

  function extrasOverlay(){
    let overlay=$("#extras-overlay");
    if(!overlay){
      overlay=document.createElement("div");overlay.id="extras-overlay";overlay.className="extras-overlay";
      overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");
      // Une fenêtre « verrouillée » (choix obligatoire) ne se ferme ni au clic extérieur ni avec Échap.
      overlay.addEventListener("click",event=>{if(event.target===overlay&&!overlay.dataset.locked)closeExtras();});
      document.addEventListener("keydown",event=>{if(event.key==="Escape"&&overlay.classList.contains("show")&&!overlay.dataset.locked)closeExtras();});
      document.body.appendChild(overlay);
    }
    return overlay;
  }
  function openExtras(html,label){
    const overlay=extrasOverlay();overlay.innerHTML=`<div class="extras-card">${html}</div>`;overlay.setAttribute("aria-label",label);delete overlay.dataset.locked;
    overlay.classList.add("show");overlay.querySelector("[data-extras-close]")?.addEventListener("click",closeExtras);
    overlay.querySelector(".extras-card button")?.focus();
    return overlay;
  }
  function closeExtras(){const overlay=$("#extras-overlay");if(overlay){overlay.classList.remove("show");overlay.innerHTML="";}document.querySelectorAll(".draft-preview").forEach(layer=>layer.remove());}

  const GUIDE_STEPS=[
    {eyebrow:"BIENVENUE",title:"Le but du jeu",body:`<p>Deux équipes de Mobile Suits s’affrontent sur un plateau en cases hexagonales. La partie dure <b>2 Phases</b> : l’équipe qui a le plus de <b>points de victoire (PV)</b> à la fin gagne.</p><ul><li><b>Contrôler les Objectifs</b> du scénario : ils sont décomptés à la fin de chaque Phase.</li><li><b>Détruire une Unité ennemie</b> rapporte les PV indiqués sur sa carte.</li><li><b>Détruire ou secourir une Garnison</b> rapporte 2 PV.</li></ul><p>Vos PV s’affichent en haut de l’écran, de chaque côté.</p>`},
    {eyebrow:"QUI JOUE ?",title:"La Chronologie",body:`<p>La piste numérotée de <b>1 à 10</b> en haut de l’écran décide de l’ordre de jeu. L’Unité dont l’icône est la plus en retard sur la piste est la prochaine à s’activer, quelle que soit son équipe.</p><ul><li>Chaque action a un <b>coût de Chronologie</b> : il fait avancer l’icône de l’Unité. Une action coûteuse fait donc attendre plus longtemps avant la prochaine Activation.</li><li>Les Unités commencent <b>en réserve</b>. Quand la Chronologie les atteint, elles se déploient sur leur Base et doivent avancer pour en sortir.</li></ul>`},
    {eyebrow:"VOTRE TOUR",title:"Activer une Unité",body:`<p>Quand c’est à votre Unité, <b>cliquez sur son portrait</b> pour ouvrir son menu. Pendant une Activation, vous pouvez faire :</p><ul><li><b>1 Avancée</b> : jusqu’à 3 cases, sans coût de Chronologie. La Vitesse augmente cette distance, et monter d’un niveau de hauteur coûte 1 case de plus.</li><li><b>1 Action principale</b>, par exemple une Attaque avec l’une des armes de l’Unité.</li><li>Le <b>Sprint</b> déplace de 2 cases de plus, mais coûte 2 de Chronologie.</li></ul><p>Après une Avancée normale, le bouton <b>↶ Annuler le déplacement</b> permet de revenir en arrière tant que rien d’autre n’a été engagé.</p>`},
    {eyebrow:"COMBAT",title:"Attaquer",body:`<p>Choisissez une arme : sa <b>Portée</b> indique jusqu’où elle tire, et sa <b>Force</b> le nombre de dés lancés. La cible doit être en <b>ligne de vue</b> (bouton dédié pour l’afficher).</p><ul><li>Chaque dé est un d10 : <b>4–8 = Touche</b>, <b>9–10 = Critique</b>, qui déclenche l’effet spécial de l’arme.</li><li>Tirer depuis une hauteur donne Précision +1 ; tirer vers une hauteur, Précision -1.</li><li>Chaque <b>Bouclier</b> actif de la cible bloque 1 Dégât.</li></ul>`},
    {eyebrow:"LEXIQUE",title:"Les abréviations",body:`<p>Sur les Unités (fiches, choix d’équipe) :</p><ul><li><b>HP</b> : points de structure. À 0, l’Unité est détruite et retourne en réserve.</li><li><b>PV</b> : points de victoire que gagne l’adversaire en la détruisant.</li><li><b>TL</b> (Chronologie) : la case de la Chronologie où l’Unité entre en jeu au début de la partie. Plus le chiffre est petit, plus elle arrive tôt.</li></ul><p>Sur les armes et les actions (menu de l’Unité) :</p><ul><li><b>P</b> (Portée) : distance maximale de la cible en cases. <b>P2</b> = jusqu’à 2 cases.</li><li><b>F</b> (Force) : nombre de dés d’attaque. <b>F3</b> = 3 dés.</li><li><b>TL</b> (coût de Chronologie) : de combien de cases l’icône de l’Unité avance sur la Chronologie après l’action. <b>TL2</b> = elle rejouera 2 cases plus tard.</li><li><b>LDV</b> : ligne de vue. <b>PRÉC</b> : Précision (modifie le résultat des dés). <b>C7</b> : Critique dès 7 au lieu de 9.</li></ul>`},
    {eyebrow:"RESSOURCES",title:"Énergie et Améliorations",body:`<p>Des jetons sont posés sur le plateau. Une Unité qui passe dessus les récupère.</p><ul><li><b>Énergie</b> : sert à payer les capacités de <b>Commandement</b> des Unités.</li><li><b>Améliorations</b> : Bouclier (bloque des Dégâts), Force (plus de dés), Vitesse (Avancée plus longue). Une <b>Amélioration mystère</b> n’est révélée qu’une fois ramassée.</li></ul><p>Cliquez sur une Unité pour voir sa carte, ses capacités et son état actuel.</p>`},
    {eyebrow:"CARTES",title:"Les cartes Tactique",body:`<p>Chaque équipe a une main de cartes Tactique, affichée en bas de l’écran, et en pioche de nouvelles à chaque Phase.</p><ul><li><b>Commandement</b> : se joue pendant l’Activation de l’une de vos Unités.</li><li><b>Attaque</b> : accompagne une attaque, et consomme aussi l’Action principale.</li><li><b>Réaction</b> : se joue en réponse à un moment précis, parfois pendant le tour adverse. Le jeu vous propose la carte quand c’est possible.</li></ul><p>Au plus <b>1 Tactique par Activation</b>. Cliquez sur une carte pour la lire avant de la jouer.</p>`},
    {eyebrow:"ASTUCES",title:"Pour bien démarrer",body:`<ul><li>Le <b>journal de combat</b> retrace tout ce qui s’est passé, jets de dés compris.</li><li><b>Cliquez sur une case</b> pour voir ce qu’elle contient et ses effets : relief, jeton, Garnison, Objectif, mine…</li><li>Commencez contre l’<b>IA en mode Normal</b> pour apprendre, puis passez en <b>Difficile</b>.</li><li>Le bouton <b>?</b> en haut de l’écran rouvre ce guide à tout moment.</li><li>Le bouton <b>3D</b> affiche le plateau en relief : <b>faites-le glisser</b> à gauche ou à droite pour le faire tourner ; double-cliquez sur le fond pour revenir à l’orientation d’origine.</li><li>Vos résultats sont enregistrés dans ce navigateur : consultez-les dans <b>Statistiques</b>.</li></ul>`}
  ];
  function showGuide(index=0){
    storeSet(GUIDE_SEEN_KEY,true);
    const step=GUIDE_STEPS[index],last=index===GUIDE_STEPS.length-1;
    const dots=GUIDE_STEPS.map((_,i)=>`<i class="${i===index?"on":""}" aria-hidden="true"></i>`).join("");
    const overlay=openExtras(`<button class="modal-close extras-close" data-extras-close aria-label="Fermer">×</button><span class="eyebrow">GUIDE · ${index+1} / ${GUIDE_STEPS.length} // ${step.eyebrow}</span><h2>${step.title}</h2><div class="guide-body">${step.body}</div><div class="guide-dots">${dots}</div><div class="extras-actions">${index>0?`<button class="action-btn" data-guide-go="${index-1}">‹ Précédent</button>`:""}${(index===0||last)&&tutorialLauncher&&$("#title-screen")?.classList.contains("show")?`<button class="action-btn" data-guide-tutorial>Partie d’entraînement</button><button class="action-btn" data-guide-tutorial-five>Entraînement 5 contre 5</button>`:""}${last?`<button class="action-btn" data-guide-rules>Règles résumées</button><button class="primary-btn" data-extras-close>C’est parti !</button>`:`<button class="primary-btn" data-guide-go="${index+1}">Suivant ›</button>`}</div>`,"Guide de première partie");
    overlay.querySelectorAll("[data-guide-go]").forEach(button=>button.addEventListener("click",()=>showGuide(Number(button.dataset.guideGo))));
    overlay.querySelectorAll("[data-extras-close]").forEach(button=>button.addEventListener("click",closeExtras));
    overlay.querySelector("[data-guide-rules]")?.addEventListener("click",()=>{closeExtras();showRules();});
    overlay.querySelector("[data-guide-tutorial]")?.addEventListener("click",()=>{closeExtras();startTutorial();});
    overlay.querySelector("[data-guide-tutorial-five]")?.addEventListener("click",()=>{closeExtras();startFiveTutorial();});
    overlay.querySelector(index>0||last?".primary-btn":"[data-guide-go]")?.focus();
  }

  // ---------------------------------------------------------------------------
  // Multijoueur en ligne. Le navigateur de l'hôte (joueur 1) fait tourner la partie ; il envoie régulièrement
  // l'état, le mode de sélection et le contenu des menus / fenêtres à l'invité (joueur 2). L'invité dessine son
  // plateau à partir de cet état, affiche les menus et fenêtres de l'hôte à l'identique, et renvoie ses clics :
  // l'hôte les exécute comme s'ils venaient de son propre écran. Chaque écran se bloque quand c'est à l'autre
  // de décider (son tour, ou une Réaction de son camp), et chacun ne voit que sa propre main.
  // ---------------------------------------------------------------------------
  const net={role:null,ws:null,code:null,token:null,peer:false,owner:null,last:"",timer:null,snapshot:null,onJoined:null,onError:null,retry:0};
  const netReplacer=(key,value)=>value instanceof Set?{__set:[...value]}:value instanceof Map?{__map:[...value]}:typeof value==="function"?undefined:value;
  const netReviver=(key,value)=>value&&typeof value==="object"?(Array.isArray(value.__set)?new Set(value.__set):Array.isArray(value.__map)?new Map(value.__map):value):value;
  // Côté invité, rien de ce qui vient de l'hôte n'est inséré tel quel dans la page : les textes de l'état perdent
  // les caractères qui pourraient fermer un attribut ou ouvrir une balise, et le HTML recopié des fenêtres perd
  // scripts, gestionnaires d'événements (onclick…) et liens « javascript: ». Un hôte trafiqué ne peut donc pas
  // exécuter de code chez l'invité.
  const netCleanText=value=>typeof value==="string"?value.replace(/[<>"'`]/g,c=>({"<":"‹",">":"›",'"':"”","'":"’","`":"‘"})[c]):value;
  const netSafe=value=>value==null?value:JSON.parse(JSON.stringify(value),(key,item)=>netReviver(key,netCleanText(item)));
  function netSafeHtml(html){
    const template=document.createElement("template");template.innerHTML=String(html||"");
    template.content.querySelectorAll("script,iframe,object,embed,link,meta,base,style,form,frame,frameset,template").forEach(node=>node.remove());
    for(const node of template.content.querySelectorAll("*"))for(const attr of [...node.attributes]){
      const name=attr.name.toLowerCase();
      if(name.startsWith("on")||name==="srcdoc"||/(^|:)(href|src|action|formaction|xlink:href)$/.test(name)&&/^\s*(javascript|data:text|vbscript):?/i.test(attr.value.replace(/[\s\u0000-\u001f]/g,"")))node.removeAttribute(attr.name);
    }
    return template.innerHTML;
  }
  // « À vous de jouer » : quand la main passe à ce joueur (son tour ou une Réaction de son camp) en partie en ligne,
  // carillon (sauf son coupé), vibration (Android), titre de l'onglet qui l'annonce et notification système si la
  // page est en arrière-plan et que le joueur l'a autorisée.
  const NET_BASE_TITLE=typeof document!=="undefined"?document.title:"";
  function netTurnAlert(previous,owner){
    if(!net.role||!state||state.status!=="playing"||owner!==humanTeam||previous===owner||previous==null)return;
    SFX.yourTurn?.();
    try{navigator.vibrate?.([120,60,120]);}catch{}
    if(document.hidden){
      document.title=`▶ À vous de jouer — ${NET_BASE_TITLE}`;
      try{if("Notification" in window&&Notification.permission==="granted")navigator.serviceWorker?.ready.then(reg=>reg.showNotification("Gundam Assemble",{body:"À vous de jouer !",tag:"ga-your-turn",renotify:true,icon:"assets/app/icon-192.png"})).catch(()=>{});}catch{}
    }
  }
  if(typeof document!=="undefined")document.addEventListener("visibilitychange",()=>{if(!document.hidden&&document.title!==NET_BASE_TITLE)document.title=NET_BASE_TITLE;});
  // Autorisation des notifications demandée au moment d'entrer en ligne (geste du joueur requis par les navigateurs).
  function netAskNotifications(){try{if("Notification" in window&&Notification.permission==="default")Notification.requestPermission().catch(()=>{});}catch{}}
  function netUrl(){return `${location.protocol==="https:"?"wss":"ws"}://${location.host}/ws`;}
  function netSend(msg){if(net.ws?.readyState===1)net.ws.send(JSON.stringify(msg));}
  function netRelay(data){netSend({t:"relay",data});}
  function netConnect(onOpen){
    try{net.ws?.close();}catch{}
    const ws=new WebSocket(netUrl());net.ws=ws;
    ws.onopen=()=>{net.retry=0;onOpen();};
    ws.onmessage=event=>{let msg;try{msg=JSON.parse(event.data);}catch{return;}netOnMessage(msg);};
    ws.onclose=()=>{if(net.ws!==ws||!net.role)return;net.peer=false;renderNetBadge("Connexion perdue — reconnexion…");
      setTimeout(()=>{if(net.ws===ws&&net.role)netConnect(()=>netSend({t:net.role==="host"?"create":"join",code:net.code,token:net.token||netStoredToken(net.code)}));},Math.min(8000,1000*(++net.retry)));};
  }
  // Jeton secret remis par le serveur : il permet de reprendre sa place après une coupure ou, pour l'invité,
  // après un rechargement de la page (gardé pour l'onglet, sessionStorage).
  function netStoredToken(code){try{return code?sessionStorage.getItem(`ga.net.${code}`):null;}catch{return null;}}
  function netStoreToken(code,token){net.token=token||null;try{if(code&&token)sessionStorage.setItem(`ga.net.${code}`,token);}catch{}}
  // Lien d'invitation : la page ouverte avec ?join=ABCD propose directement de rejoindre cette partie.
  function inviteCodeFromUrl(){
    if(typeof location==="undefined")return null;
    const code=(new URLSearchParams(location.search).get("join")||"").toUpperCase().replace(/[^A-Z]/g,"");
    if(location.search.includes("join=")){try{const url=new URL(location.href);url.searchParams.delete("join");history.replaceState(null,"",url.pathname+url.search+url.hash);}catch{}}
    return code.length===4?code:null;
  }
  function inviteLink(code){const url=new URL(location.href);url.search="";url.hash="";url.searchParams.set("join",code);return url.toString();}
  // Fenêtre d'invitation de l'hôte : QR code à scanner, lien à copier ou à partager. Indépendante des autres
  // fenêtres, pour pouvoir l'ouvrir pendant le choix des équipes sans perdre ce choix.
  function showInvite(){
    if(net.role!=="host"||!net.code)return;
    $("#invite-overlay")?.remove();
    const link=inviteLink(net.code);let qr="";
    try{qr=window.GA_QR?.svg(link,{label:`QR code de la partie ${net.code}`})||"";}catch{}
    const overlay=document.createElement("div");overlay.id="invite-overlay";overlay.className="invite-overlay";
    overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-label","Inviter un adversaire");
    overlay.innerHTML=`<div class="invite-card"><button class="modal-close" data-invite-close aria-label="Fermer">×</button><span class="eyebrow">EN LIGNE // INVITER</span><h2>Code <b>${esc(net.code)}</b></h2>
      ${qr?`<div class="invite-qr">${qr}</div><p class="squad-hint">Votre adversaire scanne ce code avec l’appareil photo de son téléphone ou de sa tablette : la partie s’ouvre, prête à rejoindre.</p>`:""}
      <p class="invite-link"><code>${esc(link)}</code></p><p class="invite-status" role="status"></p>
      <div class="extras-actions">${navigator.share?`<button class="action-btn" data-invite-share>Partager…</button>`:""}<button class="action-btn" data-invite-copy>Copier le lien</button><button class="primary-btn" data-invite-close>OK</button></div></div>`;
    document.body.appendChild(overlay);
    const status=overlay.querySelector(".invite-status");
    const close=()=>{overlay.remove();document.removeEventListener("keydown",onKey,true);};
    const onKey=e=>{if(e.key==="Escape"){e.stopPropagation();close();}};document.addEventListener("keydown",onKey,true);
    overlay.querySelectorAll("[data-invite-close]").forEach(b=>b.addEventListener("click",close));
    overlay.addEventListener("click",e=>{if(e.target===overlay)close();});
    overlay.querySelector("[data-invite-copy]")?.addEventListener("click",async()=>{
      try{await navigator.clipboard.writeText(link);status.textContent="Lien copié";}
      catch{const range=document.createRange();range.selectNodeContents(overlay.querySelector(".invite-link code"));const sel=getSelection();sel.removeAllRanges();sel.addRange(range);status.textContent="Lien sélectionné : copiez-le";}
    });
    overlay.querySelector("[data-invite-share]")?.addEventListener("click",()=>{navigator.share({title:"Gundam Assemble",text:`Rejoins ma partie (code ${net.code})`,url:link}).catch(()=>{});});
    overlay.querySelector(".primary-btn")?.focus();
  }
  if(typeof document!=="undefined")document.addEventListener("click",event=>{if(event.target instanceof Element&&event.target.closest("[data-draft-invite]"))showInvite();});
  function netHost(onCreated){netAskNotifications();net.role="host";netConnect(()=>netSend({t:"create",code:net.code,token:net.token}));net.onJoined=onCreated;}
  function netJoin(code,onJoined,onError){netAskNotifications();net.role="guest";net.code=String(code||"").toUpperCase().trim();net.token=null;net.onJoined=onJoined;net.onError=onError;netConnect(()=>netSend({t:"join",code:net.code,token:netStoredToken(net.code)}));}
  function netLeave(){const ws=net.ws;Object.assign(net,{role:null,ws:null,code:null,token:null,peer:false,owner:null,last:"",snapshot:null});clearInterval(net.timer);net.timer=null;try{ws?.close();}catch{}document.body.classList.remove("net-host","net-guest","net-wait");$("#net-badge")?.remove();}
  function netOnMessage(msg){
    if(msg.t==="created"){net.code=msg.code;netStoreToken(msg.code,msg.token);net.peer=!!msg.guest;renderNetBadge();net.onJoined?.(msg.code);net.onJoined=null;return;}
    if(msg.t==="joined"){netStoreToken(msg.code,msg.token);net.peer=!!msg.host;renderNetBadge();netRelay({kind:"hello"});net.onJoined?.(msg.code);net.onJoined=null;return;}
    if(msg.t==="error"){const onError=net.onError;netLeave();onError?.(msg.message);return;}
    if(msg.t==="peer-joined"){$("#invite-overlay")?.remove();net.peer=true;net.last="";renderNetBadge();if(net.role==="guest")netRelay({kind:"hello"});else netDraft?.refresh();netCc?.refresh();return;}
    if(msg.t==="peer-left"&&net.role==="host"&&netDraft){net.peer=false;renderNetBadge();netDraft.refresh();return;}
    if(msg.t==="peer-left"&&net.role==="guest"&&$("#extras-overlay.show .draft-card")){net.peer=false;renderNetBadge();netGuestDraftHostLost();return;}
    if(msg.t==="peer-left"){net.peer=false;renderNetBadge();return;}
    if(msg.t==="relay"){if(net.role==="host")netHostInput(msg.data);else netGuestApply(msg.data);}
  }
  function renderNetBadge(text=null){
    if(!net.role){$("#net-badge")?.remove();return;}
    let badge=$("#net-badge");if(!badge){badge=document.createElement("div");badge.id="net-badge";badge.className="net-badge";badge.setAttribute("aria-live","polite");document.body.appendChild(badge);}
    const status=text||(net.peer?"adversaire connecté":net.role==="host"?"en attente de l’adversaire":"hôte déconnecté");
    const turn=net.peer&&state&&net.owner?(net.owner===humanTeam?"à vous de jouer":"tour de l’adversaire"):"";
    const invite=net.role==="host"&&!net.peer&&net.code;
    badge.innerHTML=`<span>EN LIGNE</span><b>${esc(net.code||"…")}</b>${turn?`<em>${turn}</em>`:""}<small>${esc(status)}</small>${invite?`<button type="button" class="net-invite" data-net-invite>Inviter (QR code)</button>`:""}<button type="button" class="net-quit" data-net-quit title="Quitter la partie en ligne" aria-label="Quitter la partie en ligne">${UI_ICON_INLINE("close")} Quitter</button>`;
    badge.querySelector("[data-net-invite]")?.addEventListener("click",showInvite);
    // Quitter le salon à tout moment (partie lancée par erreur, adversaire qui ne vient pas) : retour à l'écran titre.
    badge.querySelector("[data-net-quit]")?.addEventListener("click",()=>{
      const playing=state&&state.status==="playing";
      if((net.peer||playing)&&!confirm(net.peer?"Quitter la partie en ligne ? Votre adversaire sera déconnecté.":"Quitter la partie en ligne ?"))return;
      netLeave();location.reload();
    });
    badge.classList.toggle("waiting",!net.peer);
    badge.classList.toggle("your-turn",!!(net.peer&&state&&state.status==="playing"&&net.owner===humanTeam));
  }
  // Qui doit décider en ce moment : dés (l'attaquant les ferme), fenêtre ouverte, sélection en cours, Unité active.
  function netUiOwner(){
    if(!state)return "fed";
    if($("#dice-roll-overlay.show"))return lastDiceOwner||activeUnit()?.team||"fed";
    if($("#game-modal.show"))return modalOwnerTeam||activeUnit()?.team||"fed";
    if(mode){const unit=modeUnit();if(unit)return unit.team;}
    return activeUnit()?.team||"fed";
  }
  function netMirror(selector){const el=$(selector);return el?{html:el.innerHTML,cls:el.className}:null;}
  function netHostTick(){
    if(net.role!=="host"||!state)return;
    const owner=netUiOwner();if(owner!==net.owner){const previous=net.owner;net.owner=owner;renderNetBadge();netTurnAlert(previous,owner);}
    document.body.classList.toggle("net-wait",owner!==humanTeam&&state.status!=="finished");
    if(!net.peer)return;
    const custom={};for(const faction of Object.values(matchFactions))if(D.customSquads?.[faction])custom[faction]={units:D.customSquads[faction],deck:D.tacticDecks[faction]};
    // L'invité ne reçoit ni la main de l'hôte ni l'ordre des pioches : seulement leur nombre de cartes.
    const hide=list=>(list||[]).map(()=>"cachée");
    const shared={...state,hands:{...state.hands,[humanTeam]:hide(state.hands?.[humanTeam])},tacticDecks:{fed:hide(state.tacticDecks?.fed),zeon:hide(state.tacticDecks?.zeon)}};
    const payload=JSON.stringify({kind:"snap",state:shared,mode,menuOpen,menuView,movementDraft,owner,factions:matchFactions,scenario:selectedScenarioId,custom,
      menu:netMirror("#command-menu"),modal:netMirror("#game-modal"),dice:netMirror("#dice-roll-overlay"),phase:netMirror("#phase-transition-overlay")},netReplacer);
    if(payload===net.last)return;net.last=payload;
    netRelay(JSON.parse(payload));
  }
  function netStartHost(){clearInterval(net.timer);document.body.classList.add("net-host");net.timer=setInterval(netHostTick,180);}
  // Clics de l'invité, exécutés chez l'hôte s'il a bien la main.
  function netHostInput(data){
    if(data?.kind==="hello"){$("#invite-overlay")?.remove();net.peer=true;net.last="";renderNetBadge();netDraft?.refresh();netCc?.refresh();return;}
    if(data?.kind==="draft-pick"){netDraft?.guestPick(data.uid);return;}
    if(data?.kind==="cc-pick"){netCc?.guestPick(data);return;}
    if(!state||state.status!=="playing")return;
    const guestTeam=humanTeam==="fed"?"zeon":"fed";
    if(netUiOwner()!==guestTeam)return;
    if(data.kind==="hex"){if($("#game-modal.show")||$("#dice-roll-overlay.show"))return;handleHexClick(Number(data.q),Number(data.r));return;}
    if(data.kind==="tactic"){handleTactic(String(data.id));return;}
    if(data.kind==="path"&&["#command-menu","#game-modal","#dice-roll-overlay"].includes(data.root)){
      let el=$(data.root);for(const index of data.path||[]){el=el?.children?.[index];}
      if(el&&!el.disabled)el.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true}));
    }
  }
  // Côté invité : appliquer l'état reçu et redessiner.
  function netMirrorInto(selector,snap,create){
    let el=$(selector);
    if(!snap){if(el)el.classList.remove("show");return;}
    if(!el){el=create();document.body.appendChild(el);}
    el.innerHTML=netSafeHtml(snap.html);el.className=String(snap.cls||"");
  }
  function netGuestApply(raw){
    if(["draft","draft-cancel","draft-done"].includes(raw?.kind)){netGuestDraft(netSafe(raw));return;}
    if(["cc-select","cc-done"].includes(raw?.kind)){netGuestCc(netSafe(raw));return;}
    if(raw?.kind!=="snap")return;
    const data={...netSafe({...raw,menu:null,modal:null,dice:null,phase:null}),menu:raw.menu,modal:raw.modal,dice:raw.dice,phase:raw.phase};
    net.snapshot=data;if(data.owner!==net.owner){const previous=net.owner;net.owner=data.owner;renderNetBadge();netTurnAlert(previous,data.owner);}
    for(const [faction,squad] of Object.entries(data.custom||{})){D.customSquads[faction]=squad.units;D.tacticDecks[faction]=squad.deck;}
    matchFactions=data.factions;selectedScenarioId=data.scenario;if(ensureMap(data.scenario))D.map=D.maps[data.scenario];
    state=data.state;mode=data.mode;menuOpen=!!data.menuOpen;menuView=data.menuView||"main";movementDraft=data.movementDraft;
    // Fin de partie : l'écran de résultat appartient aux deux joueurs (image, statistiques, retour au titre).
    document.body.classList.toggle("net-wait",data.owner!==humanTeam&&state?.status!=="finished");
    renderHeader();renderLosButton();renderTimeline();renderBoard();renderUnitCard();renderHand();renderLog();
    const menu=$("#command-menu");if(menu){menu.innerHTML=netSafeHtml(data.menu?.html);menu.className=String(data.menu?.cls||menu.className);if(menu.innerHTML){const unit=modeUnit()||activeUnit();if(unit)positionCommandMenu(unit);}}
    netMirrorInto("#game-modal",data.modal,()=>{const m=document.createElement("div");m.id="game-modal";return m;});
    netMirrorInto("#dice-roll-overlay",data.dice,()=>{const m=document.createElement("div");m.id="dice-roll-overlay";return m;});
    netMirrorInto("#phase-transition-overlay",data.phase,()=>{const m=document.createElement("div");m.id="phase-transition-overlay";return m;});
  }
  function netPath(el,root){const path=[];while(el&&el!==root){const parent=el.parentElement;if(!parent)return null;path.unshift([...parent.children].indexOf(el));el=parent;}return el===root?path:null;}
  // Côté invité : les clics de jeu partent chez l'hôte ; les outils d'affichage restent locaux.
  document.addEventListener("click",event=>{
    if(net.role!=="guest"||!state)return;
    const target=event.target;if(!(target instanceof Element))return;
    if(target.closest("#board-zoom,#extras-overlay,#hex-info,#net-badge,#tutorial-coach,#title-screen,.top-actions,#iso-btn,#sound-btn,#guide-btn,#cheat-btn,#cb-btn,#los-btn,#log-toggle,[data-timeline-unit-id]"))return;
    if($("#board")?.dataset.suppressClick)return;
    // Fin de partie : l'image à partager se fabrique chez chacun, à partir de son propre état.
    if(target.closest(".share-card,.report-card"))return;
    if(target.closest("#result-share,#result-report,#result-stats,#play-again")){event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();
      if(target.closest("#result-share"))showShareImage();else if(target.closest("#result-report"))showMatchReport();else if(target.closest("#result-stats"))showStats();else{netLeave();location.reload();}return;}
    const mine=net.owner===humanTeam;
    const stop=()=>{event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();};
    const card=target.closest("#tactic-hand [data-card]");
    if(card){if(mine){stop();netRelay({kind:"tactic",id:card.dataset.card});}return;}
    const tile=target.closest("#board [data-q]");
    if(tile){stop();const q=Number(tile.dataset.q),r=Number(tile.dataset.r);if(mine)netRelay({kind:"hex",q,r});else showHexInfo(q,r,event);return;}
    const blocked=target.closest("#board [data-info-q]");
    if(blocked){stop();showHexInfo(Number(blocked.dataset.infoQ),Number(blocked.dataset.infoR),event);return;}
    for(const root of ["#command-menu","#game-modal","#dice-roll-overlay"]){
      const box=target.closest(root);if(!box)continue;
      stop();if(!mine)return;
      const button=target.closest("button,[data-menu-action]")||target;
      const path=netPath(button,box);if(path)netRelay({kind:"path",root,path});
      return;
    }
  },true);

  // ---------------------------------------------------------------------------
  // Cartes aléatoires (mapgen.js) : une carte par graine, régénérée à l'identique pour reprendre une sauvegarde
  // ou chez le joueur invité d'une partie en ligne.
  // ---------------------------------------------------------------------------
  let randomMapChoice=null;
  function ensureMap(id){
    if(D.maps?.[id])return D.maps[id];
    const match=/^random(5?)-(\d+)$/.exec(id||"");
    if(!match||!window.GA_MAPGEN)return null;
    try{D.maps[id]=GA_MAPGEN.generate(Number(match[2]),match[1]?5:3);return D.maps[id];}catch{return null;}
  }
  function mapPreviewSvg(map){
    const size=10,x0=12,y0=10,dx=size*1.5,dy=Math.sqrt(3)*size;
    const set=list=>new Set((list||[]).map(([q,r])=>`${q},${r}`));
    const e1=set(map.elevation1),e2=set(map.elevation2),water=set(map.water),pillar=set(map.impassable),mino=set(map.minovsky);
    let cells="";
    const invalid=set(map.invalidCells);
    for(let q=0;q<map.cols;q++)for(let r=0;r<map.rows;r++){
      if(invalid.has(`${q},${r}`))continue;
      const k=`${q},${r}`,cx=x0+q*dx,cy=y0+(r+(q&1)*.5)*dy;
      // Couleurs du décor : terre (par défaut), espace (palette de Gravedigger), ville (palette de Lockdown).
      const pal=map.decor==="espace"?{e2:"#0d1430",e1:"#243f8c",e0:"#161a33"}:map.decor==="ville"?{e2:"#14181d",e1:"#333a43",e0:"#59626c"}:{e2:"#281f27",e1:"#7c4d2c",e0:"#49382e"};
      const fill=pillar.has(k)?"#07090c":water.has(k)?"#17688f":mino.has(k)?"#0f5560":e2.has(k)?pal.e2:e1.has(k)?pal.e1:pal.e0;
      cells+=`<polygon points="${hexPoints(cx,cy,size-.6)}" fill="${fill}" stroke="rgba(235,207,171,.25)" stroke-width=".6"/>`;
    }
    const dot=([q,r],color,radius)=>`<circle cx="${x0+q*dx}" cy="${y0+(r+(q&1)*.5)*dy}" r="${radius}" fill="${color}"/>`;
    const f=map.featureCoordinates;
    const marks=[...(f.interactionPoints||[]).map(p=>dot(p,"#f0c95a",3.2)),...(f.commandTowers||[]).map(p=>dot(p,"#e8f3fb",3.4)),...f.objectives.map(p=>dot(p,"#ffd24f",4)),...f.garrisons.fed.map(p=>dot(p,"#36b7ff",2.6)),...f.garrisons.zeon.map(p=>dot(p,"#ff405a",2.6)),...f.bases.map(b=>dot([b.q,b.r],b.team==="fed"?"#36b7ff":"#ff405a",5)),...(f.carriers||[]).flatMap(c=>c.cells.map(p=>dot(p,c.team==="fed"?"#36b7ff":"#ff405a",4.4)))].join("");
    const w=x0*2+(map.cols-1)*dx,h=y0*2+(map.rows-.5)*dy;
    return `<svg viewBox="0 0 ${w.toFixed(0)} ${h.toFixed(0)}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${cells}${marks}</svg>`;
  }
  // Règle du mode tiré au sort (reprise du scénario officiel indiqué).
  function randomModeText(map){
    return ({supply:"Règles d’Azure Fang : 4 caisses à ramasser en terminant dessus, une par Unité, 5 PV chacune pour celui qui la porte en fin de Phase. Un Sprint, une Poussée, une Attraction ou la destruction la fait tomber",
      fusion:"Règles de Gravedigger : Objectif central 5 PV, Objectifs des bords 8 PV. Deux caches de Fusion Charges : terminez dessus pour récupérer 2 charges et piéger le terrain",
      towers:"Règles de Ghost Colony : Objectifs 1 et 2 à 5 PV, 3 et 4 à 8 PV. Deux tours de commandement : Force +1 à toutes vos attaques par tour occupée par une de vos Unités"})[map?.mode]
      ||"Règles de Sleeping Leviathan : Objectifs 1 et 2 à 5 PV, 3 et 4 à 8 PV, décomptés en fin de Phase";
  }
  // Format de la carte aléatoire : 3 contre 3 (Bases) ou 5 contre 5 (grand plateau, vaisseaux, 10 Garnisons par camp).
  let randomFormat=3;
  function randomMapText(map){
    return map?.format===5?`5 contre 5 sur le grand plateau 19 × 18 : un vaisseau par camp à la place des Bases, 10 Garnisons par camp. ${randomModeText(map)}`:randomModeText(map);
  }
  function setRandomFormat(format){
    randomFormat=format===5?5:3;
    const button=$("#random-map-format");if(button){button.textContent=randomFormat===5?"5 contre 5":"3 contre 3";button.setAttribute("aria-pressed",String(randomFormat===5));}
    setRandomMapChoice(randomMapChoice?.seed??GA_MAPGEN.randomSeed());
  }
  function setRandomMapChoice(seed){
    try{randomMapChoice=GA_MAPGEN.generate(seed,randomFormat);}catch{randomMapChoice=GA_MAPGEN.generate(GA_MAPGEN.randomSeed(),randomFormat);}
    const preview=$("#random-map-preview");if(preview)preview.innerHTML=mapPreviewSvg(randomMapChoice);
    const theme=$("#random-map-theme");if(theme)theme.textContent=`${(randomMapChoice.modeName||"Contrôle de zone").toUpperCase()} · ${randomMapChoice.themeName.toUpperCase()} · ${(randomMapChoice.decorName||"Terre").toUpperCase()}`;
    const desc=$("#random-map-desc");if(desc)desc.textContent=randomMapText(randomMapChoice);
    const input=$("#random-map-seed");if(input&&document.activeElement!==input)input.value=String(randomMapChoice.seed);
  }
  $("#random-map-format")?.addEventListener("click",()=>{SFX.menuConfirm?.();setRandomFormat(randomFormat===5?3:5);});
  $("#random-map-reroll")?.addEventListener("click",()=>{SFX.menuConfirm?.();setRandomMapChoice(GA_MAPGEN.randomSeed());});
  $("#random-map-seed")?.addEventListener("input",event=>{const v=event.target.value.replace(/\D/g,"").slice(0,6);event.target.value=v;if(v)setRandomMapChoice(Number(v));});

  // ---------------------------------------------------------------------------
  // Partie d'entraînement : une vraie partie contre l'IA, préparée pour que le Gundam du joueur joue en premier
  // à quelques cases d'un Zaku, avec un panneau qui guide chaque action et avance tout seul quand elle est faite.
  // ---------------------------------------------------------------------------
  const TUTORIAL_SETUP={scenario:"sleeping-leviathan",fed:["dx-gundam","gm","ball"],zeon:["zaku-i","rick-dom","oggo"],gundam:{q:3,r:8},zaku:{q:2,r:5}};
  function startTutorial(){
    if(!tutorialLauncher)return;
    const setup=TUTORIAL_SETUP;
    const factions={fed:E.registerCustomSquad("fed",setup.fed,E.buildCustomDeck(setup.fed,()=>.4)),zeon:E.registerCustomSquad("zeon",setup.zeon,E.buildCustomDeck(setup.zeon,()=>.6))};
    const previous=D.map;D.map=D.maps[setup.scenario];
    // Tirage fixe pour la mise en place (Améliorations, Énergie) : les positions ci-dessus restent libres et le Zaku atteignable.
    const ready=E.setupGame(()=>.5,factions);D.map=previous;
    const gundam=ready.units.find(u=>u.id==="dx-gundam"),zaku=ready.units.find(u=>u.id==="zaku-i");
    Object.assign(gundam,{zone:"board",...setup.gundam,nextAt:1,timelineSeq:-1});
    Object.assign(zaku,{zone:"board",...setup.zaku,nextAt:2});
    for(const unit of ready.units)if(unit!==gundam)unit.nextAt=Math.max(2,unit.nextAt);
    tutorial={step:0,gundamId:gundam.id,zakuId:zaku.id,timer:null};
    tutorialLauncher({version:1,state:ready,first:true,scenario:setup.scenario,matchFactions:factions},factions);
    setTimeout(()=>{renderTutorial();tutorial&&(tutorial.timer=setInterval(tickTutorial,350));},700);
  }
  const TUTORIAL_STEPS=[
    {title:"Votre Unité active",text:"C’est au tour de votre <b>Gundam</b> : contour blanc et triangle jaune au-dessus. <b>Cliquez sur son portrait</b> pour ouvrir son menu.",done:()=>menuOpen&&state.activeUnitId===tutorial.gundamId},
    {title:"L’Avancée",text:"Choisissez <b>Avancée</b> : jusqu’à 3 cases, sans coût de Chronologie. Monter en hauteur coûte 1 case de plus par niveau.",done:()=>mode?.type==="move"||state.activation.advanced||!!movementDraft},
    {title:"Se rapprocher",text:"Cliquez une <b>case bleue</b> qui vous rapproche du <b>Zaku I</b>, en haut à gauche. Son Beam Rifle a une Portée de 3 cases.",done:()=>state.activation.advanced||movementDraft?.movementType==="advance"},
    {title:"Attaquer",text:"Rouvrez le menu, choisissez <b>Attaque</b> puis <b>Beam Rifle</b>. Les cases <b>rouge vif</b> sont les cibles possibles. Si le Zaku est trop loin, le menu le dit : avancez encore ou choisissez une autre arme.",done:()=>mode?.type==="attack"||state.activation.actionUsed},
    {title:"Les dés",text:"Cliquez sur le <b>Zaku</b> en rouge. Chaque dé de Force est un d10 : <b>4–8 = Touche</b>, <b>9–10 = Critique</b> (effet spécial de l’arme).",done:()=>state.activation.actionUsed&&!mode&&!attackResolutionBusy()&&!$("#game-modal.show")},
    {title:"Finir l’Activation",text:"Votre <b>Action principale</b> est faite. Ouvrez le menu et choisissez <b>Attendre</b>. Le coût de l’arme (TL) fait reculer le Gundam sur la Chronologie.",done:()=>state.activeUnitId!==tutorial.gundamId},
    {title:"La Chronologie",text:"La piste <b>1 à 10</b> en haut décide de l’ordre : l’Unité la plus en retard joue, quelle que soit son équipe. L’IA joue maintenant… attendez votre prochaine Unité.",done:()=>activeUnit()?.team==="fed"&&!aiBusy},
    {title:"Déployer",text:"Les Unités en réserve entrent par votre <b>Base</b> (l’icône bleue ▶ en bas du plateau) : leur première Avancée les déploie. Les cartes <b>Tactique</b> sont en bas de l’écran : cliquez-en une pour la lire.",next:true},
    {title:"Marquer des points",text:"Les <b>Objectifs</b> (drapeaux) rapportent leurs PV à la fin de chaque Phase. <b>Secourez</b> vos Garnisons (Portée 1) et détruisez celles de l’ennemi. Cliquez sur n’importe quelle case pour voir ce qu’elle contient. Le bouton <b>⬡</b> ouvre le pense-bête des symboles. À vous de jouer !",next:true,last:true},
  ];
  // Entraînement 5 contre 5 (Ghost Colony, coffret Deluxe Set 01) : déploiement depuis le vaisseau, manœuvre de la
  // White Base, puis les règles propres aux vaisseaux et au format. GM joue en premier (case 1), la White Base ensuite
  // (case 2), l'IA à partir de la case 3.
  const TUTORIAL_FIVE_SETUP={scenario:"operation-ghost-colony",fed:["dx-gundam","dx-guncannon","dx-guntank","gm","ball"],zeon:["zaku-i","rick-dom","zeong","zaku-minelayer","oggo"],carriers:{fed:"white-base",zeon:"musai"}};
  function startFiveTutorial(){
    if(!tutorialLauncher)return;
    const setup=TUTORIAL_FIVE_SETUP;
    const factions={fed:E.registerCustomSquad("fed",setup.fed,E.buildCustomDeck(setup.fed,()=>.4)),zeon:E.registerCustomSquad("zeon",setup.zeon,E.buildCustomDeck(setup.zeon,()=>.6))};
    const previous=D.map;D.map=D.maps[setup.scenario];
    const ready=E.setupGame(()=>.5,factions,{carriers:setup.carriers});D.map=previous;
    const gm=ready.units.find(u=>u.id==="gm"),base=ready.units.find(u=>u.team==="fed"&&u.carrier);
    Object.assign(gm,{nextAt:1,timelineSeq:-2});Object.assign(base,{nextAt:2,timelineSeq:-1});
    for(const unit of ready.units)if(unit!==gm&&unit!==base)unit.nextAt=Math.max(3,unit.nextAt);
    tutorial={step:0,five:true,steps:TUTORIAL_FIVE_STEPS,gmId:gm.id,carrierId:base.id,timer:null};
    tutorialLauncher({version:1,state:ready,first:true,scenario:setup.scenario,matchFactions:factions},factions);
    setTimeout(()=>{renderTutorial();tutorial&&(tutorial.timer=setInterval(tickTutorial,350));},700);
  }
  const tutorialUnit=id=>state?.units?.find(u=>u.id===id);
  const TUTORIAL_FIVE_STEPS=[
    {title:"Le vaisseau remplace la Base",text:"En 5 contre 5, chaque camp a un <b>vaisseau</b> à la place de sa Base : votre <b>White Base</b> en bas, le <b>Musaï</b> ennemi en haut. Il occupe <b>3 cases</b> (proue, milieu, poupe) ; le chevron indique la proue.",next:true},
    {title:"Déployer depuis le vaisseau",text:"Votre <b>GM</b> joue en premier (case 1 de la Chronologie). Il est en réserve : <b>cliquez sur son portrait</b> pour ouvrir son menu.",done:()=>menuOpen&&state.activeUnitId===tutorial.gmId},
    {title:"L’Avancée de déploiement",text:"Le GM sort sur une case <b>à côté du milieu du vaisseau</b> (tant qu’il n’a rien fait, cliquez une autre case libre autour du milieu pour changer de sortie). Choisissez <b>Avancée</b> et cliquez une case en surbrillance : il s’éloigne du vaisseau.",done:()=>state.activeUnitId===tutorial.gmId&&state.activation.advanced},
    {title:"Finir l’Activation",text:"Il faut une <b>Action principale</b> avant d’<b>Attendre</b> : aucun ennemi n’est à portée, choisissez <b>Recharger</b> (+1 Énergie), puis <b>Attendre</b>. C’est ensuite au tour de la White Base.",done:()=>state.activeUnitId!==tutorial.gmId},
    {title:"Le tour du vaisseau",text:"La <b>White Base</b> est une Unité comme les autres sur la Chronologie. <b>Cliquez sur son portrait</b> pour ouvrir son menu.",done:()=>menuOpen&&state.activeUnitId===tutorial.carrierId},
    {title:"Manœuvrer",text:"Choisissez <b>Avancée</b>, puis la case de la <b>proue</b>, puis celle du <b>milieu</b> : le vaisseau avance en serpentant, mené par sa proue (ou à reculons, mené par sa poupe).",done:()=>state.activeUnitId===tutorial.carrierId&&state.activation.advanced},
    {title:"Les canons du vaisseau",text:"Le vaisseau tire depuis sa <b>proue</b> (Portée et ligne de vue comptées depuis cette case) ; sa propre coque bloque la vue vers l’arrière. Aucun ennemi n’est à portée ici : choisissez <b>Recharger</b>, puis <b>Attendre</b>.",done:()=>state.activeUnitId!==tutorial.carrierId},
    {title:"Règles des vaisseaux",text:"Un vaisseau <b>n’engage pas</b> et ne peut être ni engagé, ni poussé, ni attiré, ni déplacé par une capacité. On peut le viser sur n’importe laquelle de ses cases. Détruit, il <b>reste sur le plateau</b>, désactivé, et rapporte ses PV (15 pour la White Base, 12 pour le Musaï). Sa capacité de Commandement aide les alliés à 4 cases : <b>Battlefield Assistance</b> répare 2 Dégâts, <b>Call to Arms</b> inflige 2 Dégâts.",next:true},
    {title:"Ghost Colony et le 5 contre 5",text:"Objectifs à <b>5, 5, 8 et 8 PV</b> en fin de Phase. Chaque <b>tour de commandement</b> occupée par l’une de vos Unités donne <b>Force +1</b> à toutes vos attaques. En 5 contre 5, chacun choisit son vaisseau ; Operation Star One ajoute ses propres règles (forteresse, capsules d’évacuation). À vous de jouer !",next:true,last:true},
  ];
  function renderTutorial(){
    if(!tutorial)return;
    let panel=$("#tutorial-coach");
    if(!panel){panel=document.createElement("aside");panel.id="tutorial-coach";panel.className="tutorial-coach";panel.setAttribute("aria-live","polite");document.body.appendChild(panel);
      panel.addEventListener("click",event=>{const b=event.target.closest("button");if(!b)return;if(b.dataset.tutorial==="next")advanceTutorial();if(b.dataset.tutorial==="quit")endTutorial();});}
    const steps=tutorial.steps||TUTORIAL_STEPS,step=steps[tutorial.step];
    panel.innerHTML=`<span class="eyebrow">ENTRAÎNEMENT${tutorial.five?" 5 CONTRE 5":""} · ${tutorial.step+1} / ${steps.length}</span><h3>${step.title}</h3><p>${step.text}</p><div class="tutorial-actions"><button type="button" class="action-btn" data-tutorial="quit">${step.last?"Fermer":"Quitter le tutoriel"}</button>${step.next&&!step.last?`<button type="button" class="primary-btn" data-tutorial="next">Suivant ›</button>`:step.last?"":`<button type="button" class="action-btn tutorial-skip" data-tutorial="next">Passer</button>`}</div>`;
    panel.classList.add("show");
  }
  function advanceTutorial(){if(!tutorial)return;if(tutorial.step>=(tutorial.steps||TUTORIAL_STEPS).length-1){endTutorial();return;}tutorial.step++;SFX.menuConfirm?.();renderTutorial();}
  function tickTutorial(){
    if(!tutorial)return;
    if(!state||state.status!=="playing"||$("#title-screen")?.classList.contains("show")){endTutorial();return;}
    const step=(tutorial.steps||TUTORIAL_STEPS)[tutorial.step];
    try{if(!step.next&&step.done())advanceTutorial();}catch{}
  }
  function endTutorial(){if(!tutorial)return;clearInterval(tutorial.timer);tutorial=null;$("#tutorial-coach")?.remove();}

  // ---------------------------------------------------------------------------
  // Pense-bête : chaque symbole du plateau dessiné avec les mêmes formes et styles que le jeu.
  // ---------------------------------------------------------------------------
  function showCheatSheet(){
    const hex=(cls,inner="",label="")=>`<svg class="cheat-svg" viewBox="-30 -30 60 60" aria-hidden="true"><g class="hex ${cls}"><polygon points="${hexPoints(0,0,26)}"></polygon>${label?`<text class="elevation-label" x="-18" y="-14">${label}</text>`:""}${inner}</g></svg>`;
    const plain=(inner,cls="")=>`<svg class="cheat-svg" viewBox="-30 -30 60 60" aria-hidden="true"><g class="hex elevation-0 map-sleeping-leviathan ${cls}"><polygon points="${hexPoints(0,0,26)}"></polygon>${inner}</g></svg>`;
    const token=(file,counter=null,team="fed")=>plain(`<image class="feature-token" href="${assetPath(file)}" x="-14" y="-14" width="28" height="28"></image>${counter!=null?`<circle class="token-counter-bg ${team}" cx="11" cy="10" r="7"></circle><text class="token-counter" x="11" y="10">${counter}</text>`:""}`);
    const badge=(kind,type,content)=>`<svg class="cheat-svg cheat-badge" viewBox="-12 -12 24 24" aria-hidden="true"><g class="map-effect-badge ${kind} ${type}"><rect class="effect-back" x="-8" y="-8" width="16" height="16" rx="3"></rect>${content.startsWith("assets/")?`<image class="effect-icon" href="${assetPath(content)}" x="-7" y="-7" width="14" height="14"></image>`:`<text class="effect-text" x="0" y="0">${content}</text>`}</g></svg>`;
    const unit=(extra="",cls="")=>`<svg class="cheat-svg" viewBox="-32 -36 64 72" aria-hidden="true"><defs><clipPath id="cheat-clip${cls||"a"}"><circle cx="0" cy="-2" r="17"></circle></clipPath></defs><g class="unit-node ${cls}"><circle class="unit-base fed" cx="0" cy="0" r="20"></circle><image class="unit-portrait" href="${assetPath("assets/icons/gundam.webp")}" x="-18" y="-20" width="36" height="36" preserveAspectRatio="xMidYMid slice" clip-path="url(#cheat-clip${cls||"a"})"></image>${extra}<rect class="unit-hp-bg" x="-20" y="20" width="40" height="5" rx="2"></rect><rect class="unit-hp" x="-19" y="21" width="26" height="3" rx="1"></rect></g></svg>`;
    const vp=D.rules.rescue.vp;
    const sections=[
      ["Le terrain",[
        [hex("elevation-0 map-sleeping-leviathan","","L0"),"Sol (niveau 0)","Aucun effet. Le chiffre en haut à gauche de chaque case donne son niveau."],
        [hex("elevation-1 map-sleeping-leviathan","","L1"),"Hauteur (niveau 1 ou 2)","Monter coûte 1 déplacement de plus par niveau. Tirer vers plus bas : Précision +1 ; vers plus haut : Précision -1. Un relief plus haut que le tireur et la cible bloque la ligne de vue."],
        [hex("elevation-0 map-azure-fang terrain-water",`<text class="water-mark" x="0" y="4" text-anchor="middle">≈</text>`,"L0"),"Eau","Un déplacement commencé dans l’eau perd 1 case. Précision -1 si l’attaquant est dans l’eau, et -1 si la cible y est."],
        [hex("elevation-0 map-operation-gravedigger terrain-minovsky","","L0"),"Minovsky Particles","Précision -2 pour une attaque contre une cible non adjacente si l’attaquant ou la cible s’y trouve."],
        [`<svg class="cheat-svg" viewBox="-30 -30 60 60" aria-hidden="true"><g class="hex-impassable"><polygon points="${hexPoints(0,0,26)}"></polygon><path d="M -9 -9 L 9 9 M 9 -9 L -9 9"></path></g></svg>`,"Infranchissable","Personne ne s’y arrête ; seule une Unité avec Hover le traverse. Y être poussé ou attiré : collision, 2 Dégâts. Ne bloque pas la ligne de vue."],
      ]],
      ["Sur les cases",[
        [plain(`<g class="objective-flag neutral"><path class="objective-pole" d="M -7 13 V -12"></path><path class="objective-cloth" d="M -6 -11 L 11 -6 L -6 1 Z"></path><path class="objective-base" d="M -13 13 H -1"></path><text class="obj-number" x="1" y="-5">1</text><g class="obj-vp"><rect x="-18" y="14" width="36" height="12" rx="3"></rect><text x="0" y="23">5 PV</text></g></g>`),"Objectif","Numéro et PV qu’il rapporte en fin de Phase. Le drapeau prend la couleur du camp qui le contrôle. Sur Azure Fang, c’est une caisse à ramasser et à garder."],
        [token("assets/tokens/energy.webp"),"Énergie","Récupérée par l’Unité qui passe ou s’arrête dessus. Paie les capacités de Commandement et certaines Réactions."],
        [token("assets/tokens/mystery.webp"),"Amélioration mystère","Récupérée en passant ou en s’arrêtant dessus ; révèle un Bouclier, une Force ou une Vitesse."],
        [token("assets/tokens/garrison-blue.webp",3),"Garnison","Le chiffre donne ses HP. La détruire rapporte "+vp+" PV à l’adversaire ; son camp peut la secourir (Portée 1) pour "+vp+" PV. Une Garnison ennemie bloque le passage."],
        [token("assets/tokens/base-blue.webp"),"Base","Les Unités de ce camp s’y déploient et doivent avancer pour en sortir. Personne ne peut s’y arrêter."],
        [plain(`<g class="interaction-point"><polygon points="${hexPoints(0,0,13)}"></polygon><text x="0" y="3.5" text-anchor="middle">FC</text></g>`),"Point d’interaction","Terminez un déplacement dessus pour recevoir 2 Fusion Charges, à poser depuis le menu de l’Unité (Portée 3)."],
        [plain(`<g class="fusion-charge zeon"><path d="M 0 -11 L 10 0 L 0 11 L -10 0 Z"></path><circle cx="0" cy="0" r="3"></circle></g>`),"Fusion Charge · Space Mine","Explose quand un ennemi termine un déplacement dessus ou à côté. Fusion Charge : 1 Dégât et Fracture. Space Mine : 2 Dégâts."],
      ]],
      ["Les Unités",[
        [unit(`<path class="active-turn-triangle" d="M -7 -31 L 7 -31 L 0 -22 Z"></path>`,"active"),"Unité active","Contour blanc et triangle jaune : c’est son tour. Cliquez sur son portrait pour ouvrir son menu. Contour bleu ou rouge : son camp. Barre verte : ses HP."],
        [unit(`<circle class="engaged-outline" cx="0" cy="0" r="22.25"></circle><g class="engaged-persistent-badge"><rect x="-21" y="-29" width="42" height="11" rx="4"></rect><text x="0" y="-23.4">ENGAGÉ</text></g>`,"engaged"),"Engagée","Adjacente à un ennemi : son déplacement perd 1 case."],
      ]],
      ["Améliorations et états",[
        [badge("buff","shield","assets/tokens/shield.webp"),"Bouclier","Bloque 1 Dégât, puis se retourne face cachée (grisé) jusqu’au début de la prochaine Activation de l’Unité."],
        [badge("buff","strength","assets/tokens/strength.webp"),"Force","+1 dé d’attaque par jeton."],
        [badge("buff","speed","assets/tokens/speed.webp"),"Vitesse","Avancée +1 case par jeton."],
        [badge("status","fracture","assets/tokens/fracture.webp"),"Fracture","La prochaine attaque qui lui inflige 3 Dégâts ou plus en inflige 3 de plus, puis Fracture est retirée."],
        [badge("status","slow","assets/tokens/slow.webp"),"Ralenti","L’Unité doit utiliser son Avancée pour retirer Ralenti, sans se déplacer."],
        [badge("status","disarm","assets/tokens/disarm.webp"),"Désarmement","À sa prochaine attaque, l’Unité relance ses Touches et l’effet Critique est annulé, puis Désarmement est retiré."],
        [badge("temporary","critical","C7"),"Effets temporaires","Pastilles texte (C7, TL−1, PRÉC+1…) : bonus valables pendant l’Activation ou pour la prochaine attaque. Survolez-les pour le détail."],
      ]],
      ["Abréviations",[
        [`<span class="cheat-abbr">HP</span>`,"Points de structure","À 0, l’Unité est détruite et retourne en réserve."],
        [`<span class="cheat-abbr">PV</span>`,"Points de victoire","Sur une Unité : ce que gagne l’adversaire en la détruisant."],
        [`<span class="cheat-abbr">TL</span>`,"Chronologie","Sur une Unité : case de la Chronologie où elle entre en jeu. Sur une arme ou une action : de combien de cases son icône avance sur la Chronologie (elle rejouera d’autant plus tard)."],
        [`<span class="cheat-abbr">P</span>`,"Portée","Distance maximale de la cible, en cases (P2 = jusqu’à 2 cases)."],
        [`<span class="cheat-abbr">F</span>`,"Force","Nombre de dés d’attaque (F3 = 3 dés)."],
        [`<span class="cheat-abbr">LDV</span>`,"Ligne de vue","La cible doit être visible depuis l’attaquant (bouton dédié pour l’afficher)."],
      ]],
      ["Couleurs pendant un tour",[
        [hex("elevation-0 map-sleeping-leviathan reachable"),"Case bleue","Destination possible pour le déplacement en cours."],
        [hex("elevation-0 map-sleeping-leviathan targetable"),"Case rouge vif","Cible attaquable avec l’arme choisie."],
        [hex("elevation-0 map-sleeping-leviathan attack-range-preview"),"Case rouge sombre","Dans la Portée de l’arme, mais sans cible attaquable."],
        [hex("elevation-0 map-sleeping-leviathan selected"),"Contour blanc","Case de l’Unité active."],
      ]],
    ];
    const body=sections.map(([title,rows])=>`<h3>${title}</h3><div class="cheat-grid">${rows.map(([svg,name,text])=>`<div class="cheat-row">${svg}<div><b>${name}</b><p>${text}</p></div></div>`).join("")}</div>`).join("");
    const overlay=openExtras(`<button class="modal-close extras-close" data-extras-close aria-label="Fermer">×</button><span class="eyebrow">AIDE // PENSE-BÊTE</span><h2>Les symboles du jeu</h2><p class="squad-hint">Astuce : en partie, cliquez sur une case pour voir ce qu’elle contient.</p><div class="cheat-scroll">${body}</div><div class="extras-actions"><button class="action-btn" data-cb-toggle aria-pressed="${colorblindMode}">${colorblindMode?"Mode daltonien : activé":"Mode daltonien : désactivé"}</button><button class="primary-btn" data-extras-close>Fermer</button></div>`,"Pense-bête");
    overlay.querySelector("[data-cb-toggle]")?.addEventListener("click",()=>{const scroll=overlay.querySelector(".cheat-scroll")?.scrollTop||0;setColorblindMode(!colorblindMode);showCheatSheet();const next=$("#extras-overlay .cheat-scroll");if(next)next.scrollTop=scroll;});
    overlay.querySelector(".extras-card").classList.add("cheat-card");
    overlay.querySelectorAll("[data-extras-close]").forEach(button=>button.addEventListener("click",closeExtras));
  }

  // Draft d'Unités : les Unités des deux équipes choisies forment un pool commun ; Joueur 1 et Joueur 2 piochent
  // à tour de rôle (1-2-2-1-1-2) jusqu'à 3 Unités chacun. Contre l'IA, elle pioche pour son camp. Chaque équipe
  // draftée devient une équipe libre, avec un paquet Tactique légal pour ses Unités (cartes de son équipe d'origine
  // en priorité, complétées comme pour une équipe libre).
  const DRAFT_ORDER=["fed","zeon","zeon","fed","fed","zeon"];
  function draftValue(unit){return (unit.vp||0)*10+(unit.hp||0)+Math.max(0,...(unit.weapons||[]).map(w=>w.strength||0))*2-(unit.tl||0);}
  function draftDeck(unitIds,origin){
    const custom=E.buildCustomDeck(unitIds),card=id=>D.tactics.find(c=>c.id===id);
    const signatures=custom.filter(id=>E.tacticRequirement(card(id)).type==="signature");
    const own=E.tacticCardIds(origin).filter(id=>card(id)&&E.tacticAllowedForSquad(card(id),unitIds));
    return [...new Set([...signatures,...own,...custom])].slice(0,9);
  }
  // Affichage du draft, commun à l'hôte et à l'invité (en ligne, l'invité le reçoit de l'hôte et n'a pas la logique).
  // d = {pool:[{uid,id,from}], picks:{fed,zeon}, takenBy:{uid:side}, step, side, legal:[uid], origin, mode, viewer, waiting}
  function draftHtml(d){
    const unitOf=id=>D.units.find(u=>u.id===id);
    const online=d.mode==="online";
    const who=side=>online?(side===d.viewer?"Vous":"Votre adversaire"):d.mode==="ai"&&side==="zeon"?"L’IA":side==="fed"?"Joueur 1":"Joueur 2";
    const short=side=>online?(side===d.viewer?"VOUS":"ADV."):d.mode==="ai"&&side==="zeon"?"IA":side==="fed"?"J1":"J2";
    const done=d.step>=DRAFT_ORDER.length,side=done?null:d.side;
    const myTurn=side&&(online?side===d.viewer:!(d.mode==="ai"&&side==="zeon"));
    const title=done?"Équipes complètes":d.waiting?"En attente de votre adversaire…":myTurn?(online?"À vous : choisissez une Unité":`${who(side)} : choisissez une Unité`):`${who(side)} choisit…`;
    const row=s=>`<div class="draft-side ${s}${side===s?" active":""}"><b>${who(s)} · équipe d’origine ${esc(factionLabel(d.origin[s]))}</b><div class="draft-picks">${[0,1,2].map(i=>{const u=unitOf(d.picks[s][i]);return u?`<span class="draft-pick"><img src="${assetPath(u.icon)}" alt=""><small>${esc(u.name)}</small></span>`:`<span class="draft-pick empty">?</span>`;}).join("")}</div></div>`;
    const order=DRAFT_ORDER.map((s,i)=>`<i class="${s}${i<d.step?" done":i===d.step?" now":""}">${short(s)}</i>`).join("");
    const cards=d.pool.map(item=>{
      const u=unitOf(item.id),by=d.takenBy[item.uid],can=myTurn&&!d.waiting&&d.legal.includes(item.uid);
      return `<button type="button" class="squad-unit draft-unit ${by?"taken":""}" data-draft-unit="${Number(item.uid)}" ${can?"":"disabled"}><img src="${assetPath(u.icon)}" alt=""><span><b>${esc(u.name)}</b><small title="HP : points de structure · PV : gagnés par l’adversaire s’il la détruit · TL : case de Chronologie où elle entre en jeu">HP ${u.hp} · PV ${u.vp} · TL ${u.tl} · ${esc(factionLabel(d.origin[item.from]))}</small>${by?`<em>Prise par ${online?(by===d.viewer?"vous":"votre adversaire"):who(by)}</em>`:""}</span></button>`;
    }).join("");
    const waitNote=d.waiting?`<p class="net-error">Code de la partie : <b>${esc(net.code||"…")}</b> — le draft commence dès que votre adversaire a rejoint.${net.role==="host"?` <button type="button" class="action-btn net-invite" data-draft-invite>Inviter (QR code)</button>`:""}</p>`:"";
    return `<span class="eyebrow">DRAFT D’UNITÉS // CHOIX ${Math.min(d.step+1,6)} / 6</span><h2>${title}</h2>${waitNote}
      <p class="squad-hint">Les Unités des deux équipes sont mises en commun. Ordre de pioche : <span class="draft-order">${order}</span> — 3 Unités chacun. Touchez une Unité pour voir sa carte, puis prenez-la.</p>
      <div class="draft-sides">${row("fed")}${row("zeon")}</div>
      <div class="squad-scroll"><div class="squad-grid">${cards}</div></div>
      ${d.viewer==="zeon"&&online||done?"":`<div class="extras-actions"><button class="action-btn" data-draft-cancel>Retour au choix des équipes</button></div>`}`;
  }
  function showDraftOverlay(d,onTake,onCancel){
    const scroll=$("#extras-overlay .squad-scroll")?.scrollTop||0;
    const overlay=openExtras(draftHtml(d),"Draft d’Unités");
    overlay.dataset.locked="1";
    overlay.querySelector(".extras-card").classList.add("squad-card","draft-card");
    const next=overlay.querySelector(".squad-scroll");if(next&&scroll)next.scrollTop=scroll;
    overlay.querySelectorAll("[data-draft-unit]").forEach(button=>{
      const item=d.pool[Number(button.dataset.draftUnit)];
      button.addEventListener("click",()=>showUnitPreview(D.units.find(u=>u.id===item.id),()=>onTake(item.uid)));
    });
    overlay.querySelector("[data-draft-cancel]")?.addEventListener("click",()=>onCancel?.());
  }
  // Draft en cours chez l'hôte en ligne : reçoit les choix de l'invité et lui renvoie l'état.
  // ---------------------------------------------------------------------------
  // Tournoi « Challenger Cup » (guide officiel du jeu organisé v1.0.1, § 6.7.4) : chaque joueur compose un
  // réservoir de 4 Unités et 12 cartes Tactique ; avant la partie, il en choisit en secret 3 Unités et 9 cartes
  // légales pour ces 3 Unités, en voyant le réservoir adverse ; les deux choix sont révélés ensemble.
  // ---------------------------------------------------------------------------
  let netCc=null;
  // --- 5 contre 5 : choix du vaisseau (livret p.42 : « le vaisseau de son choix ») et, pour Operation Star One,
  // des 6 cartes qui complètent les 3 cartes imposées par le scénario (règles normales de construction).
  let matchCarriers=null,matchScenarioDecks=null;
  function openFivePrep(mode,factions,onDone,onBack){
    const carriers={},decks={};
    const ships=D.units.filter(u=>u.carrier);
    const forced=D.map.scenarioTactics||null;
    const sides=["fed","zeon"];
    const step=index=>{
      const side=sides[index];if(!side){onDone({carriers,decks:forced?decks:null});return;}
      const squad=squadUnitIds(factions[side]),defaultShip=E.matchSidePalette(factions,side)==="blue"?"white-base":"musai";
      const rank={signature:0,trait:1,none:2},legal=forced?D.tactics.filter(c=>E.tacticAllowedForSquad(c,squad)&&!forced[side].includes(c.id)).sort((a,b)=>rank[E.tacticRequirement(a).type]-rank[E.tacticRequirement(b).type]).map(c=>c.id):[];
      let ship=defaultShip,chosen=forced?(D.tacticDecks[factions[side]]||[]).filter(id=>legal.includes(id)).slice(0,6):[];
      for(const id of legal)if(chosen.length<6&&!chosen.includes(id))chosen.push(id);
      if(mode==="ai"&&side==="zeon"){carriers[side]=ship;if(forced)decks[side]=chosen;step(index+1);return;}
      const who=side==="fed"?(mode==="online"?"JOUEUR 1 (HÔTE)":"JOUEUR 1"):(mode==="online"?"JOUEUR 2 (INVITÉ)":"JOUEUR 2");
      const render=()=>{
        const shipButtons=ships.map(u=>`<button type="button" class="squad-unit ${ship===u.id?"selected":""}" data-prep-ship="${u.id}" aria-pressed="${ship===u.id}"><img src="${assetPath(u.icon)}" alt=""><span><b>${esc(u.name)}</b><small>HP ${u.hp} · PV ${u.vp} · ${esc(u.command?.name||"")}</small></span></button>`).join("");
        const cardButtons=forced?legal.map(id=>{const c=D.tactics.find(t=>t.id===id),on=chosen.includes(id);return `<button type="button" class="deck-card ${on?"selected":""}" data-prep-card="${id}" aria-pressed="${on}" title="${esc(c.text||"")}"><b>${esc(c.name)}</b><small>${({COMMAND:"Commandement",ATTACK:"Attaque",RESPONSE:"Réaction"})[c.timing]||""}</small></button>`;}).join(""):"";
        const ok=!forced||chosen.length===6;
        const overlay=openExtras(`<span class="eyebrow">5 CONTRE 5 // PRÉPARATION · ${who}</span><h2>${esc(teamName(side))}</h2><div class="squad-scroll"><h3>Vaisseau</h3><div class="squad-grid">${shipButtons}</div>${forced?`<h3>Paquet Operation Star One</h3><p class="squad-hint">Imposées par le scénario : ${forced[side].map(id=>esc(D.tactics.find(t=>t.id===id)?.name||id)).join(", ")}. Choisissez les 6 autres cartes (${chosen.length}/6).</p><div class="deck-grid">${cardButtons}</div>`:""}</div><div class="extras-actions"><button class="action-btn" data-prep-back>‹ Retour</button><button class="primary-btn" data-prep-ok ${ok?"":"disabled"}>${index===0?"Suivant":"Lancer la partie"}</button></div>`,"Préparation 5 contre 5");
        overlay.dataset.locked="1";overlay.querySelector(".extras-card").classList.add("squad-card");
        overlay.querySelectorAll("[data-prep-ship]").forEach(b=>b.addEventListener("click",()=>{ship=b.dataset.prepShip;render();}));
        overlay.querySelectorAll("[data-prep-card]").forEach(b=>b.addEventListener("click",()=>{const id=b.dataset.prepCard;if(chosen.includes(id))chosen=chosen.filter(x=>x!==id);else if(chosen.length<6)chosen.push(id);render();}));
        overlay.querySelector("[data-prep-back]").addEventListener("click",()=>{closeExtras();if(index===0)onBack();else step(index-1);});
        overlay.querySelector("[data-prep-ok]").addEventListener("click",()=>{if(!ok)return;SFX.menuConfirm?.();carriers[side]=ship;if(forced)decks[side]=[...chosen];closeExtras();step(index+1);});
      };
      render();
    };
    step(0);
  }
  const CC_UNITS=4,CC_CARDS=12;
  const ccUnit=id=>D.units.find(u=>u.id===id);
  const ccCard=id=>D.tactics.find(c=>c.id===id);
  // Cartes du réservoir légales pour un trio donné.
  function ccLegalCards(pool,trio){return pool.deck.filter(id=>{const c=ccCard(id);return c&&E.tacticAllowedForSquad(c,trio);});}
  // Choix valide : 3 Unités prises dans le réservoir (exemplaires compris) et 9 cartes du réservoir, légales pour elles.
  function ccValidPick(pool,units,deck){
    if(!Array.isArray(units)||!Array.isArray(deck)||units.length!==3||deck.length!==9||new Set(deck).size!==9)return false;
    const left=[...pool.units];for(const id of units){const i=left.indexOf(id);if(i<0)return false;left.splice(i,1);}
    if(E.validateSquad(units,3))return false;
    const legal=ccLegalCards(pool,units);return deck.every(id=>legal.includes(id));
  }
  // IA : le trio le plus fort qui garde au moins 9 cartes légales ; Signatures d'abord.
  function ccAiPick(pool){
    let best=null;
    for(let a=0;a<pool.units.length;a++)for(let b=a+1;b<pool.units.length;b++)for(let c=b+1;c<pool.units.length;c++){
      const trio=[pool.units[a],pool.units[b],pool.units[c]];if(E.validateSquad(trio,3))continue;
      const legal=ccLegalCards(pool,trio);if(legal.length<9)continue;
      const value=trio.reduce((sum,id)=>sum+draftValue(ccUnit(id)),0)+legal.length;
      if(!best||value>best.value)best={value,units:trio,deck:legal.sort((x,y)=>Number(E.tacticRequirement(ccCard(y)).type==="signature")-Number(E.tacticRequirement(ccCard(x)).type==="signature")).slice(0,9)};
    }
    return best?{units:best.units,deck:best.deck}:null;
  }
  function ccPoolHtml(pool,title){
    return `<div class="cc-pool"><h3>${esc(title)}</h3><div class="cc-pool-units">${pool.units.map(id=>{const u=ccUnit(id);return `<span title="${esc(u?.name||id)}"><img src="${assetPath(u?.icon||"")}" alt="">${esc(u?.name||id)}</span>`;}).join("")}</div><p class="cc-pool-cards">${pool.deck.map(id=>esc(ccCard(id)?.name||id)).join(" · ")}</p></div>`;
  }
  // Écran de sélection secrète pour un camp. onConfirm({units, deck}).
  function ccSelectOverlay(sideLabel,own,opponent,onConfirm,onBack=null){
    const chosenUnits=[];let chosenCards=[];
    const render=()=>{
      const trio=chosenUnits.map(i=>own.units[i]);
      const legal=trio.length===3?ccLegalCards(own,trio):[];
      chosenCards=chosenCards.filter(id=>legal.includes(id));
      const ok=trio.length===3&&ccValidPick(own,trio,chosenCards);
      const units=own.units.map((id,i)=>{const u=ccUnit(id),on=chosenUnits.includes(i);return `<button type="button" class="squad-unit ${on?"selected":""}" data-cc-unit="${i}" aria-pressed="${on}"><img src="${assetPath(u.icon)}" alt=""><span><b>${esc(u.name)}</b><small>HP ${u.hp} · PV ${u.vp} · TL ${u.tl}</small></span></button>`;}).join("");
      const cards=own.deck.map(id=>{const c=ccCard(id),allowed=trio.length<3||legal.includes(id),on=chosenCards.includes(id);return `<button type="button" class="deck-card ${on?"selected":""}" data-cc-card="${esc(id)}" ${allowed&&trio.length===3?"":"disabled"} aria-pressed="${on}" title="${esc(c?.text||"")}"><b>${esc(c?.name||id)}</b><small>${allowed?({COMMAND:"Commandement",ATTACK:"Attaque",RESPONSE:"Réaction"})[c?.timing]||"":"Non légale pour ce trio"}</small></button>`;}).join("");
      const hint=trio.length<3?"Choisissez d’abord 3 de vos 4 Unités.":legal.length<9?`Seulement ${legal.length} cartes de votre réservoir sont légales pour ce trio : il en faut 9. Changez d’Unités.`:`Choisissez 9 cartes parmi les ${legal.length} légales pour ce trio (${chosenCards.length}/9).`;
      const overlay=openExtras(`<span class="eyebrow">CHALLENGER CUP // SÉLECTION SECRÈTE · ${esc(sideLabel)}</span><h2>3 Unités et 9 cartes</h2>${ccPoolHtml(opponent,"Réservoir adverse (information publique)")}<div class="squad-scroll"><h3>Vos Unités (${chosenUnits.length}/3)</h3><div class="squad-grid">${units}</div><h3>Vos cartes</h3><p class="squad-hint">${esc(hint)}</p><div class="deck-grid">${cards}</div></div><div class="extras-actions">${onBack?`<button class="action-btn" data-cc-back>‹ Retour</button>`:""}<button class="action-btn" data-cc-auto>Choix conseillé</button><button class="primary-btn" data-cc-confirm ${ok?"":"disabled"}>Valider en secret</button></div>`,"Challenger Cup — sélection");
      overlay.dataset.locked="1";overlay.querySelector(".extras-card").classList.add("squad-card");
      overlay.querySelectorAll("[data-cc-unit]").forEach(b=>b.addEventListener("click",()=>{const i=Number(b.dataset.ccUnit),k=chosenUnits.indexOf(i);if(k>=0)chosenUnits.splice(k,1);else if(chosenUnits.length<3)chosenUnits.push(i);
        const t=chosenUnits.map(j=>own.units[j]);if(t.length===3&&!chosenCards.length)chosenCards=ccLegalCards(own,t).slice(0,9);render();}));
      overlay.querySelectorAll("[data-cc-card]").forEach(b=>b.addEventListener("click",()=>{const id=b.dataset.ccCard;if(chosenCards.includes(id))chosenCards=chosenCards.filter(x=>x!==id);else if(chosenCards.length<9)chosenCards.push(id);render();}));
      overlay.querySelector("[data-cc-auto]").addEventListener("click",()=>{const pick=ccAiPick(own);if(!pick)return;chosenUnits.length=0;const left=own.units.map((id,i)=>({id,i}));for(const id of pick.units){const k=left.findIndex(x=>x.id===id);chosenUnits.push(left[k].i);left.splice(k,1);}chosenCards=[...pick.deck];render();});
      overlay.querySelector("[data-cc-back]")?.addEventListener("click",()=>{closeExtras();onBack();});
      overlay.querySelector("[data-cc-confirm]").addEventListener("click",()=>{if(!ok)return;SFX.menuConfirm?.();closeExtras();onConfirm({units:trio,deck:[...chosenCards]});});
    };
    render();
  }
  function ccRevealOverlay(picks,names,onGo){
    const side=(team,label)=>`<div class="cc-pool"><h3>${esc(label)}</h3><div class="cc-pool-units">${picks[team].units.map(id=>{const u=ccUnit(id);return `<span><img src="${assetPath(u.icon)}" alt="">${esc(u.name)}</span>`;}).join("")}</div><p class="cc-pool-cards">${picks[team].deck.map(id=>esc(ccCard(id)?.name||id)).join(" · ")}</p></div>`;
    const overlay=openExtras(`<span class="eyebrow">CHALLENGER CUP // RÉVÉLATION</span><h2>Les équipes de la partie</h2>${side("fed",names.fed)}${side("zeon",names.zeon)}<div class="extras-actions"><button class="primary-btn" data-cc-go>Lancer la partie</button></div>`,"Challenger Cup — révélation");
    overlay.dataset.locked="1";overlay.querySelector(".extras-card").classList.add("squad-card");
    overlay.querySelector("[data-cc-go]").addEventListener("click",()=>{closeExtras();onGo();});
  }
  // Déroulé complet : réservoir J1, réservoir J2 (ou de l'IA), sélections secrètes, révélation, lancement.
  function openChallengerCup(mode,onDone,onCancel){
    const label="CHALLENGER CUP · RÉSERVOIR 4 UNITÉS / 12 CARTES";
    const names={fed:mode==="online"?"Joueur 1 (hôte)":"Joueur 1",zeon:mode==="ai"?"IA":mode==="online"?"Joueur 2 (invité)":"Joueur 2"};
    const finish=picks=>{
      const factions={fed:E.registerCustomSquad("fed",picks.fed.units,picks.fed.deck,"cc"),zeon:E.registerCustomSquad("zeon",picks.zeon.units,picks.zeon.deck,"cc")};
      if(mode==="online")netRelay({kind:"cc-done"});netCc=null;
      ccRevealOverlay(picks,names,()=>onDone(factions));
    };
    openSquadBuilder("fed",[],false,poolA=>{
      const taken=poolA.units.filter(id=>!E.mirrorSafeUnit(id));
      openSquadBuilder("zeon",taken,mode==="ai",poolB=>{
        const pools={fed:poolA,zeon:poolB},picks={};
        if(mode==="ai"){
          ccSelectOverlay(names.fed,poolA,poolB,pick=>{picks.fed=pick;picks.zeon=ccAiPick(poolB)||{units:poolB.units.slice(0,3),deck:poolB.deck.slice(0,9)};finish(picks);});
          return;
        }
        if(mode==="online"){
          const sendSelect=()=>{if(net.peer&&!picks.zeon)netRelay({kind:"cc-select",own:poolB,opponent:poolA});};
          const maybeFinish=()=>{if(picks.fed&&picks.zeon)finish(picks);else if(picks.fed){const o=openExtras(`<span class="eyebrow">CHALLENGER CUP</span><h2>Sélection validée</h2><p class="squad-hint">${net.peer?"En attente de la sélection secrète de votre adversaire…":`En attente de votre adversaire (code ${esc(net.code||"…")})…`}</p>`,"Challenger Cup");o.dataset.locked="1";}};
          netCc={refresh:()=>{sendSelect();if(picks.fed&&!picks.zeon)maybeFinish();},guestPick:data=>{if(picks.zeon||!ccValidPick(poolB,data?.units,data?.deck))return;picks.zeon={units:[...data.units],deck:[...data.deck]};maybeFinish();}};
          sendSelect();
          ccSelectOverlay(names.fed,poolA,poolB,pick=>{picks.fed=pick;maybeFinish();});
          return;
        }
        // Même écran : chaque joueur choisit à son tour, sans voir le choix de l'autre.
        ccSelectOverlay(names.fed,poolA,poolB,pick=>{
          picks.fed=pick;
          const o=openExtras(`<span class="eyebrow">CHALLENGER CUP</span><h2>Passez l’appareil au Joueur 2</h2><p class="squad-hint">Le Joueur 1 a validé sa sélection en secret.</p><div class="extras-actions"><button class="primary-btn" data-cc-ready>Prêt</button></div>`,"Challenger Cup");
          o.dataset.locked="1";o.querySelector("[data-cc-ready]").addEventListener("click",()=>ccSelectOverlay(names.zeon,poolB,poolA,pick2=>{picks.zeon=pick2;finish(picks);}));
        });
      },CC_UNITS,{deckSize:CC_CARDS,returnPool:true,label:`${label} · ${names.zeon.toUpperCase()}`,onCancel});
    },CC_UNITS,{deckSize:CC_CARDS,returnPool:true,label:`${label} · ${names.fed.toUpperCase()}`,onCancel});
  }
  // Invité en ligne : sélection secrète dans son propre réservoir, envoyée à l'hôte.
  function netGuestCc(data){
    if(data.kind==="cc-select"){
      const own={units:(data.own?.units||[]).map(String),deck:(data.own?.deck||[]).map(String)},opp={units:(data.opponent?.units||[]).map(String),deck:(data.opponent?.deck||[]).map(String)};
      if(!own.units.every(ccUnit)||!own.deck.every(ccCard)||!opp.units.every(ccUnit)||!opp.deck.every(ccCard))return;
      ccSelectOverlay("JOUEUR 2 (VOUS)",own,opp,pick=>{netRelay({kind:"cc-pick",units:pick.units,deck:pick.deck});const o=openExtras(`<span class="eyebrow">CHALLENGER CUP</span><h2>Sélection envoyée</h2><p class="squad-hint">En attente de l’hôte…</p>`,"Challenger Cup");o.dataset.locked="1";});
      return;
    }
    if(data.kind==="cc-done"){closeExtras();const board=$("#board");if(board&&!state)board.innerHTML=`<text x="390" y="320" text-anchor="middle" fill="#9fb4c5" font-size="18">Équipes révélées — la partie va commencer…</text>`;}
  }
  let netDraft=null;
  function openUnitDraft(mode,fedFaction,zeonFaction,onDone,onCancel){
    const pool=[...squadUnitIds(fedFaction).map(id=>({id,from:"fed"})),...squadUnitIds(zeonFaction).map(id=>({id,from:"zeon"}))].map((item,uid)=>({...item,uid}));
    const picks={fed:[],zeon:[]},takenBy={};
    const origin={fed:fedFaction,zeon:zeonFaction};
    const online=mode==="online";
    let step=0,aiTimer=null,closed=false;
    const isAi=side=>mode==="ai"&&side==="zeon";
    const legalFor=(side,item)=>!takenBy[item.uid]&&!(picks[side].includes(item.id)&&!E.massProducedUnit(item.id));
    // Si le camp prévu ne peut rien prendre (doublon interdit), l'autre camp pioche à sa place.
    const currentSide=()=>{const planned=DRAFT_ORDER[step];if(pool.some(item=>legalFor(planned,item)))return planned;const other=planned==="fed"?"zeon":"fed";return picks[other].length<3?other:planned;};
    const snapshot=viewer=>{const side=step<DRAFT_ORDER.length?currentSide():null;return {pool,picks,takenBy,step,side,legal:side?pool.filter(item=>legalFor(side,item)).map(item=>item.uid):[],origin,mode,viewer,waiting:online&&!net.peer};};
    const broadcast=()=>{if(online&&net.peer)netRelay({kind:"draft",draft:snapshot("zeon")});};
    const stop=()=>{closed=true;clearTimeout(aiTimer);if(netDraft?.owner===api)netDraft=null;};
    const finish=()=>{
      if(closed)return;
      const decks={fed:draftDeck(picks.fed,origin.fed),zeon:draftDeck(picks.zeon,origin.zeon)};
      const factions={fed:E.registerCustomSquad("fed",picks.fed,decks.fed,"draft"),zeon:E.registerCustomSquad("zeon",picks.zeon,decks.zeon,"draft")};
      if(online)netRelay({kind:"draft-done",picks});
      stop();closeExtras();onDone(factions);
    };
    const pick=(side,uid)=>{
      const item=pool[uid];
      if(closed||online&&!net.peer||!item||step>=DRAFT_ORDER.length||currentSide()!==side||!legalFor(side,item))return;
      SFX.menuConfirm?.();takenBy[uid]=side;picks[side].push(item.id);step++;
      render();
      if(step>=DRAFT_ORDER.length)setTimeout(finish,isAi("zeon")?500:online?900:250);
    };
    const render=()=>{
      if(closed)return;
      clearTimeout(aiTimer);
      const d=snapshot(online?"fed":null);
      // Sur le même écran, le camp qui pioche est celui dont c'est le tour.
      if(!online)d.viewer=d.side;
      showDraftOverlay(d,uid=>pick(currentSide(),uid),()=>{if(online)netRelay({kind:"draft-cancel"});stop();closeExtras();onCancel();});
      broadcast();
      const side=d.side;
      if(side&&isAi(side)){
        const options=pool.filter(item=>legalFor(side,item)).sort((a,b)=>draftValue(D.units.find(u=>u.id===b.id))-draftValue(D.units.find(u=>u.id===a.id)));
        aiTimer=setTimeout(()=>pick(side,options[0]?.uid),700);
      }
    };
    const api={guestPick:uid=>pick("zeon",Number(uid)),refresh:render};
    if(online)netDraft={owner:api,...api};
    render();
  }
  // Invité en ligne : affiche le draft reçu de l'hôte et lui envoie ses choix.
  function netGuestDraft(data){
    if(data.kind==="draft"){showDraftOverlay(data.draft,uid=>netRelay({kind:"draft-pick",uid}),null);return;}
    if(data.kind==="draft-cancel"){closeExtras();return;}
    if(data.kind==="draft-done"){closeExtras();const board=$("#board");if(board&&!state)board.innerHTML=`<text x="390" y="320" text-anchor="middle" fill="#9fb4c5" font-size="18">Draft terminé — l’hôte choisit le terrain…</text>`;}
  }
  // L'hôte a quitté pendant le draft : l'invité peut attendre son retour (le draft revient tout seul) ou partir.
  function netGuestDraftHostLost(){
    const overlay=openExtras(`<span class="eyebrow">DRAFT D’UNITÉS</span><h2>Votre adversaire s’est déconnecté</h2><p class="squad-hint">Le draft reprendra ici dès qu’il revient. Vous pouvez aussi quitter la partie.</p><div class="extras-actions"><button class="action-btn" data-draft-quit>Quitter la partie</button></div>`,"Draft d’Unités");
    overlay.dataset.locked="1";overlay.querySelector(".extras-card").classList.add("draft-card");
    overlay.querySelector("[data-draft-quit]").addEventListener("click",()=>{netLeave();location.reload();});
  }
  // Carte d'une Unité en grand, avec « Prendre » pendant le draft.
  function showUnitPreview(unit,onTake=null){
    if(!unit)return;
    const layer=document.createElement("div");layer.className="draft-preview";layer.setAttribute("role","dialog");layer.setAttribute("aria-label",unit.name);
    layer.innerHTML=`<div class="draft-preview-card">${unit.card?`<img src="${assetPath(unit.card)}" alt="Carte ${esc(unit.name)}">`:`<h2>${esc(unit.name)}</h2>`}<div class="extras-actions"><button type="button" class="action-btn" data-preview-close>Retour</button>${onTake?`<button type="button" class="primary-btn" data-preview-take>Prendre ${esc(unit.name)}</button>`:""}</div></div>`;
    const close=()=>layer.remove();
    layer.addEventListener("click",event=>{if(event.target===layer)close();});
    layer.querySelector("[data-preview-close]").addEventListener("click",close);
    layer.querySelector("[data-preview-take]")?.addEventListener("click",()=>{close();onTake();});
    document.body.appendChild(layer);(layer.querySelector("[data-preview-take]")||layer.querySelector("button")).focus();
  }

  // Galerie : toutes les cartes Unité et Tactique, par équipe, avec agrandissement. Le ZIP de toutes les cartes
  // (ancien bouton de l'écran titre) reste disponible en bas de la galerie.
  const GALLERY_GROUP_LABELS={"st01-common":"Communes · Starter 01","dx01-common":"Communes · Deluxe Set 01"};
  let galleryState={tab:"units",group:"all",scroll:0};
  function galleryItems(tab){
    const list=(tab==="units"?D.units:D.tactics).filter(item=>typeof item.card==="string"&&item.card);
    const order=[...new Set([...(D.factionOrder||[]),...(D.builderOrder||[]),...list.map(item=>item.team)])];
    return list.slice().sort((a,b)=>order.indexOf(a.team)-order.indexOf(b.team));
  }
  function galleryGroupLabel(team){return GALLERY_GROUP_LABELS[team]||factionLabel(team);}
  function showCardGallery(tab=galleryState.tab,group=galleryState.group){
    galleryState={...galleryState,tab,group};
    const all=galleryItems(tab),groups=[...new Set(all.map(item=>item.team))];
    if(group!=="all"&&!groups.includes(group))group=galleryState.group="all";
    const shown=all.filter(item=>group==="all"||item.team===group);
    const count=t=>galleryItems(t).length;
    const sections=groups.filter(team=>group==="all"||team===group).map(team=>`<h3>${esc(galleryGroupLabel(team))}</h3><div class="gallery-grid ${tab}">${shown.filter(item=>item.team===team).map(item=>`<button type="button" class="gallery-card" data-gallery-card="${esc(item.id)}"><img src="${assetPath(item.card)}" alt="" loading="lazy"><span>${esc(item.name)}</span></button>`).join("")}</div>`).join("");
    const overlay=openExtras(`<button class="modal-close extras-close" data-extras-close aria-label="Fermer">×</button><span class="eyebrow">CARTES // ${tab==="units"?"UNITÉS":"TACTIQUES"}</span><h2>Toutes les cartes</h2>
      <div class="gallery-tools"><div class="gallery-tabs" role="group" aria-label="Type de cartes"><button type="button" class="action-btn ${tab==="units"?"selected":""}" data-gallery-tab="units" aria-pressed="${tab==="units"}">Unités (${count("units")})</button><button type="button" class="action-btn ${tab==="tactics"?"selected":""}" data-gallery-tab="tactics" aria-pressed="${tab==="tactics"}">Tactiques (${count("tactics")})</button></div>
      <label class="gallery-filter">Équipe <select data-gallery-group><option value="all">Toutes</option>${groups.map(team=>`<option value="${esc(team)}" ${team===group?"selected":""}>${esc(galleryGroupLabel(team))}</option>`).join("")}</select></label></div>
      <div class="gallery-scroll">${sections}</div>
      <div class="extras-actions"><button class="action-btn" data-gallery-zip>Télécharger toutes les cartes (ZIP)</button><button class="primary-btn" data-extras-close>Fermer</button></div>`,"Cartes");
    overlay.querySelector(".extras-card").classList.add("gallery-card-panel");
    const scroller=overlay.querySelector(".gallery-scroll");
    overlay.querySelectorAll("[data-extras-close]").forEach(button=>button.addEventListener("click",closeExtras));
    overlay.querySelectorAll("[data-gallery-tab]").forEach(button=>button.addEventListener("click",()=>{galleryState.scroll=0;showCardGallery(button.dataset.galleryTab,"all");}));
    overlay.querySelector("[data-gallery-group]").addEventListener("change",event=>{galleryState.scroll=0;showCardGallery(tab,event.target.value);});
    const zip=overlay.querySelector("[data-gallery-zip]");
    zip.addEventListener("click",()=>window.GACardDownload?.download(zip,null));
    overlay.querySelectorAll("[data-gallery-card]").forEach(button=>button.addEventListener("click",()=>{galleryState.scroll=scroller.scrollTop;showGalleryCard(shown,shown.findIndex(item=>item.id===button.dataset.galleryCard));}));
    if(galleryState.scroll)scroller.scrollTop=galleryState.scroll;
  }
  function showGalleryCard(list,index){
    const item=list[index];if(!item){showCardGallery();return;}
    const tactic=!!item.timing,timingLabel={COMMAND:"Commandement",ATTACK:"Attaque",RESPONSE:"Réaction"};
    const facts=tactic?`${timingLabel[item.timing]||item.timing} · ${esc(galleryGroupLabel(item.team))}`:`${esc(galleryGroupLabel(item.team))} · HP ${item.hp} · PV ${item.vp} · TL ${item.tl}`;
    const overlay=openExtras(`<button class="modal-close extras-close" data-extras-close aria-label="Fermer">×</button><span class="eyebrow">CARTES // ${index+1} / ${list.length}</span><h2>${esc(item.name)}</h2><p class="squad-hint">${facts}</p>
      <div class="gallery-viewer"><img src="${assetPath(item.card)}" alt="Carte ${esc(item.name)}"></div>
      <div class="extras-actions"><button class="action-btn" data-gallery-prev ${index===0?"disabled":""}>‹ Précédente</button><button class="action-btn" data-gallery-back>Retour à la galerie</button><button class="action-btn" data-gallery-next ${index===list.length-1?"disabled":""}>Suivante ›</button></div>`,"Carte");
    overlay.querySelector(".extras-card").classList.add("gallery-card-panel");
    overlay.querySelectorAll("[data-extras-close]").forEach(button=>button.addEventListener("click",closeExtras));
    overlay.querySelector("[data-gallery-prev]").addEventListener("click",()=>showGalleryCard(list,index-1));
    overlay.querySelector("[data-gallery-next]").addEventListener("click",()=>showGalleryCard(list,index+1));
    overlay.querySelector("[data-gallery-back]").addEventListener("click",()=>showCardGallery());
    overlay.onkeydown=event=>{if(event.key==="ArrowLeft"&&index>0)showGalleryCard(list,index-1);else if(event.key==="ArrowRight"&&index<list.length-1)showGalleryCard(list,index+1);};
  }

  // ---------------------------------------------------------------------------
  // Équipe libre : composition du trio et du paquet Tactique (livret p.39-40).
  // ---------------------------------------------------------------------------
  function squadUnitIds(faction){return D.customSquads?.[faction]||D.units.filter(unit=>unit.team===faction).map(unit=>unit.id);}
  // Équipes sauvegardées (5 au plus, dans ce navigateur) : nom, 3 Unités, paquet de 9 cartes. Un code de partage
  // (texte) permet de les échanger. Tout ce qui est relu est revalidé : Unités du jeu officiel, règles de
  // composition, paquet légal (sinon un paquet légal est proposé à la place).
  const SAVED_TEAMS_KEY="ga.teams.v1",SAVED_TEAMS_MAX=5;
  function cleanTeamName(name){return String(name||"").replace(/[\u0000-\u001f<>]/g,"").trim().slice(0,24)||"Mon équipe";}
  function sanitizeSavedTeam(raw,allowedUnits){
    if(!raw||typeof raw!=="object"||!Array.isArray(raw.units)||!Array.isArray(raw.deck))return null;
    const units=raw.units.map(String).slice(0,3);
    if(units.some(id=>!allowedUnits.has(id))||E.validateSquad(units,3))return null;
    let deck=[...new Set(raw.deck.map(String))].filter(id=>{const card=D.tactics.find(c=>c.id===id);return card&&E.tacticAllowedForSquad(card,units);});
    const fixed=deck.length!==9;if(fixed)deck=E.buildCustomDeck(units);
    return {name:cleanTeamName(raw.name),units,deck,fixed};
  }
  function loadSavedTeams(allowedUnits){const list=storeGet(SAVED_TEAMS_KEY,[]);return (Array.isArray(list)?list:[]).slice(0,SAVED_TEAMS_MAX).map(team=>sanitizeSavedTeam(team,allowedUnits)).filter(Boolean);}
  function storeSavedTeams(list){return storeSet(SAVED_TEAMS_KEY,list.slice(0,SAVED_TEAMS_MAX).map(({name,units,deck})=>({name,units,deck})));}
  function teamShareCode(team){try{return "GA1-"+btoa(unescape(encodeURIComponent(JSON.stringify({n:team.name,u:team.units,d:team.deck}))));}catch{return "";}}
  function parseTeamShareCode(code,allowedUnits){
    try{const raw=JSON.parse(decodeURIComponent(escape(atob(String(code).trim().replace(/^GA1-/,"")))));return sanitizeSavedTeam({name:raw.n,units:raw.u,deck:raw.d},allowedUnits);}catch{return null;}
  }
  function openSquadBuilder(side,taken,forAi,onDone,size=3,options={}){
    const picked=[];
    // options.deckSize : taille du paquet (12 pour un réservoir Challenger Cup) ; options.returnPool : rendre {units, deck}
    // sans enregistrer d'équipe ; options.onCancel : fermeture par la croix.
    const deckSize=options.deckSize||9;
    const done=(units,deck)=>{closeExtras();if(options.returnPool)onDone({units:[...units],deck:[...deck]});else onDone(E.registerCustomSquad(side,units,deck));};
    const bindClose=overlay=>{if(options.onCancel)overlay.querySelector("[data-extras-close]")?.addEventListener("click",()=>options.onCancel());};
    // options.pool : Unités autorisées (ex. les 5 Unités d'un camp du Deluxe Set 01) ; options.suggestion : trio proposé.
    const groups=options.pool?[{team:options.label||"",units:D.units.filter(unit=>options.pool.includes(unit.id)&&!unit.carrier)}]
      :(D.builderOrder||D.factionOrder).map(team=>({team,units:D.units.filter(unit=>unit.team===team&&!unit.carrier)})).filter(group=>group.units.length);
    const allowedUnits=new Set(groups.flatMap(group=>group.units.map(unit=>unit.id)));
    let editing=null,teamName="",notice="";
    const who=forAi?"de l’IA":side==="fed"?"du Joueur 1":"du Joueur 2";
    const requirementLabel=card=>{const req=E.tacticRequirement(card);return req.type==="signature"?"Signature":req.type==="trait"?`Trait · ${req.londoBell?"Londo Bell":factionLabel(req.team)}`:"Libre";};
    // Paquet : 9 cartes exactement, à choisir parmi toutes les cartes autorisées pour cette équipe (livret p.39-40).
    const showDeck=deck=>{
      const chosen=new Set(deck),timingLabel={COMMAND:"Commandement",ATTACK:"Attaque",RESPONSE:"Réaction"};
      const legal=D.tactics.filter(card=>E.tacticAllowedForSquad(card,picked));
      const groups=[["signature","Signatures de vos Unités"],["trait","Cartes à trait"],["none","Sans condition"]];
      const body=groups.map(([type,title])=>{
        const cards=legal.filter(card=>E.tacticRequirement(card).type===type);if(!cards.length)return "";
        return `<h3>${title}</h3><div class="deck-grid">${cards.map(card=>`<button type="button" class="deck-card ${chosen.has(card.id)?"selected":""}" data-deck-card="${card.id}" aria-pressed="${chosen.has(card.id)}" title="${esc(card.text)}"><b>${esc(card.name)}</b><small>${timingLabel[card.timing]||card.timing}${type==="trait"?` · ${esc(requirementLabel(card).replace("Trait · ",""))}`:""}</small><em>${esc(card.text)}</em></button>`).join("")}</div>`;
      }).join("");
      const overlay=openExtras(`<button class="modal-close extras-close" data-extras-close aria-label="Fermer">×</button><span class="eyebrow">${options.label?esc(options.label):"ÉQUIPE LIBRE"} // PAQUET TACTIQUE ${who.toUpperCase()}</span><h2>${picked.map(id=>esc(D.units.find(u=>u.id===id).name)).join(" · ")}</h2><p class="squad-hint">Choisissez exactement ${deckSize} cartes. Un paquet légal est déjà proposé : cliquez sur une carte pour la retirer ou l’ajouter.</p><div class="squad-scroll">${body}</div>${size===3?`<div class="saved-team-save"><label>Nom <input type="text" maxlength="24" data-team-name value="${esc(teamName)}" placeholder="Mon équipe"></label><button class="action-btn" data-team-save ${chosen.size===9?"":"disabled"}>${editing!=null?"Mettre à jour l’équipe":"Enregistrer l’équipe"}</button><small class="saved-team-note" role="status">${esc(notice)}</small></div>`:""}<div class="extras-actions"><button class="action-btn" data-squad-back>‹ Changer d’Unités</button><button class="action-btn" data-squad-redraw>Autre tirage</button><button class="primary-btn" data-squad-confirm ${chosen.size===deckSize?"":"disabled"}>Confirmer (${chosen.size}/${deckSize})</button></div>`,"Paquet Tactique");
      notice="";
      overlay.querySelector("[data-team-name]")?.addEventListener("input",event=>{teamName=event.target.value;});
      overlay.querySelector("[data-team-save]")?.addEventListener("click",()=>{
        if(chosen.size!==9)return;
        const list=loadSavedTeams(allowedUnits),team={name:cleanTeamName(teamName),units:[...picked],deck:[...chosen]};
        if(editing!=null&&list[editing])list[editing]=team;
        else if(list.length>=SAVED_TEAMS_MAX){notice=`${SAVED_TEAMS_MAX} équipes au maximum : supprimez-en une depuis « Mes équipes ».`;showDeck([...chosen]);return;}
        else{list.push(team);editing=list.length-1;}
        teamName=team.name;notice=storeSavedTeams(list)?`« ${team.name} » est enregistrée dans ce navigateur.`:"Impossible d’enregistrer (stockage du navigateur indisponible).";
        SFX.menuConfirm?.();showDeck([...chosen]);
      });
      overlay.querySelector(".extras-card").classList.add("squad-card");
      overlay.querySelectorAll("[data-deck-card]").forEach(button=>button.addEventListener("click",()=>{
        const id=button.dataset.deckCard;if(chosen.has(id))chosen.delete(id);else chosen.add(id);
        const scroll=overlay.querySelector(".squad-scroll")?.scrollTop||0;showDeck([...chosen]);const next=$("#extras-overlay .squad-scroll");if(next)next.scrollTop=scroll;
      }));
      overlay.querySelector("[data-squad-back]").addEventListener("click",showUnits);
      overlay.querySelector("[data-squad-redraw]").addEventListener("click",()=>showDeck(E.buildCustomDeck(picked,Math.random,deckSize)));
      overlay.querySelector("[data-squad-confirm]").addEventListener("click",()=>{if(chosen.size!==deckSize)return;done(picked,[...chosen]);});
      bindClose(overlay);
    };
    // « Mes équipes » : jouer, modifier, partager ou supprimer une équipe sauvegardée.
    const savedTeamsHtml=()=>{
      if(size!==3||options.pool)return "";
      const list=loadSavedTeams(allowedUnits);
      const rows=list.map((team,index)=>{
        const blocked=team.units.filter(id=>taken.includes(id));
        const icons=team.units.map(id=>{const u=D.units.find(x=>x.id===id);return `<img src="${assetPath(u.icon)}" alt="" title="${esc(u.name)}">`;}).join("");
        return `<div class="saved-team" data-saved-index="${index}"><span class="saved-team-icons">${icons}</span><span class="saved-team-text"><b>${esc(team.name)}</b><small>${blocked.length?`Indisponible : ${esc(blocked.map(id=>D.units.find(u=>u.id===id).name).join(", "))} déjà dans l’équipe adverse`:team.units.map(id=>esc(D.units.find(u=>u.id===id).name)).join(" · ")}${team.fixed?" · paquet refait (cartes plus autorisées)":""}</small></span><span class="saved-team-actions"><button type="button" class="primary-btn" data-saved-play ${blocked.length?"disabled":""}>Jouer</button><button type="button" class="action-btn" data-saved-edit>Modifier</button><button type="button" class="action-btn" data-saved-share title="Code à envoyer à un ami">Partager</button><button type="button" class="action-btn" data-saved-delete aria-label="Supprimer ${esc(team.name)}">✕</button></span></div>`;
      }).join("");
      return `<section class="saved-teams" aria-label="Mes équipes"><h3>Mes équipes <small>${list.length}/${SAVED_TEAMS_MAX}</small></h3>${rows||`<p class="saved-team-empty">Aucune équipe enregistrée. Composez-en une ci-dessous, puis « Enregistrer l’équipe » à l’étape du paquet.</p>`}<div class="saved-team-import"><input type="text" data-team-code placeholder="Code d’équipe (GA1-…)" aria-label="Code d’équipe à importer"><button type="button" class="action-btn" data-team-import>Importer</button></div><small class="saved-team-note" role="status">${esc(notice)}</small></section>`;
    };
    const bindSavedTeams=overlay=>{
      const list=loadSavedTeams(allowedUnits);
      overlay.querySelectorAll("[data-saved-index]").forEach(row=>{
        const index=Number(row.dataset.savedIndex),team=list[index];if(!team)return;
        row.querySelector("[data-saved-play]")?.addEventListener("click",()=>{if(team.units.some(id=>taken.includes(id)))return;SFX.menuConfirm?.();const faction=E.registerCustomSquad(side,team.units,team.deck);closeExtras();onDone(faction);});
        row.querySelector("[data-saved-edit]")?.addEventListener("click",()=>{picked.length=0;picked.push(...team.units.filter(id=>!taken.includes(id)));editing=index;teamName=team.name;if(picked.length===size)showDeck(team.deck);else showUnits();});
        row.querySelector("[data-saved-share]")?.addEventListener("click",async()=>{
          const code=teamShareCode(team);let copied=false;try{await navigator.clipboard.writeText(code);copied=true;}catch{}
          notice=copied?`Code de « ${team.name} » copié : envoyez-le, il s’importe ici.`:`Code de « ${team.name} » : ${code}`;rerenderUnits();
          if(!copied){const input=$("#extras-overlay [data-team-code]");if(input){input.value=code;input.select();}}
        });
        const del=row.querySelector("[data-saved-delete]");
        del?.addEventListener("click",()=>{
          if(del.dataset.armed!=="1"){del.dataset.armed="1";del.textContent="Supprimer ?";return;}
          list.splice(index,1);storeSavedTeams(list);if(editing===index)editing=null;else if(editing>index)editing--;notice=`« ${team.name} » supprimée.`;rerenderUnits();
        });
      });
      overlay.querySelector("[data-team-import]")?.addEventListener("click",()=>{
        const input=overlay.querySelector("[data-team-code]"),team=parseTeamShareCode(input?.value,allowedUnits);
        if(!team){notice="Code invalide.";rerenderUnits();return;}
        if(list.length>=SAVED_TEAMS_MAX){notice=`${SAVED_TEAMS_MAX} équipes au maximum : supprimez-en une d’abord.`;rerenderUnits();return;}
        list.push(team);storeSavedTeams(list);notice=`« ${team.name} » importée.`;SFX.menuConfirm?.();rerenderUnits();
      });
    };
    const rerenderUnits=()=>{const scroll=$("#extras-overlay .squad-scroll")?.scrollTop||0;showUnits();const next=$("#extras-overlay .squad-scroll");if(next)next.scrollTop=scroll;};
    const showUnits=()=>{
      const body=savedTeamsHtml()+groups.map(group=>`<h3>${esc(options.pool?group.team:factionLabel(group.team))}</h3><div class="squad-grid">${group.units.map(unit=>{
        const blocked=taken.includes(unit.id),count=picked.filter(id=>id===unit.id).length,on=count>0;
        return `<button type="button" class="squad-unit ${on?"selected":""}" data-squad-unit="${unit.id}" ${blocked?"disabled":""} aria-pressed="${on}"><img src="${assetPath(unit.icon)}" alt=""><span><b>${esc(unit.name)}${count>1?` ×${count}`:""}</b><small title="HP : points de structure · PV : gagnés par l’adversaire s’il la détruit · TL : case de Chronologie où elle entre en jeu">${blocked?"Déjà dans l’équipe adverse":`HP ${unit.hp} · PV ${unit.vp} · TL ${unit.tl}${unit.massProduced?" · Mass Produced":""}`}</small></span></button>`;}).join("")}</div>`).join("");
      const overlay=openExtras(`<button class="modal-close extras-close" data-extras-close aria-label="Fermer">×</button><span class="eyebrow">${options.label?esc(options.label):"ÉQUIPE LIBRE"} // UNITÉS ${who.toUpperCase()}</span><h2>Choisissez ${size} Unités</h2><p class="squad-hint">${options.pool?`Choisissez ${size} des ${options.pool.length} Unités de ce camp du coffret (le Deluxe Set est prévu pour le 5 contre 5) — sans doublon, sauf les Unités <b>Mass Produced</b>. Les cartes Tactique disponibles dépendront de votre équipe.`:`N’importe quelles Unités, sans doublon — sauf les Unités <b>Mass Produced</b>, que vous pouvez prendre en plusieurs exemplaires en cliquant plusieurs fois dessus. Les cartes Tactique disponibles dépendront de votre équipe.`}</p><div class="squad-scroll">${body}</div><div class="extras-actions">${options.suggestion?`<button class="action-btn" data-squad-suggest>${esc(options.suggestionLabel||"Trio conseillé")}</button>`:""}<button class="action-btn" data-squad-random>Aléatoire</button><button class="primary-btn" data-squad-next ${picked.length===size?"":"disabled"}>Valider (${picked.length}/${size})</button></div>`,"Composition de l’équipe");
      overlay.querySelector(".extras-card").classList.add("squad-card");
      notice="";bindSavedTeams(overlay);
      overlay.querySelectorAll("[data-squad-unit]").forEach(button=>button.addEventListener("click",()=>{
        const id=button.dataset.squadUnit,index=picked.indexOf(id);
        // Mass Produced : chaque clic ajoute un exemplaire tant qu'il reste de la place ; sinon, on retire tous les exemplaires.
        if(index>=0&&E.massProducedUnit(id)&&picked.length<size)picked.push(id);
        else if(index>=0){for(let i=picked.length-1;i>=0;i--)if(picked[i]===id)picked.splice(i,1);}
        else if(picked.length<size)picked.push(id);
        const scroll=overlay.querySelector(".squad-scroll")?.scrollTop||0;showUnits();const next=$("#extras-overlay .squad-scroll");if(next)next.scrollTop=scroll;
      }));
      overlay.querySelector("[data-squad-suggest]")?.addEventListener("click",()=>{
        const trio=(options.suggestion||[]).filter(id=>!taken.includes(id));
        picked.length=0;picked.push(...trio.slice(0,size));
        for(const id of groups.flatMap(group=>group.units.map(unit=>unit.id)))if(picked.length<size&&!picked.includes(id)&&!taken.includes(id))picked.push(id);
        showUnits();
      });
      overlay.querySelector("[data-squad-random]").addEventListener("click",()=>{
        const pool=groups.flatMap(group=>group.units.map(unit=>unit.id)).filter(id=>!taken.includes(id));picked.length=0;
        while(picked.length<size&&pool.length)picked.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
        showUnits();
      });
      overlay.querySelector("[data-squad-next]").addEventListener("click",()=>{if(!E.validateSquad(picked,size))showDeck(E.buildCustomDeck(picked,Math.random,deckSize));});
      bindClose(overlay);
    };
    showUnits();
  }

  // ---------------------------------------------------------------------------
  // Sauvegarde automatique : l'état est enregistré dans le navigateur au début de chaque Activation
  // (moment où aucune action n'est en cours). « Reprendre la partie » sur l'écran titre le recharge.
  // ---------------------------------------------------------------------------
  const SAVE_KEY="ga.save.v1";
  function saveGameSnapshot(first=false){
    if(!state||state.status!=="playing"||tutorial||matchMode==="online")return false;
    const custom={};for(const faction of Object.values(matchFactions))if(D.customSquads?.[faction])custom[faction]={units:D.customSquads[faction],deck:D.tacticDecks[faction]};
    try{
      localStorage.setItem(SAVE_KEY,JSON.stringify({version:1,savedAt:Date.now(),first:!!first,matchMode,matchAiMode,matchFactions,scenario:selectedScenarioId,custom,state},
        (key,value)=>value instanceof Set?{__set:[...value]}:value));
      return true;
    }catch{return false;}
  }
  function loadGameSnapshot(){
    try{
      const raw=localStorage.getItem(SAVE_KEY);if(!raw)return null;
      const save=JSON.parse(raw,(key,value)=>value&&typeof value==="object"&&Array.isArray(value.__set)?new Set(value.__set):value);
      if(save?.version!==1||!save.state?.units?.length||!ensureMap(save.scenario)||save.state.status!=="playing")return null;
      for(const faction of Object.values(save.matchFactions||{}))if(!D.teams[faction])return null;
      // Ancienne version : une Unité « en déploiement » est désormais sur le plateau, sur sa Base.
      for(const unit of save.state.units)if(unit.zone==="deploying"){unit.zone="board";unit.mustLeaveBase=true;}
      return save;
    }catch{return null;}
  }
  function clearGameSnapshot(){try{localStorage.removeItem(SAVE_KEY);}catch{}}
  function refreshResumeButton(){
    const button=$("#title-resume");if(!button)return;
    const save=loadGameSnapshot();button.hidden=!save;
    if(save){const date=new Date(save.savedAt).toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});button.title=`${D.maps[save.scenario].name} · Phase ${save.state.phase} · sauvegardée le ${date}`;}
  }

  function recordMatchResult(){
    if(tutorial)return;
    clearGameSnapshot();
    if(!state?.winner)return;
    const games=storeGet(STATS_KEY,[]);const list=Array.isArray(games)?games:[];
    // Camp « du joueur » pour les succès : le sien contre l'IA ou en ligne, le vainqueur sur un même écran.
    const side=matchMode==="ai"||matchMode==="online"?humanTeam:state.winner;
    const mine=state.units.filter(u=>u.team===side&&!u.reinforcement);
    const entry={date:Date.now(),mode:matchMode,aiMode:matchMode==="ai"?matchAiMode:null,scenario:selectedScenarioId,
      factions:{fed:factionForSide("fed"),zeon:factionForSide("zeon")},vp:{fed:state.vp.fed,zeon:state.vp.zeon},
      winner:state.winner,humanSide:matchMode==="ai"?humanTeam:null,daily:state.dailyChallenge||null,
      side,won:state.winner===side,unitsLost:mine.filter(u=>(u.timesDefeated||0)>0).length,
      bestKills:Math.max(0,...mine.map(u=>state.unitStats?.[u.id]?.kills||0)),
      rescued:state.rescuedGarrisons?.[side]||0,garrisonsDestroyed:state.destroyedGarrisons?.[side]||0};
    list.push(entry);
    storeSet(STATS_KEY,list.slice(-STATS_MAX));
    if(entry.daily)recordDailyResult(entry);
    lastUnlockedAchievements=unlockAchievements(list,entry);
  }

  // ---------------------------------------------------------------------------
  // Défi du jour : une carte aléatoire et deux équipes libres tirées au sort à partir de la date — les mêmes pour
  // tous ce jour-là —, contre l'IA Difficile. Le meilleur résultat du jour est gardé dans ce navigateur.
  // ---------------------------------------------------------------------------
  const DAILY_KEY="ga.daily.v1";
  function seededRandom(seed){let a=seed>>>0;return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};}
  function dailyChallenge(date=new Date()){
    const y=date.getFullYear(),m=date.getMonth()+1,d=date.getDate();
    const key=`${y}-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}`,seed=y*10000+m*100+d;
    const rng=seededRandom(seed);
    // Le dimanche : 5 contre 5 sur une carte aléatoire 5 contre 5, un camp du coffret Deluxe Set 01 contre l'autre
    // (camp du joueur tiré au sort), chacun avec son vaisseau.
    if(date.getDay()===0){
      const mine=rng()<0.5?"fed":"zeon",other=mine==="fed"?"zeon":"fed";
      const box=side=>D.units.filter(u=>u.team===`dx01-${side}`&&!u.carrier).map(u=>u.id);
      const player=box(mine),ai=box(other);
      let mapId=null;
      for(let k=0;k<20&&!mapId;k++){const id=`random5-${(seed*7+k*104729)%1000000}`;if(ensureMap(id))mapId=id;}
      return {key,seed,five:true,playerBox:mine,player,ai,playerDeck:E.buildCustomDeck(player,rng),aiDeck:E.buildCustomDeck(ai,rng),
        carriers:{fed:mine==="fed"?"white-base":"musai",zeon:mine==="fed"?"musai":"white-base"},mapId:mapId||"operation-ghost-colony"};
    }
    const pool=(D.builderOrder||[]).flatMap(team=>D.units.filter(u=>u.team===team&&!u.carrier).map(u=>u.id));
    const shuffled=pool.slice();for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
    const player=shuffled.slice(0,3);
    const ai=shuffled.slice(3).filter(id=>!player.includes(id)||E.mirrorSafeUnit(id)).slice(0,3);
    let mapId=null;
    for(let k=0;k<20&&!mapId;k++){const id=`random-${(seed*7+k*104729)%1000000}`;if(ensureMap(id))mapId=id;}
    return {key,seed,player,ai,playerDeck:E.buildCustomDeck(player,rng),aiDeck:E.buildCustomDeck(ai,rng),mapId:mapId||"sleeping-leviathan"};
  }
  function dailyRecord(key){const all=storeGet(DAILY_KEY,{});return (all&&typeof all==="object"?all:{})[key]||null;}
  function recordDailyResult(entry){
    const all=storeGet(DAILY_KEY,{});const book=all&&typeof all==="object"?all:{};
    const diff=entry.vp[entry.side]-entry.vp[entry.side==="fed"?"zeon":"fed"];
    const prev=book[entry.daily]||{attempts:0,best:null};
    const better=!prev.best||Number(entry.won)>Number(prev.best.won)||(Number(entry.won)===Number(prev.best.won)&&diff>prev.best.diff);
    book[entry.daily]={attempts:prev.attempts+1,best:better?{won:entry.won,diff,vp:[entry.vp[entry.side],entry.vp[entry.side==="fed"?"zeon":"fed"]]}:prev.best};
    storeSet(DAILY_KEY,book);
  }
  function dailySummaryText(key){
    const rec=dailyRecord(key);
    if(!rec)return "Pas encore tenté aujourd’hui";
    const b=rec.best;return `${rec.attempts} essai(s) · meilleur : ${b.won?"victoire":"défaite"} ${b.vp[0]}–${b.vp[1]}`;
  }

  // ---------------------------------------------------------------------------
  // Succès : objectifs à débloquer, gardés dans ce navigateur (affichés dans Statistiques et en fin de partie).
  // ---------------------------------------------------------------------------
  const ACHIEVEMENTS_KEY="ga.achievements.v1";
  let lastUnlockedAchievements=[];
  const OFFICIAL_PRESETS=["white-devil","rival","unicorn","witch"];
  const OFFICIAL_MAPS=["sleeping-leviathan","azure-fang","operation-lockdown","operation-gravedigger"];
  const myFaction=g=>g.factions?.[g.side];
  const ACHIEVEMENTS=[
    {id:"first-win",name:"Première victoire",text:"Gagner une partie",test:(gs)=>gs.some(g=>g.won)},
    {id:"beat-normal",name:"Bizutage réussi",text:"Battre l’IA Normale",test:(gs)=>gs.some(g=>g.won&&g.mode==="ai"&&g.aiMode==="normal")},
    {id:"beat-hard",name:"Ace pilot",text:"Battre l’IA Difficile",test:(gs)=>gs.some(g=>g.won&&g.mode==="ai"&&g.aiMode==="hard")},
    {id:"hard-5",name:"Newtype confirmé",text:"Battre 5 fois l’IA Difficile",test:(gs)=>gs.filter(g=>g.won&&g.mode==="ai"&&g.aiMode==="hard").length>=5},
    {id:"flawless",name:"Sans une égratignure",text:"Gagner contre l’IA sans perdre une seule Unité",test:(gs)=>gs.some(g=>g.won&&g.mode==="ai"&&g.unitsLost===0)},
    {id:"ace",name:"As de la bataille",text:"Détruire 3 Unités ennemies avec la même Unité dans une partie",test:(gs)=>gs.some(g=>(g.bestKills||0)>=3)},
    {id:"landslide",name:"Écrasement",text:"Gagner avec 30 PV d’écart ou plus",test:(gs)=>gs.some(g=>g.won&&g.vp&&g.vp[g.side]-g.vp[g.side==="fed"?"zeon":"fed"]>=30)},
    {id:"photo-finish",name:"Sur le fil",text:"Gagner avec 3 PV d’écart ou moins",test:(gs)=>gs.some(g=>g.won&&g.vp&&g.vp[g.side]-g.vp[g.side==="fed"?"zeon":"fed"]<=3)},
    {id:"all-maps",name:"Tour du front",text:"Gagner sur les 4 scénarios officiels",test:(gs)=>OFFICIAL_MAPS.every(id=>gs.some(g=>g.won&&g.scenario===id))},
    {id:"random-map",name:"Terrain inconnu",text:"Gagner sur une carte aléatoire",test:(gs)=>gs.some(g=>g.won&&/^random5?-/.test(g.scenario||""))},
    {id:"all-presets",name:"Toutes les couleurs",text:"Gagner avec chacune des équipes officielles toutes faites (White Devil, The Rival, Unicorn, The Witch from Mercury)",test:(gs)=>OFFICIAL_PRESETS.every(id=>gs.some(g=>g.won&&myFaction(g)===id))},
    {id:"free-squad",name:"Sur mesure",text:"Gagner avec une équipe libre",test:(gs)=>gs.some(g=>g.won&&/^custom-/.test(myFaction(g)||""))},
    {id:"draft",name:"Premier choix",text:"Gagner après un draft d’Unités",test:(gs)=>gs.some(g=>g.won&&/^draft-/.test(myFaction(g)||""))},
    {id:"daily",name:"Défi relevé",text:"Gagner un défi du jour",test:(gs)=>gs.some(g=>g.won&&g.daily)},
    {id:"daily-5",name:"Habitué du front",text:"Gagner 5 défis du jour différents",test:(gs)=>new Set(gs.filter(g=>g.won&&g.daily).map(g=>g.daily)).size>=5},
    {id:"rescuer",name:"Ange gardien",text:"Secourir 4 Garnisons dans une même partie",test:(gs)=>gs.some(g=>(g.rescued||0)>=4)},
    {id:"demolition",name:"Démolisseur",text:"Détruire 5 Garnisons ennemies dans une même partie",test:(gs)=>gs.some(g=>(g.garrisonsDestroyed||0)>=5)},
    {id:"online",name:"Connecté",text:"Terminer une partie en ligne",test:(gs)=>gs.some(g=>g.mode==="online")},
    {id:"duel",name:"Face à face",text:"Terminer une partie à deux sur le même écran",test:(gs)=>gs.some(g=>g.mode==="hotseat")},
    {id:"veteran",name:"Vétéran",text:"Terminer 25 parties",test:(gs)=>gs.length>=25},
  ];
  function unlockedAchievements(){const all=storeGet(ACHIEVEMENTS_KEY,{});return all&&typeof all==="object"?all:{};}
  function unlockAchievements(games,entry){
    const unlocked=unlockedAchievements(),fresh=[];
    // Parties enregistrées avant les succès : camp et victoire déduits (contre l'IA : le camp humain ; sinon le vainqueur).
    games=games.map(g=>g.side?g:{...g,side:g.humanSide||g.winner,won:g.mode==="ai"?g.winner===g.humanSide:true});
    for(const a of ACHIEVEMENTS){if(unlocked[a.id])continue;let ok=false;try{ok=a.test(games,entry);}catch{}if(ok){unlocked[a.id]=Date.now();fresh.push(a);}}
    if(fresh.length)storeSet(ACHIEVEMENTS_KEY,unlocked);
    return fresh;
  }
  function achievementsHtml(){
    const unlocked=unlockedAchievements(),count=ACHIEVEMENTS.filter(a=>unlocked[a.id]).length;
    return `<h3>Succès <small>${count}/${ACHIEVEMENTS.length}</small></h3><div class="achievement-grid">${ACHIEVEMENTS.map(a=>`<div class="achievement ${unlocked[a.id]?"unlocked":""}" title="${esc(a.text)}"><b>${unlocked[a.id]?"★":"☆"} ${esc(a.name)}</b><small>${esc(a.text)}</small></div>`).join("")}</div>`;
  }
  function showStats(){
    const games=(()=>{const g=storeGet(STATS_KEY,[]);return Array.isArray(g)?g:[];})();
    const pct=(w,n)=>n?`${Math.round(100*w/n)} %`:"—";
    let body;
    if(!games.length){
      body=`<p class="stats-empty">Aucune partie terminée pour l’instant. Les résultats s’enregistrent automatiquement dans ce navigateur à la fin de chaque partie.</p>${achievementsHtml()}`;
    }else{
      const ai=games.filter(g=>g.mode==="ai"),duo=games.filter(g=>g.mode!=="ai");
      const aiRow=level=>{const list=ai.filter(g=>g.aiMode===level),wins=list.filter(g=>g.winner===g.humanSide).length;return `<tr><td>IA ${level==="hard"?"Difficile":"Normale"}</td><td>${list.length}</td><td>${wins}</td><td>${list.length-wins}</td><td>${pct(wins,list.length)}</td></tr>`;};
      const teams={};
      for(const g of games)for(const side of ["fed","zeon"]){const id=g.factions?.[side];if(!id)continue;const t=teams[id]??={n:0,w:0};t.n++;if(g.winner===side)t.w++;}
      const teamRows=Object.entries(teams).sort((a,b)=>b[1].n-a[1].n).map(([id,t])=>`<tr><td>${esc(factionLabel(id))}</td><td>${t.n}</td><td>${t.w}</td><td>${pct(t.w,t.n)}</td></tr>`).join("");
      const maps={};for(const g of games)maps[g.scenario]=(maps[g.scenario]||0)+1;
      const mapList=Object.entries(maps).map(([id,n])=>`${esc(scenarioLabel(id))} : ${n}`).join(" · ");
      const recent=games.slice(-10).reverse().map(g=>{
        const date=new Date(g.date).toLocaleDateString("fr-FR",{day:"2-digit",month:"2-digit",year:"2-digit"});
        const who=g.mode==="ai"?(g.winner===g.humanSide?`<b class="good">Victoire</b>`:`<b class="bad">Défaite</b>`):`<b>${esc(factionLabel(g.factions?.[g.winner]))}</b>`;
        return `<tr><td>${date}</td><td>${esc(scenarioLabel(g.scenario))}</td><td>${esc(factionLabel(g.factions?.fed))} <small>${g.vp?.fed??"?"}</small> – <small>${g.vp?.zeon??"?"}</small> ${esc(factionLabel(g.factions?.zeon))}</td><td>${g.mode==="ai"?`IA ${g.aiMode==="hard"?"Diff.":"Norm."}`:"2 joueurs"}</td><td>${who}</td></tr>`;}).join("");
      body=`<div class="stats-summary"><div><b>${games.length}</b>parties</div><div><b>${ai.length}</b>contre l’IA</div><div><b>${duo.length}</b>à 2 joueurs</div></div>
        ${ai.length?`<h3>Contre l’IA</h3><table class="stats-table"><thead><tr><th></th><th>Parties</th><th>V</th><th>D</th><th>Victoires</th></tr></thead><tbody>${aiRow("normal")}${aiRow("hard")}</tbody></table>`:""}
        <h3>Par équipe</h3><table class="stats-table"><thead><tr><th>Équipe</th><th>Jouée</th><th>V</th><th>Victoires</th></tr></thead><tbody>${teamRows}</tbody></table>
        <p class="stats-maps">Scénarios : ${mapList}</p>
        <h3>Dernières parties</h3><div class="stats-scroll"><table class="stats-table stats-recent"><tbody>${recent}</tbody></table></div>
        ${(()=>{const book=storeGet(DAILY_KEY,{})||{},days=Object.keys(book);if(!days.length)return "";const wins=days.filter(k=>book[k].best?.won).length;return `<p class="stats-maps">Défis du jour : ${days.length} tenté(s), ${wins} réussi(s) · aujourd’hui : ${esc(dailySummaryText(dailyChallenge().key))}</p>`;})()}
        ${achievementsHtml()}`;
    }
    const overlay=openExtras(`<button class="modal-close extras-close" data-extras-close aria-label="Fermer">×</button><span class="eyebrow">ARCHIVES DE COMBAT</span><h2>Statistiques</h2>${body}<div class="extras-actions">${games.length?`<button class="action-btn" data-stats-reset>Réinitialiser</button>`:""}<button class="primary-btn" data-extras-close>Fermer</button></div>`,"Statistiques");
    overlay.querySelectorAll("[data-extras-close]").forEach(button=>button.addEventListener("click",closeExtras));
    overlay.querySelector("[data-stats-reset]")?.addEventListener("click",()=>{if(confirm("Effacer toutes les statistiques enregistrées dans ce navigateur ?")){storeSet(STATS_KEY,[]);showStats();}});
  }

  function showRules() {
    const overlay=openExtras(`<button class="modal-close extras-close" data-extras-close aria-label="Fermer">×</button><span class="eyebrow">DÉROULEMENT // V1</span><h2>Règles résumées</h2><div class="guide-body"><ul class="rules-list"><li>Chaque Unité commence en réserve ; quand la Chronologie l’atteint, elle se déploie sur la Base et doit avancer pour en sortir</li><li>Avancée : jusqu’à 3 cases, sans coût de Chronologie ; Sprint : jusqu’à 2 cases, coûte 2 de Chronologie — les deux versions de Char’s Zaku II et Red Gundam (Three Times Faster) font un Sprint d’1 case de plus</li><li>La Vitesse augmente la distance d’Avancée ; monter en hauteur coûte 1 de déplacement en plus par niveau, tandis que Hover ignore les effets de terrain</li><li>Cliquez sur le portrait de l’Unité active pour ouvrir les Commandements ; vous pouvez ensuite faire 1 Avancée et 1 Action principale</li><li>La Chronologie compte les cases 1–10 par Phase ; le coût de Chronologie d’une Action avance l’icône jusqu’à la case de sa prochaine Activation</li><li>White Devil et The Rival constituent leur Pioche séparément : 3 cartes de base + 6 cartes tirées d’une réserve commune de 12, puis les 9 cartes sont mélangées avant de piocher ; chaque camp commence avec 3 Tactiques ; E.F.S.F., ZEON, White Devil, The Rival, The Witch from Mercury et Unicorn Gundam utilisent une Pioche de 9 cartes et piochent 3 cartes de plus à chaque Phase, tandis que Secret et GQX utilisent un jeu fixe de 3 cartes toute la partie</li><li>Chaque joueur peut jouer au plus 1 Tactique par Activation ; une carte ATTAQUE consomme aussi l’Action principale</li><li>War Edge, God Drill, Twin Buster Rifle et Breast Fire sont des attaques de zone de type SP : un seul lancer, n’attaquent ni les alliés ni la Base, et utilisent une ligne de vue spéciale non bloquée par les Unités/Garnisons</li><li>d10 : 4–8 = Touche, 9–10 = Critique ; tirer depuis une hauteur donne Précision +1, tirer vers une hauteur donne -1</li><li>Azure Fang : une Unité qui commence son déplacement dans l’eau perd 1 case de déplacement ; un attaquant et une cible dans l’eau réduisent chacun la Précision de 1 (les deux dans l’eau = -2)</li><li>Chaque Bouclier actif bloque 1 Dégât puis est retourné jusqu’au début de l’Activation suivante ; la Force ajoute des dés, la Vitesse augmente la distance d’Avancée</li><li>Sleeping Leviathan : on conteste un Objectif en terminant une Activation dessus ou sur une case adjacente ; 1–2 = 5 PV, 3–4 = 8 PV. Azure Fang : on ramasse un drapeau en étant sur sa case sans contestation ; un drapeau max par Unité, 5 PV par drapeau ; Sprint, Poussée, Attraction et destruction font tomber le drapeau ; on peut lâcher un Objectif</li><li>Operation Lockdown : règles standard d’Objectifs ; Objectif 1 (centre-ville) = 8 PV, Objectifs 2–4 = 5 PV. Les cases marquées ✕ sont du terrain infranchissable : seule une Unité avec Hover peut les traverser, aucune ne peut s’y arrêter, et y être poussé est une collision (2 Dégâts). Elles ne bloquent pas la ligne de vue</li><li>Operation Gravedigger : Objectif 1 (centre) = 5 PV, Objectifs 2 et 3 = 8 PV. Minovsky Particles (cases turquoise) : Précision -2 pour toute attaque contre une cible non adjacente si l’attaquant ou la cible s’y trouve. Terminer un déplacement sur un point d’interaction (FC) donne 2 Fusion Charges, à poser sur des cases vides à Portée 3 depuis le menu de l’Unité ; une charge explose quand un ennemi termine un déplacement dessus ou à côté : 1 Dégât et Fracture à chaque ennemi sur la charge ou adjacent</li><li>Une Garnison a 1 HP ; les Objectifs sont décomptés à la fin de chaque Phase sans réinitialiser le contrôle ; détruire une Unité rapporte les PV indiqués sur sa carte, détruire/secourir une Garnison rapporte 2 PV</li></ul></div><div class="extras-actions"><button class="action-btn" data-rules-guide>Guide pas à pas</button><button class="primary-btn" data-extras-close>Fermer</button></div>`,"Règles résumées");
    overlay.querySelectorAll("[data-extras-close]").forEach(button=>button.addEventListener("click",closeExtras));
    overlay.querySelector("[data-rules-guide]")?.addEventListener("click",()=>showGuide(0));
  }


  function showResult() {
    const modal=ensureModal();const title=`VICTOIRE : ${teamName(state.winner)}`;
    modal.innerHTML=`<div class="modal-card"><span class="eyebrow">MISSION ACCOMPLIE</span><h2>${title}</h2><div class="result-grid"><div>${teamMeta("fed").short}<b>${state.vp.fed}</b>PV</div><div>${teamMeta("zeon").short}<b>${state.vp.zeon}</b>PV</div></div>${state.dailyChallenge?`<p class="result-daily">Défi du jour du ${esc(state.dailyChallenge.split("-").reverse().join("/"))} · ${esc(dailySummaryText(state.dailyChallenge))}</p>`:""}${lastUnlockedAchievements.length?`<div class="result-achievements"><b>Succès débloqué${lastUnlockedAchievements.length>1?"s":""} :</b> ${lastUnlockedAchievements.map(a=>`<span title="${esc(a.text)}">★ ${esc(a.name)}</span>`).join(" ")}</div>`:""}<div class="modal-actions">${matchMode!=="online"&&!tutorial?`<button class="action-btn" id="result-rematch">Revanche</button><button class="action-btn" id="result-rematch-swap" title="Mêmes équipes et même terrain, en échangeant les camps">Revanche, camps inversés</button>`:""}<button class="action-btn" id="result-report">Bilan de la partie</button><button class="action-btn" id="result-share">Image à partager</button><button class="action-btn" id="result-stats">Statistiques</button><button class="primary-btn" id="play-again">Retour à l’écran titre</button></div></div>`;modal.classList.add("show");lockResolutionModal(modal,"#play-again");modal.querySelector("#play-again").addEventListener("click",returnToTitle);modal.querySelector("#result-stats")?.addEventListener("click",showStats);modal.querySelector("#result-share")?.addEventListener("click",showShareImage);modal.querySelector("#result-report")?.addEventListener("click",showMatchReport);modal.querySelector("#result-rematch")?.addEventListener("click",()=>rematchLauncher?.(false));modal.querySelector("#result-rematch-swap")?.addEventListener("click",()=>rematchLauncher?.(true));
  }

  // ---------------------------------------------------------------------------
  // Bilan de fin de partie : courbe du score case par case, moments clés et chiffres de chaque Unité.
  // ---------------------------------------------------------------------------
  const tickLabel=t=>`P${t<=10?1:2}·${((t-1)%10)+1}`;
  function reportScoreChart(){
    const history=[{t:0,fed:0,zeon:0},...(Array.isArray(state.vpHistory)?state.vpHistory:[])];
    const last=history[history.length-1];if(last.fed!==state.vp.fed||last.zeon!==state.vp.zeon)history.push({t:Math.min(20,Math.max(last.t,state.currentTick||last.t)),fed:state.vp.fed,zeon:state.vp.zeon});
    const W=520,H=230,L=34,R=96,T=14,B=34,top=Math.max(10,Math.ceil(Math.max(...history.map(h=>Math.max(h.fed,h.zeon)))/5)*5);
    const x=t=>L+(W-L-R)*t/20,y=v=>T+(H-T-B)*(1-v/top),step=top>40?20:top>20?10:5;
    let grid="";for(let v=0;v<=top;v+=step)grid+=`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" class="report-grid"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end">${v}</text>`;
    const phase=`<line x1="${x(10)}" x2="${x(10)}" y1="${T}" y2="${H-B}" class="report-phase"/><text x="${x(5)}" y="${H-12}" text-anchor="middle">Phase 1</text><text x="${x(15)}" y="${H-12}" text-anchor="middle">Phase 2</text>`;
    // Lignes en escalier : le score ne change qu'au moment d'un événement, pas entre deux cases.
    const path=team=>history.map((h,i)=>i?`H${x(h.t).toFixed(1)}V${y(h[team]).toFixed(1)}`:`M${x(h.t).toFixed(1)},${y(h[team]).toFixed(1)}`).join("");
    const end=history[history.length-1];
    // Étiquettes de fin de ligne écartées si les deux scores sont proches.
    let yf=y(end.fed)+4,yz=y(end.zeon)+4;if(Math.abs(yf-yz)<14){const mid=(yf+yz)/2,up=end.fed>=end.zeon?-1:1;yf=mid+up*7;yz=mid-up*7;}
    const dots=history.slice(1).map(h=>`<rect x="${x(h.t)-5}" y="${T}" width="10" height="${H-T-B}" class="report-hit"><title>Case ${tickLabel(h.t)} — ${esc(teamMeta("fed").short)} ${h.fed} · ${esc(teamMeta("zeon").short)} ${h.zeon}</title></rect>`).join("");
    return `<svg class="report-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Score : ${esc(teamMeta("fed").short)} ${end.fed}, ${esc(teamMeta("zeon").short)} ${end.zeon}">${grid}${phase}
      <path d="${path("fed")}" stroke="${sideColor("fed")}" class="report-line"/><path d="${path("zeon")}" stroke="${sideColor("zeon")}" class="report-line"/>
      <text x="${x(end.t)+8}" y="${yf}" style="fill:${sideColor("fed")}" class="report-end">${esc(teamMeta("fed").short)} ${end.fed}</text>
      <text x="${x(end.t)+8}" y="${yz}" style="fill:${sideColor("zeon")}" class="report-end">${esc(teamMeta("zeon").short)} ${end.zeon}</text>${dots}</svg>`;
  }
  // Case à partir de laquelle le vainqueur ne perd plus la tête (null s'il ne l'a eue qu'au décompte final).
  function reportDecisiveTick(){
    const history=Array.isArray(state.vpHistory)?state.vpHistory:[];const w=state.winner,o=w==="fed"?"zeon":"fed";
    let since=null;for(const h of history){if(h[w]>h[o]){if(since===null)since=h.t;}else since=null;}
    return since;
  }
  function reportMoments(){
    const events=Array.isArray(state.matchEvents)?state.matchEvents:[];
    const short=team=>esc(teamMeta(team).short);
    const rows=[];
    // Décompte des Objectifs, Garnisons détruites et secourues : regroupés par camp et par Phase, sinon les
    // Garnisons du début de partie noient les vrais tournants.
    const groups={};
    for(const e of events.filter(e=>["score","garrison","rescue"].includes(e.kind))){
      const k=`${e.kind}-${e.t<=10?1:2}-${e.team}`;const g=(groups[k]||={kind:e.kind,t:e.t,team:e.team,vp:0,n:0});g.vp+=e.vp||0;g.n++;g.t=Math.max(g.t,e.t);
    }
    for(const g of Object.values(groups)){
      const pv=`<b>+${g.vp} PV</b> pour ${short(g.team)}`;
      if(g.kind==="score")rows.push({t:g.t,team:g.team,order:2,text:`Décompte des Objectifs (${g.n}) : ${pv}`});
      else if(g.kind==="garrison")rows.push({t:g.t,team:g.team,order:1,weight:2,text:`${g.n>1?`${g.n} Garnisons ennemies détruites`:"Garnison ennemie détruite"} en Phase ${g.t<=10?1:2} : ${pv}`});
      else rows.push({t:g.t,team:g.team,order:1,weight:2,text:`${g.n>1?`${g.n} Garnisons secourues`:"Garnison secourue"} en Phase ${g.t<=10?1:2} : ${pv}`});
    }
    for(const e of events){
      const who=esc(e.unit||"");
      if(e.kind==="kill")rows.push({t:e.t,team:e.team,order:1,weight:3,text:`${who} est détruit : <b>+${e.vp||0} PV</b> pour ${short(e.team)}`});
      else if(e.kind==="capture")rows.push({t:e.t,team:e.team,order:1,weight:1,text:`${who} prend l’Objectif ${esc(String(e.objective??""))}`});
      else if(e.kind==="neutralize")rows.push({t:e.t,team:e.team,order:1,weight:0,text:`${who} neutralise l’Objectif ${esc(String(e.objective??""))}`});
    }
    // Trop de lignes : on retire d'abord les neutralisations, puis les prises d'Objectif.
    for(const w of [0,1]){if(rows.length<=14)break;for(let i=rows.length-1;i>=0;i--)if(rows[i].weight===w)rows.splice(i,1);}
    rows.sort((a,b)=>a.t-b.t||a.order-b.order);
    return rows;
  }
  function showMatchReport(){
    if(!state)return;
    const modal=ensureModal();const stats=state.unitStats||{},mvp=resultMvp();
    const decisive=state.winner?reportDecisiveTick():null;
    const verdict=!state.winner?"":decisive===null?`À égalité de PV, ${esc(teamName(state.winner))} l’emporte au départage.`:decisive>=20?`${esc(teamName(state.winner))} passe devant au décompte final des Objectifs.`:decisive<=2?`${esc(teamName(state.winner))} a mené de bout en bout.`:`${esc(teamName(state.winner))} prend définitivement la tête à la case ${tickLabel(decisive)}.`;
    const moments=reportMoments();
    const momentsHtml=moments.length?`<ol class="report-moments">${moments.map(m=>`<li style="--side:${sideColor(m.team)}"><span>${tickLabel(m.t)}</span><p>${m.text}</p></li>`).join("")}</ol>`:`<p class="squad-hint">Aucun événement enregistré pour cette partie.</p>`;
    const unitRows=["fed","zeon"].map(team=>state.units.filter(u=>u.team===team).map(u=>{
      const st=stats[u.id]||{};const isMvp=mvp?.unit===u&&mvp.score>0;
      return `<tr style="--side:${sideColor(team)}"><th scope="row">${esc(u.name)}${isMvp?` <em>★ MVP</em>`:""}</th><td>${st.damage||0}</td><td>${st.taken||0}</td><td>${st.kills||0}</td><td>${u.timesDefeated||0}</td></tr>`;}).join("")).join("");
    modal.innerHTML=`<div class="modal-card report-card"><button class="modal-close" aria-label="Fermer">×</button><span class="eyebrow">FIN DE PARTIE // BILAN</span><h2>Bilan de la partie</h2>
      ${verdict?`<p class="report-verdict">${verdict}</p>`:""}
      <h3>Score au fil de la Chronologie</h3>${reportScoreChart()}
      <h3>Moments clés</h3>${momentsHtml}
      <h3>Unités</h3><div class="report-table-wrap"><table class="report-units"><thead><tr><th scope="col">Unité</th><th scope="col" title="Dégâts infligés en attaque">Infligés</th><th scope="col" title="Dégâts subis en attaque">Subis</th><th scope="col">Destructions</th><th scope="col" title="Nombre de fois où l’Unité a été détruite">Détruite</th></tr></thead><tbody>${unitRows}</tbody></table></div>
      <div class="modal-actions"><button class="primary-btn" data-report-back>‹ Résultat</button></div></div>`;
    modal.classList.add("show");lockResolutionModal(modal,".modal-close");
    modal.querySelector(".modal-close").addEventListener("click",showResult);modal.querySelector("[data-report-back]").addEventListener("click",showResult);
    modal.querySelector(".modal-card")?.scrollTo?.(0,0);
  }

  // ---------------------------------------------------------------------------
  // Image de fin de partie (1080 × 1350, format portrait des réseaux) : vainqueur, score, Unités et MVP.
  // ---------------------------------------------------------------------------
  function loadImage(src){return new Promise(resolve=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>resolve(null);img.src=src;});}
  function resultMvp(){
    const stats=state.unitStats||{};
    return state.units.map(u=>({unit:u,damage:stats[u.id]?.damage||0,kills:stats[u.id]?.kills||0}))
      .map(x=>({...x,score:x.damage+x.kills*6+(x.unit.team===state.winner?2:0)}))
      .sort((a,b)=>b.score-a.score)[0];
  }
  async function buildResultImage(){
    const W=1080,H=1350,c=document.createElement("canvas");c.width=W;c.height=H;const g=c.getContext("2d");
    const font=(size,weight=700)=>`${weight} ${size}px system-ui,-apple-system,"Segoe UI",sans-serif`;
    const side={fed:sideColor("fed"),zeon:sideColor("zeon")};
    const bg=g.createLinearGradient(0,0,0,H);bg.addColorStop(0,"#0b2236");bg.addColorStop(1,"#02070d");g.fillStyle=bg;g.fillRect(0,0,W,H);
    g.strokeStyle="rgba(105,211,255,.35)";g.lineWidth=3;g.strokeRect(24,24,W-48,H-48);
    const logo=await loadImage(assetPath("assets/app/icon-512.png"));
    if(logo){g.save();g.beginPath();g.arc(W/2,150,95,0,Math.PI*2);g.clip();g.drawImage(logo,W/2-95,55,190,190);g.restore();g.strokeStyle="#69d3ff";g.lineWidth=4;g.beginPath();g.arc(W/2,150,95,0,Math.PI*2);g.stroke();}
    g.textAlign="center";g.fillStyle="#9fdcff";g.font=font(30,800);g.fillText("GUNDAM ASSEMBLE ONLINE",W/2,292);
    g.fillStyle="#9fb4c5";g.font=font(28,500);g.fillText(`${D.map?.name||""} · ${new Date().toLocaleDateString("fr-FR")}`,W/2,334);
    g.fillStyle=side[state.winner];g.font=font(64,900);g.fillText(`VICTOIRE · ${teamMeta(state.winner).short}`,W/2,420);
    // Score
    g.font=font(120,900);g.fillStyle=side.fed;g.textAlign="right";g.fillText(String(state.vp.fed),W/2-50,560);
    g.fillStyle=side.zeon;g.textAlign="left";g.fillText(String(state.vp.zeon),W/2+50,560);
    g.fillStyle="#5d7486";g.textAlign="center";g.font=font(60,300);g.fillText("–",W/2,548);
    g.font=font(30,700);g.fillStyle=side.fed;g.textAlign="right";g.fillText(teamName("fed"),W/2-50,604);
    g.fillStyle=side.zeon;g.textAlign="left";g.fillText(teamName("zeon"),W/2+50,604);
    // Unités
    const mvp=resultMvp(),stats=state.unitStats||{};
    const icons=await Promise.all(state.units.map(u=>loadImage(assetPath(u.icon))));
    const columns={fed:state.units.map((u,i)=>[u,icons[i]]).filter(([u])=>u.team==="fed"),zeon:state.units.map((u,i)=>[u,icons[i]]).filter(([u])=>u.team==="zeon")};
    // 3,5 lignes de 160 px tiennent avant le pied de l’image ; au-delà (renforts), les lignes sont réduites à l’échelle.
    const rows=Math.max(columns.fed.length,columns.zeon.length,3),k=Math.min(1,560/(rows*160));
    for(const [team,colX] of [["fed",70],["zeon",W/2+20]]){
      columns[team].forEach(([u,img],i)=>{
        const x0=0,y=10,isMvp=mvp?.unit===u&&mvp.score>0;
        g.save();g.translate(colX+(W/2-90)*(1-k)/2,700-10*k+i*160*k);g.scale(k,k);
        g.fillStyle=isMvp?"rgba(240,201,90,.14)":"rgba(255,255,255,.04)";g.fillRect(x0,y-10,W/2-90,130);
        g.strokeStyle=isMvp?"#f0c95a":"rgba(154,184,213,.25)";g.lineWidth=isMvp?4:2;g.strokeRect(x0,y-10,W/2-90,130);
        g.save();g.beginPath();g.arc(x0+65,y+55,48,0,Math.PI*2);g.fillStyle="#f5f7fa";g.fill();g.clip();if(img)g.drawImage(img,x0+17,y+7,96,96);g.restore();
        g.strokeStyle=side[team];g.lineWidth=5;g.beginPath();g.arc(x0+65,y+55,48,0,Math.PI*2);g.stroke();
        g.textAlign="left";g.fillStyle="#edf9ff";
        // Le nom tient sur la carte : police réduite jusqu'à 20 px, puis sans le suffixe entre crochets, puis abrégé.
        const room=W/2-90-140;let name=u.name,size=28;
        const fits=()=>{g.font=font(size,800);return g.measureText(name).width<=room;};
        while(!fits()&&size>20)size-=1;
        if(!fits()){name=name.replace(/\s*\[[^\]]*\]$/,"");size=28;while(!fits()&&size>20)size-=1;}
        while(!fits()&&name.length>4)name=name.slice(0,-2).trimEnd()+"…";
        g.fillText(name,x0+130,y+40);
        const s=stats[u.id]||{damage:0,kills:0};
        g.fillStyle="#a9bfd1";g.font=font(24,500);g.fillText(`${s.damage} Dégât${s.damage>1?"s":""} · ${s.kills} destruction${s.kills>1?"s":""}`,x0+130,y+80);
        if(isMvp){g.fillStyle="#f0c95a";g.font=font(24,900);g.fillText("★ MVP",x0+130,y+112);}
        g.restore();
      });
    }
    g.textAlign="center";g.fillStyle="#6f879a";g.font=font(24,500);
    const how=matchMode==="ai"?`Contre l’IA ${matchAiMode==="hard"?"Difficile":"Normale"}`:matchMode==="online"?"Partie en ligne":"À deux sur le même écran";
    g.fillText(`${how} · Phase ${state.phase} · ${state.units.filter(u=>u.team==="fed").length} contre ${state.units.filter(u=>u.team==="zeon").length}`,W/2,H-60);
    return new Promise(resolve=>c.toBlob(blob=>resolve(blob),"image/png"));
  }
  async function showShareImage(){
    const modal=ensureModal();
    modal.innerHTML=`<div class="modal-card share-card"><button class="modal-close" aria-label="Fermer">×</button><span class="eyebrow">FIN DE PARTIE // IMAGE</span><h2>Image à partager</h2><p class="share-wait">Préparation…</p></div>`;
    modal.classList.add("show");lockResolutionModal(modal,".modal-close");modal.querySelector(".modal-close").addEventListener("click",showResult);
    const blob=await buildResultImage();if(!blob){modal.querySelector(".share-wait").textContent="Impossible de créer l’image";return;}
    const name=`gundam-assemble-${new Date().toISOString().slice(0,10)}.png`,url=URL.createObjectURL(blob),file=new File([blob],name,{type:"image/png"});
    const canShare=!!navigator.canShare?.({files:[file]});
    modal.querySelector(".modal-card").innerHTML=`<button class="modal-close" aria-label="Fermer">×</button><span class="eyebrow">FIN DE PARTIE // IMAGE</span><h2>Image à partager</h2><img class="share-preview" src="${url}" alt="Récapitulatif de la partie"><div class="modal-actions">${canShare?'<button class="primary-btn" id="share-image">Partager</button>':""}<a class="${canShare?"action-btn":"primary-btn"}" id="download-image" href="${url}" download="${name}">Enregistrer l’image</a><button class="action-btn" id="share-back">Retour</button></div>`;
    modal.querySelector(".modal-close").addEventListener("click",showResult);modal.querySelector("#share-back").addEventListener("click",showResult);
    modal.querySelector("#share-image")?.addEventListener("click",()=>navigator.share({files:[file],title:"Gundam Assemble Online"}).catch(()=>{}));
  }

  function renderSoundButton() {
    const button=$("#sound-btn");if(!button)return;
    const off=soundMuted||BGM.getSelection()==="off";
    button.innerHTML=off?UI_ICONS.mute:UI_ICONS.sound;
    button.setAttribute("aria-pressed",String(off));
    button.setAttribute("aria-label","Choisir la musique et le son");
    button.title="Choisir la musique et le son";
  }

  function showSoundMenu() {
    const modal=ensureModal();
    const current=soundMuted?"off":BGM.getSelection();
    modal.innerHTML=`<div class="modal-card sound-menu-modal"><button class="modal-close" aria-label="Fermer">×</button><span class="eyebrow">AUDIO</span><h2>Musique du jeu</h2><p>Choisissez la musique jouée pendant le combat, ou coupez tout le son</p><div class="sound-choice-list"><button class="action-btn sound-choice ${current==="song1"?"selected":""}" data-sound-choice="song1"><strong>Musique 1</strong><small>BGM de combat</small></button><button class="action-btn sound-choice ${current==="song2"?"selected":""}" data-sound-choice="song2"><strong>Musique 2</strong><small>BGM alternative</small></button><button class="action-btn sound-choice ${current==="getter"?"selected":""}" data-sound-choice="getter"><strong>Getter Robo!</strong><small>Getter Robo! BGM</small></button><button class="action-btn sound-choice ${current==="beyond"?"selected":""}" data-sound-choice="beyond"><strong>BEYOND THE TIME</strong><small>BEYOND THE TIME BGM</small></button><button class="action-btn sound-choice ${current==="secret"?"selected":""}" data-sound-choice="secret"><strong>Musique Secret</strong><small>Mazinger Z (SRW Z)</small></button><button class="action-btn sound-choice danger ${current==="off"?"selected":""}" data-sound-choice="off"><strong>Couper le son</strong><small>Coupe la BGM et les effets sonores</small></button></div></div>`;
    modal.classList.add("show");
    lockResolutionModal(modal,"[data-sound-choice],.modal-close");
    modal.querySelector(".modal-close").addEventListener("click",closeModal);
    modal.querySelectorAll("[data-sound-choice]").forEach(button=>button.addEventListener("click",()=>{
      const choice=button.dataset.soundChoice;
      storeSet(MUTE_KEY,choice==="off");
      if(choice==="off"){
        soundMuted=true;
        SFX.setMuted(true);
        BGM.select("off");
        BGM.setMuted(true);
        TitleBGM.setMuted(true);
      }else{
        soundMuted=false;
        SFX.setMuted(false);
        TitleBGM.setMuted(false);
        if(document.body.classList.contains("title-active")){
          BGM.select(choice);
          TitleBGM.start();
        }else{
          TitleBGM.stop();
          BGM.select(choice);
        }
      }
      renderSoundButton();renderTitleSoundButton();
      closeModal();
    }));
  }

  // Écran titre : un bouton coupe ou remet tout le son (musique et bruitages). Le choix est mémorisé.
  function setAllSoundMuted(muted){
    soundMuted=!!muted;storeSet(MUTE_KEY,soundMuted);
    SFX.setMuted(soundMuted);TitleBGM.setMuted(soundMuted);BGM.setMuted(soundMuted,{play:false});
    if(!soundMuted&&document.body.classList.contains("title-active"))TitleBGM.start();
    renderSoundButton();renderTitleSoundButton();
  }
  function renderTitleSoundButton(){
    const button=$("#title-sound");if(!button)return;
    button.innerHTML=soundMuted?UI_ICONS.mute:UI_ICONS.sound;
    button.setAttribute("aria-pressed",String(soundMuted));
    const label=soundMuted?"Son coupé — toucher pour le remettre":"Son activé — toucher pour le couper";
    button.setAttribute("aria-label",label);button.title=label;
  }

  function renderLosButton() {
    const button=$("#los-btn");if(!button)return;
    const unit=activeUnit();
    const available=state?.status==="playing"&&unit&&(unit.zone==="board"||unit.zone==="deploying");
    document.body.classList.toggle("los-inspection-active",!!available&&losInspection.enabled);
    button.disabled=!available;
    button.setAttribute("aria-pressed",String(!!available&&losInspection.enabled));
    const maximumRange=unit?Math.max(0,...inspectionWeaponsFor(unit).map(weaponRange)):0;
    button.innerHTML=`<span class="los-eye" aria-hidden="true"><i></i></span><span>LIGNE DE VUE${available?` · P${maximumRange}`:""}</span>`;
    button.setAttribute("aria-label",available&&losInspection.enabled?"Désactiver la vérification de la ligne de vue":`Activer la vérification de la ligne de vue à portée ${maximumRange}`);
    button.title=available&&losInspection.enabled?`Affichage des Unités et Garnisons ennemies à portée d’arme maximale ${maximumRange} · appuyez à nouveau pour désactiver`:`Afficher la ligne de vue selon la plus longue portée d’arme (${maximumRange})`;
  }

  function toggleLosInspection() {
    if($("#los-btn")?.disabled)return;
    losInspection.enabled=!losInspection.enabled;
    renderAll();
  }

  $("#restart-btn").addEventListener("click",()=>{
    // L'invité ne fait pas tourner la partie : « Nouvelle partie » le fait quitter le salon.
    if(net.role==="guest"){if(confirm("Quitter la partie en ligne ?")){netLeave();location.reload();}return;}
    if(confirm(net.role==="host"?"Recommencer la partie pour les deux joueurs ?":"Recommencer la partie et effacer l’état actuel ?"))resetGame();
  });
  $("#sound-btn")?.addEventListener("click",showSoundMenu);
  // « ?debug » : accès à l'état pour les scripts de test (placer des Unités, forcer un rendu). Sans effet sinon.
  if(typeof location!=="undefined"&&/[?&]debug\b/.test(location.search||""))window.__gaDebug={get state(){return state;},get mode(){return mode;},renderAll:()=>renderAll(),showResult:()=>showResult(),recordMatchResult:()=>recordMatchResult(),E,D};
  if(autoplayMode()){
    window.__gaTrace=[];
    window.__ga={snapshot:()=>({status:state?.status,winner:state?.winner||null,phase:state?.phase,round:state?.round,tick:state?.currentTick,vp:state?.vp,active:state?.activeUnitId,mode:mode?.type||null,modeHint:mode?.hint||null,menuOpen,aiBusy,aiPerforming,transitionBusy,
      modal:document.querySelector("#game-modal.show")?.textContent?.slice(0,160)||null,units:(state?.units||[]).map(u=>`${u.id}@${u.zone}:${u.hp}`).join(" "),logSize:window.__gaTrace.length}),
      // Bilan d'une partie terminée pour le rapport d'équilibrage (tests/balance-report.js).
      summary:()=>state?({scenario:state.scenarioId,winner:state.winner,vp:state.vp,phase:state.phase,
        units:state.units.map(u=>({id:u.originalId||u.id,team:u.team,hp:u.hp,maxHp:u.maxHp,zone:u.zone,defeated:u.timesDefeated||0})),
        decks:Object.fromEntries(["fed","zeon"].map(t=>[t,[...new Set([...(state.tacticDecks?.[t]||[]),...(state.hands?.[t]||[]),...(state.retiredTactics?.[t]||[])])]])),
        abilities:{...(window.__gaAbilities||{})},played:Object.fromEntries(["fed","zeon"].map(t=>[t,[...(state.retiredTactics?.[t]||[])]]))}):null};
  }
  // Version affichée (écran titre et barre du haut) : « Beta15.4 » + numéro de build lu dans l'URL des scripts.
  (()=>{
    const build=(document.querySelector('script[src*="game.js"]')?.getAttribute("src")||"").match(/[?&]v=([^&]+)/)?.[1]||"";
    const label=`Beta15.4 · VF${build?` · ${build.replace(/^beta15-4-/,"")}`:""}`;
    const header=document.querySelector(".build-version");if(header){header.textContent=label;header.title=`Version du jeu (build ${build||"?"})`;}
    const title=$("#title-version");if(title)title.textContent=label;
  })();
  $("#guide-btn")?.addEventListener("click",()=>showGuide(0));
  $("#cheat-btn")?.addEventListener("click",()=>showCheatSheet());
  $("#cb-btn")?.addEventListener("click",()=>setColorblindMode(!colorblindMode));
  applyColorblindMode();
  $("#title-cheat")?.addEventListener("click",()=>{SFX.menuConfirm?.();showCheatSheet();});
  $("#iso-btn")?.addEventListener("click",()=>setIsoView(!isoView));
  setupIsoRotation();
  if($("#iso-btn")){$("#iso-btn").setAttribute("aria-pressed",String(isoView));$("#iso-btn").textContent=isoView?"2D":"3D";}
  $("#title-guide")?.addEventListener("click",()=>{SFX.menuConfirm?.();showGuide(0);});
  $("#title-stats")?.addEventListener("click",()=>{SFX.menuConfirm?.();showStats();});
  if($("#title-screen")?.classList.contains("show")&&!storeGet(GUIDE_SEEN_KEY,false))setTimeout(()=>{if(!$("#extras-overlay")?.classList.contains("show"))showGuide(0);},700);
  $("#los-btn")?.addEventListener("click",toggleLosInspection);
  $("#threat-btn")?.addEventListener("click",toggleThreatMap);
  renderSoundButton();
  $("#log-toggle").addEventListener("click",()=>{
    const feed=$("#combat-feed");
    const button=$("#log-toggle");
    const open=!feed.classList.contains("open");
    feed.classList.toggle("open",open);
    button.setAttribute("aria-expanded",String(open));
  });
  document.addEventListener("pointerdown",event=>{
    if(!menuOpen||mode)return;
    const menu=$("#command-menu");
    if(menu?.contains(event.target)||event.target.closest?.(".unit-node.active"))return;
    menuOpen=false;
    menuView="main";
    renderActions();
  });
  document.addEventListener("keydown",event=>{
    const passOverlay=$("#pass-overlay.show");
    if(passOverlay){
      const ready=passOverlay.querySelector("#ready-btn");
      if(event.key==="Tab"){event.preventDefault();ready?.focus();return;}
      if(event.key==="Escape"){event.preventDefault();return;}
    }
    const lockedModal=$("#game-modal.show[data-modal-lock='true'],#dice-roll-overlay.show[data-modal-lock='true']");
    if(lockedModal){
      if(event.key==="Tab"){
        const focusable=[...lockedModal.querySelectorAll("button:not([disabled]),[href],[tabindex]:not([tabindex='-1'])")].filter(node=>!node.inert&&node.offsetParent!==null);
        if(focusable.length){const first=focusable[0],last=focusable[focusable.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}
        return;
      }
      if(event.key==="Escape"){event.preventDefault();return;}
    }
    if(event.key!=="Escape"||!state)return;
    // Resolution dialogs have explicit Confirm/Skip controls. Closing one without running
    // its continuation would strand pending combat, so Escape deliberately leaves it open.
    if($("#game-modal")?.classList.contains("show"))return;
    // Adjustable Advance/Dash keeps a movement draft alive after previewing a destination.
    // Escape must roll that draft back through the canonical cancel path, otherwise the
    // previewed hex can be silently committed by the next Action.
    if(movementDraft&&(!mode||mode.adjustableMovement)){
      const actor=state.units.find(candidate=>candidate.id===movementDraft.unitId);
      if(actor&&isAiTeam(actor.team))return;
      event.preventDefault();
      cancelMovementDraft();
      return;
    }
    if(mode){
      const actor=modeUnit();
      if(actor&&isAiTeam(actor.team))return;
      const currentMode=mode;
      if(currentMode.required)return;
      const back=currentMode.returnMenu||"main";
      mode=null;menuOpen=true;menuView=back;
      if(currentMode.onCancel)currentMode.onCancel();
      renderAll();
      return;
    }
    menuOpen=false;menuView="main";renderAll();
  });
  initTitle();
})();
