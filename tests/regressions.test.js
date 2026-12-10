const fs=require('fs'),vm=require('vm'),assert=require('assert');
const base=require('path').resolve(__dirname,'..')+'/';
const D=require(base+'data.js'),E=require(base+'engine.js'),src=fs.readFileSync(base+'game.js','utf8');
// Expose internal AI statistics only in this test VM, not in the shipped API.
const aiContext={module:{exports:{}}};
vm.runInNewContext(fs.readFileSync(base+'ai.js','utf8').replace('const api = {','const api = { attackOutcomeStats,'),aiContext);
const AI=aiContext.module.exports;
function harness(factions={fed:'white-devil',zeon:'zeon'}){
 const state=E.setupGame(()=>.5,factions);state.board.forEach?.(()=>{});
 for(const h of Object.values(state.board))if(h&&typeof h==='object')h.elevation=0;
 state.garrisons=[];state.energy=[];state.upgrades=[];
 const c={D,E,state,mode:null,movementDraft:null,advanceUndo:null,pendingAttack:null,lastDice:null,menuOpen:false,menuView:'main',
  Math:Object.create(Math),console,renderAll(){},addLog(){},focusCameraOnUnit(){},attackResolutionBusy:()=>false,clearAdvanceUndo(){return false;},captureAdvanceUndo(){return null;},playDamageFeedback(){},playPickupFeedback(){},playResolvedAttackFeedback(){},
  playCombatFeedback(){},closeModal(){},scheduleAiResolveMode(){},SFX:{dash(){}},isAiTeam:()=>false,
  teamMeta:()=>({short:'TEST'}),teamName:()=>'',queueHackingSystem(){},offerHackingSystem:(u,cb)=>cb?.(),
  openPostCombatResponses:(a,b,d,i,cb)=>cb?.(),offerOmegaPsycommuMove:(u,r,cb)=>cb?.(),
  finishDefeatedActiveActivation:()=>false,appendDiceRoll:(r,i,l,cb)=>cb(),showDiceRoll:(r,l,cb)=>cb(),
  activeUnit:()=>state.units.find(u=>u.id===state.activeUnitId),
  payTimeline:(u,n)=>{E.advanceUnitTimeline(state,u,n);state.activation.timelineSpent+=n;},
  useResponse(){},inHand:()=>false,isUsed:()=>false,getTactic:()=>({id:'iron-grip'}),
  canUseCommandAbility:()=>true,markCommandAbilityUsed(){},markCommand(){},
  grantUpgrade:(u,k,n)=>u.upgrades[k]+=n,
  showCard(){},offerNewtypeReroll:(a,b,w,r,cb)=>cb(),offerAnotherTimeline:(a,b,w,r,cb)=>cb(),
  resolveDisarmReroll:(a,b,w,r,cb)=>{E.resolveDisarmAttack(state,a,b,w,r,()=>.9);cb();},
  showAttackDiceRoll:(r,w,l,cb)=>cb(),offerFederationShield:(a,b,w,r,d,cb)=>cb(),
  resolveSplashDamage:(a,t,w,r,d,cb)=>{cb?.({units:[],garrisons:[]});return {units:[],garrisons:[]};},availablePostCombat:()=>[],
  offerBeforeAttackRollTactics:(a,t,w,cb)=>cb?.(true),offerAfterAttackRollTactics:(a,t,w,r,d,cb)=>cb?.(),offerStrikethrough:(a,t,w,r,cb)=>cb?.(),offerQuickBlock:(a,e,d,cb)=>cb?.(),
  resolveUnitDefeatWithTactics:(u,team,cb)=>{const defeated=E.defeatUnit(state,u,team);cb?.(defeated);return defeated;},
  applyUnitDamagePending:(source,target,amount,label,sourceType='direct')=>{const to={q:target.q,r:target.r};const applied=E.applyDamage(target,amount,{sourceType});const scoringTeam=source?.team&&source.team!==target.team?source.team:(target.team==='fed'?'zeon':'fed');return {source,target,label,sourceType,to,scoringTeam,...applied};},
  resolvePendingUnitDamage:(pending,cb)=>{const defeated=E.defeatUnit(state,pending.target,pending.scoringTeam);cb?.({...pending,defeated});},
  damageUnitResolved:(source,target,amount,label,sourceType='direct',cb)=>{const to={q:target.q,r:target.r};const applied=E.applyDamage(target,amount,{sourceType});const scoringTeam=source?.team&&source.team!==target.team?source.team:(target.team==='fed'?'zeon':'fed');const defeated=E.defeatUnit(state,target,scoringTeam);cb?.({...applied,defeated,to});return {...applied,defeated,to};},
  applyDebuff:(u,k)=>{if(u.weapons)u.statuses[k]=true;},
 };
 vm.createContext(c);
 c.load=(...names)=>{for(const name of names){const start=src.indexOf('  function '+name+'(');assert(start>=0,name);let end=src.indexOf('\n  function ',start+1);const asyncEnd=src.indexOf('\n  async function ',start+1);if(asyncEnd>=0&&asyncEnd<end)end=asyncEnd;vm.runInContext(src.slice(start,end),c);}};
 c.load("leavingBase","autoPickupCrate","inspiringThenPermet","attackTimelineCost","noteAttackDamage","recordCombatStat","uniCombatBlocked","uniScopedOptions","uniType","uniInRange","uniTargets","uniReacquisition","uniOfferSynchrony","exPermet","dxVeteranSwing","dxNewtypeReflexes","dxInspiringPresence","exOfferChallenge","exLockdown","offerBeforeAttackRollTacticsCore","offerWeaponAfterRollEffectCore");
 c.unit=(id,q,r,hp)=>{const u=state.units.find(u=>u.id===id);assert(u,id);Object.assign(u,{q,r,zone:'board',hp:hp??u.maxHp});return u;};return c;
}
function found(name,run){try{run();console.log('✓ '+name);}catch(e){console.error('✗ '+name+'\n'+e.stack);process.exitCode=1;}}
found('Disarmed Hero Vulcan grants no bonus dice and does not keep the dice overlay open',()=>{
 const c=harness();c.load('criticalEffectsActive','offerWeaponAfterRollEffect','keepVulcanDiceOpen');const a=c.unit('hero-gundam',0,0),d=c.unit('zaku-enforcer',0,1);a.statuses.disarm=true;const w=a.weapons[0];c.lastDice=E.rollAttack(c.state,a,d,w,()=>.9);const before=c.lastDice.dice.length;assert(!c.keepVulcanDiceOpen(w,c.lastDice));c.offerWeaponAfterRollEffect(a,d,w,()=>{});E.resolveDisarmAttack(c.state,a,d,w,c.lastDice,()=>.9);assert.equal(c.lastDice.dice.length,before);assert(c.lastDice.criticalEffectsDisabled);
});
found('Tail Blade vs Garrison enables Annihilate; Rex Claws alone does not',()=>{
 const c=harness();c.load('resolveGarrisonAttack','consumeCriticalOverdrive');const a=c.unit('barbatos-lupus-rex',0,0);c.state.activeUnitId=a.id;const g1={id:'g1',team:'zeon',q:0,r:1,hp:1};c.state.garrisons=[g1];c.playAttackTargetingFx=()=>{};c.resolveGarrisonAttack(a,g1,a.weapons[0]);assert(c.state.activation.actionUsed);assert.equal(!!a.attackedWithTailBlade,false);
 c.state.activation.actionUsed=false;const g2={id:'g2',team:'zeon',q:1,r:0,hp:1};c.state.garrisons=[g2];c.beginPullToward=(attacker,defender,cb)=>cb();c.resolveGarrisonAttack(a,g2,a.weapons[1]);assert.equal(a.attackedWithTailBlade,true);
});

found('Tail Blade vs Unit enables Annihilate as soon as the attack is committed',()=>{
 const c=harness();c.load('resolveAttack','consumeCriticalOverdrive');const a=c.unit('barbatos-lupus-rex',0,0),d=c.unit('zaku-enforcer',0,2);c.state.activeUnitId=a.id;c.beginPullToward=()=>true;c.resolveAttack(a,d,a.weapons[1]);assert.equal(a.attackedWithTailBlade,true);assert.equal(c.state.activation.actionUsed,true);
});
found('Push collects Energy at its destination',()=>{
 const c=harness();c.load('beginPushDirection','afterUnitMove','resolveMovementResponses');const a=c.unit('hero-gundam',0,0),d=c.unit('zaku-line',0,1);const option=E.pushDirectionOptions(c.state,a,d).find(o=>E.forcedPushStep(c.state,d,o.direction).type==='move');assert(option);c.state.energy=[{q:option.q,r:option.r}];c.beginPushDirection(a,d,1);c.mode.callback(option);assert.equal(d.energy,1);assert.equal(c.state.energy.length,0);assert.equal(d.q,option.q);assert.equal(d.r,option.r);
});
found('Drive Them Back stops damage after Collision defeats the target',()=>{
 const c=harness({fed:'zeon',zeon:'fed'});c.load('useCommandTactic','beginPushDirection');const a=c.unit('zaku-enforcer',0,0),d=c.unit('gundam',0,1,2);c.state.activeUnitId=a.id;const option=E.pushDirectionOptions(c.state,a,d)[0];c.unit('guncannon',option.q,option.r);c.startMove=(n,t,l,cb)=>cb(true);c.afterUnitMove=(u,t,cb)=>cb?.();c.selectEnemy=(u,r,l,cb)=>{cb(d);return true;};c.useCommandTactic({id:'drive-them-back'});c.mode.callback(option);assert.equal(d.zone,'reserve');assert.equal(d.hp,d.maxHp);assert.equal(c.state.vp.fed,d.vp);
});
found('Human Char Kick defeats Enforcer before Iron Grip while paying Dash TL',()=>{
 const c=harness({fed:'rival',zeon:'zeon'});c.load('commitMovementDraft','resolveCharKickTarget','afterUnitMove','resolveMovementResponses');const a=c.unit('red-comet-zaku',0,1,3),d=c.unit('zaku-enforcer',0,2,1);const before=a.nextAt;c.state.activeUnitId=a.id;c.movementDraft={unitId:a.id,origin:{q:0,r:0,zone:'board'},cost:2,label:'Dash',movementType:'dash',primaryAction:true,charDash:true};c.inHand=()=>true;c.openResponse=(cards,cb)=>cb(cards[0]);c.finishDefeatedActiveActivation=u=>u.zone==='reserve';c.resolveCharKickTarget(a,d);assert.equal(a.zone,'board');assert.equal(a.hp,3);assert.equal(d.zone,'reserve');assert.equal(a.nextAt,before+2);
});
found('Epic Shot excludes allied units whose LOS is blocked',()=>{
 const c=harness();const a=c.unit('hero-gundam',0,0),ally=c.unit('wing-zero-ew',0,2),d=c.unit('zaku-enforcer',1,0);c.state.board[E.key(0,1)].elevation=2;assert(!E.hasLineOfSight(c.state,a,ally));const w=D.tactics.find(x=>x.id==='epic-shot').weapon;assert.equal(E.rollAttack(c.state,a,d,w,()=>.5).dice.length,7);assert.equal(AI.attackOutcomeStats(c.state,a,d,w,E).dice,7);c.state.board[E.key(0,1)].elevation=0;assert.equal(E.rollAttack(c.state,a,d,w,()=>.5).dice.length,9);assert.equal(AI.attackOutcomeStats(c.state,a,d,w,E).dice,9);
});
found('Claiming Vengeance is a Gundam Vidar attack and is unavailable to the other Rival units',()=>{
 const card=D.tactics.find(x=>x.id==='claiming-vengeance');assert.equal(card.unitOnly,'gundam-vidar');
 const c=harness({fed:'rival',zeon:'white-devil'});const vidar=c.unit('gundam-vidar',0,0),char=c.unit('red-comet-zaku',1,0),epyon=c.unit('gundam-epyon',2,0);c.state.hands.fed=['claiming-vengeance'];
 assert(AI.tacticAttacksFrom(c.state,vidar,D,E).every(choice=>choice.tactic?.id==='claiming-vengeance'));
 assert.equal(AI.tacticAttacksFrom(c.state,char,D,E).length,0);assert.equal(AI.tacticAttacksFrom(c.state,epyon,D,E).length,0);
});
found('AI checks the next legal Response when the first card in a shared timing window is declined',()=>{
 const c=harness();c.A={shouldUseResponse:card=>card.id==='limiter-release'};c.isAiTeam=()=>true;c.showAiTacticCard=(card,cb)=>{c.chosenResponse=card.id;cb();};c.tacticOwner=card=>card.ownerTeam||'fed';c.load('openResponse');
 let played=null;c.openResponse([{id:'breaking-blow',ownerTeam:'fed'},{id:'limiter-release',ownerTeam:'fed'}],card=>{played=card.id;},()=>{played='skip';},{targets:1,targetUpgrades:0});
 assert.equal(c.chosenResponse,'limiter-release');assert.equal(played,'limiter-release');
});
found('Disarmed Breast Fire retains adjacent Damage +2 but cannot inflict Fracture',()=>{
 const c=harness({fed:'secret',zeon:'fed'});c.load('sharedAoeDiceDisplay','resolveTwinBusterAttack','consumeCriticalOverdrive','criticalEffectsActive','reducedAttackDamage');const a=c.unit('mazinger-z',0,0),d=c.unit('gundam',0,1);c.state.activeUnitId=a.id;a.statuses.disarm=true;c.twinBusterTargets=()=>[d];c.E={...E,rollAttack:(s,a,d,w)=>E.rollAttack(s,a,d,w,()=>.9)};c.resolveTwinBusterAttack(a,a.weapons[1],0);assert.equal(d.hp,d.maxHp-8);assert.equal(d.statuses.fracture,false);
});
found('Reopening Dash preview then Back restores the action; a real action advances Timeline normally',()=>{
 const c=harness();c.load('beginAdjustableMovement','openMovementDraft','completeMove','commitMovementDraft','endActivation','clearActivationTemporaryEffects','cancelMovementDraft','handleAction');const a=c.unit('hero-gundam',0,0);c.state.activeUnitId=a.id;c.state.currentTick=2;a.nextAt=2;c.dashBonus=()=>0;c.resolveBlockedDeployment=()=>{};c.scheduleStartActivation=()=>{};c.attackTargetingBusy=false;
 c.beginAdjustableMovement(a,2,2,'Dash','dash',true);c.completeMove(0,1);assert(c.state.activation.actionUsed);c.openMovementDraft(a);
 // Run the Back button's cancellation callback rather than bypassing it.
 const onCancel=c.mode.onCancel;c.mode=null;if(onCancel)onCancel();assert.equal(c.movementDraft,null);assert.equal(c.state.activation.actionUsed,false);c.endActivation();assert.equal(c.state.activeUnitId,a.id);assert.equal(a.nextAt,2);c.handleAction('energize');c.endActivation();assert.equal(c.state.activeUnitId,null);assert.equal(a.nextAt,4);c.state.currentTick=4;c.state.resolvedThisTick.clear();assert.equal(E.chooseNextUnit(c.state).id,a.id);
});

found('Ordinary Vulcan still adds exactly 2 dice once; Disarm AI no longer budgets bonus dice',()=>{
 const c=harness();c.load('criticalEffectsActive','offerWeaponAfterRollEffect','keepVulcanDiceOpen');const a=c.unit('hero-gundam',0,0),d=c.unit('zaku-enforcer',0,1),w=a.weapons[0];c.lastDice=E.rollAttack(c.state,a,d,w,()=>.9);assert(c.keepVulcanDiceOpen(w,c.lastDice));c.offerWeaponAfterRollEffect(a,d,w,()=>{});assert.equal(c.lastDice.dice.length,5);c.offerWeaponAfterRollEffect(a,d,w,()=>{});assert.equal(c.lastDice.dice.length,5);
 a.statuses.disarm=true;const regular=AI.attackOutcomeStats(c.state,a,d,{...w,critical:null},E),vulcan=AI.attackOutcomeStats(c.state,a,d,w,E);assert(Math.abs(regular.expectedIncoming-vulcan.expectedIncoming)<1e-9);
});

found('Disarm reroll creating a Critical still cannot add Vulcan dice',()=>{
 const c=harness();c.load('criticalEffectsActive','offerWeaponAfterRollEffect');const a=c.unit('hero-gundam',0,0),d=c.unit('zaku-enforcer',0,1),w=a.weapons[0];a.statuses.disarm=true;c.lastDice=E.rollAttack(c.state,a,d,w,()=>.4);c.offerWeaponAfterRollEffect(a,d,w,()=>{});E.resolveDisarmAttack(c.state,a,d,w,c.lastDice,()=>.9);c.offerWeaponAfterRollEffect(a,d,w,()=>{});assert.equal(c.lastDice.dice.length,3);assert.equal(c.lastDice.criticals,3);
});

found('Surviving shielded Enforcer may use Iron Grip after Char Kick',()=>{
 const c=harness({fed:'rival',zeon:'zeon'});c.load('commitMovementDraft','resolveCharKickTarget','afterUnitMove','resolveMovementResponses');const a=c.unit('red-comet-zaku',0,1,3),d=c.unit('zaku-enforcer',0,2,1);d.upgrades.shield=1;c.state.activeUnitId=a.id;c.movementDraft={unitId:a.id,origin:{q:0,r:0,zone:'board'},cost:2,label:'Dash',movementType:'dash',primaryAction:true,charDash:true};let responses=0;c.inHand=()=>true;c.openResponse=(cards,cb)=>{responses++;assert.equal(d.inactiveShields,1);cb(cards[0]);};c.finishDefeatedActiveActivation=u=>u.zone==='reserve';c.resolveCharKickTarget(a,d);assert.equal(responses,1);assert.equal(a.zone,'reserve');assert.equal(d.zone,'board');assert.equal(d.hp,1);
});

found('Char Kick against a Garrison precedes movement Responses and runs its follow-up once',()=>{
 const c=harness({fed:'rival',zeon:'zeon'});c.load('commitMovementDraft','resolveCharKickGarrisonTarget','afterUnitMove','damageGarrison');const a=c.unit('red-comet-zaku',0,1);c.state.activeUnitId=a.id;const g={id:'enemy-garrison',team:'zeon',q:0,r:2,hp:1};c.state.garrisons=[g];let continued=0;const events=[];c.movementDraft={unitId:a.id,origin:{q:0,r:0,zone:'board'},cost:0,label:'Critical Dash',movementType:'dash',primaryAction:false,charDash:true,afterEffects:()=>{continued++;events.push('follow-up');}};const before=a.nextAt;c.resolveMovementResponses=(u,t,cb)=>{assert.equal(c.state.garrisons.length,0);events.push('response');cb();};c.resolveCharKickGarrisonTarget(a,g);assert.equal(c.state.vp.fed,2);assert.equal(a.nextAt,before);assert.equal(c.state.activation.actionUsed,false);assert.equal(continued,1);assert.deepEqual(events,['response','follow-up']);
});

found('Pull collects a Shield Upgrade before its movement Response',()=>{
 const c=harness();c.load('beginPullToward','afterUnitMove','resolveMovementResponses');const a=c.unit('hero-gundam',0,0),d=c.unit('zaku-line',0,2);const o=E.pullDirectionOptions(c.state,a,d)[0];assert(o);c.state.upgrades=[{q:o.q,r:o.r,type:'shield'}];let count=0;c.resolveMovementResponses=(u,t,cb)=>{assert.equal(u.upgrades.shield,1);count++;cb?.();};c.beginPullToward(a,d,()=>{});c.mode.callback(o);assert.equal(d.upgrades.shield,1);assert.equal(c.state.upgrades.length,0);assert.equal(count,1);
});

found('Push 0 and Pull 0 do not collect items or trigger movement Responses',()=>{
 for(const kind of ['push','pull']){const c=harness();c.load('beginPushDirection','beginPullToward','afterUnitMove');const a=c.unit('hero-gundam',0,0),d=c.unit('zaku-line',0,2);c.state.energy=[{q:d.q,r:d.r}];c.resolveMovementResponses=()=>{throw Error('zero movement triggered Response');};if(kind==='push')c.beginPushDirection(a,d,2);else c.beginPullToward(a,d);c.mode.stopCallback();assert.equal(d.energy,0);assert.equal(c.state.energy.length,1);}
});

found('Push collects only at the final hex, not a hex passed through',()=>{
 const c=harness();c.load('beginPushDirection','afterUnitMove','resolveMovementResponses');const a=c.unit('hero-gundam',0,0),d=c.unit('zaku-line',0,1);c.state.energy=[{q:0,r:2}];c.state.upgrades=[{q:0,r:3,type:'strength'}];c.beginPushDirection(a,d,2);c.mode.callback(c.mode.pushOptions.find(o=>o.q===0&&o.r===2));assert.equal(d.energy,0);c.mode.callback(c.mode.pushOptions.find(o=>o.q===0&&o.r===3));assert.equal(d.energy,0);assert.equal(c.state.energy.length,1);assert.equal(d.upgrades.strength,1);
});

found('Drive Them Back still deals its extra damage if Collision is survived',()=>{
 const c=harness({fed:'zeon',zeon:'fed'});c.load('useCommandTactic','beginPushDirection');const a=c.unit('zaku-enforcer',0,0),d=c.unit('gundam',0,1,4);c.state.activeUnitId=a.id;const option=E.pushDirectionOptions(c.state,a,d)[0];c.unit('guncannon',option.q,option.r);c.startMove=(n,t,l,cb)=>cb(true);c.afterUnitMove=(u,t,cb)=>cb?.();c.selectEnemy=(u,r,l,cb)=>{cb(d);return true;};c.useCommandTactic({id:'drive-them-back'});c.mode.callback(option);assert.equal(d.zone,'board');assert.equal(d.hp,1);
});

found('Tail Blade Garrison attack permits a legal Annihilate follow-up with its Energy cost',()=>{
 const c=harness();c.load('resolveGarrisonAttack','consumeCriticalOverdrive','useUnitAbility');const a=c.unit('barbatos-lupus-rex',0,0);c.unit('zaku-enforcer',0,1);c.state.activeUnitId=a.id;a.energy=1;const g={id:'g',team:'zeon',q:1,r:0,hp:1};c.state.garrisons=[g];c.playAttackTargetingFx=()=>{};c.beginPullToward=(attacker,defender,cb)=>cb();c.resolveGarrisonAttack(a,g,a.weapons[1]);let followups=0;c.beginAttack=(w,o)=>{assert.equal(w.id,'rex-claws');assert(o.free);assert(o.required);followups++;};c.useUnitAbility(a);assert.equal(a.energy,0);assert.equal(followups,1);
});

found('Shared Disarm calculation preserves ordinary bonuses and suppresses only weapon Criticals',()=>{
 const c=harness({fed:'secret',zeon:'fed'});const a=c.unit('mazinger-z',0,0),d=c.unit('gundam',0,1);const w={...a.weapons[1],critical:'damage2',criticalOverdrivePerCrit:1};const r=E.attackResultFromDice(c.state,a,d,w,[10,10,1],{criticalEffectsDisabled:true});assert.equal(r.damage,6);assert.equal(r.criticals,2);const enabled=E.attackResultFromDice(c.state,a,d,w,[10,10,1]);assert.equal(enabled.damage,8);
});


found('Attack-prep Commands do not spend Energy after no attack remains',()=>{
 const c=harness();
 c.load('commandUsageMap','commandAbilityUsed','hasPendingAttackOpportunity','attackPrepCommandExpired','canUseCommandAbility','useUnitAbility');
 c.state.activation.actionUsed=true;
 const prep=[
  {id:'wing-zero-ew',team:'fed',energy:1,command:{id:'full-power',energy:1,name:'Full Power'}},
  {id:'red-comet-zaku',team:'fed',energy:1,command:{id:'checkmate',energy:1,name:'Checkmate'}},
  {id:'mazinger-z',team:'fed',energy:1,command:{id:'mazin-power',energy:1,name:'Mazin Power'}},
  {id:'gquuuuuux',team:'fed',energy:1,command:{id:'machu-kira-kira',energy:1,name:'Machu Kira Kira'}},
  {id:'gfred',team:'fed',energy:1,command:{id:'nyaan-focus',energy:1,name:'Nyaan Focus'}}
 ];
 for(const unit of prep)assert.equal(c.canUseCommandAbility(unit,unit.command),false,unit.command.id);
 const wing=c.unit('wing-zero-ew',0,0);wing.energy=1;c.state.activeUnitId=wing.id;
 const before=wing.energy;c.useUnitAbility(wing);assert.equal(wing.energy,before);assert.equal(c.state.activation.commandUsed['full-power'],undefined);
 c.state.activation.actionUsed=false;assert.equal(c.canUseCommandAbility(wing,wing.command),true);
});

found('Checkmate stays available when Crimson Execution still provides a free attack',()=>{
 const c=harness({fed:'rival',zeon:'zeon'});
 c.load('commandUsageMap','commandAbilityUsed','hasPendingAttackOpportunity','attackPrepCommandExpired','canUseCommandAbility');
 const red=c.unit('red-comet-zaku',0,0);red.energy=1;c.state.activeUnitId=red.id;c.state.activation.actionUsed=true;
 c.state.hands.fed=['crimson-execution'];c.state.activation.tacticUsed.fed=false;c.state.usedTactics.delete('fed:crimson-execution');
 assert.equal(c.canUseCommandAbility(red,red.command),true);
 c.state.activation.tacticUsed.fed=true;assert.equal(c.canUseCommandAbility(red,red.command),false);
});

found('Advance preview onto Energy enables an Energy Command before Attack',()=>{
 const c=harness();
 c.load('commandUsageMap','commandAbilityUsed','hasPendingAttackOpportunity','attackPrepCommandExpired','canUseCommandAbility','pendingMovementEnergyGain','canUseCommandAbilityFromMenu','markCommandAbilityUsed','commitMovementDraft','resolveMovementResponses','afterUnitMove','useUnitAbility');
 const a=c.unit('wing-zero-ew',0,1);c.state.activeUnitId=a.id;a.energy=0;a.tempStrength=0;
 c.state.energy=[{q:0,r:1}];
 c.movementDraft={unitId:a.id,origin:{q:0,r:0,zone:'board'},placed:true,cost:0,label:'Advance',movementType:'advance',primaryAction:false};
 assert.equal(c.canUseCommandAbility(a,a.command),false,'uncommitted Energy must not count as already owned');
 assert.equal(c.pendingMovementEnergyGain(a),1);
 assert.equal(c.canUseCommandAbilityFromMenu(a,a.command),true,'menu should allow a Command that becomes payable when the previewed Move commits');
 c.commitMovementDraft(()=>{});
 assert.equal(a.energy,1,'Energy is collected when the movement commits');
 assert.equal(c.state.energy.length,0);
 c.useUnitAbility(a);
 assert.equal(a.energy,0,'the newly collected Energy can be spent in the same Activation');
 assert.equal(a.tempStrength,3);
});


found('Undo Move restores a committed Advance and a known Energy pickup',()=>{
 const c=harness();
 c.load('clearAdvanceUndo','captureAdvanceUndo','canUndoAdvance','undoAdvanceMove','commitMovementDraft');
 c.afterUnitMove=(u,t,cb)=>cb?.();
 const a=c.unit('wing-zero-ew',0,1);c.state.activeUnitId=a.id;a.energy=0;
 c.state.energy=[{q:0,r:1}];
 c.state.activation.advanced=true;
 c.movementDraft={unitId:a.id,origin:{q:0,r:0,zone:'board'},placed:true,cost:0,label:'Advance',movementType:'advance',primaryAction:false,activationBefore:{advanced:false,actionUsed:false,timelineSpent:0}};
 c.commitMovementDraft(()=>{});
 assert.equal(a.energy,1);assert.equal(c.state.energy.length,0);assert.equal(c.state.activation.advanced,true);
 assert(c.canUndoAdvance(a));
 c.undoAdvanceMove();
 assert.equal(a.q,0);assert.equal(a.r,0);assert.equal(a.energy,0);assert.equal(c.state.energy.length,1);assert.equal(c.state.activation.advanced,false);assert.equal(c.advanceUndo,null);
});

found('Undo Move is not offered after Advance reveals a Mystery Upgrade',()=>{
 const c=harness();
 c.load('clearAdvanceUndo','captureAdvanceUndo','canUndoAdvance','commitMovementDraft');
 c.afterUnitMove=(u,t,cb)=>cb?.();
 const a=c.unit('wing-zero-ew',0,1);c.state.activeUnitId=a.id;
 c.state.upgrades=[{q:0,r:1,type:'strength'}];
 c.state.activation.advanced=true;
 c.movementDraft={unitId:a.id,origin:{q:0,r:0,zone:'board'},placed:true,cost:0,label:'Advance',movementType:'advance',primaryAction:false,activationBefore:{advanced:false,actionUsed:false,timelineSpent:0}};
 c.commitMovementDraft(()=>{});
 assert.equal(a.upgrades.strength,1);assert.equal(c.state.upgrades.length,0);assert.equal(c.canUndoAdvance(a),false,'revealing a hidden Mystery Upgrade must lock the move');
});

found('Confirming a Dash clears any earlier Advance Undo window',()=>{
 const c=harness();
 c.load('clearAdvanceUndo','captureAdvanceUndo','commitMovementDraft');
 c.afterUnitMove=(u,t,cb)=>cb?.();
 const a=c.unit('wing-zero-ew',0,1);c.state.activeUnitId=a.id;
 c.advanceUndo={unitId:a.id,origin:{q:0,r:0,zone:'board'}};
 c.movementDraft={unitId:a.id,origin:{q:0,r:0,zone:'board'},placed:true,cost:2,label:'Dash',movementType:'dash',primaryAction:true,activationBefore:{advanced:true,actionUsed:false,timelineSpent:0}};
 c.commitMovementDraft(()=>{});
 assert.equal(c.advanceUndo,null);assert.equal(c.state.activation.actionUsed,true);
});

found('Iron Grip response window closes Advance Undo before revealing the Response',()=>{
 const c=harness({fed:'white-devil',zeon:'zeon'});
 c.load('clearAdvanceUndo','resolveMovementResponses');
 const a=c.unit('wing-zero-ew',0,1),enforcer=c.unit('zaku-enforcer',0,2);c.state.activeUnitId=a.id;
 c.advanceUndo={unitId:a.id,origin:{q:0,r:0,zone:'board'}};
 c.inHand=(team,id)=>team===enforcer.team&&id==='iron-grip';c.isUsed=()=>false;c.state.activation.tacticUsed[enforcer.team]=false;
 let opened=0;c.openResponse=(cards,onUse,onSkip)=>{opened++;assert.equal(c.advanceUndo,null);onSkip();};
 c.resolveMovementResponses(a,'advance',()=>{},true);
 assert.equal(opened,1);assert.equal(c.advanceUndo,null);
});

found('Beta14.20 Starter 01 Command tactics resolve their confirmed effects',()=>{
 const c=harness({fed:'white-devil',zeon:'rival'});c.load('useCommandTactic');
 const hero=c.unit('hero-gundam',0,0,5);c.state.activeUnitId=hero.id;c.state.rescuedGarrisons.fed=3;hero.energy=0;
 c.useCommandTactic({id:'heros-might'});assert.equal(hero.energy,2);
 const beforeShield=hero.upgrades.shield,beforeStrength=hero.upgrades.strength,beforeSpeed=hero.upgrades.speed;
 c.useCommandTactic({id:'armor-upgrade'});assert.equal(hero.upgrades.shield,beforeShield+1);
 c.useCommandTactic({id:'renewed-power'});assert.equal(hero.upgrades.strength,beforeStrength+1);
 c.useCommandTactic({id:'thrust-boosters'});assert.equal(hero.upgrades.speed,beforeSpeed+1);
 hero.hp=2;hero.maxHp=8;c.useCommandTactic({id:'field-engineers'});assert.equal(hero.hp,6);
 let ghostMoved=false;c.startMove=(n,t,label,cb)=>{assert.equal(n,2);assert.equal(t,0);assert.equal(label,'Ghost Step');ghostMoved=true;cb(true);return true;};c.afterUnitMove=(u,t,cb)=>cb?.();
 c.useCommandTactic({id:'ghost-step'});assert.equal(ghostMoved,true);
 let armorOpts=null,fractured=false;c.selectEnemy=(u,r,label,cb,filter,opts)=>{armorOpts=opts;const target=c.unit('gundam-epyon',0,1);cb(target);fractured=target.statuses.fracture;return true;};
 c.useCommandTactic({id:'armor-shatter'});assert.equal(armorOpts.ignoreLos,true);assert.equal(fractured,true);
});

found('Beta14.20 After Attack Roll tactics apply Strikethrough, Quick Block, and Claiming Vengeance',()=>{
 const c=harness({fed:'white-devil',zeon:'rival'});c.A={};
 c.responseCardReady=()=>true;c.getTactic=(id,team)=>({id,ownerTeam:team});c.openResponse=(cards,onPlay)=>onPlay(cards[0]);c.useResponse=()=>{};c.closeModal=()=>{};c.renderAll=()=>{};
 c.load('offerStrikethrough','offerQuickBlock','offerClaimingVengeanceObjective');
 const a=c.unit('hero-gundam',2,2),d=c.unit('gundam-epyon',2,3);const w={effect:null};const result={damage:0};
 c.offerStrikethrough(a,[d],w,result,()=>{});assert.equal(result.damage,1);assert.equal(w.flatDamageBonus,1);
 c.isAiTeam=()=>true;const reductions={};c.offerQuickBlock(a,[{target:d,result:{damage:4}}],reductions,()=>{});assert.equal(reductions[d.id],3);
 const obj=c.state.objectives[0];Object.assign(obj,{q:d.q,r:d.r,owner:'zeon'});c.offerClaimingVengeanceObjective(a,d,{effect:'claimObjectiveAfterRoll'},()=>{});assert.equal(obj.owner,'fed');
});

found('Beta14.20 Neutralize reduces the chosen defender by 2 and destroys an attacker Upgrade before the roll',()=>{
 const c=harness({fed:'white-devil',zeon:'rival'});c.A={chooseUpgrade:()=> 'strength'};c.isAiTeam=team=>team==='zeon';c.renderAll=()=>{};c.closeModal=()=>{};c.totalUpgrades=u=>Object.values(u.upgrades||{}).reduce((a,b)=>a+b,0);
 c.responseCardReady=(team,id)=>team==='zeon'&&id==='neutralize';c.getTactic=(id,team)=>({id,ownerTeam:team});c.openResponse=(cards,onPlay)=>onPlay(cards[0]);c.useResponse=()=>{};
 c.load('destroyUpgradeToken','chooseUpgradeForTactic','offerBeforeAttackRollTactics');
 const a=c.unit('hero-gundam',0,0),d=c.unit('gundam-epyon',0,1);a.upgrades.strength=1;const beforeHp=a.hp,w={};let continued=false;
 c.offerBeforeAttackRollTactics(a,[d],w,ok=>{continued=ok;});
 assert.equal(a.hp,beforeHp,'Neutralize must not deal direct damage to the attacker');
 assert.equal(a.upgrades.strength,0,'the defender side destroys one attacker Upgrade before the roll');
 assert.equal(w.neutralizeReductionByTarget[d.id],2,'the chosen defender gets Damage -2 for this attack');
 assert.equal(continued,true);
});

found('Beta14.20 Breaking Blow and Iron-Blooded Tenacity use the confirmed owner-choice and defeat-replacement flows',()=>{
 const c=harness({fed:'white-devil',zeon:'rival'});c.A={chooseUpgrade:()=> 'strength'};c.isAiTeam=()=>true;c.renderAll=()=>{};c.closeModal=()=>{};c.totalUpgrades=u=>Object.values(u.upgrades||{}).reduce((a,b)=>a+b,0);
 c.responseCardReady=(team,id)=>id==='breaking-blow';c.getTactic=(id,team)=>({id,ownerTeam:team});c.openResponse=(cards,onPlay,onSkip)=>onPlay(cards[0]);c.useResponse=()=>{};
 c.load('destroyUpgradeToken','chooseUpgradeForTactic','destroyBreakingBlowUpgrades','offerBeforeAttackRollTactics');
 const a=c.unit('hero-gundam',0,0),d=c.unit('gundam-epyon',0,1);d.upgrades.strength=1;const w={};let continued=false;
 c.offerBeforeAttackRollTactics(a,[d],w,ok=>{continued=ok;});assert.equal(w.tacticStrengthBonus,2);assert.equal(d.upgrades.strength,0);assert.equal(continued,true);
 const cLimit=harness({fed:'white-devil',zeon:'rival'});cLimit.responseCardReady=(team,id)=>id==='limiter-release';cLimit.getTactic=(id,team)=>({id,ownerTeam:team});cLimit.openResponse=(cards,onPlay,onSkip)=>onPlay(cards[0]);cLimit.useResponse=()=>{};cLimit.closeModal=()=>{};cLimit.renderAll=()=>{};cLimit.totalUpgrades=u=>Object.values(u.upgrades||{}).reduce((x,y)=>x+y,0);cLimit.load('offerBeforeAttackRollTactics');const la=cLimit.unit('hero-gundam',0,0),ld=cLimit.unit('gundam-epyon',0,1),lw={};cLimit.offerBeforeAttackRollTactics(la,[ld],lw,()=>{});assert.equal(lw.tacticStrengthBonus,3);
 const c2=harness({fed:'white-devil',zeon:'rival'});c2.responseCardReady=(team,id)=>id==='iron-blooded-tenacity';c2.getTactic=(id,team)=>({id,ownerTeam:team});c2.openResponse=(cards,onPlay)=>onPlay(cards[0]);c2.useResponse=()=>{};c2.closeModal=()=>{};c2.renderAll=()=>{};c2.afterUnitMove=(u,t,cb)=>cb?.();let attacked=false;
 c2.startMoveFor=(u,n,cost,label,cb)=>{assert.equal(n,2);cb(true);return true;};c2.beginAttackFor=(u,w,opt)=>{assert.equal(w.id,'rex-claws');assert.equal(opt.free,true);attacked=true;opt.onComplete?.();return true;};
 c2.load('resolveUnitDefeatWithTactics');const barb=c2.unit('barbatos-lupus-rex',1,1);barb.hp=0;let defeated=true;c2.resolveUnitDefeatWithTactics(barb,'zeon',value=>{defeated=value;});assert.equal(barb.hp,1);assert.equal(defeated,false);assert.equal(attacked,true);
});

found('Beta14.20 Sacrificial Overload damages Wing and each current attack target by 2',()=>{
 const c=harness({fed:'white-devil',zeon:'rival'});c.load('resolvePostCombat');c.useResponse=()=>{};c.closeModal=()=>{};c.renderAll=()=>{};
 const wing=c.unit('wing-zero-ew',0,0),d1=c.unit('gundam-epyon',0,1),d2=c.unit('gundam-vidar',1,0);wing.lastAoeTargets=[d1,d2];const hp=[wing.hp,d1.hp,d2.hp];
 c.damageUnitsResolved=(entries,cb)=>{for(const e of entries)E.applyDamage(e.target,e.amount,{sourceType:e.sourceType});cb?.();};let done=false;
 c.resolvePostCombat({id:'sacrificial-overload'},wing,d1,'attacker',()=>{done=true;},[wing]);
 assert.deepEqual([wing.hp,d1.hp,d2.hp],[hp[0]-2,hp[1]-2,hp[2]-2]);assert.equal(done,true);
});

// Functional EX02 command/response checks using real game handlers with a deterministic choice UI.
function witchHarness(){const c=harness({fed:'witch',zeon:'zeon'});c.load('afterUnitMove','resolveMovementResponses','exCommandIssue','exUseTactic','exDeal','exAdjacentDamage','exDroneResponse','exDirect','exEnemyScore','exPlacementScore','damageGarrison');c.totalUpgrades=u=>Object.values(u.upgrades||{}).reduce((a,b)=>a+b,0);c.destroyUpgradeToken=(u,k)=>u.upgrades[k]--;c.markCommand=()=>{c.commits=(c.commits||0)+1};c.exChoose=(side,choices,label,choose,skip)=>choices.length?choose(choices[0]):skip?.();c.exSelectHex=(actor,cells,label,choose,skip)=>cells.length?choose(cells[0]):skip?.();c.teamName=t=>t;c.showCard=(card,issue)=>{throw Error(issue)};c.exUnitId=u=>u.originalId||u.id;return c}
found('EX02 Cold Silence, Dismantle and Interference Pattern resolve through Command handlers',()=>{const c=witchHarness(),p=c.unit('pharact',3,3),e=c.unit('zaku-line',3,5);assert(E.placeRws(c.state,E.ownRws(c.state,p),3,4));const t=e.nextAt;c.exUseTactic({id:'cold-silence'},p);assert.equal(e.nextAt,t+1);e.upgrades={shield:2,speed:1,strength:1};c.exUseTactic({id:'dismantle'},p);assert.equal(c.totalUpgrades(e),0);c.exUseTactic({id:'interference-pattern'},p);assert(e.statuses.disarm);assert.equal(c.commits,3)});
found('EX02 Drone Assault can damage Garrisons/RWS and Beam Saber Drones targets Units only',()=>{const c=witchHarness(),d=c.unit('darilbalde',3,3),e=c.unit('zaku-line',3,5);const r=E.ownRws(c.state,d);assert(E.placeRws(c.state,r,3,4));const hp=e.hp;c.exDroneResponse(d,r,()=>{});assert.equal(e.hp,hp-1);e.zone='reserve';c.state.garrisons=[{id:'g',team:'zeon',q:3,r:5,hp:1,maxHp:1}];c.exDroneResponse(d,r,()=>{});assert.equal(c.state.garrisons.length,1);c.exUseTactic({id:'drone-assault'},d);assert.equal(c.state.garrisons.length,0)});
found('EX02 Isvara Assault repositions owner and grants +2 attack Damage',()=>{const c=witchHarness(),d=c.unit('darilbalde',3,3);const r=E.ownRws(c.state,d);assert(E.placeRws(c.state,r,4,4));c.exUseTactic({id:'isvara-assault'},d);assert.equal(E.distance(d,r),1);assert.equal(d.tempDamage,2)});
found('EX02 Permet Burst consumes Aerial Energy for allied attack and changes a Miss to Critical',()=>{const c=witchHarness(),a=c.unit('aerial',3,3),p=c.unit('pharact',3,4),e=c.unit('zaku-line',3,5);a.energy=1;let result=E.rollAttack(c.state,p,e,p.weapons[0],()=>0);let done=false;c.exPermet(p,e,p.weapons[0],result,()=>done=true);assert(done);assert.equal(a.energy,0);assert.equal(result.criticals,1)});
found('EX02 native Challenge changes the declared target before roll',()=>{const c=witchHarness(),a=c.unit('aerial',3,3),p=c.unit('pharact',3,4),e=c.unit('zaku-line',3,5);let targets=[p],done=false;c.exOfferChallenge(e,targets,()=>done=true);assert(done);assert.equal(targets[0],a);assert.equal(a.r,4);assert.equal(p.r,3)});

// RWS draft is UI-only; confirmation is the single commit point.
function rwsPreviewHarness(){const c=witchHarness();c.load('exSelectHex','exPickHex','exConfirmRwsMove','exAdjustRwsMove','exCancelRwsMove');return c;}
found('EX02 Direct Deploy: preview, change and cancel do not deploy, spend or trigger damage',()=>{
 const c=rwsPreviewHarness(),d=c.unit('darilbalde',3,3),r=E.ownRws(c.state,d);let spends=0,drones=0;c.exDroneResponse=()=>drones++;
 assert(c.exDirect(d,{name:'Direct'},()=>spends++));let choices=[...c.mode.targets].map(k=>c.state.board[k]);assert(choices.length>=2);
 assert(c.exPickHex(choices[0].q,choices[0].r));assert.equal(r.zone,'supply');assert.equal(spends,0);assert.equal(drones,0);
 assert(c.exAdjustRwsMove());assert.equal(c.mode.previewHex,null);assert(c.exPickHex(choices[1].q,choices[1].r));assert(c.exCancelRwsMove());assert.equal(c.mode,null);assert.equal(r.zone,'supply');assert.equal(spends,0);assert.equal(drones,0);
 assert(c.exDirect(d,{name:'Direct'},()=>spends++));assert(c.exPickHex(choices[1].q,choices[1].r));assert(c.exConfirmRwsMove());assert.equal(r.zone,'board');assert.equal(r.q,choices[1].q);assert.equal(r.r,choices[1].r);assert.equal(spends,1);assert.equal(drones,1);assert(!c.exConfirmRwsMove());assert(!c.exCancelRwsMove());
});
found('EX02 Reposition: change destination or cancel leaves the existing RWS unchanged until confirm',()=>{
 const c=rwsPreviewHarness(),a=c.unit('aerial',3,3),r=E.ownRws(c.state,a);assert(E.placeRws(c.state,r,3,4));let spends=0;c.exDirect(a,{name:'Direct'},()=>spends++);let choices=[...c.mode.targets].map(k=>c.state.board[k]);
 c.exPickHex(choices[0].q,choices[0].r);c.exPickHex(choices[1].q,choices[1].r);assert.equal(r.q,3);assert.equal(r.r,4);assert(c.exCancelRwsMove());assert.equal(spends,0);assert.equal(r.r,4);
 c.exDirect(a,{name:'Direct'},()=>spends++);c.exPickHex(choices[1].q,choices[1].r);assert(c.exConfirmRwsMove());assert.equal(r.q,choices[1].q);assert.equal(r.r,choices[1].r);assert.equal(spends,1);
});
found('EX02 Bit Assault: cancel before first confirmation, reselect later destinations without undoing committed moves',()=>{
 const c=rwsPreviewHarness(),a=c.unit('aerial',3,3),p=c.unit('pharact',5,5),r=E.ownRws(c.state,a),r2=E.ownRws(c.state,p);assert(E.placeRws(c.state,r,3,4));assert(E.placeRws(c.state,r2,5,4));let drones=0;c.exDroneResponse=(a,r,done)=>{drones++;done()};c.exAdjacentDamage=(a,r,i,l,done)=>done();
 const pick=(index=0)=>{let h=c.state.board[[...c.mode.targets][index]];c.exPickHex(h.q,h.r);return h;};
 c.exUseTactic({id:'bit-assault',name:'Bit Assault'},a);pick();assert(c.exCancelRwsMove());assert.equal(c.commits,undefined);assert.equal(r.r,4);assert.equal(r2.r,4);assert.equal(drones,0);
 c.exUseTactic({id:'bit-assault',name:'Bit Assault'},a);const h=pick();assert(c.exConfirmRwsMove());assert.equal(c.commits,1);assert.equal(r.q,h.q);assert.equal(r.r,h.r);assert(c.mode.required);pick();assert(c.exAdjustRwsMove());assert(!c.exCancelRwsMove());assert.equal(r2.r,4);const h2=pick(1);assert(c.exConfirmRwsMove());assert.equal(r2.q,h2.q);assert.equal(r2.r,h2.r);assert.equal(c.commits,1);assert.equal(drones,2);assert.equal(c.mode,null);
});
found('EX02 AI Direct still commits automatically, without entering a human preview',()=>{
 const c=rwsPreviewHarness(),a=c.unit('aerial',3,3),r=E.ownRws(c.state,a);c.isAiTeam=()=>true;let spends=0;assert(c.exDirect(a,{name:'Direct'},()=>spends++));assert.equal(r.zone,'board');assert.equal(spends,1);assert.equal(c.mode,null);
});

// RWS feedback and same-attack snapshots (including a primary RWS that returns to Supply).
function rwsSplashHarness(){const c=witchHarness();c.load('criticalEffectsActive','splashUnitTargets','planSplashDamage','resolveSplashDamage','reducedAttackDamage');return c;}
found('RWS feedback: Blocking BIT applies to all splash targets even if central BIT is destroyed first',()=>{
 const c=rwsSplashHarness(),a=c.unit('aerial',3,3),p=c.unit('pharact',2,2),enemy=c.unit('zaku-line',6,6),bit=E.ownRws(c.state,a),corax=E.ownRws(c.state,p);
 assert(E.placeRws(c.state,bit,3,4));assert(E.placeRws(c.state,corax,4,4));const g={id:'friendly-g',team:'fed',q:3,r:5,hp:1,maxHp:1};c.state.garrisons=[g];
 const w={effect:'splash',critical:'splashDamage1'},result={criticals:1},hp=a.hp,logs=[];c.addLog=x=>logs.push(x);
 const plan=c.planSplashDamage(enemy,bit,w,result,{});assert.equal(plan.entries.length,3);assert(plan.entries.every(x=>x.bitReduction===1));
 c.damageGarrison(enemy,bit,1,'Primary hit');assert.equal(bit.zone,'supply');let done=0;c.resolveSplashDamage(enemy,bit,w,result,{},()=>done++,plan);
 assert.equal(done,1);assert.equal(a.hp,hp);assert.equal(corax.zone,'board');assert.equal(g.hp,1);assert.equal(c.state.vp.zeon,2);assert.equal(logs.filter(x=>x.includes('Blocking BIT')).length,3);
});
found('RWS feedback: without BIT, Cracker splash defeats RWS and owner together and grants both VP',()=>{
 const c=rwsSplashHarness(),p=c.unit('pharact',3,3,1),enemy=c.unit('zaku-line',6,6),corax=E.ownRws(c.state,p);assert(E.placeRws(c.state,corax,4,4));
 const g={id:'friendly-g',team:'fed',q:3,r:4,hp:1,maxHp:1};c.state.garrisons=[g];const w={effect:'splash',critical:'splashDamage1'},result={criticals:1};
 const plan=c.planSplashDamage(enemy,g,w,result,{});assert.equal(plan.entries.length,2);c.damageGarrison(enemy,g,1,'Primary hit');c.resolveSplashDamage(enemy,g,w,result,{},()=>{},plan);
 assert.equal(p.zone,'reserve');assert.equal(corax.zone,'supply');assert.equal(c.state.vp.zeon,2+p.vp+2);
});
found('RWS feedback: Corax roll metadata/legend are per target and disappear after reposition',()=>{
 const c=witchHarness();c.load('sharedAoeDiceDisplay','diceTargetLegendHtml','escapeFxText');const a=c.unit('aerial',3,3),p=c.unit('pharact',2,3),e=c.unit('zaku-line',4,4),far=c.unit('zaku-enforcer',8,8),r=E.ownRws(c.state,p);assert(E.placeRws(c.state,r,4,3));
 const w=a.weapons[1];let result=E.attackResultFromDice(c.state,a,e,w,[3]);assert.equal(result.coraxAccuracy,1);assert.equal(result.hits,1);
 let display=c.sharedAoeDiceDisplay(a,w,[3],[e,far]);assert.equal(display.targets[0].coraxAccuracy,1);assert.equal(display.targets[1].coraxAccuracy,0);assert(c.diceTargetLegendHtml(display).includes('CORAX +1 PRÉC'));
 assert(E.placeRws(c.state,r,6,6));result=E.attackResultFromDice(c.state,a,e,w,[3]);assert.equal(result.coraxAccuracy,0);assert.equal(result.hits,0);
});
found('RWS feedback: status badge distinguishes friendly BIT and enemy Corax, updates on return',()=>{
 const c=harness({fed:'witch',zeon:'witch'});c.load('rwsTargetStatus','rwsStatusBadge');const a=c.unit('aerial-fed',3,3);const p=c.state.units.find(u=>u.team==='zeon'&&u.originalId==='pharact');assert(p);Object.assign(p,{zone:'board',q:6,r:6});const bit=E.ownRws(c.state,a),corax=E.ownRws(c.state,p);assert(E.placeRws(c.state,bit,3,4));assert(E.placeRws(c.state,corax,4,3));
 const status=c.rwsTargetStatus(a);assert.equal(status.bit,1);assert.equal(status.corax,1);assert(c.rwsStatusBadge(a,100,100).includes('BIT · CORAX'));E.returnRws(bit);assert(c.rwsStatusBadge(a,100,100).includes('VERROU CORAX'));E.returnRws(corax);assert.equal(c.rwsStatusBadge(a,100,100),'');
});
found('RWS feedback: confirmed Isvara move displays Response choice, logs damage and excludes non-Units',()=>{
 const c=rwsPreviewHarness(),d=c.unit('darilbalde',3,3),e=c.unit('zaku-line',3,5),r=E.ownRws(c.state,d);let label='',logs=[];c.addLog=x=>logs.push(x);c.exChoose=(side,choices,title,choose)=>{label=title;assert(choices.every(x=>x.weapons));choose(choices[0]);};const hp=e.hp;let commits=0;
 assert(c.exDirect(d,{name:'Direct'},()=>commits++));assert(c.exPickHex(3,4));assert.equal(e.hp,hp);assert(c.exConfirmRwsMove());assert.equal(commits,1);assert.equal(e.hp,hp-1);assert(label.includes('RÉACTION'));assert(logs.some(x=>x.includes('Beam Saber Drones · RÉACTION')));assert.equal(r.zone,'board');
});

found('Rules patch: Water accuracy stacks independently at both endpoints, in Engine and AI',()=>{
 const c=harness({fed:'white-devil',zeon:'rival'}),a=c.unit('wing-zero-ew',3,3),d=c.unit('gundam-epyon',3,4);const w={...a.weapons[0],strength:1};
 for(const [at,dt,expected] of [['ground','ground',0],['ground','water',-1],['water','ground',-1],['water','water',-2]]){
  c.state.board[E.key(a.q,a.r)].terrain=at;c.state.board[E.key(d.q,d.r)].terrain=dt;
  const result=E.attackResultFromDice(c.state,a,d,w,[5,6]);assert.equal(result.accuracy,expected);assert.equal(AI.attackOutcomeStats(c.state,a,d,w,E).accuracy,expected);assert.equal(result.hits,expected===-2?1:2);
 }
});
found('Rules patch: RWS Direct rejects Objective, Energy and Upgrade hexes',()=>{
 const c=rwsPreviewHarness(),a=c.unit('aerial',3,3),r=E.ownRws(c.state,a);const coords=E.neighbors(a.q,a.r).filter(([q,r])=>E.emptyHex(c.state,q,r));assert(coords.length>=3);
 const [x,y,z]=coords;const obj={id:'test-obj',q:x[0],r:x[1],owner:'zeon'},energy={q:y[0],r:y[1]},up={q:z[0],r:z[1],type:'shield'};c.state.objectives=[obj];c.state.energy=[energy];c.state.upgrades=[up];let commits=0;
 assert(c.exDirect(a,{name:'Direct'},()=>commits++));
 for(const [q,r0] of [x,y,z]){assert(!c.mode.targets.has(E.key(q,r0)));assert(!c.exPickHex(q,r0));assert(!E.placeRws(c.state,r,q,r0));assert(E.unitLandingHex(c.state,q,r0));}
 assert.equal(commits,0);assert.equal(r.zone,'supply');assert.equal(obj.owner,'zeon');assert.equal(c.state.energy.length,1);assert.equal(c.state.upgrades.length,1);assert.equal(a.energy,0);assert.equal(a.upgrades.shield,0);assert(!E.emptyHex(c.state,a.q,a.r));
});
found('Rules patch: Breaking Blow resolves against the original defender BEFORE Challenge swap',()=>{
 const c=harness({fed:'white-devil',zeon:'witch'}),a=c.unit('hero-gundam',3,5),d=c.unit('pharact',3,4),replacement=c.unit('aerial',3,3);d.upgrades.strength=1;replacement.upgrades.shield=1;c.state.activeUnitId=a.id;
 c.load('offerBeforeAttackRollTactics','destroyBreakingBlowUpgrades','afterUnitMove','resolveMovementResponses');c.totalUpgrades=u=>Object.values(u.upgrades).reduce((n,v)=>n+v,0);c.responseCardReady=(t,id)=>t==='fed'&&id==='breaking-blow';c.getTactic=(id,t)=>({id,ownerTeam:t});c.openResponse=(cards,play)=>play(cards[0]);c.chooseUpgradeForTactic=(side,t,label,next)=>{assert.equal(t,d);t.upgrades.strength--;next();};c.exChoose=(side,pairs,label,choose)=>{assert.equal(d.upgrades.strength,0);choose(pairs[0]);};
 const targets=[d],w={};let finished=false;c.offerBeforeAttackRollTactics(a,targets,w,ok=>{finished=ok;});assert(finished);assert.equal(targets[0],replacement);assert.equal(replacement.upgrades.shield,1);assert.equal(w.tacticStrengthBonus,2);
});
found('Rules patch: active defending side takes Before Attack Roll priority during Return Fire',()=>{
 const c=harness({fed:'white-devil',zeon:'witch'}),a=c.unit('hero-gundam',3,5),d=c.unit('pharact',3,4),replacement=c.unit('aerial',3,3);c.state.activeUnitId=d.id;replacement.upgrades.shield=1;
 c.load('offerBeforeAttackRollTactics','destroyBreakingBlowUpgrades','afterUnitMove','resolveMovementResponses');c.totalUpgrades=u=>Object.values(u.upgrades).reduce((n,v)=>n+v,0);c.responseCardReady=(t,id)=>t==='fed'&&id==='breaking-blow';c.getTactic=(id,t)=>({id,ownerTeam:t});c.openResponse=(cards,play)=>play(cards[0]);c.chooseUpgradeForTactic=(side,t,label,next)=>{assert.equal(t,replacement);t.upgrades.shield--;next();};c.exChoose=(side,pairs,label,choose)=>choose(pairs[0]);
 const targets=[d];let ok=false;c.offerBeforeAttackRollTactics(a,targets,{},v=>ok=v);assert(ok);assert.equal(targets[0],replacement);assert.equal(replacement.upgrades.shield,0);
});
found('Rules patch: Isvara Assault opens Iron Grip before granting the Damage buff',()=>{
 const c=witchHarness(),d=c.unit('darilbalde',3,3),enforcer=c.unit('zaku-enforcer',5,5),r=E.ownRws(c.state,d);assert(E.placeRws(c.state,r,4,4));const cells=E.neighbors(r.q,r.r).filter(([q,r])=>E.emptyHex(c.state,q,r)&&E.distance({q,r},enforcer)===1);assert(cells.length);c.state.activeUnitId=d.id;c.exSelectHex=(actor,opts,label,choose)=>choose({q:cells[0][0],r:cells[0][1]});c.inHand=(team,id)=>team===enforcer.team&&id==='iron-grip';let calls=0;const hp=d.hp;c.openResponse=(cards,play)=>{calls++;assert.equal(d.tempDamage||0,0);assert.equal(E.distance(d,enforcer),1);play(cards[0]);};c.exUseTactic({id:'isvara-assault',name:'Isvara Assault'},d);assert.equal(calls,1);assert.equal(d.hp,hp-3);assert.equal(d.tempDamage,2);
});
found('Rules patch: Challenge checks Iron Grip for BOTH swapped units, and destroyed replacement cancels attack',()=>{
 const c=witchHarness(),a=c.unit('aerial',3,3,3),d=c.unit('pharact',3,4),enforcer=c.unit('zaku-enforcer',3,5);c.state.activeUnitId=enforcer.id;
 c.load('offerBeforeAttackRollTactics');c.responseCardReady=()=>false;c.inHand=(team,id)=>team===enforcer.team&&id==='iron-grip';let responses=0;c.openResponse=(cards,play)=>{responses++;play(cards[0]);};
 const targets=[d];let completed=null;c.offerBeforeAttackRollTactics(enforcer,targets,{},v=>completed=v);assert.equal(responses,1);assert.equal(a.zone,'reserve');assert.equal(completed,false);assert.equal(targets.length,0);assert.equal(d.r,3);
 const c2=witchHarness(),a2=c2.unit('aerial',3,3),d2=c2.unit('pharact',3,4),en2=c2.unit('zaku-enforcer',3,2);c2.inHand=(team,id)=>team===en2.team&&id==='iron-grip';let calls=0;const hp=d2.hp;c2.openResponse=(cards,play)=>{calls++;play(cards[0]);};c2.exOfferChallenge(en2,[d2],()=>{});assert.equal(calls,1);assert.equal(d2.hp,hp-3);
});
found('Rules patch: Drive Them Back commits ordinary movement and finishes when no adjacent target exists',()=>{
 const c=harness({fed:'zeon',zeon:'fed'});c.load('useCommandTactic');const a=c.unit('zaku-enforcer',3,3),enemy=c.unit('gundam',10,10);c.state.activeUnitId=a.id;let committed=0,checked=0;c.markCommand=()=>committed++;c.afterUnitMove=(u,t,cb)=>{checked++;cb();};c.selectEnemy=(u,range,hint,callback)=>{assert.equal(E.distance(u,enemy)>1,true);return false;};c.startMove=(n,t,l,cb,opts)=>{assert.equal(n,2);assert.equal(opts.destinationFilter,undefined);assert.equal(opts.allowStay,false);a.r++;cb(true);return true;};c.useCommandTactic({id:'drive-them-back'});assert.equal(committed,1);assert.equal(checked,1);assert.equal(a.r,4);assert.equal(c.mode,null);
});

// EX-01 functional regression coverage.
function unicornHarness(enemy='witch'){
 const c=harness({fed:'unicorn',zeon:enemy});c.load('uniBlitz','uniSupply','uniRescuePath','uniUpgradeChoice','uniCommandIssue','uniUseTactic','uniTransfer','exEnemyScore');c.totalUpgrades=u=>Object.values(u.upgrades||{}).reduce((a,b)=>a+b,0);c.exChoose=(side,choices,label,choose,skip)=>choices.length?choose(choices[0]):skip?.();c.markCommand=()=>c.commits=(c.commits||0)+1;c.isAiTeam=()=>true;c.A={chooseUpgrade:()=> 'shield'};return c;
}
found('EX01 deck and mirror team: three cards per side and unique unit identities',()=>{
 const s=E.setupGame(()=>.5,{fed:'unicorn',zeon:'unicorn'});assert.equal(s.units.length,6);assert.equal(new Set(s.units.map(u=>u.id)).size,6);for(const side of ['fed','zeon']){assert.equal(s.hands[side].length,3);assert.equal(s.tacticDecks[side].length,6);assert.equal(new Set([...s.hands[side],...s.tacticDecks[side]]).size,9);}
});
found('EX01 upgrade-based weapon bonuses and dynamic Hover',()=>{
 const c=unicornHarness(),u=c.unit('unicorn-gundam',3,3),d=c.unit('delta-plus',4,4),t=c.unit('torohachi',2,2),e=c.unit('aerial',4,5);u.upgrades={shield:2,speed:2,strength:2};t.upgrades.shield=5;assert.equal(E.upgradeCriticalDamage(u,u.weapons[1]),4);assert.equal(E.upgradeCriticalDamage(t,t.weapons[0]),4);assert(!E.hasHover(d));d.upgrades.speed=2;assert(E.hasHover(d));assert.equal(E.rollAttack(c.state,d,e,d.weapons[1],()=>.9).dice.length,8);d.upgrades.speed=0;assert(!E.hasHover(d));d.temporaryHover=true;assert(E.hasHover(d));
});
found('EX01 Blitzing Slash counts enemies along route including endpoint once, spends Energy once',()=>{
 const c=unicornHarness(),d=c.unit('delta-plus',3,3),e=c.unit('aerial',4,4),p=c.unit('pharact',9,9),r=E.ownRws(c.state,p);assert(E.placeRws(c.state,r,5,4));const g={id:'enemy-g',team:'zeon',q:3,r:5,hp:1};c.state.garrisons=[g];const path=[{q:3,r:3},{q:3,r:4},{q:4,r:5},{q:3,r:4}];const expected=E.pathAdjacentTargets(path,[e,r,g]);assert.equal(expected.length,3);d.energy=2;const hits=[];c.exDeal=(a,t,n,l,cb)=>{hits.push(t.id);assert.equal(n,1);cb();};let done=0;c.uniBlitz(d,path,()=>done++);assert.equal(done,1);assert.equal(d.energy,1);assert.equal(new Set(hits).size,3);assert.equal(hits.length,3);
});
found('EX01 Critical Rescue resolves all unique Garrison targets along movement and Supply per rescue',()=>{
 const c=unicornHarness(),t=c.unit('torohachi',3,3);const path=[{q:3,r:3},{q:3,r:4},{q:4,r:5},{q:3,r:4}];c.state.garrisons=[{id:'g1',team:'fed',q:3,r:5,hp:1},{id:'g2',team:'fed',q:4,r:4,hp:1},{id:'g3',team:'zeon',q:5,r:4,hp:1}];let done=0;c.uniRescuePath(t,path,()=>done++);assert.equal(done,1);assert.equal(c.state.garrisons.length,1);assert.equal(t.upgrades.shield,2);assert.equal(c.state.vp.fed,2*D.rules.rescue.vp);
});
found('EX01 Grunts Guard covers Garrison and RWS but only one defender, and is suppressed by enemy Unicorn',()=>{
 const c=unicornHarness(),a=c.unit('aerial',3,3),d=c.unit('delta-plus',3,4);const g={id:'g',team:'fed',q:4,r:4,hp:1};const r={id:'r',team:'fed',entityType:'rws',vp:2,zone:'board',hp:1};c.load('offerQuickBlock');c.responseCardReady=(t,id)=>id==='grunts-guard';c.getTactic=id=>({id,name:'Grunt’s Guard'});c.openResponse=(cards,play)=>play(cards[0]);const reductions={};let done=0;c.offerQuickBlock(a,[g,r,d].map(target=>({target,result:{damage:4}})),reductions,()=>done++);assert.equal(done,1);assert.equal(Object.values(reductions).length,1);assert.equal(Object.values(reductions)[0],4);assert(E.gruntEligible(a,g));assert(E.gruntEligible(a,r));assert(!E.gruntEligible(a,{vp:10}));assert(E.responsesBlocked(c.unit('unicorn-gundam',2,2),[a],'zeon'));
});
found('EX01 Swift Appropriation can transfer just Energy; Full System Burn requires Londo Bell',()=>{
 const c=unicornHarness(),d=c.unit('delta-plus',3,3),t=c.unit('torohachi',3,4),u=c.unit('unicorn-gundam',4,4);t.energy=1;const before=d.energy;c.uniUseTactic({id:'swift-appropriation',name:'Swift'},d);assert.equal(t.energy,0);assert.equal(d.energy,before+1);assert.equal(c.commits,1);c.uniUseTactic({id:'full-system-burn',name:'Burn'},t);assert.equal(c.commits,1);assert(!E.hasHover(t));c.uniUseTactic({id:'full-system-burn',name:'Burn'},u);assert.equal(u.movementBonus,3);assert(E.hasHover(u));assert.equal(c.commits,2);
});
found('EX01 Target Reacquisition rerolls misses only and draws for three dice',()=>{
 const c=unicornHarness(),a=c.unit('unicorn-gundam',3,3),d=c.unit('aerial',3,4),w=a.weapons[0];c.state.hands.fed.push('target-reacquisition');c.responseCardReady=(t,id)=>id==='target-reacquisition';c.getTactic=id=>({id});c.openResponse=(cards,play)=>play(cards[0]);c.Math.random=()=>.99;const result=E.attackResultFromDice(c.state,a,d,w,[1,2,3,10]);const n=c.state.hands.fed.length;let done=0;c.uniReacquisition(a,d,w,result,()=>done++);assert.equal(done,1);assert.deepEqual(Array.from(result.dice),[10,10,10,10]);assert.equal(c.state.hands.fed.length,n+1);
});
found('EX01 Newtype Destroyer response scope suppresses only opposing team and is released after attack',()=>{
 const c=unicornHarness(),u=c.unit('unicorn-gundam',3,3),e=c.unit('aerial',3,4);let done=0;const options=c.uniScopedOptions(e,[u],{onComplete:()=>done++});assert(c.uniCombatBlocked('zeon'));assert(!c.uniCombatBlocked('fed'));options.onComplete();options.onComplete();assert.equal(done,1);assert(!c.uniCombatBlocked('zeon'));
});

// Delta Plus movement and Blitzing Slash are independent: choose the destination
// normally, or explicitly opt into route planning before the same move preview.
function deltaMovementHarness(){
 const c=unicornHarness();c.isAiTeam=()=>false;c.load('beginAdjustableMovement','openMovementDraft','cancelMovementDraft','commitMovementDraft','startMoveFor','completeMove','uniRouteTargets','uniCanPlanBlitz','uniRouteMode','uniRefreshPath','uniPathClick','uniPathConfirm','uniChooseRoute','afterUnitMove','resolveMovementResponses','modeUnit');
 const d=c.unit('delta-plus',3,3),e=c.unit('aerial',5,4);c.state.activeUnitId=d.id;d.energy=0;c.exChoose=(side,choices,label,choose,skip)=>skip?.();return {c,d,e};
}
found('Delta Plus normal Move and Dash use the full legal destination area even without Energy',()=>{
 const {c,d}=deltaMovementHarness();for(const type of ['advance','dash']){const allowance=3,legal=E.reachable(c.state,d,allowance),before=d.nextAt;assert(c.beginAdjustableMovement(d,allowance,type==='dash'?2:0,type==='dash'?'Dash':'Advance',type,type==='dash'));assert.equal(c.mode.type,'move');assert.equal(c.mode.targets.size,legal.size);assert(!c.uniCanPlanBlitz(d,c.mode));const [q,r]=E.fromKey([...legal.keys()][0]);c.completeMove(q,r);assert(c.movementDraft.placed);assert.equal(d.nextAt,before);assert.equal(d.energy,0);assert(c.cancelMovementDraft());assert.equal(d.q,3);assert.equal(d.r,3);}
});
found('Delta Plus normal route is cheapest, never optimized for enemy damage even with Energy',()=>{
 const {c,d}=deltaMovementHarness();d.energy=2;assert(c.beginAdjustableMovement(d,4,0,'Advance','advance',false));assert.equal(c.mode.type,'move');assert(c.uniCanPlanBlitz(d,c.mode));const legal=E.reachable(c.state,d,4);for(const [k,cost] of legal){const [q,r]=E.fromKey(k),path=c.uniChooseRoute(d,c.mode,q,r);assert(path);let last;for(let i=1;i<path.length;i++){last=E.pathSteps(c.state,d,path.slice(0,i),4).find(h=>h.q===path[i].q&&h.r===path[i].r);assert(last);}assert.equal(last.cost,cost);assert(last.canEnd);}
});
found('Delta Plus optional chosen route preserves preview and uses actual route on commit',()=>{
 const {c,d,e}=deltaMovementHarness();d.energy=2;assert(c.beginAdjustableMovement(d,4,0,'Advance','advance',false));c.uniRouteMode(d,c.mode);assert.equal(c.mode.type,'uni-path');const h=c.mode.steps.find(h=>c.mode.original.targets.has(E.key(h.q,h.r)));assert(h);c.uniPathClick(h.q,h.r);assert(c.mode.canEnd);const route=JSON.stringify(c.mode.path);c.uniPathConfirm();assert(c.movementDraft.placed);assert.equal(JSON.stringify(c.movementDraft.path),route);assert.equal(d.energy,2);assert.equal(c.mode,null);let checked=0;c.uniBlitz=(u,path,done)=>{assert.equal(JSON.stringify(path),route);checked++;done();};c.commitMovementDraft();assert.equal(checked,1);assert.equal(c.movementDraft,null);
});
found('Delta Plus can pick up Energy before choosing Blitzing Slash; declining leaves Energy intact',()=>{
 const {c,d,e}=deltaMovementHarness();const legal=E.reachable(c.state,d,4);const target=[...legal.keys()].map(k=>{const [q,r]=E.fromKey(k);return {q,r};}).find(h=>E.distance(h,e)===1);assert(target);c.state.energy=[target];assert(c.beginAdjustableMovement(d,4,0,'Advance','advance',false));assert(c.uniCanPlanBlitz(d,c.mode));c.completeMove(target.q,target.r);assert.equal(d.energy,0);let prompts=0;c.exChoose=(side,choices,label,choose,skip)=>{assert(label.includes('Blitzing Slash'));prompts++;skip();};c.commitMovementDraft();assert.equal(prompts,1);assert.equal(d.energy,1);assert.equal(c.state.energy.length,0);
});
found('Delta Plus tactic move uses ordinary targeting while explicit Critical Rescue still tracks path',()=>{
 const {c,d}=deltaMovementHarness();d.energy=1;assert(c.startMoveFor(d,2,0,'Test Move',()=>{}));assert.equal(c.mode.type,'move');assert(c.startMoveFor(d,5,0,'Critical Rescue',()=>{},{pathTracking:true}));assert.equal(c.mode.type,'uni-path');
});
found('Delta Plus can exit optional route planning without cancelling its original move',()=>{
 const {c,d}=deltaMovementHarness();d.energy=1;c.load('uniPathNormal');assert(c.beginAdjustableMovement(d,3,0,'Advance','advance',false));const original=c.mode;c.uniRouteMode(d,original);c.uniPathClick(c.mode.steps[0].q,c.mode.steps[0].r);c.uniPathNormal();assert.equal(c.mode,original);assert.equal(d.q,3);assert.equal(d.r,3);assert(!c.movementDraft.placed);
});
found('Delta Plus AI without Energy uses a cheapest legal route, not an attack detour',()=>{
 const {c,d}=deltaMovementHarness();c.isAiTeam=()=>true;assert(c.startMoveFor(d,4,0,'Advance',()=>{}));const legal=E.reachable(c.state,d,4);for(const [k,cost] of legal){const [q,r]=E.fromKey(k),path=c.uniChooseRoute(d,c.mode,q,r);let last;for(let i=1;i<path.length;i++){last=E.pathSteps(c.state,d,path.slice(0,i),4).find(h=>h.q===path[i].q&&h.r===path[i].r);assert(last);}assert.equal(last.cost,cost);}
});

function losAttackHarness(){
 const c=harness({fed:'unicorn',zeon:'witch'});
 c.load('attackLosBlockedTargets','attackLosWarningMarker','beginAttackFor','handleHexClick','modeUnit','usesSpecialAoeLine');
 const a=c.unit('unicorn-gundam',4,4),d=c.unit('darilbalde',4,2);
 c.state.activeUnitId=a.id;c.state.board[E.key(4,4)].elevation=2;c.state.board[E.key(4,3)].elevation=2;c.state.board[E.key(4,2)].elevation=1;
 c.attackTargetingBusy=false;c.aiPerforming=false;c.renderBoard=()=>{};c.renderActions=()=>{};
 return {c,a,d,w:a.weapons[1]};
}
found('Unicorn can preview Beam Magnum when Darilbalde is the only enemy and LOS is blocked',()=>{
 const {c,a,d,w}=losAttackHarness();assert(!E.hasLineOfSight(c.state,a,d));assert(c.beginAttackFor(a,w));assert.equal(c.mode.targets.size,0);assert(c.mode.losBlockedTargets.has(E.key(d.q,d.r)));assert(!c.mode.required);
});
found('Clicking a LOS-blocked target only displays a warning; it does not declare or spend an attack',()=>{
 const {c,a,d,w}=losAttackHarness();let declared=0;c.beginAttackFor(a,w,{onDeclare:()=>declared++});const before=JSON.stringify(c.state.activation),tl=a.nextAt,hp=d.hp;
 c.handleHexClick(d.q,d.r);assert.equal(c.mode.losWarningKey,E.key(d.q,d.r));assert.equal(c.mode.type,'attack');assert.equal(declared,0);assert.equal(JSON.stringify(c.state.activation),before);assert.equal(a.nextAt,tl);assert.equal(d.hp,hp);assert.match(c.attackLosWarningMarker(50,50),/LdV BLOQUÉE/);
});
found('A legal target remains attackable alongside a blocked target',()=>{
 const {c,a,d,w}=losAttackHarness();const other=c.unit('aerial',4,5);let attacked=0;c.SFX.unlock=()=>{};c.resolveAttack=(u,t,weapon)=>{assert.equal(t.id,other.id);attacked++;};assert(c.beginAttackFor(a,w));assert(c.mode.targets.has(E.key(other.q,other.r)));assert(c.mode.losBlockedTargets.has(E.key(d.q,d.r)));c.handleHexClick(d.q,d.r);c.handleHexClick(other.q,other.r);assert.equal(attacked,1);assert.equal(c.mode,null);
});
found('Ignore LOS weapons do not flag blocked targets and out-of-range targets are not flagged',()=>{
 const {c,a,d,w}=losAttackHarness();assert(c.beginAttackFor(a,{...w,ignoreLos:true}));assert(c.mode.targets.has(E.key(d.q,d.r)));assert.equal(c.mode.losBlockedTargets.size,0);c.mode=null;assert(!c.beginAttackFor(a,{...w,range:1}));assert.equal(c.mode,null);
});
found('AI and required attacks retain the no-legal-target exit',()=>{
 const {c,a,w}=losAttackHarness();assert(!c.beginAttackFor(a,w,{required:true}));assert.equal(c.mode,null);c.isAiTeam=()=>true;assert(!c.beginAttackFor(a,w));assert.equal(c.mode,null);
});
found('Engagement-only restriction is not reported as LOS blocked',()=>{
 const {c,a,d,w}=losAttackHarness();c.state.board[E.key(4,3)].elevation=0;const adjacent=c.unit('aerial',4,5);c.state.board[E.key(adjacent.q,adjacent.r)].elevation=2;assert(E.hasLineOfSight(c.state,a,d));assert(c.beginAttackFor(a,w));assert(!c.mode.targets.has(E.key(d.q,d.r)));assert(!c.mode.losBlockedTargets.has(E.key(d.q,d.r)));
});
found('Garrison and RWS targets can be flagged as LOS blocked',()=>{
 const {c,a,d,w}=losAttackHarness();d.zone='reserve';const g={id:'los-g',team:'zeon',q:4,r:2,hp:1};c.state.garrisons=[g];assert(c.beginAttackFor(a,w));assert(c.mode.losBlockedTargets.has(E.key(4,2)));c.state.garrisons=[];c.mode=null;c.state.rws=[{id:'los-rws',zone:'board',team:'zeon',q:4,r:2,hp:1}];assert(c.beginAttackFor(a,w));assert(c.mode.losBlockedTargets.has(E.key(4,2)));
});

found('Blocked ordinary Advance and Dash keep command menu open and consume nothing',()=>{
 const {c,d}=deltaMovementHarness();for(const [q,r] of E.neighbors(d.q,d.r))c.state.board[E.key(q,r)].elevation=8;
 const before=JSON.stringify(c.state.activation),tl=d.nextAt;let logs=0;c.addLog=()=>logs++;c.menuOpen=false;
 for(const type of ['advance','dash']){assert(!c.beginAdjustableMovement(d,2,2,type,type,type==='dash'));assert.equal(c.mode,null);assert.equal(c.movementDraft,null);assert(c.menuOpen);assert.equal(d.nextAt,tl);assert.equal(JSON.stringify(c.state.activation),before);}
 assert.equal(logs,2);
});
found('Command menu disables blocked Move/Dash but allows Advance to clear Slow',()=>{
 const {c,d}=deltaMovementHarness();for(const [q,r] of E.neighbors(d.q,d.r))c.state.board[E.key(q,r)].elevation=8;
 c.load('renderActions');c.amuroAvailable=()=>false;const menu={innerHTML:'',classList:{toggle(){}},querySelectorAll:()=>[]};c.$=()=>menu;c.positionCommandMenu=()=>{};c.canUndoAdvance=()=>false;c.dashBonus=()=>0;c.hasOwnGarrisonInRange=()=>false;c.attackPrepCommandExpired=()=>false;c.commandEnergyLabel=()=>'';c.canUseCommandAbilityFromMenu=()=>true;c.isUsed=()=>false;c.menuOpen=true;
 c.renderActions();assert.match(menu.innerHTML,/data-menu-action="advance" disabled/);assert.match(menu.innerHTML,/data-menu-action="dash" disabled/);assert.match(menu.innerHTML,/AUCUNE CASE LÉGALE/);
 d.statuses.slow=true;c.renderActions();assert.doesNotMatch(menu.innerHTML,/data-menu-action="advance" disabled/);assert.match(menu.innerHTML,/RETIRER RALENTI/);
});
found('AI Strength uses exact Engine dice count including weapon Tactic bonus',()=>{
 const c=harness(),a=c.unit('hero-gundam',0,0),d=c.unit('zaku-enforcer',0,1);a.upgrades.strength=1;a.tempStrength=1;
 const w={id:'test',strength:1,range:3,timeline:2,tacticStrengthBonus:2};assert.equal(AI.attackOutcomeStats(c.state,a,d,w,E).dice,5);assert.equal(AI.attackOutcomeStats(c.state,a,d,w,E).dice,E.rollAttack(c.state,a,d,w,()=>.5).dice.length);
});
found('AI flat Damage bonus matches Engine including a missed attack and negative bonus clamp',()=>{
 const c=harness(),a=c.unit('hero-gundam',0,0),d=c.unit('zaku-enforcer',0,1);const w={id:'test',strength:1,range:3,timeline:2};const baseline=AI.attackOutcomeStats(c.state,a,d,w,E);
 for(const bonus of [1,2,-1]){const weapon={...w,flatDamageBonus:bonus};const s=AI.attackOutcomeStats(c.state,a,d,weapon,E);assert(Math.abs(s.expectedIncoming-baseline.expectedIncoming-Math.max(0,bonus))<1e-9);assert.equal(E.rollAttack(c.state,a,d,weapon,()=>0).damage,Math.max(0,bonus));}
});
found('Tactic card label and confirmation share eligibility checks, including unit-only restrictions',()=>{
 const c=harness({fed:'fed',zeon:'zeon'});c.load('getTactic','tacticOwner','inHand','isUsed','commandTacticIssue','tacticPlayIssue','renderHand','handleTactic','exUnitId');const a=c.unit('gundam',0,0),b=c.unit('guntank',0,1);c.state.hands.fed=['entrenched-position'];c.state.activeUnitId=a.id;c.matchMode='2p';c.factionForSide=()=> 'fed';const nodes={};c.$=id=>nodes[id]??=( {innerHTML:'',textContent:'',querySelectorAll:()=>[]} );let confirm;c.showCard=(card,note,cb)=>confirm=cb;
 c.renderHand();assert.match(nodes['#tactic-hand'].innerHTML,/VOIR · INDISPONIBLE/);c.handleTactic('entrenched-position');assert.equal(confirm,null);
 c.state.activeUnitId=b.id;c.renderHand();assert.match(nodes['#tactic-hand'].innerHTML,/VOIR · CONFIRMER/);c.handleTactic('entrenched-position');assert.equal(typeof confirm,'function');
 c.state.activation.tacticUsed.fed=true;c.renderHand();assert.match(nodes['#tactic-hand'].innerHTML,/VOIR · INDISPONIBLE/);c.handleTactic('entrenched-position');assert.equal(confirm,null);
});

// ST-01 independent common pool: 3 faction cards + 6 distinct random cards.
function st01Rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
function st01FullDeck(s,side){return [...s.hands[side],...s.tacticDecks[side],...s.retiredTactics[side]];}
found('ST01 pool contains 12 unique common cards and six distinct team base cards',()=>{
 const white=['epic-shot','sacrificial-overload','iron-blooded-tenacity'],rival=['crimson-execution','war-edge','claiming-vengeance'];
 assert.deepEqual(D.tacticDecks['white-devil'],white);assert.deepEqual(D.tacticDecks.rival,rival);
 assert.equal(D.st01CommonPool.length,12);assert.equal(new Set([...D.st01CommonPool,...white,...rival]).size,18);
 for(const faction of ['white-devil','rival']){assert.equal(E.tacticCardIds(faction).length,15);assert.equal(E.tacticDeckSize(faction),9);for(const id of D.st01CommonPool)assert(E.tacticCardIds(faction).includes(id));}
 for(const id of [...white,...rival,...D.st01CommonPool]){const cards=D.tactics.filter(c=>c.id===id);assert.equal(cards.length,1);assert(cards[0].textEn);assert(fs.existsSync(base+cards[0].card));}
});
found('ST01 randomized decks retain base, draw six unique pool cards, and shuffle all nine',()=>{
 const selections=new Set(),orders=new Set(),initialBaseCounts=new Set(),appearances=new Set();let overlap=false,different=false;
 for(let seed=1;seed<=1000;seed++){
  const factions=seed%2?{fed:'white-devil',zeon:'rival'}:{fed:'rival',zeon:'white-devil'};
  const s=E.setupGame(st01Rng(seed),factions),pools=[];
  for(const side of ['fed','zeon']){
   const faction=factions[side],cards=st01FullDeck(s,side),baseCards=D.tacticDecks[faction],common=cards.filter(id=>D.st01CommonPool.includes(id));
   assert.equal(s.hands[side].length,3);assert.equal(s.tacticDecks[side].length,6);assert.equal(new Set(cards).size,9);assert.equal(common.length,6);assert(baseCards.every(id=>cards.includes(id)));assert(cards.every(id=>E.tacticCardIds(faction).includes(id)));
   selections.add(common.slice().sort().join('|'));orders.add(cards.join('|'));initialBaseCounts.add(s.hands[side].filter(id=>baseCards.includes(id)).length);common.forEach(id=>appearances.add(id));pools.push(common);
  }
  const n=pools[0].filter(id=>pools[1].includes(id)).length;overlap||=n>0;different||=n<6;
 }
 assert(selections.size>500);assert(orders.size>1000);assert.equal(appearances.size,12);assert.equal(initialBaseCounts.size,4);assert(overlap&&different);
});
found('Both ST01 sides can draw the exact same six common cards and retire them independently',()=>{
 const s=E.setupGame(()=>.5,{fed:'white-devil',zeon:'rival'});
 const common=side=>st01FullDeck(s,side).filter(id=>D.st01CommonPool.includes(id)).sort();assert.deepEqual(common('fed'),common('zeon'));
 const same=common('fed')[0];for(const side of ['fed','zeon']){if(!s.hands[side].includes(same)){s.tacticDecks[side]=s.tacticDecks[side].filter(id=>id!==same);s.hands[side].push(same);}}
 assert(E.retireTacticCard(s,'fed',same));assert(s.usedTactics.has('fed:'+same));assert(!s.usedTactics.has('zeon:'+same));assert(s.hands.zeon.includes(same));assert(E.retireTacticCard(s,'zeon',same));assert(s.retiredTactics.fed.includes(same)&&s.retiredTactics.zeon.includes(same));
});
found('Later phases draw from the original nine cards and do not resample the common pool',()=>{
 const s=E.setupGame(st01Rng(42),{fed:'rival',zeon:'white-devil'});
 const original=Object.fromEntries(['fed','zeon'].map(side=>[side,st01FullDeck(s,side).slice().sort()]));
 for(const side of ['fed','zeon'])E.retireTacticCard(s,side,s.hands[side][0]);
 s.phase=2;E.dealTacticHands(s,()=>{throw Error('Unexpected shuffle');});
 for(const side of ['fed','zeon']){assert.equal(s.hands[side].length,5);assert.equal(s.tacticDecks[side].length,3);assert.deepEqual(st01FullDeck(s,side).sort(),original[side]);}
 s.phase=3;E.dealTacticHands(s,()=>{throw Error('Unexpected shuffle');});
 for(const side of ['fed','zeon']){assert.equal(s.hands[side].length,8);assert.equal(s.tacticDecks[side].length,0);assert.deepEqual(st01FullDeck(s,side).sort(),original[side]);}
});
found('Real common Response eligibility and consumption are scoped by side, including identical card ids',()=>{
 const c=harness({fed:'white-devil',zeon:'rival'});c.factionForSide=side=>c.state.factions[side];c.load('factionHasTactic','getTactic','tacticOwner','inHand','isUsed','responseCardReady','useResponse');
 for(const id of D.st01CommonPool){for(const side of ['fed','zeon']){c.state.hands[side]=[id];assert(c.responseCardReady(side,id));assert.equal(c.getTactic(id,side).ownerTeam,side);}}
 c.state.hands.fed=['neutralize'];c.state.hands.zeon=['neutralize'];c.useResponse(c.getTactic('neutralize','fed'));assert(!c.responseCardReady('fed','neutralize'));assert(c.responseCardReady('zeon','neutralize'));c.useResponse(c.getTactic('neutralize','zeon'));assert(!c.responseCardReady('zeon','neutralize'));
 c.state.activation.tacticUsed.fed=false;c.state.hands.fed=['war-edge'];assert(!c.responseCardReady('fed','war-edge'));assert(!c.responseCardReady('fed','quick-block'));
});
found('Both factions can use formerly opposite-faction Command cards and AI scores them',()=>{
 const c=harness({fed:'white-devil',zeon:'rival'});c.load('getTactic','tacticOwner','commandTacticIssue','useCommandTactic');c.exUnitId=u=>u.originalId||u.id;
 const hero=c.unit('hero-gundam',0,0,2),vidar=c.unit('gundam-vidar',0,1,2);
 for(const unit of [hero,vidar]){c.state.activeUnitId=unit.id;const card=c.getTactic('field-engineers',unit.team);c.state.hands[unit.team]=[card.id];assert.equal(c.commandTacticIssue(card,unit),'');assert.equal(AI.chooseCommandTactic(c.state,unit,D,E)?.id,card.id);c.useCommandTactic(card);assert.equal(unit.hp,Math.min(unit.maxHp,6));const power=c.getTactic('renewed-power',unit.team);c.state.hands[unit.team]=[power.id];assert.equal(c.commandTacticIssue(power,unit),'');assert.equal(AI.chooseCommandTactic(c.state,unit,D,E)?.id,power.id);const before=unit.upgrades.strength;c.useCommandTactic(power);assert.equal(unit.upgrades.strength,before+1);}
});
found('Non-ST01 factions retain their fixed decks and Crimson Execution remains available to ZEON',()=>{
 for(const faction of ['fed','zeon','witch','unicorn','gqx','secret']){assert.deepEqual(E.buildTacticDeck(faction,st01Rng(12)).sort(),D.tacticDecks[faction].slice().sort());assert.equal(E.tacticDeckSize(faction),D.tacticDecks[faction].length);}
 assert(E.tacticCardIds('zeon').includes('crimson-execution'));assert(!E.tacticCardIds('zeon').includes('neutralize'));assert(!E.tacticCardIds('witch').includes('breaking-blow'));
});
found('Rival Breaking Blow and White Devil Neutralize resolve together through actual Response eligibility',()=>{
 const c=harness({fed:'white-devil',zeon:'rival'});c.factionForSide=side=>c.state.factions[side];c.load('factionHasTactic','getTactic','tacticOwner','inHand','isUsed','responseCardReady','useResponse','destroyUpgradeToken','chooseUpgradeForTactic','destroyBreakingBlowUpgrades','offerBeforeAttackRollTactics');
 c.A=AI;c.isAiTeam=()=>true;c.totalUpgrades=u=>Object.values(u.upgrades||{}).reduce((a,b)=>a+b,0);const a=c.unit('gundam-vidar',0,0),d=c.unit('hero-gundam',0,1);c.state.activeUnitId=a.id;a.upgrades.strength=1;d.upgrades.shield=1;
 c.state.hands.fed=['neutralize'];c.state.hands.zeon=['breaking-blow'];c.openResponse=(cards,play,skip,context)=>{const card=cards.find(x=>AI.shouldUseResponse(x,context));card?play(card):skip();};
 const w={};let complete=false;c.offerBeforeAttackRollTactics(a,[d],w,ok=>complete=ok);assert(complete);assert.equal(w.tacticStrengthBonus,2);assert.equal(w.neutralizeReductionByTarget[d.id],2);assert.equal(a.upgrades.strength,0);assert.equal(d.upgrades.shield,0);assert(c.state.usedTactics.has('fed:neutralize'));assert(c.state.usedTactics.has('zeon:breaking-blow'));
});
found('Rival Strikethrough and White Devil Quick Block resolve together using actual side ownership',()=>{
 const c=harness({fed:'white-devil',zeon:'rival'});c.factionForSide=side=>c.state.factions[side];c.load('factionHasTactic','getTactic','tacticOwner','inHand','isUsed','responseCardReady','useResponse','offerStrikethrough','offerQuickBlock');c.isAiTeam=()=>true;c.openResponse=(cards,play,skip,context)=>{const card=cards.find(x=>AI.shouldUseResponse(x,context));card?play(card):skip();};
 const a=c.unit('gundam-vidar',0,0),d=c.unit('hero-gundam',0,1,5);c.A=AI;c.state.activeUnitId=a.id;c.state.hands.fed=['quick-block'];c.state.hands.zeon=['strikethrough'];const result={damage:4},w={},reductions={};
 c.offerStrikethrough(a,[d],w,result,()=>{});c.offerQuickBlock(a,[{target:d,result}],reductions,()=>{});assert.equal(result.damage,5);assert.equal(w.flatDamageBonus,1);assert.equal(reductions[d.id],3);assert(c.state.usedTactics.has('fed:quick-block'));assert(c.state.usedTactics.has('zeon:strikethrough'));
});
found('Ghost Step cannot be confirmed with no legal destination, but remains playable once a hex opens',()=>{
 const c=harness({fed:'white-devil',zeon:'rival'});c.load('getTactic','tacticOwner','inHand','isUsed','commandTacticIssue','tacticPlayIssue','renderHand','handleTactic','exUnitId');
 const a=c.unit('hero-gundam',0,0),enemy=c.unit('gundam-vidar',0,1);c.state.activeUnitId=a.id;c.state.hands.fed=['ghost-step'];c.state.board[E.key(0,0)].terrain='water';
 c.matchMode='2p';c.factionForSide=()=> 'white-devil';const nodes={};c.$=id=>nodes[id]??={innerHTML:'',textContent:'',querySelectorAll:()=>[]};let confirm;c.showCard=(card,note,cb)=>confirm=cb;
 assert.equal(E.reachable(c.state,a,2).size,0);c.renderHand();assert.match(nodes['#tactic-hand'].innerHTML,/VOIR · INDISPONIBLE/);c.handleTactic('ghost-step');assert.equal(confirm,null);assert(c.state.hands.fed.includes('ghost-step'));
 c.state.board[E.key(0,0)].terrain='ground';assert(E.reachable(c.state,a,2).size>0);c.renderHand();assert.match(nodes['#tactic-hand'].innerHTML,/VOIR · CONFIRMER/);c.handleTactic('ghost-step');assert.equal(typeof confirm,'function');
});
found('AI Command selection falls back to the next eligible card instead of abandoning the entire hand',()=>{
 const c=harness({fed:'white-devil',zeon:'rival'});const a=c.unit('hero-gundam',0,0,2);c.unit('gundam-vidar',0,1);c.state.activeUnitId=a.id;c.state.hands.fed=['field-engineers','armor-upgrade','limiter-release'];
 assert.equal(AI.chooseCommandTactic(c.state,a,D,E).id,'field-engineers');assert.equal(AI.chooseCommandTactic(c.state,a,D,E,card=>card.id!=='field-engineers').id,'armor-upgrade');assert.equal(AI.chooseCommandTactic(c.state,a,D,E,()=>false),null);
});
found('All 146 unit, tactic and RWS card paths and their unit/RWS icons resolve after asset reorganization',()=>{
 const cards=[...D.units,...D.tactics,...Object.values(D.rwsTypes)];assert.equal(cards.length,146);assert.equal(new Set(cards.map(c=>c.card)).size,146);
 for(const card of cards){assert(fs.existsSync(base+card.card),card.card);if(card.icon)assert(fs.existsSync(base+card.icon),card.icon);}
 for(const side of ['red','blue'])for(const kind of ['base','garrison'])assert(fs.existsSync(base+`assets/tokens/${kind}-${side}.webp`));
 for(const kind of ['shield','speed','strength','fracture','slow','disarm','energy','mystery'])assert(fs.existsSync(base+`assets/tokens/${kind}.webp`));
});
found('Every supported ordered team matchup initializes on both maps with valid decks, unique unit ids and side-owned RWS',()=>{
 const original=D.map;let count=0;
 try{for(const map of Object.values(D.maps).filter(m=>!m.carriers)){D.map=map;for(const fed of Object.keys(D.teams))for(const zeon of Object.keys(D.teams)){
  if(fed===zeon&&!['witch','unicorn'].includes(fed))continue;if(D.teams[fed].custom||D.teams[zeon].custom||D.teams[fed].builderOnly||D.teams[zeon].builderOnly)continue;
  const s=E.setupGame(st01Rng(++count),{fed,zeon});assert.equal(s.units.length,6);assert.equal(new Set(s.units.map(u=>u.id)).size,6);
  for(const side of ['fed','zeon']){const faction=s.factions[side],deck=st01FullDeck(s,side);assert.equal(deck.length,E.tacticDeckSize(faction));assert.equal(new Set(deck).size,deck.length);assert(deck.every(id=>E.tacticCardIds(faction).includes(id)));assert.equal(s.hands[side].length,3);assert.equal(s.units.filter(u=>u.team===side).length,3);}
  for(const rws of s.rws)assert(s.units.some(u=>u.id===rws.ownerId&&u.team===rws.team));
  assert(s.garrisons.every(g=>E.inBounds(g.q,g.r)));assert(s.objectives.every(o=>E.inBounds(o.q,o.r)));
 }}}finally{D.map=original;}assert.equal(count,58*Object.values(D.maps).filter(m=>!m.carriers).length);
});

// Beta15.3: scenario-specific objectives, action timing, and download archive.
function azureHarness(factions={fed:'white-devil',zeon:'zeon'}){
 const previous=D.map;D.map=D.maps['azure-fang'];let c;try{c=harness(factions);}finally{D.map=previous;}
 // The existing engine derives geometry from the selected map; these tests use interior cells common to both maps.
 c.state.objectives=[{id:'obj-1',number:1,q:0,r:1,owner:null,carrierId:null,vp:5},{id:'obj-2',number:2,q:0,r:3,owner:null,carrierId:null,vp:5}];return c;
}
found('Beta15.3 Sleeping Leviathan official objective coordinates and VP',()=>{
 const previous=D.map;D.map=D.maps['sleeping-leviathan'];try{const s=E.setupGame(()=>.5);assert.deepEqual(s.objectives.map(o=>[o.number,o.q,o.r,o.vp]),[[1,8,8,5],[2,6,5,5],[3,1,6,8],[4,13,6,8]]);s.objectives[0].owner='fed';s.objectives[2].owner='fed';s.objectives[3].owner='zeon';E.scoreObjectives(s);assert.deepEqual(s.vp,{fed:13,zeon:8});E.scoreObjectives(s);assert.deepEqual(s.vp,{fed:26,zeon:16});}finally{D.map=previous;}
});
found('Beta15.3 Azure Fang does not contest, adjacent cannot pick up, exact tile ignores enemies',()=>{
 const c=azureHarness(),u=c.unit('wing-zero-ew',0,0),enemy=c.unit('zaku-line',1,0);assert.equal(E.pickupObjective(c.state,u),null);assert.equal(E.contestObjectives(c.state,u).length,0);u.r=1;const o=E.pickupObjective(c.state,u);assert(o);assert.equal(o.owner,'fed');assert.equal(o.carrierId,u.id);assert.equal(E.carriedObjective(c.state,enemy),null);E.scoreObjectives(c.state);assert.equal(c.state.vp.fed,5);
});
found('Beta15.3 Azure Fang one per unit, movement sync, drop and pickup by enemy',()=>{
 const c=azureHarness(),u=c.unit('wing-zero-ew',0,1),enemy=c.unit('zaku-line',1,0);const o=E.pickupObjective(c.state,u);u.r=3;E.syncObjective(c.state,u);assert.equal(o.r,3);assert.equal(E.pickupObjective(c.state,u),null);assert.equal(c.state.objectives[1].owner,null);E.dropObjective(c.state,u);assert.equal(o.owner,null);assert.equal(o.carrierId,null);enemy.r=3;enemy.q=0;assert.equal(E.pickupObjective(c.state,enemy),o);assert.equal(o.owner,'zeon');
});
found('Azure Fang: a crate is picked up only by choice after a committed Advance (sheet: the unit can pick it up); the AI still picks it up; Undo restores position and objective',()=>{
 const c=azureHarness();c.load('clearAdvanceUndo','captureAdvanceUndo','canUndoAdvance','undoAdvanceMove','commitMovementDraft');c.afterUnitMove=(u,t,cb)=>cb?.();const u=c.unit('wing-zero-ew',0,1);c.state.activeUnitId=u.id;c.movementDraft={unitId:u.id,origin:{q:0,r:0,zone:'board'},placed:true,cost:0,label:'Advance',movementType:'advance',primaryAction:false,activationBefore:{advanced:false,actionUsed:false,timelineSpent:0}};c.commitMovementDraft(()=>{});assert.equal(E.carriedObjective(c.state,u),null,'no automatic pickup for a player');assert(E.pickupObjective(c.state,u),'menu action picks it up');assert(E.carriedObjective(c.state,u));assert(c.undoAdvanceMove());assert.equal(u.r,0);assert.equal(E.carriedObjective(c.state,u),null);assert.equal(c.state.objectives[0].owner,null);assert.equal(c.state.objectives[0].r,1);
});
found('Azure Fang: a committed Dash drops the carried crate at the starting hex; the AI picks up a different crate at the destination',()=>{
 const c=azureHarness();c.load('clearAdvanceUndo','captureAdvanceUndo','commitMovementDraft');c.isAiTeam=()=>true;c.afterUnitMove=(u,t,cb)=>cb?.();const u=c.unit('wing-zero-ew',0,1);c.state.activeUnitId=u.id;const o=E.pickupObjective(c.state,u);u.r=3;c.movementDraft={unitId:u.id,origin:{q:0,r:1,zone:'board'},placed:true,cost:2,label:'Dash',movementType:'dash',primaryAction:true,activationBefore:{advanced:true,actionUsed:false,timelineSpent:0}};c.commitMovementDraft();assert.equal(o.r,1);assert.equal(o.carrierId,null);assert.equal(E.carriedObjective(c.state,u).number,2);
});
found('Beta15.3 Push drops at starting hex and does not pick up destination crate',()=>{
 const c=azureHarness();c.load('beginPushDirection','afterUnitMove','resolveMovementResponses');const a=c.unit('hero-gundam',0,0),d=c.unit('zaku-line',0,1);const o=E.pickupObjective(c.state,d);c.state.objectives[1].r=2;c.beginPushDirection(a,d,1);c.mode.callback(c.mode.pushOptions.find(x=>x.q===0&&x.r===2));assert.equal(d.r,2);assert.equal(o.r,1);assert.equal(o.owner,null);assert.equal(E.carriedObjective(c.state,d),null);assert.equal(c.state.objectives[1].owner,null);
});
found('Beta15.3 Pull drops at starting hex and Pull 0 preserves carried crate',()=>{
 const c=azureHarness();c.load('beginPullToward','afterUnitMove','resolveMovementResponses');const a=c.unit('hero-gundam',0,0),d=c.unit('zaku-line',0,3);const o=E.pickupObjective(c.state,d);c.beginPullToward(a,d);c.mode.stopCallback();assert.equal(E.carriedObjective(c.state,d),o);const dest=E.pullDirectionOptions(c.state,a,d).find(x=>x.q===0&&x.r===2);assert(dest);c.beginPullToward(a,d);c.mode.callback(dest);assert.equal(d.r,2);assert.equal(o.r,3);assert.equal(o.owner,null);
});
found('Beta15.3 defeat drops objective at defeat hex and removes it from phase VP',()=>{
 const c=azureHarness(),u=c.unit('wing-zero-ew',0,1);const o=E.pickupObjective(c.state,u);u.hp=0;assert(E.defeatUnit(c.state,u,'zeon'));assert.equal(o.owner,null);assert.equal(o.r,1);assert.equal(o.carrierId,null);E.scoreObjectives(c.state);assert.equal(c.state.vp.fed,0);
});
found('Beta15.3 Claiming Vengeance after all misses steals carried objective regardless of damage',()=>{
 const c=azureHarness({fed:'rival',zeon:'white-devil'});c.load('offerClaimingVengeanceObjective','offerAfterAttackRollTactics','runDeferredDisarm');const a=c.unit('gundam-vidar',0,0),d=c.unit('hero-gundam',0,1);c.isAiTeam=()=>true;const o=E.pickupObjective(c.state,d);const w=D.tactics.find(x=>x.id==='claiming-vengeance').weapon;const result=E.rollAttack(c.state,a,d,w,()=>0);assert.equal(result.damage,0);let called=0;c.offerAfterAttackRollTactics(a,d,w,result,{},()=>called++);assert.equal(called,1);assert.equal(o.carrierId,a.id);assert.equal(o.owner,'fed');assert.equal(o.r,0);assert.equal(E.carriedObjective(c.state,d),null);assert.equal(d.hp,d.maxHp);
});
found('Beta15.3 Claiming Vengeance cannot acquire a second crate and AI values eligible steal',()=>{
 const c=azureHarness({fed:'rival',zeon:'white-devil'});const a=c.unit('gundam-vidar',0,1),d=c.unit('hero-gundam',0,3);const first=E.pickupObjective(c.state,a),second=E.pickupObjective(c.state,d);assert(first&&second);assert.equal(E.objectiveCandidates(c.state,a,d).length,0);E.dropObjective(c.state,a);assert(E.objectiveCandidates(c.state,a,d).includes(second));c.state.hands.fed=['claiming-vengeance'];assert(AI.tacticAttacksFrom(c.state,a,D,E).some(x=>x.target.id===d.id));
});
found('Beta15.3 AI prefers exact unclaimed crate tile, weights Leviathan 8 VP objectives',()=>{
 const c=azureHarness(),u=c.unit('wing-zero-ew',0,0);assert.equal(AI.objectiveOpportunityAt(c.state,u,0,0,D,E).score,0);assert.equal(AI.objectiveOpportunityAt(c.state,u,0,1,D,E).action,'capture');assert(AI.positionScore(c.state,u,0,1,D,E)>AI.positionScore(c.state,u,0,0,D,E));c.state.scenarioId='sleeping-leviathan';const o=c.state.objectives[0];o.vp=5;const low=AI.objectiveOpportunityAt(c.state,u,0,1,D,E).score;o.vp=8;assert(AI.objectiveOpportunityAt(c.state,u,0,1,D,E).score>low);
});
found('Beta15.3 card ZIP includes the 74 official cards',()=>{
 const Z=require(base+'card-download.js'),paths=Z.cardPaths(D);assert.equal(paths.length,74);assert.equal(paths.filter(p=>p.includes('/units/')).length,18);assert.equal(paths.filter(p=>p.includes('/tactics/')).length,53);assert.equal(paths.filter(p=>p.includes('/rws/')).length,3);assert(paths.every(p=>fs.existsSync(base+p)&&!p.includes('/secret/')&&!p.includes('/gqx/')));assert.equal(Z.crc32(new TextEncoder().encode('123456789')),0xcbf43926);
});

// AI tuning: reproduce the flat long-range movement scores and resource waste.
found('AI Vidar advances toward distant supply crates on Normal and Hard, not idle Energize',()=>{
 for(const aiMode of ['normal','hard']){
  const c=azureHarness({fed:'rival',zeon:'white-devil'});c.state.aiMode=aiMode;
  const a=c.unit('gundam-vidar',0,0),enemy=c.unit('hero-gundam',10,8);
  c.state.objectives=[{id:'obj-1',q:9,r:8,owner:null,carrierId:null,vp:5}];
  c.A=AI;c.state.activeUnitId=a.id;c.AI_PACE={between:0};c.scheduleAiCallback=cb=>cb();c.aiPreferredTargetKey=null;
  let selected=false;c.startMove=(allowance,cost,label)=>{selected=true;assert.equal(label,'Advance');return true;};c.load('aiAdvance');
  c.aiAdvance(a,()=>{});assert(selected);const [q,r]=E.fromKey(c.aiPreferredTargetKey);assert(E.reachable(c.state,a,3).has(c.aiPreferredTargetKey));assert(E.distance({q,r},c.state.objectives[0])<E.distance(a,c.state.objectives[0]));
 }
});
found('AI Vidar pursues enemy carrier when no loose supply remains',()=>{
 const c=azureHarness({fed:'rival',zeon:'white-devil'}),a=c.unit('gundam-vidar',0,0),d=c.unit('hero-gundam',10,8);
 c.state.objectives=[{id:'obj-1',q:d.q,r:d.r,owner:d.team,carrierId:d.id,vp:5}];
 const best=AI.chooseMove(c.state,a,E.reachable(c.state,a,3).keys(),D,E,true);assert(E.distance(best,d)<E.distance(a,d));
});
found('AI keeps situational tactics on a healthy safe unit and still heals significant damage',()=>{
 const c=azureHarness({fed:'rival',zeon:'white-devil'}),a=c.unit('gundam-vidar',0,0);
 c.state.hands.fed=['armor-upgrade','field-engineers','renewed-power'];assert.equal(AI.chooseCommandTactic(c.state,a,D,E),null);
 a.hp-=4;assert.equal(AI.chooseCommandTactic(c.state,a,D,E).id,'field-engineers');
});
found('AI Attack tactic has a card opportunity cost and Claiming Vengeance still prioritizes a steal',()=>{
 const c=azureHarness({fed:'rival',zeon:'white-devil'}),a=c.unit('gundam-vidar',0,0),d=c.unit('hero-gundam',0,1);
 c.state.hands.fed=['claiming-vengeance'];c.state.objectives=[];
 const ordinary=AI.chooseAttack(c.state,a,D,E);assert(ordinary);assert(AI.tacticAttacksFrom(c.state,a,D,E)[0].score<ordinary.score);
 c.state.objectives=[{id:'obj-1',q:d.q,r:d.r,owner:d.team,carrierId:d.id,vp:5}];assert(AI.tacticAttacksFrom(c.state,a,D,E)[0].score>AI.chooseAttack(c.state,a,D,E).score);
});
found('AI holds damage response against overkill or absorbed damage, uses it to save a unit or score a kill',()=>{
 const c=azureHarness({fed:'rival',zeon:'white-devil'}),a=c.unit('gundam-vidar',0,0),d=c.unit('hero-gundam',0,1,5);
 const v=(damage,delta)=>AI.damageCardValue(d,damage,delta,E,c.state);
 assert(!AI.shouldUseResponse({id:'strikethrough'},{strikethroughValue:v(7,1)}));assert(AI.shouldUseResponse({id:'strikethrough'},{strikethroughValue:v(4,1)}));
 assert(!AI.shouldUseResponse({id:'quick-block'},{blockValue:v(12,-3)}));assert(AI.shouldUseResponse({id:'quick-block'},{blockValue:v(5,-3)}));
 d.upgrades.shield=3;assert(!AI.shouldUseResponse({id:'quick-block'},{blockValue:v(2,-3)}));
});
found('AI conserves Limiter Release against a nearly certain ordinary kill',()=>{
 const c=azureHarness({fed:'rival',zeon:'white-devil'}),a=c.unit('gundam-vidar',0,0),d=c.unit('hero-gundam',0,1,1),w=a.weapons[1];
 const value=AI.attackBoostValue(c.state,a,[d],w,E,3);assert(!AI.shouldUseResponse({id:'limiter-release'},{attackBoostValue:value}));
 d.hp=d.maxHp;assert(AI.shouldUseResponse({id:'limiter-release'},{attackBoostValue:AI.attackBoostValue(c.state,a,[d],w,E,3)}));
});

// HARD strategic layer: board-visible projected scoring, no changes to NORMAL.
found('HARD projects both sides phase VP, including Leviathan weighted flags and no loose supply VP',()=>{
 const c=azureHarness({fed:'rival',zeon:'white-devil'}),u=c.unit('gundam-vidar',0,1),d=c.unit('hero-gundam',0,3);
 E.pickupObjective(c.state,u);E.pickupObjective(c.state,d);c.state.vp={fed:20,zeon:10};c.state.phase=2;c.state.round=9;c.state.aiMode='hard';c.state.aiTweaks=['primary','cards','target','position'];
 let p=AI.strategicContext(c.state,'fed',E);assert.equal(p.projected.fed,25);assert.equal(p.projected.zeon,15);assert.equal(p.posture,'defend');assert.equal(p.remaining,1);assert(p.urgency>.8);
 E.dropObjective(c.state,u);p=AI.strategicContext(c.state,'fed',E);assert.equal(p.projected.fed,20);assert.equal(p.posture,'defend');
 c.state.scenarioId='sleeping-leviathan';c.state.objectives[0].owner='zeon';c.state.objectives[0].vp=8;c.state.objectives[1].vp=5;c.state.vp={fed:12,zeon:12};p=AI.strategicContext(c.state,'fed',E);assert.equal(p.projected.zeon,25);assert.equal(p.posture,'attack');
});
found('HARD all crates carried and no garrisons: trailing Vidar closes on enemy carriers; leading distant noncarrier need not chase',()=>{
 const c=azureHarness({fed:'rival',zeon:'white-devil'}),a=c.unit('gundam-vidar',0,0),d=c.unit('hero-gundam',10,8),b=c.unit('wing-zero-ew',12,9);
 c.state.objectives=[{id:'o1',q:d.q,r:d.r,owner:d.team,carrierId:d.id,vp:5},{id:'o2',q:b.q,r:b.r,owner:b.team,carrierId:b.id,vp:5}];c.state.aiMode='hard';c.state.aiTweaks=['primary','cards','target','position'];c.state.phase=2;c.state.round=8;c.state.vp={fed:0,zeon:10};
 const reachable=E.reachable(c.state,a,3);let best=AI.chooseMove(c.state,a,reachable.keys(),D,E,true);assert(E.distance(best,d)<E.distance(a,d));
 c.state.vp={fed:30,zeon:0};best=AI.chooseMove(c.state,a,reachable.keys(),D,E,true);assert.equal(best.q,a.q);assert.equal(best.r,a.r);
});
found('HARD leading supply carrier chooses retreat over moving closer to enemy; no dash dropping the flag',()=>{
 const c=azureHarness({fed:'rival',zeon:'white-devil'}),a=c.unit('gundam-vidar',4,4),d=c.unit('hero-gundam',4,7);
 c.state.objectives=[{id:'o1',q:a.q,r:a.r,owner:a.team,carrierId:a.id,vp:5}];c.state.aiMode='hard';c.state.aiTweaks=['primary','cards','target','position'];c.state.phase=2;c.state.round=9;c.state.vp={fed:15,zeon:0};
 const best=AI.chooseMove(c.state,a,E.reachable(c.state,a,3).keys(),D,E,true);assert(E.distance(best,d)>E.distance(a,d));
 assert.notEqual(AI.strategicPrimary(c.state,a,null,{q:1,r:1,score:1000},0,D,E),'dash');
});
found('HARD focus target is shared and favors weakened enemy, prioritizes enemy carrier when trailing',()=>{
 const c=azureHarness({fed:'rival',zeon:'white-devil'}),a=c.unit('gundam-vidar',4,4),ally=c.unit('gundam-epyon',3,4),d=c.unit('hero-gundam',4,5,1),b=c.unit('wing-zero-ew',5,5);
 c.state.aiMode='hard';c.state.aiTweaks=['primary','cards','target','position'];c.state.phase=2;c.state.round=9;c.state.objectives=[];c.state.vp={fed:0,zeon:10};assert.equal(AI.strategicContext(c.state,a.team,E).focus.id,d.id);assert.equal(AI.chooseAttack(c.state,a,D,E).target.id,d.id);
 d.hp=d.maxHp;c.state.objectives=[{id:'o1',q:b.q,r:b.r,owner:b.team,carrierId:b.id,vp:5}];assert.equal(AI.strategicContext(c.state,ally.team,E).focus.id,b.id);
});
found('HARD late phase preserves safe carrier tactics and weighs a legal Claiming Vengeance steal',()=>{
 const c=azureHarness({fed:'rival',zeon:'white-devil'}),a=c.unit('gundam-vidar',0,0),d=c.unit('hero-gundam',0,1);c.state.aiMode='hard';c.state.aiTweaks=['primary','cards','target','position'];c.state.phase=2;c.state.round=10;c.state.vp={fed:0,zeon:10};c.state.objectives=[{id:'o1',q:d.q,r:d.r,owner:d.team,carrierId:d.id,vp:5}];c.state.hands.fed=['claiming-vengeance'];const choice=AI.tacticAttacksFrom(c.state,a,D,E)[0];assert(choice.score>AI.chooseAttack(c.state,a,D,E).score);assert.notEqual(AI.strategicPrimary(c.state,a,choice,{q:1,r:0,score:1000},0,D,E),'dash');
 c.state.objectives=[{id:'o1',q:a.q,r:a.r,owner:a.team,carrierId:a.id,vp:5}];c.state.vp={fed:20,zeon:0};d.q=10;d.r=8;c.state.hands.fed=['thrust-boosters','armor-upgrade'];c.state.activation.advanced=true;assert.equal(AI.chooseCommandTactic(c.state,a,D,E),null);
});
found('Unit draft deck: 9 distinct cards, all legal for the drafted trio, signatures first, original team cards preferred',()=>{
 const c=harness();c.load('draftDeck');
 for(const [units,origin] of [[['gundam-vidar','wing-zero-ew','hero-gundam'],'rival'],[['gundam','guncannon','wing-zero-ew'],'fed'],[['gundam-epyon','red-comet-zaku','barbatos-lupus-rex'],'white-devil']]){
  const ids=units;assert(ids.every(id=>D.units.some(u=>u.id===id)));
  const deck=c.draftDeck(ids,origin);assert.equal(deck.length,9,origin);assert.equal(new Set(deck).size,9);
  for(const id of deck)assert(E.tacticAllowedForSquad(D.tactics.find(card=>card.id===id),ids),id);
  const sig=D.tactics.filter(card=>E.tacticRequirement(card).type==='signature'&&E.tacticAllowedForSquad(card,ids)).map(card=>card.id);
  for(const id of sig.slice(0,9))assert(deck.includes(id),'signature '+id);
 }
});
found('HARD default = NORMAL + tempo: same choices except a heavier Timeline cost on attacks; legacy groups only on request',()=>{
 const c=azureHarness({fed:'rival',zeon:'white-devil'}),a=c.unit('gundam-vidar',0,0),d=c.unit('hero-gundam',0,1);c.state.objectives=[];
 const normal=AI.attacksFrom(c.state,a,D,E);c.state.aiMode='hard';const hard=AI.attacksFrom(c.state,a,D,E);
 assert(normal.length&&normal.length===hard.length);
 for(const h of hard){const n=normal.find(x=>x.weapon.id===h.weapon.id&&x.target.id===h.target.id);assert(n);assert(Math.abs((n.score-h.score)-h.weapon.timeline*4)<1e-6,h.weapon.id);}
 assert(AI.hardOn(c.state,'tempo'));for(const f of ['primary','cards','target','position','lookahead','dumb'])assert(!AI.hardOn(c.state,f),f);
 c.state.aiTweaks=['target'];assert(AI.hardOn(c.state,'target')&&!AI.hardOn(c.state,'tempo'));
 c.state.aiMode='normal';assert(!AI.hardOn(c.state,'tempo'));
});
found('HARD primary can reposition instead of low-value attack but respects a high-value finish; NORMAL opts out',()=>{
 const c=azureHarness({fed:'rival',zeon:'white-devil'}),a=c.unit('gundam-vidar',0,0),d=c.unit('hero-gundam',0,1);c.state.aiMode='hard';c.state.aiTweaks=['primary','cards','target','position'];c.state.objectives=[];const dash={q:1,r:0,score:100};
 assert.equal(AI.strategicPrimary(c.state,a,{score:10,killChance:0,target:d},dash,0,D,E),'dash');assert.equal(AI.strategicPrimary(c.state,a,{score:10,killChance:.9,target:d},dash,0,D,E),null);c.state.aiMode='normal';assert.equal(AI.strategicPrimary(c.state,a,{score:10,killChance:0,target:d},dash,0,D,E),null);
});
found('HARD actual primary chooses Energize instead of dropping a safe carried crate',()=>{
 const c=azureHarness({fed:'rival',zeon:'white-devil'}),a=c.unit('gundam-vidar',0,1),d=c.unit('hero-gundam',10,8);E.pickupObjective(c.state,a);c.state.objectives=[c.state.objectives[0],{id:'o2',q:d.q,r:d.r,owner:d.team,carrierId:d.id,vp:5}];c.state.aiMode='hard';c.state.aiTweaks=['primary','cards','target','position'];c.state.phase=2;c.state.round=9;c.state.vp={fed:30,zeon:0};c.state.activeUnitId=a.id;c.A=AI;c.dashBonus=()=>0;c.AI_PACE={between:0};c.scheduleAiCallback=cb=>cb();let acted=null;c.handleAction=x=>acted=x;c.aiFinishTurn=()=>{};c.startMove=()=>{throw Error('carrier must not Dash');};c.load('aiTakePrimary');c.aiTakePrimary(a);assert.equal(acted,'energize');assert(E.carriedObjective(c.state,a));
});
found('HARD coordination assigns a nearby unladen ally to threatened carrier; choice uses no private hand',()=>{
 const c=azureHarness({fed:'rival',zeon:'white-devil'}),a=c.unit('gundam-vidar',4,4),escort=c.unit('gundam-epyon',3,2),d=c.unit('hero-gundam',4,8);c.state.objectives=[{id:'o1',q:a.q,r:a.r,owner:a.team,carrierId:a.id,vp:5},{id:'o2',q:d.q,r:d.r,owner:d.team,carrierId:d.id,vp:5}];c.state.aiMode='hard';c.state.aiTweaks=['primary','cards','target','position'];c.state.phase=2;c.state.round=8;c.state.vp={fed:20,zeon:0};
 const opts=E.reachable(c.state,escort,3);const best=AI.chooseMove(c.state,escort,opts.keys(),D,E,true);assert(E.distance(best,a)<=E.distance(escort,a));
 const before=JSON.stringify(best);Object.defineProperty(c.state.hands,'zeon',{get(){throw Error('AI read opponent hand');}});assert.equal(JSON.stringify(AI.chooseMove(c.state,escort,opts.keys(),D,E,true)),before);
});

// Beta15.4 rules compliance additions.
found('Initial cross-team TL tie rolls D10, rerolls a tie, and preserves initiative',()=>{
 const c=harness({fed:'witch',zeon:'witch'});let seq=[.4,.4,.1,.9],n=0;const roll=E.rollInitialInitiative(c.state,()=>seq[n++]);assert.equal(roll.winner,'zeon');assert.equal(roll.rolls.length,2);assert.equal(E.chooseNextUnit(c.state).team,'zeon');assert.equal(E.rollInitialInitiative(c.state,()=>{throw Error('reroll after decision')}),roll);c.state.lastActivatedTeam='zeon';assert.equal(E.chooseNextUnit(c.state).team,'fed');
});
found('Initial initiative is not always Player 1 across both mirror match teams',()=>{
 for(const faction of ['witch','unicorn']){let wins={fed:0,zeon:0};for(let i=0;i<100;i++){const c=harness({fed:faction,zeon:faction});const roll=E.rollInitialInitiative(c.state,st01Rng(i*1234567+48291));wins[roll.winner]++;assert.equal(E.chooseNextUnit(c.state).team,roll.winner);}assert(wins.fed>30&&wins.zeon>30,JSON.stringify(wins));console.log('  '+faction+' initiative '+JSON.stringify(wins));}
});
found('Initial same-team TL stack can be ordered by player and retained after setup',()=>{
 const c=harness({fed:'fed',zeon:'witch'});c.load('chooseInitialStackOrder');c.state.units.filter(u=>u.team==='fed').forEach(u=>u.nextAt=2);c.exChoose=(side,choices,label,choose)=>{assert.equal(side,'fed');assert(label.includes('ORDRE DE LA PILE'));choose(choices.at(-1));};let done=0;c.chooseInitialStackOrder(()=>done++);assert.equal(done,1);const units=c.state.units.filter(u=>u.team==='fed').sort((a,b)=>a.timelineSeq-b.timelineSeq);assert.equal(units[0].id,'guntank');c.state.currentTick=2;c.state.lastActivatedTeam='zeon';assert.equal(E.chooseNextUnit(c.state).id,units[0].id);
});
found('Full System Burn adds 3 to Advance but not ordinary Dash in player/AI paths',()=>{
 const {c,d}=deltaMovementHarness();d.movementBonus=3;d.temporaryHover=true;c.dashBonus=()=>0;for(const h of Object.values(c.state.board)){h.terrain='ground';h.elevation=0;}c.state.objectives=[];c.state.garrisons=[];const dash=E.reachable(c.state,d,D.rules.dash.distance),advance=E.reachable(c.state,d,D.rules.advance.distance+d.movementBonus);assert.equal(Math.max(...[...dash.keys()].map(k=>{const [q,r]=E.fromKey(k);return E.distance(d,{q,r});})),2);assert.equal(Math.max(...[...advance.keys()].map(k=>{const [q,r]=E.fromKey(k);return E.distance(d,{q,r});})),6);assert(!/dash\.distance\s*\+\s*dashBonus\(unit\)\s*\+\s*\(unit\.movementBonus/.test(src));
});
found('Challenge accepts a Garrison or RWS defender and refuses non-unit swap onto another token',()=>{
 const c=witchHarness(),a=c.unit('aerial',3,3),enemy=c.unit('zaku-line',3,5);c.state.objectives=[];const g={id:'g',team:a.team,q:3,r:4,hp:1,maxHp:1};c.state.garrisons=[g];const targets=[g];assert(E.challengePairs(c.state,targets,a.team,true).length);c.exOfferChallenge(enemy,targets,()=>{});assert.equal(targets[0],a);assert.equal(g.r,3);assert.equal(a.r,4);c.state.garrisons=[];a.q=3;a.r=3;const p=c.unit('pharact',4,4),r=E.ownRws(c.state,p);assert(E.placeRws(c.state,r,3,4));const targets2=[r];assert(E.challengePairs(c.state,targets2,a.team,true).length);c.state.energy=[{q:3,r:3}];assert.equal(E.challengePairs(c.state,targets2,a.team,true).length,0);c.state.energy=[];c.exOfferChallenge(enemy,targets2,()=>{});assert.equal(targets2[0],a);assert.equal(r.r,3);assert.equal(a.r,4);
});
found('Garrison and RWS attack redirects to replacement Unit flow without charging again',()=>{
 for(const kind of ['garrison','rws']){const c=harness({fed:'white-devil',zeon:'witch'}),a=c.unit('hero-gundam',3,5),d=c.unit('aerial',3,3);c.state.objectives=[];c.load('resolveGarrisonAttack','resolveAttack','consumeCriticalOverdrive');const g=kind==='garrison'?{id:'g',team:'zeon',q:3,r:4,hp:1,maxHp:1}:E.ownRws(c.state,d);if(kind==='garrison')c.state.garrisons=[g];else assert(E.placeRws(c.state,g,3,4));let called=0,rolled=0;c.playAttackTargetingFx=o=>o.onComplete();c.offerBeforeAttackRollTactics=(attacker,targets,weapon,cb)=>{called++;E.swapChallenge(d,g);targets[0]=d;cb(true);};c.showAttackDiceRoll=()=>{rolled++;};const tl=a.nextAt;c.resolveGarrisonAttack(a,g,a.weapons[0]);assert.equal(called,1);assert.equal(rolled,1);assert.equal(c.pendingAttack.defender,d);assert.equal(a.nextAt,tl+a.weapons[0].timeline);assert.equal(g.hp,1);}
});
found('Enemy Isvara Beam Saber Drones choice belongs to its side and can be declined',()=>{
 const c=harness({fed:'witch',zeon:'witch'});c.load('exDroneResponse','exEnemyScore');c.state.objectives=[];const a=c.unit('aerial-fed',3,3),d=c.unit('darilbalde-zeon',4,4),r=E.ownRws(c.state,d);assert(E.placeRws(c.state,r,3,4));let done=0;c.exChoose=(side,targets,label,choose,skip)=>{assert.equal(side,'zeon');assert(targets.includes(a));assert.equal(typeof skip,'function');skip();};const hp=a.hp;c.exDroneResponse(a,r,()=>done++);assert.equal(a.hp,hp);assert.equal(done,1);
});
found('Shackle Claw can choose stay without spending Timeline or triggering movement',()=>{
 const c=witchHarness(),a=c.unit('darilbalde',3,3),d=c.unit('zaku-line',3,5);let done=0;c.state.activeUnitId=a.id;c.load('offerWeaponAfterRollEffectCore','startMoveFor','completeMove');c.state.objectives=[];c.state.energy=[{q:a.q,r:a.r}];c.afterUnitMove=(u,t,cb,moved)=>{assert(!moved);cb();};const tl=a.nextAt;c.offerWeaponAfterRollEffectCore(a,d,a.weapons[0],()=>done++);assert(c.mode.allowStay&&c.mode.required);assert(c.mode.targets.size>0);c.completeMove(a.q,a.r);assert.equal(done,1);assert.equal(a.nextAt,tl);assert.equal(a.energy,0);assert.equal(c.state.energy.length,1);assert.equal(c.mode,null);
});
found('Isvara Assault lands on and collects Energy or Upgrade tokens despite RWS Empty Hex rule',()=>{
 for(const kind of ['energy','upgrades']){const c=witchHarness(),d=c.unit('darilbalde',3,3),r=E.ownRws(c.state,d);c.state.objectives=[];assert(E.placeRws(c.state,r,4,4));const [q,x]=E.neighbors(r.q,r.r).find(([q,r])=>E.unitLandingHex(c.state,q,r));c.state[kind]=[{q,r:x,type:'strength'}];c.exSelectHex=(actor,cells,label,choose)=>{assert(cells.some(h=>h.q===q&&h.r===x));choose({q,r:x});};c.exUseTactic({id:'isvara-assault',name:'Isvara Assault'},d);assert.equal(c.state[kind].length,0);assert.equal(kind==='energy'?d.energy:d.upgrades.strength,1);assert.equal(d.tempDamage,2);}
});
found('Breast Fire five-hex pattern matches the printed custom diagram in all six rotations and AI',()=>{
 const c=harness({fed:'secret',zeon:'fed'}),u=c.unit('mazinger-z',5,5);c.load('twinBusterRawPattern');const w=u.weapons[1];for(let rotation=0;rotation<6;rotation++){const pattern=c.twinBusterRawPattern(u,rotation,w);assert.equal(pattern.length,5);assert.equal(new Set(pattern.map(h=>E.key(h.q,h.r))).size,5);assert.equal(pattern.filter(h=>E.distance(u,h)===1).length,2);}assert(/\["warEdge","breastFire"\]\.includes\(weapon\?\.aoe\)/.test(fs.readFileSync(base+'ai.js','utf8')));
});
found('Operation Lockdown: official token counts, objective values, impassable terrain blocks movement (except Hover transit), not LOS, and causes push collisions',()=>{
 const previous=D.map;D.map=D.maps['operation-lockdown'];try{
  const s=E.setupGame(()=>.5),f=D.map.featureCoordinates;
  assert.equal(f.garrisons.fed.length,7);assert.equal(f.garrisons.zeon.length,7);assert.equal(f.upgrades.length,9);assert.equal(f.energy.length,2);assert.equal(D.map.impassable.length,9);
  assert.deepEqual(s.objectives.map(o=>E.objectiveVp(o)),[8,5,5,5]);
  // Every token sits on a distinct, valid, passable hex.
  const tokens=[...f.bases.map(b=>[b.q,b.r]),...f.garrisons.fed,...f.garrisons.zeon,...f.objectives,...f.energy,...f.upgrades];
  assert.equal(new Set(tokens.map(([q,r])=>E.key(q,r))).size,tokens.length);for(const [q,r] of tokens)assert(E.inBounds(q,r),`token off board at ${q},${r}`);
  for(const [q,r] of D.map.impassable){assert(E.impassableAt(q,r));assert(!E.inBounds(q,r));assert(!s.board[E.key(q,r)]);assert(!E.unitLandingHex(s,q,r));}
  // Board stays fully connected around the pillars (flood fill from the fed Base).
  const seen=new Set([E.key(7,12)]),queue=[[7,12]];while(queue.length){const [q,r]=queue.pop();for(const [nq,nr] of E.neighbors(q,r)){const k=E.key(nq,nr);if(!seen.has(k)){seen.add(k);queue.push([nq,nr]);}}}
  assert.equal(seen.size,Object.keys(s.board).length);
  // Movement never enters a pillar; LOS through (7,3) is blocked; pushing into it is a terrain collision.
  s.garrisons=[];const u=s.units.find(x=>x.team==='fed');u.zone='board';u.q=7;u.r=4;
  const reach=E.reachable(s,u,6);for(const [q,r] of D.map.impassable)assert(!reach.has(E.key(q,r)));
  // Rulebook p.19/p.38: impassable terrain does not block LOS; only Hover may cross it, nobody may stop on it.
  assert.equal(E.hasLineOfSight(s,{q:7,r:4},{q:7,r:2}),true);
  const walker=E.reachable(s,u,2);assert(!walker.has(E.key(7,2)),'non-Hover unit cannot cross the pillar at 7,3');
  u.ongoing={name:'Hover',text:''};u.hover=true;const hover=E.reachable(s,u,2);
  if(E.hasHover?.(u)){assert(hover.has(E.key(7,2)),'Hover crosses the pillar');assert(!hover.has(E.key(7,3)),'Hover cannot stop on the pillar');}
  u.hover=false;u.ongoing=null;
  const cube=E.oddqToCube?.(7,4),north=E.oddqToCube?.(7,3);if(cube&&north){const step=E.forcedPushStep(s,u,{x:north.x-cube.x,y:north.y-cube.y,z:north.z-cube.z});assert.equal(step.type,'collision');assert.equal(step.reason,'terrain');}
 }finally{D.map=previous;}
});
found('Operation Gravedigger: official counts, central symmetry, Minovsky accuracy, interaction points and Fusion Charges',()=>{
 const previous=D.map;D.map=D.maps['operation-gravedigger'];try{
  const s=E.setupGame(()=>.5),f=D.map.featureCoordinates;
  assert.equal(f.garrisons.fed.length,7);assert.equal(f.garrisons.zeon.length,7);assert.equal(f.upgrades.length,8);assert.equal(f.energy.length,2);assert.equal(f.interactionPoints.length,2);assert.equal(D.map.impassable.length,6);
  assert.deepEqual(s.objectives.map(o=>E.objectiveVp(o)),[5,8,8]);
  // The printed board is point-symmetric: (q,r) <-> (14-q, 13-r) on even columns, (14-q, 12-r) on odd columns.
  const mirror=([q,r])=>E.key(14-q,(q%2?12:13)-r),keys=list=>new Set(list.map(([q,r])=>E.key(q,r)));
  const sym=(a,b=a)=>{const kb=keys(b);for(const c of a)assert(kb.has(mirror(c)),`no mirror for ${c}`);assert.equal(a.length,b.length);};
  sym(f.garrisons.fed,f.garrisons.zeon);sym(f.upgrades);sym(f.energy);sym(f.interactionPoints);sym(D.map.impassable);sym(D.map.minovsky);sym(D.map.elevation1);sym(f.objectives);
  const tokens=[...f.bases.map(b=>[b.q,b.r]),...f.garrisons.fed,...f.garrisons.zeon,...f.objectives,...f.energy,...f.upgrades,...f.interactionPoints];
  assert.equal(new Set(tokens.map(([q,r])=>E.key(q,r))).size,tokens.length);for(const [q,r] of tokens)assert(E.inBounds(q,r));
  // Minovsky Particles: -2 at range from or into the cloud, never cumulative, never when adjacent.
  s.garrisons=[];assert.equal(E.terrainAt(s,7,6),'minovsky');
  assert.equal(E.minovskyAccuracy(s,{q:7,r:6},{q:7,r:8}),-2);assert.equal(E.minovskyAccuracy(s,{q:1,r:1},{q:3,r:1}),-2);assert.equal(E.minovskyAccuracy(s,{q:7,r:6},{q:7,r:7}),0);assert.equal(E.minovskyAccuracy(s,{q:0,r:0},{q:0,r:2}),0);
  // Interaction point: ending a move on it grants 2 Fusion Charges and removes it.
  const [a,b]=[s.units.find(x=>x.team==='fed'),s.units.find(x=>x.team==='zeon')];a.zone='board';a.q=3;a.r=2;b.zone='board';b.q=6;b.r=1;
  const events=E.pickupAt(s,a);assert(events.some(e=>e.type==='fusion'));assert.equal(a.fusionCharges,2);assert.equal(s.interactionPoints.length,1);
  // Placement: empty hex within Range 3 only; detonation: enemies ending on or next to it.
  assert(E.fusionChargeDestinations(s,a).every(h=>E.distance(a,h)<=3&&E.emptyHex(s,h.q,h.r)));
  assert.equal(E.placeFusionCharge(s,a,9,9),null);const charge=E.placeFusionCharge(s,a,4,1);assert(charge);assert.equal(a.fusionCharges,1);assert(!E.emptyHex(s,4,1));
  assert.equal(E.fusionDetonations(s,b).length,0);b.q=5;b.r=1;assert.deepEqual(E.fusionDetonations(s,b),[charge]);assert.deepEqual(E.fusionVictims(s,charge),[b]);
  a.q=4;a.r=2;assert.equal(E.fusionDetonations(s,a).length,0,'own charges never detonate on allies');
  E.removeFusionCharge(s,charge);assert.equal(s.fusionCharges.length,0);
 }finally{D.map=previous;}
});
found('Free squads: official squad/deck building rules, legal 9-card decks, mixed squads initialise and mirror-safe ids',()=>{
 assert.equal(E.validateSquad(['gundam','gundam','guncannon']),'Une même Unité ne peut figurer qu’une fois');assert.equal(E.validateSquad(['gm','gm','ball']),'');assert.equal(E.validateSquad(['dx-gundam','dx-gundam','ball']),'Une même Unité ne peut figurer qu’une fois');assert.equal(E.validateSquad(['gundam','aerial','gundam-epyon']),'');assert(E.validateSquad(['gundam']));
 const card=id=>D.tactics.find(c=>c.id===id);
 assert.deepEqual(E.tacticRequirement(card('epic-shot')),{type:'signature',unit:'hero-gundam'});assert.equal(E.tacticRequirement(card('quick-block')).type,'none');assert.deepEqual(E.tacticRequirement(card('dismantle')),{type:'trait',team:'witch'});
 assert(E.tacticAllowedForSquad(card('crimson-execution'),['red-comet-zaku','gundam','aerial']));assert(!E.tacticAllowedForSquad(card('epic-shot'),['gundam','aerial','pharact']));assert(!E.tacticAllowedForSquad(card('dismantle'),['gundam','guncannon','guntank']));
 const ids=D.units.map(u=>u.id);let n=0;const rng=()=>{n=(n*9301+49297)%233280;return n/233280;};
 for(let i=0;i<60;i++){
  const pool=ids.slice(),a=[],b=[];while(a.length<3)a.push(pool.splice(Math.floor(rng()*pool.length),1)[0]);while(b.length<3)b.push(pool.splice(Math.floor(rng()*pool.length),1)[0]);
  const decks=[E.buildCustomDeck(a,rng),E.buildCustomDeck(b,rng)];
  for(const [squad,deck] of [[a,decks[0]],[b,decks[1]]]){assert.equal(deck.length,9);assert.equal(new Set(deck).size,9);for(const id of deck)assert(E.tacticAllowedForSquad(card(id),squad),`${id} illegal for ${squad}`);
   // every Signature card of the squad makes the cut
   for(const c of D.tactics)if(E.tacticRequirement(c).type==='signature'&&E.tacticAllowedForSquad(c,squad))assert(deck.includes(c.id),`${c.id} missing for ${squad}`);}
  const factions={fed:E.registerCustomSquad('fed',a,decks[0]),zeon:E.registerCustomSquad('zeon',b,decks[1])};
  const s=E.setupGame(rng,factions);assert.equal(s.units.length,6);assert.equal(new Set(s.units.map(u=>u.id)).size,6);assert.deepEqual(s.units.filter(u=>u.team==='fed').map(u=>u.originalId||u.id),a);
  for(const side of ['fed','zeon']){assert.equal(s.hands[side].length,3);assert.equal(E.tacticDeckSize(factions[side]),9);assert(s.hands[side].every(id=>decks[side==='fed'?0:1].includes(id)));}
  for(const rws of s.rws)assert(s.units.some(u=>u.id===rws.ownerId&&u.team===rws.team));
 }
 // Mirror: the same EX unit on both sides gets side-suffixed ids.
 const f={fed:E.registerCustomSquad('fed',['aerial','gundam','gundam-epyon'],E.buildCustomDeck(['aerial','gundam','gundam-epyon'],rng)),zeon:E.registerCustomSquad('zeon',['aerial','guncannon','gundam-vidar'],E.buildCustomDeck(['aerial','guncannon','gundam-vidar'],rng))};
 const m=E.setupGame(rng,f);assert(m.units.some(u=>u.id==='aerial-fed'&&u.originalId==='aerial'));assert(m.units.some(u=>u.id==='aerial-zeon'));assert.equal(m.rws.length,2);
 delete D.customSquads['custom-fed'];delete D.customSquads['custom-zeon'];delete D.tacticDecks['custom-fed'];delete D.tacticDecks['custom-zeon'];
});
found('DX01 mass-produced units: official stats, Hover, Basic Model timeline penalty, no access to demo-set tactics',()=>{
 const u=id=>D.units.find(x=>x.id===id),z=u('zaku-i'),b=u('ball'),r=u('rick-dom');
 assert.deepEqual([z.hp,z.vp,z.tl],[9,5,1]);assert.deepEqual([b.hp,b.vp,b.tl],[10,5,2]);assert.deepEqual([r.hp,r.vp,r.tl],[12,6,3]);
 assert.deepEqual(z.weapons.map(w=>[w.timeline,w.range,w.strength,w.critical]),[[2,1,3,'push2'],[3,3,5,'damage1']]);
 assert.deepEqual(b.weapons.map(w=>[w.timeline,w.range,w.strength,w.critical]),[[2,3,3,'gainEnergy1']]);
 assert.deepEqual(r.weapons.map(w=>[w.timeline,w.range,w.strength,w.effect||'',w.critical]),[[2,1,4,'','slow'],[4,4,7,'destroyUpgrade','damage1']]);
 for(const x of [z,b,r])assert(fs.existsSync(base+x.card)&&fs.existsSync(base+x.icon));
 assert(E.hasHover(b)&&E.hasHover(r)&&!E.hasHover(z));
 const card=id=>D.tactics.find(c=>c.id===id);// Demo-set cards never reach official units: only the demo units themselves unlock them.
 assert(!E.tacticAllowedForSquad(card('iron-grip'),['zaku-i','rick-dom','aerial']));assert(!E.tacticAllowedForSquad(card('built-to-last'),['zaku-i','ball','aerial']));assert(E.tacticAllowedForSquad(card('built-to-last'),['gundam','ball','aerial']));for(const team of ['fed','zeon','secret','gqx'])assert(!D.builderOrder.includes(team),team);
 // Free squads only offer official Bandai cards: every unit of every builder team has an English card.
 for(const team of D.builderOrder)for(const x of D.units.filter(x=>x.team===team))assert(/-en\.webp$/.test(x.card),x.id);
 const squadA=['zaku-i','rick-dom','gundam'],squadB=['ball','guncannon','aerial'];
 const f={fed:E.registerCustomSquad('fed',squadA,E.buildCustomDeck(squadA,()=>.3)),zeon:E.registerCustomSquad('zeon',squadB,E.buildCustomDeck(squadB,()=>.7))};
 const s=E.setupGame(()=>.5,f),zi=s.units.find(x=>x.id==='zaku-i'),g=s.units.find(x=>x.id==='gundam');
 // Basic Model: defeated Zaku I advances 1 on the Timeline instead of 2.
 for(const x of [zi,g]){x.zone='board';x.q=3;x.r=3;x.nextAt=4;x.hp=0;}
 E.defeatUnit(s,zi,'zeon');E.defeatUnit(s,g,'zeon');assert.equal(g.nextAt-zi.nextAt,1);assert.equal(s.vp.zeon,zi.vp+g.vp);
 delete D.customSquads['custom-fed'];delete D.customSquads['custom-zeon'];delete D.tacticDecks['custom-fed'];delete D.tacticDecks['custom-zeon'];
});
found('DX01/PA01 tactics batch 1: requirements, traits and data integrity',()=>{
 const card=id=>D.tactics.find(c=>c.id===id);
 for(const id of ['patch-system','focus','shoulder-bash-tactic','contest-ground','breaker-sweep','underdog-strike','systematic-elimination'])assert.equal(E.tacticRequirement(card(id)).type,'none',id);
 assert.deepEqual(E.tacticRequirement(card('clean-shot')),{type:'trait',team:'trait-zeon'});assert.deepEqual(E.tacticRequirement(card('federation-fire')),{type:'trait',team:'trait-ef'});
 // Official traits: Earth Federation / Zeon units unlock their trait cards; others do not.
 assert(E.tacticAllowedForSquad(card('clean-shot'),['zaku-i','aerial','pharact']));assert(E.tacticAllowedForSquad(card('clean-shot'),['red-comet-zaku','aerial','pharact']));assert(!E.tacticAllowedForSquad(card('clean-shot'),['ball','aerial','pharact']));
 assert(E.tacticAllowedForSquad(card('pin-down'),['hero-gundam','aerial','pharact']));assert(E.tacticAllowedForSquad(card('formation-defense'),['torohachi','aerial','pharact']));assert(!E.tacticAllowedForSquad(card('federation-shield-dx'),['zaku-i','rick-dom','aerial']));
 assert(E.hasTrait({id:'ball'},'trait-ef'));assert(E.hasTrait({id:'unicorn-gundam-fed',originalId:'unicorn-gundam'},'trait-ef'));assert(!E.hasTrait({id:'aerial'},'trait-ef'));
 for(const c of D.tactics.filter(c=>['dx01-common','trait-ef','trait-zeon'].includes(c.team))){assert(fs.existsSync(base+c.card),c.card);assert(['COMMAND','RESPONSE','ATTACK'].includes(c.timing));assert(!/[฀-๿]/.test(c.text));}
 // A Zeon-only squad now gets a full legal deck without any demo card.
 const deck=E.buildCustomDeck(['zaku-i','rick-dom','red-comet-zaku'],()=>.4);assert.equal(deck.length,9);assert(deck.every(id=>!['fed','zeon'].includes(card(id).team)||id==='crimson-execution'),deck.join());
});
found('DX01 Gundam and GM: official stats, weapon accuracy, Strength vs 9+ VP, native Challenge',()=>{
 const u=id=>D.units.find(x=>x.id===id),g=u('dx-gundam'),gm=u('gm');
 assert.deepEqual([g.hp,g.vp,g.tl],[12,8,4]);assert.deepEqual([gm.hp,gm.vp,gm.tl],[10,6,1]);
 assert.deepEqual(g.weapons.map(w=>[w.timeline,w.range,w.strength,w.critical]),[[2,3,4,'fracture'],[4,4,7,'criticalDamageUpTo4']]);
 assert.deepEqual(gm.weapons.map(w=>[w.timeline,w.range,w.strength,w.critical]),[[2,3,2,'push1'],[3,1,6,'destroyUpgradeCrit']]);
 for(const x of [g,gm])assert(fs.existsSync(base+x.card)&&fs.existsSync(base+x.icon));
 const a=['dx-gundam','gm','ball'],b=['unicorn-gundam','barbatos-lupus-rex','zaku-i'];
 const f={fed:E.registerCustomSquad('fed',a,E.buildCustomDeck(a,()=>.3)),zeon:E.registerCustomSquad('zeon',b,E.buildCustomDeck(b,()=>.7))};
 const s=E.setupGame(()=>.5,f);s.garrisons=[];const unit=id=>s.units.find(x=>x.id===id);
 const dg=unit('dx-gundam'),m=unit('gm'),ball=unit('ball'),uni=unit('unicorn-gundam'),zk=unit('zaku-i');
 const put=(x,q,r)=>{x.zone='board';x.q=q;x.r=r;};put(dg,2,1);put(m,2,2);put(ball,3,2);put(uni,2,4);put(zk,9,9);
 // Hyper Bazooka: Strength +3 only against targets worth 9 VP or more (Unicorn = 10, Zaku I = 5).
 const baz=dg.weapons[1];assert.equal(E.attackStrengthBonus(s,dg,uni,baz)-E.attackStrengthBonus(s,dg,zk,baz),3);
 // Beam Spray Gun: Accuracy +1 on top of the positional accuracy.
 const spray=m.weapons[0],roll=E.rollAttack(s,m,uni,spray,()=>.5);assert.equal(roll.accuracy-E.attackAccuracy(s,m,uni),1);
 // Native Challenge: GM (not attacked) may swap with an attacked ally within Range 2; Ball has no Challenge.
 const pairs=E.challengePairs(s,[ball],'fed',true);assert.deepEqual(pairs.map(p=>p.unit.id),['gm']);
 delete D.customSquads['custom-fed'];delete D.customSquads['custom-zeon'];delete D.tacticDecks['custom-fed'];delete D.tacticDecks['custom-zeon'];
});
found('DX01 Guncannon, Guntank and Oggo: official stats, Entrenched, Fueled, Bop Missile pattern',()=>{
 const u=id=>D.units.find(x=>x.id===id),gc=u('dx-guncannon'),gt=u('dx-guntank'),og=u('oggo');
 assert.deepEqual([gc.hp,gc.vp,gc.tl],[14,8,2]);assert.deepEqual([gt.hp,gt.vp,gt.tl],[11,7,3]);assert.deepEqual([og.hp,og.vp,og.tl],[8,5,2]);
 assert.deepEqual(gc.weapons.map(w=>[w.timeline,w.range,w.strength,w.effect||'',w.critical]),[[2,3,3,'','disarm'],[3,3,4,'pushAfterRoll2','gainEnergy1']]);
 assert.deepEqual(gt.weapons.map(w=>[w.timeline,w.range,w.strength,w.aoe||'',w.critical]),[[2,'SP',3,'bopMissile','damage1'],[4,4,7,'','disarm']]);
 assert.deepEqual(og.weapons.map(w=>[w.timeline,w.range,w.strength,w.critical]),[[2,3,3,'disarm']]);assert(E.hasHover(og));
 for(const x of [gc,gt,og])assert(fs.existsSync(base+x.card)&&fs.existsSync(base+x.icon));
 const a=['dx-guncannon','dx-guntank','gm'],b=['oggo','zaku-i','rick-dom'];
 const f={fed:E.registerCustomSquad('fed',a,E.buildCustomDeck(a,()=>.3)),zeon:E.registerCustomSquad('zeon',b,E.buildCustomDeck(b,()=>.7))};
 const prev=D.map;D.map=D.maps['sleeping-leviathan'];try{
  const s=E.setupGame(()=>.5,f);s.garrisons=[];const tank=s.units.find(x=>x.id==='dx-guntank'),zk=s.units.find(x=>x.id==='zaku-i');
  // Fueled: +1 Energy on each deployment.
  const e0=tank.energy;E.beginDeploy(s,tank);assert.equal(tank.energy,e0+1);
  // Entrenched: Strength +2 on or next to an Objective (objective 2 is at 6,5), none elsewhere.
  tank.zone='board';tank.q=6;tank.r=4;zk.zone='board';zk.q=6;zk.r=2;const cannon=tank.weapons[1];
  assert(E.entrenchedUnit(s,tank));const near=E.attackStrengthBonus(s,tank,zk,cannon);tank.q=1;tank.r=1;assert(!E.entrenchedUnit(s,tank));assert.equal(near-E.attackStrengthBonus(s,tank,zk,cannon),2);
  // Quadruple Bop Missile: 7 distinct hexes, centre 2 hexes away, one hex adjacent to the unit, in all six rotations.
  const c=harness({fed:f.fed,zeon:f.zeon});c.load('twinBusterRawPattern');const t2=c.state.units.find(x=>x.id==='dx-guntank');t2.zone='board';t2.q=7;t2.r=6;
  for(let rot=0;rot<6;rot++){const p=c.twinBusterRawPattern(t2,rot,t2.weapons[0]);assert.equal(p.length,7);assert.equal(new Set(p.map(h=>E.key(h.q,h.r))).size,7);assert.equal(E.distance(t2,p[0]),2);const touching=p.filter(h=>E.distance(t2,h)===1);assert.equal(touching.length,2,'the unit touches two petals (card diagram)');assert.equal(E.distance(touching[0],touching[1]),1);assert(p.slice(1).every(h=>E.distance(p[0],h)===1));}
 }finally{D.map=prev;}
 delete D.customSquads['custom-fed'];delete D.customSquads['custom-zeon'];delete D.tacticDecks['custom-fed'];delete D.tacticDecks['custom-zeon'];
});
found('DX01 Zeong and Zaku Minelayer: transformation, Judgement of Zeon, Space Mines',()=>{
 const u=id=>D.units.find(x=>x.id===id),z=u('zeong'),ml=u('zaku-minelayer');
 assert.deepEqual([z.hp,z.vp,z.tl],[13,9,3]);assert.deepEqual([ml.hp,ml.vp,ml.tl,ml.spaceMines],[12,7,2,6]);
 assert.deepEqual(z.weapons.map(w=>[w.timeline,w.range,w.strength,w.critical]),[[2,2,4,'slow'],[4,'SP',6,'damage1']]);assert.deepEqual(z.headForm.weapons.map(w=>[w.timeline,w.range,w.strength,w.accuracy,w.critical]),[[2,3,4,1,'damage2']]);
 assert.deepEqual(ml.weapons.map(w=>[w.timeline,w.range,w.strength,w.critical]),[[2,1,3,'disarm'],[3,3,5,'push2']]);
 for(const p of [z.card,z.icon,z.headForm.card,z.headForm.icon,ml.card,ml.icon])assert(fs.existsSync(base+p),p);
 const a=['zeong','zaku-minelayer','zaku-i'],b=['gm','ball','dx-gundam'];
 const f={fed:E.registerCustomSquad('fed',a,E.buildCustomDeck(a,()=>.3)),zeon:E.registerCustomSquad('zeon',b,E.buildCustomDeck(b,()=>.7))};
 const prev=D.map;D.map=D.maps['sleeping-leviathan'];try{
  const s=E.setupGame(()=>.5,f);s.garrisons=[];const unit=id=>s.units.find(x=>x.id===id),zg=unit('zeong'),mine=unit('zaku-minelayer'),zk=unit('zaku-i'),gm=unit('gm');
  const put=(x,q,r)=>{x.zone='board';x.q=q;x.r=r;};put(zg,3,3);put(mine,3,5);put(zk,12,10);put(gm,9,3);
  // Judgement of Zeon: +1 non-combat damage for Zeong and allied Zeon units within 4 hexes, never for far allies or enemies.
  assert.equal(E.judgementOfZeonBonus(s,zg,gm),1);assert.equal(E.judgementOfZeonBonus(s,mine,gm),1);assert.equal(E.judgementOfZeonBonus(s,zk,gm),0);assert.equal(E.judgementOfZeonBonus(s,gm,zg),0);
  // Emergency Escape needs Energy 1: without it Zeong is simply defeated.
  zg.hp=0;zg.energy=0;assert.equal(E.defeatUnit(s,zg,'zeon'),true);assert.equal(zg.zone,'reserve');assert.equal(s.vp.zeon,9);
  // With Energy: becomes Zeong Head (HP 3) on the spot, no VP; the head then dies normally and Zeong returns to Reserve at full HP.
  put(zg,3,3);zg.hp=0;zg.energy=1;assert.equal(E.defeatUnit(s,zg,'zeon'),false);assert(zg.zeongHead);assert.deepEqual([zg.name,zg.hp,zg.maxHp,zg.zone,zg.energy],['Zeong Head',3,3,'board',0]);assert.equal(zg.weapons[0].id,'zeong-head-cannon');assert.equal(s.vp.zeon,9);
  zg.hp=0;assert.equal(E.defeatUnit(s,zg,'zeon'),true);assert(!zg.zeongHead);assert.deepEqual([zg.name,zg.hp,zg.maxHp,zg.zone],['Zeong',13,13,'reserve']);assert.equal(zg.weapons.length,2);assert.equal(s.vp.zeon,18);
  // Space Mines: 6 in supply, placed within Range 3, share the detonation trigger, never hit allies.
  assert.equal(mine.spaceMines,6);const m1=E.placeFusionCharge(s,mine,4,5,'mine');assert(m1&&m1.kind==='mine');assert.equal(mine.spaceMines,5);assert.equal(E.placeFusionCharge(s,mine,9,9,'mine'),null);
  assert.equal(E.fusionDetonations(s,zk).length,0);gm.q=5;gm.r=5;assert.deepEqual(E.fusionDetonations(s,gm),[m1]);assert.deepEqual(E.fusionVictims(s,m1),[gm]);
 }finally{D.map=prev;}
 delete D.customSquads['custom-fed'];delete D.customSquads['custom-zeon'];delete D.tacticDecks['custom-fed'];delete D.tacticDecks['custom-zeon'];
});
found('DX01/PA01 tactics batch 2: requirements and data integrity',()=>{
 const card=id=>D.tactics.find(c=>c.id===id);
 assert.deepEqual(E.tacticRequirement(card('dominion-of-zeong')),{type:'signature',unit:'zeong'});
 assert(E.tacticAllowedForSquad(card('dominion-of-zeong'),['zeong','gm','ball']));assert(!E.tacticAllowedForSquad(card('dominion-of-zeong'),['zaku-i','gm','ball']));
 for(const id of ['defensive-matrix','counter-attack'])assert.equal(E.tacticRequirement(card(id)).type,'none',id);
 for(const id of ['zeonic-devotion','through-the-debris','zeon-fortification'])assert.deepEqual(E.tacticRequirement(card(id)),{type:'trait',team:'trait-zeon'},id);
 assert.deepEqual(E.tacticRequirement(card('formative-strength')),{type:'trait',team:'trait-ef'});
 for(const c of D.tactics.filter(c=>['dx01-common','trait-ef','trait-zeon'].includes(c.team))){assert(fs.existsSync(base+c.card),c.card);assert(!/[\u0E00-\u0E7F]/.test(c.text));}
 // A full Zeon squad with Zeong always carries its Signature card.
 assert(E.buildCustomDeck(['zeong','zaku-minelayer','oggo'],()=>.2).includes('dominion-of-zeong'));
});
found('PA01 Gundam, Guncannon and Guntank: official stats, Firing Line, cannon fan pattern, Challenge',()=>{
 const u=id=>D.units.find(x=>x.id===id),g=u('pa-gundam'),gc=u('pa-guncannon'),gt=u('pa-guntank');
 assert.deepEqual([g.hp,g.vp,g.tl],[17,10,1]);assert.deepEqual([gc.hp,gc.vp,gc.tl],[12,7,2]);assert.deepEqual([gt.hp,gt.vp,gt.tl],[13,7,2]);
 assert.deepEqual(g.weapons.map(w=>[w.timeline,w.range,w.strength,w.critical]),[[2,1,3,'fracture'],[3,3,5,'disarm']]);
 assert.deepEqual(gc.weapons.map(w=>[w.timeline,w.range,w.strength,w.aoe||w.effect,w.critical]),[[2,'SP',3,'cannonFan','fracture'],[4,4,7,'splash','damage1']]);
 assert.deepEqual(gt.weapons.map(w=>[w.timeline,w.range,w.strength,w.critical,!!w.ignoreLos,w.aoe||'']),[[2,4,2,'disarm',true,''],[3,'SP',5,'damage1',false,'bopMissile']]);
 for(const x of [g,gc,gt])assert(fs.existsSync(base+x.card)&&fs.existsSync(base+x.icon));
 const a=['pa-gundam','pa-guncannon','pa-guntank'],b=['zaku-i','rick-dom','oggo'];
 const f={fed:E.registerCustomSquad('fed',a,E.buildCustomDeck(a,()=>.3)),zeon:E.registerCustomSquad('zeon',b,E.buildCustomDeck(b,()=>.7))};
 const prev=D.map;D.map=D.maps['sleeping-leviathan'];try{
  const s=E.setupGame(()=>.5,f);s.garrisons=[];const unit=id=>s.units.find(x=>x.id===id),cannon=unit('pa-guncannon'),gundam=unit('pa-gundam'),tank=unit('pa-guntank'),zk=unit('zaku-i');
  const put=(x,q,r)=>{x.zone='board';x.q=q;x.r=r;};put(cannon,1,1);put(gundam,1,2);put(tank,2,2);put(zk,1,0);
  // Firing Line: Accuracy +1 and Strength +1 until the unit moves this activation.
  const rifle=cannon.weapons[1],acc=E.attackAccuracy(s,cannon,zk),str=E.attackStrengthBonus(s,cannon,zk,rifle);cannon.movedThisActivation=true;
  assert.equal(acc-E.attackAccuracy(s,cannon,zk),1);assert.equal(str-E.attackStrengthBonus(s,cannon,zk,rifle),1);
  // Challenge is native for the Paint Pack Gundam.
  assert.deepEqual(E.challengePairs(s,[tank],'fed',true).map(p=>p.unit.id),['pa-gundam']);
  // 240mm cannon fan: 4 distinct hexes, one adjacent to the unit and its three forward neighbours.
  const c=harness({fed:f.fed,zeon:f.zeon});c.load('twinBusterRawPattern');const t2=c.state.units.find(x=>x.id==='pa-guncannon');t2.zone='board';t2.q=7;t2.r=6;
  for(let rot=0;rot<6;rot++){const p=c.twinBusterRawPattern(t2,rot,t2.weapons[0]);assert.equal(p.length,4);assert.equal(new Set(p.map(h=>E.key(h.q,h.r))).size,4);assert.equal(E.distance(t2,p[0]),1);assert(p.slice(1).every(h=>E.distance(p[0],h)===1&&E.distance(t2,h)===2));}
 }finally{D.map=prev;}
 delete D.customSquads['custom-fed'];delete D.customSquads['custom-zeon'];delete D.tacticDecks['custom-fed'];delete D.tacticDecks['custom-zeon'];
});
found('PA01/DX01 Signature tactics are tied to their unit',()=>{
 const card=id=>D.tactics.find(c=>c.id===id);
 for(const [id,unit] of [['all-in','pa-guncannon'],['bulwark-siege','pa-guntank'],['dig-in','dx-guntank'],['dominion-of-zeong','zeong']]){
  assert.deepEqual(E.tacticRequirement(card(id)),{type:'signature',unit});assert(fs.existsSync(base+card(id).card));
  const squad=[unit,'gm','ball'];assert(E.buildCustomDeck(squad,()=>.5).includes(id),id);assert(!E.tacticAllowedForSquad(card(id),['gm','ball','zaku-i']));
 }
});
found('DX01/PA01 tactics batch 3: requirements and data integrity',()=>{
 const card=id=>D.tactics.find(c=>c.id===id);
 for(const [id,unit] of [['veteran-swing','zaku-i'],['minefield-cascade','zaku-minelayer'],['cowardly-reflex','dx-guncannon']])assert.deepEqual(E.tacticRequirement(card(id)),{type:'signature',unit});
 assert.equal(E.tacticRequirement(card('interference')).type,'none');
 for(const id of ['saylas-encouragement','federation-advance'])assert.deepEqual(E.tacticRequirement(card(id)),{type:'trait',team:'trait-ef'});
 for(const id of ['interference','saylas-encouragement','veteran-swing','federation-advance','minefield-cascade','cowardly-reflex']){assert(fs.existsSync(base+card(id).card),id);assert(['COMMAND','RESPONSE'].includes(card(id).timing));}
 // Every official unit added so far gets a legal 9-card deck with all of its Signature cards.
 const official=D.units.filter(u=>['dx01-fed','dx01-zeon','pa01-fed'].includes(u.team)&&!u.carrier).map(u=>u.id);assert.equal(official.length,13);
 for(const id of official){const squad=[id,...official.filter(x=>x!==id).slice(0,2)],deck=E.buildCustomDeck(squad,()=>.5);assert.equal(deck.length,9);assert.equal(new Set(deck).size,9);for(const c of deck)assert(E.tacticAllowedForSquad(card(c),squad));}
});
found('Out-of-turn attack tactics: data, Signature ties, Last Shooting critical, full splash',()=>{
 const card=id=>D.tactics.find(c=>c.id===id);
 for(const [id,unit] of [['protective-shot','pa-gundam'],['last-shooting','dx-gundam'],['three-pronged-assault','rick-dom']])assert.deepEqual(E.tacticRequirement(card(id)),{type:'signature',unit});
 assert.deepEqual(E.tacticRequirement(card('zaku-ambush-tactics')),{type:'trait',team:'trait-zeon'});assert.deepEqual(E.tacticRequirement(card('three-man-team')),{type:'trait',team:'trait-ef'});
 for(const id of ['protective-shot','zaku-ambush-tactics','last-shooting','three-man-team','three-pronged-assault'])assert(fs.existsSync(base+card(id).card),id);
 assert.deepEqual([card('last-shooting').weapon.timeline,card('last-shooting').weapon.range,card('last-shooting').weapon.strength,card('last-shooting').weapon.critical],[0,4,5,'damage5']);
 const tp=card('three-pronged-assault');assert.equal(tp.timing,'ATTACK');assert.equal(tp.unitOnly,'rick-dom');assert.deepEqual([tp.weapon.timeline,tp.weapon.range,tp.weapon.strength,tp.weapon.critical],[2,3,5,'damage2']);
 const a=['dx-gundam','gm','ball'],b=['zaku-i','rick-dom','oggo'];
 const f={fed:E.registerCustomSquad('fed',a,E.buildCustomDeck(a,()=>.3)),zeon:E.registerCustomSquad('zeon',b,E.buildCustomDeck(b,()=>.7))};
 const prev=D.map;D.map=D.maps['sleeping-leviathan'];try{
  const s=E.setupGame(()=>.5,f);s.garrisons=[];const g=s.units.find(x=>x.id==='dx-gundam'),z=s.units.find(x=>x.id==='zaku-i');
  g.zone='board';g.q=1;g.r=1;z.zone='board';z.q=1;z.r=0;
  // Last Shooting: a Critical adds 5 damage on top of the hit.
  const plain=E.attackResultFromDice(s,g,z,card('last-shooting').weapon,[1,1,1,1,1]),crit=E.attackResultFromDice(s,g,z,card('last-shooting').weapon,[10,1,1,1,1]);
  assert.equal(plain.damage,0);assert(crit.damage>=6,`critical damage ${crit.damage}`);
 }finally{D.map=prev;}
 delete D.customSquads['custom-fed'];delete D.customSquads['custom-zeon'];delete D.tacticDecks['custom-fed'];delete D.tacticDecks['custom-zeon'];
 // Paint Pack Guncannon Beam Rifle really damages adjacent enemies (full splash), unlike Cracker Grenade.
 assert.equal(D.units.find(u=>u.id==='pa-guncannon').weapons[1].splashFull,true);assert(!D.units.find(u=>u.id==='zaku-line').weapons.some(w=>w.splashFull));
});
found('DX01 tactics batch 5: reinforcements join and leave the game, Challenge range, card requirements',()=>{
 const card=id=>D.tactics.find(c=>c.id===id);
 for(const [id,unit] of [['bold-stand','gm'],['ball-reinforcements','ball'],['oggo-reinforcements','oggo']])assert.deepEqual(E.tacticRequirement(card(id)),{type:'signature',unit});
 for(const id of ['colony-suppression','guerrilla-tactics'])assert.deepEqual(E.tacticRequirement(card(id)),{type:'trait',team:'trait-zeon'});
 assert.deepEqual(E.tacticRequirement(card('white-base-support')),{type:'trait',team:'trait-ef'});
 for(const id of ['bold-stand','colony-suppression','white-base-support','guerrilla-tactics','ball-reinforcements','oggo-reinforcements'])assert(fs.existsSync(base+card(id).card),id);
 const a=['ball','gm','dx-gundam'],b=['oggo','zaku-i','rick-dom'];
 const f={fed:E.registerCustomSquad('fed',a,E.buildCustomDeck(a,()=>.3)),zeon:E.registerCustomSquad('zeon',b,E.buildCustomDeck(b,()=>.7))};
 const prev=D.map;D.map=D.maps['sleeping-leviathan'];try{
  const s=E.setupGame(()=>.5,f);s.garrisons=[];s.currentTick=3;
  // Reinforcement: official HP/VP, same weapons and Hover, acts at the end of the next round, last in the stack.
  const r=E.addReinforcement(s,'ball','fed');assert(r);assert.equal(s.units.length,7);assert.deepEqual([r.hp,r.maxHp,r.vp,r.zone,r.nextAt,r.originalId,r.team],[5,5,5,'reserve',4,'ball','fed']);assert(r.reinforcement&&E.hasHover(r));assert.equal(r.weapons[0].id,'ball-180mm-cannon');
  assert(s.units.every(u=>u===r||u.timelineSeq<r.timelineSeq));assert.equal(new Set(s.units.map(u=>u.id)).size,7);
  const o=E.addReinforcement(s,'oggo','zeon');assert.deepEqual([o.hp,o.vp,o.team],[4,5,'zeon']);assert.equal(E.addReinforcement(s,'gm','fed'),null);
  // Defeated reinforcement: VP awarded, then removed from the game instead of returning to the Reserve.
  r.zone='board';r.q=3;r.r=3;r.hp=0;assert.equal(E.defeatUnit(s,r,'zeon'),true);assert.equal(s.vp.zeon,5);assert(r.removedFromGame);
  E.chooseNextUnit(s);assert(!s.units.includes(r));assert(s.units.includes(o));assert.equal(s.units.length,7);
  // Bold Stand widens GM's Challenge to Range 4.
  const gm=s.units.find(x=>x.id==='gm'),dg=s.units.find(x=>x.id==='dx-gundam');gm.zone='board';gm.q=2;gm.r=2;dg.zone='board';dg.q=6;dg.r=2;
  assert.equal(E.challengePairs(s,[dg],'fed',true).length,0);assert.deepEqual(E.challengePairs(s,[dg],'fed',false,4).filter(p=>p.unit.id==='gm').map(p=>p.defender.id),['dx-gundam']);
 }finally{D.map=prev;}
 delete D.customSquads['custom-fed'];delete D.customSquads['custom-zeon'];delete D.tacticDecks['custom-fed'];delete D.tacticDecks['custom-zeon'];
});
found('Mass Produced copies and mirrored official units get instance ids and keep their abilities',()=>{
 const a=['gm','gm','rick-dom'],b=['gm','zeong','oggo'];
 const f={fed:E.registerCustomSquad('fed',a,E.buildCustomDeck(a,()=>.3)),zeon:E.registerCustomSquad('zeon',b,E.buildCustomDeck(b,()=>.7))};
 const s=E.setupGame(()=>.5,f);assert.equal(s.units.length,6);assert.equal(new Set(s.units.map(u=>u.id)).size,6);
 assert.deepEqual(s.units.map(u=>u.id),['gm-fed','gm-fed-2','rick-dom','gm-zeon','zeong','oggo']);
 assert.deepEqual(s.units.slice(0,2).map(u=>[u.originalId,u.name,u.challenge,u.basicModel]),[['gm','GM #1',true,true],['gm','GM #2',true,true]]);
 assert.equal(s.units[3].name,'GM');assert.equal(s.units[3].originalId,'gm');
 // Abilities keyed on the card id still apply to every instance.
 s.garrisons=[];const [g1,g2,rd]=s.units;const put=(x,q,r)=>{x.zone='board';x.q=q;x.r=r;};put(g1,2,2);put(g2,3,2);put(rd,2,3);
 assert.deepEqual(E.challengePairs(s,[rd],'fed',true).map(p=>p.unit.id).sort(),['gm-fed','gm-fed-2']);assert(E.hasTrait(g2,'trait-ef'));
 for(const id of ['gm','ball','zaku-i','rick-dom','oggo','torohachi'])assert(E.massProducedUnit(id),id);assert(!E.massProducedUnit('zeong'));
 assert(E.mirrorSafeUnit('dx-gundam')&&E.mirrorSafeUnit('aerial')&&!E.mirrorSafeUnit('hero-gundam'));
 delete D.customSquads['custom-fed'];delete D.customSquads['custom-zeon'];delete D.tacticDecks['custom-fed'];delete D.tacticDecks['custom-zeon'];
});
found('Hover route tracking crosses impassable terrain like reachable() does (Delta Plus on Lockdown)',()=>{
 const a=['delta-plus','gm','ball'],b=['zaku-i','rick-dom','oggo'];
 const f={fed:E.registerCustomSquad('fed',a,E.buildCustomDeck(a,()=>.3)),zeon:E.registerCustomSquad('zeon',b,E.buildCustomDeck(b,()=>.7))};
 const prev=D.map;D.map=D.maps['operation-lockdown'];try{
  const s=E.setupGame(()=>.5,f);s.garrisons=[];const dp=s.units.find(x=>(x.originalId||x.id)==='delta-plus');dp.zone='board';dp.q=7;dp.r=4;dp.upgrades.speed=1;
  assert(E.hasHover(dp));const reach=E.reachable(s,dp,2);assert(reach.has(E.key(7,2)),'Hover reaches across the pillar');
  const path=E.shortestMovementPath(s,dp,2,{},{q:7,r:2});assert(path,'a tracked route exists');assert(path.some(h=>E.impassableAt(h.q,h.r)),'route crosses the pillar');assert(!E.impassableAt(path.at(-1).q,path.at(-1).r));
  const best=E.bestMovementPath(s,dp,2,{},{q:7,r:2},E.allEnemies(s,dp));assert(best,'scored route exists too');
 }finally{D.map=prev;}
 delete D.customSquads['custom-fed'];delete D.customSquads['custom-zeon'];delete D.tacticDecks['custom-fed'];delete D.tacticDecks['custom-zeon'];
});
found('Every official unit has its figurine for the relief view',()=>{
 const official=D.units.filter(u=>!D.teams[u.team]?.demo&&!D.teams[u.team]?.unofficial);
 assert(official.length>=25);for(const u of official){assert(u.figure,`${u.id} has no figurine`);assert(fs.existsSync(base+u.figure),u.figure);}
 const zeong=D.units.find(u=>u.id==='zeong');assert(fs.existsSync(base+zeong.headForm.figure));
});
found('AI plays Cowardly Reflex only when the Guncannon is threatened',()=>{
 assert(AI.shouldUseResponse({id:'cowardly-reflex'},{cowardThreat:true}));
 assert(!AI.shouldUseResponse({id:'cowardly-reflex'},{cowardThreat:false}));
 assert(!AI.shouldUseResponse({id:'cowardly-reflex'},{}));
});
found('AI sees Three-Pronged Assault for a mirrored Rick Dom and values the allies who join in',()=>{
 const a=['rick-dom','gm','ball'],b=['rick-dom','zaku-i','oggo'];
 const f={fed:E.registerCustomSquad('fed',a,E.buildCustomDeck(a,()=>.3)),zeon:E.registerCustomSquad('zeon',b,E.buildCustomDeck(b,()=>.7))};
 try{
  const s=E.setupGame(()=>.5,f);s.garrisons=[];s.objectives=[];
  const rd=s.units.find(x=>x.team==='zeon'&&x.originalId==='rick-dom');assert(rd,'Rick Dom is instanced in a mirror match');
  const ally=s.units.find(x=>x.team==='zeon'&&(x.originalId||x.id)==='zaku-i');const foe=s.units.find(x=>x.team==='fed'&&(x.originalId||x.id)==='gm');
  for(const u of s.units)u.zone='reserve';
  Object.assign(rd,{zone:'board',q:4,r:4});Object.assign(foe,{zone:'board',q:4,r:6});
  s.hands.zeon=['three-pronged-assault'];
  const alone=AI.tacticAttacksFrom(s,rd,D,E).find(x=>x.tactic?.id==='three-pronged-assault');assert(alone,'card offered to the instanced Rick Dom');
  Object.assign(ally,{zone:'board',q:5,r:4});
  const helped=AI.tacticAttacksFrom(s,rd,D,E).find(x=>x.tactic?.id==='three-pronged-assault');
  assert(helped.score>alone.score+20,'an ally in range raises the score');
 }finally{delete D.customSquads['custom-fed'];delete D.customSquads['custom-zeon'];delete D.tacticDecks['custom-fed'];delete D.tacticDecks['custom-zeon'];}
});
found('AI plays Neutralize before the roll, and values On-Site Integration and Special OPs above the Command threshold',()=>{
 assert(AI.shouldUseResponse({id:'neutralize'},{attackerAlive:true,neutralizeValue:20}));
 assert(!AI.shouldUseResponse({id:'neutralize'},{attackerAlive:true,neutralizeValue:10}));
 const a=['unicorn-gundam','gm','ball'],b=['zaku-i','rick-dom','oggo'];
 const f={fed:E.registerCustomSquad('fed',a,E.buildCustomDeck(a,()=>.3)),zeon:E.registerCustomSquad('zeon',b,E.buildCustomDeck(b,()=>.7))};
 try{
  const s=E.setupGame(()=>.5,f);s.garrisons=[];const uni=s.units.find(x=>x.id==='unicorn-gundam');Object.assign(uni,{zone:'board',q:4,r:4});
  const card=id=>D.tactics.find(c=>c.id===id);
  assert(AI.commandTacticScore(s,uni,card('on-site-integration'),D,E)>=52,'On-Site Integration reaches the hard-mode threshold');
  assert(uni.londoBell,'Unicorn is Londo Bell');
  assert(AI.commandTacticScore(s,uni,card('special-ops'),D,E)>=52,'Special OPs with one Londo Bell unit on the board');
 }finally{delete D.customSquads['custom-fed'];delete D.customSquads['custom-zeon'];delete D.tacticDecks['custom-fed'];delete D.tacticDecks['custom-zeon'];}
});
found('Combat damage is recorded for post-attack effects (Sayla’s Encouragement, Crowd Control)',()=>{
 const c=harness();c.load('noteAttackDamage','recordCombatStat');const a={attackDamagedIds:[]};
 c.noteAttackDamage(a,{id:'x'},{taken:2});c.noteAttackDamage(a,{id:'x'},{taken:1});c.noteAttackDamage(a,{id:'y'},{taken:0});
 assert.deepEqual([...a.attackDamagedIds],['x']);
 for(const site of ['noteAttackDamage(attacker,defender,applied)','noteAttackDamage(attacker,target,applied)','noteAttackDamage(returningUnit,returnTarget,applied)'])assert(src.includes(site),site);
});
found('Per-unit combat stats for the end-of-game image: damage dealt and kills',()=>{
 const c=harness();c.load('noteAttackDamage','recordCombatStat');
 const a={id:'a',weapons:[{}],attackDamagedIds:[]},t={id:'t',weapons:[{}],hp:2},g={id:'g',hp:0};
 c.noteAttackDamage(a,t,{taken:3});t.hp=0;c.noteAttackDamage(a,t,{taken:2});c.noteAttackDamage(a,g,{taken:1});
 assert.deepEqual({...c.state.unitStats.a},{damage:6,kills:1});
});
found('Random maps are reproducible, point-symmetric and playable, with a random game mode and scenery',()=>{
 const G=require(base+'mapgen.js');const prev=D.map;const modes=new Set(),decors=new Set();
 try{
  for(let seed=0;seed<25;seed++){
   const m=G.generate(seed);assert.equal(JSON.stringify(m),JSON.stringify(G.generate(seed)),'same seed, same map');
   const set=l=>new Set(l.map(([q,r])=>q+','+r));
   for(const k of ['elevation1','elevation2','water','impassable','minovsky']){const st=set(m[k]);for(const [q,r] of m[k]){const x=G.mirror(q,r);assert(st.has(x.q+','+x.r),`${k} symmetric`);}}
   const zeon=set(m.featureCoordinates.garrisons.zeon);for(const [q,r] of m.featureCoordinates.garrisons.fed){const x=G.mirror(q,r);assert(zeon.has(x.q+','+x.r),'garrisons mirror each other');}
   D.maps[m.id]=m;D.map=m;const s=E.setupGame(()=>.5,{fed:'white-devil',zeon:'rival'});
   assert.equal(s.objectives.length,m.mode==='fusion'?3:4);assert.equal(s.garrisons.length,14);
   assert.deepEqual(s.objectives.map(o=>o.vp),({fusion:[5,8,8],supply:[5,5,5,5]})[m.mode]||[5,5,8,8]);
   assert.equal(s.interactionPoints.length,m.mode==='fusion'?2:0);assert.equal(s.commandTowers.length,m.mode==='towers'?2:0);
   assert.equal(E.supplyScenario(s),m.mode==='supply');
   for(const k of ['interactionPoints','commandTowers']){const st=set(m.featureCoordinates[k]);for(const [q,r] of m.featureCoordinates[k]){const x=G.mirror(q,r);assert(st.has(x.q+','+x.r),k+' symmetric');}}
   modes.add(m.mode);decors.add(m.decor);
   delete D.maps[m.id];
  }
  assert.deepEqual([...modes].sort(),['fusion','supply','towers','zone']);assert.deepEqual([...decors].sort(),['espace','terre','ville']);
 }finally{D.map=prev;}
});

found('5 vs 5 random maps: 19 × 18 board, Carriers instead of Bases, 10 Garrisons a side, point-symmetric, 3 vs 3 seeds unchanged',()=>{
 const G=require(base+'mapgen.js');const prev=D.map;const modes=new Set();
 try{
  for(let seed=0;seed<30;seed++){
   const m=G.generate(seed,5);assert.equal(JSON.stringify(m),JSON.stringify(G.generate(seed,5)),'same seed, same map');
   assert.equal(m.id,'random5-'+seed);assert.equal(m.squadSize,5);assert.equal(m.carriers,true);assert.equal(m.cols,19);assert.equal(m.rows,18);
   const mirror=([q,r])=>[18-q,(q%2?16:17)-r],has=(list,p)=>list.some(([q,r])=>q===p[0]&&r===p[1]);
   const f=m.featureCoordinates;assert.equal(f.bases.length,0);
   const [z,fd]=[f.carriers.find(c=>c.team==='zeon'),f.carriers.find(c=>c.team==='fed')];
   z.cells.forEach((c,i)=>assert.deepEqual(mirror(c),fd.cells[i],'carriers mirror each other'));
   for(const k of ['elevation1','elevation2','water','impassable','minovsky'])for(const c of m[k])assert(has(m[k],mirror(c)),k+' symmetric');
   for(const c of f.garrisons.fed)assert(has(f.garrisons.zeon,mirror(c)),'garrisons mirror each other');
   assert(![...f.objectives,...f.garrisons.fed,...f.garrisons.zeon,...f.upgrades].some(([q,r])=>q%2&&r===17),'never on a missing hex');
   D.maps[m.id]=m;D.map=m;
   E.registerCustomSquad('fed',['dx-gundam','dx-guncannon','dx-guntank','gm','ball'],E.buildCustomDeck(['dx-gundam','dx-guncannon','dx-guntank','gm','ball'],()=>.5));
   E.registerCustomSquad('zeon',['zaku-i','rick-dom','zeong','zaku-minelayer','oggo'],E.buildCustomDeck(['zaku-i','rick-dom','zeong','zaku-minelayer','oggo'],()=>.5));
   const s=E.setupGame(()=>.5,{fed:'custom-fed',zeon:'custom-zeon'});
   assert.equal(s.garrisons.length,20);assert.equal(s.units.filter(u=>u.carrier).length,2);
   assert.equal(s.objectives.length,m.mode==='fusion'?3:4);assert.equal(E.supplyScenario(s),m.mode==='supply');
   modes.add(m.mode);delete D.maps[m.id];
  }
  assert.deepEqual([...modes].sort(),['fusion','supply','towers','zone']);
  assert.equal(G.generate(7).id,'random-7');assert.equal(G.generate(7).cols,15);
 }finally{D.map=prev;}
});

// ---- Livret officiel v1.0 : ligne de vue exacte (p.19-20), attaques de zone (p.24), collisions (p.34-35),
// ---- déploiement engagé (p.12, p.15), Boucliers transférés (p.37).
function terrainOnlyState(mapId){
 const previous=D.map;const m=D.maps[mapId];D.map={...m,featureCoordinates:{...m.featureCoordinates,bases:[]}};
 try{const s=E.setupGame(()=>.5);s.units.forEach(u=>u.zone='reserve');s.garrisons=[];return {s,restore:()=>{D.map=previous;}};}catch(e){D.map=previous;throw e;}
}
found('LOS p.19-20: a hex crossed only at its corner still blocks (Azure Fang 5,3 -> 8,1 through 7,2)',()=>{
 const {s,restore}=terrainOnlyState('azure-fang');try{
  assert.equal(E.elevationAt(s,7,2),1);assert.equal(E.elevationAt(s,5,3),1);
  assert.equal(E.hasLineOfSight(s,{q:5,r:3},{q:8,r:1}),false);
  assert(E.line({q:5,r:3},{q:8,r:1}).some(h=>h.q===7&&h.r===2));
 }finally{restore();}
});
found('LOS p.19-20: a line that truly crosses two hexes is not a "between two hexes" choice (Sleeping Leviathan 0,1 -> 1,6)',()=>{
 const {s,restore}=terrainOnlyState('sleeping-leviathan');try{
  assert.equal(E.elevationAt(s,1,3),1);assert.equal(E.hasLineOfSight(s,{q:0,r:1},{q:1,r:6}),false);
 }finally{restore();}
});
found('LOS p.20: a line along a shared edge lets the attacker pick the clear hex (Azure Fang 2,0 -> 1,1)',()=>{
 const {s,restore}=terrainOnlyState('azure-fang');try{
  assert.equal(E.elevationAt(s,2,1),1);assert.equal(E.elevationAt(s,1,0),0);
  assert.equal(E.lineVariants({q:2,r:0},{q:1,r:1}).length,2);
  assert.equal(E.hasLineOfSight(s,{q:2,r:0},{q:1,r:1}),true);
 }finally{restore();}
});
found('LOS p.20: the choice is made independently at each shared edge (Sleeping Leviathan 0,0 -> 3,4)',()=>{
 const {s,restore}=terrainOnlyState('sleeping-leviathan');try{
  assert.equal(E.hasLineOfSight(s,{q:0,r:0},{q:3,r:4}),true);
  assert(E.lineVariants({q:0,r:0},{q:3,r:4}).every(path=>path.some(h=>E.elevationAt(s,h.q,h.r)===1)),'both one-sided paths are blocked: only a mixed choice is clear');
 }finally{restore();}
});
found('AoE p.24: terrain blocks as for normal LOS, but enemy Units and Garrisons never do',()=>{
 const {s,restore}=terrainOnlyState('azure-fang');try{
  assert.equal(E.elevationAt(s,0,5),1);assert.equal(E.elevationAt(s,0,6),1);assert.equal(E.elevationAt(s,0,7),0);
  assert.equal(E.hasTwinBusterLine(s,{q:0,r:5,team:'fed'},{q:0,r:7}),false,'terrain level with the higher shooter blocks');
 }finally{restore();}
 const c=harness();const a=c.unit('wing-zero-ew',0,0),blocker=c.unit('zaku-enforcer',0,2),t=c.unit('chars-zaku',0,4);
 assert.equal(E.hasLineOfSight(c.state,a,t),false);assert.equal(E.hasTwinBusterLine(c.state,a,t),true);
 c.state.garrisons=[{id:'g',team:'zeon',q:0,r:3,hp:1}];assert.equal(E.hasTwinBusterLine(c.state,a,t),true);
});
found('AoE p.24: an enemy Base still blocks; an Ignore LOS weapon is never blocked',()=>{
 const c=harness();assert.equal(D.map.featureCoordinates.bases.find(b=>b.team==='zeon').q,7);
 const a=c.unit('wing-zero-ew',5,0),t=c.unit('chars-zaku',9,0);
 assert.equal(E.hasTwinBusterLine(c.state,a,t),false);assert.equal(E.hasTwinBusterLine(c.state,a,t,{ignoreLos:true}),true);
});
found('Push p.34: a target can be Pushed into Impassable Terrain, which is a collision (Operation Lockdown)',()=>{
 const previous=D.map;D.map=D.maps['operation-lockdown'];try{
  const s=E.setupGame(()=>.5);s.garrisons=[];assert(E.impassableAt(7,3));
  const source=s.units.find(u=>u.team==='fed'),target=s.units.find(u=>u.team==='zeon');
  Object.assign(source,{zone:'board',q:5,r:2});Object.assign(target,{zone:'board',q:6,r:3});
  const option=E.pushDirectionOptions(s,source,target).find(o=>o.q===7&&o.r===3);assert(option,'impassable hex offered');
  assert.equal(E.forcedPushStep(s,target,option.direction).type,'collision');
 }finally{D.map=previous;}
});
found('Deploy p.12/p.15: a unit on its Base is Engaged by an adjacent enemy at the same elevation',()=>{
 const c=harness();const u=c.state.units.find(x=>x.team==='fed');E.beginDeploy(c.state,u);
 const enemy=c.state.units.find(x=>x.team==='zeon');const [q,r]=E.neighbors(u.q,u.r)[0];Object.assign(enemy,{zone:'board',q,r});
 assert.equal(E.engagedEnemies(c.state,u).length,1);
 assert(E.movementBudget(c.state,u,3)<3,'the -1 Engagement penalty applies to the deploying move');
});
found('Shields p.37: Material Transfer reactivates the Shields that change unit and keeps the others as they were',()=>{
 const c=harness({fed:'unicorn',zeon:'zeon'});c.load('uniTransfer');c.isAiTeam=()=>true;
 const giver=c.state.units.find(u=>u.team==='fed'),taker=c.state.units.filter(u=>u.team==='fed')[1];
 Object.assign(giver,{zone:'board',q:0,r:0});Object.assign(taker,{zone:'board',q:0,r:1});
 giver.upgrades={shield:0,speed:0,strength:0};giver.inactiveShields=0;taker.upgrades={shield:2,speed:0,strength:0};taker.inactiveShields=2;
 c.uniTransfer(giver,taker,()=>{});
 assert.equal(giver.upgrades.shield,2);assert.equal(giver.inactiveShields,0,'received Shields are face up');assert.equal(taker.inactiveShields,0);
});
found('AoE p.26: an ability Accuracy bonus that applies to one target (Corax) applies to every target of the attack',()=>{
 const c=harness();const a=c.unit('wing-zero-ew',0,0),t1=c.unit('zaku-enforcer',0,3),t2=c.unit('chars-zaku',3,3);
 c.state.rws=[{id:'corax-x',team:'fed',rwsType:'corax',zone:'board',q:0,r:4,hp:1}];
 const base=E.attackAccuracy(c.state,a,t2);
 a.aoeSharedTargets=[{q:t1.q,r:t1.r},{q:t2.q,r:t2.r}];
 assert.equal(E.attackAccuracy(c.state,a,t2),base+1);
 a.aoeSharedTargets=null;assert.equal(E.attackAccuracy(c.state,a,t2),base);
});
found('Attack p.25 step 6a: attacker after-roll cards, then Disarm, then the defender\'s Quick Block',()=>{
 const c=harness();c.load('deferDisarmReroll','runDeferredDisarm','offerAfterAttackRollTactics');const order=[];
 c.offerStrikethrough=(a,t,w,r,cb)=>{order.push('strikethrough');cb();};c.offerClaimingVengeanceObjective=(a,t,w,cb)=>{order.push('claiming');cb();};
 c.resolveDisarmReroll=(a,d,w,r,cb)=>{order.push('disarm');cb();};c.offerQuickBlock=(a,e,red,cb)=>{order.push('quick-block');cb();};
 const a=c.unit('hero-gundam',0,0),d=c.unit('zaku-enforcer',0,1),result={disarmedPending:true};
 c.deferDisarmReroll(a,d,a.weapons[0],result,()=>{order.push('deferred');c.offerAfterAttackRollTactics(a,d,a.weapons[0],result,{},()=>order.push('done'));});
 assert.deepEqual(order,['deferred','strikethrough','claiming','disarm','quick-block','done']);
});
found('Deploy p.12: a deployed unit is on the board on its Base, may attack from there, and must leave the Base before ending',()=>{
 const c=harness();const u=c.state.units.find(x=>x.id==='hero-gundam');E.beginDeploy(c.state,u);
 assert.equal(u.zone,'board');assert(c.leavingBase(u));
 const base=D.map.featureCoordinates.bases.find(b=>b.team===u.team);assert.equal(u.q,base.q);assert.equal(u.r,base.r);
 const enemy=c.state.units.find(x=>x.team==='zeon');const [q,r]=E.neighbors(u.q,u.r)[0];Object.assign(enemy,{zone:'board',q,r});
 assert(E.legalWeaponTargets(c.state,u,u.weapons[0]).some(t=>t.id===enemy.id),'can attack an adjacent enemy from the Base');
 const [q2,r2]=E.neighbors(u.q,u.r).find(([a,b])=>!(a===q&&b===r));Object.assign(u,{q:q2,r:r2});assert(!c.leavingBase(u),'off the Base');
});
found('Card audit: an SP weapon has a legal target only within its 3-hex pattern reach, never at any range',()=>{
 const c=harness({fed:'pa01-fed',zeon:'zeon'});const g=c.state.units.find(u=>u.id==='pa-guntank');Object.assign(g,{zone:'board',q:2,r:2});
 const bop=g.weapons.find(w=>w.aoe==='bopMissile');const far=c.unit('zaku-enforcer',2,9),near=c.unit('chars-zaku',2,5);
 const ids=E.legalWeaponTargets(c.state,g,bop).map(t=>t.id);assert(!ids.includes(far.id),'10 hexes away is out of reach');assert(ids.includes(near.id));
});
found('Card audit p.29: every playable after-roll defence card is offered and the defender chooses (Quick Block no longer hides the others)',()=>{
 const c=harness();c.load('offerQuickBlock','responseCardReady');let offered=null;
 c.factionHasTactic=()=>true;c.inHand=(team,id)=>['quick-block','formation-defense','zeon-fortification'].includes(id);c.isUsed=()=>false;
 c.getTactic=id=>({id,name:id});c.openResponse=(cards,onPlay,onSkip)=>{offered=cards.map(x=>x.id);onSkip();};
 const a=c.unit('hero-gundam',0,0),d=c.unit('zaku-enforcer',0,1);
 c.offerQuickBlock(a,[{target:d,result:{damage:3}}],{},()=>{});
 assert.deepEqual(offered,['quick-block','formation-defense','zeon-fortification']);
 c.offerQuickBlock(a,[{target:d,result:{damage:0}}],{},()=>{});
 assert.deepEqual(offered,['zeon-fortification'],'at 0 damage only the card with a counter-effect stays playable');
});
found('Card audit ST01-U01: Beam Saber deactivates every Shield after the roll, before damage',()=>{
 const c=harness();c.load('offerWeaponAfterRollEffectCore');const a=c.unit('hero-gundam',0,0),d=c.unit('zaku-enforcer',0,1);
 d.upgrades.shield=2;d.inactiveShields=0;const saber=a.weapons.find(w=>w.effect==='disableAllShields');
 c.offerWeaponAfterRollEffectCore(a,d,saber,()=>{});assert.equal(d.inactiveShields,2);
 const hp=d.hp;E.applyDamage(d,5,{sourceType:'attack'});assert.equal(d.hp,hp-5,'no active Shield left to block');
});
found('Card audit EX01-T04..T08: Londo Bell cards need a Londo Bell unit, not just any Unicorn-box unit',()=>{
 const fsb=D.tactics.find(t=>t.id==='full-system-burn');
 assert.equal(E.tacticAllowedForSquad(fsb,['torohachi','gm','ball']),false);
 assert.equal(E.tacticAllowedForSquad(fsb,['delta-plus','gm','ball']),true);
 assert.equal(E.tacticAllowedForSquad(D.tactics.find(t=>t.id==='grunts-guard'),['gm','ball','zaku-i']),true);
});
found('Card audit EX02-T04/T05: Dismantle and Drone Assault are playable by any active unit (Asticassia is a deck-building trait)',()=>{
 const c=harness();c.load('exCommandIssue');const u=c.unit('hero-gundam',0,0);
 assert.notEqual(c.exCommandIssue({id:'dismantle'},u),'Unité Asticassia requise');
 assert.notEqual(c.exCommandIssue({id:'drone-assault'},u),'Unité Asticassia requise');
 assert.equal(c.exCommandIssue({id:'interference-pattern'},u),'Unité Asticassia requise');
});
found('Card audit DX01-T09/T22: a moved Garrison pays elevation like any movement and may pass through allies',()=>{
 const c=harness();c.load('dxGarrisonMoves');const g={id:'g1',team:'fed',q:5,r:5,hp:1};c.state.garrisons=[g];
 const flat=c.dxGarrisonMoves(g).length;
 for(const [q,r] of E.neighbors(5,5))c.state.board[E.key(q,r)].elevation=1;
 assert(c.dxGarrisonMoves(g).length<flat,'climbing costs 2, so fewer hexes are reachable');
 for(const [q,r] of E.neighbors(5,5))c.state.board[E.key(q,r)].elevation=0;
 const [aq,ar]=E.neighbors(5,5)[0];c.unit('hero-gundam',aq,ar);
 assert(!c.dxGarrisonMoves(g).some(h=>h.q===aq&&h.r===ar),'cannot end on an ally');
 assert(c.dxGarrisonMoves(g).length>=flat-1,'allies can be passed through: at most their own hex is lost');
});
found('Daily challenge: same squads, decks and map for everyone on a given date, legal squads and 9-card decks',()=>{
 const c=harness();c.load('seededRandom','dailyChallenge');c.ensureMap=id=>/^random-\d+$/.test(id);
 const a=c.dailyChallenge(new Date(2026,11,8)),b=c.dailyChallenge(new Date(2026,11,8)),other=c.dailyChallenge(new Date(2026,11,9));
 assert.deepEqual(a,b);assert.equal(a.key,'2026-12-08');assert.notDeepEqual(a.player,other.player);
 for(const squad of [a.player,a.ai]){assert.equal(E.validateSquad(squad,3),'');assert.equal(new Set(squad).size,3);}
 assert(!a.ai.some(id=>a.player.includes(id)&&!E.mirrorSafeUnit(id)));
 for(const [units,deck] of [[a.player,a.playerDeck],[a.ai,a.aiDeck]]){assert.equal(deck.length,9);assert(deck.every(id=>E.tacticAllowedForSquad(D.tactics.find(t=>t.id===id),units)));}
 assert(/^random-\d+$/.test(a.mapId));
 assert(!a.five&&!other.five,'weekdays stay 3 vs 3');
});
found('Daily challenge on Sundays: 5 vs 5 random map, one Deluxe Set 01 box side each, matching Carriers',()=>{
 const c=harness();c.load('seededRandom','dailyChallenge');c.ensureMap=id=>/^random5?-\d+$/.test(id);
 const sunday=new Date(2026,11,13),s=c.dailyChallenge(sunday);assert.equal(sunday.getDay(),0);
 assert.deepEqual(s,c.dailyChallenge(new Date(2026,11,13)));assert(s.five);assert(/^random5-\d+$/.test(s.mapId));
 const box=side=>D.units.filter(u=>u.team==='dx01-'+side&&!u.carrier).map(u=>u.id).sort();
 assert.deepEqual([...s.player].sort(),box(s.playerBox));assert.deepEqual([...s.ai].sort(),box(s.playerBox==='fed'?'zeon':'fed'));
 for(const [units,deck] of [[s.player,s.playerDeck],[s.ai,s.aiDeck]]){assert.equal(E.validateSquad(units,5),'');assert.equal(deck.length,9);assert(deck.every(id=>E.tacticAllowedForSquad(D.tactics.find(t=>t.id===id),units)));}
 assert.equal(s.carriers.fed,s.playerBox==='fed'?'white-base':'musai');assert.notEqual(s.carriers.fed,s.carriers.zeon);
 const sides=new Set([0,1,2,3,4,5,6,7].map(w=>c.dailyChallenge(new Date(2026,11,13+7*w)).playerBox));assert.equal(sides.size,2,'both box sides come up over the Sundays');
});
found('Achievements unlock from recorded games, including games recorded before achievements existed',()=>{
 const c=harness();c.load('unlockedAchievements','unlockAchievements');const store={};c.storeGet=(k,f)=>store[k]??f;c.storeSet=(k,v)=>{store[k]=v;return true;};
 c.ACHIEVEMENTS=[{id:'first-win',test:gs=>gs.some(g=>g.won)},{id:'beat-hard',test:gs=>gs.some(g=>g.won&&g.mode==='ai'&&g.aiMode==='hard')}];c.ACHIEVEMENTS_KEY='ach';
 const old={mode:'ai',aiMode:'hard',winner:'fed',humanSide:'fed'};
 const fresh=c.unlockAchievements([old],old);assert.deepEqual(fresh.map(a=>a.id),['first-win','beat-hard']);
 assert.deepEqual(c.unlockAchievements([old],old),[],'already unlocked');
});
found('Match report: destructions, Objective captures and Objective scoring are recorded with their Timeline step',()=>{
 const c=harness();const z=c.unit('zaku-enforcer',3,3,0);c.state.currentTick=7;
 assert(E.defeatUnit(c.state,z,'fed'));
 const k=c.state.matchEvents.find(e=>e.kind==='kill');assert.equal(k.t,7);assert.equal(k.team,'fed');assert.equal(k.vp,z.vp);
 const o=c.state.objectives[0];o.owner=null;const g=c.unit('hero-gundam',o.q,o.r);c.state.currentTick=12;
 E.contestObjectives(c.state,g);
 assert(c.state.matchEvents.some(e=>e.kind==='capture'&&e.t===12&&e.team==='fed'));
});
found('Match report: the decisive step is where the winner takes the lead for good; key moments are sorted and capped',()=>{
 const c=harness();c.load('reportDecisiveTick','reportMoments');c.esc=s=>String(s);c.state.winner='zeon';
 c.state.vpHistory=[{t:1,fed:0,zeon:0},{t:2,fed:3,zeon:0},{t:3,fed:3,zeon:5},{t:4,fed:6,zeon:5},{t:5,fed:6,zeon:8},{t:6,fed:6,zeon:9}];
 assert.equal(c.reportDecisiveTick(),5);
 c.state.vpHistory=[{t:1,fed:0,zeon:0},{t:20,fed:5,zeon:5}];assert.equal(c.reportDecisiveTick(),null,'never ahead before the end');
 c.state.matchEvents=[{t:9,kind:'kill',team:'fed',unit:'Zaku',vp:3},{t:10,kind:'score',team:'zeon',vp:5},{t:10,kind:'score',team:'zeon',vp:8},
  ...Array.from({length:20},(_,i)=>({t:1+i%9,kind:i%2?'capture':'neutralize',team:'fed',unit:'GM',objective:1}))];
 const rows=c.reportMoments();
 assert(rows.length<=14,'capped');assert(!rows.some(r=>/neutralise/.test(r.text)),'neutralisations dropped first');
 assert(rows.some(r=>/\+13 PV/.test(r.text)),'Objective scoring grouped per side and Phase end');
 for(let i=1;i<rows.length;i++)assert(rows[i-1].t<=rows[i].t,'chronological');
});
found('QR code: invitation links fit, the layout follows the standard (finder patterns, timing, dark module)',()=>{
 const Q=require(base+'qr.js');
 const {size,version,modules:m}=Q.encode('https://gaonline.example/?join=ABCD');
 assert.equal(size,version*4+17);assert(version<=3);
 for(const [x,y] of [[0,0],[size-7,0],[0,size-7]]){assert(m[y][x]&&m[y+6][x+6]&&!m[y+1][x+1]&&m[y+3][x+3],'finder at '+x+','+y);}
 for(let i=8;i<size-8;i++)assert.equal(m[6][i],i%2===0,'timing');
 assert(m[size-8][8],'dark module');
 assert.equal(Q.encode('x'.repeat(213)).version,10);assert.throws(()=>Q.encode('x'.repeat(214)));
 assert(/^<svg[^>]+viewBox="0 0 \d+ \d+"/.test(Q.svg('a',{label:'<x>'}))&&!Q.svg('a',{label:'<x>'}).includes('<x>'));
});
function ghostColony(){
 const prev=D.map;D.map=D.maps['operation-ghost-colony'];
 E.registerCustomSquad('fed',['dx-gundam','dx-guncannon','dx-guntank','gm','ball'],E.buildCustomDeck(['dx-gundam','dx-guncannon','dx-guntank','gm','ball'],()=>.5));
 E.registerCustomSquad('zeon',['zaku-i','rick-dom','zeong','zaku-minelayer','oggo'],E.buildCustomDeck(['zaku-i','rick-dom','zeong','zaku-minelayer','oggo'],()=>.5));
 const s=E.setupGame(()=>.5,{fed:'custom-fed',zeon:'custom-zeon'});return {s,restore:()=>{D.map=prev;}};
}
found('Operation Ghost Colony: 19 × 18 board transcribed point-symmetrically, 10 Garrisons a side, two Carriers instead of Bases',()=>{
 const {s,restore}=ghostColony();try{
  const m=D.maps['operation-ghost-colony'],f=m.featureCoordinates,mirror=([q,r])=>[18-q,(q%2?16:17)-r],has=(list,p)=>list.some(([q,r])=>q===p[0]&&r===p[1]);
  for(const [a,b] of [[f.garrisons.fed,f.garrisons.zeon],[f.upgrades,f.upgrades],[f.energy,f.energy],[f.commandTowers,f.commandTowers],[m.elevation1,m.elevation1],[m.elevation2,m.elevation2]])for(const p of a)assert(has(b,mirror(p)),JSON.stringify(p));
  assert(has(f.objectives,mirror(f.objectives[0]))&&has(f.objectives,mirror(f.objectives[2])));
  assert.equal(s.garrisons.length,20);assert.equal(s.units.length,12);
  const wb=s.units.find(u=>u.carrier&&u.team==='fed'),mu=s.units.find(u=>u.carrier&&u.team==='zeon');
  assert.equal(wb.originalId,'white-base');assert.equal(mu.originalId,'musai');assert.deepEqual([wb.q,wb.r],[10,15]);assert.equal(E.unitAt(s,10,17),wb);
  for(const u of [wb,mu])assert(u.carrierCells.every(c=>E.inBounds(c.q,c.r)));
 }finally{restore();}
});
found('Carriers move as a rigid 3-hex line led by the bow or the stern, never moved by abilities, Push or Pull',()=>{
 const {s,restore}=ghostColony();try{
  const wb=s.units.find(u=>u.carrier&&u.team==='fed');E.placeCarrier(wb,[{q:12,r:9},{q:12,r:10},{q:12,r:11}]);const moves=E.carrierMoves(s,wb,3);assert(moves.size>10);
  for(const m of moves.values()){
   const [f,mid,b]=m.cells;assert.equal(E.hexDistance(f,mid),1);assert.equal(E.hexDistance(mid,b),1);assert.equal(E.hexDistance(f,b),2,'straight line');
   assert(m.cost>=1&&m.cost<=3);assert(m.cells.every(c=>E.inBounds(c.q,c.r)&&!E.garrisonAt(s,c.q,c.r)));
   const lv=E.elevationAt(s,f.q,f.r);assert(m.cells.every(c=>E.elevationAt(s,c.q,c.r)===lv));
  }
  assert(['front','back'].every(lead=>[...moves.values()].some(m=>m.lead===lead)));
  assert.equal(E.reachable(s,wb,3).size,0);
  const g=s.units.find(u=>u.id==='dx-gundam');E.beginDeploy(s,g);
  assert.equal(E.hexDistance(g,wb.carrierCells[1]),1,'deployed next to the middle hex');Object.assign(g,{q:11,r:10});
  assert.equal(E.pushDirectionOptions(s,g,wb).length,0);assert.equal(E.pullDirectionOptions(s,g,wb).length,0);
  assert.equal(E.engagedTargets(s,g).length,0,'Carriers neither engage nor are engaged');
 }finally{restore();}
});
found('Carriers: range and LOS from the bow (own hull blocks), targetable on any hex, disabled when defeated',()=>{
 const {s,restore}=ghostColony();try{
  const wb=s.units.find(u=>u.carrier&&u.team==='fed'),mu=s.units.find(u=>u.carrier&&u.team==='zeon');
  E.placeCarrier(mu,[{q:10,r:11},{q:10,r:10},{q:10,r:9}]);
  assert.equal(E.distance(E.attackOrigin(wb),mu),4);assert(E.legalWeaponTargets(s,wb,wb.weapons[0]).some(t=>t.id===mu.id));
  // Une Unité derrière la White Base : hors de vue depuis la proue, la coque fait écran.
  const z=s.units.find(u=>u.id==='zaku-i');Object.assign(z,{zone:'board',q:10,r:17});const back=wb.carrierCells[2];
  E.placeCarrier(wb,[{q:10,r:13},{q:10,r:14},{q:10,r:15}]);z.q=10;z.r=16;
  assert(!E.hasLineOfSight(s,wb,z),'own hull blocks');assert.equal(E.distance(E.attackOrigin(wb),z),3);
  // Ciblé : n'importe quelle case de la coque, et Force +3 du Musaï contre un vaisseau.
  assert(E.legalWeaponTargets(s,z,z.weapons[0]).some(t=>t.id===wb.id),'Zaku I adjacent to the stern can shoot the Carrier');
  assert.equal(E.attackStrengthBonus(s,mu,wb,mu.weapons[0])-E.attackStrengthBonus(s,mu,z,mu.weapons[0]),3);
  wb.hp=0;assert(E.defeatUnit(s,wb,'zeon'));assert(wb.disabled);assert.equal(s.vp.zeon,15);assert.equal(wb.zone,'board');assert.equal(E.unitAt(s,10,14),wb,'still blocks');
  assert(!E.livingEnemies(s,z).includes(wb));s.currentTick=wb.tl;assert.notEqual(E.chooseNextUnit(s)?.id,wb.id);
 }finally{restore();}
});
found('Ghost Colony Command Towers: Strength +1 per tower held by one of the side\'s units',()=>{
 const {s,restore}=ghostColony();try{
  const g=s.units.find(u=>u.id==='gm');const [t1,t2]=s.commandTowers;
  assert.equal(E.commandTowerStrength(s,'fed'),0);Object.assign(g,{zone:'board',q:t1.q,r:t1.r});assert.equal(E.commandTowerStrength(s,'fed'),1);
  const b=s.units.find(u=>u.id==='ball');Object.assign(b,{zone:'board',q:t2.q,r:t2.r});assert.equal(E.commandTowerStrength(s,'fed'),2);assert.equal(E.commandTowerStrength(s,'zeon'),0);
 }finally{restore();}
});
function starOne(){
 const prev=D.map;D.map=D.maps['operation-star-one'];
 const fed=['dx-gundam','dx-guncannon','dx-guntank','gm','ball'],zeon=['zaku-i','rick-dom','zeong','zaku-minelayer','oggo'];
 E.registerCustomSquad('fed',fed,E.buildCustomDeck(fed,()=>.5));E.registerCustomSquad('zeon',zeon,E.buildCustomDeck(zeon,()=>.5));
 const s=E.setupGame(()=>.5,{fed:'custom-fed',zeon:'custom-zeon'});return {s,restore:()=>{D.map=prev;}};
}
found('Operation Star One setup: Kycilia\'s Command Post, 5 Objectives, scenario cards forced into 9-card decks and never offered elsewhere',()=>{
 const {s,restore}=starOne();try{
  const post=E.kyciliaPost(s);assert.deepEqual([post.q,post.r,post.hp,post.team],[9,7,10,'zeon']);
  assert.deepEqual(s.objectives.map(o=>o.vp),[5,5,5,8,5]);assert.equal(s.garrisons.filter(g=>!g.kyciliaPost).length,20);
  for(const [team,ids] of [['fed',['hyperspeed','amuros-guidance','n-field-assault']],['zeon',['casvals-vengeance','kycilias-final-stand','n-field-defense']]]){
   const deck=[...s.hands[team],...s.tacticDecks[team]];assert.equal(deck.length,9);for(const id of ids)assert(deck.includes(id),id);assert.equal(new Set(deck).size,9);}
  assert(D.tactics.filter(c=>c.scenario).every(c=>!E.tacticAllowedForSquad(c,['dx-gundam','zeong','gm'])));
  assert.equal(E.engagedGarrisons(s,Object.assign(s.units.find(u=>u.id==='gm'),{zone:'board',q:9,r:8})).filter(g=>g.kyciliaPost).length,0,'the post does not engage');
 }finally{restore();}
});
found('Star One: Kycilia Accuracy +1 within 3 hexes, Vantage Point owner, White Base crash-landing places 4 Evacuation Launches worth 5 VP',()=>{
 const {s,restore}=starOne();try{
  const z=Object.assign(s.units.find(u=>u.id==='zaku-i'),{zone:'board',q:9,r:10}),g=Object.assign(s.units.find(u=>u.id==='gm'),{zone:'board',q:14,r:13});
  assert.equal(E.kyciliaAccuracy(s,z),1);assert.equal(E.kyciliaAccuracy(s,g),0);z.q=14;z.r=2;assert.equal(E.kyciliaAccuracy(s,z),0);
  assert.equal(E.vantageController(s),null);E.vantageObjective(s).owner='fed';assert.equal(E.vantageController(s),'fed');
  const wb=s.units.find(u=>u.carrier&&u.team==='fed');assert(!E.whiteBaseCanCrash(s,wb));
  const o1=s.objectives[0];E.placeCarrier(wb,[{q:o1.q+1,r:o1.r},{q:o1.q+2,r:o1.r},{q:o1.q+3,r:o1.r}]);
  assert(E.whiteBaseCanCrash(s,wb));assert(E.crashWhiteBase(s,wb));assert(wb.disabled);assert.equal(s.vp.zeon,0,'no VP for Zeon');
  assert.equal(s.evacLaunches.length,4);assert.deepEqual(s.evacLaunches.map(l=>[l.q,l.r]),s.objectives.slice(0,4).map(o=>[o.q,o.r]));
  Object.assign(g,{q:o1.q,r:o1.r-1});assert.equal(E.evacRescueTargets(s,g).length,1);
  Object.assign(z,{q:o1.q,r:o1.r});assert(E.evacPinned(s,s.evacLaunches[0]));assert.equal(E.evacRescueTargets(s,g).length,0,'a Zeon unit on the launch blocks it');
 }finally{restore();}
});
found('Star One Newtype Duel: Gundam defeating Zeong scores 5 extra VP, a GM does not',()=>{
 const {s,restore}=starOne();try{
  const zeong=Object.assign(s.units.find(u=>u.id==='zeong'),{zone:'board',q:5,r:9,hp:0,lastHitBy:'dx-gundam'});
  Object.assign(s.units.find(u=>u.id==='dx-gundam'),{zone:'board',q:5,r:10});
  E.defeatUnit(s,zeong,'fed');assert.equal(s.vp.fed,zeong.vp+5);
  const zaku=Object.assign(s.units.find(u=>u.id==='zaku-i'),{zone:'board',q:6,r:9,hp:0,lastHitBy:'gm'});const before=s.vp.fed;E.defeatUnit(s,zaku,'fed');assert.equal(s.vp.fed,before+zaku.vp);
 }finally{restore();}
});
found('Rulebook v1.2: Challenge never involves a Carrier (it cannot swap places)',()=>{
 const {s,restore}=ghostColony();try{
  const wb=s.units.find(u=>u.carrier&&u.team==='fed'),gm=Object.assign(s.units.find(u=>u.id==='gm'),{zone:'board',q:11,r:15,challenge:true});
  assert(!E.challengePairs(s,[wb],'fed').length,'no swap with a Carrier as defender');
  const ball=Object.assign(s.units.find(u=>u.id==='ball'),{zone:'board',q:12,r:15});
  assert(E.challengePairs(s,[ball],'fed').some(p=>p.unit===gm),'ordinary allies still can');
 }finally{restore();}
});
found('5 vs 5 setup honours the chosen Carriers and the 6 chosen Star One cards (illegal choices fall back to the deck)',()=>{
 const prev=D.map;D.map=D.maps['operation-star-one'];try{
  const fed=['dx-gundam','dx-guncannon','dx-guntank','gm','ball'],zeon=['zaku-i','rick-dom','zeong','zaku-minelayer','oggo'];
  E.registerCustomSquad('fed',fed,E.buildCustomDeck(fed,()=>.5));E.registerCustomSquad('zeon',zeon,E.buildCustomDeck(zeon,()=>.5));
  const six=D.tactics.filter(c=>E.tacticAllowedForSquad(c,fed)).map(c=>c.id).slice(-6);
  const s=E.setupGame(()=>.5,{fed:'custom-fed',zeon:'custom-zeon'},{carriers:{fed:'musai',zeon:'musai'},scenarioDecks:{fed:six,zeon:['epic-shot','x','y','z','w','v']}});
  assert.deepEqual(s.units.filter(u=>u.carrier).map(u=>u.originalId).sort(),['musai','musai']);
  const deck=[...s.hands.fed,...s.tacticDecks.fed];for(const id of [...six,'hyperspeed','amuros-guidance','n-field-assault'])assert(deck.includes(id),id);
  const zdeck=[...s.hands.zeon,...s.tacticDecks.zeon];assert.equal(zdeck.length,9);assert(!zdeck.includes('epic-shot'));
 }finally{D.map=prev;}
});
