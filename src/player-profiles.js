import {playerAvatar,avatarImage} from '../public/player-avatars.js';
import {vipBadge,refreshVipBadges} from '../public/vip-ui.js';
import {art,MEDAL_ART} from '../public/visual-icons.js';
import {confirmAction} from '../public/confirm-dialog.js';
import {ownWords,ownLine,ownText,setOwnText} from '../public/i18n.js';
import {renderStatPages,bindStatPages} from './profile-stats.js';
import {skeleton} from '../public/skeleton.js';
import {CROPS,ITEMS,MASTERY_TIERS,FAMILY_EMBLEMS,seasonLook,GIFT_PASSES,giftPass,customEmblemPath} from '../game/farm-state.js';
import {framed,lookBadge,lookTitle,lookBackground,lookColor} from '../public/look-marks.js';
import {keepFolds} from '../public/keep-folds.js';
import {emblemColor,emblemInner} from '../public/family-emblem-art.js';
import {wikiSectionTitle} from '../public/wiki-content.js';

export const escapeProfileText=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const esc=escapeProfileText;
// The wiki pages an admin's profile shows where Visit farm would be.
const STAFF_WIKI=Object.freeze(['getting-started','chat','account']);
const fmt=value=>Math.max(0,Number(value)||0).toLocaleString('en-US');
const two=value=>String(value).padStart(2,'0');
// Dates are shown as DD-MM-YYYY, in UTC, so every viewer sees the same day. Never a time.
export function formatDate(ms){
 const time=Number(ms);if(!Number.isFinite(time)||time<=0)return null;
 const day=new Date(time),year=day.getUTCFullYear(),month=two(day.getUTCMonth()+1),date=two(day.getUTCDate());
 return {text:`${date}-${month}-${year}`,iso:`${year}-${month}-${date}`};
}
const dateLine=(ms,label,icon,extra='')=>{const date=formatDate(ms);return date?`<p class="farmer-since${extra}"><svg class="farmer-since-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${icon}</svg>${label} <time datetime="${date.iso}">${date.text}</time></p>`:'';};
const since=ms=>dateLine(ms,'Member since','<path d="M8 3v4M16 3v4M4 10h16M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"/>');
// Last online (28 Sep 2026): the day the farm last saved. Left out while the farmer is online; the green dot already says so.
const lastOnline=(ms,online)=>online?'':dateLine(ms,'Last online','<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',' farmer-last-online');
const presence=online=>`<span class="farmer-presence"${online?' title="Online: a farm action in the last 30 minutes"':''}><span class="online-dot${online?' is-online':''}" aria-hidden="true"></span>${online?'Online':'Offline'}</span>`;
// Medals (Crop mastery until 2 Oct 2026): one card per crop with its best medal, and a dot for each of the four (bronze, silver, gold, platinum)
// that is earned. The best crops first, then in the order they unlock.
export function masteryByCrop(badges){
 const order=Object.keys(CROPS),byCrop=new Map();
 for(const b of badges){if(!CROPS[b.crop]||!MASTERY_TIERS[b.tier])continue;const tiers=byCrop.get(b.crop)??new Set();tiers.add(Number(b.tier));byCrop.set(b.crop,tiers);}
 return [...byCrop].map(([crop,tiers])=>({crop,tiers,best:Math.max(...tiers)})).sort((a,b)=>b.best-a.best||order.indexOf(a.crop)-order.indexOf(b.crop));
}
// The crop with its best medal pinned to it (6 Oct 2026: the tier's own picture, public/visual-icons.js MEDAL_ART).
const masteryCard=({crop,tiers,best})=>`<div class="farmer-badge farmer-badge-${best}" title="${esc(MASTERY_TIERS[best].name)} · ${esc(CROPS[crop].name)}"><span class="farmer-badge-art">${art(crop)}${art(MEDAL_ART[best],'farmer-badge-medal')}</span><strong>${esc(CROPS[crop].name)}</strong><span>${esc(MASTERY_TIERS[best].name)}</span><span class="farmer-badge-pips" role="img" aria-label="${tiers.size} of ${MASTERY_TIERS.length} medals">${MASTERY_TIERS.map((tier,i)=>`<i class="tier-${i}${tiers.has(i)?' is-earned':''}" title="${esc(tier.name)}"></i>`).join('')}</span></div>`;
// The family as a chip on the farmer's card (23 Oct 2026): with a family a button to its profile (public/family-profile.js, 27 Sep 2026)
// with the emblem, the name as typed and the farmer's place in it; without one a quiet chip.
function familyCard(family,emblem){
 if(!family?.name)return `<span class="farmer-family-none">${art('familyhall')}No family yet</span>`;
 const inner=`${emblem?`<span class="farmer-family-emblem${emblem.own?' is-own':''}" style="--family-color:${esc(emblem.color)}">${emblem.inner}</span>`:art('familyhall')}<b>${ownWords(family.name)}</b>${family.role?`<small>${esc(family.role)}</small>`:''}`;
 return family.id?`<button type="button" class="farmer-family-open" data-family-profile="${esc(family.id)}" aria-label="${esc(ownText(`${family.name}: family profile`,[family.name]))}">${inner}<span class="farmer-family-more" aria-hidden="true">›</span></button>`:`<span class="farmer-family-open">${inner}</span>`;
}
const foldChevron='<svg class="farmer-fold-chevron" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 9l6 6 6-6"/></svg>';
// 30 Sep 2026, cleaner: the name once (the window says Farmer profile), the VIP time left only on your own profile, and what
// Online means in the dot's own tooltip rather than a line under the profile.
// 23 Oct 2026 (the owner: "Profile en Leaderboard verbeteren UX/UI, houd het clean"): one card for the farmer (the face in its frame, the
// name in its colour, the title, then chips for the level, online, the family and your VIP time, the dates in one quiet line), the
// buttons as one compact row under it (yours: My farmer and Share my farm; someone else's: Send message, Invite, Report and Block),
// the stat pages as compact chips, the medals in a fold (data-fold, kept open through the refresh: keepFolds) and the seasons small.
export function renderPlayerProfile(player,now=Date.now(),{statPage=0,self=false,village=false,harbour=false}={}){
 const family=player.family,emblem=family?.emblem!=null?{color:emblemColor(family.emblem),inner:emblemInner(family.emblem),own:Boolean(customEmblemPath(family.emblem))}:null;
 const badges=player.badges??[],mastered=masteryByCrop(badges);
 // The Season Pass's looks (Oct 2026, public/look-marks.js): a background behind the face and name, a frame around the face, the name's
 // colour (as in the chat), a badge beside the name and a title under it; the badges of every season collected in their own row.
 const bg=lookBackground(player.look),color=lookColor(player.look),dates=`${since(player.memberSince)}${lastOnline(player.lastOnline,player.online)}`;
 return `<div class="farmer-identity${bg?' has-look-bg':''}"${bg?` style="--look-bg:url('${bg}')"`:''}><div class="farmer-avatar" aria-hidden="true">${framed(player.look,`<img class="farmer-avatar-img" src="${playerAvatar(player.avatarId).src}" alt="" width="384" height="384" decoding="async" draggable="false">`)}</div><div class="farmer-identity-copy"><h3><span class="farmer-profile-name"${color?` style="color:${esc(color)}"`:''}>${ownWords(player.username)}</span>${vipBadge(player.vipExpiresAt,now)}${lookBadge(player.look)}</h3>${lookTitle(player.look)}<div class="farmer-identity-meta"><span class="farmer-level">${art('xp')}Level ${fmt(player.level)}</span>${presence(player.online)}${familyCard(family,emblem)}${self?vipBadge(player.vipExpiresAt,now,true):''}</div>${dates?`<div class="farmer-dates">${dates}</div>`:''}</div></div>
 <div class="farmer-actions">${self?'<div class="farmer-own-actions"><div class="farmer-mine" data-my-farmer hidden></div><div class="farmer-share" data-farmer-share hidden></div></div>':''}<div class="farmer-chat" data-farmer-chat hidden></div><div class="farmer-invite" data-farmer-invite hidden></div>${self?'':'<div class="farmer-visit" data-farmer-visit hidden></div>'}</div>
 ${renderStatPages(player,now,statPage,{village,harbour})}
 <details class="farmer-badges farmer-fold" data-fold="medals"><summary><h3 class="farmer-section-title">Medals</h3><span class="farmer-fold-count">${badges.length} / ${Object.keys(CROPS).length*MASTERY_TIERS.length} medals</span>${foldChevron}</summary><div class="farmer-fold-body">${mastered.length?`<div class="farmer-badge-grid">${mastered.map(masteryCard).join('')}</div>${mastered.length<Object.keys(CROPS).length?`<p class="farmer-badge-more">${Object.keys(CROPS).length-mastered.length} more crops to master</p>`:''}`:'<p class="farmer-empty">Every harvest is a step towards a first medal.</p>'}</div></details>${seasonRow(player.seasons)}`;
}
// The badges of the seasons this farmer collected (the Season Pass), oldest first.
function seasonRow(ids){
 const badges=(Array.isArray(ids)?ids:[]).map(seasonLook).filter(look=>look?.kind==='badge');if(!badges.length)return '';
 return `<section class="farmer-seasons"><div class="farmer-section-heading"><h3 class="farmer-section-title">Seasons</h3><span class="farmer-fold-count">${badges.length}</span></div><div class="farmer-season-badges">${badges.map(b=>`<span class="farmer-season-badge">${art(b.art)}<small>${esc(b.name)}</small></span>`).join('')}</div></section>`;
}
export function renderPlayerSearch(players,now=Date.now()){
 return players.map(p=>`<button type="button" class="farmer-search-result" data-player-id="${esc(p.playerId)}" aria-haspopup="dialog"><span class="farmer-search-avatar" aria-hidden="true">${avatarImage(p.avatarId)}</span><span class="farmer-search-name"><strong>${ownWords(p.username)}${vipBadge(p.vipExpiresAt,now)}</strong><small>${ownLine(`${p.family?p.family.name:'No family yet'} · Level ${fmt(p.level)}`,[p.family?.name])}</small></span>${presence(p.online)}<span aria-hidden="true">›</span></button>`).join('');
}
// Checked once per session and cached: only ever true for the one admin account, and only ever used to decide
// whether to draw the gift form at all. The real gate is server-side (farm-api rejects anyone else outright), so
// this cannot be tricked into granting access — at worst a wrong guess here just shows or hides a form.
// Imported lazily, on first use, rather than at the top of the file: this module is also loaded directly by
// tests that never touch the admin box, in a plain Node run where '@supabase/supabase-js' is not installed
// (only Vite's build resolves it) — a top-level import would break every one of those tests to serve this one.
let adminCheck=null;
// The farm log (supabase/functions/farm-api/player-log.js): newest first, grouped by day, each line with its time and category, and
// who of the staff did it when that was not the farmer. Your own on your profile; the admin and the moderators see everyone's.
// Since 23 Oct 2026 in a fold under the profile (it is read as before, right after the profile).
export const LOG_LABELS=Object.freeze({all:'All',days:'Days',account:'Account',farm:'Farm',production:'Production',market:'Market',rewards:'Rewards',diamonds:'Diamonds',social:'Social',staff:'Staff',purchase:'Purchases'});
const logDay=(ms,now)=>{const day=new Date(ms),today=new Date(now);const key=d=>d.toDateString();if(key(day)===key(today))return 'Today';const yesterday=new Date(now-86400000);if(key(day)===key(yesterday))return 'Yesterday';return day.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'});};
export function renderLogEntries(entries,now=Date.now()){
 // One heading per day, with the day's totals first: a day's total is written after the next day has begun (9 Nov 2026).
 const byDay=new Map();
 for(const e of entries){const label=logDay(Date.parse(e.at),now);if(!byDay.has(label))byDay.set(label,[]);byDay.get(label).push(e);}
 const ordered=[...byDay.values()].flatMap(list=>[...list.filter(e=>e.action==='day_total'),...list.filter(e=>e.action!=='day_total')]);
 let html='',day=null;
 for(const e of ordered){
  const at=Date.parse(e.at),label=logDay(at,now);
  if(label!==day){if(day!==null)html+='</ol>';html+=`<h4 class="farmer-log-day">${esc(label)}</h4><ol class="farmer-log-list">`;day=label;}
  // A day's totals (30 Oct 2026, farm-api player-log.js tallyDay): the day's first line, without a time.
  if(e.action==='day_total'){html+=`<li class="farmer-log-row is-day-total" data-log-category="${esc(e.category)}">${art('coins')}<div><p>${esc(e.text)}</p></div></li>`;continue;}
  html+=`<li class="farmer-log-row" data-log-category="${esc(e.category)}"><span class="farmer-log-dot" aria-hidden="true"></span><div><p>${esc(e.text)}</p><small><time datetime="${esc(e.at)}">${new Date(at).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})}</time> · ${esc(LOG_LABELS[e.category]??e.category)}${e.by?` ${ownLine(`· by ${e.by}`,[e.by])}`:''}</small></div></li>`;
 }
 return day===null?'':html+'</ol>';
}
// The admin addresses (Oct 2026: the owner and his brother); farm-api (admin-service.js) and supabase/admins.sql decide what they may do.
export const ADMIN_EMAILS=Object.freeze(['floris@millstone.nl','harvesttycoon@gmail.com']);
export function checkAdmin(){
 return adminCheck??=import('./supabase.js').then(({supabase})=>supabase?.auth.getUser()).then(result=>ADMIN_EMAILS.includes(String(result?.data?.user?.email??'').trim().toLowerCase())).catch(()=>false);
}
// Every seed and production good, grouped the way a farmer already thinks about them.
const adminGrantItemOptions=`<option value="">None</option><optgroup label="Crops">${Object.entries(CROPS).map(([key,c])=>`<option value="${key}" data-art="${key}">${esc(c.name)}</option>`).join('')}</optgroup>${[['Farm goods',1],['Village goods',2],['Harbour goods (level 200+)',3]].map(([label,world])=>`<optgroup label="${label}">${Object.entries(ITEMS).filter(([key,c])=>!Object.hasOwn(CROPS,key)&&!c.heirloom&&(c.world??1)===world).map(([key,c])=>`<option value="${key}" data-art="${key}">${esc(c.name)}</option>`).join('')}</optgroup>`).join('')}<optgroup label="Heirlooms (Seed Lab)">${Object.entries(ITEMS).filter(([,c])=>c.heirloom).map(([key,c])=>`<option value="${key}" data-art="${key}">${esc(c.name)}</option>`).join('')}</optgroup>`;
// Sequence tokens invalidate pending work as soon as the user types, switches
// players, closes a dialog or leaves the page. Late responses cannot reopen it.
// showBoard(category) opens the leaderboard on that board (src/ui.js): a tap on a stat with its own board. village() says whether the
// viewer has the Village boards (20 Oct 2026, src/ui.js villageShown): only then a farmer from level 100 has the page "In the village".
export function createPlayerProfiles(bridge,{showBoard,village,harbour}={}){
 const board=document.getElementById('leaderboard-dialog');
 const search=document.createElement('section');search.className='farmer-search';search.setAttribute('aria-label','Player search');
 search.innerHTML='<label for="farmer-search-input">Find a farmer</label><div class="farmer-search-control"><input id="farmer-search-input" type="search" maxlength="20" autocomplete="off" spellcheck="false" placeholder="Search by player name…" aria-describedby="farmer-search-status"><button type="button" class="small-button" id="farmer-search-clear" hidden>Clear</button></div><p id="farmer-search-status" role="status">Enter at least 2 characters to search all farmers.</p><div id="farmer-search-results"></div>';
 (board.querySelector('.rank-drawer')??board.querySelector('.leaderboard-filter')).before(search);
 const dialog=document.createElement('dialog');dialog.id='player-profile-dialog';dialog.className='game-dialog farmer-profile-dialog is-sheet is-m';dialog.setAttribute('aria-labelledby','farmer-profile-title');
 dialog.innerHTML='<div class="dialog-heading"><button type="button" class="small-button farmer-profile-back back-round">Back to leaderboard</button><span class="dialog-badge farmer-profile-badge" aria-hidden="true"></span><div class="dialog-titles"><h2 id="farmer-profile-title">Farmer profile</h2><p class="dialog-sub" id="farmer-profile-sub" hidden></p></div><button class="icon-button farmer-profile-close" aria-label="Close player profile">×</button></div><div id="farmer-staff-view" class="farmer-staff-view" hidden><button type="button" class="small-button" data-staff-view>Open in dashboard</button></div><div id="admin-grant" class="admin-grant" hidden></div><div id="farmer-profile-content" aria-busy="false"></div><details id="farmer-log" class="farmer-log farmer-fold" aria-labelledby="farmer-log-title" hidden><summary><h3 class="farmer-section-title" id="farmer-log-title"><span class="farmer-log-icon"></span>Farm log</h3><span class="farmer-fold-count">Last 60 days</span><svg class="farmer-fold-chevron" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 9l6 6 6-6"/></svg></summary><div class="farmer-fold-body"><div class="farmer-log-filters" role="group" aria-label="Show"></div><div class="farmer-log-entries" aria-live="polite"></div><button type="button" class="small-button farmer-log-more" hidden>Show older</button></div></details><p id="farmer-profile-status" class="farmer-profile-status" role="status"></p>';
 document.body.append(dialog);
 const input=search.querySelector('input'),clear=search.querySelector('#farmer-search-clear'),results=search.querySelector('#farmer-search-results'),status=search.querySelector('#farmer-search-status');
 const content=dialog.querySelector('#farmer-profile-content'),profileStatus=dialog.querySelector('#farmer-profile-status'),adminGrant=dialog.querySelector('#admin-grant');
 // Built fresh per farmer, only for the admin account; everyone else never sees this box (still enforced again, for real, by the server).
 function renderAdminGrant(playerId){
  adminGrant.hidden=false;
  adminGrant.innerHTML=`<strong class="admin-grant-title">${art('gift')}Admin gift</strong><div class="admin-grant-row">
   <label class="admin-grant-field"><span class="admin-grant-field-label">${art('coins')}Coins</span><input type="number" inputmode="numeric" min="0" step="1" placeholder="0" id="admin-grant-coins"></label>
   <label class="admin-grant-field"><span class="admin-grant-field-label">${art('xp')}XP</span><input type="number" inputmode="numeric" min="0" step="1" placeholder="0" id="admin-grant-xp"></label>
   <label class="admin-grant-field"><span class="admin-grant-field-label">${art('diamonds')}Diamonds</span><input type="number" min="-20000" step="1" placeholder="0" id="admin-grant-diamonds"></label>
  </div><p class="admin-grant-hint">A minus in Diamonds takes them back (−50): never below 0, and without a notification.</p><div class="admin-grant-item-row">
   <label class="admin-grant-field admin-grant-item-select"><span class="admin-grant-field-label">${art('seeds')}Crop or good</span><select id="admin-grant-item">${adminGrantItemOptions}</select></label>
   <label class="admin-grant-field admin-grant-item-count"><span class="admin-grant-field-label">Quantity</span><input type="number" inputmode="numeric" min="0" step="1" placeholder="0" id="admin-grant-item-count"></label>
  </div><label class="admin-grant-field admin-grant-pass"><span class="admin-grant-field-label">${art('season-pass-autumn')}Season Pass</span><select id="admin-grant-pass"><option value="">None</option>${GIFT_PASSES.map(p=>`<option value="${p.id}">${p.name}</option>`).join('')}</select></label><label class="admin-grant-notify"><input type="checkbox" id="admin-grant-notify"><span>Notify the player — they see a "Donation!" popup with these amounts</span></label><textarea id="admin-grant-message" maxlength="200" rows="2" placeholder="Optional message, shown with the notification" hidden></textarea><button type="button" class="primary-button admin-grant-give" id="admin-grant-give">${art('gift')}Give</button><p id="admin-grant-status" role="status"></p>`;
  const coinsInput=adminGrant.querySelector('#admin-grant-coins'),xpInput=adminGrant.querySelector('#admin-grant-xp'),diamondsInput=adminGrant.querySelector('#admin-grant-diamonds');
  const itemSelect=adminGrant.querySelector('#admin-grant-item'),itemCountInput=adminGrant.querySelector('#admin-grant-item-count'),passSelect=adminGrant.querySelector('#admin-grant-pass');
  const notifyInput=adminGrant.querySelector('#admin-grant-notify'),messageInput=adminGrant.querySelector('#admin-grant-message');
  const give=adminGrant.querySelector('#admin-grant-give'),grantStatus=adminGrant.querySelector('#admin-grant-status');
  // The message field only makes sense once notify is on; it stays out of the way otherwise.
  notifyInput.onchange=()=>{messageInput.hidden=!notifyInput.checked;};
  give.onclick=async()=>{
   // Diamonds may have a minus (17 Oct 2026, the owner: farmers cheat with Invite a friend): that takes them back, on its own and unnotified.
   const coins=Math.max(0,Math.floor(Number(coinsInput.value)||0)),xp=Math.max(0,Math.floor(Number(xpInput.value)||0)),diamonds=Math.trunc(Number(diamondsInput.value)||0);
   const item=itemSelect.value||null,itemCount=item?Math.max(0,Math.floor(Number(itemCountInput.value)||0)):0;
   // A pass (22 Oct 2026): the Halloween Pass or a Season Pass, as if bought.
   const pass=passSelect.value||null;
   if(!coins&&!xp&&!diamonds&&!(item&&itemCount)&&!pass){grantStatus.textContent='Enter at least one amount.';return;}
   const notify=notifyInput.checked,message=notify?messageInput.value.trim():'';
   if(diamonds<0)return takeBack({diamonds,other:coins||xp||(item&&itemCount)||notify||pass});
   const parts=[pass&&giftPass(pass).name,coins&&`${coins} coins`,xp&&`${xp} XP`,diamonds&&`${diamonds} diamonds`,item&&itemCount&&`${itemCount} ${ITEMS[item].name}`].filter(Boolean).join(', ');
   const sure=await confirmAction({names:[profileUsername],title:`Give ${profileUsername??'this farmer'}?`,description:`${parts}.${notify?' They will be notified.':''}`,confirmLabel:'Give',cancelLabel:'Cancel',picture:'gift'});
   if(!sure)return;
   give.disabled=true;grantStatus.textContent='Giving…';
   try{
    const data=await bridge.request({operation:'admin_grant',playerId,coins,xp,diamonds,item,itemCount,notify,message,...(pass?{pass}:{})});
    const itemPart=(data.granted.item?` · +${data.granted.itemCount} ${ITEMS[data.granted.item].name}`:'')+(data.granted.pass?` · ${giftPass(data.granted.pass)?.name??''}`:'');
    grantStatus.textContent=`Given: +${data.granted.coins} coins · +${data.granted.xp} XP · +${data.granted.diamonds} diamonds${itemPart}. New level: ${data.totals.level}.${notify?' Notified.':''}`;
    coinsInput.value='';xpInput.value='';diamondsInput.value='';itemSelect.value='';itemCountInput.value='';passSelect.value='';messageInput.value='';
    // Gifting yourself: your own running farm (same window, farm.html's own script) still has the old balance
    // in memory and no reason of its own to refetch — force the same reload a reconnect would do, so the coin
    // counter catches up and, if notify was on, the "Donation!" popup actually shows instead of silently waiting
    // for a page reload that might never come during this test.
    if(playerId===bridge.playerId)window.harvestRefresh?.().catch(()=>{});
   }catch(error){grantStatus.textContent=error.message;}
   finally{give.disabled=false;}
  };
  // Taking diamonds back: asked first in red, as everything hard to undo; what was taken comes back from the server (never more than
  // the farmer had).
  async function takeBack({diamonds,other}){
   if(other){grantStatus.textContent='Take diamonds back on their own: leave the other amounts empty and notify off.';return;}
   const sure=await confirmAction({names:[profileUsername],title:`Take back from ${profileUsername??'this farmer'}?`,description:`${-diamonds} diamonds. Never below 0, and they are not notified.`,confirmLabel:'Take back',cancelLabel:'Cancel',picture:'diamonds',tone:'danger'});
   if(!sure)return;
   give.disabled=true;grantStatus.textContent='Taking back…';
   try{
    const data=await bridge.request({operation:'admin_grant',playerId,coins:0,xp:0,diamonds,item:null,itemCount:0,notify:false,message:''});
    grantStatus.textContent=`Taken back: ${-data.granted.diamonds} diamonds. They now have ${data.totals.diamonds}.`;
    diamondsInput.value='';
    if(playerId===bridge.playerId)window.harvestRefresh?.().catch(()=>{});
   }catch(error){grantStatus.textContent=error.message;}
   finally{give.disabled=false;}
  }
 }
 const logBox=dialog.querySelector('#farmer-log'),logEntries=logBox.querySelector('.farmer-log-entries'),logMore=logBox.querySelector('.farmer-log-more'),logFilters=logBox.querySelector('.farmer-log-filters');
 logBox.querySelector('.farmer-log-icon').innerHTML=art('log');
 const log={player:null,category:'all',entries:[],more:false,ticket:0,today:null};
 async function loadLog(older=false){
  const ticket=++log.ticket,player=log.player;if(!player)return;
  if(!older){log.entries=[];logEntries.innerHTML='<p class="farmer-empty">Reading the log…</p>';}
  logMore.disabled=true;
  try{
   const data=await bridge.request({operation:'player_log',playerId:player,category:log.category==='all'?null:log.category,before:older?log.entries.at(-1)?.id:null});
   if(disposed||ticket!==log.ticket||log.player!==player||!dialog.open)return;
   log.entries=[...log.entries,...(data.entries??[])];log.more=Boolean(data.more);if(!older)log.today=data.today??null;
   logFilters.innerHTML=['all','days',...(data.categories??[])].map(c=>`<button type="button" data-log-filter="${c}" aria-pressed="${c===log.category}">${esc(LOG_LABELS[c]??c)}</button>`).join('');
   const shown=log.today?[{at:new Date(Date.now()+clockOffset).toISOString(),category:'account',action:'day_total',text:log.today},...log.entries]:log.entries;
   logEntries.innerHTML=shown.length?renderLogEntries(shown,Date.now()+clockOffset):`<p class="farmer-empty">${log.category==='all'?'Nothing in the log yet. It fills up as the farm is played.':'Nothing in this category yet.'}</p>`;
   logMore.hidden=!log.more;
  }catch(error){if(ticket===log.ticket&&!older)logEntries.innerHTML=`<p class="farmer-empty">${esc(error.message)}</p>`;}
  finally{if(ticket===log.ticket)logMore.disabled=false;}
 }
 logFilters.addEventListener('click',event=>{const button=event.target.closest('[data-log-filter]');if(!button||button.dataset.logFilter===log.category)return;log.category=button.dataset.logFilter;logFilters.querySelectorAll('[data-log-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));loadLog(false);});
 logMore.onclick=()=>loadLog(true);
 // Your own log, or anyone's for the admin and the moderators (the server checks it again).
 function showLog(playerId){
  const allowed=playerId===bridge.playerId||Boolean(window.harvestStaff?.role?.());
  log.player=allowed?playerId:null;log.category='all';log.entries=[];++log.ticket;logBox.hidden=!allowed;logFilters.innerHTML='';logMore.hidden=true;
  if(allowed)loadLog(false);
 }
 // The chat (src/chat-ui.js) adds the Moderator badge, Send message, Block and the staff's chat buttons after every draw.
 let chatExtras=null;
 // The last answer for each farmer opened in this visit, shown at once when they are opened again.
 const profileCache=new Map();
 let searchSequence=0,profileSequence=0,timer,selected=null,statPage=0,returnFocus,disposed=false,profileUsername=null,clockOffset=Number.isFinite(bridge.serverNow)?bridge.serverNow-(Number.isFinite(bridge.serverAt)?bridge.serverAt:Date.now()):0;
 function close(){dialog.close();}
 dialog.querySelector('.farmer-profile-close').onclick=close;dialog.querySelector('.farmer-profile-back').onclick=close;
 dialog.addEventListener('close',()=>{++profileSequence;selected=null;if(shareSlot)window.harvestShareFarm?.reset(shareSlot.querySelector('.farm-share-box'));if(!disposed)(returnFocus?.isConnected?returnFocus:input).focus();});
 // From the leaderboard (the default) or from somewhere else, such as the Family Members list, which names its own way back.
 // back:null (the chat) shows no way back at all: closing the profile is the way back.
 // log: open with the farm log unfolded and in view (30 Oct 2026, Settings › My log).
 async function open(playerId,{back='Back to leaderboard',gift=false,log:showFarmLog=false}={}){
  if(disposed)return;returnFocus=document.activeElement;selected=playerId;profileUsername=null;statPage=0;++profileSequence;
  const backButton=dialog.querySelector('.farmer-profile-back');backButton.hidden=back===null;if(back!==null)backButton.textContent=back;
  dialog.querySelector('#farmer-profile-title').textContent='Farmer profile';
  // A farmer seen before shows at once while the newest numbers load; a new one shows placeholder rows (1 Oct 2026).
  const cached=profileCache.get(playerId);
  if(cached)paint(playerId,cached);else content.innerHTML=skeleton('Opening this farmer’s gate…',{hero:true,rows:3});profileStatus.textContent='';
  adminGrant.hidden=true;adminGrant.innerHTML='';
  // The admin and the moderators can jump to this farmer in their dashboard (src/admin-dashboard.js), like its "Open profile" comes here.
  const staffView=dialog.querySelector('#farmer-staff-view'),staff=window.harvestStaff;
  staffView.hidden=!staff?.role?.();
  staffView.querySelector('[data-staff-view]').onclick=()=>staff?.showFarmer(playerId);
  if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
  // The Admin gift only when the admin came for it (Edit on the farmer's page in the dashboard), not on every profile they open.
  const granting=checkAdmin().then(admin=>{if(!disposed&&gift&&admin&&selected===playerId&&dialog.open){renderAdminGrant(playerId);return true;}return false;});
  // The profile first, the log right behind it (it sits below the profile).
  const loading=loadProfile(Boolean(cached));showLog(playerId);await loading;
  if(showFarmLog&&!logBox.hidden){logBox.open=true;logBox.scrollIntoView?.({block:'start'});}
  if(await granting&&selected===playerId&&dialog.open){adminGrant.scrollIntoView?.({block:'center',behavior:'smooth'});adminGrant.querySelector('#admin-grant-diamonds')?.focus?.({preventScroll:true});}
 }
 // A family leader sees "Invite to <family>" on the profile of a farmer without a family (public/family-ui.js decides whether
 // that is possible and sends the invitation; the reason shows on the button when it is not).
 // Visit farm (24 Oct 2026, the owner: "Zorg ook dat je andermans boerderij kan visiten"): someone else's farm as it stands, to look at
 // (the game opens it over your own: public/game.js harvestVisit). Not from the village, an admin's view or a farm you are visiting.
 // Never an admin's showcase farm (25 Oct 2026, farm-api noVisit): there, three wiki pages instead (3 Nov 2026, the owner: "Doe net
 // zoals bij ST bij admins 3 links naar wiki"), opened in How to play in the game, with its way back to this profile.
 function showVisit(player){
  if(player.noVisit)return showStaffWiki();
  const box=content.querySelector('[data-farmer-visit]'),visit=window.harvestVisit;if(!box||typeof visit!=='function')return;
  box.hidden=false;box.innerHTML=`<button type="button" class="secondary-button farmer-visit-button">${art('visit-farm')}Visit farm</button>`;
  box.querySelector('button').onclick=()=>{dialog.close();visit(player.playerId,player.username);};
 }
 function showStaffWiki(){
  const box=content.querySelector('[data-farmer-visit]'),wiki=window.harvestWiki;if(!box||typeof wiki!=='function'||!document.getElementById('help-dialog'))return;
  box.hidden=false;box.innerHTML=STAFF_WIKI.map(id=>`<button type="button" class="secondary-button farmer-visit-button farmer-wiki-button" data-wiki-topic="${id}">${art('guide')}${esc(wikiSectionTitle(id))}</button>`).join('');
  box.querySelectorAll('[data-wiki-topic]').forEach(button=>button.onclick=()=>{
   dialog.close();
   wiki(button.dataset.wikiTopic,'',{from:{label:'Farmer profile',go:()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());dialog.showModal();}}});
  });
 }
 function showInvite(player){
  const box=content.querySelector('[data-farmer-invite]'),family=window.harvestFamilyInvite,offer=box&&family?.offer?.(player);
  if(!offer)return;
  const label=`Invite to ${offer.familyName}`;
  // The family's name as typed (17 Oct 2026).
  box.hidden=false;box.innerHTML=`<button type="button" class="small-button farmer-invite-button" ${offer.reason?'disabled':''}></button>`;setOwnText(box.querySelector('button'),offer.reason||label,[offer.familyName]);
  box.querySelector('button').onclick=async event=>{
   const button=event.currentTarget;button.disabled=true;setOwnText(button,'Inviting…');
   const sent=await family.invite(player.playerId);setOwnText(button,sent?'Invited':label,[offer.familyName]);button.disabled=sent;
  };
 }
 // My farmer (21 Oct 2026, the owner: "Doe alle 3"): on your own profile only, the button that opens your own 3D farmer (the game hands it
 // over: window.harvestMyFarmer, public/game.js; not in the admin view). Your avatar stays this profile's picture.
 function showMyFarmer(id){
  const mine=window.harvestMyFarmer;if(id!==bridge.playerId||!mine)return;
  const slot=content.querySelector('[data-my-farmer]');if(!slot)return;
  slot.innerHTML=`<button type="button" class="secondary-button farmer-open-button">${art('my-farmer')}My farmer</button>`;slot.hidden=false;
  slot.querySelector('button').onclick=()=>void window.harvestMyFarmer?.open();
 }
 // Share my farm (Oct 2026, public/farm-share.js): on your own profile, a picture of your farm with your invite link that opens in place.
 // The game hands it over (window.harvestShareFarm; not in the village). One slot, kept through the refresh every 30 seconds, so a
 // picture being made or shown stays.
 let shareSlot=null;
 function showShare(id){
  const share=window.harvestShareFarm;if(id!==bridge.playerId||!share?.available?.())return;
  const slot=content.querySelector('[data-farmer-share]');if(!slot)return;
  if(!shareSlot){
   shareSlot=document.createElement('div');shareSlot.className='farmer-share';
   shareSlot.innerHTML='<button type="button" class="primary-button farmer-share-button">Share my farm</button><div class="farm-share-box" hidden aria-live="polite"></div>';
   const button=shareSlot.querySelector('.farmer-share-button'),box=shareSlot.querySelector('.farm-share-box');
   button.onclick=()=>void window.harvestShareFarm?.open({source:'profile',box,button});
  }
  slot.replaceWith(shareSlot);
 }
 async function loadProfile(quiet){
  const id=selected,ticket=++profileSequence;if(!id)return;content.setAttribute('aria-busy','true');
  try{
   const data=await bridge.request({operation:'player_profile',playerId:id});
   if(disposed||ticket!==profileSequence||!dialog.open)return;
   const y=dialog.scrollTop;profileCache.set(id,data);paint(id,data);
   profileStatus.textContent='';
   if(quiet)dialog.scrollTop=y;
  }catch(error){
   if(disposed||ticket!==profileSequence||!dialog.open)return;
   // The reason stands right above Try again (the status line sits at the very bottom, under the farm log, 27 Sep 2026).
   if(quiet){profileStatus.textContent='Could not refresh this profile. Showing the last update.';return;}
   console.warn('The farmer profile could not load.',error);
   const why=document.createElement('p');why.className='farmer-empty';why.textContent=error?.message||'This profile could not be loaded.';
   const retry=document.createElement('button');retry.className='small-button';retry.textContent='Try again';retry.onclick=()=>loadProfile(false);
   content.replaceChildren(why,retry);profileStatus.textContent='';
  }finally{if(ticket===profileSequence)content.setAttribute('aria-busy','false');}
 }
 // The farmer's page from a server answer (or the last one, while the newest loads).
 function paint(id,data){
  clockOffset=Number.isFinite(data.serverNow)?data.serverNow-Date.now():0;keepFolds(content,renderPlayerProfile(data.playerProfile,Date.now()+clockOffset,{statPage,self:id===bridge.playerId,village:Boolean(village?.()),harbour:Boolean(harbour?.())}));refreshVipBadges(dialog,Date.now()+clockOffset);
  // The stat pages keep the page you were on when the profile refreshes (every 30 seconds).
  bindStatPages(content,{page:statPage,onPage:page=>{statPage=page;},onBoard:key=>showBoard?.(key)});
  profileUsername=data.playerProfile.username;showInvite(data.playerProfile);showVisit(data.playerProfile);showMyFarmer(id);showShare(id);
  content.querySelector('[data-family-profile]')?.addEventListener('click',event=>window.harvestFamilyProfile?.open(event.currentTarget.dataset.familyProfile));
  chatExtras?.(data.playerProfile,content,{isCurrent:()=>!disposed&&selected===id&&dialog.open});
 }
 async function searchPlayers(ticket,query){
  if(disposed||ticket!==searchSequence)return;
  results.setAttribute('aria-busy','true');status.textContent='Looking around the valley…';
  try{
   const data=await bridge.request({operation:'player_search',query});
   if(disposed||ticket!==searchSequence)return;
   clockOffset=Number.isFinite(data.serverNow)?data.serverNow-Date.now():clockOffset;results.innerHTML=renderPlayerSearch(data.players,Date.now()+clockOffset);
   status.textContent=data.players.length?`${data.players.length} farmer${data.players.length===1?'':'s'} found.${data.hasMore?' More matches available — keep typing to narrow your search.':''}`:'No farmers found. Try another name.';
  }catch(error){if(!disposed&&ticket===searchSequence){results.replaceChildren();status.textContent=error.message;}}
  finally{if(ticket===searchSequence)results.setAttribute('aria-busy','false');}
 }
 function changed(){
  clearTimeout(timer);const ticket=++searchSequence,query=input.value.trim();clear.hidden=!input.value;results.replaceChildren();results.setAttribute('aria-busy','false');
  if(query.length<2){status.textContent='Enter at least 2 characters to search all farmers.';return;}
  status.textContent='Searching…';timer=setTimeout(()=>searchPlayers(ticket,query),300);
 }
 input.addEventListener('input',changed);clear.onclick=()=>{input.value='';changed();input.focus();};
 results.onclick=event=>{const button=event.target.closest('[data-player-id]');if(button&&results.contains(button))open(button.dataset.playerId);};
 const vipTimer=setInterval(()=>{if(!disposed&&!document.hidden)refreshVipBadges(document,Date.now()+clockOffset);},1000);
 const refresh=setInterval(()=>{
  if(disposed||document.hidden)return;
  if(dialog.open)loadProfile(true);
  else if(board.open&&input.value.trim().length>=2&&results.children.length&&document.activeElement!==input&&!results.contains(document.activeElement))searchPlayers(++searchSequence,input.value.trim());
 },30000);
 window.addEventListener('pagehide',()=>{disposed=true;++searchSequence;++profileSequence;clearTimeout(timer);clearInterval(refresh);clearInterval(vipTimer);},{once:true});
 return {open,get isOpen(){return dialog.open;},setChatExtras(fn){chatExtras=fn;}};
}
