import {handleEvents} from './event-service.js';
import {handleTournament} from './tournament-service.js';
import {handleSocial} from './social-service.js';
import {welcomeSummary} from './welcome-service.js';
import {savePlayerAvatar} from './avatar-service.js';
import {saveLook} from './look-service.js';
import {handlePlayerDirectory,handleFarmVisit} from './player-profile-service.js';
import {handleFamily,handleFamilyProfile,familyRejoinRead,handleFamilyShare,handleFamilyCards} from './family-service.js';
import {handleAdminGrant,handleAdminEmail,handleAdminInvite,isSuperadmin,isAdminAccount,isStaff} from './admin-service.js';
import {emblemImage,storeEmblem,settleEmblemFiles,familyOf,handleEmblemReport,handleEmblemAdmin} from './emblem-upload.js';
import {portalOf} from './portal.js';
import {handleAdminOnline,handleAdminRecentPlayers,handleAdminRetention,handleAdminInvites,handleAdminPlayers,handleAdminPlayer,handleAdminPurchases,handleAdminSources,recordSeen} from './admin-analytics-service.js';
import {handleAdminReload,readReloadAfter} from './reload-service.js';
import {readXpWeekend} from './xp-weekend-service.js';
import {handleInvite,linkInvite,qualifyInvite,qualifiedFriends} from './invite-service.js';
import {linkPartner,partnerWelcomeNotice} from './partner-service.js';
import {handleDeleteAccount} from './account-delete-service.js';
import {handleAppleToken} from './apple-sign-in-service.js';
import {recordSource} from './source-service.js';
import {recordLoadStall} from './load-stall-service.js';
import {handlePlayerLog,writeLog,snapshot,farmLog,familyLog,loadLog,accountLog,adminGrantLog,inviteClosedLog,noteLog,tallyDay,binPaidRows} from './player-log.js';
import {createClient} from 'npm:@supabase/supabase-js@2.116.0';
import {randomPlayerName,firstFreeName} from './account-form.js';
import {FAMILY_EMBLEM_UPLOAD_COST,customEmblemPath,NO_EVENT_ACTIONS,setXpWeekend,grantEmailBonus,EMAIL_BONUS,familyUnlocked,createFarm,applyFarmAction,normalizeFarm,levelOf,xpForLevel,grantLevelRewards,grantChapterRewards,inviteeReward,inviterRewards,receiveDonations,offerComeback,createShowcaseFarm,SHOWCASE_LEVEL} from './farm-state.js';
// 11 Oct 2026: a browser keeps the answer to its preflight (OPTIONS) for up to 2 hours (Max-Age; Chrome's own cap, Safari keeps it
// shorter), instead of Chrome's 5 seconds: about 50,800 OPTIONS calls a day were over a third of all the calls, and every tap after a pause paid
// two round trips. Allow-Headers must name every header the browser sends (supabase-js: authorization, apikey, content-type,
// x-client-info), or a kept preflight fails for those 2 hours; tests/cors-max-age.test.mjs checks it against the installed supabase-js.
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Max-Age':'7200','Cache-Control':'no-store'};
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json'}});
// Latin letters with their accents too, as written (NFC) (29 Nov 2026, a Czech farmer could not save a name with ř); no other
// scripts, so no name can look like another farmer's in Cyrillic or Greek letters. src/supabase.js validUsername is the same.
const nameValid=(value:unknown)=>typeof value==='string'&&/^[\p{Script=Latin}0-9][\p{Script=Latin}\p{M}0-9 _-]{2,19}$/u.test(value.normalize('NFC').trim());
// Farmer names are unique, whatever the capitals (supabase/unique-farmer-names.sql). A new farm whose chosen name was taken in the
// meantime gets the first free "Name 2", "Name 3"… so it always opens.
const nameFree=async(admin:any,name:string)=>{const {data,error}=await admin.rpc('username_available',{p_name:name});if(error)throw error;return data===true;};
const freeName=(admin:any,name:string)=>firstFreeName(name,(candidate:string)=>nameFree(admin,candidate));
// Work that may finish after the reply (the log, where the farm was opened): the game never waits for it.
const later=(work:Promise<unknown>)=>(globalThis as unknown as {EdgeRuntime?:{waitUntil?:(p:Promise<unknown>)=>void}}).EdgeRuntime?.waitUntil?.(work);
// Asks the database now (a supabase-js query only goes out when it is awaited) and never rejects: a failure comes back as {error}.
const ask=(query:PromiseLike<any>)=>Promise.resolve().then(()=>query).catch((error:unknown)=>({data:null,error}));
// The operations that open the player's own farm: their profile and farm row are read beside the account check (26 Oct 2026).
const FARM_OPERATIONS=new Set(['load','action','family','family_profile','invite']);
const PROFILE_FIELDS='player_id,username,currency,level,avatar_id,events_finished,look';
// One request in 20 logs how long each step took, in ms from the start: an action its account, profile, farm, apply, commit and reply
// (26 Oct 2026), a load its account, profile, farm and the extras read beside it (the staff's gifts, invited friends, email check).
const TIMING_SHARE=0.05;
const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
// The team's Sign in with Apple key (16 Oct 2026, apple-sign-in-service.js), set by the owner as secrets: without it no Apple token is
// kept or revoked, and nothing else changes.
const appleKey=()=>({keyId:Deno.env.get('APPLE_KEY_ID')??'',privateKey:Deno.env.get('APPLE_PRIVATE_KEY')??''});
// Changing the email asks for the password (event-service.js sendEmailChange): a separate sign-in with the public key, whose session
// is ended straight away. The farmer's own session is not touched. Too many sign-ins from here is said as such, not as a wrong password.
async function passwordOk(email:string,password:string){
 const key=Deno.env.get('SUPABASE_ANON_KEY')??'';if(!key)throw Error('Changing your email is not available right now.');
 const check=createClient(Deno.env.get('SUPABASE_URL')!,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await check.auth.signInWithPassword({email,password});
 if(error?.status===429)throw Error('Too many attempts. Please wait a few minutes and try again.');
 if(error||!data?.session)return false;
 await check.auth.signOut({scope:'local'}).catch(()=>{});
 return true;
}
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 if(req.method!=='POST')return reply({error:'Use POST.'},405);
 try{
  const token=req.headers.get('Authorization')?.replace(/^Bearer /,'');
  if(!token)return reply({error:'Please sign in.'},401);
  // 26 Oct 2026 (the owner: "chores take long after the tap"): every answer from the database takes about 70 ms on its way through the
  // API, and a tap asked four in a row before it could start: the account, the session, the profile and the farm. Now the last three go
  // out beside the account check, for the player the token names. Nothing read this way is used before the account is verified and is
  // that same player; otherwise everything is asked again for the verified account, as before.
  const started=Date.now(),timed=Math.random()<TIMING_SHARE,marks:Record<string,number>={},mark=(name:string)=>{if(timed)marks[name]=Date.now()-started;};
  const raw=await req.text();
  // Every request fits in 4 KB, except a family's own emblem (30 Oct 2026): its picture (at most 100 KB, base64) comes along, so that
  // one action may be up to EMBLEM_BODY_MAX (emblem-upload.js keeps the same number, tests/family-emblem-upload.test.mjs). Anything
  // bigger is not even read as JSON.
  const EMBLEM_BODY_MAX=140630;
  let body:any,parsed=false;if(raw.length<=EMBLEM_BODY_MAX){try{body=JSON.parse(raw);parsed=true;}catch{}}
  const bodyMax=parsed&&body?.operation==='action'&&body?.action?.type==='family_emblem_upload'?EMBLEM_BODY_MAX:4096;
  // Past its own limit a request is not read at all (no early reads start for it); the 413 below answers it after the account check.
  if(raw.length>bodyMax){body=undefined;parsed=false;}
  let claims:any={};try{claims=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')))??{};}catch{}
  const named=typeof claims.sub==='string'&&/^[0-9a-f-]{36}$/i.test(claims.sub)?claims.sub:null;
  const early=named&&claims.session_id?{
   session:ask(admin.rpc('harvest_session_active',{p_player:named,p_session:claims.session_id})),
   ...(parsed&&FARM_OPERATIONS.has(body?.operation)?{profile:ask(admin.from('player_stats').select(PROFILE_FIELDS).eq('player_id',named).maybeSingle()),farm:ask(admin.from('player_farms').select('*').eq('player_id',named).maybeSingle())}:{})
  }:null;
  // 20 Nov 2026 (half the sign-ins refused from 19:26 UTC): the account check that never reached the sign-in service (no answer, status 0)
  // was answered 401, and the game signed the farmer out. Now it asks twice more, and then says "try again" (503): only the sign-in
  // service's own No (4xx) signs a farmer out.
  const unreached=(e:{name?:string,status?:number})=>e?.name==='AuthRetryableFetchError'||e?.status===0||Number(e?.status)>=500;
  let checked=await admin.auth.getUser(token);
  for(let i=0;i<2&&checked.error&&unreached(checked.error);i++){await new Promise(r=>setTimeout(r,150*(i+1)));checked=await admin.auth.getUser(token);}
  const {data:{user},error:authError}=checked;
  if(authError&&unreached(authError)){console.error('Account check failed',authError.name,authError.status,String(authError.message).slice(0,120));return reply({error:'No connection right now. Try again in a moment.'},503);}
  if(authError||!user||user.is_anonymous)return reply({error:'Please sign in with your account.'},401);
  if(!claims.session_id)return reply({error:'Your session has ended. Please sign in again.'},401);
  const mine=early&&user.id===named?early:null;
  // How this session was signed in (password, oauth, otp…): the admin's powers need Google (admin-service.js isSuperadmin).
  (user as {signInMethods?:string[]}).signInMethods=Array.isArray(claims.amr)?claims.amr.map((a:{method?:string})=>String(a?.method??'')).filter(Boolean):[];
  const active=await (mine?.session??admin.rpc('harvest_session_active',{p_player:user.id,p_session:claims.session_id}));
  if(active.error)throw active.error;
  mark('auth');
  if(!active.data)return reply({error:'Your session has ended. Please sign in again.'},401);
  // A CrazyGames account (Oct 2026, crazygames-auth, portal.js) signs in through CrazyGames, and its address on players.harvesttycoon.com
  // is made up and never read: here its provider is CrazyGames, so every "email sign-up" rule below leaves it out (no confirm-your-email
  // entry, no address change, no "Thanks for confirming" pop-up; a logged-in player gets the email bonus quietly, as with Google, and
  // a guest never, supabase/crazygames.sql).
  if(user.app_metadata?.portal==='crazygames')user.app_metadata={...user.app_metadata,provider:'crazygames'};
  // The same for a Kongregate account (Oct 2026, kongregate-auth): signed in through Kongregate, a made-up address, the bonus quietly.
  if(user.app_metadata?.portal==='kongregate')user.app_metadata={...user.app_metadata,provider:'kongregate'};
  // And for a Discord account (Oct 2026, discord-auth): signed in through Discord, a made-up address, the bonus quietly.
  if(user.app_metadata?.portal==='discord')user.app_metadata={...user.app_metadata,provider:'discord'};
  if(raw.length>bodyMax)return reply({error:'Request is too large.'},413);
  if(!parsed)return reply({error:'Invalid request.'},400);
  if(!['events','admin_events','tournament','admin_tournament','social','load','action','apple_token','rename','avatar','look','delete_account','family','family_profile','family_share','family_cards','player_search','player_profile','farm_visit','admin_grant','admin_invite','admin_online','admin_recent_players','admin_sources','admin_retention','admin_invites','admin_purchases','admin_players','admin_player','admin_email','invite','player_log','admin_reload','family_emblem_report','admin_family_emblems'].includes(body?.operation))return reply({error:'Unknown request.'},400);
  // Reload everyone now (22 Oct 2026, reload-service.js): a farm load's answer says when the admin last pressed it (reloadAfter). Read
  // beside the farm (cached, never fails), so a load waits no longer for it.
  const reloadAt=body.operation==='load'?readReloadAfter(admin):null;
  // The Double XP weekend (27 Oct 2026, xp-weekend-service.js): read beside the farm (cached, never fails), set in farm-state.js before
  // any farm is worked out below, and carried in the answers of a load and an action (xpWeekend) so the game works it out the same way.
  const weekendAt=readXpWeekend(admin);
  if(body.operation==='admin_reload'){const r=await handleAdminReload({admin,body,user});return reply(r.data,r.status);}
  if(body.operation==='events'||body.operation==='admin_events'){const r=await handleEvents({admin,body,user,passwordOk});return reply(r.data,r.status);}
  // The Super Tournament (3 Nov 2026): the farmer's view and prize, and the admin's start, stop and weekly plans.
  if(body.operation==='tournament'||body.operation==='admin_tournament'){const r=await handleTournament({admin,body,user});return reply(r.data,r.status);}
  if(body.operation==='admin_email'){
   const r=await handleAdminEmail({admin,body,user});
   if(r.status===200)later(writeLog(admin,String(body.playerId),accountLog('email_change','The admin changed the email address'),user.id));
   return reply(r.data,r.status);
  }
  if(body.operation==='social'){const r=await handleSocial({admin,body,user});return reply(r.data,r.status);}
  if(body.operation==='player_search'||body.operation==='player_profile'){
   const directory=await handlePlayerDirectory({admin,body,player:user.id});return reply(directory.data,directory.status);
  }
  // Visiting another farmer's farm (24 Oct 2026), to look at only.
  if(body.operation==='farm_visit'){const visit=await handleFarmVisit({admin,body,player:user.id,visitorAdmin:isAdminAccount(user)});return reply(visit.data,visit.status);}
  if(body.operation==='admin_grant'){
   const granted=await handleAdminGrant({admin,body,user});
   if(granted.status===200&&granted.data?.granted)later(writeLog(admin,String(body.playerId),adminGrantLog(granted.data.granted),user.id));
   return reply(granted.data,granted.status);
  }
  // Invite a friend closed or opened for one farmer by the admin (18 Oct 2026); written in their log only when it changed.
  if(body.operation==='admin_invite'){
   const done=await handleAdminInvite({admin,body,user});
   if(done.status===200&&done.data?.changed)later(writeLog(admin,String(body.playerId),inviteClosedLog(done.data.closed),user.id));
   return reply(done.data,done.status);
  }
  // A family's own emblem (30 Oct 2026, emblem-upload.js): reporting one, and the staff's list and removal.
  if(body.operation==='family_emblem_report'){const r=await handleEmblemReport({admin,body,player:user.id});return reply({...r.data,profile:{player_id:user.id}},r.status);}
  if(body.operation==='admin_family_emblems'){if(!(await isStaff(admin,user)))return reply({error:'Not authorized.',profile:{player_id:user.id}},403);const r=await handleEmblemAdmin({admin,body,player:user.id});return reply({...r.data,profile:{player_id:user.id}},r.status);}
  if(body.operation==='player_log'){
   const log=await handlePlayerLog({admin,user,body});return reply(log.data,log.status);
  }
  if(body.operation==='admin_online'){
   const online=await handleAdminOnline({admin,user});return reply(online.data,online.status);
  }
  if(body.operation==='admin_recent_players'){
   const recent=await handleAdminRecentPlayers({admin,user,limit:body.limit});return reply(recent.data,recent.status);
  }
  if(body.operation==='admin_retention'){
   const retention=await handleAdminRetention({admin,user,days:body.days});return reply(retention.data,retention.status);
  }
  if(body.operation==='admin_players'){
   const players=await handleAdminPlayers({admin,user});return reply(players.data,players.status);
  }
  if(body.operation==='admin_player'){
   const player=await handleAdminPlayer({admin,user,playerId:body.playerId});return reply(player.data,player.status);
  }
  if(body.operation==='admin_purchases'){
   const purchases=await handleAdminPurchases({admin,user});return reply(purchases.data,purchases.status);
  }
  if(body.operation==='admin_sources'){
   const sources=await handleAdminSources({admin,user,days:body.days});return reply(sources.data,sources.status);
  }
  if(body.operation==='admin_invites'){
   const invites=await handleAdminInvites({admin,user});return reply(invites.data,invites.status);
  }
  // The Season Pass's looks on the farmer's card (Oct 2026, look-service.js): frame, badge, title, name colour and background.
  if(body.operation==='look'){
   const saved=await saveLook({admin,player:user.id,look:body.look});
   if(saved.status===200)later(writeLog(admin,user.id,accountLog('look','Changed their look')));
   return reply(saved.data,saved.status);
  }
  if(body.operation==='avatar'){
   const saved=await savePlayerAvatar({admin,player:user.id,avatarId:body.avatarId,owner:isSuperadmin(user)});
   if(saved.status===200)later(writeLog(admin,user.id,accountLog('avatar','Picked a new face')));
   return reply(saved.data,saved.status);
  }
  // The reminder question's steps (13 Oct 2026, player-log.js noteLog) ride along with the game's next action or refresh: logged beside it,
  // whatever the request itself does. Never for an admin account (its farm is the showcase).
  if((body.operation==='load'||body.operation==='action')&&Array.isArray(body.notes)&&!isAdminAccount(user)){const noted=noteLog(body.notes);if(noted.length)later(writeLog(admin,user.id,noted));}
  // A load that stalled before (15 Oct 2026, the 12% report, option 5; load-stall-service.js): the note the page left about it rides along
  // with this load and is counted beside it, for every account (an admin account's marked staff), never tied to one. Never holds up or
  // fails the load. A load sent again after a failure (src/connection.js withRetry) brings the same note: its own id counts it once.
  if(body.operation==='load'&&body.loadStall)later(Promise.resolve().then(()=>recordLoadStall({admin,note:body.loadStall,platform:body.platform,agent:req.headers.get('user-agent'),portal:user.app_metadata?.portal,staff:isAdminAccount(user)})).catch(()=>{}));
  // Delete account (3 Oct 2026, account-delete-service.js): the signed-in farmer's own account, with their farmer name typed exactly; never
  // an admin account. Before the farm is read, so nothing here can make a farm or a name again.
  if(body.operation==='delete_account'){
   const removed=await handleDeleteAccount({admin,body,user,oneSignalKey:Deno.env.get('ONESIGNAL_REST_API_KEY')??'',apple:appleKey()});return reply(removed.data,removed.status);
  }
  // Sign in with Apple (16 Oct 2026, apple-sign-in-service.js): Apple's token for this farmer's own Apple sign-in, sent once by the page
  // right after it, kept only to be revoked when the account is deleted. Before the farm is read: it never makes a farm.
  if(body.operation==='apple_token'){
   const kept=await handleAppleToken({admin,body,user,...appleKey()});return reply(kept.data,kept.status);
  }
  const profileResponse=await (mine?.profile??admin.from('player_stats').select(PROFILE_FIELDS).eq('player_id',user.id).maybeSingle());
  if(profileResponse.error)throw profileResponse.error;
  mark('profile');
  let profile=profileResponse.data;
  // A farmer who signed in with Facebook or Google brings no name: they get a friendly one ("Sunny Acres 4821"), as an email
  // sign-up without a name does, and go straight to their farm. Settings invites them to make it their own.
  const chosen=profile?.username??(nameValid(user.user_metadata?.username)?user.user_metadata.username.normalize('NFC').trim():randomPlayerName());
  const username=profile?.username??await freeName(admin,chosen);
  // Where and on what the farm was opened, for the admin dashboard (admin-analytics-service.js): runs beside the load, never holds it up.
  // 13 Oct 2026: and on what (platform: the page's own word, checked against the user agent and the account's portal, admin-analytics-service.js platformOf).
  if(body.operation==='load'){const seen=Promise.resolve().then(()=>recordSeen({admin,player:user.id,headers:req.headers,timeZone:body.timeZone,language:body.language,platform:body.platform,portal:user.app_metadata?.portal})).catch(()=>{});(globalThis as unknown as {EdgeRuntime?:{waitUntil?:(p:Promise<unknown>)=>void}}).EdgeRuntime?.waitUntil?.(seen);}
  // The game language also goes on the account (user_metadata.language), where the Supabase Auth emails read it: the password reset
  // and the sign-up confirmation (supabase/email-templates) are written in it. Only when it changed, beside the load.
  if(body.operation==='load'&&typeof body.language==='string'&&/^[a-z]{2}$/.test(body.language)&&user.user_metadata?.language!==body.language){
   const saved=admin.auth.admin.updateUserById(user.id,{user_metadata:{language:body.language}}).then(()=>{}).catch(()=>{});
   (globalThis as unknown as {EdgeRuntime?:{waitUntil?:(p:Promise<unknown>)=>void}}).EdgeRuntime?.waitUntil?.(saved);
  }
  // Share in chat (20 Oct 2026, family-service.js handleFamilyShare): the family's card in the global chat. It needs no farm: who may,
  // and how often, are the family's and the chat's rules, which the database checks again as it writes the card.
  if(body.operation==='family_share'){const shared=await handleFamilyShare({admin,player:user.id});return reply(shared.data,shared.status);}
  // The family cards in the chat, live (20 Oct 2026, family-service.js handleFamilyCards): what the shared families are now, read only,
  // one request for every card on screen, at most once a minute while the chat is open. No farm needed either.
  if(body.operation==='family_cards'){const cards=await handleFamilyCards({admin,body,player:user.id});return reply(cards.data,cards.status);}
  // Sends each friend an invitation to this farmer's family, as this farmer's own family action; true when one was sent.
  async function inviteFriendsToFamily(friends:{playerId:string,invitedToFamily?:boolean}[]){
   let sent=false;
   for(const friend of friends){
    const found=await admin.from('player_farms').select('*').eq('player_id',user.id).maybeSingle();if(found.error||!found.data)return sent;
    try{
     const done=await handleFamily({admin,body:{operation:'action',action:{type:'family_invite',playerId:friend.playerId},requestId:crypto.randomUUID()},row:found.data,state:normalizeFarm(found.data.state,Date.now()),player:user.id,username});
     friend.invitedToFamily=done?.status===200;sent||=friend.invitedToFamily;
    }catch{friend.invitedToFamily=false;}
   }
   return sent;
  }
  if(body.operation==='rename'){
   if(!nameValid(body.username))return reply({error:'Use 3–20 letters, numbers, spaces, underscores or hyphens.'},400);
   const wanted=body.username.normalize('NFC').trim(),own=profile?.username?.trim().toLowerCase()===wanted.toLowerCase();
   if(!own&&!(await nameFree(admin,wanted)))return reply({error:'That farmer name is taken. Try another one.'},409);
   const renamed=await admin.from('player_stats').update({username:wanted}).eq('player_id',user.id).select('player_id,username,currency,level,avatar_id').single();
   if(renamed.error?.code==='23505')return reply({error:'That farmer name is taken. Try another one.'},409);
   if(renamed.error)throw renamed.error;
   later(writeLog(admin,user.id,accountLog('rename',`Changed the farmer name to ${body.username.trim()}`)));
   return reply({profile:renamed.data});
  }
  if(body.operation==='action'&&(!/^[0-9a-f-]{36}$/i.test(body.requestId??'')||!body.action||typeof body.action!=='object'))return reply({error:'Invalid farm action.'},400);
  // The admin account runs the game; the admin plays on a farmer account of their own (26 Sep 2026). So that nothing is played on
  // it by accident, it takes no farm action at all: no fields, buildings, market, streaks, daily rewards, quests or deliveries.
  // The Admin dashboard, chat, messages and gifts to farmers are other operations and still work.
  if(body.operation==='action'&&isAdminAccount(user))return reply({error:'This is your admin account, so playing is locked here. Play on your own farmer account.',code:'ACTION_REJECTED'},422);
  // The admin view (3 Oct 2026): an admin account opens a showcase farm (farm-state.js createShowcaseFarm: level 999, everything
  // built, upgraded and finished) instead of its real one, and the game shows the staff's own topbar and menu (src/admin-view.js).
  // Only the real farm's family is read, so the flag and the Family window stay theirs; nothing is written: no rewards, gifts,
  // donations or bonuses, no save, and the real farm and player_stats stay as they are (supabase/admin-level.sql sets level 999).
  if(body.operation==='load'&&isAdminAccount(user)){
   const now=Date.now(),own=await admin.from('player_farms').select('family:state->family').eq('player_id',user.id).maybeSingle();
   const family=!own.error&&own.data?.family&&typeof own.data.family==='object'?own.data.family:null;
   return reply({state:createShowcaseFarm(now,{family}),profile:{player_id:user.id,username,currency:0,level:SHOWCASE_LEVEL,avatar_id:profile?.avatar_id??'default'},adminView:true,emailCheck:{needed:false,email:user.email??'',canChange:false},serverNow:now,reloadAfter:await reloadAt});
  }
  // Keep one server-owned roll across optimistic concurrency retries (a lucky double batch; a chore's find is fixed by the farm itself
  // since 26 Oct 2026, farm-state.js choreRoll).
  let serverRoll:number|undefined;
  const random=()=>serverRoll??=(crypto.getRandomValues(new Uint32Array(1))[0]/4294967296);
  const xpWeekend=setXpWeekend(await weekendAt);
  for(let attempt=0;attempt<5;attempt++){
   const found=await (attempt===0&&mine?.farm?mine.farm:admin.from('player_farms').select('*').eq('player_id',user.id).maybeSingle());if(found.error)throw found.error;
   const row=found.data,now=Date.now();mark('farm');
   if(!row){
    const initial=createFarm(now);let partner:{diamonds:number,label:string|null}|null=null;
    // Preserve only progress already stored on the server. Never import browser saves.
    if(profile){initial.coins=profile.currency;initial.xp=xpForLevel(profile.level);initial.xpOffset=0;}
    // A brand-new farm started from an invite link remembers who invited it (invite-service.js). An invite can never be
    // added to a farm that already exists, and a problem with it never stops the farm from opening.
    else{const invite=await linkInvite({admin,player:user.id,code:body.inviteCode??user.user_metadata?.invite,now}).catch((error:{code?:string})=>{console.error('Invite link failed',error?.code);return null;});if(invite)initial.invite=invite;
     // And from a partner's link (partner-service.js): never in the way of the farm either.
     // A partner's welcome diamonds (24 Oct 2026, supabase/partner-signup-bonus.sql) go into the new farm, with a note once it is saved.
     partner=await linkPartner({admin,player:user.id,code:body.partnerCode??user.user_metadata?.ref,now}).catch((error:{code?:string})=>{console.error('Partner link failed',error?.code);return null;});
     if((partner?.diamonds??0)>0&&partner)initial.diamonds=(initial.diamonds??0)+partner.diamonds;
     // And how this new farmer found the game (source-service.js): once, beside the first load, never in the farm's way.
     later(recordSource({admin,player:user.id,source:body.source??user.user_metadata?.source,headers:req.headers,language:body.language,now}).catch((error:{code?:string})=>{console.error('Source record failed',error?.code);}));}
    const created=await admin.rpc('harvest_commit_farm',{p_player:user.id,p_expected:0,p_state:initial,p_receipts:[],p_username:username,p_currency:initial.coins,p_level:levelOf(initial)});
    if(created.error)throw created.error;
    if((partner?.diamonds??0)>0&&partner)later(admin.from('player_notices').insert({player_id:user.id,kind:'gift',body:partnerWelcomeNotice(partner)}).then(()=>{},()=>{}));
    continue;
   }
   // An admin account's Family window and invite card read the showcase farm too (3 Oct 2026), with the real farm's family: its real
   // level may be under the Family's level 10. These are reads (p_write_farm false), so the showcase is never stored; family actions
   // are locked above.
   const binDay=row.state?.shipBin?.day;   // normalizeFarm pays the bin in this same object
   const showcase=isAdminAccount(user)&&['family','family_profile','invite'].includes(body.operation);
   const state=showcase?createShowcaseFarm(now,{family:row.state?.family&&typeof row.state.family==='object'?row.state.family:null}):normalizeFarm(row.state,now);
   // Whether this account can still confirm its email for the bonus: only email sign-ups, until the bonus is paid.
   const emailCheck=(farm:{emailBonus?:number})=>({needed:(user.app_metadata?.provider??'email')==='email'&&!farm.emailBonus,email:user.email??'',canChange:(user.app_metadata?.provider??'email')==='email'});
   // look: what the farmer wears on their card (the Season Pass, look-service.js), so Settings › Profile shows it.
   profile={player_id:user.id,username,currency:state.coins,level:levelOf(state),avatar_id:profile?.avatar_id??'default',look:profile?.look&&typeof profile.look==='object'?profile.look:{}};
   // Every answer names whose farm it is; the game checks that before it trusts the answer (src/main.js).
   if(body.operation==='invite')return reply({...await handleInvite({admin,player:user.id,username,state,now}),profile});
   if(body.operation==='family_profile'){const shown=await handleFamilyProfile({admin,body,state,player:user.id});return reply(shown.data,shown.status);}
   // Uploading a family's own emblem (30 Oct 2026): the picture is checked and stored first, once (a retry of this loop finds the
   // action turned into family_emblem_custom already), then the family action takes the diamonds and makes it the emblem.
   if(body.operation==='action'&&body.action?.type==='family_emblem_upload'){
    if(portalOf(user))return reply({error:'Own emblems are not available here.',code:'ACTION_REJECTED'},422);
    let picture;try{picture=emblemImage(body.action.image);}catch(error){return reply({error:error.message,code:'ACTION_REJECTED'},422);}
    const current=await familyOf(admin,user.id);if(!current)return reply({error:'Join a family first.',code:'ACTION_REJECTED'},422);
    if((state.diamonds??0)<FAMILY_EMBLEM_UPLOAD_COST)return reply({error:`You need ${FAMILY_EMBLEM_UPLOAD_COST} diamonds for your own emblem.`,code:'ACTION_REJECTED'},422);
    let path;try{path=await storeEmblem(admin,current.id,picture);}catch(error){return reply({error:error.message,code:'ACTION_REJECTED'},422);}
    body.action={type:'family_emblem_custom',path};body.uploaded={path,previous:current.emblem};
   }
   // Back to a built-in emblem: the own picture's file goes too, once the change is in.
   if(body.operation==='action'&&body.action?.type==='family_emblem'&&!body.uploaded){const current=await familyOf(admin,user.id);if(customEmblemPath(current?.emblem))body.uploaded={path:null,previous:current.emblem};}
   if(body.operation==='family'||(body.operation==='action'&&String(body.action.type).startsWith('family_'))){
    const familyBefore=snapshot(state),familyResponse=await handleFamily({admin,body,row,state,player:user.id,username});
    if(!familyResponse)continue;
    // The old own emblem's file goes once the new one is in; a refused upload takes its own file back out (emblem-upload.js).
    if(body.uploaded)later(settleEmblemFiles(admin,user.id,body.uploaded as {path:string|null,previous:string}));
    if(familyResponse.status===200&&body.operation==='action'){const after=(familyResponse.data as {state?:unknown})?.state;later(writeLog(admin,user.id,familyLog(body.action,familyBefore,after??null)));}
    return reply(familyResponse.data,familyResponse.status);
   }
   if(body.operation==='load'){
    const welcome=welcomeSummary(state,row.updated_at,now);
    // Join again (17 Oct 2026, the owner): a farmer who left their family for being away too long sees it in Welcome back. Read beside
    // the rest of the load, only when Welcome back shows and Farm Families are open to this farm; never in the load's way.
    const rejoining=welcome&&familyUnlocked(state)?familyRejoinRead(admin,user.id).catch(()=>null):null;
    // The comeback chest (Oct 2026), from the days since the last save (updated_at, set by the database); none on the admin account.
    const comeback=isAdminAccount(user)?null:offerComeback(state,now-(Date.parse(row.updated_at)||now),now);
    const levelReward=grantLevelRewards(state),chapterReward=grantChapterRewards(state);
    // An admin gift waiting on this farm (admin-service.js) is shown once, here, then cleared — the same
    // "picked up on the next load, whether that is right now or after a reconnect" delivery as level/chapter
    // rewards above, so no separate push mechanism is needed for it either.
    let gift=state.pendingGift??null;if(gift)delete state.pendingGift;
    // A gift from the staff (staff_donate in supabase/chat.sql, supabase/staff-gift-audience.sql), sent after this farmer signed up,
    // in the last 7 days, to everyone (no recipients) or with this farmer among its recipients: added once, shown in the same
    // "Donation!" pop-up.
    const since=new Date(Math.max(now-7*86400000,Date.parse(user.created_at??'')||now)).toISOString();
    // The staff's gifts, the invited friends who reached level 10 and the email check go out together (26 Oct 2026: one after another
    // they were three waits on every opening of the game); each answer is used below in the same order as before.
    const donationsRead=Promise.resolve().then(()=>admin.from('staff_donations').select('id,coins,diamonds,message,per_level').gt('created_at',since).or(`recipients.is.null,recipients.cs.{${user.id}}`).order('created_at').limit(40)).then((found:{error?:unknown,data?:unknown[]})=>found.error?[]:found.data??[],()=>[]);
    const friendsRead=qualifiedFriends(admin,user.id).catch(()=>[]);
    const emailRead=state.emailBonus?null:Promise.resolve().then(()=>admin.rpc('harvest_email_checked',{p_player:user.id})).catch(()=>({error:true,data:null}));
    const donated:unknown[]=await donationsRead;
    const donations=receiveDonations(state,donated),fromStaff={coins:donations.reduce((sum,d)=>sum+d.coins,0),diamonds:donations.reduce((sum,d)=>sum+d.diamonds,0)};
    if(donations.length){
     const coins=donations.reduce((sum,d)=>sum+d.coins,0),diamonds=donations.reduce((sum,d)=>sum+d.diamonds,0),message=donations.findLast(d=>d.message)?.message??null;
     gift=gift?{...gift,coins:(gift.coins??0)+coins,diamonds:(gift.diamonds??0)+diamonds,message:gift.message??message}:{coins,xp:0,diamonds,item:null,itemCount:0,message,at:now};
    }
    // Invite a friend: this farm's own reward at level 10 (also when it got there through a family reward), and the
    // rewards for friends it invited who reached level 10 since the last visit.
    const inviteReward=inviteeReward(state,now),friends=inviterRewards(state,await friendsRead);
    // A confirmed email pays EMAIL_BONUS diamonds once (farm-state.js): Google and Facebook at once, an email sign-up after its code.
    // A problem with this check never stops the farm from opening: the bonus simply waits for the next load. Google and Facebook
    // accounts get it quietly; an email sign-up that just typed its code sees it in the gift pop-up.
    let emailBonusPaid=false;
    if(emailRead){
     const checked=await emailRead;
     if(!checked.error&&checked.data===true&&grantEmailBonus(state,now)){
      emailBonusPaid=true;
      if((user.app_metadata?.provider??'email')==='email'){const message='Thanks for confirming your email!';gift=gift?{...gift,diamonds:(gift.diamonds??0)+EMAIL_BONUS,message:gift.message??message}:{coins:0,xp:0,diamonds:EMAIL_BONUS,item:null,itemCount:0,message,at:now};}
     }
    }
    const back=await rejoining;mark('extras');if(timed)try{console.log(JSON.stringify({timing:'load',attempt,...marks}));}catch{}
    if(back?.offer&&welcome)Object.assign(welcome,{family:back.offer});
    // The family flag by the Family Hall goes when the farmer is in no family any more (left for being away, or removed meanwhile).
    if(back&&!back.inFamily&&state.family?.familyId)state.family={familyId:null,unclaimedCount:state.family.unclaimedCount??0};
    const logged=loadLog({away:now-(Date.parse(row.updated_at)||now),gift:donations.length?fromStaff:null,inviteReward,emailBonus:emailBonusPaid,comeback,from:body.opened});
    if(welcome||levelReward.levels.length||chapterReward.chapters.length||gift||inviteReward||friends.length||emailBonusPaid){
     logged.push(...binPaidRows(binDay,state,now));
     const saved=await admin.rpc('harvest_commit_farm',{p_player:user.id,p_expected:row.revision,p_state:state,p_receipts:row.receipts,p_username:username,p_currency:state.coins,p_level:levelOf(state)});
     if(saved.error)throw saved.error;if(!saved.data)continue;
     later(writeLog(admin,user.id,logged));
     if(inviteReward)await qualifyInvite(admin,user.id,now).catch((error:{code?:string})=>console.error('Invite qualify failed',error?.code));
     const invite=inviteReward||friends.length?{reward:inviteReward,friends}:null;
     // A family leader's friend who reached level 10 gets an invitation to that family (the leader's own family action, so
     // every family rule applies: leader, room, no family yet). Then the reply carries the farm as it is after that.
     if(friends.length&&await inviteFriendsToFamily(friends)){
      const latest=await admin.from('player_farms').select('state,revision').eq('player_id',user.id).maybeSingle();
      if(!latest.error&&latest.data){const fresh=normalizeFarm(latest.data.state,now);return reply({state:fresh,profile:{...profile,currency:fresh.coins},levelReward,chapterReward,gift,welcome,invite,emailCheck:emailCheck(fresh),revision:latest.data.revision,serverNow:now,xpWeekend,reloadAfter:await reloadAt});}
     }
     return reply({state,profile:{...profile,currency:state.coins},levelReward,chapterReward,gift,welcome,invite,emailCheck:emailCheck(state),revision:row.revision+1,serverNow:now,xpWeekend,reloadAfter:await reloadAt});
    }
    later(writeLog(admin,user.id,logged));
    return reply({state,profile,emailCheck:emailCheck(state),revision:row.revision,serverNow:now,xpWeekend,reloadAfter:await reloadAt});
   }
   const previous=row.receipts.find((r:{id:string})=>r.id===body.requestId);
   if(previous)return reply({state,profile,result:previous.result,revision:row.revision,serverNow:now,xpWeekend});
   const before=snapshot(state);
   let result;try{result=applyFarmAction(state,body.action,now,random);}catch(error){return reply({error:error.message,code:'ACTION_REJECTED'},422);}
   mark('apply');
   // Invite a friend: the action that brings an invited farm to level 10 pays its reward in the same save.
   const inviteReward=inviteeReward(state,now);if(inviteReward)result.inviteReward=inviteReward;
   // The day's totals (30 Oct 2026, player-log.js tallyDay): kept in the farm with this save; a new day's first action logs the last day's.
   const dayRows=tallyDay(state,before,snapshot(state),now);
   dayRows.push(...binPaidRows(binDay,state,now));
   // The tractor's diamond work counts for no event (NO_EVENT_ACTIONS): saved as no event action, so its stats only move the baselines.
   const receipts=[...row.receipts,{id:body.requestId,result,eventAction:NO_EVENT_ACTIONS.has(body.action.type)?null:body.action.type}].slice(-100);
   const saved=await admin.rpc('harvest_commit_farm',{p_player:user.id,p_expected:row.revision,p_state:state,p_receipts:receipts,p_username:username,p_currency:state.coins,p_level:levelOf(state)});
   if(saved.error)throw saved.error;
   if(saved.data){
    mark('commit');
    if(inviteReward)await qualifyInvite(admin,user.id,now).catch((error:{code?:string})=>console.error('Invite qualify failed',error?.code));
    later(writeLog(admin,user.id,[...dayRows,...farmLog(body.action,before,state,result)]));
    const answer=reply({state,profile:{...profile,currency:state.coins,level:levelOf(state)},result,revision:row.revision+1,serverNow:now,xpWeekend});
    mark('reply');if(timed)try{console.log(JSON.stringify({timing:'action',type:String(body.action.type).slice(0,40),attempt,...marks}));}catch{}
    return answer;
   }
  }
  return reply({error:'Your farm changed in another tab. Please try again.'},409);
 }catch(error){console.error('Farm request failed',error?.code||error?.name||'',String(error?.message??'').slice(0,200));return reply({error:'Your farm could not be reached. Please try again.',code:'SERVER_UNAVAILABLE'},503);}
});
