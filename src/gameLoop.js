import {createAdManager} from './adManager.js';
import * as THREE from '../vendor/three.module.min.js';
import {createMulberry32} from './seededRandom.js';
import {createGoldenHourOcean} from './oceanRenderer.js';
import {buildBlackSailPirate} from './shipModels.js';
import {sampleWindField,advanceWindDrivenVoyage} from './sailingPhysics.js';
import {createCannonBattery,computeBroadsideSolution} from './cannonBallistics.js';
import {spawnTradeConvoy,updateFleetTactics,keepClearOfReefs} from './enemyAI.js';
import {ports,nearestDock,drawParchmentSeaChart,createArchipelago} from './worldMap.js';
import {listHarborContracts,signHarborContract,settleHarborContract,locateContractTarget} from './contractBoard.js';
import {purchaseDockUpgrade,createCaptainLedger,applyBattleDamage,exchangeCargo,recruitCrew,beginEmergencyRepairs,jettisonCargoForSpeed,holdWeight} from './crewCargoSystem.js';
import {createMaritimeSoundscape} from './audioSynth.js';
import {updateCaptainInstruments,showVoyageTitle,showPortExchange,showSunkenVoyageReport,dismissOverlay,signalCaptain} from './hudController.js';
export function launchBlackSailTradeRoutes(){const params=new URLSearchParams(window.location.search),shot=['cover','broadside','chart','gameover'].includes(params.get('shot'))?params.get('shot'):null,random=createMulberry32(Number(params.get('seed')??1));const ocean=createGoldenHourOcean(document.querySelector('#sea')),scene=ocean.scene,camera=ocean.camera,player=buildBlackSailPirate(),state=createCaptainLedger(),sound=createMaritimeSoundscape(),islands=createArchipelago(scene,random),battery=createCannonBattery(scene,random),guide=battery.createGuide(),chainGuide=battery.createGuide('#8de9ff'),pressed=new Set();scene.add(player);const fleet=[],spawn=(type,x,z,heading)=>{const actor=spawnTradeConvoy(scene,type,x,z,heading);fleet.push(actor);return actor;};
 state.revived=false;
 const adManager=createAdManager(), audioHooks={onPauseAudio:()=>sound.setExternalMute(true),onResumeAudio:()=>sound.setExternalMute(false)};
 let adPending=false;
 let phase='title',selected=0,activePort=-1,wind=sampleWindField(0),shake=0,waveClock=3,last=0,uiTick=0,nextFleet=35;const target=()=>fleet[selected]?.alive?fleet[selected]:fleet.find(actor=>actor.alive);const vector=(x,y,z)=>new THREE.Vector3(x,y,z);
 function acceptContract(port,item){return signHarborContract(state,listHarborContracts(state,port)[item],offer=>{
  if(offer.kind==='salvage')return islands.drop(offer.point.x,offer.point.z);
  const actor=spawn('royal',offer.point.x,offer.point.z,.4);actor.station=offer.point;return actor;
 },contract=>{const entity=contract.target,collection=entity.ship?fleet:islands.treasures;scene.remove(entity.ship??entity);const slot=collection.indexOf(entity);if(slot>=0)collection.splice(slot,1);});}
 function settle(kind,subject){const message=settleHarborContract(state,kind,subject);if(message){signalCaptain(message);settle('freight',activePort);sound.play('coin');}return message;}
 function stage(){player.position.set(-5,0,4);player.rotation.y=state.heading=-.31;spawn(shot==='broadside'?'flagship':'royal',13,-16,.28);spawn('royal',-12,-66,-.25);spawn('merchant',38,-53,.42);if(shot==='broadside'){fleet[0].ship.position.set(8,0,-8);fleet[0].slow=6;state.ammo='chain';for(const sail of fleet[0].ship.children)if(sail.userData.sail){sail.scale.y=.72;sail.position.y=sail.userData.top*.28;sail.rotation.z=.13;}fleet[0].ship.rotation.y=-.35;player.rotation.y=state.heading=.08;}
 if(!shot){player.position.set(-25,0,-23);try{const levels=JSON.parse(localStorage.getItem('blackSailDockLevels'));if(Array.isArray(levels)&&levels.length===3&&levels.every(n=>Number.isInteger(n)&&n>=0&&n<=3)){state.upgrades=levels;state.capacity=40+12*levels[0];}}catch{}}
 if(shot&&shot!=='gameover'){state.time=shot==='chart'?270:98;state.notoriety=shot==='broadside'?3:2;state.kills=shot==='broadside'?5:2;acceptContract(0,shot==='broadside'?2:0);}
 if(shot==='chart'){player.position.set(-27,0,-26);fleet[2].ship.position.set(-14,0,-36);fleet[0].ship.position.set(60,0,-75);activePort=0;phase='port';showPortExchange(state,0);}else if(shot==='gameover'){player.rotation.z=-.37;player.rotation.x=.52;player.position.y=-1.4;Object.assign(state,{hull:0,gold:418,completed:3,notoriety:3,kills:6,time:512,crew:11,sail:0});phase='loss';showSunkenVoyageReport(state);}else if(shot)phase='sailing';else showVoyageTitle();if(shot&&shot!=='gameover')Object.assign(state,{efficiency:.91,speed:shot==='chart'?0:7.4,reload:shot==='chart'?0:.37});
 if(shot==='cover'||shot==='broadside'){const sol=computeBroadsideSolution(player,target().ship.position);battery.burst(sol.origin,'smoke');battery.burst(sol.origin,'flash');const splash=sol.end.clone().add(vector(1.7,0,2.8));battery.burst(splash,'splash');if(shot==='broadside'){battery.burst(sol.end.clone().add(vector(0,2,0)),'wood');const counter=computeBroadsideSolution(target().ship,player.position,1.5);battery.createGuide('#fbb16a').update(counter);battery.burst(counter.origin,'smoke');battery.launch(counter,null,.14);}battery.update(.24);battery.burst(sol.origin,'flash');battery.launch(sol,null,.43,shot==='broadside'?'#8de9ff':'#ffbb54');battery.launch(computeBroadsideSolution(player,target().ship.position,-1.3),null,.68);}
 if(shot==='gameover'){for(let index=0;index<4;index++){battery.burst(player.position.clone().add(vector(-3,3+index*.7,0)),'fire');battery.update(.18);}}}
 function fire(){if(state.reload>0){signalCaptain('火炮装填中。');return;}const mark=target();state.reload=1;shake=.4;sound.play('cannon');const chain=state.ammo==='chain',level=state.upgrades[1],count=3+level,damage=(chain?10:13)*3*(1+.25*level)/count;for(const shift of Array.from({length:count},(_,index)=>3*(index/(count-1)-.5))){const sol=computeBroadsideSolution(player,mark?.ship.position,shift);battery.burst(sol.origin,shift?'flash':'smoke');battery.launch(sol,impact=>{const hit=fleet.find(actor=>actor.alive&&actor.ship.position.distanceTo(impact)<6);if(!hit){battery.burst(impact,'splash');sound.play('splash');return;}hit.hull-=damage;if(chain)hit.slow=6;battery.burst(impact.clone().add(vector(0,2,0)),'wood');sound.play('wood');if(hit.kind==='merchant'&&!hit.panic)islands.drop(impact.x-3,impact.z+2);hit.panic=12;if(hit.hull<=0){scene.remove(hit.ship);hit.alive=false;state.kills++;state.notoriety=Math.min(3,1+Math.floor(state.kills/2));state.gold+=hit.kind==='flagship'?260:24;islands.drop(impact.x,impact.z);if(hit.kind==='flagship'){const bars=Math.min(4,state.capacity-holdWeight(state));state.cargo[3]+=bars;state.gold+=(4-bars)*34;signalCaptain('旗舰击沉！260 金币和 4 块金锭。');}else signalCaptain('敌船击沉！缴获战利品。');settle('hunt',hit);}} ,0,chain?'#8de9ff':'#ffbb54');}player.position.x-=Math.sin(state.heading)*.23;}
 function hostileVolley(actor){for(const shift of (actor.kind==='flagship'?[-2,0,2]:[0])){const sol=computeBroadsideSolution(actor.ship,player.position,shift);battery.burst(sol.origin,'flash');battery.burst(sol.origin,'smoke');sound.play('cannon');battery.launch(sol,impact=>{if(impact.distanceTo(player.position)<6){applyBattleDamage(state,actor.kind==='flagship'?9:12);battery.burst(impact.clone().add(vector(0,2,0)),'wood');sound.play('wood');shake=.35;}else{battery.burst(impact,'splash');sound.play('splash');}});}}
 // 结算期间锁住面板操作，避免迟到的回调给另一场景发奖。
 async function claimAd(kind){
  adPending=true;
  try {
   const result=await adManager.showRewarded(kind,audioHooks);
   if(result.rewarded!==true){if(kind==='revive')signalCaptain(result.reason==='incomplete'?'未完整观看广告，未能复活。':'暂无可用广告，可稍后重试或重新起航。');return;}
   if(kind==='revive'){
    state.revived=true;state.hull=100;player.position.y=player.rotation.x=player.rotation.z=0;
    pressed.clear();phase='sailing';dismissOverlay();signalCaptain('船体已满血修复，继续航行！');
   }else{
    state.gold+=100;sound.start();sound.play('coin');
    if(phase==='port')showPortExchange(state,activePort);else showVoyageTitle();
    signalCaptain('获得赏金 +100 金币！');
   }
   updateCaptainInstruments(state,wind);
  }finally{adPending=false;}
 }
 window.__GAME_DEBUG__=Object.freeze({getState:()=>({phase,hull:state.hull,gold:state.gold,revived:state.revived,activePort}),
  triggerSink:()=>{if(phase==='sailing')state.hull=0;},openNearestPort:()=>{if(phase==='sailing'){activePort=0;phase='port';pressed.clear();showPortExchange(state,0);}}});
 function action(name,item){if(adPending)return;
  if(!shot&&name==='ad-revive'&&phase==='loss'&&!state.revived){void claimAd('revive');return;}
  if(!shot&&name==='ad-bounty'&&(phase==='port'||phase==='title')){void claimAd('bounty');return;}
  if(name==='sound'){document.querySelector('#sound').textContent=sound.toggle()?'♪ 已静音':'♫ 音效';return;}if(name==='restart'){sessionStorage.setItem('blackSailRestart','1');location.replace(location.pathname);return;}if(shot)return;if(name==='start'&&phase==='title'){sound.start();phase='sailing';dismissOverlay();signalCaptain('扬帆起航。让敌船进入侧舷位置即可齐射。');return;}if(phase==='port'){if(name==='leave'||name==='port'){phase='sailing';dismissOverlay();return;}let message;if(name==='accept')message=acceptContract(activePort,item);if(name==='upgrade'){message=purchaseDockUpgrade(state,item);try{localStorage.setItem('blackSailDockLevels',JSON.stringify(state.upgrades));}catch{}}if(name==='buy'||name==='sell')message=exchangeCargo(state,activePort,item,name==='buy');if(name==='recruit')message=recruitCrew(state);if(name==='dockrepair'){if(state.gold<15||state.hull>=100)message='船体完好或钱包太瘪。';else{state.gold-=15;state.hull=Math.min(100,state.hull+25);message='船体已修补。';}}if(message){signalCaptain(message);showPortExchange(state,activePort);updateCaptainInstruments(state,wind);if(['货物已装船。','货物已出售。','新水手上船了。'].includes(message))sound.play('coin');}return;}if(phase!=='sailing')return;
 if(name==='ammo'){state.ammo=state.ammo==='round'?'chain':'round';updateCaptainInstruments(state,wind);}if(name==='fire')fire();if(name==='port'){activePort=nearestDock(player.position);if(activePort<0)signalCaptain('在海图标记的锚地附近按 E。');else{phase='port';pressed.clear();settle('freight',activePort);showPortExchange(state,activePort);}}if(name==='repair')signalCaptain(beginEmergencyRepairs(state));if(name==='dump')signalCaptain(jettisonCargoForSpeed(state));if(name==='swap'){const alive=fleet.filter(actor=>actor.alive);if(alive.length)selected=fleet.indexOf(alive[(alive.indexOf(target())+1)%alive.length]);}}
 document.addEventListener('click',event=>{const button=event.target.closest('button');if(button)action(button.dataset.do,Number(button.dataset.item));});const keys={KeyF:'ammo',Space:'fire',KeyE:'port',KeyR:'repair',KeyQ:'dump',Tab:'swap',KeyM:'sound',Escape:'leave'};addEventListener('keydown',event=>{if(phase==='sailing'&&['Space','Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.code))event.preventDefault();pressed.add(event.code);if(event.repeat||shot)return;if(keys[event.code])action(keys[event.code]);if(phase==='sailing'&&['KeyW','ArrowUp','KeyS','ArrowDown'].includes(event.code))state.sail=Math.max(0,Math.min(2,state.sail+(['KeyW','ArrowUp'].includes(event.code)?1:-1)));});addEventListener('keyup',event=>pressed.delete(event.code));addEventListener('blur',()=>pressed.clear());
 // 触屏操作（手机版）：转向按住=按住键盘方向键，调帆点按=按一次 W/S（按住连发）
 const touchTimers=new Map();
 function trimSail(delta){if(shot||phase!=='sailing')return;state.sail=Math.max(0,Math.min(2,state.sail+delta));}
 function bindTouch(){
  document.querySelectorAll('#touch [data-touch]').forEach(button=>{
   const kind=button.dataset.touch;
   const release=()=>{pressed.delete('ArrowLeft');pressed.delete('ArrowRight');const timer=touchTimers.get(button);if(timer){clearInterval(timer);touchTimers.delete(button);}};
   const press=event=>{
    event.preventDefault();
    try{button.setPointerCapture(event.pointerId);}catch{}
    if(kind==='left')pressed.add('ArrowLeft');
    else if(kind==='right')pressed.add('ArrowRight');
    else if(kind==='sail-up'){trimSail(1);touchTimers.set(button,setInterval(()=>trimSail(1),300));}
    else if(kind==='sail-down'){trimSail(-1);touchTimers.set(button,setInterval(()=>trimSail(-1),300));}
   };
   button.addEventListener('pointerdown',press);
   button.addEventListener('pointerup',release);
   button.addEventListener('pointercancel',release);
   button.addEventListener('pointerleave',release);
   button.addEventListener('lostpointercapture',release);
   button.addEventListener('contextmenu',event=>event.preventDefault());
  });
  addEventListener('blur',()=>{for(const timer of touchTimers.values())clearInterval(timer);touchTimers.clear();});
 }
 bindTouch();
 // 船长日志收起/展开（手机上腾出视野）
 const ledgerToggle=document.querySelector('#ledgerToggle'),ledger=document.querySelector('.ledger');
 if(ledgerToggle&&ledger){ledgerToggle.addEventListener('click',event=>{event.stopPropagation();const collapsed=ledger.classList.toggle('collapsed');ledgerToggle.textContent=collapsed?'▸':'▾';ledgerToggle.setAttribute('aria-label',collapsed?'展开船长日志':'收起船长日志');});
 // 手机上默认收起船长日志：面板太高会盖住左上角标题，指标点一下就能展开
 if(matchMedia('(pointer:coarse)').matches||(innerWidth<=900&&innerHeight<=500)){ledger.classList.add('collapsed');ledgerToggle.textContent='▸';ledgerToggle.setAttribute('aria-label','展开船长日志');}}
 function updateVoyage(dt){const turn=Number(pressed.has('KeyA')||pressed.has('ArrowLeft'))-Number(pressed.has('KeyD')||pressed.has('ArrowRight'));wind=advanceWindDrivenVoyage(state,player,turn,dt);keepClearOfReefs(player,ports);if(state.contract?.kind==='freight'&&state.time>state.contract.deadline)settle('expire');if(state.notoriety===3&&!state.flagshipLaunched){state.flagshipLaunched=true;spawn('flagship',player.position.x+32,player.position.z-100,.2);signalCaptain('发现海盗旗舰！');}updateFleetTactics(fleet,player,dt,state.time,hostileVolley);for(const actor of fleet)if(actor.alive)keepClearOfReefs(actor.ship,ports);if(state.time>=nextFleet){nextFleet+=45;if(fleet.filter(actor=>actor.alive&&actor.ship.position.distanceTo(player.position)<170).length<4)spawn('royal',player.position.x+random()*85-42,player.position.z-150,.1);}for(let index=islands.treasures.length-1;index>=0;index--){const chest=islands.treasures[index];if(player.position.distanceTo(chest.position)<4.6){scene.remove(chest);islands.treasures.splice(index,1);state.gold+=18;if(holdWeight(state)<state.capacity)state.cargo[3]++;sound.play('coin');signalCaptain('宝藏上船！+18 金币');settle('salvage',chest);}}battery.update(dt);if(state.hull<=0){phase='loss';player.rotation.x=.5;player.position.y=-1.3;battery.burst(player.position.clone().add(vector(0,3,0)),'fire');showSunkenVoyageReport(state);
  if(!params.has('shot'))void adManager.showInterstitial(audioHooks);
 }}
 function frame(now){const dt=Math.min(.06,(now-(last||now))/1000);last=now;if(!shot&&phase==='sailing'){updateVoyage(dt);waveClock+=dt;}const mark=target();const aiming=phase!=='port'&&phase!=='loss';guide.root.visible=aiming&&state.ammo==='round';chainGuide.root.visible=aiming&&state.ammo==='chain';(state.ammo==='chain'?chainGuide:guide).update(computeBroadsideSolution(player,mark?.ship.position));const pos=player.position;const chart=shot==='chart';camera.position.set(pos.x+(chart?8:5.4),chart?11.3:10.6,pos.z+(chart?29:25.7));camera.lookAt(pos.x+(chart?6:5.4),chart?4.7:5.65,pos.z-5.5);if(shake>0){camera.position.x+=Math.sin(now*.17)*shake;shake=Math.max(0,shake-dt);}ocean.render(waveClock,player);
 const label=document.querySelector('#target');if(mark&&phase==='sailing'){const coord=mark.ship.position.clone().add(vector(0,12.7,0)).project(camera);label.hidden=coord.z<0||coord.z>1||Math.abs(coord.x)>.77||Math.abs(coord.y)>.85;label.style.left=(coord.x*.5+.5)*100+'%';label.style.top=(.5-coord.y*.5)*100+'%';label.lastElementChild.textContent=(mark.kind==='flagship'?'海盗旗舰':mark.kind==='royal'?'海盗船':'商船')+(mark.slow>0?' · 已断桅':'')+' '+Math.round(pos.distanceTo(mark.ship.position))+' 链';}else label.hidden=true;
 if(uiTick<=0||shot){updateCaptainInstruments(state,wind);drawParchmentSeaChart(document.querySelector('#chart'),player,fleet,islands.treasures,wind,locateContractTarget(state.contract));uiTick=.12;}uiTick-=dt;window.__GAME_READY__=true;if(!shot)requestAnimationFrame(frame);}
 stage();if(!shot&&sessionStorage.getItem('blackSailRestart')){sessionStorage.removeItem('blackSailRestart');action('start');}requestAnimationFrame(frame);if(shot)addEventListener('resize',()=>requestAnimationFrame(frame));}
try{launchBlackSailTradeRoutes();}catch(error){const alert=document.createElement('div');alert.className='failure';alert.textContent='海图无法加载。请开启浏览器硬件加速后重试。';document.body.append(alert);console.error(error);}
