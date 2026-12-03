export const commodities=['香料','朗姆酒','丝绸','金锭'];
const markets=[[8,16,28,44],[16,9,23,60],[19,20,13,52],[14,23,32,34]];
export const holdWeight=state=>state.cargo.reduce((sum,amount)=>sum+amount,0);
export const reloadSeconds=crew=>Math.max(1.8,6.2-crew*.12);
export const repairRate=crew=>2+crew*.24;
export function shortageAt(time){const cycle=Math.floor(time/90);return {port:(cycle+1)%4,item:(cycle+Math.floor(cycle/4))%4};}
export function marketQuote(port,item,time=0){const shortage=shortageAt(time),scarce=port===shortage.port&&item===shortage.item;const sell=Math.round((markets[port][item]-2)*(scarce?1.6:1));return {buy:Math.max(markets[port][item]+2,sell+2),sell,scarce};}
export const dockProjects=['扩建货舱','加装火炮','疾风船帆'];
export const upgradePrice=(state,item)=>[64,88,72][item]*(1+state.upgrades[item]);
export function purchaseDockUpgrade(state,item){const level=state.upgrades[item],price=upgradePrice(state,item);if(level>=3)return '已达到三级。';if(state.gold<price)return '金币不足，无法改装。';state.gold-=price;state.upgrades[item]++;state.capacity=40+12*state.upgrades[0];return dockProjects[item]+'：改装完成。';}
export function createCaptainLedger(){return {gold:186,crew:18,hull:100,cargo:[7,5,3,1],capacity:40,upgrades:[0,0,0],ammo:"round",completed:0,notoriety:1,contract:null,kills:0,time:0,reload:0,boost:0,patch:0,speed:0,heading:.23,sail:2,efficiency:0};}
export function exchangeCargo(state,port,item,buy){const quote=marketQuote(port,item,state.time);if(buy&&(state.gold<quote.buy||holdWeight(state)>=state.capacity))return '金币不足或货舱已满。';if(!buy&&!state.cargo[item])return '船上没有这种货物。';state.cargo[item]+=buy?1:-1;state.gold+=buy?-quote.buy:quote.sell;return buy?'货物已装船。':'货物已出售。';}
export function recruitCrew(state){if(state.gold<12||state.crew>=32)return '雇佣需要 12 金币和一个空床位（最多 32 人）。';state.gold-=12;state.crew++;return '新水手上船了。';}
export function beginEmergencyRepairs(state){if(state.patch>0||state.hull>=100||state.gold<10)return '修理需要船体受损、空闲人手和 10 金币。';state.gold-=10;state.patch=22;return '全体人员投入修理。';}
export function jettisonCargoForSpeed(state){if(!holdWeight(state))return '货舱是空的。';let count=3;for(let item=0;item<4&&count;item++){const drop=Math.min(count,state.cargo[item]);state.cargo[item]-=drop;count-=drop;}state.boost=5;state.speed+=4;return '货物抛入海中！获得五秒额外航速。';}
export function applyBattleDamage(state,damage){state.hull=Math.max(0,state.hull-damage);state.crew=Math.max(2,state.crew-Math.floor(damage/9));}
