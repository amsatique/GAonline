(function (root) {
  "use strict";

  const DATA = root.GA_DATA || (typeof require !== "undefined" ? require("./data.js") : null);
  const DIR_EVEN = [[1,-1],[1,0],[0,1],[-1,0],[-1,-1],[0,-1]];
  const DIR_ODD  = [[1,0],[1,1],[0,1],[-1,1],[-1,0],[0,-1]];
  const key = (q, r) => `${q},${r}`;
  const fromKey = value => value.split(",").map(Number);
  const timelineSlot = value => ((value - 1) % 10) + 1;
  const inBounds = (q, r) => {
    if(q < 0 || q >= DATA.map.cols || r < 0 || r >= DATA.map.rows)return false;
    if((DATA.map.invalidCells||[]).some(([iq,ir])=>iq===q&&ir===r))return false;
    // Terrain infranchissable : traité comme hors plateau (pas d'entrée, bloque la ligne de vue).
    return !impassableAt(q,r);
  };
  function impassableAt(q,r){return (DATA.map.impassable||[]).some(([iq,ir])=>iq===q&&ir===r);}

  function matchSidePalette(factions, team) {
    const faction=factions?.[team]||team;
    if(faction==="zeon")return "red";
    if(faction==="fed")return "blue";
    const opposingSide=team==="fed"?"zeon":"fed";
    const opposingFaction=factions?.[opposingSide]||opposingSide;
    if(opposingFaction==="zeon")return "blue";
    if(opposingFaction==="fed")return "red";
    return team==="fed"?"blue":"red";
  }

  function rawNeighbors(q, r) {
    const dirs = q & 1 ? DIR_ODD : DIR_EVEN;
    return dirs.map(([dq, dr]) => [q + dq, r + dr]);
  }
  function neighbors(q, r) {
    const dirs = q & 1 ? DIR_ODD : DIR_EVEN;
    return dirs.map(([dq, dr]) => [q + dq, r + dr]).filter(([nq, nr]) => inBounds(nq, nr));
  }

  function oddqToCube(q, r) {
    const x = q;
    const z = r - (q - (q & 1)) / 2;
    return { x, y: -x - z, z };
  }

  function cubeToOddq(cube) {
    return [cube.x, cube.z + (cube.x - (cube.x & 1)) / 2];
  }

  // Vaisseaux (livret p.41-42) : une pièce de 3 cases (avant, milieu, arrière). La position de l'Unité (q, r) est
  // sa case avant ; `carrierCells` donne les trois cases. Pour les distances, on prend la case la plus proche.
  function onBoardCells(x){return x&&x.carrierCells&&x.zone==="board"?x.carrierCells:null;}
  function distance(a, b) {
    const ca=onBoardCells(a),cb=onBoardCells(b);
    if(ca||cb){let best=Infinity;for(const x of ca||[a])for(const y of cb||[b])best=Math.min(best,hexDistance(x,y));return best;}
    return hexDistance(a,b);
  }
  function hexDistance(a, b) {
    const ac = oddqToCube(a.q, a.r);
    const bc = oddqToCube(b.q, b.r);
    return Math.max(Math.abs(ac.x - bc.x), Math.abs(ac.y - bc.y), Math.abs(ac.z - bc.z));
  }

  // Ligne de vue (livret p.19-20) : on trace la ligne de centre à centre et on retient toutes les cases
  // qu'elle traverse réellement. Calcul exact en coordonnées mises à l'échelle (cases à sommet plat,
  // colonnes impaires décalées vers le bas, comme le plateau dessiné) : centre (3q, 2r+parité) ; une case
  // est l'intersection des trois bandes |Y| ≤ 1, |X+Y| ≤ 2, |X−Y| ≤ 2 autour de son centre.
  // - Une case traversée sur une longueur non nulle compte, même si la ligne n'en coupe qu'un coin.
  // - Un simple contact par un sommet ne compte pas (longueur nulle).
  // - Quand la ligne longe exactement l'arête commune à deux cases (même portion de ligne dans les deux),
  //   elle passe « pile entre deux cases » : l'attaquant choisit laquelle compte, indépendamment à chaque fois.
  // Résultat : des groupes ordonnés le long de la ligne, chacun = 1 case imposée ou 2 cases au choix.
  const sightCache=new Map();
  function sightGroups(a,b){
    const cacheKey=`${a.q},${a.r}>${b.q},${b.r}`;
    if(sightCache.has(cacheKey))return sightCache.get(cacheKey);
    const ax=3*a.q,ay=2*a.r+(a.q&1),dx=3*b.q-ax,dy=2*b.r+(b.q&1)-ay,EPS=1e-9,hits=[];
    for(let q=Math.min(a.q,b.q)-1;q<=Math.max(a.q,b.q)+1;q++)for(let r=Math.min(a.r,b.r)-1;r<=Math.max(a.r,b.r)+1;r++){
      if(q===a.q&&r===a.r||q===b.q&&r===b.r)continue;
      const cx=ax-3*q,cy=ay-2*r-(q&1);let lo=0,hi=1;
      for(const [v,d,limit] of [[cy,dy,1],[cx+cy,dx+dy,2],[cx-cy,dx-dy,2]]){
        if(Math.abs(d)<EPS){if(Math.abs(v)>limit+EPS){lo=1;hi=0;}continue;}
        const t1=(-limit-v)/d,t2=(limit-v)/d;lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));
      }
      if(hi-lo>EPS)hits.push({lo,hi,hex:{q,r}});
    }
    hits.sort((x,y)=>x.lo-y.lo||x.hi-y.hi);
    const groups=[];
    for(const hit of hits){
      const last=groups[groups.length-1];
      if(last&&Math.abs(last.lo-hit.lo)<1e-7&&Math.abs(last.hi-hit.hi)<1e-7)last.hexes.push(hit.hex);
      else groups.push({lo:hit.lo,hi:hit.hi,hexes:[hit.hex]});
    }
    const result=groups.map(group=>group.hexes);
    if(sightCache.size>5000)sightCache.clear();
    sightCache.set(cacheKey,result);
    return result;
  }
  // Cases de la ligne, extrémités comprises (à chaque passage entre deux cases, la première des deux).
  function line(a,b){
    if(a.q===b.q&&a.r===b.r)return [{q:a.q,r:a.r}];
    return [{q:a.q,r:a.r},...sightGroups(a,b).map(group=>group[0]),{q:b.q,r:b.r}];
  }
  // Les deux tracés extrêmes (toujours la première / toujours la seconde case de chaque passage).
  function lineVariants(a,b){
    const groups=a.q===b.q&&a.r===b.r?[]:sightGroups(a,b);
    const pick=i=>[{q:a.q,r:a.r},...groups.map(g=>g[Math.min(i,g.length-1)]),...(a.q===b.q&&a.r===b.r?[]:[{q:b.q,r:b.r}])];
    return groups.some(g=>g.length>1)?[pick(0),pick(1)]:[pick(0)];
  }

  function elevationAt(state, q, r) {
    return state.board[key(q, r)]?.elevation ?? 0;
  }

  function terrainAt(state, q, r) {
    return state.board[key(q, r)]?.terrain || "ground";
  }

  function unitAt(state, q, r) {
    return state.units.find(unit => unit.zone === "board" && (unit.q === q && unit.r === r || !!unit.carrierCells?.some(c=>c.q===q&&c.r===r))) || null;
  }
  // --- Vaisseaux ------------------------------------------------------------------------------------------
  function isCarrier(unit){return !!unit?.carrier;}
  function carrierOf(state,team){return state.units.find(u=>u.carrier&&u.team===team&&u.zone==="board")||null;}
  // Portée et ligne de vue d'un vaisseau : depuis sa case avant (p.42).
  function attackOrigin(unit){return unit?.carrierCells?{q:unit.q,r:unit.r,team:unit.team,id:unit.id,carrierOrigin:true}:unit;}
  const cubeAdd=(a,b)=>({x:a.x+b.x,y:a.y+b.y,z:a.z+b.z}),cubeSub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
  const toCube=h=>oddqToCube(h.q,h.r),fromCube=c=>{const [q,r]=cubeToOddq(c);return {q,r};};
  // Case située de l'autre côté de `pivot` par rapport à `from` (alignement de trois cases).
  function oppositeHex(pivot,from){return fromCube(cubeAdd(toCube(pivot),cubeSub(toCube(pivot),toCube(from))));}
  // Mouvement d'un vaisseau (p.42) : le joueur choisit la section qui mène (avant ou arrière) pour tout le
  // déplacement. À chaque case, cette section avance d'une case dans n'importe quelle direction, le milieu prend
  // la case libérée et le vaisseau pivote pour rester aligné. Il ignore Unités, Garnisons et pénalités de terrain
  // en chemin, mais ne peut pas finir sur une Unité ou une Garnison, et ses trois cases doivent finir au même niveau.
  // Résultat : Map « avant|milieu » -> {cells:[avant, milieu, arrière], cost, lead}.
  function carrierMoves(state,carrier,allowance){
    const out=new Map();if(!carrier?.carrierCells||carrier.zone!=="board"||carrier.disabled)return out;
    const self=carrier.carrierCells,blocked=(q,r)=>{const u=unitAt(state,q,r);return (u&&u!==carrier)||!!garrisonAt(state,q,r)||!!baseAt(q,r)||!!rwsAt(state,q,r);};
    const canEnd=cells=>cells.every(c=>!blocked(c.q,c.r))&&cells.every(c=>elevationAt(state,c.q,c.r)===elevationAt(state,cells[0].q,cells[0].r));
    for(const lead of ["front","back"]){
      const seen=new Set([self.map(c=>key(c.q,c.r)).join("|")]);let frontier=[{cells:self,cost:0}];
      while(frontier.length){
        const next=[];
        for(const node of frontier){
          if(node.cost>=allowance)continue;
          const [f,m,b]=node.cells,head=lead==="front"?f:b;
          for(const [nq,nr] of rawNeighbors(head.q,head.r)){
            if(nq===m.q&&nr===m.r)continue;
            const n={q:nq,r:nr},tail=oppositeHex(head,n);
            const cells=lead==="front"?[n,head,tail]:[tail,head,n];
            if(!cells.every(c=>inBounds(c.q,c.r)))continue;
            const id=cells.map(c=>key(c.q,c.r)).join("|");if(seen.has(id))continue;seen.add(id);
            const item={cells,cost:node.cost+1,lead};next.push(item);
            if(canEnd(cells)){const k=key(cells[0].q,cells[0].r)+"|"+key(cells[1].q,cells[1].r);if(!out.has(k)||out.get(k).cost>item.cost)out.set(k,item);}
          }
        }
        frontier=next;
      }
    }
    return out;
  }
  function placeCarrier(carrier,cells){carrier.carrierCells=cells.map(c=>({q:c.q,r:c.r}));carrier.q=cells[0].q;carrier.r=cells[0].r;}
  // Déploiement depuis un vaisseau (p.41) : sur une case libre adjacente à sa case du milieu, quel que soit le niveau.
  function carrierDeployHexes(state,team){
    const carrier=state.units.find(u=>u.carrier&&u.team===team&&u.zone==="board");if(!carrier)return [];
    const mid=carrier.carrierCells[1];
    return neighbors(mid.q,mid.r).map(([q,r])=>({q,r})).filter(h=>!unitAt(state,h.q,h.r)&&!garrisonAt(state,h.q,h.r)&&!baseAt(h.q,h.r)&&!rwsAt(state,h.q,h.r));
  }

  function garrisonAt(state, q, r) {
    return state.garrisons?.find(garrison => garrison.q === q && garrison.r === r) || null;
  }

  // RWS are independent battlefield entities; never enter state.units or Timeline.
  function rwsAt(state,q,r){return (state.rws||[]).find(x=>x.zone==="board"&&x.q===q&&x.r===r)||null;}
  function deployedRws(state,team=null){return (state.rws||[]).filter(x=>x.zone==="board"&&(team===null||x.team===team));}
  function ownRws(state,unit){return (state.rws||[]).find(x=>x.ownerId===unit.id&&x.team===unit.team)||null;}
  // Unit landing hexes may contain collectibles; RWS Empty Hex may not contain any token.
  function unitLandingHex(state,q,r){return inBounds(q,r)&&!unitAt(state,q,r)&&!garrisonAt(state,q,r)&&!baseAt(q,r)&&!rwsAt(state,q,r)&&!state.units.some(u=>u.zone==="deploying"&&u.q===q&&u.r===r);}
  function featureTokenAt(state,q,r){return [...(state.objectives||[]).filter(o=>!o.carrierId),...(state.energy||[]),...(state.upgrades||[]),...(state.interactionPoints||[]),...(state.fusionCharges||[])].some(t=>t.q===q&&t.r===r);}
  // Operation Gravedigger (DX01 scénario 04) — Fusion Charges.
  // Une Unité qui termine un déplacement sur un point d'interaction le retire et reçoit 2 Fusion Charges.
  // COMMAND : poser jusqu'à 2 charges sur des cases vides à Portée 3. Une charge explose quand un ennemi
  // termine un déplacement dessus ou à côté : l'Unité qui l'a posée inflige 1 Dégât + Fracture à chaque
  // ennemi sur la charge ou adjacent, puis la charge est retirée du jeu.
  // Les Space Mines du Zaku Minelayer (DX01-U10A) réutilisent ce mécanisme avec kind "mine" :
  // 2 Dégâts sans Fracture, et la mine retourne dans la réserve de l'Unité au lieu d'être retirée du jeu.
  function chargeSupply(unit,kind){return kind==="mine"?(unit?.spaceMines||0):(unit?.fusionCharges||0);}
  function fusionChargeDestinations(state,unit,kind="fusion"){
    if(!unit||unit.zone!=="board"||!(chargeSupply(unit,kind)>0))return [];
    return Object.values(state.board).filter(h=>emptyHex(state,h.q,h.r)&&distance(unit,h)<=3&&hasLineOfSight(state,unit,h,{ignorePieces:false}));
  }
  function placeFusionCharge(state,unit,q,r,kind="fusion"){
    if(!(chargeSupply(unit,kind)>0)||!emptyHex(state,q,r)||distance(unit,{q,r})>3)return null;
    if(kind==="mine")unit.spaceMines-=1;else unit.fusionCharges-=1;
    const charge={id:`${kind}-${(state.fusionChargeSeq=(state.fusionChargeSeq||0)+1)}`,kind,q,r,team:unit.team,ownerId:unit.id};
    state.fusionCharges.push(charge);return charge;
  }
  function fusionDetonations(state,mover){
    if(!mover||mover.zone!=="board")return [];
    return (state.fusionCharges||[]).filter(c=>c.team!==mover.team&&distance(c,mover)<=1);
  }
  function fusionVictims(state,charge){
    return allEnemies(state,{team:charge.team}).filter(t=>t.q!==null&&t.q!==undefined&&(t.zone===undefined||t.zone==="board")&&distance(t,charge)<=1);
  }
  function removeFusionCharge(state,charge){const i=(state.fusionCharges||[]).indexOf(charge);if(i>=0)state.fusionCharges.splice(i,1);}
  function emptyHex(state,q,r){return unitLandingHex(state,q,r)&&!featureTokenAt(state,q,r);}
  function rwsDestinations(state,owner,rws=ownRws(state,owner),global=false){
    if(!rws||(!global&&owner?.zone!=="board"))return [];
    return Object.values(state.board).filter(h=>emptyHex(state,h.q,h.r)&&(global||(distance(owner,h)<=rws.range&&hasLineOfSight(state,owner,h))));
  }
  function placeRws(state,rws,q,r){if(!rws||!emptyHex(state,q,r))return false;rws.q=q;rws.r=r;rws.zone="board";rws.hp=1;return true;}
  function returnRws(rws){if(!rws)return false;rws.zone="supply";rws.q=null;rws.r=null;rws.hp=rws.maxHp;return true;}
  function defeatRws(state,rws){if(!rws||rws.zone!=="board"||rws.hp>0)return false;const side=rws.team==="fed"?"zeon":"fed";state.vp[side]+=rws.vp;returnRws(rws);return true;}
  function allEnemies(state,source){return [...livingEnemies(state,source),...(state.garrisons||[]).filter(g=>g.team!==source.team),...deployedRws(state).filter(r=>r.team!==source.team)];}
  function adjacentRws(state,team,target,type=null){return deployedRws(state,team).filter(r=>(!type||r.rwsType===type)&&distance(r,target)===1);}
  function blockingBitReduction(state,attacker,target){return attacker?.team!==target?.team?adjacentRws(state,target.team,target,"bit-stave").length:0;}
  function challengePairs(state,defenders,team,onlyAerial=false,range=2){
    // Livret v1.2 : si le défenseur allié ne peut pas échanger sa place, Challenge ne se résout pas (vaisseaux : jamais déplacés).
    const candidates=state.units.filter(u=>u.team===team&&u.zone==="board"&&!u.carrier&&!defenders.includes(u)&&(!onlyAerial||u.rwsType==="bit-stave"||u.challenge));
    return candidates.flatMap(unit=>defenders.filter(d=>d.team===team&&!d.carrier&&(d.weapons?d.zone==="board":d.entityType==="rws"?d.zone==="board":state.garrisons.includes(d))&&distance(unit,d)<=range&&hasLineOfSight(state,unit,d)&&!baseAt(unit.q,unit.r)&&(!d.weapons?!featureTokenAt(state,unit.q,unit.r):true)).map(defender=>({unit,defender})));
  }
  function swapChallenge(unit,defender){if(unit?.carrier||defender?.carrier)return;const q=unit.q,r=unit.r;unit.q=defender.q;unit.r=defender.r;defender.q=q;defender.r=r;}

  function baseAt(q, r) {
    return DATA.map.featureCoordinates.bases.find(base => base.q === q && base.r === r) || null;
  }

  function lineOfSightDetails(state, attacker, target, options={}) {
    // Vaisseau ciblé : on peut viser n'importe laquelle de ses trois cases ; on garde la plus proche qui est visible.
    if(target?.carrierCells&&target.zone==="board"){
      const tries=target.carrierCells.slice().sort((a,b)=>hexDistance(attackOrigin(attacker),a)-hexDistance(attackOrigin(attacker),b))
        .map(c=>lineOfSightDetails(state,attacker,{q:c.q,r:c.r,team:target.team,id:target.id,carrierPart:true},options));
      return tries.find(t=>t.clear)||tries[0];
    }
    // Vaisseau attaquant : portée et ligne de vue depuis sa case avant ; ses autres cases bloquent sa vue.
    const self=attacker?.carrierCells?attacker:null;
    attacker=attackOrigin(attacker);
    // Adjacent targets never have an intervening hex, so LOS is automatically clear.
    if (hexDistance(attacker,target) <= 1) return {clear:true,paths:[{clear:true,path:line(attacker,target),blocker:null}]};
    const aElev = elevationAt(state, attacker.q, attacker.r);
    const tElev = elevationAt(state, target.q, target.r);
    const highElev = Math.max(aElev,tElev);
    const sameElevation = aElev === tElev;
    const blockerAt = hex => {
      // p.19/p.38 : le terrain infranchissable ne figure pas dans les cas de blocage de la
      // ligne de vue (seuls l'élévation et les pièces ennemies bloquent). Case vide, niveau 0.
      if(impassableAt(hex.q,hex.r))return null;
      if(!inBounds(hex.q,hex.r))return {...hex,type:"edge"};
      const hexElevation=elevationAt(state,hex.q,hex.r);
      // p.20: terrain above both endpoints always blocks. If the endpoints are at
      // different elevations, terrain level with the higher endpoint also blocks.
      if (hexElevation > highElev || (!sameElevation && hexElevation === highElev)) return {...hex,type:"terrain",elevation:hexElevation};
      // Allied pieces never block LOS. Enemy Units, Garrisons, and structures only
      // block at the shared elevation, or at the higher endpoint's elevation when
      // the acting unit and target are on different levels. Objectives are not structures.
      // AoE (p.24) : options.ignorePieces ignore les Unités et les Garnisons, pas les Bases.
      if (hexElevation !== highElev) return null;
      const ownHull=self&&self.carrierCells.some(c=>c.q===hex.q&&c.r===hex.r);
      if (ownHull) return {...hex,type:"unit",elevation:hexElevation,id:self.id};
      const blockingUnit=options.ignorePieces?null:unitAt(state,hex.q,hex.r);
      if (blockingUnit && blockingUnit.team !== attacker.team) return {...hex,type:"unit",elevation:hexElevation,id:blockingUnit.id};
      const blockingGarrison=options.ignorePieces?null:garrisonAt(state,hex.q,hex.r);
      if (blockingGarrison && blockingGarrison.team !== attacker.team) return {...hex,type:"garrison",elevation:hexElevation,id:blockingGarrison.id};
      const blockingBase=baseAt(hex.q,hex.r);
      if (blockingBase && blockingBase.team !== attacker.team) return {...hex,type:"base",elevation:hexElevation};
      return null;
    };
    // Pour chaque passage, la meilleure case pour l'attaquant (une case libre si l'une des deux l'est).
    const groups=sightGroups(attacker,target);
    const chosen=groups.map(group=>group.find(hex=>!blockerAt(hex))||group[0]);
    const firstBlocker=chosen.map(blockerAt).find(Boolean)||null;
    const path=[{q:attacker.q,r:attacker.r},...chosen,{q:target.q,r:target.r}];
    return {clear:!firstBlocker,paths:[{clear:!firstBlocker,path,blocker:firstBlocker}]};
  }

  function hasLineOfSight(state, attacker, target, options={}) {
    return lineOfSightDetails(state,attacker,target,options).clear;
  }

  // Attaques de zone et attaques SP (livret p.24) : portée et ligne de vue normales, mais les Unités et les
  // Garnisons ne bloquent jamais ; relief et Bases ennemies, oui. (Aucune carte officielle ne donne de règle
  // de ligne de vue propre au Twin Buster Rifle ou aux autres armes SP.) Une arme peut ignorer la ligne de vue.
  function hasTwinBusterLine(state, attacker, target, weapon=null) {
    if (!attacker || !target) return false;
    return !!weapon?.ignoreLos || hasLineOfSight(state, attacker, target, {ignorePieces:true});
  }

  function engagedEnemies(state, unit) {
    // Une Unité qui se déploie est posée sur la case de sa Base (livret p.12) : elle est sur le plateau,
    // donc engagée comme les autres (p.15, -1 case à son déplacement si un ennemi la touche au même niveau).
    if (!unit || unit.carrier || (unit.zone !== "board" && unit.zone !== "deploying")) return [];
    const elevation = elevationAt(state, unit.q, unit.r);
    return livingEnemies(state, unit).filter(enemy => !enemy.carrier &&
      distance(unit, enemy) === 1 && elevationAt(state, enemy.q, enemy.r) === elevation
    );
  }

  function engagedGarrisons(state, unit) {
    // Une Unité qui se déploie est posée sur la case de sa Base (livret p.12) : elle est sur le plateau,
    // donc engagée comme les autres (p.15, -1 case à son déplacement si un ennemi la touche au même niveau).
    if (!unit || unit.carrier || (unit.zone !== "board" && unit.zone !== "deploying")) return [];
    const elevation = elevationAt(state, unit.q, unit.r);
    return (state.garrisons || []).filter(garrison =>
      garrison.team !== unit.team && !garrison.kyciliaPost &&
      distance(unit, garrison) === 1 &&
      elevationAt(state, garrison.q, garrison.r) === elevation
    );
  }

  function engagedTargets(state, unit) {
    if(unit?.id==="eva-01")return [];
    return [...engagedEnemies(state, unit), ...engagedGarrisons(state, unit)];
  }

  function hasHover(unit){return !!(unit?.hover||unit?.temporaryHover||["wing-zero-ew","gundam-epyon"].includes(unit?.originalId||unit?.id)||((unit?.originalId||unit?.id)==="delta-plus"&&(unit.upgrades?.speed||0)>0));}
  function upgradeCriticalDamage(attacker,weapon){
    if(weapon.critical==="unicornUpgradeDamage")return Math.min(4,Object.values(attacker.upgrades||{}).reduce((a,b)=>a+b,0));
    if(weapon.critical==="shieldUpgradeDamage")return Math.min(4,attacker.upgrades?.shield||0);return 0;
  }
  function gruntEligible(attacker,defender){return (defender?.vp??DATA.rules.garrison.defeatVp)<(attacker?.vp??0);}
  function responsesBlocked(attacker,defenders,team){return [attacker,...(defenders||[])].some(u=>u&&u.team!==team&&(u.originalId||u.id)==="unicorn-gundam");}
  function movementBudget(state,unit,allowance,options={}){
    return Math.max(0,allowance-(!options.ignoreEngagement&&engagedTargets(state,unit).length?1:0)-(!options.ignoreWater&&!hasHover(unit)&&terrainAt(state,unit.q,unit.r)==="water"?1:0));
  }
  // Validate each traversed hex from the original movement state. Passing through an
  // allied piece is legal but ending on one is not. Jump uses the original height.
  function pathSteps(state,unit,path,allowance,options={}){
    const origin=path[0],at=path[path.length-1],budget=movementBudget(state,unit,allowance,options),startElevation=elevationAt(state,origin.q,origin.r);
    let cost=0;
    const step=(a,b)=>1+((options.ignoreElevation||hasHover(unit))?0:Math.max(0,elevationAt(state,b.q,b.r)-Math.max(elevationAt(state,a.q,a.r),startElevation>0?startElevation:0)));
    for(let i=1;i<path.length;i++)cost+=step(path[i-1],path[i]);
    // Comme reachable() : une Unité avec Hover peut traverser un terrain infranchissable sans s'y arrêter.
    const hover=hasHover(unit);
    const around=hover?rawNeighbors(at.q,at.r).filter(([q,r])=>inBounds(q,r)||impassableAt(q,r)):neighbors(at.q,at.r);
    return around.flatMap(([q,r])=>{
      const k=key(q,r);if(options.forbidden?.has(k))return [];
      if(impassableAt(q,r)){const next=cost+1;return next>budget?[]:[{q,r,cost:next,canEnd:false}];}
      const occupant=unitAt(state,q,r),garrison=garrisonAt(state,q,r),base=baseAt(q,r);
      const jump=startElevation>0&&elevationAt(state,q,r)<startElevation;
      if(base&&base.team!==unit.team||!jump&&((occupant&&occupant.team!==unit.team)||(garrison&&garrison.team!==unit.team)))return [];
      const next=cost+step(at,{q,r});if(next>budget)return [];
      return [{q,r,cost:next,canEnd:!occupant&&!garrison&&!base&&!rwsAt(state,q,r)}];
    });
  }
  function pathAdjacentTargets(path,targets){return targets.filter(t=>path.slice(1).some(h=>distance(h,t)===1));}
  // Normal destination selection uses a cheapest legal route, not a route
  // scored by how many enemies it passes. Keep the actual route for Responses.
  function shortestMovementPath(state,unit,allowance,options={},destination){
    const target=key(destination.q,destination.r),origin={q:unit.q,r:unit.r};
    if(!reachable(state,unit,allowance,options).has(target))return null;
    const queue=[{path:[origin],cost:0}],costs=new Map([[key(origin.q,origin.r),0]]);
    while(queue.length){
      queue.sort((a,b)=>a.cost-b.cost);const node=queue.shift(),at=node.path.at(-1),atKey=key(at.q,at.r);
      if(node.cost!==costs.get(atKey))continue;
      if(atKey===target)return node.path;
      for(const h of pathSteps(state,unit,node.path,allowance,options)){
        const k=key(h.q,h.r);if(costs.has(k)&&costs.get(k)<=h.cost)continue;
        costs.set(k,h.cost);queue.push({path:[...node.path,{q:h.q,r:h.r}],cost:h.cost});
      }
    }
    return null;
  }
  function bestMovementPath(state,unit,allowance,options={},destination=null,targets=[],positionScore=()=>0){
    const origin={q:unit.q,r:unit.r};let frontier=[{path:[origin],cost:0}],best=null,bestScore=-Infinity;
    const scores=new Map();const scoreAt=h=>{const k=key(h.q,h.r);if(!scores.has(k))scores.set(k,positionScore(h));return scores.get(k);};
    const reachableDestinations=reachable(state,unit,allowance,options);
    if(destination&&!reachableDestinations.has(key(destination.q,destination.r)))return null;
    const budget=movementBudget(state,unit,allowance,options);
    for(let i=0;i<budget&&frontier.length;i++){
      const next=new Map();for(const node of frontier)for(const h of pathSteps(state,unit,node.path,allowance,options)){
        const path=[...node.path,{q:h.q,r:h.r}];const affected=pathAdjacentTargets(path,targets);
        const score=affected.length*35+scoreAt(h)-h.cost*.15;
        const atDestination=!destination||(h.q===destination.q&&h.r===destination.r);
        if(h.canEnd&&atDestination&&(!options.destinationFilter||options.destinationFilter(h))&&score>bestScore){best=path;bestScore=score;}
        if(h.cost<budget&&(!destination||distance(h,destination)<=budget-h.cost)){
          const k=key(h.q,h.r)+"|"+h.cost+"|"+affected.map(x=>x.id).sort().join(",");
          if(!next.has(k))next.set(k,{path,cost:h.cost,score:score-(destination?distance(h,destination)*4:0)});
        }
      }frontier=[...next.values()].sort((a,b)=>b.score-a.score).slice(0,240);
    }
    // Beam-search fallback: reconstruct a legal shortest path using the same step rules.
    if(!best&&destination){const queue=[[origin]],seen=new Set([key(origin.q,origin.r)]);while(queue.length){const path=queue.shift();for(const h of pathSteps(state,unit,path,allowance,options)){const k=key(h.q,h.r);if(seen.has(k))continue;seen.add(k);const candidate=[...path,{q:h.q,r:h.r}];if(h.canEnd&&h.q===destination.q&&h.r===destination.r)return candidate;queue.push(candidate);}}}
    return best;
  }
  function reachable(state, unit, allowance, options = {}) {
    if (unit?.carrier) return new Map();
    const engagementPenalty = !options.ignoreEngagement && engagedTargets(state, unit).length ? 1 : 0;
    // Hover ignores terrain effects during movement. That includes Azure Fang's
    // "start in Water: Move -1" penalty as well as elevation climb costs.
    const hovering = hasHover(unit);
    const waterPenalty = !options.ignoreWater && !hovering && terrainAt(state,unit.q,unit.r)==="water" ? 1 : 0;
    const effectiveAllowance = Math.max(0, allowance - engagementPenalty - waterPenalty);
    const start = key(unit.q, unit.r);
    const startElevation = elevationAt(state, unit.q, unit.r);
    // Ignoring terrain costs does not switch off the unit's normal Jump state.
    // A movement ability such as Zeon Zealotry can ignore elevation costs while a
    // unit that started elevated still bypasses enemies below its starting level.
    const jumping = startElevation > 0;
    const queue = [[unit.q, unit.r, 0]];
    const visited = new Map([[start, 0]]);
    const costs = new Map();
    while (queue.length) {
      const [q, r, cost] = queue.shift();
      if (cost >= effectiveAllowance) continue;
      // p.38 : seule une Unité avec Hover peut traverser un terrain infranchissable,
      // et aucune Unité ne peut y terminer son déplacement.
      if (hovering) for (const [iq, ir] of rawNeighbors(q, r)) {
        if (!impassableAt(iq, ir)) continue;
        const ik = key(iq, ir), inext = cost + 1;
        if (options.forbidden?.has(ik) || inext > effectiveAllowance) continue;
        if (visited.has(ik) && visited.get(ik) <= inext) continue;
        visited.set(ik, inext);
        queue.push([iq, ir, inext]);
      }
      for (const [nq, nr] of neighbors(q, r)) {
        const nk = key(nq, nr);
        if (options.forbidden?.has(nk)) continue;

        const occupant = unitAt(state, nq, nr);
        const isEnemyUnit = !!occupant && occupant.team !== unit.team;
        const garrison = garrisonAt(state, nq, nr);
        const isEnemyGarrison = !!garrison && garrison.team !== unit.team;
        const base = baseAt(nq,nr);
        const isEnemyBase = !!base && base.team !== unit.team;

        const nextElevation = elevationAt(state, nq, nr);
        // Rule (p.17, Jumping): a unit jumping from elevated terrain may bypass enemy units
        // or enemy Garrisons at a lower elevation than its own starting elevation.
        const jumpsOverEnemy = jumping && nextElevation < startElevation;
        // Jump may bypass only enemy Units/Garrisons below the starting elevation.
        // Enemy Bases are structures and remain impassable at every elevation.
        if (isEnemyBase) continue;
        if ((isEnemyUnit || isEnemyGarrison) && !jumpsOverEnemy) continue;

        const currentElevation = elevationAt(state, q, r);
        const ignoresTerrainElevation = !!options.ignoreElevation || hovering;
        // Rule (p.17, Jumping): while jumping, the unit's starting elevation remains
        // its reference height for the whole movement. Returning from lower terrain
        // to that starting elevation costs only the entered hex; extra climb cost is
        // paid only for elevation above the starting elevation.
        const effectiveCurrentElevation = jumping ? Math.max(currentElevation, startElevation) : currentElevation;
        const climbCost = ignoresTerrainElevation ? 0 : Math.max(0, nextElevation - effectiveCurrentElevation);
        const next = cost + 1 + climbCost;
        if (next > effectiveAllowance) continue;
        if (visited.has(nk) && visited.get(nk) <= next) continue;
        visited.set(nk, next);
        queue.push([nq, nr, next]);

        // A unit may pass through allied Units, Garrisons, and structures, but it may
        // never end movement in any occupied hex or on a Base.
        const blocksEnding = !!occupant || !!garrison || !!base || !!rwsAt(state,nq,nr);
        if (blocksEnding) costs.delete(nk);
        else costs.set(nk, next);
      }
    }
    return costs;
  }


  function forcedMoveTargetOnBoard(state,target) {
    if(!state||!target)return false;
    if(target.zone==="board")return true;
    return (state.garrisons||[]).some(garrison=>garrison.id===target.id);
  }

  function forcedMoveNeighbors(target){return rawNeighbors(target.q,target.r).filter(([q,r])=>inBounds(q,r)||impassableAt(q,r));}
  function pushDirectionOptions(state, source, target) {
    if (!state || !source || !target || target.carrier || !forcedMoveTargetOnBoard(state,target)) return [];
    const currentDistance=distance(source,target);
    const targetCube=oddqToCube(target.q,target.r);
    // Les cases infranchissables restent proposées : y être poussé ou attiré est une collision avec le
    // terrain (livret p.34-35), 2 Dégâts pour chacun.
    return forcedMoveNeighbors(target)
      .map(([q,r])=>({q,r,d:distance(source,{q,r})}))
      .filter(candidate=>candidate.d>currentDistance)
      .map(candidate=>{
        const cube=oddqToCube(candidate.q,candidate.r);
        return {
          q:candidate.q,r:candidate.r,
          direction:{x:cube.x-targetCube.x,y:cube.y-targetCube.y,z:cube.z-targetCube.z}
        };
      });
  }

  function pullDirectionOptions(state, source, target) {
    if (!state || !source || !target || target.carrier || !forcedMoveTargetOnBoard(state,target)) return [];
    const currentDistance=distance(source,target);
    const targetCube=oddqToCube(target.q,target.r);
    // Les cases infranchissables restent proposées : y être poussé ou attiré est une collision avec le
    // terrain (livret p.34-35), 2 Dégâts pour chacun.
    return forcedMoveNeighbors(target)
      .map(([q,r])=>({q,r,d:distance(source,{q,r})}))
      // Pull is "up to" the printed distance and never moves the target into the
      // pulling model's own hex. At distance 1 this leaves no legal Pull step,
      // so the attack simply continues without movement or Collision Damage.
      .filter(candidate=>candidate.d<currentDistance && !(candidate.q===source.q&&candidate.r===source.r))
      .map(candidate=>{
        const cube=oddqToCube(candidate.q,candidate.r);
        return {
          q:candidate.q,r:candidate.r,
          direction:{x:cube.x-targetCube.x,y:cube.y-targetCube.y,z:cube.z-targetCube.z}
        };
      });
  }

  function forcedPushStep(state, target, direction) {
    if (!state || !target || !forcedMoveTargetOnBoard(state,target) || !direction) return { type:"blocked", reason:"invalid" };
    const currentCube=oddqToCube(target.q,target.r);
    const destinationCube={
      x:currentCube.x+direction.x,
      y:currentCube.y+direction.y,
      z:currentCube.z+direction.z
    };
    const [q,r]=cubeToOddq(destinationCube);
    // The board edge stops forced movement; it is not a collision and causes no Damage.
    // Être poussé contre un terrain infranchissable est une collision avec le terrain.
    if(impassableAt(q,r))return {type:"collision",reason:"terrain",q,r};
    if(!inBounds(q,r))return {type:"blocked",reason:"edge",q:target.q,r:target.r};
    const currentElevation=elevationAt(state,target.q,target.r);
    const destinationElevation=elevationAt(state,q,r);
    if(destinationElevation>currentElevation)return {type:"collision",reason:"terrain",q,r};
    const occupiedUnit=unitAt(state,q,r)||rwsAt(state,q,r);
    const occupiedGarrison=garrisonAt(state,q,r);
    const occupiedBase=baseAt(q,r);
    if(occupiedUnit||occupiedGarrison||occupiedBase){
      return {type:"collision",reason:"occupied",q,r,unit:occupiedUnit,garrison:occupiedGarrison,base:occupiedBase};
    }
    return {type:"move",q,r};
  }

  function shuffle(values, rng = Math.random) {
    const out = values.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function boardData() {
    const e1 = new Set((DATA.map.elevation1||[]).map(([q,r]) => key(q,r)));
    const e2 = new Set((DATA.map.elevation2||[]).map(([q,r]) => key(q,r)));
    const water = new Set((DATA.map.water||[]).map(([q,r]) => key(q,r)));
    const minovsky = new Set((DATA.map.minovsky||[]).map(([q,r]) => key(q,r)));
    const board = {};
    for (let q = 0; q < DATA.map.cols; q++) {
      for (let r = 0; r < DATA.map.rows; r++) {
        if(!inBounds(q,r))continue;
        board[key(q,r)] = { q, r, elevation: e2.has(key(q,r)) ? 2 : e1.has(key(q,r)) ? 1 : 0, terrain: water.has(key(q,r)) ? "water" : minovsky.has(key(q,r)) ? "minovsky" : "ground" };
      }
    }
    return board;
  }

  // options.carriers : vaisseau choisi par camp ({fed:"white-base", zeon:"musai"}) ; options.scenarioDecks : les 6 cartes
  // choisies par camp pour compléter les 3 cartes propres au scénario (Operation Star One).
  function setupGame(rng = Math.random, factions = { fed:"fed", zeon:"zeon" }, options = null) {
    const carrierChoice = options?.carriers || null;
    const selected = shuffle(DATA.mysteryPool, rng).slice(0, 9);
    const matchFactions={fed:factions.fed||"fed",zeon:factions.zeon||"zeon"};
    // Une équipe libre ("custom-…") prend ses Unités dans DATA.customSquads ; sinon, le trio de la faction.
    const squadFor=side=>{const pick=DATA.customSquads?.[matchFactions[side]];return pick?pick.map(id=>DATA.units.find(unit=>unit.id===id)).filter(Boolean):DATA.units.filter(unit=>unit.team===matchFactions[side]);};
    const squads={fed:squadFor("fed"),zeon:squadFor("zeon")};
    // Une Unité présente dans les deux camps, ou en plusieurs exemplaires (Mass Produced), reçoit un identifiant
    // d'instance : `<id>-<camp>` puis `-2`, `-3`… ; `originalId` garde l'identifiant de la carte.
    const mirrored=new Set(squads.fed.filter(unit=>squads.zeon.some(other=>other.id===unit.id)).map(unit=>unit.id));
    const units = ["fed","zeon"].flatMap(side=>{
      const seen={},copies={};for(const unit of squads[side])copies[unit.id]=(copies[unit.id]||0)+1;
      return squads[side].map(unit=>{
        const k=(seen[unit.id]=(seen[unit.id]||0)+1);
        const instanced=(mirrored.has(unit.id)||copies[unit.id]>1)&&mirrorSafeUnit(unit.id);
        return {...unit,originalTeam:unit.team,team:side,...(instanced?{id:`${unit.id}-${side}${k>1?`-${k}`:""}`,originalId:unit.id,...(copies[unit.id]>1?{name:`${unit.name} #${k}`}:{})}:{})};
      });
    })
      .map((unit, index) => ({
      ...unit,
      maxHp: unit.hp,
      zone: "reserve",
      q: null,
      r: null,
      energy: 0,
      upgrades: { shield: 0, speed: 0, strength: 0 },
      inactiveShields: 0,
      statuses: { slow: false, fracture: false, disarm: false },
      nextAt: unit.tl,
      timelineSeq: index + 1,
      tempStrength: 0,
      tempAccuracy: 0,
      movementBonus: 0,
      critFloorOverride: null,
      heroBeamSaberBonus: 0,
      progressiveRepeatUsed: false,
      destroyUpgradeAfterAttack: false,
      berserkActive: false,
      hackingPending: 0,
      critBoost: false,
      nextAttackDiscount: 0,
      lastShotBonus: false,
      nextAttackCriticalOverdrive: false,
      rescuedGarrisons: 0,
      hasDeployed: false
    }));
    // Vaisseaux (scénarios qui en prévoient) : posés au départ sur leur emplacement, avant / milieu / arrière.
    // Choix par camp (options.carriers) ; par défaut, White Base pour le camp bleu et Musaï pour le camp rouge.
    for (const spot of DATA.map.featureCoordinates.carriers||[]) {
      const wanted=carrierChoice?.[spot.team]||(matchSidePalette(matchFactions,spot.team)==="blue"?"white-base":"musai");
      const card=DATA.units.find(u=>u.id===wanted&&u.carrier);if(!card)continue;
      const cells=spot.cells.map(([q,r])=>({q,r}));
      units.push({...card,originalTeam:card.team,team:spot.team,id:`${card.id}-${spot.team}`,originalId:card.id,maxHp:card.hp,zone:"board",q:cells[0].q,r:cells[0].r,carrierCells:cells,
        energy:0,upgrades:{shield:0,speed:0,strength:0},inactiveShields:0,statuses:{slow:false,fracture:false,disarm:false},nextAt:card.tl,timelineSeq:units.length+1,
        tempStrength:0,tempAccuracy:0,movementBonus:0,critFloorOverride:null,heroBeamSaberBonus:0,progressiveRepeatUsed:false,destroyUpgradeAfterAttack:false,berserkActive:false,
        hackingPending:0,critBoost:false,nextAttackDiscount:0,lastShotBonus:false,nextAttackCriticalOverdrive:false,rescuedGarrisons:0,hasDeployed:true});
    }
    const garrisons = [];
    for (const team of ["fed","zeon"]) {
      DATA.map.featureCoordinates.garrisons[team].forEach(([q,r], index) => garrisons.push({ id: `${team}-g${index+1}`, team, q, r, hp: 1, maxHp: 1 }));
    }
    const upgrades = DATA.map.featureCoordinates.upgrades.map(([q,r], index) => ({ id: `up-${index+1}`, q, r, type: selected[index], revealed: false }));
    const energy = DATA.map.featureCoordinates.energy.map(([q,r], index) => ({ id: `energy-${index+1}`, q, r }));
    const objectives = DATA.map.featureCoordinates.objectives.map(([q,r], index) => ({ id: `obj-${index+1}`, number:index+1, q, r, owner: null, carrierId:null, vp:DATA.map.objectiveValues?.[index]??5 }));
    const rws=units.filter(u=>u.rwsType).map(u=>({...DATA.rwsTypes[u.rwsType],rwsType:u.rwsType,entityType:"rws",id:`rws-${u.id}-${u.team}`,ownerId:u.id,team:u.team,maxHp:1,zone:"supply",q:null,r:null}));
    // Operation Star One : poste de commandement de Kycilia (structure de Zeon, 10 HP).
    if (DATA.map.featureCoordinates.kyciliaPost) { const [q,r]=DATA.map.featureCoordinates.kyciliaPost; garrisons.push({ id:"kycilia-post", team:"zeon", q, r, hp:10, maxHp:10, kyciliaPost:true }); }
    const state = {
      scenarioId: DATA.map.id, phase: 1, round: 1, status: "playing", board: boardData(), units, garrisons, upgrades, energy, objectives,rws,
      interactionPoints:(DATA.map.featureCoordinates.interactionPoints||[]).map(([q,r],index)=>({id:`ip-${index+1}`,q,r})), fusionCharges:[],
      commandTowers:(DATA.map.featureCoordinates.commandTowers||[]).map(([q,r],index)=>({id:`tower-${index+1}`,q,r})),
      factions:matchFactions,
      vp: { fed: 0, zeon: 0 }, rescuedGarrisons: { fed: 0, zeon: 0 }, destroyedGarrisons: { fed: 0, zeon: 0 }, usedTactics: new Set(), hands: { fed: [], zeon: [] }, tacticDecks: { fed: [], zeon: [] }, retiredTactics: { fed: [], zeon: [] }, tacticCycles: { fed: 1, zeon: 1 },
      currentTick: 1, resolvedThisTick: new Set(), log: [], activeUnitId: null,
      timelineSeqCounter: units.length, lastActivatedTeam: null,
      activation: { advanced: false, actionUsed: false, commandUsed: {}, tacticUsed: { fed: false, zeon: false }, timelineSpent: 0 }, winner: null
    };
    // Cartes propres au scénario : les 3 du camp + 6 cartes du paquet choisi (les premières, dans l'ordre du paquet).
    if (DATA.map.scenarioTactics) for (const team of ["fed","zeon"]) {
      const own=DATA.map.scenarioTactics[team]||[],squad=units.filter(u=>u.team===team&&!u.carrier).map(u=>u.originalId||u.id);
      const chosen=(options?.scenarioDecks?.[team]||[]).filter(id=>{const c=DATA.tactics.find(t=>t.id===id);return c&&!own.includes(id)&&tacticAllowedForSquad(c,squad);});
      const rest=chosen.length===9-own.length&&new Set(chosen).size===chosen.length?chosen:tacticCardIds(matchFactions[team]).filter(id=>!own.includes(id)&&!DATA.tactics.find(c=>c.id===id)?.scenario).slice(0,9-own.length);
      state.tacticDecks[team]=shuffle([...own,...rest],rng);
    }
    if (DATA.map.starOne) state.evacLaunches=[];
    dealTacticHands(state, rng);
    return state;
  }

  function dealTacticHands(state, rng = Math.random) {
    for (const team of ["fed", "zeon"]) dealTacticHand(state, team, rng);
    return state.hands;
  }

  function st01Faction(faction) { return faction==="white-devil"||faction==="rival"; }
  function tacticCardIds(faction) {
    const base=DATA.tacticDecks?.[faction]||DATA.tactics.filter(card=>card.team===faction).map(card=>card.id);
    return st01Faction(faction)?[...base,...DATA.st01CommonPool]:[...base];
  }
  // --- Équipe libre : règles officielles de composition (livret p.39-40) ---
  // Unités dont le même exemplaire ne peut pas être joué par les deux camps (le code les identifie par leur id).
  function hasTrait(unit,trait){const base=DATA.units.find(u=>u.id===(unit?.originalId||unit?.id));return !!(unit?.traits||base?.traits||[]).includes(trait);}
  // Unités dont le code ne dépend pas de l'identifiant exact : elles peuvent exister en plusieurs instances.
  function mirrorSafeUnit(id){const unit=DATA.units.find(u=>u.id===id);return !!unit&&["witch","unicorn","dx01-fed","dx01-zeon","pa01-fed"].includes(unit.team);}
  function massProducedUnit(id){return !!DATA.units.find(u=>u.id===id)?.massProduced;}
  function tacticRequirement(card){
    const signature=DATA.tacticSignatures?.[card.id];
    if(signature)return {type:"signature",unit:signature};
    if(["st01-common","dx01-common"].includes(card.team)||(DATA.tacticNoRequirement||[]).includes(card.id))return {type:"none"};
    // Cartes des équipes Classic / Secret / GQX nommant une Unité : Signature de cette Unité.
    const named=DATA.units.filter(u=>u.team===card.team&&[card.text,card.textEn,card.name].some(text=>text&&text.includes(u.name)));
    if(named.length===1&&["secret","gqx"].includes(card.team))return {type:"signature",unit:named[0].id};
    // EX-01 : les cartes au trait « Londo Bell » exigent une Unité Londo Bell (Unicorn Gundam, Delta Plus),
    // pas n'importe quelle Unité de la boîte (Torohachi n'a pas ce trait).
    if((DATA.tacticLondoBell||[]).includes(card.id))return {type:"trait",team:card.team,londoBell:true};
    return {type:"trait",team:card.team};
  }
  function tacticAllowedForSquad(card,unitIds){
    // Cartes propres à un scénario (Operation Star One) : ajoutées d'office par le scénario, jamais au choix.
    if(card?.scenario)return false;
    const req=tacticRequirement(card);
    if(req.type==="none")return true;
    if(req.type==="signature")return [].concat(req.unit).some(id=>unitIds.includes(id));
    if(req.londoBell)return unitIds.some(id=>DATA.units.find(x=>x.id===id)?.londoBell);
    return unitIds.some(id=>{const u=DATA.units.find(x=>x.id===id);return u&&(u.team===req.team||(u.traits||[]).includes(req.team));});
  }
  function validateSquad(unitIds,size=3){
    if(!Array.isArray(unitIds)||unitIds.length!==size)return `Choisissez ${size} Unités`;
    // Livret p.39 : pas de doublon, sauf pour les Unités Mass Produced.
    if(unitIds.some((id,i)=>unitIds.indexOf(id)!==i&&!massProducedUnit(id)))return "Une même Unité ne peut figurer qu’une fois";
    if(unitIds.some(id=>!DATA.units.some(u=>u.id===id)))return "Unité inconnue";
    return "";
  }
  // Paquet légal de 9 cartes : toutes les Signatures de l'équipe, complétées par des cartes à trait et sans condition.
  function buildCustomDeck(unitIds,rng=Math.random,size=9){
    // Les cartes du set de démonstration ne servent qu'aux Unités de la démo elles-mêmes.
    const legal=DATA.tactics.filter(card=>tacticAllowedForSquad(card,unitIds));
    const group=type=>shuffle(legal.filter(card=>tacticRequirement(card).type===type).map(card=>card.id),rng);
    // Après les Signatures, on alterne cartes à trait et cartes sans condition pour un paquet équilibré.
    const traits=group("trait"),free=group("none"),rest=[];
    while(traits.length||free.length){if(traits.length)rest.push(traits.shift());if(free.length)rest.push(free.shift());}
    return [...group("signature"),...rest].slice(0,size);
  }
  function registerCustomSquad(side,unitIds,deck,prefix="custom"){
    const faction=`${prefix}-${side}`;
    DATA.customSquads[faction]=[...unitIds];DATA.tacticDecks[faction]=[...deck];
    return faction;
  }
  function tacticDeckSize(faction) {
    return st01Faction(faction)?DATA.tacticDecks[faction].length+DATA.st01CommonDraw:tacticCardIds(faction).length;
  }
  function buildTacticDeck(faction,rng=Math.random) {
    if(!st01Faction(faction))return shuffle(tacticCardIds(faction),rng);
    const common=shuffle(DATA.st01CommonPool,rng).slice(0,DATA.st01CommonDraw);
    return shuffle([...DATA.tacticDecks[faction],...common],rng);
  }

  function dealTacticHand(state, team, rng = Math.random) {
    const faction=state.factions?.[team]||team;
    if (!state.tacticDecks[team].length && !state.hands[team].length && !state.retiredTactics[team].length) {
      state.tacticDecks[team] = buildTacticDeck(faction,rng);
    }
    const drawCount=state.phase===1?3:(DATA.teams[faction]?.phaseTwoTacticDraw??3);
    const drawn = state.tacticDecks[team].splice(0, drawCount);
    state.hands[team].push(...drawn);
    state.usedTactics=new Set([...state.usedTactics].filter(key=>!key.startsWith(`${team}:`)));
    return state.hands[team];
  }

  function retireTacticCard(state, team, id) {
    const index=state.hands[team].indexOf(id);
    if(index<0) return false;
    state.hands[team].splice(index,1);
    if(!state.retiredTactics[team].includes(id)) state.retiredTactics[team].push(id);
    state.usedTactics.add(`${team}:${id}`);
    return true;
  }

  function advanceUnitTimeline(state, unit, amount) {
    const cost=Math.max(0,Number(amount)||0);
    if(!unit||cost===0)return unit?.nextAt;
    unit.nextAt += cost;
    state.timelineSeqCounter=(state.timelineSeqCounter||0)+1;
    unit.timelineSeq=state.timelineSeqCounter;
    return unit.nextAt;
  }

  function rollInitialInitiative(state,rng=Math.random){
    if(state.initialInitiative)return state.initialInitiative;
    const firstTick=Math.min(...state.units.map(u=>u.nextAt));
    const teams=new Set(state.units.filter(u=>u.nextAt===firstTick).map(u=>u.team));
    if(teams.size<2)return null;
    const rolls=[];let fed,zeon;
    do{fed=Math.floor(rng()*10)+1;zeon=Math.floor(rng()*10)+1;rolls.push({fed,zeon});}while(fed===zeon);
    return state.initialInitiative={winner:fed>zeon?"fed":"zeon",rolls};
  }
  // Renforts (livret p.49) : Unité supplémentaire ajoutée à la réserve en cours de partie ; son jeton de Chronologie
  // est placé à la fin de la manche suivante. Détruite, elle est retirée du jeu (purge à la prochaine sélection).
  function addReinforcement(state,baseId,team){
    const base=DATA.units.find(u=>u.id===baseId);if(!base?.reinforcementProfile||!["fed","zeon"].includes(team))return null;
    const seq=(state.reinforcementSeq=(state.reinforcementSeq||0)+1);
    state.timelineSeqCounter=Math.max(state.timelineSeqCounter||0,...state.units.map(u=>u.timelineSeq||0))+1;
    const unit={...base,hp:base.reinforcementProfile.hp,vp:base.reinforcementProfile.vp,maxHp:base.reinforcementProfile.hp,
      id:`${baseId}-r${seq}`,originalId:baseId,name:`${base.name} (renfort)`,originalTeam:base.team,team,reinforcement:true,
      zone:"reserve",q:null,r:null,energy:0,upgrades:{shield:0,speed:0,strength:0},inactiveShields:0,statuses:{slow:false,fracture:false,disarm:false},
      nextAt:(state.currentTick||1)+1,timelineSeq:state.timelineSeqCounter,tempStrength:0,tempAccuracy:0,movementBonus:0,critFloorOverride:null,heroBeamSaberBonus:0,
      progressiveRepeatUsed:false,destroyUpgradeAfterAttack:false,berserkActive:false,hackingPending:0,critBoost:false,nextAttackDiscount:0,lastShotBonus:false,
      nextAttackCriticalOverdrive:false,rescuedGarrisons:0,hasDeployed:false};
    state.units.push(unit);
    state.log.unshift(`${unit.name} rejoint la réserve — Chronologie ${timelineSlot(unit.nextAt)}`);
    return unit;
  }
  function purgeDefeatedReinforcements(state){for(let i=state.units.length-1;i>=0;i--)if(state.units[i].removedFromGame)state.units.splice(i,1);}
  function chooseNextUnit(state) {
    purgeDefeatedReinforcements(state);
    const candidates = state.units.filter(unit => !unit.disabled && unit.nextAt === state.currentTick && !state.resolvedThisTick.has(unit.id));
    if (!candidates.length) return null;
    const preferredTeam=state.lastActivatedTeam==="fed"?"zeon":state.lastActivatedTeam==="zeon"?"fed":(new Set(candidates.map(u=>u.team)).size>1?rollInitialInitiative(state)?.winner:null);
    const dataIndex=unit=>DATA.units.findIndex(x=>x.id===unit.id);
    return candidates.sort((a,b)=>{
      if(a.team!==b.team&&preferredTeam){
        if(a.team===preferredTeam)return -1;
        if(b.team===preferredTeam)return 1;
      }
      const seqA=Number.isFinite(a.timelineSeq)?a.timelineSeq:dataIndex(a)+1;
      const seqB=Number.isFinite(b.timelineSeq)?b.timelineSeq:dataIndex(b)+1;
      if(seqA!==seqB)return seqA-seqB;
      return dataIndex(a)-dataIndex(b);
    })[0];
  }

  function livingEnemies(state, unit) {
    return state.units.filter(other => other.zone === "board" && !other.disabled && other.team !== unit.team);
  }

  function legalWeaponTargets(state, unit, weapon) {
    const enemyUnits = livingEnemies(state, unit);
    const enemyGarrisons = (state.garrisons || []).filter(garrison => garrison.team !== unit.team);
    const engaged = engagedTargets(state, unit);
    // Core rule: Engagement exists only against adjacent enemies at the same
    // elevation. While Engaged, a single-target attack must include one of those
    // Engaging targets. The weapon type is unrestricted: ranged weapons remain
    // legal if their normal Range/LOS requirements are met. AoE attacks enforce
    // the same "must include an Engaging target" rule in the AoE selector.
    const targetPool = engaged.length ? engaged : [...enemyUnits, ...enemyGarrisons, ...deployedRws(state).filter(r=>r.team!==unit.team)];
    // Armes SP (attaques de zone) : portée de leur schéma (3 cases) et ligne de vue des attaques de zone (p.24).
    // Elles ne font jamais d'attaque à cible unique ; ce test sert seulement à savoir si une cible est possible.
    const range = Number.isFinite(weapon?.range) ? weapon.range : weapon?.aoe ? 3 : 0;
    const origin = attackOrigin(unit);
    return targetPool.filter(target => {
      if (distance(origin, target) > range) return false;
      if (weapon.ignoreLos) return true;
      return weapon.aoe ? hasLineOfSight(state, unit, target, {ignorePieces:true}) : hasLineOfSight(state, unit, target);
    });
  }

  function classifyAttackDie(die, accuracy, critFloor) {
    if (die === 1) return "miss";
    if (die >= 9 || (die >= critFloor && die <= 8)) return "critical";
    const modified = die + accuracy;
    return modified >= 4 ? "hit" : "miss";
  }

  function summarizeAttackResult(state, attacker, defender, weapon, result) {
    result.hits = result.results.filter(value => value === "hit").length;
    result.criticals = result.results.filter(value => value === "critical").length;
    result.damage = result.hits + result.criticals;
    const criticalEffectsActive=result.criticals>0&&!result.criticalEffectsDisabled;
    if (weapon.critical === "damage1" && criticalEffectsActive) result.damage += 1;
    if (weapon.critical === "damage2" && criticalEffectsActive) result.damage += 2;
    if (weapon.critical === "damage5" && criticalEffectsActive) result.damage += 5;
    if(criticalEffectsActive)result.damage+=upgradeCriticalDamage(attacker,weapon);
    if (weapon.critical === "criticalDamageUpTo4" && criticalEffectsActive) result.damage += Math.min(4,result.criticals);
    // Team/tactic effects that key off the rolled Critical result are not a printed
    // Critical Hit Effect. Disarm suppresses weapon.critical effects, but it does not
    // erase Critical results or bonuses such as GQX KIRA KIRA!.
    if (weapon.criticalOverdrivePerCrit && result.criticals>0) result.damage += result.criticals * weapon.criticalOverdrivePerCrit;
    if (weapon.flatDamageBonus) result.damage += Math.max(0, Number(weapon.flatDamageBonus)||0);
    if(attacker.tempDamage)result.damage+=Math.max(0,attacker.tempDamage);
    result.criticalBonusDamage = 0;
    if (weapon.critical === "rescuedGarrisonDamage" && criticalEffectsActive) {
      result.criticalBonusDamage = Math.max(0, Number(state?.rescuedGarrisons?.[attacker?.team]) || 0);
      result.damage += result.criticalBonusDamage;
    }
    if (weapon.effect === "objectiveBonus" && state.objectives.some(o => distance(defender, o) <= 1)) result.damage += 1;
    if (weapon.effect === "adjacentDamage2" && distance(attacker,defender) === 1) result.damage += 2;
    return result;
  }

  // DX01 Zeong « Judgement of Zeon » : +1 aux Dégâts hors combat infligés aux ennemis par Zeong
  // et par les autres Unités Zeon alliées à 4 cases ou moins.
  function judgementOfZeonBonus(state,source,target){
    if(!source?.weapons||!target||source.team===target.team||!hasTrait(source,"trait-zeon")||source.zone!=="board")return 0;
    return state.units.some(z=>(z.originalId||z.id)==="zeong"&&z.team===source.team&&z.zone==="board"&&(z===source||distance(z,source)<=4))?1:0;
  }
  // PA01 Guncannon « Firing Line » : Précision +1 et Force +1 tant qu'elle ne s'est pas déplacée pendant cette Activation.
  function firingLine(unit){return (unit?.originalId||unit?.id)==="pa-guncannon"&&!unit.movedThisActivation;}
  function entrenchedUnit(state,unit){
    return (unit?.originalId||unit?.id)==="dx-guntank"&&unit.zone==="board"&&(state.objectives||[]).some(o=>!o.carrierId&&distance(unit,o)<=1);
  }
  function commandTowerStrength(state,team){return (state?.commandTowers||[]).filter(t=>{const u=unitAt(state,t.q,t.r);return u&&u.team===team&&!u.disabled;}).length;}
  function attackStrengthBonus(state,attacker,defender,weapon){
    const defenderIsDamaged=Number.isFinite(defender?.hp)&&Number.isFinite(defender?.maxHp)&&defender.hp<defender.maxHp;
    const damageTaken=Math.max(0,(attacker.maxHp||attacker.hp)-attacker.hp);
    const fightToEnd=attacker.id==="barbatos-lupus-rex"?(damageTaken>=12?2:damageTaken>=6?1:0):0;
    const exploitWeakness=attacker.id==="gundam-epyon"&&(attacker.aoeExploitWeakness||(defender?.statuses&&Object.values(defender.statuses).some(Boolean)))?2:0;
    const heroSaber=weapon.id==="hero-beam-saber"?(attacker.heroBeamSaberBonus||0):0;
    const heroAllies=weapon.effect==="heroAlliesStrength"?state.units.filter(unit=>unit.id!==attacker.id&&unit.team===attacker.team&&unit.zone==="board"&&distance(attacker,unit)<=3&&hasLineOfSight(state,attacker,unit)).length*2:0;
    // DX01 Hyper Bazooka : Force +3 contre une cible valant 9 PV ou plus.
    const strengthVsVp9=weapon.effect==="strengthVsVp9"&&(defender?.vp||0)>=9?3:0;
    // DX01 Musaï, Twin Mega Particle Gun : Force +3 contre un vaisseau.
    const vsCarrier=weapon.effect==="strengthVsCarrier"&&defender?.carrier?3:0;
    // Operation Ghost Colony : Force +1 par tour de commandement occupée par une Unité du camp (+2 avec les deux).
    const towers=commandTowerStrength(state,attacker.team);
    // DX01 Guntank « Entrenched » : Force +2 sur un Objectif ou adjacent à un Objectif.
    const entrenched=entrenchedUnit(state,attacker)?2:0;
    return strengthVsVp9+vsCarrier+towers+entrenched+(firingLine(attacker)?1:0)+(attacker.upgrades?.strength||0)+(attacker.tempStrength||0)+(weapon.effect==="speedStrength"?(attacker.upgrades.speed||0):0)+fightToEnd+exploitWeakness+heroSaber+heroAllies+(weapon.effect==="rwsAdjacentStrength"?adjacentRws(state,attacker.team,defender).length:0)+
      Math.max(0,Number(weapon?.tacticStrengthBonus)||0)+
      (attacker.id==="zaku-enforcer"&&defenderIsDamaged?1:0);
  }

  // Livret p.38 — Minovsky Particles : Précision -2 pour toute attaque contre une cible non adjacente
  // si l'attaquant OU la cible est dans les particules (non cumulable).
  function minovskyAccuracy(state,attacker,defender){
    if(distance(attacker,defender)<=1)return 0;
    return terrainAt(state,attacker.q,attacker.r)==="minovsky"||terrainAt(state,defender.q,defender.r)==="minovsky"?-2:0;
  }
  // Précision donnée par des Corax alliés adjacents à la cible. Livret p.26 : dans une attaque à plusieurs
  // cibles, un modificateur de capacité qui ne vaut que pour certaines cibles s'applique à toutes
  // (attacker.aoeSharedTargets est renseigné le temps de l'attaque de zone).
  function coraxAccuracy(state,attacker,defender){
    const shared=attacker?.aoeSharedTargets;
    if(Array.isArray(shared)&&shared.length)return Math.max(0,...shared.map(t=>adjacentRws(state,attacker.team,t,"corax").length));
    return adjacentRws(state,attacker.team,defender,"corax").length;
  }
  // --- Operation Star One ---------------------------------------------------------------------------------
  function kyciliaPost(state){return (state?.garrisons||[]).find(g=>g.kyciliaPost)||null;}
  // Précision +1 aux Unités de Zeon à 3 cases ou moins du poste de commandement de Kycilia.
  function kyciliaAccuracy(state,attacker){const post=kyciliaPost(state);return post&&attacker?.team===post.team&&!attacker.carrier?(distance(attacker,post)<=3?1:0):0;}
  // Point d'observation (Objectif 5) : son contrôleur gagne Sprint +1 pour toutes ses Unités.
  function vantageObjective(state){const n=DATA.map.vantagePoint;return n?(state?.objectives||[]).find(o=>o.number===n)||null:null;}
  function vantageController(state){return vantageObjective(state)?.owner||null;}
  function fortressObjectives(state){const list=DATA.map.fortressObjectives||[];return (state?.objectives||[]).filter(o=>list.includes(o.number));}
  // Capsules d'évacuation de la White Base : une par Objectif de la forteresse quand la White Base est désactivée.
  function placeEvacLaunches(state){
    if(!DATA.map.starOne||(state.evacLaunches||[]).length||state.evacPlaced)return [];
    state.evacPlaced=true;
    state.evacLaunches=fortressObjectives(state).map((o,i)=>({id:`evac-${i+1}`,team:"fed",q:o.q,r:o.r}));
    state.log.unshift("La White Base est désactivée : 4 capsules d’évacuation apparaissent sur les Objectifs de la forteresse");
    return state.evacLaunches;
  }
  // Une capsule sous une Unité de Zeon ne peut ni bouger ni être secourue.
  function evacPinned(state,launch){const u=unitAt(state,launch.q,launch.r);return !!u&&u.team!==launch.team;}
  function evacRescueTargets(state,unit){return (state.evacLaunches||[]).filter(l=>l.team===unit?.team&&!unit.carrier&&unit.zone==="board"&&distance(unit,l)<=1&&!evacPinned(state,l));}
  function evacDestinations(state,launch,steps){
    const out=[];for(const h of Object.values(state.board)){if(!inBounds(h.q,h.r))continue;const d=hexDistance(launch,h);if(d<1||d>steps)continue;if((state.evacLaunches||[]).some(l=>l!==launch&&l.q===h.q&&l.r===h.r))continue;out.push({q:h.q,r:h.r});}
    return out;
  }
  // Échouage volontaire (fin d'un déplacement sur ou à côté d'un Objectif de la forteresse) : désactivée sans PV pour Zeon.
  function whiteBaseCanCrash(state,carrier){return !!DATA.map.starOne&&!!carrier?.carrier&&carrier.team==="fed"&&!carrier.disabled&&fortressObjectives(state).some(o=>distance(carrier,o)<=1);}
  function crashWhiteBase(state,carrier){
    if(!whiteBaseCanCrash(state,carrier))return false;
    carrier.disabled=true;carrier.nextAt=Infinity;state.log.unshift(`${carrier.name} s’échoue volontairement sur la forteresse : désactivée, aucun PV pour Zeon`);
    placeEvacLaunches(state);return true;
  }
  function attackAccuracy(state,attacker,defender){
    const elevationMod=Math.sign(elevationAt(state,attacker.q,attacker.r)-elevationAt(state,defender.q,defender.r));
    const targeted=attacker.id==="guntank"&&Object.values(attacker.upgrades).reduce((a,b)=>a+b,0)>=2?1:0;
    // Apply the Water Accuracy modifier independently at both endpoints.
    const waterMod=-Number(terrainAt(state,attacker.q,attacker.r)==="water")-Number(terrainAt(state,defender.q,defender.r)==="water");
    return elevationMod+waterMod+(firingLine(attacker)?1:0)+minovskyAccuracy(state,attacker,defender)+targeted+(attacker.tempAccuracy||0)+coraxAccuracy(state,attacker,defender)+kyciliaAccuracy(state,attacker);
  }

  function attackCritFloor(attacker){
    if(Number.isFinite(attacker.critFloorOverride))return attacker.critFloorOverride;
    return attacker.critBoost||attacker.id==="wing-zero-ew"||(attacker.id==="guncannon"&&Object.values(attacker.upgrades).reduce((a,b)=>a+b,0)>=2)?7:9;
  }

  function rollAttack(state, attacker, defender, weapon, rng = Math.random) {
    const strengthBonus=attackStrengthBonus(state,attacker,defender,weapon);
    const count = Math.max(1, weapon.strength + strengthBonus);
    const accuracy=attackAccuracy(state,attacker,defender)+(Number(weapon?.accuracy)||0);
    const dice = Array.from({ length: count }, () => Math.floor(rng() * 10) + 1);
    const critFloor=attackCritFloor(attacker);
    const results = dice.map(die=>classifyAttackDie(die,accuracy,critFloor));
    const disarmedPending=!!attacker.statuses.disarm;
    return summarizeAttackResult(state,attacker,defender,weapon,{
      dice, results, accuracy, critFloor, coraxAccuracy:coraxAccuracy(state,attacker,defender),
      rerollEligible:attacker.id==="gundam",
      disarmed:false, disarmedPending, disarmRerolled:[], criticalEffectsDisabled:false
    });
  }

  function attackResultFromDice(state,attacker,defender,weapon,dice,options={}) {
    const accuracy=attackAccuracy(state,attacker,defender)+(Number(weapon?.accuracy)||0);
    const critFloor=attackCritFloor(attacker);
    const results=dice.map(die=>classifyAttackDie(die,accuracy,critFloor));
    return summarizeAttackResult(state,attacker,defender,weapon,{dice:[...dice],results,accuracy,critFloor,coraxAccuracy:coraxAccuracy(state,attacker,defender),rerollEligible:false,disarmed:false,disarmedPending:false,disarmRerolled:[],criticalEffectsDisabled:!!options.criticalEffectsDisabled});
  }

  function rerollAttackPool(state,attacker,defender,weapon,result,rng=Math.random){
    if(!result?.dice?.length)return result;
    const dice=result.dice.map(()=>Math.floor(rng()*10)+1);
    const fresh=attackResultFromDice(state,attacker,defender,weapon,dice);
    fresh.rerollEligible=attacker.id==="gundam";
    fresh.disarmedPending=!!attacker.statuses?.disarm;
    fresh.sharedThreshold=!!result.sharedThreshold;
    fresh.poolRerolled=true;
    return fresh;
  }

  function resolveDisarmAttack(state, attacker, defender, weapon, result, rng = Math.random) {
    if(!result?.disarmedPending||!attacker?.statuses?.disarm)return result;
    const rerolled=[];
    result.results.forEach((classification,index)=>{
      if(classification!=="hit")return;
      rerolled.push({index,from:result.dice[index]});
      result.dice[index]=Math.floor(rng()*10)+1;
      result.results[index]=classifyAttackDie(result.dice[index],result.accuracy,result.critFloor);
    });
    attacker.statuses.disarm=false;
    result.disarmedPending=false;
    result.disarmed=true;
    result.disarmRerolled=rerolled.map(entry=>entry.index);
    result.disarmRerollDetails=rerolled;
    result.criticalEffectsDisabled=true;
    return summarizeAttackResult(state,attacker,defender,weapon,result);
  }

  function resolveSharedDisarmAttack(state, attacker, defenders, weapon, result, rng = Math.random) {
    if(!result?.disarmedPending||!attacker?.statuses?.disarm)return result;
    const targets=(defenders||[]).filter(Boolean);
    if(!targets.length)return resolveDisarmAttack(state,attacker,defenders?.[0]||attacker,weapon,result,rng);
    const critFloor=attackCritFloor(attacker);
    const accuracies=targets.map(defender=>attackAccuracy(state,attacker,defender));
    const rerolled=[];
    result.dice.forEach((die,index)=>{
      const classifications=accuracies.map(accuracy=>classifyAttackDie(die,accuracy,critFloor));
      // A shared AoE die is rerolled when it is an ordinary Hit for at least one
      // affected target. Criticals are never rerolled by Disarm. This makes the
      // result independent of which AoE target happens to be first in the array.
      if(classifications.includes("critical")||!classifications.includes("hit"))return;
      rerolled.push({index,from:die});
      result.dice[index]=Math.floor(rng()*10)+1;
    });
    const reference=targets[0];
    result.accuracy=attackAccuracy(state,attacker,reference);
    result.critFloor=critFloor;
    result.results=result.dice.map(die=>classifyAttackDie(die,result.accuracy,critFloor));
    attacker.statuses.disarm=false;
    result.disarmedPending=false;
    result.disarmed=true;
    result.disarmRerolled=rerolled.map(entry=>entry.index);
    result.disarmRerollDetails=rerolled;
    result.criticalEffectsDisabled=true;
    return summarizeAttackResult(state,attacker,reference,weapon,result);
  }

  function rerollAttackDie(state, attacker, defender, weapon, result, index, rng = Math.random) {
    if (!result.rerollEligible || !Number.isInteger(index) || index<0 || index>=result.dice.length || result.results[index]!=="miss") return false;
    result.rerollEligible=false;
    result.rerolledIndex=index;
    result.rerollFrom=result.dice[index];
    result.dice[index]=Math.floor(rng()*10)+1;
    result.results[index]=classifyAttackDie(result.dice[index],result.accuracy,result.critFloor);
    summarizeAttackResult(state,attacker,defender,weapon,result);
    return true;
  }

  function setCriticalDie(state,attacker,defender,weapon,result,index){
    if(!result||!Number.isInteger(index)||index<0||index>=result.dice.length)return false;
    result.dice[index]=10;result.results[index]="critical";summarizeAttackResult(state,attacker,defender,weapon,result);return true;
  }
  function addAttackDice(state,attacker,defender,weapon,result,count,rng=Math.random){
    for(let index=0;index<count;index++){
      const die=Math.floor(rng()*10)+1;
      result.dice.push(die);
      result.results.push(classifyAttackDie(die,result.accuracy,result.critFloor));
    }
    return summarizeAttackResult(state,attacker,defender,weapon,result);
  }

  function reactivateShields(unit) {
    if (!unit) return 0;
    const totalShields = Math.max(0, unit.upgrades?.shield || 0);
    const reactivated = Math.min(totalShields, Math.max(0, unit.inactiveShields || 0));
    unit.inactiveShields = 0;
    return reactivated;
  }

  function applyDamage(target, amount, options = {}) {
    // Damage is direct by default. Attack resolution must opt in so status effects such
    // as Fracture cannot be triggered by Tactics, abilities, Push collisions, or hazards.
    // `true` remains available as a concise compatibility shorthand for attack callers.
    const isAttack = options === true || options?.attack === true || options?.sourceType === "attack";
    const incoming = Math.max(0, amount);

    // GQX High Mobility Frame: forced movement still resolves normally, but the
    // unit ignores only the Collision Damage created by Push/Pull.
    if (options?.sourceType === "collision" && target?.ignoreForcedCollisionDamage) {
      return { incoming, blocked: 0, taken: 0, fractured: false, collisionIgnored: true };
    }

    // Rule timing: Fracture modifies Combat Damage before Shield prevention resolves.
    // Keep `incoming` as the original pre-Fracture amount for callers/logging.
    const fractured = !!(target.statuses?.fracture && isAttack && incoming >= 3);
    const damageBeforeShield = incoming + (fractured ? 3 : 0);
    if (fractured) target.statuses.fracture = false;

    const totalShields = Math.max(0, target.upgrades?.shield || 0);
    const inactiveShields = Math.min(totalShields, Math.max(0, target.inactiveShields || 0));
    const activeShields = Math.max(0, totalShields - inactiveShields);
    const blocked = Math.min(activeShields, damageBeforeShield);
    if (blocked) target.inactiveShields = inactiveShields + blocked;
    const taken = damageBeforeShield - blocked;
    target.hp = Math.max(0, target.hp - taken);
    return { incoming, blocked, taken, fractured };
  }

  function pickupAt(state, unit) {
    const events = [];
    const ipIndex = (state.interactionPoints||[]).findIndex(item => item.q === unit.q && item.r === unit.r);
    if (ipIndex >= 0 && !unit.entityType && unit.weapons) {
      state.interactionPoints.splice(ipIndex, 1);
      unit.fusionCharges = (unit.fusionCharges||0) + 2;
      events.push({ type: "fusion", amount: 2 });
      state.log.unshift(`${unit.name} récupère 2 Fusion Charges`);
    }
    const energyIndex = state.energy.findIndex(item => item.q === unit.q && item.r === unit.r);
    if (energyIndex >= 0) {
      state.energy.splice(energyIndex, 1);
      unit.energy += 1;
      events.push({ type: "energy", amount: 1 });
      state.log.unshift(`${unit.name} récupère Énergie +1`);
    }
    const upgradeIndex = state.upgrades.findIndex(item => item.q === unit.q && item.r === unit.r);
    if (upgradeIndex >= 0) {
      const item = state.upgrades.splice(upgradeIndex, 1)[0];
      unit.upgrades[item.type] += 1;
      events.push({ type: "upgrade", upgrade: item.type, amount: 1 });
      state.log.unshift(`${unit.name} révèle une Amélioration mystère : ${({shield:"BOUCLIER",speed:"VITESSE",strength:"FORCE"})[item.type]||item.type.toUpperCase()}`);
    }
    return events;
  }


  // Journal des moments de la partie pour le bilan de fin : destructions, Objectifs, Garnisons. Les PV marqués
  // sont relevés à chaque case de la Chronologie par game.js (state.vpHistory).
  function noteMatchEvent(state, event) {
    if (!state || !event) return;
    const list = Array.isArray(state.matchEvents) ? state.matchEvents : (state.matchEvents = []);
    list.push({ t: state.currentTick || 1, ...event });
    if (list.length > 120) list.shift();
  }

  function recordGarrisonRescue(state, unit) {
    if (!state || !unit?.team) return 0;
    noteMatchEvent(state, { kind: "rescue", team: unit.team, unit: unit.name, vp: DATA.rules?.rescue?.vp || 0 });
    if (!state.rescuedGarrisons) state.rescuedGarrisons = { fed: 0, zeon: 0 };
    state.rescuedGarrisons[unit.team] = (state.rescuedGarrisons[unit.team] || 0) + 1;
    unit.rescuedGarrisons = (unit.rescuedGarrisons || 0) + 1;
    return state.rescuedGarrisons[unit.team];
  }

  // Ravitaillement (caisses à transporter) : Azure Fang, et les cartes aléatoires tirées dans ce mode.
  function supplyScenario(state){return state?.scenarioId==="azure-fang"||!!DATA.maps?.[state?.scenarioId]?.supply;}
  function objectiveVp(objective){return objective?.vp??5;}
  function carriedObjective(state,unit){return supplyScenario(state)&&unit?state.objectives.find(o=>o.carrierId===unit.id&&o.owner===unit.team)||null:null;}
  function syncObjective(state,unit){const o=carriedObjective(state,unit);if(o){o.q=unit.q;o.r=unit.r;}return o;}
  function dropObjective(state,unit,position=unit){const o=carriedObjective(state,unit);if(!o)return null;o.carrierId=null;o.owner=null;o.q=position.q;o.r=position.r;state.log.unshift(`${unit.name} LÂCHE L’OBJECTIF ${o.number??o.id}`);return o;}
  function canCaptureObjective(state,unit,o){return !!(unit&&o&&(!supplyScenario(state)||(unit.zone==="board"&&!unit.entityType&&!carriedObjective(state,unit)&&o.owner!==unit.team)));}
  function captureObjective(state,unit,o){if(!canCaptureObjective(state,unit,o))return false;if(o.owner!==unit.team)noteMatchEvent(state,{kind:"capture",team:unit.team,unit:unit.name,objective:o.number??o.id});o.owner=unit.team;if(supplyScenario(state)){o.carrierId=unit.id;o.q=unit.q;o.r=unit.r;}return true;}
  function objectiveCandidates(state,unit,center=unit){return (state.objectives||[]).filter(o=>distance(center,o)<=1&&(!supplyScenario(state)||canCaptureObjective(state,unit,o)&&(!o.carrierId||o.carrierId===center.id)));}
  function pickupObjective(state,unit){if(!supplyScenario(state)||unit.zone!=="board"||carriedObjective(state,unit))return null;const o=state.objectives.find(o=>!o.carrierId&&o.q===unit.q&&o.r===unit.r);if(!o||!captureObjective(state,unit,o))return null;state.log.unshift(`${unit.name} RAMASSE L’OBJECTIF ${o.number??o.id}`);return o;}
  function contestObjectives(state, unit) {
    if (!unit || unit.zone !== "board") return [];
    if(supplyScenario(state))return [];
    return state.objectives.filter(objective=>distance(unit,objective)<=1).map(objective=>{
      const nearby=state.units.filter(candidate=>candidate.zone==="board"&&!candidate.disabled&&distance(candidate,objective)<=1);
      const friendly=nearby.filter(candidate=>candidate.team===unit.team).length;
      const enemy=nearby.filter(candidate=>candidate.team!==unit.team).length;
      if (friendly<=enemy) return {objective,success:false,action:"blocked",friendly,enemy};
      if (objective.owner===unit.team) return {objective,success:true,action:"held",friendly,enemy};
      if (objective.owner && objective.owner!==unit.team) {
        objective.owner=null;
        noteMatchEvent(state,{kind:"neutralize",team:unit.team,unit:unit.name,objective:objective.number??objective.id});
        return {objective,success:true,action:"neutralized",friendly,enemy};
      }
      objective.owner=unit.team;
      noteMatchEvent(state,{kind:"capture",team:unit.team,unit:unit.name,objective:objective.number??objective.id});
      return {objective,success:true,action:"captured",friendly,enemy};
    });
  }

  // DX01 Zeong : formes Zeong / Zeong Head (cartes DX01-U09 et U09A).
  function zeongTransform(unit,toHead){
    const base=DATA.units.find(u=>u.id===(unit.originalId||unit.id));if(!base?.headForm)return false;
    const form=toHead?base.headForm:base;
    unit.zeongHead=!!toHead;unit.name=form.name;unit.maxHp=form.hp;unit.hp=form.hp;unit.weapons=form.weapons;unit.card=form.card;unit.icon=form.icon;unit.figure=form.figure;
    return true;
  }
  function defeatUnit(state, unit, byTeam) {
    if (unit.hp > 0) return false;
    // Emergency Escape (RESPONSE, Énergie 1) : au lieu d'être détruit, Zeong retire tous ses Dégâts et devient Zeong Head.
    // Réaction facultative : unit.declineEmergencyEscape est posé quand le joueur la refuse (ou ne peut pas la jouer).
    const declined=!!unit.declineEmergencyEscape;unit.declineEmergencyEscape=false;
    if(!declined&&(unit.originalId||unit.id)==="zeong"&&!unit.zeongHead&&unit.zone==="board"&&unit.energy>=1&&zeongTransform(unit,true)){
      unit.energy-=1;state.log.unshift("Emergency Escape : Zeong se transforme en Zeong Head (HP 3)");
      return false;
    }
    // Vengeful Echo : la tête détruite, l'Unité retourne en réserve sous sa forme Zeong.
    if(unit.zeongHead){zeongTransform(unit,false);unit.hp=0;state.log.unshift("Vengeful Echo : Zeong Head est détruit — Zeong retourne en réserve");}
    if(unit.entityType==="rws")return defeatRws(state,unit);
    // Vaisseau détruit (p.42) : désactivé, il reste sur le plateau (bloque toujours le passage et la ligne de vue),
    // son jeton quitte la Chronologie, il ne conteste plus d'Objectif ; on peut toujours se déployer depuis lui.
    if(unit.carrier){
      if(unit.disabled)return false;
      unit.disabled=true;unit.hp=0;unit.nextAt=Infinity;unit.timesDefeated=(unit.timesDefeated||0)+1;
      if(byTeam){state.vp[byTeam]+=unit.vp;const faction=state.factions?.[byTeam]||byTeam;state.log.unshift(`${unit.name} est désactivé — ${DATA.teams[faction]?.short||byTeam} +${unit.vp} PV`);noteMatchEvent(state,{kind:"kill",team:byTeam,unit:unit.name,victimTeam:unit.team,vp:unit.vp});}
      else state.log.unshift(`${unit.name} est désactivé`);
      if(DATA.map.starOne&&unit.team==="fed")placeEvacLaunches(state);
      return true;
    }
    const remote=ownRws(state,unit);if(remote&&remote.zone==="board"&&remote.hp>0)returnRws(remote);
    unit.timesDefeated=(unit.timesDefeated||0)+1;
    state.vp[byTeam] += unit.vp;
    // Duel de Newtypes (Operation Star One) : 5 PV si le RX-78-2 détruit Zeong, ou Zeong le RX-78-2.
    if(DATA.map.starOne&&unit.lastHitBy){
      const hitter=state.units.find(u=>u.id===unit.lastHitBy),pair=[hitter?.originalId||hitter?.id,unit.originalId||unit.id].join(">");
      if(hitter&&hitter.team===byTeam&&(pair==="dx-gundam>zeong"||pair==="zeong>dx-gundam")){state.vp[byTeam]+=5;state.log.unshift(`Duel de Newtypes : ${hitter.name} abat ${unit.name} — +5 PV`);noteMatchEvent(state,{kind:"duel",team:byTeam,unit:hitter.name,vp:5});}
    }
    unit.lastHitBy=null;
    noteMatchEvent(state,{kind:"kill",team:byTeam,unit:unit.name,victimTeam:unit.team,vp:unit.vp});
    const faction=state.factions?.[byTeam]||byTeam;
    state.log.unshift(`${unit.name} est détruit — ${DATA.teams[faction].short} +${unit.vp} PV`);
    dropObjective(state,unit);
    unit.zone = "reserve";
    unit.q = null; unit.r = null;
    unit.hp = unit.maxHp;
    unit.statuses = { slow: false, fracture: false, disarm: false };
    if(unit.id==="eva-01"&&unit.berserkActive){
      unit.upgrades={shield:0,speed:0,strength:0};
      unit.inactiveShields=0;
      unit.berserkActive=false;
    }
    // DX01 « Basic Model » : 1 de pénalité de Chronologie en moins à la destruction.
    advanceUnitTimeline(state,unit,unit.basicModel?1:2);
    if(unit.reinforcement){unit.removedFromGame=true;state.log.unshift(`${unit.name} est retiré du jeu`);}
    return true;
  }

  function beginDeploy(state, unit, hex=null) {
    // Scénario à vaisseaux : l'Unité est posée sur une case adjacente au milieu de son vaisseau et s'active aussitôt.
    if(carrierOf(state,unit.team)||state.units.some(u=>u.carrier&&u.team===unit.team)){
      const options=carrierDeployHexes(state,unit.team);
      const at=hex&&options.find(h=>h.q===hex.q&&h.r===hex.r)||options[0];
      if(!at)return false;
      unit.zone="board";unit.mustLeaveBase=false;unit.q=at.q;unit.r=at.r;unit.hasDeployed=true;
      if(unit.id==="mazinger-z")unit.upgrades.shield=(unit.upgrades.shield||0)+1;
      if((unit.originalId||unit.id)==="dx-guntank"){unit.energy+=1;state.log.unshift(`Fueled : ${unit.name} gagne 1 Énergie`);}
      return true;
    }
    const base = DATA.map.featureCoordinates.bases.find(item => item.team === unit.team);
    // Livret p.12 : l'Unité est posée sur la case de sa Base et s'active aussitôt ; elle est sur le plateau
    // (elle peut attaquer, jouer une carte, etc.) et doit seulement avoir quitté la Base avant la fin de son Activation.
    unit.zone = "board";
    unit.mustLeaveBase = true;
    unit.q = base.q;
    unit.r = base.r;
    unit.hasDeployed = true;
    if(unit.id==="mazinger-z")unit.upgrades.shield=(unit.upgrades.shield||0)+1;
    // DX01 Guntank « Fueled » : +1 Énergie après chaque déploiement.
    if((unit.originalId||unit.id)==="dx-guntank"){unit.energy+=1;state.log.unshift(`Fueled : ${unit.name} gagne 1 Énergie`);}
    return true;
  }


  function scoreObjectives(state) {
    for (const objective of state.objectives) if (objective.owner&&(!supplyScenario(state)||objective.carrierId)) state.vp[objective.owner] += objectiveVp(objective);
  }

  const api = { kyciliaPost, kyciliaAccuracy, vantageObjective, vantageController, fortressObjectives, placeEvacLaunches, evacPinned, evacRescueTargets, evacDestinations, whiteBaseCanCrash, crashWhiteBase, commandTowerStrength, isCarrier, carrierOf, attackOrigin, carrierMoves, placeCarrier, carrierDeployHexes, hexDistance, noteMatchEvent, massProducedUnit, addReinforcement, purgeDefeatedReinforcements, firingLine, chargeSupply, zeongTransform, judgementOfZeonBonus, entrenchedUnit, hasTrait, mirrorSafeUnit, tacticRequirement, tacticAllowedForSquad, validateSquad, buildCustomDeck, registerCustomSquad, impassableAt, minovskyAccuracy, fusionChargeDestinations, placeFusionCharge, fusionDetonations, fusionVictims, removeFusionCharge, unitLandingHex, rollInitialInitiative, supplyScenario, objectiveVp, carriedObjective, syncObjective, dropObjective, canCaptureObjective, captureObjective, objectiveCandidates, pickupObjective, attackStrengthBonus, hasHover, upgradeCriticalDamage, gruntEligible, responsesBlocked, movementBudget, pathSteps, pathAdjacentTargets, shortestMovementPath, bestMovementPath, attackAccuracy, rwsAt, deployedRws, ownRws, emptyHex, rwsDestinations, placeRws, returnRws, defeatRws, allEnemies, adjacentRws, blockingBitReduction, challengePairs, swapChallenge, setCriticalDie, key, fromKey, timelineSlot, inBounds, matchSidePalette, neighbors, distance, line, lineVariants, elevationAt, terrainAt, unitAt, garrisonAt, baseAt, lineOfSightDetails, hasLineOfSight, hasTwinBusterLine, engagedEnemies, engagedGarrisons, engagedTargets, reachable, pushDirectionOptions, pullDirectionOptions, forcedPushStep, shuffle, tacticCardIds, tacticDeckSize, buildTacticDeck, setupGame, dealTacticHand, dealTacticHands, retireTacticCard, advanceUnitTimeline, chooseNextUnit, livingEnemies, legalWeaponTargets, rollAttack, attackResultFromDice, rerollAttackPool, resolveDisarmAttack, resolveSharedDisarmAttack, rerollAttackDie, addAttackDice, reactivateShields, applyDamage, pickupAt, recordGarrisonRescue, contestObjectives, defeatUnit, beginDeploy, scoreObjectives };
  root.GA_ENGINE = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
