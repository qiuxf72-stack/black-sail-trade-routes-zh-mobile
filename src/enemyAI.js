import {buildRoyalFlagship,buildRoyalBroadsideFrigate,buildGoldCanvasMerchant} from './shipModels.js';
export function spawnTradeConvoy(scene,kind,x,z,heading=0){const ship=kind==='merchant'?buildGoldCanvasMerchant():kind==='flagship'?buildRoyalFlagship():buildRoyalBroadsideFrigate();ship.position.set(x,0,z);ship.rotation.y=heading;scene.add(ship);return {ship,kind,hull:kind==='merchant'?42:kind==='flagship'?235:74,heading,mode:'Patrolling',timer:5,panic:0,slow:0,alive:true};}
export function keepClearOfReefs(ship,islands,radius=8){for(const island of islands){const dx=ship.position.x-island.x,dz=ship.position.z-island.z,dist=Math.hypot(dx,dz);if(dist<radius){ship.position.x=island.x+(dx||.01)/Math.max(.01,dist)*radius;ship.position.z=island.z+dz/Math.max(.01,dist)*radius;}}}
export function updateFleetTactics(fleet,player,dt,time,volley){for(const actor of fleet){if(!actor.alive)continue;const pos=actor.ship.position,dx=player.position.x-pos.x,dz=player.position.z-pos.z,distance=Math.hypot(dx,dz),bearing=Math.atan2(-dz,dx);actor.timer-=dt;actor.panic=Math.max(0,actor.panic-dt);let aim=actor.heading,speed=2;
 if(actor.kind==='merchant'){actor.mode=actor.panic?'Fleeing':'Trading';aim=actor.panic?bearing+Math.PI:Math.sin(time*.016)*.8;speed=actor.panic?8:2.4;}
 else if(actor.station&&distance>48){const reach=Math.hypot(pos.x-actor.station.x,pos.z-actor.station.z);aim=reach>12?Math.atan2(pos.z-actor.station.z,actor.station.x-pos.x):actor.heading+.45;speed=2;}
 else if(actor.hull<20){actor.mode='Withdrawing';aim=bearing+Math.PI;speed=5.4;}
 else if(distance>80){actor.mode='Patrolling';aim=bearing+.26*Math.sin(time*.08);speed=3.8;}
 else if(distance>31){actor.mode='In pursuit';aim=bearing;speed=5;}
 else {actor.mode='Broadside';aim=bearing+Math.PI/2+(distance<17?.42:-.22);speed=3.6;if(actor.timer<=0&&Math.abs(Math.cos(actor.heading-bearing))<.52){volley(actor);actor.timer=6.8;}}
 const impaired=Math.min(dt,actor.slow);actor.slow=Math.max(0,actor.slow-dt);speed*=1-.55*impaired/Math.max(dt,1e-8);
 for(const sail of actor.ship.children)if(sail.userData.sail){sail.scale.y=actor.slow?.72:1;sail.position.y=sail.userData.top*(1-sail.scale.y);sail.rotation.z=actor.slow?.13:0;}
 const error=Math.atan2(Math.sin(aim-actor.heading),Math.cos(aim-actor.heading));actor.heading+=Math.max(-dt*.83,Math.min(dt*.83,error));pos.x+=Math.cos(actor.heading)*speed*dt;pos.z-=Math.sin(actor.heading)*speed*dt;actor.ship.rotation.set(.035*Math.sin(time+pos.x),actor.heading,.022*Math.cos(time*.85),'YXZ');pos.y=.1*Math.sin(time+pos.z);if(distance<6){pos.x-=dx*.55*dt;pos.z-=dz*.55*dt;}}}
