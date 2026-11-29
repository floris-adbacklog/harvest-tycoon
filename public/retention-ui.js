import {roadmapMarkup} from './progression-ui.js';
import {questArt,dailyWait} from './quests-ui.js';
import {xpDoubled,cropUnlocked,streakToday,comebackChest,COMEBACK_MIN_DAYS,COMEBACK_EVERY_DAYS,worldTwoItem,worldThreeItem,otherWorldItem,worldTwoOpen,worldThreeOpen,dailyGift,saveReady,BOOSTS,DAILY_BONUS,dailyRewardMultiplier,marketSaleValue,vipActive,replacementOptions,REPLACE_ORDER_COST,DAILY_ORDER_REPLACEMENTS,levelReward,featureUnlocked,featureUnlockHint,CROPS,ITEMS,QUESTS,DAILY_REWARDS,DAILY_DIAMONDS,DAY_MS,utcDay,dailyTasks,dailyOrders,levelOf,seedCost,levelProgress,SILO_COSTS,siloBonus,tractorQuote,fertilizeChoices,FERTILIZER_CUT,TRACTOR_FUEL_BASE,TRACTOR_FUEL_PER_FIELD,TRACTOR_FUEL_SHARE,fullCareQuote,nightShiftQuote,shiftFieldsTaken,shiftHarvests,settleShift,SHIFT_ROUNDS,SHIFT_ROUND_MS,canWater,waterUntil,formatDuration,marketValue,DELIVERY_TIERS,ACTIVE_STATIONS} from './farm-state.js';
import {farmNow} from './farm-client.js';
import {art,refreshArt} from './visual-icons.js';
import {confirmDiamondSpend} from './diamond-confirm.js';
import {lanternChip} from './pass-ui.js';
import {leafChip} from './season-ui.js';
import {APP_PUSH_BLOCKED} from './android.js';
import {keepFolds} from './keep-folds.js';
import {setDialogBadge} from './dialog-shell.js';
import {plantAsk,askTile,ASK_MS} from './tractor-ask.js';
const $=id=>document.getElementById(id);
const icons=refreshArt;
export function createRetentionUI({state,runAction,onChange,notify,getCrop,itemList,celebrate=()=>{}}){
 let tab='challenges',lastWaits='',journalTab='crops',utility='tractor',fertPick=null,lastDay=utcDay(farmNow()),lastFieldStatus='',lastCoinBoost=false,lastXPBoost=false,askTimer=0;
 const ask=plantAsk();
 const open=id=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());$(id).showModal();icons();};
 // Rewards as the same little chips everywhere: coins, diamonds, XP.
 // In the order given, so a screen can lead with what matters most there (the streak leads with diamonds).
 const CHIPS={coins:n=>`<b>${art('coins')}${n.toLocaleString('en-US')}</b>`,diamonds:n=>`<b class="is-diamonds">${art('diamonds')}${n}</b>`,xp:n=>`<b class="is-xp">${art('xp')}${n} XP</b>`};
 const rewardChips=(rewards,extra='')=>`<span class="reward-chips">${Object.entries(rewards).filter(([,n])=>n).map(([kind,n])=>CHIPS[kind](n)).join('')}${extra}</span>`;
 async function act(action,message){try{const r=await runAction(action);onChange();refresh();notify(typeof message==='function'?message(r):message);return r;}catch(e){notify(e.message);}}
 // Today's place in the streak (farm-state.js streakToday: yesterday, or one missed day with the weekly save) and its gift, or null
 // once collected. The Today window and the Welcome back card (welcome-ui.js) both show it and collect it through collectGift.
 function giftOffer(now=farmNow()){const today=streakToday(state,now);return today.claimed?null:{...dailyGift(state,today.streak,now),day:today.streak,saved:today.saved};}
 // A Double XP that comes during a Double XP weekend starts when the weekend is over (farm-state.js afterWeekend): it says so.
 const boostName=(kind,ms,after=false)=>`${ms>=3600000?`${ms/3600000} h`:`${ms/60000} min`} ${BOOSTS[kind].name.toLowerCase()}${after?' after the weekend':''}`;
 const boostChip=(kind,ms,after=false)=>after?`<b class="is-boost is-later">${art(BOOSTS[kind].art)}<span>${boostName(kind,ms,after)}</span></b>`:`<b class="is-boost">${art(BOOSTS[kind].art)}${boostName(kind,ms)}</b>`;
 // While the Halloween Pass counts (Oct 2026), today's gift, each challenge and each order also show the lanterns they bring (public/pass-ui.js).
 const giftChips=g=>rewardChips({diamonds:g.diamonds,coins:g.coins},(g.boost?boostChip(g.boost,g.boostMs,g.afterWeekend):'')+(g.day?lanternChip(state,'gift',farmNow())+leafChip(state,'gift',farmNow()):''));
 async function collectGift(){
  // Day 1 (7 Oct 2026): no "Welcome back!" in a new farmer's first minute, and a reason to come back tomorrow.
  const r=await act({type:'checkin'},r=>r.streak===1?`Day 1 gift! +${r.diamonds} diamonds and +${r.coins.toLocaleString('en-US')} coins.${r.returnBoost?` Plus ${r.returnBoost} minutes of double harvest!`:''} Come back tomorrow for day 2.`:`Welcome back! +${r.diamonds} diamonds and +${r.coins.toLocaleString('en-US')} coins · ${r.streak}-day streak${r.saved?' (saved)':''}.${r.boost?` Plus ${boostName(r.boost,r.boostMinutes*60000,r.afterWeekend)}!`:''}${r.returnBoost?` Plus ${r.returnBoost} minutes of double harvest!`:''}`);
  // Every seventh day of a streak (7, 14, 21 ...) gets its own little celebration.
  if(r&&r.streak%7===0)celebrate(r);
  return r;
 }
 // The comeback chest (Oct 2026, farm-state.js comebackChest): after 3 days or more away, waiting until it is collected. Welcome back
 // shows it first; the top of the Today window keeps it for a farmer who closed that card (or came back in the village).
 const chestOffer=(now=farmNow())=>comebackChest(state,now);
 const chestChips=c=>rewardChips({coins:c.coins},boostChip(c.boost,c.boostMs,c.afterWeekend));
 const collectChest=()=>act({type:'comeback'},r=>`Comeback chest: +${r.coins.toLocaleString('en-US')} coins. Plus ${boostName(r.boost,r.boostMinutes*60000,r.afterWeekend)}!`);
 // Here, unlike in Welcome back (which says how long you were away), the row says why it is there: the rule in one line.
 const chestRow=c=>c?`<div class="welcome-gift welcome-chest"><span class="welcome-gift-art">${art('family-chest-wood')}</span><span class="welcome-gift-copy"><strong>Comeback chest</strong>${chestChips(c)}<small class="welcome-chest-note">For coming back after ${COMEBACK_MIN_DAYS} days or more. One every ${COMEBACK_EVERY_DAYS} days.</small></span><button type="button" id="comeback-chest" class="small-button">Collect</button></div>`:'';
 function gift(){
  // The seven days of the current streak week: day 1-7, then 8-14 and so on, each with its diamonds and, on days 3, 5 and 7, its boost.
  // 23 Oct 2026 (the owner: bigger and readable on a phone): a collected day is its green check, today has a gold edge (still to collect)
  // or a green one (collected), and once today is collected the next day has a dashed gold edge: tomorrow's gift, also on the row below.
  const now=farmNow(),today=streakToday(state,now),claimed=today.claimed;
  const streak=claimed?today.streak:today.streak-1,week=Math.floor((today.streak-1)/7)*7;
  const days=Array.from({length:7},(_,i)=>{const n=week+i+1,g=dailyGift(state,n,now),got=n<today.streak||claimed&&n===today.streak,current=n===today.streak&&!claimed;
   const mark=n===today.streak?' is-today':claimed&&n===today.streak+1?' is-next':'';
   return `<li class="streak-day ${current?'current':''} ${got?'collected':''}${mark}"${g.boost?` title="${BOOSTS[g.boost].name} for ${g.boostMs/60000} minutes${g.afterWeekend?' after the weekend':''}"`:''}><small>Day ${n}</small>${got?'<i data-lucide="check"></i>':art(n%7===0?'gift':'diamonds')}<b>${g.diamonds}</b>${g.boost?`<span class="streak-boost">${art(BOOSTS[g.boost].art)}</span>`:''}</li>`;}).join('');
  const rule=saveReady(state,now)?'Coins grow with your level. Miss one day and your streak is kept, once a week.':'Coins grow with your level. Your streak was saved this week: miss another day and it starts over.';
  // Collected: tomorrow's gift instead of an empty "come back", and (where reminders can work but are off) one tap to be reminded.
  const offer=giftOffer(now),next=claimed?dailyGift(state,today.streak+1,now+DAY_MS):null;
  const claim=claimed?`<span><strong>Tomorrow</strong>${giftChips(next)}</span><span class="streak-done"><i data-lucide="check"></i>Collected</span>`
   :`<span><strong>Day ${offer.day} gift${offer.saved?' · streak saved':''}</strong>${giftChips(offer)}</span><button id="checkin-gift" class="primary-button">Collect</button>`;
  $('daily-gift').innerHTML=`${chestRow(chestOffer(now))}<section class="gift-panel streak-panel ${claimed?'is-claimed':''}"><div class="streak-head">${art('streak','streak-flame')}<div><h3>${streak?`${streak}-day streak`:'Start a streak'}</h3><p>Best ${state.login.best} day${state.login.best===1?'':'s'}${vipActive(state,now)?' · VIP doubles your gifts':''}</p></div></div><ol class="streak-days">${days}</ol><div class="streak-claim">${claim}</div>${claimed?'<button type="button" class="gift-remind secondary-button" id="gift-remind" hidden><i data-game-art="bell"></i>Remind me when tomorrow’s gift is ready</button>':''}<small class="gift-note">${rule}</small></section>`;
  if($('checkin-gift'))$('checkin-gift').onclick=()=>void collectGift();
  if($('comeback-chest'))$('comeback-chest').onclick=async()=>{$('comeback-chest').disabled=true;if(!await collectChest()&&$('comeback-chest'))$('comeback-chest').disabled=false;};
  if(claimed)void offerReminder();
 }
 // The daily reminder already exists (notify-hourly: 09:00 "your gift is waiting", 19:00 for a streak of 3 or more); this only offers
 // to switch notifications on, where they can work and are off, right after a gift. The settings keep every other choice.
 const notifications=()=>{try{return window.parent?.harvestBridge?.notifications??null;}catch{return null;}};
 async function offerReminder(){
  const button=$('gift-remind'),api=notifications();if(!button||!api)return;
  try{await api.ready;if(!api.available||!(api.config?.push||api.config?.appPush)||!api.push||(await api.push.status()).kind!=='off')return;}catch{return;}
  button.hidden=false;
  button.onclick=async()=>{
   button.disabled=true;
   try{
    const result=await api.push.enable();
    if(result?.kind!=='on'){notify(result?.kind==='blocked'?(api.push.app?APP_PUSH_BLOCKED:'Notifications are blocked for this site. You can allow them in your browser settings.'):'Reminders could not be turned on here.');return;}
    await api.save({...await api.get(),pushDaily:true});button.hidden=true;notify('Reminders are on. We will let you know when your next gift is ready.');
   }catch{notify('Reminders could not be turned on. You can try again in Settings.');}
   finally{button.disabled=false;}
  };
 }
 function renderToday(){
  if(tab==='orders'&&!featureUnlocked(state,'cart'))tab='challenges';
  const challengesOpen=featureUnlocked(state,'challenges');
  // One job per window (30 Sep 2026): the market's pick of the day lives in the Market only.
  $('today-market').hidden=true;$('today-market').innerHTML='';
  gift();document.querySelectorAll('[data-today-tab]').forEach(b=>{b.hidden=b.dataset.todayTab==='orders'?!featureUnlocked(state,'cart'):!challengesOpen;b.classList.toggle('active',b.dataset.todayTab===tab);b.setAttribute('aria-pressed',String(b.dataset.todayTab===tab));});
  const day=utcDay(farmNow());
  if(tab==='challenges'&&!challengesOpen){
   $('today-content').innerHTML=`<p class="section-copy">Your daily gift is ready from the start. ${featureUnlockHint('challenges')}</p>`;
  }else if(tab==='challenges'){
   // Plan F (13 Oct 2026): a challenge that waits for a helping hand stop that is resting says when that stop is ready again.
   const tasks=dailyTasks(state,farmNow()),xpBoost=xpDoubled(state,farmNow())?2:1;lastWaits=waitKey(tasks);const wait=q=>{const w=dailyWait(state,q,farmNow());return w?`<small class="daily-wait">${art('hourglass')}<span>${w.name} ready at ${clock(w.at)}</span></small>`:'';},multiplier=dailyRewardMultiplier(state,farmNow()),done=tasks.filter(q=>q.claimed).length;
   // Same cards as the quest list: picture, goal, a bar with the count and the reward as chips; Claim only when done.
   $('today-content').innerHTML=`<div class="daily-bonus-card ${done===3?'is-done':''}"><span class="daily-bonus-art">${art('gift')}</span><span><strong>${done===3?'Daily bonus collected':'Finish all three for a bonus'}</strong>${rewardChips({coins:DAILY_BONUS.coins*multiplier,xp:DAILY_BONUS.xp*multiplier*xpBoost})}</span><b>${done}/3</b></div><div class="daily-list">`+tasks.map(q=>{const ready=!q.claimed&&q.progress>=q.target;return `<article class="daily-task daily-card ${q.claimed?'completed':ready?'is-ready':''}"><span class="quest-art">${questArt(q.stat)}</span><div class="quest-body"><h3>${q.title}</h3><p>${q.description}</p>${q.claimed?'':`<div class="quest-meter"><progress max="${q.target}" value="${q.progress}" aria-label="${q.title} progress"></progress><span>${q.progress} / ${q.target}</span></div>${wait(q)}`}<div class="task-bottom">${rewardChips({coins:q.reward,diamonds:q.diamonds,xp:q.xp*xpBoost},lanternChip(state,'daily',farmNow())+leafChip(state,'daily',farmNow()))}${q.claimed?'<span class="quest-state">Collected ✓</span>':ready?`<button class="primary-button" data-daily="${q.id}">Claim</button>`:''}</div></div></article>`;}).join('')+'</div>';
   document.querySelectorAll('[data-daily]').forEach(b=>b.onclick=()=>act({type:'daily',id:Number(b.dataset.daily),day},r=>`Challenge complete! +${r.coins} coins and +${r.diamonds} diamond${r.diamonds===1?'':'s'}${r.bonus?' including your daily bonus!':'.'}`));
  }else{
   const now=farmNow(),orders=dailyOrders(state,now),coinBoost=state.boosts.coinsUntil>now?2:1,xpBoost=xpDoubled(state,now)?2:1;
   const ready=orders.filter(o=>!o.done&&Object.entries(o.input).every(([k,n])=>state.inventory[k]>=n)).length;
   // Plan F (13 Oct 2026, proposal 4): the tab says in one line what delivery orders are (the rule on the screen that shows it).
   // A Replace this order the player opened stays open when a farm update draws the orders anew; a replaced order is a new one, closed
   // (16 Oct 2026, public/keep-folds.js).
   keepFolds($('today-content'),`<p class="section-copy orders-lead">Customers pay more than the Market. New orders every day.</p><p class="delivery-summary"><b>${orders.filter(o=>!o.done).length}</b> open ${orders.filter(o=>!o.done).length===1?'order':'orders'}${ready?` · <span>${ready} ready to deliver</span>`:''}</p>${orders.some(o=>!o.tier)?'<p class="legacy-order-note">Your existing orders and rewards are kept for today. Quick deliveries, village orders and special commissions arrive at the next daily reset.</p>':''}<div class="daily-list">`+orders.map(o=>{
    const can=Object.entries(o.input).every(([k,n])=>state.inventory[k]>=n),tier=DELIVERY_TIERS[o.tier],options=o.done?[]:replacementOptions(state,o.id,now);
    // One card per order: who and what, the goods (missing ones marked), the reward as chips and Deliver.
    return `<article class="order-card daily-order ${o.tier??'legacy'} ${o.done?'completed':can?'is-ready':''}"><div class="order-head"><span class="order-icon">${art(o.tier==='commission'?'trophy':'cart')}</span><div><small>${tier?.name??'Delivery order'}${o.tier?` · <b title="Compared with selling these goods at the market">+${o.bonus}% vs market</b>`:''}</small><h3>${o.title}</h3></div></div><div class="ingredients">${itemList(o.input,!o.done)}</div><div class="task-bottom">${rewardChips({coins:o.coins*coinBoost,diamonds:o.diamonds,xp:o.xp*xpBoost},lanternChip(state,'delivery',now)+leafChip(state,'delivery',now))}${o.done?'<span class="quest-state">Delivered ✓</span>':`<button class="primary-button" data-order="${o.id}" data-order-revision="${o.revision}" ${can?'':'disabled'}>Deliver</button>`}</div>${!o.done?`<details class="order-replace" data-fold="replace-${o.id}-${o.revision}"><summary>Replace this order · ${art('diamonds')} ${REPLACE_ORDER_COST}</summary><p>A different order in the same category. Your goods stay in storage. ${Math.max(0,DAILY_ORDER_REPLACEMENTS-state.daily.replacements)} left today.</p><button type="button" class="small-button diamond-option" data-replace-order="${o.id}" data-order-revision="${o.revision}" ${state.diamonds<REPLACE_ORDER_COST||state.daily.replacements>=DAILY_ORDER_REPLACEMENTS||!options.length?'disabled':''}>${art('diamonds')} Spend ${REPLACE_ORDER_COST} & replace</button>${!options.length?'<small>No alternative at this difficulty yet.</small>':''}</details>`:''}</article>`;
   }).join('')+'</div>'+(featureUnlocked(state,'tradedepot')?'<div class="market-board-link"><span>Big export loads pay 1.6× at the Trade Depot.</span><button type="button" id="orders-depot">Trade Depot →</button></div>':''));
   document.querySelectorAll('[data-replace-order]').forEach(b=>b.onclick=()=>act({type:'replace_order',id:Number(b.dataset.replaceOrder),revision:Number(b.dataset.orderRevision),day,expectedCost:REPLACE_ORDER_COST},r=>`New order: ${r.title}. ${r.remaining} replacements left today.`));
   document.querySelectorAll('[data-order]').forEach(b=>b.onclick=()=>act({type:'delivery',id:Number(b.dataset.order),day,revision:Number(b.dataset.orderRevision)},r=>`Delivery complete! +${r.coins} coins, +${r.xp} XP and +${r.diamonds} diamond${r.diamonds===1?'':'s'}.`));
   if($('orders-depot'))$('orders-depot').onclick=()=>{$('today-dialog').close();document.querySelector('[data-menu-utility="tradedepot"]').click();};
  }
  countdown();icons();
 }
 // at (Plan F, 13 Oct 2026): a daily challenge from the next-goal card or the phone's goal line, in view with its Claim ready.
 function openToday(selected='challenges',{at=null}={}){tab=selected==='orders'&&!featureUnlocked(state,'cart')?'challenges':selected;renderToday();open('today-dialog');
  const claim=at==null?null:document.querySelector(`#today-content [data-daily="${Number(at)}"]`);if(claim){claim.closest('.daily-card')?.scrollIntoView?.({block:'center'});claim.focus({preventScroll:true});}}
 function renderUtility(){
  if(utility==='tractor'&&fertPick){renderFertilize();return;}
  if(utility==='tractor'){
   $('utility-title').textContent='Tractor';setDialogBadge($('utility-dialog'),'tractor');
   lastFieldStatus=fieldStatus();
   const crop=getCrop();
   const quotes=Object.fromEntries(['plant','water','tend','harvest','fertilize'].map(mode=>[mode,tractorQuote(state,mode,crop,farmNow())]));
   // Plant asks first, in its own tile (tractor-ask.js); a question nothing can answer any more (no empty field, too few coins) goes.
   const asking=ask.open(Date.now())&&quotes.plant.count>0&&state.coins>=quotes.plant.total;if(!asking)ask.stop();
   // The crop you plant as a tappable chip, the four coin jobs as tiles (picture, price, fields), the fuel rule in one
   // small line, then the diamond work (5 Oct 2026: everything on one phone screen, in the game's own colours).
   // How long until the next harvest or care moment, counting down (29 Nov 2026, a farmer: see it in the tractor without looking at
   // the fields): the tick (tractorWaits) moves the time; the tile renders again once the moment comes.
   const now=farmNow(),growing=state.plots.filter(p=>p.crop&&p.readyAt>now);
   const nextReady=growing.length?Math.min(...growing.map(p=>p.readyAt)):0;
   const caring=growing.filter(p=>!p.tended&&(p.careAt??p.plantedAt)>now),nextCare=caring.length?Math.min(...caring.map(p=>p.careAt??p.plantedAt)):0;
   const wait=at=>`<b data-tractor-wait="${at}">${formatDuration(at-now)}</b>`;
   const empty={plant:state.plots.some(p=>!p.crop)?'Not enough coins':'No empty fields',water:'Nothing to water · water right after planting',tend:nextCare?`Extra care in ${wait(nextCare)}`:'Nothing ready for care yet · it opens after 15% of the growing time',harvest:nextReady?`Ready in ${wait(nextReady)}`:'Nothing ready yet'};
   // The fuel's formula in a fold (18 Oct 2026, the window shell); the rule that matters shows: by hand is free. The fold stays open.
   keepFolds($('utility-content'),`<button type="button" class="tractor-seed" data-tractor-crop>${art(crop)}<span><small>Planting</small><strong>${CROPS[crop].name}</strong></span><em>${art('coins')}${seedCost(state,crop)} per field</em><i data-lucide="chevron-right" data-line-icon></i></button><div class="tractor-tiles">${[['plant',crop,`Plant ${CROPS[crop].name}`],['water','water','Water'],['tend','care','Extra care'],['harvest','harvest','Harvest']].map(([mode,icon,label])=>{const q=quotes[mode];if(mode==='plant'&&asking)return askTile(crop,CROPS[crop].name,q);return `<button class="tractor-tile" data-tractor="${mode}" ${!q.count||state.coins<q.total?'disabled':''}><span class="tractor-tile-art">${art(icon)}</span>${q.count?`<span class="tractor-job-cost">${art('coins')}${q.total}</span>`:''}<strong>${label}</strong><small>${q.count?`${q.count} ${q.count===1?'field':'fields'}${q.seeds?` · ${q.fuel} fuel + ${q.seeds} seeds`:''}${mode==='water'?` · ${waterLeft(q)} left to water`:''}`:empty[mode]}</small></button>`;}).join('')}${fertilizeTile(quotes.fertilize)}</div><details class="fold tractor-fuel" data-fold="tractor-fuel"><summary><span>By hand is always free.</span><span class="fold-more">How it works</span></summary><p class="tractor-foot">Fuel: ${TRACTOR_FUEL_BASE} coins a job + ${Math.round(TRACTOR_FUEL_SHARE*100)}% of the crop's usual price per field, at least ${TRACTOR_FUEL_PER_FIELD}. Fertilize uses none.</p></details>${diamondWork(crop)}`);
   document.querySelector('[data-tractor-crop]').onclick=()=>toSeeds(false);
   // The price on the tile goes along (17 Oct 2026: fuel follows each field's crop): never more is charged, and a refused job shows the new price.
   // The Fertilize job's toast in whole words, no middle dot: a translated toast is not undotted (21 Oct 2026).
   // Fertilize costs no coins (25 Oct 2026, the owner: "ook mag bemesten gratis, het kost alleen mest"), so its toast names none.
   const done=r=>r.mode==='fertilize'?(r.count===1?`The tractor fertilized 1 field with 1 fertilizer! +${r.xp} XP.`:`The tractor fertilized ${r.count} fields with ${r.fertilizer} fertilizer! +${r.xp} XP.`):`All done! The tractor worked ${r.count} fields · ${r.cost} coins spent.`;
   const work=mode=>act({type:'tractor',mode,crop:getCrop(),expectedCost:quotes[mode].total},done).then(r=>{if(!r)renderUtility();});
   // Fertilize opens its own page (24 Oct 2026, the owner: "Laat bij tractor kiezen welk veld je wilt fertilizen, zoals het was bij de
   // Windmill, maar dan cleanere ux"): the farmer picks the fields, and its button says what it uses, so it asks before it spends (the
   // owner's "weet je het zeker?" of the same day; the confirm popup it replaces). It opens with the tile's own pick, the longest waits.
   const fertilize=()=>{fertPick=new Set(quotes.fertilize.ids);renderUtility();};
   document.querySelectorAll('[data-tractor]').forEach(b=>b.onclick=()=>b.dataset.tractor==='plant'?askPlant():b.dataset.tractor==='fertilize'?fertilize():work(b.dataset.tractor));
   const go=document.querySelector('[data-tractor-go]');
   if(go)go.onclick=()=>{if(!ask.answers(Date.now()))return;ask.stop();work('plant');};
   const other=document.querySelector('[data-tractor-other]');if(other)other.onclick=()=>toSeeds(true);
   // The diamond work (4 Oct 2026): short of diamonds goes to the packs; 150 or more asks first, as everywhere in the game,
   // and the night shift always asks (5 Oct 2026: a tap by accident started 8 hours that cannot be stopped).
   // The price sent is the one on the button: the server never charges more (a quote that went up asks to look again).
   const paid=async(cost,ask,action,message,always=false)=>{
    const short=cost-state.diamonds;
    if(short>0){notify(`You need ${short} more diamonds.`);$('utility-dialog').close();window.harvestShop?.open();return;}
    if((always||cost>=150)&&!await confirmDiamondSpend({...ask,cost,balance:state.diamonds}))return;
    act(action,message);
   };
   const care=document.querySelector('[data-tractor-care]');
   if(care)care.onclick=()=>{const shown=Number(care.dataset.cost),q=fullCareQuote(state,farmNow());if(q.cost!==shown){notify('Your fields have changed. Review the price.');renderUtility();return;}paid(shown,{title:'Full care',description:'Water and extra care for every growing crop, now.',picture:'tractor-full-care'},{type:'tractor_care',expectedCost:shown},r=>`Full care for ${r.count} ${r.count===1?'crop':'crops'}: ${r.cost} diamonds.`);};
   const shift=document.querySelector('[data-tractor-shift]');
   if(shift)shift.onclick=()=>{const crop=getCrop(),shown=Number(shift.dataset.cost),q=nightShiftQuote(state,crop,farmNow());if(q.cost>shown){notify('The price has changed. Review the current price.');renderUtility();return;}paid(shown,{title:'Night shift',description:`For 8 hours the tractor harvests, plants ${CROPS[crop].name}, waters and gives care every hour.`,picture:'tractor-night-shift',warning:shiftWarning(crop,q),note:'Once it starts, it cannot be stopped.'},{type:'tractor_shift',crop,expectedCost:shown},r=>`Night shift started: the tractor works your fields until ${clock(r.endsAt)}.`,true);};
   // How it works: the wiki's tractor section (with the night shift's price rule), and its Back button returns here.
   document.querySelector('[data-tractor-wiki]').onclick=()=>window.harvestWiki?.('helpers','sec-tractor',{from:{label:'Tractor',go:()=>openUtility('tractor')}});
  }else{
   const level=state.siloLevel,cost=SILO_COSTS[level],bonus=siloBonus(level),nextBonus=siloBonus(level+1);$('utility-title').textContent='Silo research';setDialogBadge($('utility-dialog'),'silo');
   // What research does in one line, what you have now in two tiles, and the next level (of 5) as gains + price.
   const pct=n=>`${Math.round(n*100)}%`,gain=(a,b)=>Math.round((b-a)*100);
   $('utility-content').innerHTML=`<p class="silo-lead">${art('silo')}<span>Cheaper seeds and quicker crops for everything you plant from now on.</span></p><div class="silo-now"><div>${art('seeds')}<p><strong>${bonus.seeds?'−':''}${pct(bonus.seeds)}</strong><span>seed price</span></p></div><div>${art('hourglass')}<p><strong>${bonus.growth?'−':''}${pct(bonus.growth)}</strong><span>growing time</span></p></div></div><section class="research-next silo-next ${level===5?'is-complete':''}"><div><h3>${level===5?'All research done':`Level ${level+1} <small>of 5</small>`}</h3>${level===5?'<p>Every crop you plant gets the full bonus.</p>':`<span class="reward-chips"><b class="is-gain">−${gain(bonus.seeds,nextBonus.seeds)}% seed price</b><b class="is-gain">−${gain(bonus.growth,nextBonus.growth)}% growing time</b><b class="is-xp">${art('xp')}20 XP</b></span>`}</div><button id="research-silo" class="primary-button" ${level===5||state.coins<cost?'disabled':''}>${level===5?'Research complete<i data-lucide="check"></i>':`<span>Research</span><span class="button-price">${art('coins')}${cost.toLocaleString('en-US')} coins</span>`}</button></section><p class="silo-note">Crops already growing keep their time.</p>`;
   $('research-silo').onclick=()=>act({type:'silo_upgrade'},r=>`Silo research level ${r.level} complete. Your next planting gets the benefit!`);
  }icons();
 }
 // The first tap on Plant: the tile asks (its Plant takes the focus, so Enter answers on a keyboard), and after ASK_MS it is a tile again.
 function askPlant(){
  ask.start(Date.now());renderUtility();document.querySelector('[data-tractor-go]')?.focus({preventScroll:true});
  clearTimeout(askTimer);askTimer=setTimeout(()=>{if($('utility-dialog').open&&utility==='tractor')renderUtility();},ASK_MS+50);
 }
 // The crop chip and Other crop: the seed shop, and once a crop is picked (or the shop is closed) back to the tractor, still asking when
 // it asked, now with that crop. Not over a window that opened meanwhile. The shop says nothing of its own then (economy-ui.js): the
 // tractor shows the crop.
 function toSeeds(asking){
  $('utility-dialog').close();const seeds=$('seed-dialog');seeds.dataset.from='tractor';$('selected-crop-button')?.click();
  seeds.addEventListener('close',()=>{delete seeds.dataset.from;if(document.querySelector('dialog[open]'))return;openUtility('tractor');if(asking)askPlant();},{once:true});
 }
 function openUtility(key){if(!featureUnlocked(state,key)){notify(featureUnlockHint(key));return;}if(key==='cart'){openToday('orders');return;}utility=key;fertPick=null;renderUtility();open('utility-dialog');}
 function renderJournal(){
  const {level,current,target}=levelProgress(state),reward=levelReward(level+1),stats=state.stats,number=n=>Number(n).toLocaleString('en-US');
  // Lifetime totals: every crop picked and every good collected. The Glasshouse grows crops, not goods, so its crates count
  // as crops picked (the leaderboards count the fields only).
  const total=(prefix,keep=()=>true)=>Object.entries(stats).reduce((n,[k,v])=>k.startsWith(prefix)&&keep(k.slice(prefix.length))&&Number.isFinite(v)?n+v:n,0);
  const crops=Math.max(stats.harvested??0,total('harvest_'))+total('made_',k=>CROPS[k]),goods=Math.max(stats.produced??0,total('made_',k=>!CROPS[k]&&!otherWorldItem(k)));
  // 23 Oct 2026 (the owner): the four totals as one row of small chips, so a new farmer's zeros do not fill the window.
  const tile=(icon,value,label)=>`<li>${art(icon)}<strong>${value}</strong><span>${label}</span></li>`;
  // World II's goods (30 Sep 2026) have their own tab, from level 100; the farm's Goods tab and its count stay the farm's.
  const cropKeys=Object.keys(CROPS),goodKeys=Object.keys(ITEMS).filter(k=>!CROPS[k]&&!ITEMS[k].heirloom&&!otherWorldItem(k)),villageKeys=Object.keys(ITEMS).filter(k=>!CROPS[k]&&worldTwoItem(k));
  // World III's goods (29 Oct 2026, the owner: they were in no tab) the same way, once the harbour is open.
  const harbourKeys=Object.keys(ITEMS).filter(k=>!CROPS[k]&&worldThreeItem(k));
  if(journalTab==='village'&&!worldTwoOpen(state)||journalTab==='harbour'&&!worldThreeOpen(state))journalTab='crops';
  // Honey also comes from the Apiary (a few jars per finished job), not only from the Factory.
  const apiaryHoney=(stats.activity_apiary??state.activities?.completed?.apiary??0)*(ACTIVE_STATIONS.apiary.itemCount??0);
  const count=key=>CROPS[key]?(stats['harvest_'+key]??0)+(stats['made_'+key]??0):(stats['made_'+key]??0)+(key==='honey'?apiaryHoney:0);
  const found=keys=>keys.filter(k=>CROPS[k]?state.discovered.includes(k):count(k)>0).length;
  const keys=journalTab==='goods'?goodKeys:journalTab==='village'?villageKeys:journalTab==='harbour'?harbourKeys:cropKeys,verb=journalTab==='crops'?'picked':'made';
  // The collection shows what you have (30 Sep 2026); what is still to find is one tile with a count, not a grid of grey "Not yet".
  const seen=key=>CROPS[key]?state.discovered.includes(key):count(key)>0;
  const card=key=>`<div class="collection-crop discovered">${art(key,'collection-picture')}<strong>${ITEMS[key].name}</strong><small>${number(count(key))} ${verb}</small></div>`;
  const have=keys.filter(seen),left=keys.length-have.length;
  // Nothing collected yet (23 Oct 2026): a small card, and on the Crops tab the crop to harvest first (one growing in a field, else
  // wheat) as the card it will become.
  const first=state.plots?.find(p=>CROPS[p?.crop])?.crop??(cropUnlocked(state,'wheat')?'wheat':cropKeys.find(k=>cropUnlocked(state,k))??'wheat');
  const empty=journalTab==='crops'?`<div class="quest-empty journal-empty is-crops"><div class="collection-crop journal-first">${art(first,'collection-picture')}<strong>${ITEMS[first].name}</strong></div><div><h3>Your first harvest</h3><p>Harvest a crop and it shows up here. ${keys.length} crops to discover.</p></div></div>`
   :`<div class="quest-empty journal-empty">${art(journalTab==='village'?'village-badge':journalTab==='harbour'?'harbour-badge':'buildings')}<div><h3>Nothing collected yet</h3><p>${journalTab==='village'?`Make something in the village and it shows up here. ${keys.length} goods to discover.`:journalTab==='harbour'?`Make something in the harbour and it shows up here. ${keys.length} goods to discover.`:`Collect a batch from a building and it shows up here. ${keys.length} goods to discover.`}</p></div></div>`;
  const tabButton=(key,label,list)=>`<button type="button" data-journal-tab="${key}" aria-pressed="${journalTab===key}" class="${journalTab===key?'active':''}">${label} <b>${found(list)}/${list.length}</b></button>`;
  $('journal-content').innerHTML=`<section class="journal-hero"><span class="journal-medallion"><small>LVL</small><b>${level}</b></span><div class="journal-hero-copy"><div class="journal-hero-top"><strong>Level ${level+1} in ${number(Math.max(0,target-current))} XP</strong><small>${number(current)} / ${number(target)} XP</small></div><progress max="${target}" value="${current}" aria-label="Level progress"></progress><div class="journal-next"><span>Level-up reward</span><b>${art('coins')}${number(reward.coins)}</b><b>${art('diamonds')}${reward.diamonds}</b></div></div></section>`
   +`<ul class="journal-stats">${tile('harvest',number(crops),'Crops harvested')}${tile('buildings',number(goods),'Goods made')}${tile('quests',`${state.claimed.length}/${QUESTS.length}`,'Quests done')}${tile('cart',number(stats.deliveries??0),'Deliveries')}</ul>`
   +`<section class="journal-collection"><div class="journal-collection-head"><h3>Your collection</h3><div class="market-tabs journal-tabs" role="group" aria-label="Collection">${tabButton('crops','Crops',cropKeys)}${tabButton('goods','Goods',goodKeys)}${worldTwoOpen(state)?tabButton('village','Village',villageKeys):''}${worldThreeOpen(state)?tabButton('harbour','Harbour',harbourKeys):''}</div></div>${have.length?`<div class="collection-grid">${have.map(card).join('')}${left?`<div class="collection-crop collection-left"><b>${left}</b><small>still to discover</small></div>`:''}</div>`
    :empty}</section>`
   +roadmapMarkup(state);
  document.querySelectorAll('[data-journal-tab]').forEach(b=>b.onclick=()=>{journalTab=b.dataset.journalTab;renderJournal();});
  icons();
 }
 // A streak of 3 or more that is not collected yet, in the evening on the farmer's own clock: the Today button shows a flame
 // instead of the "!", so the streak is not lost by accident.
 let lastDanger=null;
 function streakDanger(){
  const now=farmNow(),today=streakToday(state,now),danger=!today.claimed&&today.streak-1>=3&&new Date().getHours()>=18,dot=$('today-dot');
  if(danger===lastDanger||!dot)return;lastDanger=danger;
  dot.classList.toggle('is-streak',danger);dot.innerHTML=danger?art('streak','today-flame'):'!';
  $('today-button').title=danger?`Collect today’s gift to keep your ${today.streak-1}-day streak`:'';
 }
 function refresh(){
  streakDanger();
  const tasks=dailyTasks(state,farmNow());$('today-dot').hidden=state.login.lastDay===utcDay(farmNow())&&!chestOffer()&&(!featureUnlocked(state,'challenges')||!tasks.some(q=>!q.claimed&&q.progress>=q.target))&&(!featureUnlocked(state,'cart')||!dailyOrders(state,farmNow()).some(o=>!o.done&&Object.entries(o.input).every(([k,n])=>state.inventory[k]>=n)));
  $('journal-button').classList.remove('has-reward');
  if($('today-dialog').open)renderToday();if($('utility-dialog').open)renderUtility();if($('journal-dialog').open)renderJournal();
 }
 // What the challenges wait for (Plan F): Today is drawn anew only when that changes, so a Claim in view keeps its focus.
 const waitKey=tasks=>tasks.map(q=>dailyWait(state,q,farmNow())?.at??0).join();
 function countdown(){const ms=DAY_MS-farmNow()%DAY_MS,h=Math.floor(ms/3600000),m=Math.floor(ms/60000)%60;$('daily-countdown').textContent=`Resets in ${h}h ${m}m`;}
 // Water only fits early in a crop's growth, so the tractor's water job says how long is left (the field that closes first).
 const clock=at=>new Date(at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
 // What to know before a night shift starts, in full for its confirm (the card has the short line): fields that stay full until
 // after it, or a crop that brings in less than the lowest price.
 function shiftWarning(crop,q){
  const taken=shiftFieldsTaken(state,crop,farmNow()),name=CROPS[crop].name;
  if(taken>=q.fields)return 'All your fields stay full until after the shift, so the tractor has nothing to plant. The price counts every field.';
  if(taken)return `${taken} of your ${q.fields} fields stay full until after the shift, so the tractor can't plant there. The price counts every field.`;
  return q.low?`${name} brings in about ${Math.round(q.forecast.value).toLocaleString('en-US')} coins in this shift, less than the lowest price (1 diamond a field). A crop that sells for more is a better deal.`:'';
 }
 // The Fertilize page: one row a growing field without fertilizer (its crop, the field, how much sooner it is ready and the time left),
 // a tick to pick it, at most as many as there is fertilizer for. One green button fertilizes the picked fields; it costs no coins
 // (25 Oct 2026, the owner: "ook mag bemesten gratis, het kost alleen mest"), only the fertilizer. Back returns to the tractor. A field that ripens or is fertilized meanwhile drops out of the pick.
 function renderFertilize(){
  lastFieldStatus=fieldStatus();
  const now=farmNow(),fields=fertilizeChoices(state,now),have=Math.max(0,Math.floor(state.inventory?.fertilizer??0));
  for(const id of [...fertPick])if(!fields.some(p=>p.id===id))fertPick.delete(id);
  for(const id of [...fertPick].slice(have))fertPick.delete(id);
  const q=tractorQuote(state,'fertilize','corn',now,[...fertPick]),full=fertPick.size>=have,n=fertPick.size;
  $('utility-title').textContent='Fertilize';setDialogBadge($('utility-dialog'),'tractor');
  const row=p=>{const on=fertPick.has(p.id),left=p.readyAt-now;
   return `<label class="fert-row${on?' is-on':''}${!on&&full?' is-off':''}"><input type="checkbox" data-fert="${p.id}" ${on?'checked':''} ${!on&&full?'disabled':''} aria-label="Field ${p.id+1}, ${CROPS[p.crop].name}"><span class="fert-art">${art(p.crop)}</span><span class="fert-name"><strong>${CROPS[p.crop].name}</strong><small>Field ${p.id+1}</small></span><span class="fert-time"><strong>${formatDuration(Math.floor(left*FERTILIZER_CUT))} sooner</strong><small>${formatDuration(left)} left</small></span><span class="fert-check" aria-hidden="true"></span></label>`;};
  // The fields that cannot take it now stay in the list, greyed, with why (24 Oct 2026, the owner: "niet alle velden tonen bij
  // fertilizer in tractor, zoals de cider apples"): ripe ones are harvested, not fertilized, and each crop takes it once per cycle.
  const others=state.plots.filter(p=>CROPS[p?.crop]&&!fields.includes(p)).sort((a,b)=>a.id-b.id);
  const otherRow=p=>`<div class="fert-row is-done"><span class="fert-art">${art(p.crop)}</span><span class="fert-name"><strong>${CROPS[p.crop].name}</strong><small>Field ${p.id+1}</small></span><span class="fert-time"><small>${p.readyAt<=now?'Ready to harvest':'Already fertilized'}</small></span></div>`;
  const go=!n?'Choose fields':n===1?'Fertilize 1 field':`Fertilize ${n} fields`;
  $('utility-content').innerHTML=`<div class="fert-page"><div class="fert-head">${art('fertilizer')}<p><strong>${have===1?'1 natural fertilizer':`${have} natural fertilizer`}</strong><small>1 a field, no coins, 35% off its time left</small></p>${fields.length>1?`<button type="button" class="small-button" data-fert-${n?'clear':'all'}>${n?'Clear':`Pick ${Math.min(have,fields.length)}`}</button>`:''}</div>`
   +(fields.length||others.length?`<div class="fert-list">${fields.map(row).join('')}${others.map(otherRow).join('')}</div>`:`<p class="fert-empty">No growing crops need fertilizer.</p>`)
   +`<div class="fert-foot"><button type="button" class="secondary-button" data-fert-back>Back</button><button type="button" class="primary-button" data-fert-go ${!n?'disabled':''}>${go}</button></div></div>`;
  document.querySelectorAll('[data-fert]').forEach(box=>box.onchange=()=>{const id=Number(box.dataset.fert);box.checked?fertPick.add(id):fertPick.delete(id);renderFertilize();document.querySelector(`[data-fert="${id}"]`)?.focus({preventScroll:true});});
  const all=document.querySelector('[data-fert-all]');if(all)all.onclick=()=>{fertPick=new Set(fields.slice(0,have).map(p=>p.id));renderFertilize();};
  const clear=document.querySelector('[data-fert-clear]');if(clear)clear.onclick=()=>{fertPick.clear();renderFertilize();};
  document.querySelector('[data-fert-back]').onclick=()=>{fertPick=null;renderUtility();};
  const done=r=>r.count===1?`The tractor fertilized 1 field with 1 fertilizer! +${r.xp} XP.`:`The tractor fertilized ${r.count} fields with ${r.fertilizer} fertilizer! +${r.xp} XP.`;
  document.querySelector('[data-fert-go]').onclick=()=>{const ids=[...fertPick];act({type:'tractor',mode:'fertilize',crop:getCrop(),ids,expectedCost:q.total},done).then(r=>{if(r)fertPick=null;renderUtility();});};
  icons();
 }
 // Fertilize (21 Oct 2026, the owner: players kept asking how to fertilize; farm-state.js fertilizeQuote): one wide tile under the four
 // jobs. Since 24 Oct 2026 a tap opens the page where you pick the fields (renderFertilize), so the tile says that, and how many fields
 // can take it and how much fertilizer you have, with an arrow instead of a price: players read "Uses 18 natural fertilizer" as a tap
 // that spends it all and did not tap. Off with the reason: nothing growing without fertilizer, or none in storage.
 function fertilizeTile(q){
  const have=Math.max(0,Math.floor(state.inventory?.fertilizer??0));
  const reason=!q.fields?'No growing crops without fertilizer':!have?'Make natural fertilizer at the Windmill first.':'';
  const line=q.fields===1?`1 field can take it, you have ${have}`:`${q.fields} fields can take it, you have ${have}`;
  return `<button class="tractor-tile is-wide is-choose" data-tractor="fertilize" ${!q.count?'disabled':''}><span class="tractor-tile-art">${art('fertilizer')}</span><span class="tractor-tile-text"><strong>Fertilize</strong><small>Choose the fields: 35% off their time left</small><small class="tractor-tile-count${reason?' is-reason':''}">${reason||line}</small></span>${q.count?`<span class="tractor-choose">Choose<i data-lucide="chevron-right" data-line-icon></i></span>`:''}</button>`;
 }
 // The tractor's diamond work: Full care and the night shift as two cards side by side, each with its own picture and its
 // price as a diamond button, and the one rule that they count nowhere, with the way to the wiki (which has the price rule).
 function diamondWork(crop){
  const now=farmNow(),care=fullCareQuote(state,now),shift=nightShiftQuote(state,crop,now),done=shiftHarvests(shift.shift),name=CROPS[crop].name;
  const price=n=>`<span class="tractor-price">${art('diamonds')}${n}</span>`,picture=key=>`<span class="tractor-card-art">${art(key)}</span>`;
  const harvests=n=>`${n} ${n===1?'harvest':'harvests'}`;
  const careCard=`<button class="tractor-card" data-tractor-care data-cost="${care.cost}" ${care.count?'':'disabled'}>${picture('tractor-full-care')}<strong>Full care</strong><small>${care.count?`${care.count} ${care.count===1?'growing crop':'growing crops'} · water and extra care, now`:'No growing crops need water or care'}</small>${care.count?price(care.cost):''}</button>`;
  // What tonight's shift does with this crop: how often it can harvest a field, or why it cannot. A warning comes first (6 Oct
  // 2026, the owner's choice): fields that stay full until after the shift, as the price counts every field, or a crop that
  // brings in less than the lowest price; the confirm says it in full (shiftWarning). The price stays as it is.
  const taken=shift.running||shift.doneToday||!shift.forecast?0:shiftFieldsTaken(state,crop,now);
  const warning=state.coins<seedCost(state,crop)?`Not enough coins for ${name} seeds: no planting`
   :taken>=shift.fields?'All fields stay full during the shift: nothing to plant'
   :taken?`${taken} of ${shift.fields} fields stay full during the shift`
   :shift.forecast?.tooSlow?'':shift.low?`${name} brings in less than this price`:'';
  const forecast=warning||(shift.forecast?.tooSlow?`${name} grows longer than the shift: you harvest it`:`${name}: up to ${harvests(shift.perField)} a field`);
  // The hours a shift has worked as 8 dots: its first round is at the start, then one every hour.
  const hours=s=>{const n=Math.max(0,Math.min(SHIFT_ROUNDS,s.done-1));return `<span class="tractor-hours" role="img" aria-label="${n} of ${SHIFT_ROUNDS} hours worked">${Array.from({length:SHIFT_ROUNDS},(_,i)=>`<i${i<n?' class="is-on"':''}></i>`).join('')}</span>`;};
  const shiftCard=shift.running?`<div class="tractor-card is-running">${picture('tractor-night-shift')}<strong>Night shift</strong><small>${formatDuration(shift.shift.endsAt-now)} left</small>${hours(shift.shift)}<small class="tractor-forecast">${harvests(done)} so far · plants ${CROPS[shift.shift.crop].name}</small></div>`
   :shift.doneToday?`<div class="tractor-card is-done">${picture('tractor-night-shift')}<strong>Night shift done for today</strong>${hours(shift.shift)}<small>${harvests(done)} · the next one tomorrow</small></div>`
   :`<button class="tractor-card" data-tractor-shift data-cost="${shift.cost}">${picture('tractor-night-shift')}<strong>Night shift</strong><small>Works your fields every hour for 8 hours, also while you are away</small><small class="tractor-forecast${warning?' is-warn':''}">${forecast}</small>${price(shift.cost)}</button>`;
  return `<h3 class="tractor-subhead">${art('diamonds')}With diamonds</h3><div class="tractor-cards">${careCard}${shiftCard}</div><p class="tractor-rule">${art('trophy')}<span>Diamond work counts for no challenges, events or leaderboards. <button type="button" class="tractor-wiki" data-tractor-wiki>How it works</button></span></p>`;
 }
 function waterLeft(q){return formatDuration(Math.max(0,Math.min(...q.ids.map(id=>waterUntil(state.plots[id])))-farmNow()));}
 // Redraw when a field changes state, and every minute (every second in the last minute) while water is still possible.
 function fieldStatus(){const now=farmNow(),shift=state.tractorShift;return (shift?`${shift.done}:${Math.ceil((shift.endsAt-now)/60000)}|`:'')+state.plots.map(p=>{if(!p.crop)return 'empty';if(p.readyAt<=now)return 'ready';const f=(p.fertilized?'+f':'')+(!p.tended&&now>=(p.careAt??p.plantedAt)?'+c':'');if(p.watered)return 'watered'+f;if(!canWater(p,now))return 'growing'+f;const left=waterUntil(p)-now;return `water:${left<60000?Math.ceil(left/1000):Math.ceil(left/60000)}${f}`;}).join(',')+`|${state.inventory?.fertilizer??0}`;}
 function tick(){
  // A night shift round that came due while the game is open: worked out here too, as the server will (settleShift is pure).
  const shift=state.tractorShift;if(shift&&shift.done<=SHIFT_ROUNDS&&shift.startedAt+shift.done*SHIFT_ROUND_MS<=farmNow()){settleShift(state,farmNow());onChange();refresh();}
  const coinBoost=`${state.boosts.coinsUntil>farmNow()}:${vipActive(state,farmNow())}`;if(lastCoinBoost!==coinBoost){lastCoinBoost=coinBoost;if($('today-dialog').open)renderToday();}
  const xpBoost=xpDoubled(state,farmNow());if(lastXPBoost!==xpBoost){lastXPBoost=xpBoost;if($('today-dialog').open)renderToday();}
  const day=utcDay(farmNow());if(day!==lastDay){lastDay=day;refresh();}countdown();streakDanger();
  // A helping hand stop a challenge waits for is ready again: its time goes (Plan F, 13 Oct 2026).
  if($('today-dialog').open&&tab==='challenges'&&featureUnlocked(state,'challenges')&&waitKey(dailyTasks(state,farmNow()))!==lastWaits)renderToday();
  if($('utility-dialog').open&&utility==='tractor'&&lastFieldStatus!==fieldStatus())renderUtility();
  else document.querySelectorAll('[data-tractor-wait]').forEach(b=>{b.textContent=formatDuration(Math.max(0,Number(b.dataset.tractorWait)-farmNow()));});
 }
 // A tap anywhere else in the tractor's window (Water, the crop chip, an empty spot) or closing it puts the Plant tile back.
 $('utility-dialog').addEventListener('click',e=>{if(utility==='tractor'&&ask.open(Date.now())&&!e.target.closest?.('[data-tractor-ask],[data-tractor="plant"]')){ask.stop();renderUtility();}});
 $('utility-dialog').addEventListener('close',()=>ask.stop());
 $('today-button').onclick=()=>openToday();$('journal-button').onclick=()=>{renderJournal();open('journal-dialog');};
 document.querySelectorAll('[data-today-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.todayTab;renderToday();});
 document.querySelectorAll('[data-utility]').forEach(b=>b.onclick=()=>openUtility(b.dataset.utility));
 return {refresh,tick,openToday,openUtility,giftOffer,collectGift,giftChips,chestOffer,chestChips,collectChest};
}
