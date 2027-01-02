function imageToDataURL(file){return new Promise((resolve,reject)=>{if(!file.type.startsWith('image/')&&!/\.(jpe?g|png|webp|avif)$/i.test(file.name||''))return reject(new Error('Sélectionne une image.'));const reader=new FileReader();reader.onerror=()=>reject(new Error('Lecture de la photo impossible.'));reader.onload=()=>{const img=new Image();img.onerror=()=>reject(new Error('Format image non reconnu.'));img.onload=()=>{try{const scale=Math.min(1,600/Math.max(img.width,img.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);resolve(canvas.toDataURL('image/jpeg',.84))}catch(e){reject(e)}};img.src=reader.result};reader.readAsDataURL(file)})}
let recipes = [], plan = [], shopping = [], stock = [], stockProducts = [], pendingImport = [];
let currentWeekStart = mondayISO(new Date()), viewedPlanItemId = null;
let selectionContext = null, viewedRecipeId = null, previousView = 'recipes', shoppingGroupMode = 'store';
const viewScrollPositions={library:0,home:0,recipes:0,planner:0,shopping:0,recipeView:0,restaurants:0,restaurantView:0,producers:0,producerView:0,herbs:0,herbView:0,produce:0,produceView:0,stock:0,ingredientCatalog:0};
const days = ["Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi","Dimanche"];
const slots = ["Matin","Midi","Soir"]; // identifiant historique conservé
const slotLabel = slot => slot==='Matin'?'Brunch':slot;
function oppositeMeal(slot){return slot==='Matin'?'Midi':slot==='Midi'?'Matin':null}
function canAddMeal(date,slot){const other=oppositeMeal(slot);if(other&&mealItems(date,other).length){alert('Retire ou déplace d’abord le repas '+slotLabel(other)+' déjà prévu.');return false}return true}

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const norm = s => String(s || '').replace(/[’‘`´ʼ]/g,"'").normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/œ/g,'oe').replace(/æ/g,'ae').toLowerCase().trim();
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const recipeStore='hg-recipes-v271', planStore='hg-plan-v271', shoppingStore='hg-shopping-v271', slotStore='hg-day-slots-v271', stockStore='hg-stock-v1', stockProductStore='hg-stock-products-v1', stockLocationStore='hg-stock-locations-v1';
const shoppingAssignmentStore='hg-shopping-assignments-v251';
const APP_VERSION='3.1.48';
const mealTransferStore='hg-meal-transfers-v272', weekStore='hg-current-week-v272';
const weekSlotStore='hg-week-slots-v28', aisleOrderStore='hg-aisle-order-v28';
const mealNoteStore='hg-meal-notes-v294', shoppingStoreMemory='hg-shopping-stores-v294', leftoverAckStore='hg-leftover-notice-acks-v2977';
const BACKUP_META_KEY='hg-backup-meta-v26';
const EMERGENCY_BACKUP_KEY='hg-emergency-before-import-v26';
const CHANGE_COUNTER_KEY='hg-changes-since-backup-v26';
const LAST_DEVICE_ACTION_KEY='hg-last-device-action-v2952';
const HG_DB_NAME='HerbierGourmandData', HG_DB_STORE='kv';
const HG_LOCAL_KEYS=new Set([weekStore,'hg-planning-period-v1',BACKUP_META_KEY,CHANGE_COUNTER_KEY,LAST_DEVICE_ACTION_KEY,'hg-github-config-v27','hg-herb-benefits-migrated-v1','hg-produce-benefits-migrated-v1']);
const hgCache=new Map();let hgDb=null,hgWriteQueue=Promise.resolve();
const hgLocal=window.localStorage;
function hgIsLocalKey(key){return HG_LOCAL_KEYS.has(String(key||''))}
function hgOpenDb(){return new Promise((resolve,reject)=>{const req=indexedDB.open(HG_DB_NAME,1);req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains(HG_DB_STORE))db.createObjectStore(HG_DB_STORE)};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
function hgIdbGetAll(db){return new Promise((resolve,reject)=>{const tx=db.transaction(HG_DB_STORE,'readonly'),store=tx.objectStore(HG_DB_STORE),req=store.openCursor(),out=[];req.onsuccess=()=>{const c=req.result;if(c){out.push([c.key,c.value]);c.continue()}else resolve(out)};req.onerror=()=>reject(req.error)})}
function hgIdbPut(key,value){if(!hgDb)return Promise.reject(new Error('IndexedDB Herbier non initialisé'));return new Promise((resolve,reject)=>{const tx=hgDb.transaction(HG_DB_STORE,'readwrite');tx.objectStore(HG_DB_STORE).put(String(value),String(key));tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('Écriture IndexedDB annulée'))})}
function hgIdbDelete(key){if(!hgDb)return Promise.reject(new Error('IndexedDB Herbier non initialisé'));return new Promise((resolve,reject)=>{const tx=hgDb.transaction(HG_DB_STORE,'readwrite');tx.objectStore(HG_DB_STORE).delete(String(key));tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error)})}
function hgQueue(job){
  // An earlier failure must not permanently poison subsequent writes.
  const attempt=hgWriteQueue.catch(()=>{}).then(job);
  hgWriteQueue=attempt.catch(err=>{console.error('Stockage IndexedDB Herbier',err);hgStorageError=err;});
  return attempt;
}
let hgStorageError=null;

function hgGet(key){key=String(key);return hgIsLocalKey(key)?hgLocal.getItem(key):(hgCache.has(key)?hgCache.get(key):null)}
function hgSet(key,value){key=String(key);value=String(value);if(hgIsLocalKey(key)){hgLocal.setItem(key,value);return Promise.resolve()}hgCache.set(key,value);return hgQueue(()=>hgIdbPut(key,value))}
function hgRemove(key){key=String(key);if(hgIsLocalKey(key)){hgLocal.removeItem(key);return Promise.resolve()}hgCache.delete(key);return hgQueue(()=>hgIdbDelete(key))}
async function hgFlush(){await hgWriteQueue}
function hgAllEntries(){const out=new Map(hgCache);for(let i=0;i<hgLocal.length;i++){const k=hgLocal.key(i);if(k?.startsWith('hg-'))out.set(k,hgLocal.getItem(k))}return [...out.entries()]}
async function hgStorageInit(){
  if(!('indexedDB' in window))throw new Error('IndexedDB indisponible : Herbier refuse de placer la base complète dans localStorage.');
  hgDb=await hgOpenDb();for(const [k,v] of await hgIdbGetAll(hgDb))hgCache.set(String(k),String(v));
  const migrate=[];for(let i=0;i<hgLocal.length;i++){const k=hgLocal.key(i);if(k?.startsWith('hg-')&&!hgIsLocalKey(k)){const v=hgLocal.getItem(k);if(v!==null)migrate.push([k,v])}}
  for(const [k,v] of migrate){await hgIdbPut(k,v);hgCache.set(k,v);hgLocal.removeItem(k)}
}
const uid=()=>globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;

function setStartupStatus(message){const el=$('#startupStatus');if(el)el.textContent=message}
function finishStartup(){const overlay=$('#startupOverlay');if(!overlay)return;overlay.setAttribute('aria-busy','false');overlay.classList.add('ready')}
function failStartup(error){console.error(error);const overlay=$('#startupOverlay');if(!overlay)return alert('Impossible de démarrer Herbier Gourmand.');overlay.setAttribute('aria-busy','false');overlay.classList.add('error');setStartupStatus('Le chargement des données n’a pas pu se terminer. Rien n’a été modifié.');const retry=$('#startupRetry');if(retry)retry.onclick=()=>location.reload()}

function isoDate(d){return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
function mondayISO(value){const d=new Date(value);d.setHours(12,0,0,0);const day=(d.getDay()+6)%7;d.setDate(d.getDate()-day);return isoDate(d)}
function addDaysISO(iso,n){const d=new Date(`${iso}T12:00:00`);d.setDate(d.getDate()+n);return isoDate(d)}
function dateLabel(iso){return new Intl.DateTimeFormat('fr-CH',{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(`${iso}T12:00:00`))}
function weekLabel(start){const end=addDaysISO(start,6);return `${new Intl.DateTimeFormat('fr-CH',{day:'2-digit',month:'2-digit'}).format(new Date(`${start}T12:00:00`))} – ${new Intl.DateTimeFormat('fr-CH',{day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(`${end}T12:00:00`))}`}
function mealKey(date,slot){return `${date}|${slot}`}
function sameMeal(a,b){return a.date===b.date&&a.slot===b.slot}
function mealItems(date,slot){return plan.filter(x=>x.date===date&&x.slot===slot)}
function mealPeople(date,slot){const value=Number(mealItems(date,slot)[0]?.people);return value>=1&&value<=10?value:''}
function setMealPeople(date,slot,value){const n=Number(value),p=n>=1&&n<=10?n:null;mealItems(date,slot).forEach(x=>x.people=p);if(p)reduceMealTransfer(date,slot,true,true);savePlanData();renderPlan();}
function savePlanData(){hgSet(planStore,JSON.stringify({version:4,weekStart:currentWeekStart,time:$('#planTime')?.value||'',items:plan.map(x=>({uid:x.uid||uid(),date:x.date,slot:x.slot,id:x.recipe.id,people:(Number(x.people)>=1&&Number(x.people)<=10?Number(x.people):null),role:x.role||'',notes:x.notes||'',preparePreviousDay:Boolean(x.preparePreviousDay),isLeftover:Boolean(x.isLeftover),leftoverSourceDate:x.leftoverSourceDate||'',leftoverPortions:Number(x.leftoverPortions)||0,leftoverIdea:x.leftoverIdea||'',complementRecipeIds:Array.isArray(x.complementRecipeIds)?x.complementRecipeIds:[]}))}));markDirty();if(activeViewId()==='planner')markSessionDirty('planner');}
function mealTransfers(){try{return JSON.parse(hgGet(mealTransferStore)||'{}')}catch{return{}}}
function saveMealTransfers(x){hgSet(mealTransferStore,JSON.stringify(x));markDirty()}
async function init(){
  setStartupStatus('Préparation du stockage IndexedDB…');
  await hgStorageInit();
  setStartupStatus('Préparation de l’application…');
  currentWeekStart=mondayISO(new Date());
  hgSet(weekStore,currentWeekStart);
  setStartupStatus('Chargement de vos données partagées…');
  await autoLoadSharedBackup();
  // Initialiser les encyclopédies seulement après chargement IndexedDB et sauvegarde partagée.
  window.dispatchEvent(new Event('hg:storage-ready'));
  migrateLegacyWeekSlots();
  renderDaySlotChoices();
  if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js?v=31048', {updateViaCache:'none'});
  setStartupStatus('Chargement de vos recettes…');
  const stored=JSON.parse(hgGet(recipeStore)||'null');
  if(stored) recipes=stored; else recipes=await fetch(`recipes.json?_=${Date.now()}`,{cache:'no-store'}).then(r=>r.json());
  const correctedSpecial=recipes.some(r=>hgDefaultRecipeSpecial(r.special)!==r.special);
  recipes=recipes.map(normalizeRecipe);
  if(!READONLY && hgMigrateSeasoning())saveRecipes();
  // Corriger les unités structurées [nom, quantité, unité] sans toucher aux noms,
  // aux quantités, ni aux identifiants du Catalogue. Sauvegarder une seule fois.
  let correctedUnits=0;
  for(const recipe of recipes){
    for(const ingredient of (recipe.ingredients||[])){
      if(!Array.isArray(ingredient)||typeof ingredient[2]!=='string')continue;
      const unit=ingredient[2];
      const updated=unit.replace(/\btbsp\b/gi,'c. à soupe').replace(/\btsp\b/gi,'c. à café');
      if(updated!==unit){ingredient[2]=updated;correctedUnits++}
    }
  }
  if(correctedUnits||correctedSpecial)saveRecipes();
  // Phase C : compléter uniquement les valeurs Effort/Difficulté non définies.
  // Exécution unique sur les données existantes, conservant toutes les autres propriétés.
  if(stored){
    let corrections=0;
    for(const r of recipes){
      if(!String(r.effort||'').trim() || /^non[ -]?d[eé]fini$/i.test(String(r.effort).trim())){r.effort='moyen';corrections++}
      if(!String(r.difficulty||'').trim() || /^non[ -]?d[eé]finie$/i.test(String(r.difficulty).trim())){r.difficulty='moyenne';corrections++}
    }
    if(corrections)saveRecipes();
  }
  fillCategories(); renderRecipes();
  setStartupStatus('Chargement du planning et des courses…');
  loadSaved();
  setStartupStatus('Chargement des sorties et producteurs…');
  await initRestaurants(); await initProducers();
  setStartupStatus('Chargement du Grand Herbier…');
  await initHerbs(); await initProduce(); await harmoniseValidatedStock(); repairWampelRename3010(); initStock();
  // Recharger les Courses après la réparation du stockage persistant.
  shopping=(JSON.parse(hgGet(shoppingStore)||'[]')||[]).map(normalizeShoppingItem); renderShopping();
  applyReadonlyMode(); checkForUpdate();
  finishStartup();
}
function saveRecipes(){hgSet(recipeStore,JSON.stringify(recipes));registerProtectedChange();markDirty();}
function activeViewId(){return document.querySelector('.view.active')?.id||'home'}
function rememberScroll(view=activeViewId()){viewScrollPositions[view]=scrollY}
function restoreScroll(view){requestAnimationFrame(()=>scrollTo(0,viewScrollPositions[view]||0))}
function restoreScrollStable(view,y){const target=Math.max(0,Number(y)||0);viewScrollPositions[view]=target;requestAnimationFrame(()=>requestAnimationFrame(()=>scrollTo(0,target)));setTimeout(()=>scrollTo(0,target),120)}
function keepScroll(action,view=activeViewId()){const y=scrollY;action();requestAnimationFrame(()=>scrollTo(0,y));viewScrollPositions[view]=y}
function switchView(id,{top=false}={}){const from=activeViewId();if(from!==id)rememberScroll(from);$$('.view').forEach(v=>v.classList.toggle('active',v.id===id));$$('nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===id));if(top)viewScrollPositions[id]=0;restoreScroll(id);updateWakeLock(id);if(id==='more'&&from!==id)window.hgPhotoPendingRefresh?.();}
// v3.0.59 — Retour Samsung : gérer le retour dans la page, sans fermer l’application.
(function hgInstallAndroidBack(){
  if(!window.history||!window.history.pushState)return;
  const guard={hgInternalBackGuard:true};
  try{history.replaceState({...((history.state&&typeof history.state==='object')?history.state:{}),hgInternalBackBase:true},'');history.pushState(guard,'');}catch(err){console.warn('Historique interne indisponible',err);return;}
  window.addEventListener('popstate',()=>{
    try{history.pushState(guard,'');}catch(err){console.warn(err);}
    const modal=[...document.querySelectorAll('dialog[open]')].at(-1);
    if(modal){
      if(modal.id==='recipeDialog'){hgCloseRecipeEditor();return;}
      const cancel=new Event('cancel',{cancelable:true});
      if(modal.dispatchEvent(cancel))modal.close();
      return;
    }
    const view=activeViewId();
    if(view==='home')return;
    if(view==='recipeView'){hgReturnFromRecipe();return;}
    if(view==='shopping'&&shoppingReturnContext){returnFromShoppingContext();return;}
    if(['hgEncyclopedia','herbs','produce','ingredientCatalog'].includes(view)){switchView('library');return;}
    const detailParents={producerView:'producers',restaurantView:'restaurants',herbView:'herbs',produceView:'produce'};
    switchView(detailParents[view]||'home');
  });
})();
let plannerSessionDirty=false,shoppingSessionDirty=false,leaveGuardTarget=null,shoppingReturnContext=null;
function markSessionDirty(view=activeViewId()){if(view==='planner')plannerSessionDirty=true;if(view==='shopping')shoppingSessionDirty=true}
function resetSessionDirty(view){if(view==='planner')plannerSessionDirty=false;if(view==='shopping')shoppingSessionDirty=false}
function sessionNeedsBackup(view){return Boolean(dirty&&((view==='planner'&&plannerSessionDirty)||(view==='shopping'&&shoppingSessionDirty)))}
function showLeaveGuard(target){
  const from=activeViewId();
  leaveGuardTarget=target;
  const label=from==='planner'?'Planning':'Courses';
  $('#leaveGuardMessage').textContent=`Des modifications ont été faites dans ${label}. Elles sont déjà enregistrées sur cet appareil, mais pas encore dans une sauvegarde .hgbak.`;
  $('#leaveGuardDialog').showModal();
}
function captureShoppingReturnContext(from=activeViewId(),extra={}){
  if(from==='shopping')return;
  shoppingReturnContext={view:from,scrollY:scrollY,...extra};
  if(from==='planner'){
    shoppingReturnContext.weekStart=currentWeekStart;
    hgSet(weekStore,currentWeekStart);
  }
  updateShoppingReturnButton();
}
function updateShoppingReturnButton(){
  const b=$('#returnToPlannerFromShopping');if(!b)return;
  b.classList.remove('hidden');
  b.textContent='← Retour';
  const source=shoppingReturnContext?.view;
  const labels={planner:'Planning',recipes:'Recettes',recipeView:'Recette',restaurants:'Sorties',restaurantView:'Sortie',producers:'Producteurs',producerView:'Producteur',herbs:'Herbes & Épices',herbView:'Plante / épice',produce:'Végétaux & Dérivés',produceView:'Fruit / légume',library:'Bibliothèque',home:'Accueil'};
  b.title=source?`Retour à ${labels[source]||source}`:'Retour';
}
function returnFromShoppingContext(){
  const ctx=shoppingReturnContext?{...shoppingReturnContext}:null;
  shoppingReturnContext=null;updateShoppingReturnButton();
  selectionContext=null;updateSelectionBar();resetSessionDirty('shopping');
  if(!ctx){switchView('home');return}
  if(ctx.view==='planner'){
    currentWeekStart=ctx.weekStart||currentWeekStart;
    hgSet(weekStore,currentWeekStart);
    renderDaySlotChoices();renderPlan();
    viewScrollPositions.planner=Number(ctx.scrollY)||0;
    switchView('planner');
    restoreScrollStable('planner',ctx.scrollY);
    return;
  }
  viewScrollPositions[ctx.view]=Number(ctx.scrollY)||0;
  switchView(ctx.view);
  restoreScrollStable(ctx.view,ctx.scrollY);
}
function requestShoppingReturn(){
  /* Navigation interne : aucune sauvegarde .hgbak n'est requise. */
  returnFromShoppingContext();
}
function requestMainView(id){
  const from=activeViewId();
  if(from===id){openMainView(id);return}
  if(id==='shopping'&&from!=='shopping'){
    captureShoppingReturnContext(from);
    selectionContext=null;updateSelectionBar();renderShopping();switchView('shopping');resetSessionDirty('shopping');return;
  }
  if(from==='shopping')shoppingReturnContext=null;
  updateShoppingReturnButton();
  selectionContext=null;updateSelectionBar();openMainView(id);
}
function finishGuardedLeave(saveDone=false){
  const from=activeViewId();resetSessionDirty(from);const target=leaveGuardTarget;leaveGuardTarget=null;$('#leaveGuardDialog').close();
  if(target==='__plannerReturn'){returnFromShoppingContext();return}
  if(target){if(from==='shopping'&&target!=='planner'){shoppingReturnContext=null;updateShoppingReturnButton()}selectionContext=null;updateSelectionBar();openMainView(target)}
}
let wakeLock=null;
async function updateWakeLock(view=activeViewId()){
  const shouldStayAwake=['shopping','recipeView'].includes(view)&&document.visibilityState==='visible';
  try{
    if(shouldStayAwake&&!wakeLock&&'wakeLock' in navigator){wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener('release',()=>{wakeLock=null})}
    else if(!shouldStayAwake&&wakeLock){await wakeLock.release();wakeLock=null}
  }catch(e){console.warn('Maintien de l’écran indisponible',e)}
}
document.addEventListener('visibilitychange',()=>updateWakeLock());
function openMainView(id){
  if(id==='shopping')renderShopping();
  if(id==='planner'){
    currentWeekStart=mondayISO(new Date());
    hgSet(weekStore,currentWeekStart);
    renderDaySlotChoices();renderPlan();
  }
  switchView(id);
  if(id==='planner'){
    const today=isoDate(new Date());
    requestAnimationFrame(()=>document.querySelector(`[data-plan-date="${today}"]`)?.scrollIntoView({behavior:'smooth',block:'start'}));
  }
  if(id==='planner'||id==='shopping')resetSessionDirty(id)
}
$$('nav button').forEach(b=>b.onclick=()=>requestMainView(b.dataset.view));
$$('[data-go]').forEach(b=>b.onclick=()=>requestMainView(b.dataset.go));
/* Ouverture du Catalogue raccordée directement dans le module Catalogue ci-dessous. */
function slug(s){return (norm(s).replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'')||'recette')+'-'+Date.now().toString(36)+Math.random().toString(36).slice(2,5)}
function hgDefaultRecipeSpecial(v){return v==null||typeof v==='string'&&(!v.trim()||/^non renseigné$/i.test(v.trim()))?'standard':v}
function normalizeRecipe(r){return {salt:!!r.salt,pepper:!!r.pepper,id:String(r.id||r.uid||slug(r.title||r.name||'recette')),title:hgHomeTitle(r.title||r.name||'Recette sans titre',r.encyclopediaPreparation),category:r.category||'Importée',encyclopediaPreparation:r.encyclopediaPreparation||'',encyclopediaDetached:!!r.encyclopediaDetached,catalogId:r.catalogId||'',isEncyclopediaPreparation:!!r.isEncyclopediaPreparation,time:Number(r.time)||0,servings:Number(r.servings)||4,ingredients:Array.isArray(r.ingredients)?r.ingredients:[],ingredientCatalogIds:Array.isArray(r.ingredientCatalogIds)?r.ingredientCatalogIds:[],steps:Array.isArray(r.steps)?r.steps:[],avecViande:!!r.avecViande,type:r.type||(r.avecViande?'viande':''),effort:r.effort||'',difficulty:r.difficulty||'',special:hgDefaultRecipeSpecial(r.special),temperature:r.temperature||'les-deux',season:r.season||'toute-annee',period:['chaude','froide'].includes(r.period)?r.period:'indifferente',tags:Array.isArray(r.tags)?r.tags:[],source:r.source||'',notes:r.notes||'',paprikaUid:r.paprikaUid||r.uid||'',complementRecipeIds:Array.isArray(r.complementRecipeIds)?r.complementRecipeIds.map(String):[],homeReplacements:Array.isArray(r.homeReplacements)?r.homeReplacements:[],complementText:r.complementText||'',leftoverIdeas:r.leftoverIdeas||'',cookedDates:Array.isArray(r.cookedDates)?[...new Set(r.cookedDates.filter(Boolean))]:[],favorite:Boolean(r.favorite),cookingComments:Array.isArray(r.cookingComments)?r.cookingComments.filter(x=>x&&x.text).map(x=>({date:x.date||'',text:String(x.text)})):[],photoId:String(r.photoId||'')};}
// v2.9.8.12.21 — Association manuelle locale, sans analyse globale.
let recipeIngredientLinks=[];
// v3.0.13 — Saisie structurée, exclusivement depuis le Catalogue.
let hgIngredientEditIndex=-1,hgIngredientSelected=null;
// v3.0.97 — les deux derniers séparateurs délimitent quantité et unité ;
// les barres obliques du nom Catalogue restent intactes.
function hgSplitRecipeIngredient(line){
 const raw=String(line||'').trim();
 // Les noms du Catalogue sont des textes libres, y compris les signes /.
 const matches=shoppingCatalogEntries().filter(e=>raw.startsWith(e.name+' / ')).sort((a,b)=>b.name.length-a.name.length);
 for(const item of matches){const tail=raw.slice(item.name.length).replace(/^\s*\/\s*/,'');const m=tail.match(/^(-?(?:\d+(?:[.,]\d+)?|\d+\/\d+))\s*\/\s*([\s\S]*)$/);if(m)return [item.name,m[1],m[2].trim()]}
 const parts=raw.split(/\s+\/\s+/);
 if(parts.length>=3)return [parts.slice(0,-2).join(' / ').trim(),parts.at(-2).trim(),parts.at(-1).trim()];
 const pieces=raw.split('/');if(pieces.length>=3)return [pieces.slice(0,-2).join('/').trim(),pieces.at(-2).trim(),pieces.at(-1).trim()];
 return [raw,'',''];
}
function hgIngredientStructureValid(parts){
 const [name,q,u]=parts;const qty=String(q??'').trim(),unit=String(u??'').trim();
 if(!String(name??'').trim())return false;
 if(qty===''||Number(qty)===0)return !unit;
 return Number.isFinite(Number(qty))&&Number(qty)>0&&!!unit;
}
function hgRecoveredIngredient(row,catalogNameMap){
 if(!Array.isArray(row)||row.length!==3)return row;
 // v3.0.101 : réutiliser la table Catalogue déjà construite pendant le contrôle.
 // Évite de relire et parcourir tout le Catalogue pour chaque ingrédient.
 const raw=row.map(v=>String(v??'')).join(' / ');
 const byName=catalogNameMap||recipeCatalogNameMap().byName;
 const parts=raw.split(' / ');
 // Préférer le nom le plus long présent dans le Catalogue.
 for(let end=parts.length-2;end>=1;end--){
  const candidate=parts.slice(0,end).join(' / ');
  const matches=byName.get(norm(candidate))||[];
  if(matches.length!==1)continue;
  const tail=parts.slice(end).join(' / ');
  const m=tail.match(/^(-?(?:\d+(?:[.,]\d+)?|\d+\/\d+))\s*\/\s*([\s\S]*)$/);
  if(m)return [matches[0].name,Number(m[1].replace(',','.')),m[2].trim()];
 }
 return row;
}
function hgRecipeIngredientLines(){return document.getElementById('recipeIngredients').value.split(/\r?\n/).filter(x=>x.trim())}
function hgIngredientSetLines(lines){document.getElementById('recipeIngredients').value=lines.join('\n');hgIngredientRender()}
// v3.1.2 — déplacer la ligne entière et son association Catalogue ensemble.
function hgMoveIngredient(from,to){
 const lines=hgRecipeIngredientLines();
 if(from===to||from<0||to<0||from>=lines.length||to>=lines.length)return;
 const links=Array.from({length:lines.length},(_,i)=>recipeIngredientLinks[i]||'');
 lines.splice(to,0,lines.splice(from,1)[0]);
 links.splice(to,0,links.splice(from,1)[0]);
 recipeIngredientLinks=links;hgIngredientSetLines(lines);
 const diag=document.getElementById('recipeIngredientDiagnostic');
 if(diag){diag.hidden=true;diag.textContent='';}
}
function hgIngredientGrip(box,row,index){
 const grip=document.createElement('button');grip.type='button';grip.className='hg-ing-grip';grip.textContent='⠿';
 grip.title='Déplacer la ligne (ou flèches haut/bas)';grip.setAttribute('aria-label','Déplacer la ligne '+(index+1));
 grip.addEventListener('keydown',e=>{if(!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const to=index+(e.key==='ArrowUp'?-1:1);hgMoveIngredient(index,to);box.children[to]?.querySelector('.hg-ing-grip')?.focus();});
 grip.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0)return;e.preventDefault();
  const id=e.pointerId;let target=index,marked=null,active=true,frame=0,y=e.clientY;
  const rows=Array.from(box.children);const scroller=box.closest('.hg-recipe-tab-panel');
  grip.setPointerCapture(id);row.classList.add('hg-ing-dragging');
  function mark(){const next=rows.findIndex(r=>y<r.getBoundingClientRect().top+r.getBoundingClientRect().height/2);target=next<0?rows.length-1:Math.max(0,next-(next>index?1:0));marked?.classList.remove('hg-ing-target');marked=rows[target];if(target!==index)marked?.classList.add('hg-ing-target');}
  function tick(){
   if(!active)return;
   if(scroller){
    const bounds=scroller.getBoundingClientRect();
    const top=Math.max(0,bounds.top),bottom=Math.min(innerHeight,bounds.bottom);
    const edge=Math.min(72,Math.max(1,(bottom-top)/3));
    const clamp=n=>Math.max(0,Math.min(1,n));
    const up=clamp((top+edge-y)/edge),down=clamp((y-bottom+edge)/edge);
    if(up||down)scroller.scrollTop+=Math.round(20*(down-up));
   }
   mark();frame=requestAnimationFrame(tick);
  }
  function move(ev){if(ev.pointerId===id){y=ev.clientY;mark();}}
  function finish(ev){if(ev.pointerId!==id||!active)return;active=false;cancelAnimationFrame(frame);row.classList.remove('hg-ing-dragging');marked?.classList.remove('hg-ing-target');grip.removeEventListener('pointermove',move);grip.removeEventListener('pointerup',finish);grip.removeEventListener('pointercancel',finish);grip.removeEventListener('lostpointercapture',finish);if(grip.hasPointerCapture(id))grip.releasePointerCapture(id);if(ev.type==='pointerup'){y=ev.clientY;mark();marked?.classList.remove('hg-ing-target');hgMoveIngredient(index,target);}}
  grip.addEventListener('pointermove',move);grip.addEventListener('pointerup',finish);grip.addEventListener('pointercancel',finish);grip.addEventListener('lostpointercapture',finish);frame=requestAnimationFrame(tick);
 });return grip;
}
function hgIngredientRender(){
 const box=document.getElementById('recipeIngredientRows');if(!box)return;
 box.replaceChildren();const lines=hgRecipeIngredientLines();
 hgHomeBuildIndex();
 lines.forEach((line,index)=>{
  const row=document.createElement('div');row.className='hg-ing-row';const label=document.createElement('span');label.className='hg-ing-name';
  const parts=hgSplitRecipeIngredient(line);const heading=isIntertitleText(parts[0]);
  label.textContent=heading?parts[0]:(parts.length===3?`${parts[0]} — ${parts[1]} ${parts[2]}`:line);
  if(!heading&&(!hgIngredientStructureValid(parts)||(hgInternetEditing&&!recipeIngredientLinks[index])))label.classList.add('hg-ing-warning');
  row.append(hgIngredientGrip(box,row,index));
  row.append(label);
  const edit=document.createElement('button');edit.type='button';edit.textContent='Modifier';edit.onclick=()=>{if(!heading)return hgIngredientOpen(index);const text=prompt('Titre de la section :',parts[0].replace(/:+$/,''));if(text?.trim()){lines[index]=text.trim().replace(/:+$/,'')+':';recipeIngredientLinks[index]='';hgIngredientSetLines(lines)}};row.append(edit);
  const alternatives=heading?[]:hgHomeAlternatives(recipeIngredientLinks[index],parts[0]);if(alternatives.length){const b=document.createElement('button');b.type='button';b.textContent='Fait maison…';b.classList.add('primary');b.onclick=()=>hgHomeReplace(index,alternatives);row.append(b);}
  const del=document.createElement('button');del.type='button';del.textContent='Supprimer';del.onclick=()=>{lines.splice(index,1);recipeIngredientLinks.splice(index,1);hgIngredientSetLines(lines)};row.append(del);box.append(row);
 });
 if(!lines.length){const note=document.createElement('div');note.className='muted';note.textContent='Aucun ingrédient. Utilise « + Ajouter un ingrédient ».';box.append(note)}
}
function hgIngredientOpen(index=-1){
 hgIngredientEditIndex=index;hgIngredientSelected=null;
 const lines=hgRecipeIngredientLines(),line=index>=0?lines[index]:'';
 const parts=hgSplitRecipeIngredient(line);const heading=isIntertitleText(parts[0]);
 const name=heading?parts[0].replace(/:+$/,''):parts[0]||'';
 document.getElementById('recipeIngredientConvertHeading').hidden=index<0;
 document.getElementById('recipeIngredientEditorTitle').textContent=index>=0?'Modifier un ingrédient':'Ajouter un ingrédient';
 document.getElementById('recipeIngredientEditorSave').textContent=index>=0?'Enregistrer la modification':'Ajouter à la recette';
 const search=document.getElementById('recipeIngredientSearch');search.value=name;
 document.getElementById('recipeIngredientQty').value=parts[1]==='?'?'':(parts[1]??'');document.getElementById('recipeIngredientUnit').value=parts[2]||'';
 const matches=shoppingCatalogEntries().filter(e=>norm(e.name)===norm(name));
 if(matches.length===1)hgIngredientSelected=matches[0];
 document.getElementById('recipeIngredientSelected').textContent=hgIngredientSelected?'Sélection : '+hgIngredientSelected.name:'Choisis un article du Catalogue.';
 document.getElementById('recipeIngredientEditor').showModal();hgIngredientSuggestions();search.focus();
}
function hgIngredientSuggestions(){
 const q=document.getElementById('recipeIngredientSearch').value.trim();const box=document.getElementById('recipeIngredientMatches');box.replaceChildren();
 const n=norm(q);const hits=q?shoppingCatalogEntries().filter(e=>norm(e.name).includes(n)).sort((a,b)=>{const rank=x=>norm(x.name)===n?0:norm(x.name).startsWith(n)?1:2;return rank(a)-rank(b)||a.name.localeCompare(b.name,'fr')}).slice(0,15):[];
 hits.forEach(item=>{const b=document.createElement('button');b.type='button';b.textContent=item.name;b.onclick=()=>{hgIngredientSelected=item;document.getElementById('recipeIngredientSearch').value=item.name;document.getElementById('recipeIngredientSelected').textContent='Sélection : '+item.name;box.replaceChildren()};box.append(b)});
 if(!hits.length){const msg=document.createElement('div');msg.className='muted';msg.textContent='Aucun article trouvé dans le Catalogue.';box.append(msg)}
 if(!READONLY){const other=document.createElement('button');other.type='button';other.textContent='autre …';other.onclick=async()=>{other.disabled=true;try{const item=await shoppingCatalogCreate(q);if(!item||!document.getElementById('recipeIngredientEditor').open)return;hgIngredientSelected=item;document.getElementById('recipeIngredientSearch').value=item.name;document.getElementById('recipeIngredientSelected').textContent='Sélection : '+item.name;box.replaceChildren()}finally{other.disabled=false}};box.append(other)}
}
function hgIngredientCommit(){
 const item=hgIngredientSelected;if(!item)return alert('Sélectionne un article proposé dans le Catalogue.');
 const qty=document.getElementById('recipeIngredientQty').value.trim();
 const unit=document.getElementById('recipeIngredientUnit').value.trim();
 if(!hgIngredientStructureValid([item.name,qty,unit]))return alert('Renseigne une quantité positive et une unité, ou laisse les deux champs vides.');
 const lines=hgRecipeIngredientLines();const value=`${item.name} / ${qty} / ${unit}`;
 if(hgIngredientEditIndex>=0){lines[hgIngredientEditIndex]=value;recipeIngredientLinks[hgIngredientEditIndex]=item.id}
 else{lines.push(value);recipeIngredientLinks.push(item.id)}
 document.getElementById('recipeIngredientEditor').close();hgIngredientSetLines(lines);
 const diag=document.getElementById('recipeIngredientDiagnostic');if(diag&&!diag.hidden)recipeIngredientDiagnostic();
}
document.getElementById('recipeIngredientAdd')?.addEventListener('click',()=>hgIngredientOpen());
function hgInsertIngredientHeading(index){const text=prompt('Titre de la section :');if(!text?.trim())return;const lines=hgRecipeIngredientLines();recipeIngredientLinks=Array.from({length:lines.length},(_,i)=>recipeIngredientLinks[i]||'');lines.splice(index,0,text.trim().replace(/:+$/,'')+':');recipeIngredientLinks.splice(index,0,'');hgIngredientSetLines(lines)}
document.getElementById('recipeIngredientHeading')?.addEventListener('click',()=>hgInsertIngredientHeading(hgRecipeIngredientLines().length));
document.getElementById('recipeStepHeading')?.addEventListener('click',()=>{const field=document.getElementById('recipeSteps');const pos=field.selectionStart;const start=field.value.lastIndexOf('\n',pos-1)+1;const text=prompt('Titre de la section :');if(!text?.trim())return;const heading=text.trim().replace(/:+$/,'')+':';const insertion=heading+(field.value.slice(start)?'\n':'');field.setRangeText(insertion,start,start,'end');field.focus()});
document.getElementById('recipeIngredientSearch')?.addEventListener('input',()=>{hgIngredientSelected=null;document.getElementById('recipeIngredientSelected').textContent='Choisis un article du Catalogue.';hgIngredientSuggestions()});
document.getElementById('recipeIngredientEditorSave')?.addEventListener('click',hgIngredientCommit);
document.getElementById('recipeIngredientConvertHeading')?.addEventListener('click',()=>{
 const index=hgIngredientEditIndex,lines=hgRecipeIngredientLines();if(index<0||index>=lines.length)return;
 const name=prompt('Titre de la section :',hgSplitRecipeIngredient(lines[index])[0].replace(/:+$/,''));if(!name?.trim())return;
 lines[index]=name.trim().replace(/:+$/,'')+':';recipeIngredientLinks[index]='';
 document.getElementById('recipeIngredientEditor').close();hgIngredientSetLines(lines);
 const diag=document.getElementById('recipeIngredientDiagnostic');if(diag&&!diag.hidden)recipeIngredientDiagnostic();
});
for(const id of ['recipeIngredientEditorClose','recipeIngredientEditorCancel'])document.getElementById(id)?.addEventListener('click',()=>document.getElementById('recipeIngredientEditor').close());
function recipeIngredientDiagnostic(){
 const target=document.getElementById('recipeIngredientDiagnostic'),field=document.getElementById('recipeIngredients');
 if(!target||!field)return {valid:false};
 const entries=shoppingCatalogEntries(),byName=new Map(),byId=new Map();
 entries.forEach(p=>{const k=norm(p.name||'');if(k){if(!byName.has(k))byName.set(k,[]);byName.get(k).push(p)}if(p.id)byId.set(p.id,p)});
 const lines=field.value.split(/\r?\n/),counts={linked:0,unknown:0,structure:0,heading:0},unknown=[],malformed=[];
 lines.forEach((line,i)=>{
  line=line.trim();if(!line)return;
  const parts=hgSplitRecipeIngredient(line);
  if(isIntertitleText(parts[0])){counts.heading++;recipeIngredientLinks[i]='';return}
  if(!hgIngredientStructureValid(parts)){counts.structure++;malformed.push({index:i,line});return}
  const existing=byId.get(recipeIngredientLinks[i]);
  const matches=byName.get(norm(parts[0]))||[];
  if((existing&&norm(existing.name)===norm(parts[0]))||matches.length===1){counts.linked++;if(!existing||norm(existing.name)!==norm(parts[0]))recipeIngredientLinks[i]=matches[0].id}
  else{counts.unknown++;unknown.push({index:i,name:parts[0],ambiguous:matches.length>1})}
 });
 target.hidden=false;target.replaceChildren();
 const summary=document.createElement('div');summary.textContent=`${counts.linked} correspondance(s) · ${counts.unknown} non associée(s) · ${counts.structure} structure(s) à vérifier · ${counts.heading} intertitre(s).`;target.append(summary);
 if(counts.structure){const warn=document.createElement('div');warn.textContent='Corrige les lignes mal structurées (nom / quantité / unité) :';target.append(warn);malformed.forEach(({index,line})=>{const detail=document.createElement('div');detail.textContent=`Ligne ${index+1} : ${line}`;detail.style.cssText='color:#9b352e;font-weight:600;margin:3px 0';target.append(detail)})}
 unknown.forEach(({index,name,ambiguous})=>{
  const row=document.createElement('div');row.style.cssText='display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:5px 0';
  const label=document.createElement('span');label.textContent=(ambiguous?'Nom ambigu : ':'Non associé : ')+name;label.style.minWidth='170px';row.append(label);
  const picker=document.createElement('div');picker.className='hg-recipe-catalog-picker';
  const input=document.createElement('input');input.type='search';input.placeholder='Taper un nom du Catalogue…';input.autocomplete='off';input.setAttribute('aria-label','Rechercher un produit pour '+name);
  const suggestions=document.createElement('div');suggestions.className='hg-recipe-catalog-suggestions';suggestions.hidden=true;suggestions.setAttribute('role','listbox');
  let selectedId='';
  const normalized=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('fr').replace(/œ/g,'oe').replace(/æ/g,'ae').trim();
  const ordered=entries.slice().sort((a,b)=>String(a.name).localeCompare(String(b.name),'fr'));
  function suggest(){
   selectedId='';
   suggestions.replaceChildren();
   const q=normalized(input.value);
   if(!q){suggestions.hidden=true;return}
   // Exact, début du nom, début d'un mot, puis présence dans un mot (ex. bœuf pour œuf).
   const rank=n=>n===q?0:n.startsWith(q)?1:n.split(/[^a-z0-9]+/).some(word=>word.startsWith(q))?2:3;
   const found=ordered.filter(item=>normalized(item.name).includes(q)).sort((a,b)=>rank(normalized(a.name))-rank(normalized(b.name))||String(a.name).localeCompare(String(b.name),'fr')).slice(0,12);
   for(const item of found){
    const option=document.createElement('button');option.type='button';option.textContent=item.name;option.setAttribute('role','option');
    option.addEventListener('pointerdown',e=>e.preventDefault());
    option.addEventListener('click',()=>{selectedId=String(item.id);input.value=item.name;suggestions.hidden=true;input.focus()});
    suggestions.append(option);
   }
   if(!found.length){const msg=document.createElement('div');msg.className='muted';msg.textContent='Aucun produit correspondant';suggestions.append(msg)}
   suggestions.hidden=false;
  }
  input.addEventListener('input',suggest);
  input.addEventListener('focus',()=>{if(input.value&&!selectedId)suggest()});
  input.addEventListener('blur',()=>setTimeout(()=>{suggestions.hidden=true},180));
  picker.append(input,suggestions);row.append(picker);
  const btn=document.createElement('button');btn.type='button';btn.textContent='Associer';btn.onclick=()=>{
   const item=byId.get(selectedId);if(!item)return alert('Tape un nom et sélectionne un produit dans les suggestions du Catalogue.');
   const current=field.value.split(/\r?\n/);const parts=hgSplitRecipeIngredient(current[index]||'');
   if(!hgIngredientStructureValid(parts))return alert('Structure à corriger avant association.');
   parts[0]=item.name;current[index]=parts.join(' / ');field.value=current.join('\n');recipeIngredientLinks[index]=item.id;
   recipeIngredientDiagnostic();
  };row.append(btn);
  const add=document.createElement('button');add.type='button';add.textContent='Ajouter au Catalogue';
  add.onclick=()=>{
   if(READONLY)return;
   const dialog=document.getElementById('catalogAddDialog');
   if(!dialog||dialog.open)return;
   const callback=item=>{
    if(!item||!field.isConnected)return;
    const current=field.value.split(/\r?\n/),parts=hgSplitRecipeIngredient(current[index]||'');
    if(!hgIngredientStructureValid(parts))return;
    parts[0]=item.name;current[index]=parts.join(' / ');field.value=current.join('\n');
    recipeIngredientLinks[index]=item.id;recipeIngredientDiagnostic();
   };
   window.hgEncyCatalogReturn=callback;
   dialog.addEventListener('close',()=>{if(window.hgEncyCatalogReturn===callback)window.hgEncyCatalogReturn=null},{once:true});
   window.dispatchEvent(new CustomEvent('hg:open-catalog-create',{detail:{name}}));
  };
  row.append(add);target.append(row)
 });
 const note=document.createElement('div');note.style.cssText='font-size:.9em;color:#666;margin-top:5px';note.textContent='Les associations sont conservées lorsque tu enregistres la recette. Aucun ingrédient n’est créé automatiquement.';target.append(note);
 return {valid:counts.unknown===0&&counts.structure===0,counts};
}
function hgRecipeChoiceKey(v){return String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')}
function hgRecipeChoiceValue(v,keys){return keys.find(k=>hgRecipeChoiceKey(k)===hgRecipeChoiceKey(v))??String(v??'')}
function hgRecipeEditChoice(id,value){const el=document.getElementById(id);const v=hgRecipeChoiceValue(value,[...el.options].map(o=>o.value));ensureSelectValue(el,v);el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));}
function hgEffectiveRecipeType(r){return r?.type||(r?.avecViande?'viande':'');}
function recipeTypeLabel(v){const labels={viande:'viande',poisson:'poisson',vegetarien:'végétarien',vegane:'végane'};return labels[hgRecipeChoiceValue(v,Object.keys(labels))]||v||'Type non défini'}
function recipeEffortLabel(v){const labels={faible:'Effort faible',moyen:'Effort moyen',important:'Effort important'};return labels[hgRecipeChoiceValue(v,Object.keys(labels))]||v||'Effort non défini'}
function recipeDifficultyLabel(v){const labels={facile:'facile',moyenne:'moyenne',difficile:'difficile',expert:'expert'};return labels[hgRecipeChoiceValue(v,Object.keys(labels))]||v||'non définie'}
function recipeSpecialLabel(v){const labels={standard:'Standard',veille:'à préparer la veille'};return labels[hgRecipeChoiceValue(v,Object.keys(labels))]||v||'non défini'}
function recipeTemperatureLabel(v){const labels={chaud:'chaud',froid:'froid','les-deux':'les deux'};return labels[hgRecipeChoiceValue(v,Object.keys(labels))]||v||'non définie'}
function recipeSeasonLabel(v){const labels={'printemps':'printemps','ete':'été','automne':'automne','hiver':'hiver','toute-annee':'toute l’année'};return labels[hgRecipeChoiceValue(v,Object.keys(labels))]||v||'toute l’année'}
function recipePeriodLabel(v){const labels={indifferente:'indifférente',chaude:'chaude',froide:'froide'};return labels[hgRecipeChoiceValue(v,Object.keys(labels))]||v||'indifférente'}
function recipeMetaMarkup(r){return `<span><b>Catégorie :</b> ${esc((r.category||'non définie').toLocaleLowerCase('fr-FR'))}</span> <span><b>Type :</b> ${esc(recipeTypeLabel(r.type).replace(/^Type /,''))}</span> <span><b>Effort :</b> ${esc(recipeEffortLabel(r.effort).replace(/^Effort /,''))}</span> <span><b>Difficulté :</b> ${esc(recipeDifficultyLabel(r.difficulty))}</span> <span><b>Température :</b> ${esc(recipeTemperatureLabel(r.temperature))}</span> <span><b>Saison :</b> ${esc(recipeSeasonLabel(r.season))}</span> <span><b>Période :</b> ${esc(recipePeriodLabel(r.period))}</span>`}
function recipeMetaTailMarkup(r,portions=r.servings){return `<span><b>Spécial :</b> ${esc(recipeSpecialLabel(r.special))}</span> <span><b>Portions :</b> ${esc(portions||r.servings||'—')}</span>`}
function isIntertitleText(value){return /:\s*$/.test(String(value||'').trim())}
function ingredientRowsMarkup(rows){return rows.map(x=>isIntertitleText(x.name)?`<li class="recipe-intertitle">${esc(x.name)}</li>`:`<li>${esc(x.text)}</li>`).join('')}
function stepRowsMarkup(steps){let n=0;return steps.map(x=>isIntertitleText(x)?`<li class="recipe-intertitle">${esc(x)}</li>`:`<li value="${++n}">${esc(x)}</li>`).join('')}
function recipeTagValues(){const defaults=['rapide','végétarien','familial','été','hiver','festif'];return [...new Set([...defaults,...recipes.flatMap(r=>Array.isArray(r.tags)?r.tags:[]).map(x=>String(x||'').trim()).filter(Boolean)])].sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}))}
function fillRecipeTagSuggestions(){const dl=$('#tagSuggestions');if(!dl)return;dl.innerHTML=recipeTagValues().map(t=>`<option value="${esc(t)}"></option>`).join('')}
function fillCategories(){const cats=[...new Set(recipes.filter(r=>!r.isEncyclopediaPreparation&&!r.encyclopediaPreparation).map(r=>r.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}));const form=$('#recipeCategory'),current=form?.value||'';if(form){form.innerHTML='<option value="">Choisir…</option>'+cats.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('')+'<option value="__other__">Autre…</option>';if(cats.includes(current))form.value=current;}const filter=$('#category'),filterCurrent=filter?.value||'';if(filter){filter.innerHTML='<option value="">Toutes les catégories</option>'+cats.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');if(cats.includes(filterCurrent))filter.value=filterCurrent;}fillRecipeTagSuggestions();}
let recipeComplementDraft=[];
let recipeListState=null; // v2.9.7.10 — mémorise explicitement les filtres Recettes pendant une modification
function recipeById(id){return recipes.find(r=>r.id===String(id))}
function recipeComplementMarkup(r){const linked=(r.complementRecipeIds||[]).map(recipeById).filter(Boolean);const free=String(r.complementText||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);if(!linked.length&&!free.length)return '';return `<section class="recipe-memory-block"><h3>Choix de compléments</h3>${linked.length?`<div class="link-list">${linked.map(x=>`<button data-complement-recipe="${esc(x.id)}">${esc(x.title)}</button>`).join('')}</div>`:''}${free.length?`<ul>${free.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}</section>`}
function recipeMemoryMarkup(r){const dates=[...(r.cookedDates||[])].sort().reverse();const comments=[...(r.cookingComments||[])].sort((a,b)=>(b.date||'').localeCompare(a.date||''));if(!dates.length&&!r.favorite&&!comments.length)return '';return `<section class="recipe-memory-block"><h3>Mémoire culinaire</h3>${r.favorite?'<p><strong>★ Favori</strong></p>':''}${dates.length?`<p><strong>Cuisiné :</strong> ${dates.map(d=>esc(new Intl.DateTimeFormat('fr-CH',{day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(`${d}T12:00:00`)))).join(' · ')}</p>`:''}${comments.length?`<div class="cooking-comments">${comments.map(c=>`<p><strong>${c.date?esc(new Intl.DateTimeFormat('fr-CH',{day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(`${c.date}T12:00:00`))):'Note'} :</strong> ${esc(c.text)}</p>`).join('')}</div>`:''}</section>`}
function bindRecipeDetailLinks(){$$('[data-complement-recipe]').forEach(b=>b.onclick=()=>showRecipe(b.dataset.complementRecipe,'recipeView'))}
function fillComplementRecipeSelect(currentId=''){const sel=$('#recipeComplementSelect');if(!sel)return;const opts=recipes.filter(r=>r.id!==currentId).sort((a,b)=>a.title.localeCompare(b.title,'fr',{sensitivity:'base'}));sel.innerHTML='<option value="">Choisir une recette…</option>'+opts.map(r=>`<option value="${esc(r.id)}">${esc(r.title)}</option>`).join('')}
function renderComplementDraft(){const box=$('#recipeComplementList');if(!box)return;box.innerHTML=recipeComplementDraft.map(id=>{const r=recipeById(id);return r?`<span class="complement-chip">${esc(r.title)} <button type="button" data-remove-complement="${esc(id)}">×</button></span>`:''}).join('');$$('[data-remove-complement]').forEach(b=>b.onclick=()=>{recipeComplementDraft=recipeComplementDraft.filter(id=>id!==b.dataset.removeComplement);renderComplementDraft()})}
function toggleRecipeCooked(index){const item=plan[index];if(!item)return;const r=recipeById(item.recipe.id);if(!r)return;const dates=new Set(r.cookedDates||[]);if(dates.has(item.date)){if(!confirm(`Retirer la date ${dateLabel(item.date)} de l’historique de « ${r.title} » ?`))return;dates.delete(item.date);r.cookingComments=(r.cookingComments||[]).filter(c=>c.date!==item.date)}else{dates.add(item.date);if(confirm('Recette marquée comme cuisinée. Voulez-vous ajouter un commentaire ?')){const text=prompt('Commentaire sur ce repas :','');if(text?.trim())r.cookingComments=[...(r.cookingComments||[]),{date:item.date,text:text.trim()}]}}r.cookedDates=[...dates].sort();item.recipe=r;saveRecipes();savePlanData();renderPlan()}
function toggleRecipeFavorite(index){const item=plan[index];if(!item)return;const r=recipeById(item.recipe.id);if(!r)return;r.favorite=!r.favorite;item.recipe=r;saveRecipes();savePlanData();renderPlan()}
function parseComplementShoppingLine(line){const parts=hgSplitRecipeIngredient(line);if(parts.length>=2)return {name:parts[0],qty:Number(parseNumber(parts[1]))||1,unit:parts[2]||''};const parsed=parseIngredientLine(line);return {name:parsed[0],qty:Number(parsed[1])||1,unit:parsed[2]||''}}
function sourceRecipeIdsForShopping(x){const ids=new Set((x.originRefs||[]).map(o=>o.recipeId).filter(Boolean));if(!ids.size){(x.origins||[]).forEach(origin=>recipes.forEach(r=>{if(String(origin).includes(`· ${r.title}`))ids.add(r.id)}))}return [...ids].filter(id=>recipeById(id))}
function openShoppingSources(id){const x=shopping.find(i=>i.id===id);if(!x)return;const ids=sourceRecipeIdsForShopping(x);if(!ids.length)return openShopping(id);if(ids.length===1){showRecipe(ids[0],'shopping');return}const list=$('#shoppingSourceList');list.innerHTML=ids.map(rid=>{const r=recipeById(rid);return `<button type="button" data-shopping-source-recipe="${esc(r.id)}">${esc(r.title)}</button>`}).join('');$$('[data-shopping-source-recipe]').forEach(b=>b.onclick=()=>{$('#shoppingSourceDialog').close();showRecipe(b.dataset.shoppingSourceRecipe,'shopping')});$('#shoppingSourceDialog').showModal()}
function recipeCard(r){const choose=selectionContext?`<button class="primary" data-choose="${esc(r.id)}">Choisir pour ${esc(dateLabel(selectionContext.date))} ${esc(slotLabel(selectionContext.slot).toLowerCase())}</button>`:`<button type="button" data-plan-add="${esc(r.id)}">Choisir pour…</button>`;return `<article class="recipe" data-recipe-open="${esc(r.id)}"><div class="recipe-head"><div class="meta recipe-meta-line">${recipeMetaMarkup(r)}</div><h3>${esc(r.title)}</h3><div class="recipe-tag-meta-row"><div class="badges">${(r.tags||[]).slice(0,5).map(t=>`<span>${esc(t)}</span>`).join('')}</div><div class="meta recipe-meta-tail">${recipeMetaTailMarkup(r)}</div></div></div><div class="recipe-actions">${choose}<button data-edit="${esc(r.id)}">Modifier</button><button data-print-recipe="${esc(r.id)}">Imprimer</button></div></article>`;}
let recipeZeroResultAlerted=false,stockRecipeSearchContext=null;
function stockRecipeCriterionTerms(item){
  return [...new Set([item?.name,item?.alias,item?.group].map(v=>norm(v||'')).filter(Boolean))];
}
function stockRecipeIngredientCorpus(r){
  return (r.ingredients||[]).map(row=>norm(Array.isArray(row)?row[0]:row)).filter(Boolean);
}
function stockRecipeCriterionMatches(r,item){
  const terms=stockRecipeCriterionTerms(item),ingredients=stockRecipeIngredientCorpus(r);
  return terms.some(term=>ingredients.some(ing=>ing.includes(term)||term.includes(ing)));
}
function stockRecipeMatches(r){
  const ctx=stockRecipeSearchContext;if(!ctx?.items?.length)return true;
  const hits=ctx.items.map(item=>stockRecipeCriterionMatches(r,item));
  return ctx.mode==='any'?hits.some(Boolean):hits.every(Boolean);
}
function runStockRecipeSearch(mode){
  const selected=stock.filter(x=>x.checked);if(!selected.length)return;
  const ctx={mode:mode==='any'?'any':'all',items:selected.map(x=>({name:x.name,alias:x.alias,group:x.group}))};
  const found=recipes.filter(r=>{const old=stockRecipeSearchContext;stockRecipeSearchContext=ctx;const ok=stockRecipeMatches(r);stockRecipeSearchContext=old;return ok});
  if(!found.length){$('#stockSearchDialog')?.close();alert('Pas de résultat. Réduisez les critères.');return;}
  stockRecipeSearchContext=ctx;
  if($('#search'))$('#search').value='';
  ['#category','#recipeTypeFilter','#recipeTemperatureFilter','#recipeSeasonFilter','#recipePeriodFilter'].forEach(sel=>{if($(sel))$(sel).value=''});
  recipeZeroResultAlerted=false;$('#stockSearchDialog')?.close();switchView('recipes',{top:true});renderRecipes();
}
function recipeSearchTerms(){return String($('#search')?.value||'').split(',').map(norm).filter(Boolean)}
function recipeSearchCorpus(r){return norm([r.title,(r.tags||[]).join(' '),(r.ingredients||[]).flat().join(' '),(r.steps||[]).join(' ')].join(' '))}
function recipeFieldMatches(value,filter){if(!filter)return true;if(filter==='__undefined__')return !String(value||'').trim();const compact=v=>norm(v).replace(/[^a-z0-9]+/g,'');return compact(value)===compact(filter)}
function recipeFiltersActive(){return recipeSearchTerms().length>0||!!($('#category')?.value||'')||!!($('#recipeTypeFilter')?.value||'')||!!($('#recipeTemperatureFilter')?.value||'')||!!($('#recipeSeasonFilter')?.value||'')||!!($('#recipePeriodFilter')?.value||'')}
function plannedRecipeIdsForCurrentWeek(exceptIndex=null){return new Set(plan.filter((item,i)=>i!==exceptIndex&&item.date>=currentWeekStart&&item.date<=addDaysISO(currentWeekStart,6)&&!item.isLeftover).map(item=>item.recipe?.id).filter(Boolean))}
function renderRecipes(){const terms=recipeSearchTerms(),cat=$('#category')?.value||'',type=$('#recipeTypeFilter')?.value||'',temperature=$('#recipeTemperatureFilter')?.value||'',season=$('#recipeSeasonFilter')?.value||'',period=$('#recipePeriodFilter')?.value||'',used=selectionContext?plannedRecipeIdsForCurrentWeek(selectionContext.index):new Set();const found=recipes.filter(r=>{const corpus=recipeSearchCorpus(r);return !r.isEncyclopediaPreparation&&!r.encyclopediaPreparation&&!used.has(r.id)&&(!cat||norm(r.category)===norm(cat))&&recipeFieldMatches(r.type,type)&&recipeFieldMatches(r.temperature,temperature)&&recipeFieldMatches(r.season,season)&&recipeFieldMatches(r.period||'indifferente',period)&&(stockRecipeSearchContext?stockRecipeMatches(r):terms.every(term=>corpus.includes(term)))}).sort((a,b)=>a.title.localeCompare(b.title,'fr',{sensitivity:'base'}));$('#recipeCount').textContent=`${found.length} recette${found.length>1?'s':''}`;$('#recipeList').innerHTML=found.map(recipeCard).join('')||'<p>Aucune recette trouvée.</p>';bindRecipeCards($('#recipeList'));const active=recipeFiltersActive();if(found.length===0&&active&&!recipeZeroResultAlerted){recipeZeroResultAlerted=true;setTimeout(()=>alert('Pas de résultat. Réduisez les critères.'),0)}else if(found.length>0||!active)recipeZeroResultAlerted=false;}
function bindRecipeCards(root=document){root.querySelectorAll('[data-recipe-open]').forEach(card=>card.onclick=e=>{if(e.target.closest('button'))return;showRecipe(card.dataset.recipeOpen,'recipes')});root.querySelectorAll('[data-edit]').forEach(b=>b.onclick=e=>{e.stopPropagation();openRecipe(b.dataset.edit)});root.querySelectorAll('[data-print-recipe]').forEach(b=>b.onclick=e=>{e.stopPropagation();printRecipe(recipes.find(r=>r.id===b.dataset.printRecipe))});root.querySelectorAll('[data-choose]').forEach(b=>b.onclick=e=>{e.stopPropagation();chooseRecipeForPlan(b.dataset.choose);});root.querySelectorAll('[data-plan-add]').forEach(b=>b.onclick=e=>{e.stopPropagation();openRecipePlanAdd(b.dataset.planAdd)});}
let recipeSearchTimer=null;if($('#search'))$('#search').oninput=()=>{stockRecipeSearchContext=null;clearTimeout(recipeSearchTimer);recipeSearchTimer=setTimeout(()=>renderRecipes(),220)};['#category','#recipeTypeFilter','#recipeTemperatureFilter','#recipeSeasonFilter','#recipePeriodFilter'].forEach(sel=>{if($(sel))$(sel).onchange=()=>renderRecipes()});
if($('#clearRecipeFilters'))$('#clearRecipeFilters').onclick=()=>{stockRecipeSearchContext=null;clearTimeout(recipeSearchTimer);$('#search').value='';['#category','#recipeTypeFilter','#recipeTemperatureFilter','#recipeSeasonFilter','#recipePeriodFilter'].forEach(sel=>{if($(sel))$(sel).value=''});recipeZeroResultAlerted=false;renderRecipes();};
$('#surpriseBtn').onclick=()=>{if(!recipes.length)return;const r=recipes[Math.floor(Math.random()*recipes.length)];$('#surpriseCard').innerHTML=recipeCard(r);bindRecipeCards($('#surpriseCard'));};
function updateSelectionBar(){const active=!!selectionContext;$('#recipeReturnBar').classList.toggle('hidden',!active);$('#selectionHint').textContent=active?`Choix pour ${dateLabel(selectionContext.date)} ${slotLabel(selectionContext.slot).toLowerCase()}`:'';renderRecipes();}
$('#returnPlanner').onclick=()=>{selectionContext=null;updateSelectionBar();switchView('planner')};
function startRecipeChoice(index,date=null,slot=null){
  const existing=Number.isInteger(index)&&plan[index];
  if(!existing&&!canAddMeal(date,slot))return;
  selectionContext={index:existing?index:null,date:existing?existing.date:date,slot:existing?existing.slot:slot};
  rememberScroll('planner');updateSelectionBar();switchView('recipes',{top:true});$('#search').focus();
}
let recipePlanAddId=null;
// v3.0.95 — les accompagnements du Planning sont des liens indépendants des fiches originales.
function choosePlanningComplements(recipe,initial,done){
 const available=[...new Set(recipe.complementRecipeIds||[])].map(id=>recipes.find(r=>r.id===id)).filter(r=>r&&r.id!==recipe.id);
 if(!available.length){done([]);return;}
 let dlg=document.getElementById('hgPlanningSidesDialog');
 if(!dlg){dlg=document.createElement('dialog');dlg.id='hgPlanningSidesDialog';dlg.className='hg-sides-picker';document.body.appendChild(dlg)}
 const chosen=new Set(initial||[]);
 dlg.innerHTML=`<div class="dialog-head"><h2>Inclure les accompagnements ?</h2></div><p class="muted">${esc(recipe.title)} · choix multiples</p><div class="hg-sides-results">${available.map(r=>`<label class="hg-side-choice"><input type="checkbox" data-plan-side="${esc(r.id)}" ${chosen.has(r.id)?'checked':''}><span><strong>${esc(r.title)}</strong></span></label>`).join('')}<label class="hg-side-choice"><input type="checkbox" id="hgPlanNoSide" ${chosen.size?'':'checked'}><span><strong>Aucun accompagnement</strong></span></label></div><div class="dialog-actions"><button type="button" id="hgPlanSidesCancel">Annuler</button><button type="button" class="primary" id="hgPlanSidesConfirm">Valider</button></div>`;
 const none=dlg.querySelector('#hgPlanNoSide');
 dlg.querySelectorAll('[data-plan-side]').forEach(c=>c.onchange=()=>{if(c.checked)none.checked=false;else none.checked=!Array.from(dlg.querySelectorAll('[data-plan-side]')).some(x=>x.checked)});
 none.onchange=()=>{if(none.checked)dlg.querySelectorAll('[data-plan-side]').forEach(c=>c.checked=false)};
 dlg.querySelector('#hgPlanSidesCancel').onclick=()=>dlg.close();
 dlg.querySelector('#hgPlanSidesConfirm').onclick=()=>{const ids=[...dlg.querySelectorAll('[data-plan-side]:checked')].map(x=>x.dataset.planSide);dlg.close();done(ids)};
 dlg.showModal();
}
function openRecipePlanAdd(id){
  if(!recipes.some(r=>r.id===id))return;
  recipePlanAddId=id;
  const date=$('#recipePlanAddDate');date.value=isoDate(new Date());
  $('#recipePlanAddSlot').value='Midi';
  $('#recipePlanAddDialog').showModal();
}
function closeRecipePlanAdd(){recipePlanAddId=null;$('#recipePlanAddDialog').close()}
if($('#closeRecipePlanAdd'))$('#closeRecipePlanAdd').onclick=closeRecipePlanAdd;
if($('#cancelRecipePlanAdd'))$('#cancelRecipePlanAdd').onclick=closeRecipePlanAdd;
if($('#recipePlanAddForm'))$('#recipePlanAddForm').onsubmit=e=>{
  e.preventDefault();
  const r=recipes.find(x=>x.id===recipePlanAddId),date=$('#recipePlanAddDate').value,slot=$('#recipePlanAddSlot').value;
  if(!r||!date||!slots.includes(slot)||!canAddMeal(date,slot))return;
  if(plan.some(x=>x.recipe?.id===r.id&&x.date===date))return alert('Cette recette figure déjà au Planning pour cette date.');
  closeRecipePlanAdd();
  choosePlanningComplements(r,[],ids=>{plan.push({uid:uid(),date,slot,recipe:r,people:mealPeople(date,slot)||null,role:'',preparePreviousDay:r.special==='veille',complementRecipeIds:ids});savePlanData();renderPlan();alert('Recette ajoutée au Planning.');});
};
function chooseRecipeForPlan(id){if(!selectionContext)return;const ctx={...selectionContext};const used=plannedRecipeIdsForCurrentWeek(ctx.index);if(used.has(id))return alert('Cette recette est déjà prévue cette semaine. Choisis-en une autre.');const r=recipes.find(x=>x.id===id);if(!r)return;choosePlanningComplements(r,[],ids=>{if(Number.isInteger(ctx.index)&&plan[ctx.index]){plan[ctx.index].recipe=r;plan[ctx.index].preparePreviousDay=r.special==='veille';plan[ctx.index].complementRecipeIds=ids;reduceMealTransfer(ctx.date,ctx.slot,true)}else plan.push({uid:uid(),date:ctx.date,slot:ctx.slot,recipe:r,people:mealPeople(ctx.date,ctx.slot)||null,role:'',preparePreviousDay:r.special==='veille',complementRecipeIds:ids});selectionContext=null;savePlanData();renderPlan();updateSelectionBar();switchView('planner');});}
function recipeSourceMarkup(source){if(!source)return '';try{const url=new URL(source);const host=url.hostname.replace(/^www\./,'');return `<p class="recipe-source muted">Source : <a href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">${esc(host)}</a></p>`;}catch{return `<p class="recipe-source muted">Source : ${esc(source)}</p>`;}}
// v3.0.48 — mêmes quatre onglets pour la consultation et l'édition.
let hgRecipeActiveTab='general';
// v3.0.95 : conserver la fiche parente lors d'une navigation entre recettes.
const hgRecipeReturnStack=[];
function hgCurrentPlannedRecipe(){return plan.find(m=>m.uid===viewedPlanItemId&&m.recipe?.id===viewedRecipeId)||null;}
function hgSetPlannedSides(m,ids){if(!m||!plan.includes(m))return; m.complementRecipeIds=[...new Set(ids)].filter(id=>id!==m.recipe.id&&recipes.some(r=>r.id===id));savePlanData();reduceMealTransfer(m.date,m.slot,true,true);renderPlan();invalidateShopping("Accompagnements modifiés : retransfère le repas dans les courses pour ajouter les nouveaux ingrédients.");}
function hgReturnFromRecipe(){
 const parent=hgRecipeReturnStack.pop();
 if(parent){
  viewedRecipeId=parent.id;
  viewedPlanItemId=parent.planUid||null;
  const recipe=recipes.find(r=>r.id===parent.id);
  if(recipe){
   const m=hgCurrentPlannedRecipe();
   if(m){showPlanRecipe(plan.indexOf(m),{rememberPlannerScroll:false});}else document.getElementById('recipeViewContent').innerHTML=hgRecipeViewMarkup(recipe);
   hgRecipeActiveTab=parent.tab;
   hgBindRecipeViewTabs();
   restoreScrollStable('recipeView',parent.scroll);
   return;
  }
 }
 viewedPlanItemId=null;
 const target=previousView&&previousView!=='recipeView'?previousView:'recipes';
 switchView(target);
 restoreScrollStable(target,viewScrollPositions[target]);
}

const hgRecipeTabs=[['general','Généralités'],['ingredients','Ingrédients'],['preparation','Préparation'],['sides','Accompagn.']];
function hgRecipeViewTab(name){
 if(!hgRecipeTabs.some(t=>t[0]===name))name='general';hgRecipeActiveTab=name;
 const root=document.getElementById('recipeViewContent');if(!root)return;
 root.querySelectorAll('[data-recipe-view-tab]').forEach(b=>{const active=b.dataset.recipeViewTab===name;b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1});
 root.querySelectorAll('[data-recipe-view-panel]').forEach(el=>el.hidden=el.dataset.recipeViewPanel!==name);
 if(name==='sides')window.hgRenderViewedSides?.();
}
function hgRecipeViewMarkup(r,{portions=r.servings,rows=null,planned=false,planText='',notes=''}={}){
 const ingredients=rows||scaledIngredientRows(r,portions);
 const general=`<section class="hg-recipe-view-general"><div class="meta recipe-meta-line">${recipeMetaMarkup(r)}</div><div class="recipe-tag-meta-row"><div class="badges">${(r.tags||[]).map(t=>`<span>${esc(t)}</span>`).join('')}</div><div class="meta recipe-meta-tail">${recipeMetaTailMarkup(r,portions)}</div></div>${recipeSourceMarkup(r.source)}${planned?'<p class="notice subtle">Cette adaptation appartient uniquement à ce repas. La recette originale reste inchangée.</p>':''}</section>`;
 return `<div class="recipe-title hg-recipe-view-heading"><div class="hg-recipe-heading-main"><div class="hg-recipe-heading-text"><h2>${esc(r.title)}</h2><div class="hg-recipe-heading-summary">${esc(r.category||'Recette')} · ${esc(String(portions||r.servings||4))} portions${r.type?` · ${esc(r.type)}`:''}${r.difficulty?` · ${esc(r.difficulty)}`:''}${(r.tags||[]).length?` · ${esc(r.tags[0])}`:''}</div>${planText?`<div class="muted">${planText}</div>`:''}</div></div><div class="hg-recipe-heading-actions"><button type="button" id="backFromRecipe">← Retour</button><button type="button" id="editViewedRecipe">Modifier</button><button type="button" id="printViewedRecipe" class="primary">Imprimer</button>${!READONLY&&(r.encyclopediaPreparation||r.isEncyclopediaPreparation||(!r.encyclopediaDetached&&norm(r.category)==='sauce'))?'<button type="button" id="dissociateViewedRecipe" class="danger-soft">Dissocier</button>':''}</div></div><nav class="hg-recipe-tabs hg-recipe-view-tabs" role="tablist" aria-label="Rubriques de la recette">${hgRecipeTabs.map(([key,label])=>`<button type="button" role="tab" data-recipe-view-tab="${key}" aria-selected="false">${label}</button>`).join('')}</nav><div class="hg-recipe-view-panels"><div data-recipe-view-panel="general">${general}${recipeMemoryMarkup(r)}</div><div data-recipe-view-panel="ingredients" hidden><section><h3>Ingrédients</h3><ul>${ingredientRowsMarkup(ingredients)}${hgSeasoningMarkup(r)}</ul></section></div><div data-recipe-view-panel="preparation" hidden><section><h3>Préparation</h3><ol>${stepRowsMarkup(r.steps)}</ol>${notes?`<h3>Notes du repas</h3><p>${esc(notes).replace(/\n/g,'<br>')}</p>`:''}${r.notes?`<h3>Notes</h3><p>${esc(r.notes).replace(/\n/g,'<br>')}</p>`:''}</section></div><div data-recipe-view-panel="sides" hidden>${recipeComplementMarkup(r)||'<p class="muted">Aucun accompagnement associé.</p>'}</div></div>`;
}
function hgDissociateRecipe(){
 if(READONLY)return;
 const r=recipes.find(x=>x.id===viewedRecipeId);if(!r)return;
 if(!confirm(`Dissocier « ${r.title} » de sa bibliothèque ?\nLa recette et ses associations seront conservées.`))return;
 if(r.encyclopediaPreparation==='baking')r.title=r.title.replace(/,\s*fait maison$/i,'');r.encyclopediaPreparation='';r.isEncyclopediaPreparation=false;r.encyclopediaDetached=true;
 plan.forEach(item=>{if(item.recipe?.id===r.id)item.recipe=r});
 saveRecipes();savePlanData();fillCategories();renderRecipes();renderPlan();
 window.dispatchEvent(new CustomEvent('hg:recipe-saved',{detail:{encyclopediaPreparation:''}}));
 hgRecipeReturnStack.length=0;previousView='recipes';switchView('recipes',{top:true});
}
function hgBindRecipeViewTabs(){document.getElementById('dissociateViewedRecipe')?.addEventListener('click',hgDissociateRecipe);document.getElementById('backFromRecipe')?.addEventListener('click',hgReturnFromRecipe);document.getElementById('editViewedRecipe')?.addEventListener('click',()=>openRecipe(viewedRecipeId));document.getElementById('printViewedRecipe')?.addEventListener('click',()=>{const m=hgCurrentPlannedRecipe();printRecipe(m?{...m.recipe,complementRecipeIds:m.complementRecipeIds||[]}:recipes.find(r=>r.id===viewedRecipeId),m?.people)});document.querySelectorAll('#recipeViewContent [data-recipe-view-tab]').forEach(b=>b.addEventListener('click',()=>hgRecipeViewTab(b.dataset.recipeViewTab)));hgRecipeViewTab(hgRecipeActiveTab);bindRecipeDetailLinks()}
function showRecipe(id,from=''){const r=recipes.find(x=>x.id===id);if(!r)return;const origin=activeViewId();if(origin==='recipeView'&&viewedRecipeId&&viewedRecipeId!==id){hgRecipeReturnStack.push({id:viewedRecipeId,tab:hgRecipeActiveTab,scroll:scrollY,planUid:viewedPlanItemId});}else if(origin!=='recipeView'){hgRecipeReturnStack.length=0;if(from&&from!=='recipeView'){rememberScroll(from);previousView=from}else previousView=origin;}viewedPlanItemId=null;viewedRecipeId=id;hgRecipeActiveTab='general';$('#recipeViewContent').innerHTML=hgRecipeViewMarkup(r);switchView('recipeView',{top:true});hgBindRecipeViewTabs();}


function captureRecipeListState(){
  if(activeViewId()!=='recipes')return;
  recipeListState={
    search:$('#search')?.value||'',
    category:$('#category')?.value||'',
    type:$('#recipeTypeFilter')?.value||'',
    temperature:$('#recipeTemperatureFilter')?.value||'',
    season:$('#recipeSeasonFilter')?.value||'',
    period:$('#recipePeriodFilter')?.value||'',
    scroll:viewScrollPositions.recipes||scrollY||0
  };
}
function restoreRecipeListState(){
  if(!recipeListState)return;
  if($('#search'))$('#search').value=recipeListState.search;
  if($('#category'))$('#category').value=recipeListState.category;
  if($('#recipeTypeFilter'))$('#recipeTypeFilter').value=recipeListState.type||'';
  if($('#recipeTemperatureFilter'))$('#recipeTemperatureFilter').value=recipeListState.temperature||'';
  if($('#recipeSeasonFilter'))$('#recipeSeasonFilter').value=recipeListState.season||'';
  if($('#recipePeriodFilter'))$('#recipePeriodFilter').value=recipeListState.period||'';
  viewScrollPositions.recipes=recipeListState.scroll||0;
}
function ensureSelectValue(select,value){if(!select||!value)return;if(!Array.from(select.options).some(o=>o.value===value)){const o=document.createElement('option');o.value=value;o.textContent=value;select.appendChild(o)}select.value=value}
// v3.0.47 : onglets de la fiche Recettes, sans recréer les éditeurs existants.
function hgRecipeSelectTab(name){
 const dialog=document.getElementById('recipeDialog');if(!dialog)return;
 dialog.querySelectorAll('[data-recipe-tab]').forEach(button=>{const active=button.dataset.recipeTab===name;button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1});
 for(const key of ['General','Ingredients','Preparation','Sides']){const panel=document.getElementById('hgRecipePanel'+key);if(panel)panel.hidden=key.toLowerCase()!==name}
 const panel=document.getElementById('hgRecipePanel'+name.charAt(0).toUpperCase()+name.slice(1));if(panel)panel.scrollTop=0;hgRecipeActiveTab=name;
}
document.querySelectorAll('#recipeDialog [data-recipe-tab]').forEach(button=>button.addEventListener('click',()=>hgRecipeSelectTab(button.dataset.recipeTab)));document.getElementById('recipeTitle')?.addEventListener('input',e=>{const label=document.getElementById('hgRecipeEditName');if(label)label.textContent=e.target.value||'Nouvelle recette'});
let hgRecipeCreationEncyclopedia="";
let hgRecipeOriginView="";
function hgCloseRecipeEditor(){hgInternetEditing=null;hgInternetEditorMode();document.getElementById("recipeDialog")?.close();if(hgRecipeOriginView&&activeViewId()!==hgRecipeOriginView){switchView(hgRecipeOriginView)}hgRecipeCreationEncyclopedia="";hgRecipeOriginView="";if(activeViewId()==='more')window.hgRenderPending?.();}
function openEncyclopediaPreparation(kind){
  // The encyclopedia of origin is part of the creation context, not a UI default.
  const source=String(kind||'').trim();
  if(!source)return;
  openRecipe(null,source);
  // A later synchronous editor initialization must not erase the source.
  const field=document.getElementById('recipeEncyclopedia');
  if(field){ensureSelectValue(field,source);field.value=source;field.dispatchEvent(new Event('change',{bubbles:true}));}
}
function openRecipe(id,creationEncyclopedia=""){hgInternetEditing=hgInternetDrafts().find(x=>x.id===id)||null;hgInternetEditorMode();if(!id&&document.getElementById("recipeDialog")?.open&&hgRecipeCreationEncyclopedia){ensureSelectValue(document.getElementById("recipeEncyclopedia"),hgRecipeCreationEncyclopedia);return;}hgRecipeOriginView=activeViewId();hgRecipeCreationEncyclopedia=creationEncyclopedia||"";if(id)captureRecipeListState();const r=hgInternetEditing||recipes.find(x=>x.id===id);$("#recipeSalt").checked=!!r?.salt;$("#recipePepper").checked=!!r?.pepper;hgHomeDraft=structuredClone(r?.homeReplacements||[]);hgHomeSideDraft=[...(r?.complementRecipeIds||[])];document.getElementById('hgHomePrepManage').hidden=!(r?.encyclopediaPreparation==='baking'||creationEncyclopedia==='baking');$('#recipeDialogTitle').textContent=r?'Modifier\nla recette':(creationEncyclopedia?'Nouvelle\npréparation':'Nouvelle\nrecette');const editName=document.getElementById('hgRecipeEditName');if(editName)editName.textContent=r?.title||'Nouvelle recette';const editPhoto=document.getElementById('hgRecipeEditPhoto');if(editPhoto){editPhoto.innerHTML=r?.photoId?`<img data-photo-id="${esc(r.photoId)}" alt="Photo de la recette">`:'';if(r?.photoId&&window.hgMediaHydrate)window.hgMediaHydrate(editPhoto);}$('#recipeId').value=hgInternetEditing?'':r?.id||'';$('#recipeTitle').value=r?.title||'';fillCategories();ensureSelectValue($('#recipeCategory'),r?.category||(creationEncyclopedia?(creationEncyclopedia==='condiments'?'Sauce':'Préparation'):''));$('#recipeCategory').value=r?.category||(creationEncyclopedia?(creationEncyclopedia==='condiments'?'Sauce':'Préparation'):'');fillRecipeTagSuggestions();$('#recipeTags').value=(r?.tags||[]).join(', ');const linkedEncyclopedia=creationEncyclopedia||r?.encyclopediaPreparation||(r&&!r.encyclopediaDetached&&norm(r.category)==='sauce'?'condiments':'');ensureSelectValue($('#recipeEncyclopedia'),linkedEncyclopedia);$('#recipeEncyclopedia').value=linkedEncyclopedia;$('#recipeEncyclopedia').dispatchEvent(new Event('change',{bubbles:true}));$('#recipeCategory').dispatchEvent(new Event('change',{bubbles:true}));const recipeTypeValue=hgEffectiveRecipeType(r);hgRecipeEditChoice('recipeType',recipeTypeValue);hgRecipeEditChoice('recipeEffort',r?.effort||'');hgRecipeEditChoice('recipeDifficulty',r?.difficulty||'');hgRecipeEditChoice('recipeSpecial',r?.special||'standard');hgRecipeEditChoice('recipeServings',r?.servings||4);hgRecipeEditChoice('recipeTemperature',r?.temperature||'chaud');hgRecipeEditChoice('recipeSeason',r?.season||'toute-annee');hgRecipeEditChoice('recipePeriod',r?.period||'indifferente');const recipeMaps=recipeCatalogNameMap();$('#recipeIngredients').value=(r?.ingredients||[]).map((i,index)=>isIntertitleText(i[0])?String(i[0]).trim():[officialRecipeIngredientName(r,index,hgRecoveredIngredient(i)[0],recipeMaps),...hgRecoveredIngredient(i).slice(1)].join(' / ')).join('\n');recipeIngredientLinks=(r?.ingredientCatalogIds||[]).slice();(r?.ingredients||[]).forEach((i,index)=>{if(recipeIngredientLinks[index])return;const found=recipeMaps.byName.get(norm(i[0]||''))||[];if(found.length===1)recipeIngredientLinks[index]=found[0].id});$('#recipeSteps').value=(r?.steps||[]).join('\n');$('#deleteRecipe').classList.toggle('hidden',!r||!!hgInternetEditing);$('#duplicateRecipe').classList.toggle('hidden',!r||!!hgInternetEditing);if(hgInternetEditing){$('#recipeDialogTitle').textContent='Import Internet — à vérifier';if(r.rawLines){const maps=recipeCatalogNameMap();const links=(r.ingredientCatalogIds||[]).slice();const lines=r.rawLines.map((line,i)=>{const parts=hgSplitRecipeIngredient(line);if(parts[1]!=='?'||parts[2]||links[i]||!(r.originalIngredients||[]).includes(parts[0]))return line;const row=hgInternetIngredient(parts[0],maps);const hits=maps.byName.get(norm(row[0]))||[];if(row[1]!=='?'&&hits.length===1)links[i]=hits[0].id;return row.join(' / ')});$('#recipeIngredients').value=lines.join('\n');recipeIngredientLinks=links;}}const diag=$('#recipeIngredientDiagnostic');if(diag){diag.hidden=true;diag.textContent=''}hgRecipeSelectTab(r&&viewedRecipeId===id?hgRecipeActiveTab:'general');$('#recipeDialog').showModal();if(creationEncyclopedia){const el=$('#recipeEncyclopedia');ensureSelectValue(el,creationEncyclopedia);el.value=creationEncyclopedia;el.dispatchEvent(new Event('change',{bubbles:true}));queueMicrotask(()=>{if(document.getElementById('recipeDialog')?.open&&hgRecipeCreationEncyclopedia===creationEncyclopedia&&el.value!==creationEncyclopedia){ensureSelectValue(el,creationEncyclopedia);el.dispatchEvent(new Event('change',{bubbles:true}));}});}hgIngredientRender();}
$('#newRecipe').onclick=()=>openRecipe();$('#closeRecipe').onclick=hgCloseRecipeEditor;
document.getElementById('recipeDialog')?.addEventListener('cancel',e=>{e.preventDefault();hgCloseRecipeEditor()});

// v2.9.8.11 — import/export direct Excel .xlsx avec filtres intégrés
const RECIPE_TABLE_COLUMNS=[
  ['ID','id'],['Titre','title'],['Catégorie','category'],['Saison','season'],['Période','period'],['Type','type'],
  ['Effort','effort'],['Difficulté','difficulty'],['Spécial','special'],['Température','temperature'],
  ['Portions','servings'],['Tags','tags']
];
const RECIPE_TABLE_ALLOWED={
  category:null,
  season:new Set(['toute-annee','printemps','ete','automne','hiver']),
  period:new Set(['indifferente','chaude','froide']),
  type:new Set(['','viande','poisson','vegetarien','vegane']),
  effort:new Set(['','faible','moyen','important']),
  difficulty:new Set(['','facile','moyenne','difficile','expert']),
  special:new Set(['','standard','veille']),
  temperature:new Set(['chaud','froid','les-deux']),
  servings:null,
  tags:null
};
const XLSX_CDN='https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
let xlsxLoader=null;
function ensureXlsxLib(){
  if(globalThis.XLSX)return Promise.resolve(globalThis.XLSX);
  if(xlsxLoader)return xlsxLoader;
  xlsxLoader=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=XLSX_CDN;
    script.async=true;
    script.onload=()=>globalThis.XLSX?resolve(globalThis.XLSX):reject(new Error('Le module Excel n’a pas pu être initialisé.'));
    script.onerror=()=>reject(new Error('Le module Excel n’a pas pu être chargé. Vérifie la connexion Internet puis réessaie.'));
    document.head.appendChild(script);
  }).catch(err=>{xlsxLoader=null;throw err});
  return xlsxLoader;
}
function recipeTableValue(r,key){if(key==='tags')return (r.tags||[]).join(', ');if(key==='season')return r.season||'toute-annee';return r[key]??''}
const RECIPE_TABLE_DISPLAY={
  season:{'toute-annee':"Toute l'année",printemps:'Printemps',ete:'Été',automne:'Automne',hiver:'Hiver'},
  period:{indifferente:'Indifférente',chaude:'Chaude',froide:'Froide'},
  type:{'':'',viande:'viande',poisson:'poisson',vegetarien:'végétarien',vegane:'végane'},
  effort:{'':'',faible:'faible',moyen:'moyen',important:'important'},
  difficulty:{'':'',facile:'facile',moyenne:'moyenne',difficile:'difficile',expert:'expert'},
  special:{'':'',standard:'Standard',veille:'à préparer la veille'},
  temperature:{chaud:'chaud',froid:'froid','les-deux':'les deux'}
};
function recipeTableDisplayValue(r,key){const value=recipeTableValue(r,key);return RECIPE_TABLE_DISPLAY[key]?.[value]??value}
async function exportRecipeTable(){
  const st=$('#recipeTableStatus');
  try{
    if(st){st.textContent='Préparation du classeur Excel…';st.classList.remove('hidden')}
    const XLSX=await ensureXlsxLib();
    const sorted=recipes.slice().sort((a,b)=>a.title.localeCompare(b.title,'fr',{sensitivity:'base'}));
    const rows=[RECIPE_TABLE_COLUMNS.map(([label])=>label),...sorted.map(r=>RECIPE_TABLE_COLUMNS.map(([,key])=>recipeTableDisplayValue(r,key)))];
    const ws=XLSX.utils.aoa_to_sheet(rows);
    ws['!autofilter']={ref:`A1:${XLSX.utils.encode_col(RECIPE_TABLE_COLUMNS.length-1)}${Math.max(1,rows.length)}`};
    ws['!cols']=[{wch:26},{wch:42},{wch:28},{wch:18},{wch:18},{wch:16},{wch:14},{wch:16},{wch:24},{wch:18},{wch:10},{wch:32}];
    const wb=XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb,ws,'Recettes');
    wb.Props={Title:'Herbier Gourmand — Recettes',Subject:'Tableau de modification des critères de recettes',Author:'Herbier Gourmand'};
    const stamp=new Date().toISOString().slice(0,10);
    XLSX.writeFile(wb,`Herbier_Gourmand_Recettes_${stamp}.xlsx`,{bookType:'xlsx',compression:true});
    if(st)st.textContent=`Classeur Excel exporté : ${recipes.length} recettes. Les titres de colonnes sont filtrables. Modifie le fichier .xlsx, enregistre-le normalement dans Excel, puis réimporte-le ici.`;
  }catch(err){
    if(st)st.textContent=`Export Excel impossible : ${err.message}`;
    else alert(`Export Excel impossible : ${err.message}`);
  }
}
function normTableValue(v){return String(v??'').replace(/[’‘`´ʼ]/g,"'").trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')}
function canonicalTableValue(key,v){
  const raw=String(v??'').trim();const n=normTableValue(raw).replace(/[’']/g,'').replace(/\s+/g,'-');
  if(key==='season'){const m={'toute-lannee':'toute-annee','toute-annee':'toute-annee','printemps':'printemps','ete':'ete','automne':'automne','hiver':'hiver'};return m[n]??raw}
  if(key==='period'){const m={'indifferente':'indifferente','indifferent':'indifferente','chaude':'chaude','froide':'froide'};return m[n]??raw}
  if(key==='type'){const m={'vegetarien':'vegetarien','vegane':'vegane','viande':'viande','poisson':'poisson','non-defini':'','':'','non-definie':''};return m[n]??raw}
  if(key==='difficulty'){const m={'non-definie':'','non-defini':'','facile':'facile','moyenne':'moyenne','difficile':'difficile','expert':'expert','':''};return m[n]??raw}
  if(key==='special'){const m={'a-preparer-la-veille':'veille','veille':'veille','non-defini':'','non-definie':'','':''};return m[n]??raw}
  if(key==='temperature'){const m={'chaud':'chaud','froid':'froid','les-deux':'les-deux','les-2':'les-deux','les-deux':'les-deux'};return m[n]??raw}
  if(key==='effort'){const m={'non-defini':'','non-definie':'','faible':'faible','moyen':'moyen','important':'important','':''};return m[n]??raw}
  return raw;
}
let pendingRecipeTableImport=null;
function analyzeRecipeTableRows(rows){
  if(!rows.length)throw new Error('Tableau vide.');
  const header=rows[0].map(x=>String(x??'').trim());const index=Object.fromEntries(RECIPE_TABLE_COLUMNS.map(([label,key])=>[key,header.indexOf(label)]));
  if(index.id<0)throw new Error('Colonne ID introuvable. Utilise un classeur Excel exporté par Herbier Gourmand.');
  const changes=[];let recognized=0,unknown=0,invalid=0,unchanged=0;const counts={};
  for(const row of rows.slice(1)){
    const id=String(row[index.id]??'').trim();if(!id)continue;const r=recipes.find(x=>x.id===id);if(!r){unknown++;continue}recognized++;
    const patch={};let bad=false;
    for(const key of Object.keys(RECIPE_TABLE_ALLOWED)){
      if(index[key]<0)continue;let value=canonicalTableValue(key,row[index[key]]??'');
      if(key==='servings'){const n=Number(String(value).replace(',','.'));if(!Number.isFinite(n)||n<1||n>100){bad=true;continue}value=n}
      if(key==='tags')value=String(value).split(',').map(x=>x.trim()).filter(Boolean);
      const allowed=RECIPE_TABLE_ALLOWED[key];if(allowed&&!allowed.has(value)){bad=true;continue}
      const old=key==='tags'?JSON.stringify(r.tags||[]):r[key]??'';const neu=key==='tags'?JSON.stringify(value):value;
      if(old!==neu){patch[key]=value;counts[key]=(counts[key]||0)+1}
    }
    if(bad){invalid++;continue}if(Object.keys(patch).length)changes.push({id,patch});else unchanged++;
  }
  pendingRecipeTableImport={changes,recognized,unknown,invalid,unchanged,counts};return pendingRecipeTableImport;
}
async function analyzeRecipeTableFile(file){
  const XLSX=await ensureXlsxLib();
  const data=await file.arrayBuffer();
  let wb;
  try{wb=XLSX.read(data,{type:'array',cellDates:false})}catch{throw new Error('Le fichier Excel est illisible ou endommagé.')}
  const sheetName=wb.SheetNames.includes('Recettes')?'Recettes':wb.SheetNames[0];
  if(!sheetName)throw new Error('Aucune feuille trouvée dans le classeur.');
  const rows=XLSX.utils.sheet_to_json(wb.Sheets[sheetName],{header:1,defval:'',raw:true,blankrows:false});
  return analyzeRecipeTableRows(rows);
}
function recipeTableSummary(a){const labels={category:'catégorie',season:'saison',period:'période',type:'type',effort:'effort',difficulty:'difficulté',special:'spécial',temperature:'température',servings:'portions',tags:'tags'};const details=Object.entries(a.counts).map(([k,n])=>`${n} ${labels[k]||k}`).join(' · ')||'aucun champ modifié';return `<strong>${a.recognized} recettes reconnues</strong><br>${a.changes.length} recettes à mettre à jour · ${details}<br>${a.unchanged} sans changement · ${a.unknown} identifiants inconnus · ${a.invalid} lignes avec valeur invalide`}
if($('#exportRecipeTable'))$('#exportRecipeTable').onclick=exportRecipeTable;
if($('#recipeTableFile'))$('#recipeTableFile').onchange=async e=>{const f=e.target.files?.[0];if(!f)return;try{if(!/\.xlsx$/i.test(f.name))throw new Error('Choisis un fichier Excel .xlsx.');const a=await analyzeRecipeTableFile(f);$('#recipeTableImportSummary').innerHTML=recipeTableSummary(a);$('#confirmRecipeTableImport').disabled=!a.changes.length;$('#recipeTableImportDialog').showModal()}catch(err){alert(`Import impossible : ${err.message}`)}finally{e.target.value=''}};
if($('#closeRecipeTableImport'))$('#closeRecipeTableImport').onclick=$('#cancelRecipeTableImport').onclick=()=>{$('#recipeTableImportDialog').close();pendingRecipeTableImport=null};
if($('#recipeTableImportForm'))$('#recipeTableImportForm').onsubmit=e=>{e.preventDefault();const a=pendingRecipeTableImport;if(!a?.changes?.length)return;for(const c of a.changes){const i=recipes.findIndex(r=>r.id===c.id);if(i>=0)recipes[i]=normalizeRecipe({...recipes[i],...c.patch})}plan.forEach(item=>{const fresh=recipes.find(r=>r.id===item.recipe?.id);if(fresh)item.recipe=fresh});saveRecipes();savePlanData();fillCategories();renderRecipes();renderPlan();invalidateShopping('Des critères de recettes ont été modifiés par le tableau Excel. Les ingrédients n’ont pas changé.');markDirty();$('#recipeTableImportDialog').close();const st=$('#recipeTableStatus');if(st){st.textContent=`Import Excel terminé : ${a.changes.length} recettes mises à jour. Ingrédients, préparation, photos et mémoire culinaire conservés.`;st.classList.remove('hidden')}pendingRecipeTableImport=null};

function parseNumber(v){const s=String(v??'').trim().replace(',','.').replace('½','.5').replace('¼','.25').replace('¾','.75');if(/^\d+\s+\d+\/\d+$/.test(s)){const [a,f]=s.split(/\s+/),[n,d]=f.split('/').map(Number);return Number(a)+n/d;}if(/^\d+\/\d+$/.test(s)){const [n,d]=s.split('/').map(Number);return n/d;}const n=Number(s);return Number.isFinite(n)?n:v;}
function formRecipe(newId=false){const ingredientCatalogById=new Map(shoppingCatalogEntries().map(p=>[p.id,p.name]));const ingredients=$('#recipeIngredients').value.split('\n').map(x=>x.trim()).filter(Boolean).map(line=>{const [n,q='',u='']=hgSplitRecipeIngredient(line);return[n,q.trim()===''?'':parseNumber(q),u]});const existing=hgInternetEditing||recipes.find(x=>x.id===$('#recipeId').value);return normalizeRecipe({salt:$("#recipeSalt").checked,pepper:$("#recipePepper").checked,id:newId||$('#recipeId').value||slug($('#recipeTitle').value),title:existing?.encyclopediaPreparation==='baking'&&$('#recipeEncyclopedia').value!=='baking'?$('#recipeTitle').value.trim().replace(/,\s*fait maison$/i,''):$('#recipeTitle').value.trim(),category:($('#recipeCategory').value.trim()||existing?.category||''),encyclopediaPreparation:$('#recipeEncyclopedia').value,encyclopediaDetached:!$('#recipeEncyclopedia').value,catalogId:existing?.catalogId||'',isEncyclopediaPreparation:!!$('#recipeEncyclopedia').value,time:existing?.time||0,servings:+$('#recipeServings').value,temperature:$('#recipeTemperature').value,season:$('#recipeSeason').value||'toute-annee',period:$('#recipePeriod').value||'indifferente',avecViande:$('#recipeType').value==='viande',type:$('#recipeType').value,effort:$('#recipeEffort').value,difficulty:$('#recipeDifficulty').value,special:$('#recipeSpecial').value||existing?.special||'standard',ingredients,ingredientCatalogIds:ingredients.map((row,i)=>{const line=$('#recipeIngredients').value.split('\n')[i]||'';const linked=recipeIngredientLinks[i];return linked&&norm(row[0])===norm(ingredientCatalogById.get(linked)||'')?linked:''}),steps:$('#recipeSteps').value.split('\n').map(x=>x.trim()).filter(Boolean),tags:$('#recipeTags').value.split(',').map(x=>x.trim()).filter(Boolean),source:existing?.source||'',notes:existing?.notes||'',paprikaUid:existing?.paprikaUid||'',complementRecipeIds:hgHomeSideDraft,homeReplacements:hgHomeDraft,complementText:existing?.complementText||'',leftoverIdeas:existing?.leftoverIdeas||'',cookedDates:existing?.cookedDates||[],favorite:existing?.favorite||false,cookingComments:existing?.cookingComments||[],photoId:existing?.photoId||''});}
$('#recipeForm').addEventListener('invalid',e=>{hgRecipeSelectTab('general');setTimeout(()=>{e.target.focus();e.target.scrollIntoView({block:'center',behavior:'smooth'});},0);},true);
$('#recipeForm').onsubmit=e=>{e.preventDefault();const check=recipeIngredientDiagnostic();if(!check?.valid){hgRecipeSelectTab('ingredients');const diagnostic=document.getElementById('recipeIngredientDiagnostic');diagnostic?.scrollIntoView({behavior:'smooth',block:'center'});diagnostic?.setAttribute('role','alert');alert('Enregistrement interrompu : vérifie les ingrédients signalés dans cet onglet.');return;}const r=formRecipe();if(hgInternetEditing){if(!r.ingredients.length||!r.steps.length){alert('Complète les ingrédients et la préparation avant validation.');return;}if(!confirm('Valider et enregistrer cette recette dans Recettes ?'))return;r.id=hgInternetEditing.id;}if(r.isEncyclopediaPreparation&&!r.encyclopediaPreparation){alert('Choisis une encyclopédie pour cette préparation.');hgRecipeSelectTab('general');return;}if(!$('#recipeId').value&&recipes.some(x=>x.id===r.id)){r.id=r.id+'-'+Date.now().toString(36)}const i=recipes.findIndex(x=>x.id===r.id);if(i>=0)recipes[i]=r;else recipes.unshift(r);plan.forEach(item=>{if(item.recipe?.id===r.id)item.recipe=r});saveRecipes();if(hgInternetEditing){hgInternetStore(hgInternetDrafts().filter(x=>x.id!==hgInternetEditing.id));}window.dispatchEvent(new CustomEvent('hg:recipe-saved',{detail:{encyclopediaPreparation:r.encyclopediaPreparation}}));savePlanData();fillCategories();restoreRecipeListState();keepScroll(renderRecipes,'recipes');renderPlan();invalidateShopping('Une recette a été modifiée : les affichages du planning sont à jour. Retransfère le repas dans les courses si les ingrédients ont changé.');hgCloseRecipeEditor();if(norm(r.category)==='sauce'&&document.getElementById('hgEncyclopedia')&&!document.getElementById('hgEncyclopedia').classList.contains('hidden')){document.getElementById('hgCondimentPreparations')?.click();}if(viewedRecipeId===r.id){const pi=plan.findIndex(x=>x.uid===viewedPlanItemId);if(previousView==='planner'&&pi>=0)showPlanRecipe(pi,{rememberPlannerScroll:false});else showRecipe(r.id)}};
$('#deleteRecipe').onclick=()=>{const id=$('#recipeId').value;if(id&&recipes.some(r=>(r.homeReplacements||[]).some(x=>x.recipeId===id)))return alert('Cette préparation remplace un ingrédient dans une recette. Rétablis d’abord cet ingrédient.');if(id&&confirm('Supprimer définitivement cette recette ?')){recipes=recipes.filter(r=>r.id!==id);const removed=plan.filter(x=>x.recipe.id===id);plan=plan.filter(x=>x.recipe.id!==id);reconcileRemovedMeals(removed);savePlanData();saveRecipes();fillCategories();keepScroll(renderRecipes,'recipes');renderPlan();invalidateShopping('Une recette du planning a été supprimée.');$('#recipeDialog').close();if(previousView&&activeViewId()==='recipeView')switchView(previousView);else if(activeViewId()==='recipeView')switchView('recipes')}};
$('#duplicateRecipe').onclick=()=>{const r=formRecipe(slug($('#recipeTitle').value));r.title+=' (copie)';r.cookedDates=[];r.favorite=false;r.cookingComments=[];recipes.unshift(r);saveRecipes();fillCategories();keepScroll(renderRecipes,'recipes');$('#recipeDialog').close();};

function defaultDaySlots(){return Object.fromEntries(days.map((_,i)=>[i,Object.fromEntries(slots.map(s=>[s,false]))]))}
function readWeekSlots(){try{return JSON.parse(hgGet(weekSlotStore)||'{}')||{}}catch{return{}}}
function migrateLegacyWeekSlots(){
  const map=readWeekSlots();
  if(Object.keys(map).length)return;
  try{const legacy=JSON.parse(hgGet(slotStore)||'null');if(legacy)map[currentWeekStart]={...defaultDaySlots(),...legacy}}catch{}
  hgSet(weekSlotStore,JSON.stringify(map));
}
function readDaySlots(){const map=readWeekSlots();return map[currentWeekStart]?{...defaultDaySlots(),...map[currentWeekStart]}:defaultDaySlots()}
function renderDaySlotChoices(){const state=readDaySlots();$('#daySlotChoices').innerHTML=days.map((day,i)=>`<div class="day-slot-row"><strong>${day}</strong>${slots.map(slot=>`<label class="mini-slot ${state[i]?.[slot]?'selected':''}"><input type="checkbox" data-day-slot="${i}" data-slot="${slot}" ${state[i]?.[slot]?'checked':''}><span>${slotLabel(slot)}</span></label>`).join('')}</div>`).join('');$$('[data-day-slot]').forEach(c=>c.onchange=()=>{if(c.checked){const other=oppositeMeal(c.dataset.slot),date=addDaysISO(currentWeekStart,+c.dataset.daySlot);if(other){const existing=mealItems(date,other);if(existing.length&&!confirm('Retirer le repas '+slotLabel(other)+' déjà planifié et ses contributions aux courses ?')){c.checked=false;return;}if(existing.length){plan=plan.filter(x=>!existing.includes(x));reconcileRemovedMeals(existing);savePlanData();}const peer=$(`[data-day-slot="${c.dataset.daySlot}"][data-slot="${other}"]`);if(peer){peer.checked=false;peer.parentElement.classList.remove('selected')}}}c.parentElement.classList.toggle('selected',c.checked);saveDaySlots();updateSlotStatus();renderPlan()});updateSlotStatus();}
function saveDaySlots(){const state=defaultDaySlots();$$('[data-day-slot]').forEach(c=>state[c.dataset.daySlot][c.dataset.slot]=c.checked);const map=readWeekSlots();map[currentWeekStart]=state;hgSet(weekSlotStore,JSON.stringify(map));markDirty();if(activeViewId()==='planner')markSessionDirty('planner');}
function selectedDaySlots(){return $$('[data-day-slot]:checked').map(c=>({date:addDaysISO(currentWeekStart,+c.dataset.daySlot),dayIndex:+c.dataset.daySlot,slot:c.dataset.slot}))}
function updateSlotStatus(){/* compteur supprimé : la sélection reste visible directement dans la grille */}
function calendarSeasonForDate(iso){const m=new Date(`${iso}T12:00:00`).getMonth()+1;return m>=3&&m<=5?'printemps':m>=6&&m<=8?'ete':m>=9&&m<=11?'automne':'hiver'}
const planningPeriodStore='hg-planning-period-v1';
function planningPeriod(){const v=hgGet(planningPeriodStore)||'indifferente';return ['chaude','froide'].includes(v)?v:'indifferente'}
function updatePlanningPeriodButton(){const b=$('#planningPeriod');if(!b)return;const p=planningPeriod();b.textContent=p==='chaude'?'Période ☀️':p==='froide'?'Période ❄️':'Période';b.classList.toggle('period-active',p!=='indifferente');b.title=`Période des propositions : ${recipePeriodLabel(p)}`}
function setPlanningPeriod(value){hgSet(planningPeriodStore,['chaude','froide'].includes(value)?value:'indifferente');updatePlanningPeriodButton()}
function proposalChoices(date,exclude=[]){const season=calendarSeasonForDate(date),wanted=planningPeriod();return recipes.filter(r=>{if(exclude.includes(r.id)||!norm(r.category).includes('plat principal'))return false;if(!((r.season||'toute-annee')==='toute-annee'||r.season===season))return false;const rp=r.period||'indifferente';if(wanted==='chaude'&&rp==='froide')return false;if(wanted==='froide'&&rp==='chaude')return false;return true;});}
function pickRandom(a){return a[Math.floor(Math.random()*a.length)]}
if($('#planningPeriod'))$('#planningPeriod').onclick=()=>{$('#planningPeriodDialog').showModal()};
if($('#closePlanningPeriod'))$('#closePlanningPeriod').onclick=()=>$('#planningPeriodDialog').close();
$$('[data-planning-period]').forEach(b=>b.onclick=()=>{setPlanningPeriod(b.dataset.planningPeriod);$('#planningPeriodDialog').close()});
updatePlanningPeriodButton();
$('#generatePlan').onclick=()=>{const targets=selectedDaySlots();if(!targets.length)return alert('Choisis au moins un repas.');const used=[];let missing=0;targets.forEach(t=>{if(mealItems(t.date,t.slot).length||!canAddMeal(t.date,t.slot))return;let pool=proposalChoices(t.date,used);if(!pool.length)pool=proposalChoices(t.date,[]);const recipe=pickRandom(pool);if(recipe){used.push(recipe.id);plan.push({uid:uid(),date:t.date,slot:t.slot,recipe,people:null,role:'',preparePreviousDay:recipe.special==='veille'})}else missing++});savePlanData();renderPlan();if(missing)alert(`${missing} repas n’a pas reçu de proposition : aucune recette « Plat principal » disponible pour la saison correspondante.`);};
// Harmonisation à l'affichage : correspondance exacte et unique seulement.
// Aucune modification massive des recettes enregistrées.
function recipeCatalogNameMap(){
 const byName=new Map(),byId=new Map();
 shoppingCatalogEntries().forEach(item=>{
  if(!item||!item.name)return;
  byId.set(String(item.id),item.name);
  const key=norm(item.name);if(!byName.has(key))byName.set(key,[]);byName.get(key).push(item);
 });
 return {byName,byId};
}
function officialRecipeIngredientName(r,index,name,maps){
 if(isIntertitleText(name))return name;
 const linked=(r.ingredientCatalogIds||[])[index];
 if(linked&&maps.byId.has(String(linked)))return maps.byId.get(String(linked));
 const found=maps.byName.get(norm(name||''))||[];
 return found.length===1?found[0].name:name;
}
function scaledIngredientRows(r,people=r.servings,overrides={}){const f=(Number(people)||r.servings)/(r.servings||4);const maps=recipeCatalogNameMap();return r.ingredients.map(([n,q,u],i)=>{const official=officialRecipeIngredientName(r,i,n,maps);const ov=overrides[i];const amount=ov!==undefined?ov:(typeof q==='number'?Math.round(q*f*100)/100:q||'');return{name:official,qty:amount,unit:u||'',text:`${official} : ${amount??''} ${u||''}`.trim()}})}
function scaledIngredients(r,people=null,overrides={}){const p=people||Number($('#people')?.value)||r.servings;return scaledIngredientRows(r,p,overrides).map(x=>x.text)}
function mealNotes(){try{return JSON.parse(hgGet(mealNoteStore)||'{}')||{}}catch{return{}}}
function mealNote(date,slot){return mealNotes()[mealKey(date,slot)]||''}
function setMealNote(date,slot,value){const all=mealNotes(),key=mealKey(date,slot),v=String(value||'').trim();if(v)all[key]=v;else delete all[key];hgSet(mealNoteStore,JSON.stringify(all));markDirty();if(activeViewId()==='planner')markSessionDirty('planner')}
let movingPlanIndex=null;
function movePlanItem(index){const item=plan[index];if(!item)return;movingPlanIndex=index;$('#movePlanDate').value=item.date;$('#movePlanSlot').value=item.slot;$('#movePlanDialog').showModal();}
$('#closeMovePlan').onclick=$('#cancelMovePlan').onclick=()=>{$('#movePlanDialog').close();movingPlanIndex=null};
$('#movePlanForm').onsubmit=e=>{e.preventDefault();const item=plan[movingPlanIndex];if(!item)return;const date=$('#movePlanDate').value,slot=$('#movePlanSlot').value;if(!date||!slots.includes(slot)||!canAddMeal(date,slot))return;const oldDate=item.date,oldSlot=item.slot;item.date=date;item.slot=slot;if(oldDate!==date||oldSlot!==slot){const ts=mealTransfers(),oldKey=mealKey(oldDate,oldSlot),newKey=mealKey(date,slot);if(ts[oldKey]&&!mealItems(oldDate,oldSlot).length&&!ts[newKey]&&mealItems(date,slot).length===1){ts[newKey]=ts[oldKey];delete ts[oldKey];for(const x of shopping){for(const o of x.originRefs||[]){if(o.date===oldDate&&o.slot===oldSlot){const label=`${dateLabel(oldDate)} ${oldSlot} · ${o.title}`;x.origins=x.origins.map(v=>v===label?`${dateLabel(date)} ${slot} · ${o.title}`:v);o.date=date;o.slot=slot;}}}saveMealTransfers(ts);saveShopping();}else reduceMealTransfer(oldDate,oldSlot,true);}savePlanData();renderPlan();$('#movePlanDialog').close();movingPlanIndex=null;};
// Synchronisation des contributions effectivement transférées, sans effacer les ajouts manuels.
function transferMatchesShopping(row,item){return row.shoppingId ? row.shoppingId===item.id : sameShoppingArticle(row,item)}
function reduceMealTransfer(date,slot,remaining,resize=false){
  const key=mealKey(date,slot),transfers=mealTransfers(),previous=transfers[key];if(!Array.isArray(previous)){
    if(!remaining||!mealItems(date,slot).length){
      shopping=shopping.filter(x=>x.checked||x.manual||x.text||!x.originRefs?.length||!x.originRefs.every(o=>o.date===date&&o.slot===slot));saveShopping();renderShopping();
    }return;
  }
  const candidates=remaining?mealTransferCandidates(date,slot):[],next=[],touched=new Set();
  const valid=new Set(mealItems(date,slot).filter(m=>!m.isLeftover).flatMap(m=>[m.recipe.id,...(m.complementRecipeIds||[])]));
  for(const old of previous){
    const row=candidates.find(r=>sameShoppingArticle(r,old)||r.key===old.sourceKey);
    const before=Number(old.qty)||0,qty=row?(resize?Number(row.qty)||0:Math.min(before,Number(row.qty)||0)):0;
    const x=shopping.find(s=>!s.leftoverNoticeKey&&transferMatchesShopping(old,s));
    if(row&&x)next.push({...old,qty});
    if(!x)continue;
    touched.add(x.id);
    if(!x.checked)x.qty=Math.max(0,hgCourseRound(Number(x.qty||0)+qty-before));
    const removed=(x.originRefs||[]).filter(o=>o.date===date&&o.slot===slot&&(!row||!valid.has(o.recipeId)));
    x.originRefs=(x.originRefs||[]).filter(o=>!removed.includes(o));
    x.origins=(x.origins||[]).filter(o=>!removed.some(r=>o===`${dateLabel(date)} ${slot} · ${r.title}`));
    const other=Object.entries(transfers).some(([k,rs])=>k!==key&&Array.isArray(rs)&&rs.some(r=>transferMatchesShopping(r,x)));
    // Une ligne transférée sans contribution restante ne doit pas devenir un article libre.
    const manualEvidence=(x.origins||[]).some(o=>/^(ajout manuel|manuel)$/i.test(String(o).trim()));
    const keepManual=x.manual && (x.manualExplicit===true || manualEvidence || Number(x.qty)>0 || Boolean(x.text));
    if(!row&&!other&&!x.checked&&!keepManual&&!x.text&&!Number(x.qty)&&!x.originRefs.length)shopping=shopping.filter(i=>i.id!==x.id);
  }
  if(next.length)transfers[key]=next;else delete transfers[key];
  const activeRows=Object.entries(transfers).flatMap(([k,rs])=>{const [d,sl]=k.split("|");return mealItems(d,sl).length&&Array.isArray(rs)?rs:[]});
  shopping=shopping.filter(x=>{
    if(!touched.has(x.id)||x.checked||x.leftoverNoticeKey||x.manualExplicit||x.text||Number(x.qty)>0)return true;
    if((x.origins||[]).some(o=>/^(ajout manuel|manuel)$/i.test(String(o).trim())))return true;
    return activeRows.some(r=>transferMatchesShopping(r,x));
  });
  saveMealTransfers(transfers);saveShopping();renderShopping();
}
function removeMealTransferFromShopping(date,slot){reduceMealTransfer(date,slot,false)}
function reconcileRemovedMeals(removed){for(const key of new Set(removed.map(m=>mealKey(m.date,m.slot)))){const [date,slot]=key.split('|');reduceMealTransfer(date,slot,true)}}
function leftoverNoticeKey(sourceDate,targetDate,slot,title){return `restes|${sourceDate}|${targetDate}|${slot}|${title}`}
function leftoverNoticeData(sourceDate,targetDate,slot,title){
  return {key:leftoverNoticeKey(sourceDate,targetDate,slot,title),msg:`Restes du repas du ${dateLabel(sourceDate)} → ${dateLabel(targetDate)} ${slotLabel(slot).toLowerCase()}. Vérifiez si vous devez compléter votre liste des courses.`};
}
function addLeftoverShoppingNotice(sourceDate,targetDate,slot,title){
  const notice=leftoverNoticeData(sourceDate,targetDate,slot,title);
  if(!shopping.some(x=>x.manual&&x.leftoverNoticeKey===notice.key))shopping.push(normalizeShoppingItem({id:uid(),name:'À vérifier — utilisation de restes',text:notice.msg,unit:'',store:'',aisle:'À vérifier',manual:true,origins:[`Restes de ${title}`],leftoverNoticeKey:notice.key}));
  saveShopping();
}
function leftoverNoticeAcks(){try{return new Set(JSON.parse(hgGet(leftoverAckStore)||'[]')||[])}catch{return new Set()}}
function saveLeftoverNoticeAcks(set){hgSet(leftoverAckStore,JSON.stringify([...set]));markDirty()}
function acknowledgeLeftoverNotice(key){
  const acks=leftoverNoticeAcks();acks.add(key);saveLeftoverNoticeAcks(acks);
  shopping=shopping.filter(x=>x.leftoverNoticeKey!==key);saveShopping();renderShopping();
}
function syncLeftoverShoppingNotices(){
  const active=new Map();
  plan.filter(x=>x.isLeftover).forEach(item=>{
    const title=item.recipe?.title||'Recette';
    const sourceDate=item.leftoverSourceDate||item.date;
    const notice=leftoverNoticeData(sourceDate,item.date,item.slot,title);
    active.set(notice.key,{...notice,title});
  });
  const acks=leftoverNoticeAcks();
  let ackChanged=false;
  for(const key of [...acks])if(!active.has(key)){acks.delete(key);ackChanged=true}
  if(ackChanged)saveLeftoverNoticeAcks(acks);
  let changed=false;
  const before=shopping.length;
  shopping=shopping.filter(x=>!x.leftoverNoticeKey||(active.has(x.leftoverNoticeKey)&&!acks.has(x.leftoverNoticeKey)));
  if(shopping.length!==before)changed=true;
  for(const notice of active.values()){
    if(acks.has(notice.key))continue;
    const existing=shopping.find(x=>x.leftoverNoticeKey===notice.key);
    if(existing){
      if(existing.text!==notice.msg){existing.text=notice.msg;changed=true}
      if(existing.name!=='À vérifier — utilisation de restes'){existing.name='À vérifier — utilisation de restes';changed=true}
      if(existing.aisle!=='À vérifier'){existing.aisle='À vérifier';changed=true}
    }else{
      shopping.push(normalizeShoppingItem({id:uid(),name:'À vérifier — utilisation de restes',text:notice.msg,unit:'',store:'',aisle:'À vérifier',manual:true,origins:[`Restes de ${notice.title}`],leftoverNoticeKey:notice.key}));
      changed=true;
    }
  }
  if(changed){shopping=shopping.map(normalizeShoppingItem);hgSet(shoppingStore,JSON.stringify(shopping));}
}
function leftoverChoice(title,message,choices){
  return new Promise(resolve=>{
    const d=$('#leftoverChoiceDialog'),t=$('#leftoverChoiceTitle'),m=$('#leftoverChoiceMessage'),box=$('#leftoverChoiceButtons');
    t.textContent=title||'Utiliser des restes';m.textContent=message||'';box.innerHTML='';
    choices.forEach(c=>{const b=document.createElement('button');b.type='button';b.textContent=c.label;b.className=c.primary?'primary':'';b.disabled=!!c.disabled;b.onclick=()=>{d.close();resolve(c.value)};box.appendChild(b)});
    const cancel=()=>{if(d.open)d.close();resolve(null)};$('#leftoverChoiceCancel').onclick=cancel;d.oncancel=e=>{e.preventDefault();cancel()};d.showModal();
  });
}
async function chooseLeftoverIdea(r){
  const ideas=String(r.leftoverIdeas||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(!ideas.length)return `Restes de ${r.title}`;if(ideas.length===1)return ideas[0];
  return await leftoverChoice('Utiliser des restes','Que veux-tu faire avec ces restes ?',ideas.map(x=>({label:x,value:x})));
}
function leftoverDateChoice(sourceDate){
  return new Promise(resolve=>{
    const d=$('#leftoverDateDialog'),input=$('#leftoverDateInput');
    input.min=addDaysISO(sourceDate,1);input.value=addDaysISO(sourceDate,1);
    const done=v=>{if(d.open)d.close();resolve(v)};
    $('#leftoverDateOk').onclick=()=>done(input.value||null);$('#leftoverDateCancel').onclick=()=>done(null);d.oncancel=e=>{e.preventDefault();done(null)};d.showModal();
  });
}
async function planLeftovers(index){
  const source=plan[index];if(!source)return;const r=recipeById(source.recipe.id);if(!r)return;
  if(!(r.cookedDates||[]).includes(source.date))return alert('Marque d’abord ce repas comme « Cuisiné ».');
  const portions=await leftoverChoice('Quantité de restes','Combien de portions de restes sont disponibles ?',Array.from({length:10},(_,i)=>({label:String(i+1),value:i+1,primary:i===0})));if(portions===null)return;
  const mode=await leftoverChoice('Utilisation des restes','Comment veux-tu utiliser ces restes ?',[{label:'Comme complément',value:'C'},{label:'Comme repas',value:'R',primary:true}]);if(!mode)return;
  const idea=await chooseLeftoverIdea(r);if(idea===null)return;
  const date=await leftoverDateChoice(source.date);if(!date)return;if(date<=source.date)return alert('Choisis une date ultérieure au repas d’origine.');
  const slot=await leftoverChoice('Repas','À quel repas veux-tu utiliser ces restes ?',slots.map(x=>({label:slotLabel(x),value:x,primary:x==='Midi'})));if(!slot||!canAddMeal(date,slot))return;
  const existing=mealItems(date,slot);
  if(mode==='C'&&!existing.length){
    const switchMode=await leftoverChoice('Repas encore vide',`${dateLabel(date)} ${slotLabel(slot).toLowerCase()} n’a encore rien de planifié. Un complément doit accompagner un repas.`,[{label:'Planifier ces restes comme repas',value:'R',primary:true},{label:'Choisir un autre créneau',value:'BACK'}]);
    if(switchMode==='BACK')return planLeftovers(index);if(switchMode!=='R')return;
  }
  let finalMode=(mode==='C'&&existing.length)?'C':'R';
  if(finalMode==='R'&&existing.length){
    const action=await leftoverChoice('Repas déjà planifié',`Il y a déjà ${existing.length>1?'des éléments':'un élément'} prévu(s) pour ${dateLabel(date)} ${slotLabel(slot).toLowerCase()}.`,[{label:'Ajouter les restes',value:'A',primary:true},{label:'Remplacer le choix existant',value:'R'}]);if(!action)return;
    if(action==='R'){removeMealTransferFromShopping(date,slot);plan=plan.filter(x=>!(x.date===date&&x.slot===slot));}
  }
  const role=finalMode==='C'?'Complément (restes)':'Restes';
  plan.push({uid:uid(),date,slot,recipe:r,people:portions,role,notes:`${idea} — restes du ${dateLabel(source.date)}`,preparePreviousDay:false,isLeftover:true,leftoverSourceDate:source.date,leftoverPortions:portions,leftoverIdea:idea});
  savePlanData();addLeftoverShoppingNotice(source.date,date,slot,r.title);currentWeekStart=mondayISO(new Date(`${date}T12:00:00`));hgSet(weekStore,currentWeekStart);renderDaySlotChoices();renderPlan();
  $('#planFreshness').textContent=`Restes planifiés pour ${dateLabel(date)} ${slotLabel(slot).toLowerCase()}. Vérifie la liste des courses si un complément est nécessaire.`;$('#planFreshness').classList.remove('hidden');switchView('planner');
}
function removePlanItem(index){const item=plan[index];if(!item)return;if(confirm(`Retirer « ${item.recipe.title} » du planning ?`)){plan.splice(index,1);reconcileRemovedMeals([item]);savePlanData();keepScroll(renderPlan,'planner')}}
function setPlanRole(index){const item=plan[index];if(!item)return;const role=prompt('Service dans le repas (entrée, plat, accompagnement, dessert, sauce, boisson…)',item.role||'');if(role===null)return;item.role=role.trim();savePlanData();renderPlan();}
function togglePreparePreviousDay(index){const item=plan[index];if(!item)return;item.preparePreviousDay=!item.preparePreviousDay;savePlanData();renderPlan();}
function preparationsForDate(date){return plan.filter(x=>x.preparePreviousDay&&addDaysISO(x.date,-1)===date)}
function showPlanRecipe(index,{rememberPlannerScroll=true}={}){const m=plan[index];if(!m)return;viewedPlanItemId=m.uid;if(rememberPlannerScroll)rememberScroll('planner');hgRecipeReturnStack.length=0;viewedRecipeId=m.recipe.id;previousView='planner';const rows=scaledIngredientRows(m.recipe,m.people,m.qtyOverrides||{});$('#recipeViewContent').innerHTML=hgRecipeViewMarkup(m.recipe,{portions:m.people||m.recipe.servings,rows,planned:true,planText:`Planning : ${esc(dateLabel(m.date))} ${esc(slotLabel(m.slot).toLowerCase())}`,notes:m.notes||''});switchView('recipeView');hgBindRecipeViewTabs();}
function renderPlan(){
  $('#weekLabel').textContent=weekLabel(currentWeekStart);
  const weekDates=days.map((_,i)=>addDaysISO(currentWeekStart,i));
  const selected=selectedDaySlots();
  const activeDates=weekDates.filter(date=>selected.some(x=>x.date===date)||plan.some(x=>x.date===date)||preparationsForDate(date).length);
  if(!activeDates.length){$('#weekPlan').innerHTML='<p class="muted">Aucun repas sélectionné pour cette semaine.</p>';return}
  $('#weekPlan').innerHTML=activeDates.map(date=>{
    const d=new Date(`${date}T12:00:00`);
    const prep=preparationsForDate(date);
    const visibleSlots=[...new Set([...selected.filter(x=>x.date===date).map(x=>x.slot),...plan.filter(x=>x.date===date).map(x=>x.slot)])].sort((a,b)=>slots.indexOf(a)-slots.indexOf(b));
    const prepMarkup=prep.length?`<div class="notice subtle preparation-notice"><strong>À préparer aujourd’hui pour demain</strong>${prep.map(x=>`<div>• ${esc(x.recipe.title)} — ${esc(slotLabel(x.slot).toLowerCase())}${x.people?` · ${x.people} pers.`:''}</div>`).join('')}</div>`:'';
    return `<article class="day" data-plan-date="${date}"><h3>${esc(dateLabel(date))}</h3>${prepMarkup}${visibleSlots.map(slot=>{
      const matches=mealItems(date,slot),p=mealPeople(date,slot);
      return `<section class="meal-group"><div class="meal-group-head"><strong>${slotLabel(slot)}</strong><label class="meal-people">Portions <select data-meal-people="${date}|${slot}"><option value="">—</option>${Array.from({length:10},(_,i)=>i+1).map(n=>`<option value="${n}" ${p===n?'selected':''}>${n}</option>`).join('')}</select></label><button data-add-plan="${date}|${slot}">+ Ajouter une recette</button><button class="primary" data-transfer-meal="${date}|${slot}" ${matches.length?'':'disabled'}>Transférer dans les courses</button></div><label class="meal-free-note">Ajout / remarque <input data-meal-note="${date}|${slot}" value="${esc(mealNote(date,slot))}" placeholder="Ex. salade, spätzli, raviolis al brodo…"></label>${matches.length?matches.map(m=>{
        const i=plan.indexOf(m),r=m.recipe;
        return `<div class="meal meal-line"><button class="meal-title-link" data-show-plan="${i}"><span>${m.role?`<b>${esc(m.role)}</b> · `:''}${m.isLeftover?`${esc(m.leftoverIdea||r.title)} <small>· restes de ${esc(r.title)}</small>`:esc(r.title)}</span><small>${m.isLeftover?`${m.leftoverPortions||m.people||'?'} portion(s) · du ${esc(dateLabel(m.leftoverSourceDate||m.date))}`:`${esc(r.category)}${m.people?` · adapté à ${m.people} portion(s)`:' · portions à définir'}`}${m.preparePreviousDay?' · à préparer la veille':''}</small>${(m.complementRecipeIds||[]).map(id=>recipes.find(r=>r.id===id)).filter(Boolean).map(side=>`<span class="hg-planned-side">↳ ${esc(side.title)}</span>`).join('')}</button><div class="meal-actions"><button data-cooked-plan="${i}" class="${(r.cookedDates||[]).includes(m.date)?'primary':''}">${(r.cookedDates||[]).includes(m.date)?'✓ Cuisiné':'Cuisiné'}</button>${(r.cookedDates||[]).includes(m.date)&&!m.isLeftover?`<button data-leftovers-plan="${i}">Utiliser des restes</button>`:''}<button data-favorite-plan="${i}" class="${r.favorite?'primary':''}">${r.favorite?'★ Favori':'☆ Favori'}</button><button data-prepare-plan="${i}" class="${m.preparePreviousDay?'primary':''}">${m.preparePreviousDay?'✓ Veille':'À préparer la veille'}</button><button data-role-plan="${i}">Service</button><button data-change-plan="${i}">Changer</button><button data-move-plan="${i}">Déplacer</button><button data-remove-plan="${i}" class="danger-soft">Retirer</button></div></div>`
      }).join(''):`<div class="meal meal-empty"><span class="meta">Aucune recette choisie</span></div>`}</section>`
    }).join('')}</article>`
  }).join('');
  $$('[data-add-plan]').forEach(b=>b.onclick=()=>{const [date,slot]=b.dataset.addPlan.split('|');startRecipeChoice(null,date,slot)});
  $$('[data-change-plan]').forEach(b=>b.onclick=()=>startRecipeChoice(+b.dataset.changePlan));
  $$('[data-show-plan]').forEach(b=>b.onclick=()=>showPlanRecipe(+b.dataset.showPlan));
  $$('[data-cooked-plan]').forEach(b=>b.onclick=()=>toggleRecipeCooked(+b.dataset.cookedPlan));
  $$('[data-favorite-plan]').forEach(b=>b.onclick=()=>toggleRecipeFavorite(+b.dataset.favoritePlan));
  $$('[data-leftovers-plan]').forEach(b=>b.onclick=()=>planLeftovers(+b.dataset.leftoversPlan));
  $$('[data-prepare-plan]').forEach(b=>b.onclick=()=>togglePreparePreviousDay(+b.dataset.preparePlan));
  $$('[data-move-plan]').forEach(b=>b.onclick=()=>movePlanItem(+b.dataset.movePlan));
  $$('[data-remove-plan]').forEach(b=>b.onclick=()=>removePlanItem(+b.dataset.removePlan));
  $$('[data-role-plan]').forEach(b=>b.onclick=()=>setPlanRole(+b.dataset.rolePlan));
  $$('[data-meal-people]').forEach(i=>i.onchange=()=>{const [date,slot]=i.dataset.mealPeople.split('|');setMealPeople(date,slot,i.value)});
  $$('[data-meal-note]').forEach(i=>i.onchange=()=>{const [date,slot]=i.dataset.mealNote.split('|');setMealNote(date,slot,i.value)});
  $$('[data-transfer-meal]').forEach(b=>b.onclick=()=>{const [date,slot]=b.dataset.transferMeal.split('|');transferMealToShopping(date,slot)});
  if($('#confirmMealTransfer'))$('#confirmMealTransfer').onclick=confirmMealTransfer;
  if($('#closeMealTransfer'))$('#closeMealTransfer').onclick=()=>{$('#mealTransferDialog').close();pendingMealTransfer=null};
  if($('#cancelMealTransfer'))$('#cancelMealTransfer').onclick=()=>{$('#mealTransferDialog').close();pendingMealTransfer=null};
}
$('#prevWeek').onclick=()=>{currentWeekStart=addDaysISO(currentWeekStart,-7);hgSet(weekStore,currentWeekStart);renderDaySlotChoices();renderPlan()};
$('#nextWeek').onclick=()=>{currentWeekStart=addDaysISO(currentWeekStart,7);hgSet(weekStore,currentWeekStart);renderDaySlotChoices();renderPlan()};
$('#currentWeek').onclick=()=>{currentWeekStart=mondayISO(new Date());hgSet(weekStore,currentWeekStart);renderDaySlotChoices();renderPlan()};
$('#clearPlan').onclick=()=>{if(confirm(`Vider uniquement le planning de la semaine ${weekLabel(currentWeekStart)} et remettre ses sélections à zéro ?`)){const dates=new Set(days.map((_,i)=>addDaysISO(currentWeekStart,i)));const removed=plan.filter(x=>dates.has(x.date));plan=plan.filter(x=>!dates.has(x.date));reconcileRemovedMeals(removed);$$('[data-day-slot]').forEach(c=>{c.checked=false;c.parentElement.classList.remove('selected')});saveDaySlots();savePlanData();updateSlotStatus();renderPlan()}};
$('#savePlan').onclick=()=>{savePlanData();resetSessionDirty('planner');$('#planFreshness').textContent='Calendrier enregistré sur cet appareil.';$('#planFreshness').classList.remove('hidden')};
function invalidateShopping(message){$('#planFreshness').textContent=message;$('#planFreshness').classList.remove('hidden')}
function shoppingAssignments(){try{return JSON.parse(hgGet(shoppingAssignmentStore)||'{}')}catch{return{}}}
function shoppingAssignmentKey(value){return shoppingMatchKey(String(value||'').replace(/\([^)]*\)/g,' ').replace(/\b\d+(?:[.,]\d+)?\s*(?:g|kg|mg|ml|cl|dl|l|pcs?|pi[eè]ces?)\b/gi,' '))}
function rememberShoppingAssignment(name,store,aisle){if(!name||(!store&&!aisle))return;const saved=shoppingAssignments(),value={store:store||'',aisle:aisle||''};saved[shoppingAssignmentKey(name)]=value;saved[norm(name)]=value;hgSet(shoppingAssignmentStore,JSON.stringify(saved))}
function shoppingAssignmentFor(value){const saved=shoppingAssignments(),key=shoppingAssignmentKey(value),legacy=norm(value);return saved[key]||saved[legacy]||{}}
function normalizeShoppingItem(x={}){const pref=shoppingAssignmentFor(x.name||x.ingredient);return{id:x.id||uid(),name:x.name||x.ingredient||'',qty:x.qty??x.quantite??0,text:x.text||'',unit:x.unit||x.unite||'',store:x.store||x.magasin||pref.store||'',aisle:x.aisle||x.rayon||pref.aisle||'',checked:Boolean(x.checked??x.coche),manual:Boolean(x.manual),manualExplicit:x.manualExplicit===true,origins:Array.isArray(x.origins)?x.origins:Array.isArray(x.sources)?x.sources:Array.isArray(x.origine)?x.origine:[],originRefs:Array.isArray(x.originRefs)?x.originRefs:[],leftoverNoticeKey:x.leftoverNoticeKey||'',photoId:String(x.photoId||''),catalogId:String(x.catalogId||x.catalogueId||'')}}
function rememberShoppingAssignments(){const saved=shoppingAssignments();shopping.forEach(x=>{if(x.name&&(x.store||x.aisle)){const value={store:x.store||'',aisle:x.aisle||''};saved[shoppingAssignmentKey(x.name)]=value;saved[norm(x.name)]=value}});hgSet(shoppingAssignmentStore,JSON.stringify(saved))}
function shoppingMatchKey(value){return norm(String(value||'')).replace(/[\u00a0\u202f]/g,' ').replace(/[’‘`´ʼ']/g,'').replace(/[.،,;:()]/g,' ').replace(/[–—-]/g,' ').replace(/\s+/g,' ').trim()}
function hgCourseUnit(unit){const u=shoppingMatchKey(unit);const map={mg:['g',.001],g:['g',1],kg:['g',1000],ml:['ml',1],cl:['ml',10],dl:['ml',100],l:['ml',1000],u:['u',1],unite:['u',1],piece:['u',1],pieces:['u',1],prise:['pincée',1],prises:['pincée',1],pincee:['pincée',1],pincees:['pincée',1]};return map[u]||[String(unit||'').trim(),1]}
function hgCourseRound(q){return Math.round(q*1000000)/1000000}
function hgCourseCanonical(x){if(x.text)return x;const [unit,f]=hgCourseUnit(x.unit);return {...x,unit,qty:hgCourseRound((Number(x.qty)||0)*f)}}
function hgCourseName(a,b){return a.catalogId&&b.catalogId?a.catalogId===b.catalogId:shoppingMatchKey(a.name)===shoppingMatchKey(b.name)}
function sameShoppingArticle(a,b){return hgCourseName(a,b)&&shoppingMatchKey(hgCourseUnit(a.unit)[0])===shoppingMatchKey(hgCourseUnit(b.unit)[0])}
function hgCoursePlace(a,b){return (!a.store||!b.store||a.store===b.store)&&(!a.aisle||!b.aisle||a.aisle===b.aisle)}
function hgCourseMemo(x){return !x.text&&!x.unit&&!Number(x.qty)}
function consolidateShopping(){const ledger=mealTransfers(),out=[],redirect=new Map();let changed=false;
 for(const rows of Object.values(ledger)){if(!Array.isArray(rows))continue;for(const r of rows){const c=hgCourseCanonical(r);if(c.unit!==r.unit||c.qty!==r.qty){r.unit=c.unit;r.qty=c.qty;changed=true}}}
 for(const x of shopping.map(normalizeShoppingItem).map(hgCourseCanonical).sort((a,b)=>Number(hgCourseMemo(a))-Number(hgCourseMemo(b)))){if(x.leftoverNoticeKey||x.text){out.push(x);continue}const hit=out.find(y=>!y.leftoverNoticeKey&&!y.text&&y.checked===x.checked&&hgCoursePlace(y,x)&&(sameShoppingArticle(y,x)||(hgCourseMemo(x)&&hgCourseName(y,x))));if(!hit){out.push(x);continue}redirect.set(x.id,hit.id);hit.qty=hgCourseRound(Number(hit.qty||0)+Number(x.qty||0));hit.manual=hit.manual||x.manual;hit.manualExplicit=hit.manualExplicit||x.manualExplicit;hit.origins=[...new Set([...hit.origins,...x.origins])];hit.originRefs=[...hit.originRefs,...x.originRefs].filter((v,i,a)=>a.findIndex(z=>z.recipeId===v.recipeId&&z.date===v.date&&z.slot===v.slot)===i);if(!hit.store)hit.store=x.store;if(!hit.aisle)hit.aisle=x.aisle;if(!hit.catalogId)hit.catalogId=x.catalogId;}
 for(const rows of Object.values(ledger)){if(!Array.isArray(rows))continue;for(const r of rows){if(redirect.has(r.shoppingId)){r.shoppingId=redirect.get(r.shoppingId);changed=true}}}shopping=out;if(changed)saveMealTransfers(ledger);
}
function publishMaVieShoppingStatus(){try{localStorage.setItem('mv-companion-herbier-pending',shopping.some(x=>x&&!x.checked)?'1':'0')}catch(_){}}
function saveShopping(){shopping=shopping.map(normalizeShoppingItem);consolidateShopping();const ledger=mealTransfers();let pruned=false;for(const [key,rows] of Object.entries(ledger)){if(!Array.isArray(rows))continue;const kept=rows.filter(r=>shopping.some(x=>!x.leftoverNoticeKey&&transferMatchesShopping(r,x)));if(kept.length!==rows.length){pruned=true;if(kept.length)ledger[key]=kept;else delete ledger[key]}}if(pruned)saveMealTransfers(ledger);hgSet(shoppingStore,JSON.stringify(shopping));rememberShoppingAssignments();publishMaVieShoppingStatus();markDirty();if(activeViewId()==='shopping')markSessionDirty('shopping')}
let pendingMealTransfer=null;
function mealTransferCandidates(date,slot){
  const items=mealItems(date,slot),rows=[];
  items.filter(m=>!m.isLeftover).forEach(m=>[m.recipe,...(m.complementRecipeIds||[]).map(id=>recipes.find(r=>r.id===id)).filter(Boolean)].forEach(recipe=>scaledIngredientRows(recipe,m.people,recipe.id===m.recipe.id?(m.qtyOverrides||{}):{}).forEach(row=>{
    if(isIntertitleText(row.name))return;
    if(!String(row.name||'').trim())return;
    const c=hgCourseCanonical({...row,text:''}),key=`${shoppingMatchKey(c.name)}|${shoppingMatchKey(c.unit)}`,hit=rows.find(x=>x.key===key);
    if(hit)hit.qty=hgCourseRound(hit.qty+c.qty);else rows.push({...c,key});
  })));
  return rows;
}
function transferMealToShopping(date,slot){
  const items=mealItems(date,slot);
  if(!items.length)return alert('Ajoute d’abord une recette à ce repas.');
  if(!mealPeople(date,slot)){const answer=prompt('Nombre de portions pour la recette principale et tous ses accompagnements (1 à 10) :','4');if(answer===null)return;const portions=Number(answer);if(!Number.isInteger(portions)||portions<1||portions>10)return alert('Indique un nombre entier de 1 à 10.');setMealPeople(date,slot,portions);}
  const rows=mealTransferCandidates(date,slot);
  if(!rows.length)return alert('Aucun ingrédient à transférer.');
  pendingMealTransfer={date,slot,rows};
  $('#mealTransferList').innerHTML=rows.map((r,i)=>`<label class="transfer-preview-row"><input type="checkbox" data-transfer-preview="${i}" checked><span><strong>${esc(r.name)}</strong>${r.qty?` — ${esc(Math.round(Number(r.qty)*100)/100)}${r.unit?` ${esc(r.unit)}`:''}`:''}</span></label>`).join('');
  const dlg=$('#mealTransferDialog');
  if(!dlg)return alert('Impossible d’ouvrir la sélection des ingrédients.');
  try{
    if(dlg.open)dlg.close();
    if(typeof dlg.showModal==='function')dlg.showModal();
    else dlg.setAttribute('open','');
  }catch(e){
    console.error('Ouverture sélection ingrédients',e);
    dlg.setAttribute('open','');
  }
}
// Phase B — identification exacte des articles, sans synonymes automatiques.
function shoppingCatalogEntries(){try{const v=JSON.parse(hgGet('hg-ingredient-catalog-v1')||'[]');return Array.isArray(v)?v.filter(x=>x&&String(x.name||'').trim()):[]}catch(_){return []}}
function shoppingCatalogFind(name){return shoppingCatalogEntries().find(x=>norm(x.name)===norm(name))||null}
// Harmonisation explicite : une correspondance choisie s'applique à toutes les recettes.
function harmonizeRecipeIngredient(oldName,product){
  if(!product||!oldName||norm(oldName)===norm(product.name))return 0;
  let count=0;
  recipes.forEach(recipe=>{(recipe.ingredients||[]).forEach(ingredient=>{
    if(Array.isArray(ingredient)&&norm(ingredient[0])===norm(oldName)){ingredient[0]=product.name;count++}
  })});
  if(count){saveRecipes();}
  // Les articles existants et les anciens transferts restent cohérents.
  shopping.forEach(item=>{if(norm(item.name)===norm(oldName)){
    item.name=product.name;item.aisle=product.aisle||'';item.catalogId=product.id||'';
  }});
  const transfers=mealTransfers();let changed=false;
  Object.values(transfers).forEach(rows=>{if(Array.isArray(rows))rows.forEach(row=>{
    if(norm(row.name)===norm(oldName)){row.name=product.name;changed=true}
  })});
  if(changed)saveMealTransfers(transfers);
  if(count||changed)saveShopping();
  return count;
}
function shoppingCatalogResolve(item){const hit=shoppingCatalogFind(item.name);return hit?{...item,name:hit.name,aisle:hit.aisle||'',catalogId:hit.id||''}:{...item,catalogId:''}}
function shoppingCatalogChoose(name){const all=shoppingCatalogEntries();if(!all.length)return null;const query=prompt(`« ${name} » n'est pas dans le Catalogue.\nRecherche manuelle (nom ou partie du nom), ou Annuler pour revenir :`,name);if(query===null)return null;const matches=all.filter(x=>norm(x.name).includes(norm(query.trim()))).slice(0,25);if(!matches.length){alert('Aucun produit trouvé dans le Catalogue.');return null}const choice=prompt(`Choisis le numéro du produit :\n${matches.map((x,i)=>`${i+1}. ${x.name} — ${x.aisle||'À classer'}`).join('\n')}`,matches.length===1?'1':'');const idx=Number(choice)-1;return Number.isInteger(idx)&&idx>=0&&idx<matches.length?matches[idx]:null}
function shoppingCatalogCreate(name){return new Promise(resolve=>{const dialog=$('#catalogAddDialog');if(!dialog||!$('#addIngredientCatalog'))return resolve(null);/* Le dialogue doit sortir de la section Catalogue masquée lorsque Courses est affiché. */if(dialog.parentElement!==document.body)document.body.appendChild(dialog);let finished=false;const clean=()=>{window.removeEventListener('hg:catalog-created',created);dialog.removeEventListener('close',closed)};const done=x=>{if(finished)return;finished=true;clean();resolve(x)};const created=e=>done(e.detail||null);const closed=()=>queueMicrotask(()=>done(null));window.addEventListener('hg:catalog-created',created);dialog.addEventListener('close',closed);window.dispatchEvent(new CustomEvent('hg:open-catalog-create',{detail:{name}}));if(!dialog.open)done(null)})}
async function shoppingCatalogCheck(item){let hit=shoppingCatalogFind(item.name);if(!hit){const action=prompt(`« ${item.name} » est inconnu du Catalogue.\n1 — Chercher un produit existant\n2 — Ajouter au Catalogue\n3 — Transférer tel quel`, '1');if(action===null)return null;if(action.trim()==='1')hit=shoppingCatalogChoose(item.name);else if(action.trim()==='2')hit=await shoppingCatalogCreate(item.name)}if(hit)harmonizeRecipeIngredient(item.name,hit);return hit?{...item,name:hit.name,aisle:hit.aisle||'',catalogId:hit.id||''}:{...item,catalogId:''}}
async function confirmMealTransfer(){
  if(!pendingMealTransfer)return;
  const {date,slot,rows}=pendingMealTransfer,key=mealKey(date,slot),transfers=mealTransfers(),previous=transfers[key]||[];
  const selected=rows.filter((r,i)=>$(`[data-transfer-preview="${i}"]`)?.checked);
  // Vérifier seulement les ingrédients restés cochés, avant de modifier la liste.
  const verified=[];
  for(const item of selected){const result=await shoppingCatalogCheck(item);if(result===null)return;verified.push(result)}
  previous.forEach(old=>{const x=shopping.find(s=>!s.leftoverNoticeKey&&transferMatchesShopping(old,s));if(!x)return;if(!x.checked)x.qty=Math.max(0,hgCourseRound(Number(x.qty||0)-Number(old.qty||0)));const removed=x.originRefs.filter(o=>o.date===date&&o.slot===slot);x.originRefs=x.originRefs.filter(o=>!removed.includes(o));x.origins=x.origins.filter(o=>!removed.some(r=>o===`${dateLabel(date)} ${slot} · ${r.title}`));});
  shopping=shopping.filter(x=>x.checked||x.manual||Number(x.qty)>0||x.text||x.originRefs.length||x.leftoverNoticeKey);
  const meal=mealItems(date,slot);
  verified.forEach(row=>{
    let x=shopping.find(s=>!s.checked&&!s.text&&sameShoppingArticle(s,row));const pref=shoppingAssignmentFor(row.name);
    if(!x){x=normalizeShoppingItem({manual:false,manualExplicit:false,name:row.name,qty:0,unit:row.unit,catalogId:row.catalogId||'',store:pref.store||'',aisle:row.catalogId?row.aisle:(pref.aisle||''),origins:[],originRefs:[]});shopping.push(x)}
    if(x.manual&&!x.originRefs.length&&x.origins.includes('Ajout manuel'))x.manualExplicit=true;
    if(!x.unit&&row.unit)x.unit=row.unit;
    if(!x.checked)x.qty=hgCourseRound(Number(x.qty||0)+Number(row.qty||0));
    row.shoppingId=x.id;
    meal.filter(m=>!m.isLeftover).flatMap(m=>[m.recipe,...(m.complementRecipeIds||[]).map(id=>recipes.find(r=>r.id===id)).filter(Boolean)].map(recipe=>({...m,recipe}))).filter(m=>scaledIngredientRows(m.recipe,m.people,m.qtyOverrides||{}).some(i=>sameShoppingArticle(i,row))).forEach(m=>{const origin=`${dateLabel(date)} ${slot} · ${m.recipe.title}`;if(!x.origins.includes(origin))x.origins.push(origin);x.originRefs=x.originRefs||[];if(!x.originRefs.some(o=>o.recipeId===m.recipe.id&&o.date===date&&o.slot===slot))x.originRefs.push({recipeId:m.recipe.id,title:m.recipe.title,date,slot})});
  });
  transfers[key]=verified.map(r=>({name:r.name,unit:r.unit,qty:r.qty,sourceKey:r.key,shoppingId:r.shoppingId}));
  saveMealTransfers(transfers);saveShopping();renderShopping();
  $('#mealTransferDialog').close();pendingMealTransfer=null;
  $('#planFreshness').textContent=`✓ ${selected.length} ingrédient${selected.length>1?'s':''} ajouté${selected.length>1?'s':''} aux courses pour ${dateLabel(date)} ${slotLabel(slot).toLowerCase()}.`;
  $('#planFreshness').classList.remove('hidden');
  shoppingSessionDirty=false;
}

function aisleOrders(){try{return JSON.parse(hgGet(aisleOrderStore)||'{}')||{}}catch{return{}}}
function saveAisleOrders(value){hgSet(aisleOrderStore,JSON.stringify(value));markDirty()}
function aislesForStore(store){
  const existing=[...new Set(shopping.filter(x=>(x.store||'')===store).map(x=>x.aisle||'Rayon à définir'))];
  const saved=aisleOrders()[store]||[];
  return [...saved.filter(x=>existing.includes(x)),...existing.filter(x=>!saved.includes(x)).sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}))];
}
function aisleRank(store,aisle){const list=aislesForStore(store);const i=list.indexOf(aisle||'Rayon à définir');return i<0?9999:i}
function renderAisleOrderEditor(){
  const stores=[...new Set(shopping.map(x=>x.store).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}));
  const select=$('#aisleOrderStore');select.innerHTML=stores.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('')||'<option value="">Aucun magasin</option>';
  const render=()=>{const store=select.value,list=store?aislesForStore(store):[];$('#aisleOrderList').innerHTML=list.map((name,i)=>`<div class="aisle-order-row"><span>${esc(name)}</span><div><button type="button" data-aisle-rename="${i}">Renommer</button><button type="button" data-aisle-delete="${i}" class="danger-soft">Supprimer</button><button type="button" data-aisle-up="${i}" ${i===0?'disabled':''}>↑</button><button type="button" data-aisle-down="${i}" ${i===list.length-1?'disabled':''}>↓</button></div></div>`).join('')||'<p class="muted">Aucun rayon enregistré pour ce magasin.</p>';$$('[data-aisle-rename]').forEach(b=>b.onclick=()=>renameAisle(store,+b.dataset.aisleRename));$$('[data-aisle-delete]').forEach(b=>b.onclick=()=>deleteAisle(store,+b.dataset.aisleDelete));$$('[data-aisle-up]').forEach(b=>b.onclick=()=>moveAisle(store,+b.dataset.aisleUp,-1));$$('[data-aisle-down]').forEach(b=>b.onclick=()=>moveAisle(store,+b.dataset.aisleDown,1));};
  function moveAisle(store,index,delta){const list=aislesForStore(store),target=index+delta;if(target<0||target>=list.length)return;[list[index],list[target]]=[list[target],list[index]];const all=aisleOrders();all[store]=list;saveAisleOrders(all);render();renderShopping()}
  function renameAisle(store,index){const list=aislesForStore(store),oldName=list[index];if(!oldName)return;const asked=prompt('Nouveau nom du rayon / stand :',oldName);if(asked===null)return;const newName=asked.trim();if(!newName||newName===oldName)return;if(list.some((x,i)=>i!==index&&x.localeCompare(newName,'fr',{sensitivity:'base'})===0))return alert('Ce rayon existe déjà pour ce magasin.');shopping.forEach(x=>{if((x.store||'')===store&&(x.aisle||'Rayon à définir')===oldName)x.aisle=newName});const all=aisleOrders();all[store]=list.map(x=>x===oldName?newName:x);saveAisleOrders(all);saveShopping();render();renderShopping()}
  function deleteAisle(store,index){const list=aislesForStore(store),name=list[index];if(!name)return;if(!confirm(`Supprimer le rayon / stand « ${name} » ?\n\nLes articles qui l'utilisent passeront dans « Rayon à définir ».`))return;shopping.forEach(x=>{if((x.store||'')===store&&(x.aisle||'Rayon à définir')===name)x.aisle='Rayon à définir'});const all=aisleOrders();all[store]=list.filter(x=>x!==name);saveAisleOrders(all);saveShopping();render();renderShopping()}
  select.onchange=render;render();
}
$('#manageAisles').onclick=()=>{renderAisleOrderEditor();$('#aisleOrderDialog').showModal()};
$('#closeAisleOrder').onclick=$('#doneAisleOrder').onclick=()=>$('#aisleOrderDialog').close();
function shoppingGroupKey(x){if(shoppingGroupMode==='store')return x.store||'Magasin à définir';if(shoppingGroupMode==='aisle')return x.aisle||'Rayon à définir';return (x.name?.[0]||'#').toUpperCase()}
function sortedShopping(){return [...shopping].sort((a,b)=>{
  let grouped=0;
  if(shoppingGroupMode==='store'){const storeCmp=(a.store||'zzz').localeCompare(b.store||'zzz','fr',{sensitivity:'base'});grouped=storeCmp||(aisleRank(a.store||'',a.aisle)-aisleRank(b.store||'',b.aisle))||(a.aisle||'zzz').localeCompare(b.aisle||'zzz','fr',{sensitivity:'base'});}
  else if(shoppingGroupMode==='aisle')grouped=(a.aisle||'zzz').localeCompare(b.aisle||'zzz','fr',{sensitivity:'base'});
  return grouped||a.name.localeCompare(b.name,'fr',{sensitivity:'base'});
})}
function shoppingRow(x,aisleBand=''){const amount=x.qty?`${Math.round(Number(x.qty)*100)/100} ${esc(x.unit)}`:x.text?`${esc(x.text)} ${esc(x.unit)}`:'';const aisle=x.aisle||'Rayon à définir',hasSource=sourceRecipeIdsForShopping(x).length>0;return `<div class="shop-item ${x.checked?'checked':''} ${aisleBand}" data-shopping-id="${esc(x.id)}"><input type="checkbox" data-shop-check="${esc(x.id)}" ${x.checked?'checked':''}><button class="shop-text" data-shopping-source="${esc(x.id)}"><span class="shop-main"><strong>${esc(x.name)}</strong>${amount?` <span>— ${amount}</span>`:''}${hasSource?' <small class="source-hint">· recette</small>':''}</span><span class="shop-aisle-badge">${esc(aisle)}</span></button><button class="shop-edit-button" data-edit-shopping="${esc(x.id)}" aria-label="Modifier l’article">Modifier</button></div>`}
function leftoverNoticeRow(x){return `<div class="leftover-notice-entry"><div class="leftover-notice-message">${esc(x.text)}</div><div class="leftover-notice-actions"><button type="button" data-leftover-add="${esc(x.leftoverNoticeKey)}">+ Ajouter un article</button><button type="button" class="primary" data-leftover-ack="${esc(x.leftoverNoticeKey)}">✓ Vu / Vérifié</button></div></div>`}
function renderStoreSubgroups(items){
  const store=items[0]?.store||'';
  const sorted=[...items].sort((a,b)=>
    (aisleRank(store,a.aisle||'Rayon à définir')-aisleRank(store,b.aisle||'Rayon à définir'))||
    (a.aisle||'zzz').localeCompare(b.aisle||'zzz','fr',{sensitivity:'base'})||
    a.name.localeCompare(b.name,'fr',{sensitivity:'base'})
  );
  let lastAisle=null,band=-1;
  return sorted.map(x=>{
    const aisle=x.aisle||'Rayon à définir';
    const isNew=aisle!==lastAisle;
    if(isNew){band++;lastAisle=aisle}
    const separator=(isNew&&band>0)
      ? '<div class="aisle-separator" aria-hidden="true"></div>'
      : '';
    return separator+shoppingRow(x,band%2?'shop-aisle-alt':'');
  }).join('')
}
function renderShopping(){
  shopping=shopping.map(normalizeShoppingItem);
  syncLeftoverShoppingNotices();
  const notices=shopping.filter(x=>x.leftoverNoticeKey), articles=shopping.filter(x=>!x.leftoverNoticeKey);
  const remaining=articles.filter(x=>!x.checked).length;$('#shoppingSummary').textContent=`${remaining} à acheter · ${articles.length} au total`;
  if(!articles.length&&!notices.length){$('#shoppingList').innerHTML='<p class="muted">La liste est vide.</p>';refreshShoppingSuggestions();return}
  const groups={};sortedShopping().filter(x=>!x.leftoverNoticeKey).forEach(x=>(groups[shoppingGroupKey(x)]??=[]).push(x));
  const normalHtml=Object.entries(groups).map(([name,items])=>`<section class="shop-group"><h3>${esc(name)}</h3>${shoppingGroupMode==='store'?renderStoreSubgroups(items):items.map(shoppingRow).join('')}</section>`).join('');
  const noticeHtml=notices.length?`<section class="shop-group leftover-notice-group"><h3>À vérifier — utilisation de restes</h3>${notices.map(leftoverNoticeRow).join('')}</section>`:'';
  $('#shoppingList').innerHTML=normalHtml+noticeHtml;
  $$('[data-shop-check]').forEach(c=>c.onchange=()=>{const x=shopping.find(i=>i.id===c.dataset.shopCheck);if(x){x.checked=c.checked;saveShopping();renderShopping()}});
  $$('[data-shopping-source]').forEach(b=>b.onclick=()=>openShoppingSources(b.dataset.shoppingSource));
  $$('[data-edit-shopping]').forEach(b=>b.onclick=()=>openShopping(b.dataset.editShopping));
  $$('[data-leftover-add]').forEach(b=>b.onclick=()=>openShopping());
  $$('[data-leftover-ack]').forEach(b=>b.onclick=()=>acknowledgeLeftoverNotice(b.dataset.leftoverAck));
  refreshShoppingSuggestions();
}
function sortTextSelect(select){if(!select)return;const selected=select.value;const fixed=Array.from(select.options).filter(o=>o.value===''||o.value==='__other__');const text=Array.from(select.options).filter(o=>o.value!==''&&o.value!=='__other__').sort((a,b)=>a.textContent.localeCompare(b.textContent,'fr',{sensitivity:'base'}));select.replaceChildren(...fixed.filter(o=>o.value===''),...text,...fixed.filter(o=>o.value==='__other__'));if(Array.from(select.options).some(o=>o.value===selected))select.value=selected}function addSelectOption(select,value){if(value&&!Array.from(select.options).some(o=>o.value===value)){const option=document.createElement('option');option.value=value;option.textContent=value;select.insertBefore(option,select.querySelector('option[value="__other__"]'))}sortTextSelect(select)}function rememberedShoppingStores(){try{return JSON.parse(hgGet(shoppingStoreMemory)||'[]')||[]}catch{return[]}}function rememberShoppingStore(value){const v=String(value||'').trim();if(!v)return;const list=[...new Set([...rememberedShoppingStores(),v])].sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}));hgSet(shoppingStoreMemory,JSON.stringify(list))}function refreshShoppingSuggestions(){const assignmentStores=Object.values(shoppingAssignments()).map(x=>x.store).filter(Boolean),stores=[...new Set([...rememberedShoppingStores(),...assignmentStores,...shopping.map(x=>x.store).filter(Boolean)])].sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'})),aisles=[...new Set(shopping.map(x=>x.aisle).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}));stores.forEach(x=>addSelectOption($('#shoppingStore'),x));aisles.forEach(x=>addSelectOption($('#shoppingAisle'),x));sortTextSelect($('#shoppingStore'));sortTextSelect($('#shoppingAisle'))}function handleOtherSelect(select,label){if(select.value==='__other__'){const value=prompt(`Nouveau ${label} :`);if(value?.trim()){addSelectOption(select,value.trim());select.value=value.trim();if(label==='magasin')rememberShoppingStore(value.trim())}else select.value=''}}$('#shoppingStore').onchange=()=>handleOtherSelect($('#shoppingStore'),'magasin');$('#shoppingAisle').onchange=()=>handleOtherSelect($('#shoppingAisle'),'rayon');
function applyRememberedShoppingAssignment(){const name=$('#shoppingName').value.trim();if(!name)return;const catalog=shoppingCatalogFind(name);if(catalog){addSelectOption($('#shoppingAisle'),catalog.aisle||'');$('#shoppingAisle').value=catalog.aisle||'';return;}const pref=shoppingAssignmentFor(name);if(!pref.store&&!pref.aisle)return;if(pref.store){addSelectOption($('#shoppingStore'),pref.store);$('#shoppingStore').value=pref.store}if(pref.aisle){addSelectOption($('#shoppingAisle'),pref.aisle);$('#shoppingAisle').value=pref.aisle}}
function openShopping(id=''){const x=shopping.find(i=>i.id===id);$('#shoppingDialogTitle').textContent=x?'Modifier l’article':'Ajouter un article';$('#shoppingId').value=x?.id||'';$('#shoppingName').value=x?.name||'';$('#shoppingQty').value=x?.qty||x?.text||'';$('#shoppingUnit').value=x?.unit||'';addSelectOption($('#shoppingStore'),x?.store||'');addSelectOption($('#shoppingAisle'),x?.aisle||'');refreshShoppingSuggestions();refreshShoppingCatalogNames();$('#shoppingStore').value=x?.store||'';$('#shoppingAisle').value=x?.aisle||'';$('#deleteShopping').classList.toggle('hidden',!x);$('#shoppingOrigins').classList.toggle('hidden',!x?.origins?.length);$('#shoppingOrigins').innerHTML=x?.origins?.length?`<strong>Origine :</strong><br>${x.origins.map(esc).join('<br>')}`:'';$('#shoppingDialog').showModal();refreshShoppingUnknown()}
function addShopping(){openShopping()}
$('#shoppingName').removeAttribute('list');
function refreshShoppingCatalogNames(){const list=$('#shoppingCatalogChoices');if(list){list.hidden=true;list.replaceChildren()}}
function showShoppingCatalogChoices(){const input=$('#shoppingName'),list=$('#shoppingCatalogChoices'),q=norm(input.value.trim());refreshShoppingCatalogNames();if(!q)return;const matches=shoppingCatalogEntries().filter(x=>norm(x.name).includes(q)).sort((a,b)=>a.name.localeCompare(b.name,'fr'));for(const x of matches){const b=document.createElement('button');b.type='button';b.textContent=x.name;b.style.cssText='display:block;width:100%;text-align:left;border:0;border-radius:0;padding:8px;background:transparent';b.onclick=()=>{input.value=x.name;refreshShoppingCatalogNames();refreshShoppingUnknown();applyRememberedShoppingAssignment();$('#shoppingQty').focus()};list.append(b)}list.hidden=!matches.length}
$('#shoppingName').addEventListener('input',showShoppingCatalogChoices);
$('#shoppingName').addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#shoppingCatalogChoices').hidden){e.preventDefault();e.stopPropagation();refreshShoppingCatalogNames()}});
$('#shoppingDialog').addEventListener('click',e=>{if(!e.target.closest('#shoppingCatalogChoices')&&e.target!==$('#shoppingName'))refreshShoppingCatalogNames()});
function refreshShoppingUnknown(){const b=$('#shoppingUnknownAdd'),name=$('#shoppingName').value.trim();if(!b)return;b.hidden=!name||!!shoppingCatalogFind(name);b.textContent=`Inconnu. Ajouter « ${name} » au Catalogue ?`}
$('#shoppingName').addEventListener('input',refreshShoppingUnknown);
$('#shoppingName').addEventListener('change',refreshShoppingUnknown);
$('#shoppingUnknownAdd')?.addEventListener('click',async()=>{
  const name=$('#shoppingName').value.trim();if(!name||shoppingCatalogFind(name))return;
  // Deux dialogues modaux ne peuvent pas être utilisés simultanément sur mobile.
  const dlg=$('#shoppingDialog');dlg.close();
  const product=await shoppingCatalogCreate(name);
  dlg.showModal();
  if(product){$('#shoppingName').value=product.name;addSelectOption($('#shoppingAisle'),product.aisle||'');$('#shoppingAisle').value=product.aisle||'';harmonizeRecipeIngredient(name,product);refreshShoppingCatalogNames()}
  refreshShoppingUnknown();
});
$('#shoppingName').addEventListener('input',applyRememberedShoppingAssignment);$('#shoppingName').addEventListener('change',applyRememberedShoppingAssignment);
$('#shoppingForm').onsubmit=async e=>{e.preventDefault();const id=$('#shoppingId').value,x=shopping.find(i=>i.id===id),raw=$('#shoppingQty').value.trim(),parsed=parseNumber(raw),item=normalizeShoppingItem({...(x||{}),id:id||uid(),name:$('#shoppingName').value.trim(),qty:typeof parsed==='number'?parsed:0,text:typeof parsed==='number'?'':raw,unit:$('#shoppingUnit').value.trim(),store:$('#shoppingStore').value.trim(),aisle:$('#shoppingAisle').value.trim(),manual:x?.manual??true,manualExplicit:x?x.manualExplicit:true,origins:x?.origins||['Ajout manuel']});const checked=await shoppingCatalogCheck(item);if(checked===null)return;Object.assign(item,checked);const duplicate=null;if(x)Object.assign(x,item);else if(duplicate){duplicate.manual=true;duplicate.manualExplicit=true;if(!duplicate.origins.includes('Ajout manuel'))duplicate.origins.push('Ajout manuel');if(item.store)duplicate.store=item.store;if(item.aisle)duplicate.aisle=item.aisle;if(item.qty)duplicate.qty=Math.round((Number(duplicate.qty||0)+Number(item.qty))*100)/100;if(item.text)duplicate.text=item.text;if(item.unit)duplicate.unit=item.unit;duplicate.checked=false}else shopping.push(item);rememberShoppingStore(item.store);if(item.name&&(item.store||item.aisle)){rememberShoppingAssignment(item.name,item.store,item.aisle)}saveShopping();renderShopping();$('#shoppingDialog').close()};
$('#closeShopping').onclick=()=>$('#shoppingDialog').close();$('#closeShoppingSource').onclick=()=>$('#shoppingSourceDialog').close();$('#deleteShopping').onclick=()=>{const id=$('#shoppingId').value;if(id&&confirm('Supprimer cet article ?')){shopping=shopping.filter(x=>x.id!==id);saveShopping();renderShopping();$('#shoppingDialog').close()}};
$('#addShopping').onclick=addShopping;$('#addShoppingBottom').onclick=addShopping;if($('#returnToPlannerFromShopping'))$('#returnToPlannerFromShopping').onclick=requestShoppingReturn;if($('#saveShoppingLocal'))$('#saveShoppingLocal').onclick=()=>{saveShopping();resetSessionDirty('shopping');const b=$('#saveShoppingLocal');if(b){const old=b.textContent;b.textContent='Enregistré ✓';setTimeout(()=>{b.textContent=old},1400)}};$('#clearChecks').onclick=()=>{shopping.forEach(x=>x.checked=false);saveShopping();renderShopping()};$('#removeChecked').onclick=()=>{const n=shopping.filter(x=>x.checked).length;if(!n)return alert('Aucun article coché.');if(confirm(`Supprimer ${n} article${n>1?'s':''} acheté${n>1?'s':''} ?`)){shopping=shopping.filter(x=>!x.checked);saveShopping();renderShopping()}};$('#clearShopping').onclick=()=>{if(confirm('Vider toute la liste ?')){shopping=[];saveShopping();renderShopping()}};
$$('[data-shop-group]').forEach(b=>b.onclick=()=>{shoppingGroupMode=b.dataset.shopGroup;$$('[data-shop-group]').forEach(x=>x.classList.toggle('active',x===b));renderShopping()});

// Import Paprika : .paprikarecipe (gzip JSON), .paprikarecipes (archive ZIP), JSON, HTML ou texte.
$('#importPaprika').onclick=()=>{pendingImport=[];$('#paprikaFile').value='';$('#importStatus').textContent='Aucun fichier analysé.';$('#importPreview').innerHTML='';$('#confirmImport').disabled=true;$('#importDialog').showModal()};$('#closeImport').onclick=$('#cancelImport').onclick=()=>$('#importDialog').close();
$('#paprikaFile').onchange=async e=>{const file=e.target.files[0];if(!file)return;$('#importStatus').textContent='Analyse en cours…';$('#confirmImport').disabled=true;try{pendingImport=await parseImportFile(file);$('#importStatus').innerHTML=`<strong>${pendingImport.length}</strong> recette${pendingImport.length>1?'s':''} reconnue${pendingImport.length>1?'s':''} dans ${esc(file.name)}.`;$('#importPreview').innerHTML=pendingImport.slice(0,12).map(r=>`<div class="import-row"><strong>${esc(r.title)}</strong><span>${esc(r.category)} · ${r.ingredients.length} ingrédients</span></div>`).join('')+(pendingImport.length>12?`<p class="muted">… et ${pendingImport.length-12} autres.</p>`:'');$('#confirmImport').disabled=!pendingImport.length;}catch(err){console.error(err);pendingImport=[];$('#importStatus').textContent=`Import impossible : ${err.message}`;$('#importPreview').innerHTML='';}};
$('#importForm').onsubmit=async e=>{e.preventDefault();if(!pendingImport.length)return;
  if($('#photosOnlyImport')?.checked){
    if(!window.hgMediaImportPaprikaPhoto)return alert('Le moteur photo n’est pas disponible. Recharge Herbier Gourmand puis réessaie.');
    $('#confirmImport').disabled=true;$('#importStatus').textContent='Ajout des photos en cours…';
    let added=0,already=0,missing=0,ambiguous=0,noPhoto=0,errors=0;
    for(const r of pendingImport){
      let matches=[];
      if(r.paprikaUid)matches=recipes.filter(x=>x.paprikaUid&&x.paprikaUid===r.paprikaUid);
      if(!matches.length)matches=recipes.filter(x=>norm(x.title)===norm(r.title));
      if(!matches.length){missing++;continue}if(matches.length>1){ambiguous++;continue}
      const target=matches[0];if(target.photoId){already++;continue}if(!r._paprikaPhotoData){noPhoto++;continue}
      try{target.photoId=await window.hgMediaImportPaprikaPhoto(target.id,r._paprikaPhotoData);added++}catch(err){console.error('Photo Paprika',r.title,err);target.photoId='';errors++}
    }
    if(added){saveRecipes();plan.forEach(p=>{const live=recipes.find(r=>r.id===p.recipe?.id);if(live)p.recipe=live});savePlanData();renderRecipes();registerProtectedChange();markDirty()}
    $('#importDialog').close();
    alert(`Photos Paprika : ${added} ajoutée(s) · ${already} déjà présente(s) · ${missing} recette(s) introuvable(s) · ${ambiguous} correspondance(s) ambiguë(s) · ${noPhoto} sans photo${errors?` · ${errors} erreur(s)`:''}.\n\nAucun autre champ des recettes n’a été modifié.`);return;
  }
  const replace=$('#replaceDuplicates').checked;let added=0,replaced=0,ignored=0,photos=0,photoErrors=0;const photoJobs=[];
  for(const raw of pendingImport){
    const isGenuss=/genussdeslebens\.de/i.test(raw.source||'');
    const r={...raw,tags:[...new Set([...(raw.tags||[]),...(isGenuss?['Genuss']:[])])]};
    const photoData=r._paprikaPhotoData||'';delete r._paprikaPhotoData;
    const i=recipes.findIndex(x=>(r.paprikaUid&&x.paprikaUid===r.paprikaUid)||norm(x.title)===norm(r.title));let target=null;
    if(i>=0){if(replace){r.id=recipes[i].id;r.photoId=recipes[i].photoId||r.photoId||'';recipes[i]=r;target=recipes[i];replaced++}else{ignored++;target=recipes[i]}}
    else{recipes.unshift(r);target=r;added++}
    if(photoData&&target&&!target.photoId&&window.hgMediaImportPaprikaPhoto)photoJobs.push({target,photoData});
  }
  if(photoJobs.length){$('#importStatus').textContent=`Import des photos… 0/${photoJobs.length}`;for(let n=0;n<photoJobs.length;n++){const j=photoJobs[n];try{j.target.photoId=await window.hgMediaImportPaprikaPhoto(j.target.id,j.photoData);photos++}catch(err){console.error('Photo import',j.target.title,err);photoErrors++}$('#importStatus').textContent=`Import des photos… ${n+1}/${photoJobs.length}`}}
  saveRecipes();fillCategories();renderRecipes();$('#importDialog').close();alert(`Import terminé : ${added} ajoutée(s), ${replaced} remplacée(s), ${ignored} ignorée(s) · ${photos} photo(s) importée(s)${photoErrors?` · ${photoErrors} erreur(s) photo`:''}.`)};
async function parseImportFile(file){const bytes=new Uint8Array(await file.arrayBuffer());return parseBytes(bytes,file.name)}
async function parseBytes(bytes,name='import'){
  if(bytes[0]===0x50&&bytes[1]===0x4b){const entries=await unzip(bytes);let out=[];for(const e of entries){if(/\.(paprikarecipe|json|txt)$/i.test(e.name)||!e.name.includes('.'))out.push(...await parseBytes(e.data,e.name));}return dedupeImported(out)}
  if(bytes[0]===0x1f&&bytes[1]===0x8b){const raw=await decompress(bytes,'gzip');return parseBytes(raw,name.replace(/\.paprikarecipe$/i,'.json'))}
  const text=new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/,'').trim();if(!text)return[];
  if(/^</.test(text))return parseHtmlRecipes(text);
  const objects=[];try{const j=JSON.parse(text);objects.push(...(Array.isArray(j)?j:j.recipes&&Array.isArray(j.recipes)?j.recipes:[j]))}catch{for(const line of text.split(/\r?\n/)){try{const j=JSON.parse(line);objects.push(j)}catch{}}}
  if(!objects.length)throw new Error('format non reconnu');return dedupeImported(objects.map(mapPaprikaRecipe).filter(Boolean));
}
async function decompress(bytes,format){if(typeof DecompressionStream==='undefined')throw new Error('décompression non prise en charge par ce navigateur');const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format));return new Uint8Array(await new Response(stream).arrayBuffer())}
async function unzip(bytes){const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let eocd=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--){if(dv.getUint32(i,true)===0x06054b50){eocd=i;break}}if(eocd<0)throw new Error('archive ZIP illisible');const count=dv.getUint16(eocd+10,true),central=dv.getUint32(eocd+16,true);let p=central,out=[];for(let n=0;n<count;n++){if(dv.getUint32(p,true)!==0x02014b50)break;const method=dv.getUint16(p+10,true),csize=dv.getUint32(p+20,true),nlen=dv.getUint16(p+28,true),xlen=dv.getUint16(p+30,true),clen=dv.getUint16(p+32,true),local=dv.getUint32(p+42,true),name=new TextDecoder().decode(bytes.slice(p+46,p+46+nlen));const ln=dv.getUint16(local+26,true),lx=dv.getUint16(local+28,true),start=local+30+ln+lx,compressed=bytes.slice(start,start+csize);let data;if(method===0)data=compressed;else if(method===8)data=await decompress(compressed,'deflate-raw');else{p+=46+nlen+xlen+clen;continue}if(!name.endsWith('/'))out.push({name,data});p+=46+nlen+xlen+clen}return out}
function parseHtmlRecipes(text){const doc=new DOMParser().parseFromString(text,'text/html'),blocks=[...doc.querySelectorAll('[itemtype*="Recipe"], .recipe')];if(!blocks.length)blocks.push(doc.body);return blocks.map((b,i)=>mapPaprikaRecipe({name:b.querySelector('[itemprop="name"],h1,h2')?.textContent||`Recette importée ${i+1}`,ingredients:[...b.querySelectorAll('[itemprop="recipeIngredient"],.ingredient')].map(x=>x.textContent).join('\n'),directions:[...b.querySelectorAll('[itemprop="recipeInstructions"],.instructions li')].map(x=>x.textContent).join('\n'),source_url:location.href})).filter(Boolean)}
function mapPaprikaRecipe(p){if(!p||typeof p!=='object')return null;if(p.hgNativeRecipe===1&&Array.isArray(p.ingredients)&&p.ingredients.every(x=>Array.isArray(x)&&x.length===3)&&Array.isArray(p.steps)&&p.encyclopediaPreparation==='baking'){const r=normalizeRecipe(p);r._paprikaPhotoData=typeof p.photo_data==='string'?p.photo_data:'';return r;}const title=String(p.name||p.title||'').trim();if(!title)return null;const categories=Array.isArray(p.categories)?p.categories:String(p.categories||p.category||'Importée').split(',');const ing=Array.isArray(p.ingredients)?p.ingredients.join('\n'):String(p.ingredients||'');const dir=Array.isArray(p.directions)?p.directions.join('\n'):String(p.directions||p.steps||'');const servings=parseInt(String(p.servings||4).match(/\d+/)?.[0]||'4',10);const time=parseDuration(p.total_time||p.cook_time||p.prep_time||p.time);const r=normalizeRecipe({id:slug(title),paprikaUid:p.uid||p.id||'',title,category:categories.map(x=>String(x).trim()).filter(Boolean)[0]||'Importée',time,servings,ingredients:ing.split(/\r?\n/).map(parseIngredientLine).filter(x=>x[0]),steps:dir.split(/\r?\n/).map(x=>x.replace(/^\s*\d+[.)-]?\s*/, '').trim()).filter(Boolean),tags:categories.map(x=>String(x).trim()).filter(Boolean),temperature:'les-deux',avecViande:false,source:p.source_url||p.source||'',notes:p.notes||p.description||''});r._paprikaPhotoData=typeof p.photo_data==='string'?p.photo_data:'';return r;}
function parseDuration(v){if(typeof v==='number')return v;const s=String(v||'');const h=+(s.match(/(\d+)\s*h/i)?.[1]||0),m=+(s.match(/(\d+)\s*m/i)?.[1]||0);if(h||m)return h*60+m;return +(s.match(/\d+/)?.[0]||0)}
const unitAliases={'tablespoon':'c. à soupe','tablespoons':'c. à soupe','tbsp':'c. à soupe','tbs':'c. à soupe','cas':'c. à soupe','teaspoon':'c. à café','teaspoons':'c. à café','tsp':'c. à café','cac':'c. à café','gram':'g','grams':'g','kilogram':'kg','kilograms':'kg','milliliter':'ml','milliliters':'ml','liter':'l','liters':'l'};
function parseIngredientLine(line){line=String(line).replace(/^[-•]\s*/,'').trim();if(!line)return['','',''];const m=line.match(/^((?:\d+\s+)?\d+\/\d+|\d+[.,]?\d*|[½¼¾⅓⅔])\s*([\p{L}. à]+)?\s+(.+)$/u);if(!m)return[line,'',''];let q=parseNumber(m[1]),unit=norm(m[2]||'').replace(/\.$/,'').trim(),name=m[3].trim();unit=unitAliases[unit]||m[2]?.trim()||'';return[name,q,unit]}
function dedupeImported(a){const seen=new Set();return a.filter(r=>{const k=r.paprikaUid||norm(r.title);if(seen.has(k))return false;seen.add(k);return true})}

function printDocument(title,body){
 const previous=document.getElementById('hgPrintRoot');if(previous)previous.remove();
 const root=document.createElement('div');root.id='hgPrintRoot';
 root.innerHTML=`<div id="hgPrintControls"><button type="button" id="hgPrintBack">Retour</button><button type="button" id="hgPrintAgain">Imprimer</button></div><div id="hgPrintContent">${body}</div>`;
 let style=document.getElementById('hgPrintStyle');
 if(!style){style=document.createElement('style');style.id='hgPrintStyle';style.textContent=`#hgPrintRoot{font-family:Arial;max-width:850px;margin:auto;line-height:1.23;font-size:11px}#hgPrintRoot h1,#hgPrintRoot h2,#hgPrintRoot h3{font-family:Georgia}#hgPrintRoot h1{font-size:21px;margin:0 0 7px}#hgPrintRoot h2{font-size:15px;margin:8px 0 5px}#hgPrintRoot h3{font-size:12px;margin:5px 0 3px}#hgPrintRoot .columns{display:grid;grid-template-columns:1fr 1.4fr;gap:18px}#hgPrintRoot .columns section{min-width:0}#hgPrintRoot .columns ul,#hgPrintRoot .columns ol{margin:5px 0;padding-left:18px}#hgPrintRoot li{margin:2px 0}#hgPrintRoot .recipe-intertitle{font-weight:700;list-style:none;margin-top:8px;margin-left:-18px}#hgPrintRoot .columns ol{list-style:none;counter-reset:recipe-step;padding-left:20px}#hgPrintRoot .columns ol>li:not(.recipe-intertitle){counter-increment:recipe-step;position:relative}#hgPrintRoot .columns ol>li:not(.recipe-intertitle)::before{content:counter(recipe-step) '. ';position:absolute;right:calc(100% + 5px)}#hgPrintRoot .columns ol>.recipe-intertitle{margin-left:0}#hgPrintRoot .day{border:1px solid #bbb;padding:6px 8px;margin:4px 0;break-inside:avoid}#hgPrintRoot .day h2{margin:0 0 4px}#hgPrintRoot .print-meal{display:grid;grid-template-columns:95px 1fr;gap:9px;margin:3px 0}#hgPrintRoot .print-meal-label{font-weight:700}#hgPrintRoot .print-main{font-weight:700}#hgPrintRoot .print-side{margin:2px 0 0 12px;color:#333}#hgPrintRoot .print-recipe-meta{margin:2px 0 8px;color:#444}#hgPrintRoot .print-divider{border:0;border-top:1px solid #aaa;margin:12px 0 8px}#hgPrintRoot .print-side-recipe{break-inside:avoid-page}#hgPrintRoot .print-side-recipe h2{font-size:16px;margin:6px 0 2px}#hgPrintRoot .print-side-recipe .columns{margin-top:5px}#hgPrintRoot .shop{columns:2} #hgPrintRoot{background:white;color:black;padding:12px;max-width:none;box-sizing:border-box} #hgPrintControls{display:flex;gap:12px;margin-bottom:12px} @media screen{body.hg-print-preview>*:not(#hgPrintRoot){display:none!important}body.hg-print-preview{overflow:auto!important;height:auto!important}#hgPrintRoot{position:fixed;inset:0;z-index:2147483647;overflow:auto;max-width:none;margin:0}body.hg-print-preview dialog::backdrop{display:none!important}} @page{size:A4 portrait;margin:10mm} @media print{html,body{display:block!important;height:auto!important;min-height:0!important;max-height:none!important;overflow:visible!important;margin:0!important;padding:0!important;background:white!important;color:black!important}body>*:not(#hgPrintRoot){display:none!important}#hgPrintControls{display:none!important}#hgPrintRoot{display:block!important;position:static!important;width:auto!important;height:auto!important;max-width:none!important;overflow:visible!important;margin:0!important;padding:0!important;color:black!important;background:white!important}dialog::backdrop{display:none!important}}`;document.head.appendChild(style)}
 document.body.appendChild(root);document.body.classList.add('hg-print-preview');
 const originalTitle=document.title;document.title=title;
 const cleanup=()=>{root.remove();document.body.classList.remove('hg-print-preview');document.title=originalTitle};
 const launch=()=>{try{window.print()}catch(e){console.error('Impression',e);alert('Impossible de lancer l’impression dans ce navigateur.')}};
 root.querySelector('#hgPrintBack').onclick=cleanup;
 root.querySelector('#hgPrintAgain').onclick=launch;
 const ready=root.querySelector('.hg-gourmet')?Promise.all([...root.querySelectorAll('img')].map(img=>img.decode().catch(()=>{})).concat(document.fonts?Promise.race([Promise.all([document.fonts.load('29pt Great Vibes'),document.fonts.load('italic 700 11pt Libre Baskerville'),document.fonts.ready]).catch(()=>{}),new Promise(resolve=>setTimeout(resolve,2500))]):Promise.resolve())):Promise.resolve();
 ready.then(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{if(root.isConnected)launch()})));
}
function hgPrintRecipeMeta(r,p){return `${esc(p)} portions · ${esc(r.category)} · ${esc(recipeTypeLabel(r.type))} · ${esc(recipeEffortLabel(r.effort))} · ${esc(recipeDifficultyLabel(r.difficulty))}`}
function hgPrintRecipeColumns(r,p,headings){return `<div class="columns"><section>${headings?'<h2>Ingrédients</h2>':''}<ul>${ingredientRowsMarkup(scaledIngredientRows(r,p))}${hgSeasoningMarkup(r)}</ul></section><section>${headings?'<h2>Préparation</h2>':''}<ol>${stepRowsMarkup(r.steps||[])}</ol></section></div>`}
function printRecipe(r,people=null){if(!r)return;const p=people||r.servings;const linked=[...new Set(r.complementRecipeIds||[])].map(id=>recipes.find(x=>x.id===id)).filter(x=>x&&x.id!==r.id);const sides=linked.length?`<hr class="print-divider"><h2>Accompagnements</h2>${linked.map((side,i)=>`<div class="print-side-recipe">${i?'<hr class="print-divider">':''}<h2>${esc(side.title)}</h2><p class="print-recipe-meta">${hgPrintRecipeMeta(side,p)}</p>${hgPrintRecipeColumns(side,p,false)}</div>`).join('')}`:'';const body=`<h1>${esc(r.title)}</h1><p class="print-recipe-meta">${hgPrintRecipeMeta(r,p)}</p>${hgPrintRecipeColumns(r,p,true)}${sides}`;printDocument(r.title,body)}
$('#printPlan').onclick=()=>{const week=plan.filter(x=>x.date>=currentWeekStart&&x.date<=addDaysISO(currentWeekStart,6));if(!week.length)return alert('Aucun planning.');const body=`<h1>Calendrier culinaire — ${esc(weekLabel(currentWeekStart))}</h1>${days.map((d,i)=>{const date=addDaysISO(currentWeekStart,i),ms=week.filter(x=>x.date===date);return ms.length?`<div class="day"><h2>${esc(dateLabel(date))}</h2>${slots.map(slot=>{const matches=ms.filter(x=>x.slot===slot);return matches.length?`<div class="print-meal"><div class="print-meal-label">${esc(slotLabel(slot))}${mealPeople(date,slot)?` — ${mealPeople(date,slot)} pers.`:''}</div><div>${matches.map(m=>{const sides=[...new Set(m.complementRecipeIds||[])].map(id=>recipes.find(x=>x.id===id)).filter(Boolean);return `<div class="print-main">${m.role?`${esc(m.role)} · `:''}${esc(m.isLeftover?(m.leftoverIdea||m.recipe.title):m.recipe.title)}</div>${sides.map(side=>`<div class="print-side">↳ ${esc(side.title)}</div>`).join('')}`}).join('')}</div></div>`:''}).join('')}</div>`:''}).join('')}`;printDocument('Planning',body)};
// Carte gastronomique : lecture seule du planning courant.
$('#printGourmet').onclick=async()=>{
 const week=plan.filter(x=>x.date>=currentWeekStart&&x.date<=addDaysISO(currentWeekStart,6));
 const start=currentWeekStart, button=$('#printGourmet');button.disabled=true;
 try{
 const rows=await Promise.all(days.map(async(d,i)=>{
 const date=addDaysISO(start,i),ms=week.filter(x=>x.date===date);
 const meals=await Promise.all(((ms.length||['Matin','Midi','Soir'].some(slot=>String(mealNote(date,slot)||'').trim()))?[...(ms.some(m=>m.slot==='Matin')||String(mealNote(date,'Matin')||'').trim()?['Matin',...(ms.some(m=>m.slot==='Midi')||String(mealNote(date,'Midi')||'').trim()?['Midi']:[])]:['Midi']),'Soir']:[]).map(async slot=>{
 const entries=await Promise.all(ms.filter(m=>m.slot===slot).map(async m=>{
 const r=recipes.find(x=>x.id===m.recipe.id)||m.recipe;
 const sides=[...new Set(m.complementRecipeIds||[])].map(id=>recipes.find(x=>x.id===id)).filter(Boolean);
 return `<div class="hg-gourmet-dish"><div><strong>${esc(m.isLeftover?(m.leftoverIdea||r.title):r.title)}</strong>${sides.length?`<em>accompagné de ${sides.map(x=>esc(x.title)).join(' · ')}</em>`:''}</div></div>`;
 }));const note=String(mealNote(date,slot)||'').trim();return `<section><small>${esc(slotLabel(slot))}</small>${entries.length?entries.join(''):note?'':`<em class="hg-empty">Pas de repas prévu ce ${slotLabel(slot).toLowerCase()}.</em>`}${note?`<em class="hg-gourmet-note">${entries.length?'avec ':''}${esc(note)}</em>`:''}</section>`;
 }));return `<article><h3>${esc(dateLabel(date))}</h3><div class="hg-gourmet-meals">${meals.length?meals.join(''):'<em class="hg-empty">Pas de repas prévu ce jour.</em>'}</div></article>`;
 }));
 const css=`<style>
 @import url('https://fonts.googleapis.com/css2?family=Great+Vibes&family=Libre+Baskerville:ital,wght@0,400;0,700;1,400&display=swap');
 #hgPrintRoot .hg-gourmet{box-sizing:border-box;width:100%;max-width:190mm;height:273mm;margin:auto;padding:3mm 4mm;border:3px double #ad9562;border-radius:3mm;background:#fdfaf2;color:#234b35;font-family:'Libre Baskerville',Georgia,serif;text-align:center;display:grid;grid-template-rows:35mm repeat(7,minmax(0,1fr)) 13mm;line-height:1.18}
 #hgPrintRoot .hg-gourmet .hg-menu-head{display:grid;grid-template-columns:27mm minmax(0,1fr) 27mm;align-items:center;gap:2mm;background:none;color:inherit;position:static;padding:0 0 2mm;margin:0}
 #hgPrintRoot .hg-menu-head img{width:27mm;height:27mm;object-fit:contain;border-radius:4mm}
 #hgPrintRoot .hg-gourmet h1{font-family:'Great Vibes','URW Chancery L','Apple Chancery',cursive;font-size:29pt;font-weight:400;line-height:1.12;color:#234b35;margin:0;white-space:nowrap}
 #hgPrintRoot .hg-gourmet h2{font-family:inherit;font-size:10.5pt;margin:2mm 0 0;color:#234b35}
 #hgPrintRoot .hg-gourmet p{font-size:10pt;margin:1mm 0;color:#80683e}
 #hgPrintRoot .hg-gourmet article{position:relative;border-top:1px solid #ad9562;padding:1.4mm 0 1mm;min-height:0;display:flex;flex-direction:column;justify-content:flex-start;box-sizing:border-box}
 #hgPrintRoot .hg-gourmet article::before,#hgPrintRoot .hg-menu-foot::before{content:'✦';position:absolute;top:-2.1mm;left:50%;transform:translateX(-50%);background:#fdfaf2;color:#a48742;padding:0 1.5mm;font-size:10pt;line-height:1}
 #hgPrintRoot .hg-gourmet h3{font-family:inherit;font-size:11pt;text-transform:uppercase;color:#234b35;margin:0 0 1mm}
 #hgPrintRoot .hg-gourmet-meals{display:flex;justify-content:center;flex:1;min-height:0;align-items:stretch;gap:0}
 #hgPrintRoot .hg-gourmet-meals section{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;position:relative;padding:4mm 2mm 0;margin:0;border:0;background:none}
 #hgPrintRoot .hg-gourmet-meals section+section{border-left:1px solid #d8c9a6}
 #hgPrintRoot .hg-gourmet small{position:absolute;top:0;left:0;right:0;color:#80683e;font-size:10pt;font-style:italic;font-weight:bold}
 #hgPrintRoot .hg-gourmet-dish{font-size:11pt;line-height:1.15;overflow-wrap:anywhere}
 #hgPrintRoot .hg-gourmet-dish strong{font-weight:700;font-style:italic}
 #hgPrintRoot .hg-gourmet-dish em,#hgPrintRoot .hg-gourmet-note{display:block;font-size:10pt;font-weight:normal;margin-top:.7mm;line-height:1.12;overflow-wrap:anywhere}
 #hgPrintRoot .hg-empty{color:#827b69;font-size:10pt;align-self:center}
 #hgPrintRoot .hg-gourmet .hg-menu-foot{position:relative;background:none;border-top:1px solid #ad9562;color:#234b35;font:23pt 'Great Vibes','URW Chancery L','Apple Chancery',cursive;padding:2mm 0 0;margin:0;display:flex;justify-content:center;align-items:center;gap:5mm}
 #hgPrintRoot .hg-menu-foot span{color:#a48742;font:16pt Georgia,serif}
 #hgPrintRoot .hg-gourmet section:has(.hg-gourmet-dish:nth-of-type(2)) .hg-gourmet-dish{font-size:9pt}
 #hgPrintRoot .hg-gourmet section:has(.hg-gourmet-dish:nth-of-type(2)) .hg-gourmet-dish em{font-size:8pt;margin-top:0}
 @media print{#hgPrintRoot .hg-gourmet{height:273mm;print-color-adjust:exact;-webkit-print-color-adjust:exact;break-inside:avoid}#hgPrintRoot .hg-gourmet article{break-inside:avoid}}
 @media screen and (max-width:650px){#hgPrintRoot .hg-gourmet{min-width:175mm}}
 </style>`;
 printDocument('Menu gourmand',`${css}<div class="hg-gourmet"><div class="hg-menu-head"><img src="icon-hg-2970-192.png" alt="SZ"><div><h1>Herbier Gourmand</h1><p><i>Les plaisirs de notre table</i></p><h2>Notre semaine gourmande — ${esc(weekLabel(start))}</h2></div><img src="data:image/png;base64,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" alt="Fourchette et couteau"></div>${rows.join('')}<div class="hg-menu-foot"><span>❧</span>Bon appétit !<span>❧</span></div></div>`);
 }finally{button.disabled=false;}
};
$('#printShopping').onclick=()=>{if(!shopping.length)return alert('Liste vide.');const grouped={};sortedShopping().forEach(x=>(grouped[shoppingGroupKey(x)]??=[]).push(x));printDocument('Courses',`<h1>Liste de courses</h1>${Object.entries(grouped).map(([g,items])=>`<div class="day"><h2>${esc(g)}</h2><ul>${items.map(x=>`<li>☐ ${esc(x.name)}${x.qty?` — ${Math.round(x.qty*100)/100} ${esc(x.unit)}`:''}${shoppingGroupMode==='store'&&x.aisle?` <small>(${esc(x.aisle)})</small>`:''}</li>`).join('')}</ul></div>`).join('')}`)};
// Stock anti-gaspillage
function stockLocations(){try{const a=JSON.parse(hgGet(stockLocationStore)||'null');if(Array.isArray(a)&&a.length)return a}catch{}return ['Frigo','Congélateur','Garde-manger','Cave']}
function saveStockLocations(a){hgSet(stockLocationStore,JSON.stringify([...new Set(a.filter(Boolean))]));markDirty()}
function knownAisles(){const set=new Set(['Fruits et légumes','Boucherie','Poissonnerie','Produits laitiers','Épicerie','Surgelés']);try{Object.values(aisleOrders()||{}).flat().forEach(x=>x&&set.add(x))}catch{}shopping.forEach(x=>x.aisle&&set.add(x.aisle));return [...set].sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}))}
function produceStockProducts(){return (produceItems||[]).map(p=>({name:p.name,group:/fruit/i.test(p.category||'')?'Fruit':/l[eé]gume/i.test(p.category||'')?'Légume':(p.category||''),aisle:'Fruits et légumes',alias:'',source:'produce'}))}
// Phase B : lecture seule du Catalogue maître pour les propositions du Stock.
// Aucun ajout ni correction automatique dans le Catalogue ou dans le Stock existant.
function catalogStockProducts(){try{const rows=JSON.parse(hgGet('hg-ingredient-catalog-v1')||'[]');return Array.isArray(rows)?rows.filter(p=>p&&String(p.name||'').trim()).map(p=>({name:String(p.name).trim(),group:p.group||'',aisle:p.aisle||'',alias:stockProducts.find(x=>norm(x.name)===norm(p.name))?.alias||'',catalogId:p.id,source:'catalog'})):[]}catch(e){console.warn('Catalogue indisponible pour le Stock',e);return []}}
function mergedStockProducts(){const map=new Map();[...produceStockProducts(),...stockProducts,...catalogStockProducts()].forEach(p=>{const k=norm(p.name);if(k)map.set(k,{...(map.get(k)||{}),...p})});return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name,'fr',{sensitivity:'base'}))}
function saveStock(){hgSet(stockStore,JSON.stringify(stock));markDirty();renderStock()}
function saveStockProducts(){hgSet(stockProductStore,JSON.stringify(stockProducts));markDirty()}
 
// Harmonisation Stock validée : 14 articles, sans modifier le Catalogue ni les autres rubriques.
const STOCK_HARMONISATION_KEY='hg-stock-harmonisation-2981164';
const STOCK_HARMONISATION_ROWS=[{"id":"01123ff4-939f-497f-a91b-e111eddee166","oldName":"Viande haché ","name":"Viande hachée de bœuf","aisle":"Boucherie","group":"Bœuf"},{"id":"190726aa-cc2e-4b5c-a7cd-605303b863ab","oldName":"Bourrata","name":"Burrata","aisle":"Laiterie","group":"Produits laitiers"},{"id":"28e2f139-16de-4b1d-81ba-92a16a0da10a","oldName":"Salade","name":"Salade","aisle":"Herbes fraîches / Salades","group":"Salades"},{"id":"551686c0-f535-467e-842b-c9f2d9f259ea","oldName":"Vin blanc","name":"Vin blanc","aisle":"Vin","group":"Vins blancs"},{"id":"e680b984-5093-4499-83d8-e0d7d598eb6f","oldName":"Chêvre frais","name":"Chèvre frais","aisle":"Laiterie","group":"Produits laitiers"},{"id":"44006702-0429-48ee-9571-7b97b889159f","oldName":"Feta","name":"Feta","aisle":"Laiterie","group":"Produits laitiers"},{"id":"8274383f-28e0-4f94-ac68-6047554b2938","oldName":"Fondue","name":"Fondue","aisle":"Laiterie","group":"Produits laitiers"},{"id":"927f40ca-74bd-4128-93a6-f2e7ebdb3844","oldName":"Jambon cuit","name":"Jambon cuit","aisle":"Boucherie","group":"Charcuterie"},{"id":"95f59c61-1556-4587-995e-1f79725a21ca","oldName":"Jambon cru","name":"Jambon cru","aisle":"Boucherie","group":"Charcuterie"},{"id":"28344d3d-e720-4229-af96-0e66d7a8da43","oldName":"Lard fumé","name":"Lard fumé","aisle":"Boucherie","group":"Charcuterie"},{"id":"b867d630-b0ff-4037-bc70-6c089641fb8a","oldName":"Courge musquée","name":"Courge musquée","aisle":"Légume","group":"Légumes"},{"id":"c83e5003-3a14-447e-9507-3204d0b64156","oldName":"Pâte à gâteau rectangulaire ","name":"Pâte à gâteau rectangulaire","aisle":"Produits frais","group":"Gâteaux / Gratins"},{"id":"5e9fcea4-f2c4-4596-b4cd-12e73856e3a7","oldName":"Ricotta","name":"Ricotta","aisle":"Laiterie","group":"Produits laitiers"},{"id":"62c4f926-90b5-4670-8465-d6444dcdae80","oldName":"Yoghourt grecque ","name":"Yoghourt grec","aisle":"Laiterie","group":"Produits laitiers"}];
async function harmoniseValidatedStock(){
  if(hgGet(STOCK_HARMONISATION_KEY)==='done')return;
  let entries,products;
  try{
    entries=JSON.parse(hgGet(stockStore)||'[]');
    products=JSON.parse(hgGet(stockProductStore)||'[]');
    if(!Array.isArray(entries)||!Array.isArray(products))return;
  }catch(e){console.warn('Harmonisation Stock non appliquée : données illisibles',e);return}
  // Sécurité : 14 lignes Stock et 13 fiches Produits du Stock correspondantes.
  // Courge musquée n'a pas de fiche produit dans la sauvegarde ; 'Jambon' est distinct.
  const matches=STOCK_HARMONISATION_ROWS.filter(r=>entries.some(e=>e.id===r.id&&
    (e.name===r.oldName||e.name===r.name)));
  const pMatches=STOCK_HARMONISATION_ROWS.filter(r=>products.some(p=>
    (p.name||'').trim()===r.oldName.trim()||(p.name||'')===r.name));
  if(matches.length!==14||pMatches.length!==13){
    console.warn('Harmonisation Stock reportée : données différentes de la sauvegarde validée',
      matches.length,pMatches.length);return;
  }
  const changedEntries=entries.map(e=>{
    const r=STOCK_HARMONISATION_ROWS.find(x=>x.id===e.id);
    return r?{...e,name:r.name,aisle:r.aisle,group:r.group}:e;
  });
  const changedProducts=products.map(p=>{
    const r=STOCK_HARMONISATION_ROWS.find(x=>(p.name||'').trim()===x.oldName.trim()||
      (p.name||'')===x.name);
    return r?{...p,name:r.name,aisle:r.aisle,group:r.group}:p;
  });
  // Conserver la copie originale pour permettre un retour en arrière.
  await hgSet('hg-stock-before-harmonisation-2981164',
    JSON.stringify({stock:entries,stockProducts:products}));
  await hgSet(stockStore,JSON.stringify(changedEntries));
  await hgSet(stockProductStore,JSON.stringify(changedProducts));
  await hgSet(STOCK_HARMONISATION_KEY,'done');
}

// Rattrapage unique du test Wampel-Pampel déjà renommé avant l'historique.
// Limité aux noms exacts 4/5 et au seul article 6 du Catalogue ; aucun rapprochement flou.
function repairWampelRename3010(){
 const flag='hg-wampel-rename-repair-3010';if(hgGet(flag)==='done')return;
 let catalog=[];try{catalog=JSON.parse(hgGet('hg-ingredient-catalog-v1')||'[]')}catch{return}
 const current=catalog.filter(x=>norm(x.name)===norm('Wampel-Pampel 6'));
 if(current.length!==1||catalog.some(x=>['wampel-pampel 4','wampel-pampel 5'].includes(norm(x.name))))return;
 const id=current[0].id,oldNames=new Set([norm('Wampel-Pampel 4'),norm('Wampel-Pampel 5')]);
 let changed=false;
 for(const store of [stockStore,stockProductStore,shoppingStore]){
  let rows;try{rows=JSON.parse(hgGet(store)||'[]')}catch{continue}
  if(!Array.isArray(rows))continue;
  let touched=false;
  for(const row of rows)if(row&&(String(row.catalogId||'')===String(id)||(!row.catalogId&&oldNames.has(norm(row.name))))){row.name=current[0].name;if(store!==stockProductStore)row.catalogId=id;touched=true}
  if(touched){hgSet(store,JSON.stringify(rows));changed=true}
 }
 let history={};try{history=JSON.parse(hgGet('hg-catalog-rename-history-v3010')||'{}')||{}}catch{}
 history[String(id)]=[...new Set([...(history[String(id)]||[]),'Wampel-Pampel 4','Wampel-Pampel 5'])];
 hgSet('hg-catalog-rename-history-v3010',JSON.stringify(history));hgSet(flag,'done');
 if(changed)console.info('Renommage du test Wampel-Pampel réconcilié avec le Catalogue');
}
function initStock(){try{stock=JSON.parse(hgGet(stockStore)||'[]')||[];stockProducts=JSON.parse(hgGet(stockProductStore)||'[]')||[]}catch{stock=[];stockProducts=[]}renderStock()}
function fillStockSelect(field,values,current='',other=false){if(!field)return;const clean=[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}));if(field.tagName==='INPUT'){const listId=field.getAttribute('list'),list=listId&&document.getElementById(listId);if(list)list.innerHTML=clean.map(v=>`<option value="${esc(v)}"></option>`).join('');field.value=current||'';return}field.innerHTML='<option value="">Choisir…</option>'+clean.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('')+(other?'<option value="__other__">Autre…</option>':'');if(current&&!clean.includes(current)){const o=document.createElement('option');o.value=current;o.textContent=current;field.insertBefore(o,other?field.lastElementChild:null)}field.value=current||''}
function productForStockName(name){return mergedStockProducts().find(p=>norm(p.name)===norm(name))}
function refreshStockProductFields(){const p=productForStockName($('#stockProduct').value);if(!p)return;fillStockSelect($('#stockGroup'),[...new Set(mergedStockProducts().map(x=>x.group).filter(Boolean))].sort(),p.group||'',true);fillStockSelect($('#stockAisle'),knownAisles(),p.aisle||'',true);$('#stockSearchAlso').value=p.alias||''}
function openStock(id=''){const x=stock.find(i=>i.id===id),products=mergedStockProducts();$('#stockDialogTitle').textContent=x?'Modifier le stock':'Ajouter au stock';$('#stockId').value=x?.id||'';fillStockSelect($('#stockProduct'),products.map(p=>p.name),x?.name||'');fillStockSelect($('#stockLocation'),stockLocations(),x?.location||'',true);fillStockSelect($('#stockGroup'),[...new Set(products.map(p=>p.group).filter(Boolean))].sort(),x?.group||'',true);fillStockSelect($('#stockAisle'),knownAisles(),x?.aisle||'',true);$('#stockSearchAlso').value=x?.alias||'';$('#deleteStock').classList.toggle('hidden',!x);$('#stockDialog').showModal()}
function renderStock(){const list=$('#stockList');if(!list)return;const sorted=[...stock].sort((a,b)=>a.name.localeCompare(b.name,'fr',{sensitivity:'base'}));$('#stockCount').textContent=`${stock.length} produit${stock.length>1?'s':''}`;list.innerHTML=sorted.map(x=>`<div class="stock-row"><input type="checkbox" data-stock-check="${esc(x.id)}" ${x.checked?'checked':''} aria-label="Sélectionner ${esc(x.name)}"><button type="button" class="stock-name" data-stock-edit="${esc(x.id)}">${esc(x.name)}</button><span class="stock-place">${esc(x.location||'À définir')}</span><button type="button" class="stock-delete-inline" data-stock-remove="${esc(x.id)}" aria-label="Supprimer ${esc(x.name)} du Stock" title="Supprimer du Stock">✕</button></div>`).join('')||'<p class="muted">Le stock est vide.</p>';$$('[data-stock-check]').forEach(c=>c.onchange=()=>{const x=stock.find(i=>i.id===c.dataset.stockCheck);if(x)x.checked=c.checked;hgSet(stockStore,JSON.stringify(stock));updateStockSearchButton()});$$('[data-stock-edit]').forEach(b=>b.onclick=()=>openStock(b.dataset.stockEdit));$$('[data-stock-remove]').forEach(b=>b.onclick=()=>{const id=b.dataset.stockRemove;const item=stock.find(x=>x.id===id);if(item&&confirm(`Supprimer « ${item.name} » du Stock uniquement ?`)){stock=stock.filter(x=>x.id!==id);saveStock();}});updateStockSearchButton()}
function updateStockSearchButton(){const n=stock.filter(x=>x.checked).length,b=$('#stockRecipeSearch');if(!b)return;b.disabled=!n;b.textContent=n?`🔎 Chercher dans les recettes (${n})`:'🔎 Chercher dans les recettes'}
function handleStockOther(field,label){if(field.tagName==='INPUT'){if(label==='lieu'&&field.value.trim()&&!stockLocations().some(x=>norm(x)===norm(field.value))){const a=stockLocations();a.push(field.value.trim());saveStockLocations(a)}return}if(field.value!=='__other__')return;const v=prompt(`Nouveau ${label} :`)?.trim();if(!v){field.value='';return}const o=document.createElement('option');o.value=v;o.textContent=v;field.insertBefore(o,field.lastElementChild);field.value=v;if(label==='lieu'){const a=stockLocations();a.push(v);saveStockLocations(a)}}
function stockListValues(kind){
  if(kind==='location')return stockLocations();
  if(kind==='group')return [...new Set([...mergedStockProducts().map(x=>x.group),...stock.map(x=>x.group)].filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}));
  if(kind==='aisle')return [...new Set([...knownAisles(),...stock.map(x=>x.aisle)].filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}));
  return mergedStockProducts().map(x=>x.name);
}
function renderStockListManager(){
  const kind=$('#stockListKind')?.value||'product',sel=$('#stockListValue');if(!sel)return;
  const values=stockListValues(kind);sel.innerHTML=values.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('')||'<option value="">Aucun élément</option>';
  updateStockListManagerState();
}
function updateStockListManagerState(){
  const kind=$('#stockListKind')?.value||'product',value=$('#stockListValue')?.value||'',note=$('#stockListSourceNote');
  const produce=kind==='product'&&value&&produceStockProducts().some(p=>norm(p.name)===norm(value));
  if(note){note.classList.toggle('hidden',!produce);note.textContent=produce?'Ce nom vient de Végétaux & Dérivés. Il se modifie dans cette rubrique afin de garder une seule écriture de référence.':''}
  if($('#renameStockListValue'))$('#renameStockListValue').disabled=!value||produce;
  if($('#deleteStockListValue'))$('#deleteStockListValue').disabled=!value||produce;
}
function openStockProducts(){renderStockListManager();$('#stockProductDialog').showModal()}
function renameStockListValue(){
  const kind=$('#stockListKind').value,old=$('#stockListValue').value;if(!old)return;
  if(kind==='product'&&produceStockProducts().some(p=>norm(p.name)===norm(old)))return alert('Ce nom vient de Végétaux & Dérivés. Modifie-le dans cette rubrique.');
  const asked=prompt('Nouveau nom :',old);if(asked===null)return;const neu=asked.trim();if(!neu||norm(neu)===norm(old))return;
  if(stockListValues(kind).some(v=>norm(v)===norm(neu)))return alert('Cet élément existe déjà.');
  if(kind==='location'){
    saveStockLocations(stockLocations().map(v=>norm(v)===norm(old)?neu:v));stock.forEach(x=>{if(norm(x.location)===norm(old))x.location=neu});
  }else if(kind==='group'){
    stockProducts.forEach(x=>{if(norm(x.group)===norm(old))x.group=neu});stock.forEach(x=>{if(norm(x.group)===norm(old))x.group=neu});saveStockProducts();
  }else if(kind==='aisle'){
    stockProducts.forEach(x=>{if(norm(x.aisle)===norm(old))x.aisle=neu});stock.forEach(x=>{if(norm(x.aisle)===norm(old))x.aisle=neu});shopping.forEach(x=>{if(norm(x.aisle)===norm(old))x.aisle=neu});
    const all=aisleOrders();Object.keys(all).forEach(store=>all[store]=(all[store]||[]).map(v=>norm(v)===norm(old)?neu:v));saveAisleOrders(all);saveShopping();saveStockProducts();
  }else{
    stockProducts.forEach(x=>{if(norm(x.name)===norm(old))x.name=neu});stock.forEach(x=>{if(norm(x.name)===norm(old))x.name=neu});saveStockProducts();
  }
  hgSet(stockStore,JSON.stringify(stock));markDirty();renderStock();renderStockListManager();$('#stockListValue').value=neu;updateStockListManagerState();
}
function deleteStockListValue(){
  const kind=$('#stockListKind').value,value=$('#stockListValue').value;if(!value)return;
  if(kind==='product'&&produceStockProducts().some(p=>norm(p.name)===norm(value)))return alert('Ce nom vient de Végétaux & Dérivés. Modifie-le dans cette rubrique.');
  const used=kind==='location'?stock.filter(x=>norm(x.location)===norm(value)).length:kind==='group'?stock.filter(x=>norm(x.group)===norm(value)).length:kind==='aisle'?stock.filter(x=>norm(x.aisle)===norm(value)).length:stock.filter(x=>norm(x.name)===norm(value)).length;
  const extra=used?`\n\n${used} élément${used>1?'s':''} du stock l’utilise${used>1?'nt':''}. ${kind==='product'?'Ces lignes seront supprimées.':'La valeur sera effacée de ces lignes.'}`:'';
  if(!confirm(`Supprimer « ${value} » ?${extra}`))return;
  if(kind==='location'){
    saveStockLocations(stockLocations().filter(v=>norm(v)!==norm(value)));stock.forEach(x=>{if(norm(x.location)===norm(value))x.location=''})
  }else if(kind==='group'){
    stockProducts.forEach(x=>{if(norm(x.group)===norm(value))x.group=''});stock.forEach(x=>{if(norm(x.group)===norm(value))x.group=''});saveStockProducts();
  }else if(kind==='aisle'){
    stockProducts.forEach(x=>{if(norm(x.aisle)===norm(value))x.aisle=''});stock.forEach(x=>{if(norm(x.aisle)===norm(value))x.aisle=''});shopping.forEach(x=>{if(norm(x.aisle)===norm(value))x.aisle='Rayon à définir'});
    const all=aisleOrders();Object.keys(all).forEach(store=>all[store]=(all[store]||[]).filter(v=>norm(v)!==norm(value)));saveAisleOrders(all);saveShopping();saveStockProducts();
  }else{
    stockProducts=stockProducts.filter(x=>norm(x.name)!==norm(value));stock=stock.filter(x=>norm(x.name)!==norm(value));saveStockProducts();
  }
  hgSet(stockStore,JSON.stringify(stock));markDirty();renderStock();renderStockListManager();
}
if($('#addStock'))$('#addStock').onclick=()=>openStock();if($('#closeStockDialog'))$('#closeStockDialog').onclick=()=>$('#stockDialog').close();if($('#stockProduct'))$('#stockProduct').onchange=refreshStockProductFields;if($('#stockLocation'))$('#stockLocation').onchange=()=>handleStockOther($('#stockLocation'),'lieu');if($('#stockGroup'))$('#stockGroup').onchange=()=>handleStockOther($('#stockGroup'),'groupe');if($('#stockAisle'))$('#stockAisle').onchange=()=>handleStockOther($('#stockAisle'),'rayon');
if($('#stockForm'))$('#stockForm').onsubmit=e=>{e.preventDefault();const id=$('#stockId').value,name=$('#stockProduct').value;if(!name)return;const item={id:id||uid(),name,location:$('#stockLocation').value,group:$('#stockGroup').value,aisle:$('#stockAisle').value,alias:$('#stockSearchAlso').value.trim(),checked:false};const linkedProduct=productForStockName(name);if(linkedProduct?.catalogId)item.catalogId=linkedProduct.catalogId;const old=stock.find(x=>x.id===id);if(old){item.checked=old.checked;if(!item.catalogId&&norm(old.name)===norm(name))item.catalogId=old.catalogId||'';Object.assign(old,item)}else stock.push(item);const p=linkedProduct;if(!p||!['produce','catalog'].includes(p.source)){const i=stockProducts.findIndex(x=>norm(x.name)===norm(name)),def={name,group:item.group,aisle:item.aisle,alias:item.alias};if(i>=0)stockProducts[i]=def;else stockProducts.push(def);saveStockProducts()}saveStock();$('#stockDialog').close()};
if($('#deleteStock'))$('#deleteStock').onclick=()=>{const id=$('#stockId').value;if(id&&confirm('Supprimer ce produit du stock ?')){stock=stock.filter(x=>x.id!==id);saveStock();$('#stockDialog').close()}};
function printStockGrouped(kind){
  if(!stock.length)return alert('Le stock est vide.');
  const field=kind==='group'?'group':'aisle',label=kind==='group'?'Catégorie':'Rayon';
  const groups={};
  [...stock].sort((a,b)=>a.name.localeCompare(b.name,'fr',{sensitivity:'base'})).forEach(x=>{const key=(x[field]||'Non défini').trim()||'Non défini';(groups[key]??=[]).push(x)});
  const entries=Object.entries(groups).sort((a,b)=>a[0].localeCompare(b[0],'fr',{sensitivity:'base'}));
  const title=kind==='group'?'Stock des réserves – groupées par type':'Stock des réserves – groupées par rayon';
  printDocument(title,`<style>.stock-print{font:11px/1.15 Arial,sans-serif}.stock-print h1{font-family:Georgia,serif;font-size:19px;margin:0 0 2px}.stock-print .count{margin:0 0 5px;color:#666}.stock-print .stock-group{display:grid;grid-template-columns:120px 1fr;border-top:1px solid #bbb;padding:2px 0;break-inside:avoid}.stock-print .stock-group:last-child{border-bottom:1px solid #bbb}.stock-print h2{font:700 11px/1.15 Arial,sans-serif;margin:0;padding:1px 8px 1px 0}.stock-print ul{list-style:none;margin:0;padding:0}.stock-print li{margin:0;padding:1px 0 1px 10px;position:relative}.stock-print li:before{content:'•';position:absolute;left:0}</style><div class="stock-print"><h1>${title}</h1><p class="count">${stock.length} produit${stock.length>1?'s':''}</p>${entries.map(([g,items])=>`<section class="stock-group"><h2>${esc(g)} :</h2><ul>${items.map(x=>`<li>${esc(x.name)}</li>`).join('')}</ul></section>`).join('')}</div>`);
  $('#stockPrintDialog').close();
}
if($('#printStock'))$('#printStock').onclick=()=>$('#stockPrintDialog').showModal();if($('#closeStockPrint'))$('#closeStockPrint').onclick=()=>$('#stockPrintDialog').close();if($('#printStockByGroup'))$('#printStockByGroup').onclick=()=>printStockGrouped('group');if($('#printStockByAisle'))$('#printStockByAisle').onclick=()=>printStockGrouped('aisle');
if($('#manageStockProducts'))$('#manageStockProducts').onclick=openStockProducts;if($('#closeStockProducts'))$('#closeStockProducts').onclick=()=>$('#stockProductDialog').close();
if($('#stockListKind'))$('#stockListKind').onchange=renderStockListManager;if($('#stockListValue'))$('#stockListValue').onchange=updateStockListManagerState;if($('#renameStockListValue'))$('#renameStockListValue').onclick=renameStockListValue;if($('#deleteStockListValue'))$('#deleteStockListValue').onclick=deleteStockListValue;
if($('#stockRecipeSearch'))$('#stockRecipeSearch').onclick=()=>{const selected=stock.filter(x=>x.checked);$('#stockSearchSummary').textContent=selected.map(x=>x.name).join(' · ');$('#stockSearchDialog').showModal()};if($('#closeStockSearch'))$('#closeStockSearch').onclick=()=>$('#stockSearchDialog').close();if($('#stockSearchAll'))$('#stockSearchAll').onclick=()=>runStockRecipeSearch('all');if($('#stockSearchAny'))$('#stockSearchAny').onclick=()=>runStockRecipeSearch('any');

function loadSaved(){try{const s=JSON.parse(hgGet(planStore)||hgGet('hg-plan-v26')||'null');if(s){currentWeekStart=s.weekStart||hgGet(weekStore)||mondayISO(new Date());plan=(s.items||[]).map(x=>{const date=x.date||addDaysISO(currentWeekStart,Number(x.dayIndex)||0);return{uid:x.uid||uid(),date,slot:x.slot,people:(Number(x.people)>=1&&Number(x.people)<=10?Number(x.people):(Number(s.people)>=1&&Number(s.people)<=10?Number(s.people):null)),role:x.role||'',notes:x.notes||'',preparePreviousDay:Boolean(x.preparePreviousDay),isLeftover:Boolean(x.isLeftover),leftoverSourceDate:x.leftoverSourceDate||'',leftoverPortions:Number(x.leftoverPortions)||0,leftoverIdea:x.leftoverIdea||'',complementRecipeIds:Array.isArray(x.complementRecipeIds)?x.complementRecipeIds:[],recipe:recipes.find(r=>r.id===x.id)}}).filter(x=>x.recipe)}shopping=(JSON.parse(hgGet(shoppingStore)||hgGet('hg-shopping-v26')||hgGet('hg-shopping')||'[]')||[]).map(normalizeShoppingItem);consolidateShopping();hgSet(shoppingStore,JSON.stringify(shopping))}catch(e){console.error(e)}publishMaVieShoppingStatus();hgSet(weekStore,currentWeekStart);renderDaySlotChoices();renderPlan();renderShopping()}

// Sauvegarde et transfert entre appareils
let pendingDataImport = null;
function herbierStorageSnapshot(){
  const data={};
  for(const [key,value] of hgAllEntries()){
    if(key && key.startsWith('hg-') && key!==EMERGENCY_BACKUP_KEY) data[key]=value;
  }
  // Garantit que les collections actuellement chargées figurent dans la sauvegarde.
  data[recipeStore]=JSON.stringify(recipes);
  if(typeof restaurants!=='undefined' && Array.isArray(restaurants)) data[restaurantStore]=JSON.stringify(restaurants);
  if(typeof producers!=='undefined' && Array.isArray(producers)) data[producerStore]=JSON.stringify(producers);
  if(typeof herbs!=='undefined' && Array.isArray(herbs)) data[herbStore]=JSON.stringify(herbs);
  if(typeof produceItems!=='undefined' && Array.isArray(produceItems)) data[produceStore]=JSON.stringify(produceItems);
  return {format:'HerbierGourmandBackup',formatVersion:1,appVersion:APP_VERSION,exportedAt:new Date().toISOString(),data};
}
function downloadTextFile(filename,text){
  const blob=new Blob([text],{type:'application/json;charset=utf-8'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function backupStamp(d=new Date()){
  const pad=n=>String(n).padStart(2,'0');
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}`;
}
function backupFilename(){return `Herbier-Gourmand_${backupStamp()}.hgbak`;}
function backupDeviceLabel(){
  const ua=navigator.userAgent||'';
  if(/Android|iPhone|iPad|Mobile/i.test(ua))return 'Smartphone';
  if(/Windows|Macintosh|Linux x86_64/i.test(ua))return 'Notebook';
  return 'Appareil';
}
function renderLastDeviceAction(){
  const el=$('#lastDeviceAction');if(!el)return;
  const value=hgGet(LAST_DEVICE_ACTION_KEY);
  el.textContent=value?`Dernière action : ${value}`:'';
}
function rememberLastDeviceAction(kind,filename){
  if(!filename)return;
  hgSet(LAST_DEVICE_ACTION_KEY,`${kind} ${filename}`);
  renderLastDeviceAction();
}
renderLastDeviceAction();
function backupMeta(){try{return JSON.parse(hgGet(BACKUP_META_KEY)||'null')}catch{return null}}
function updateBackupReminder(){
  const el=$('#backupReminder');if(!el)return;
  const meta=backupMeta(),changes=Number(hgGet(CHANGE_COUNTER_KEY)||0);
  if(!meta){el.textContent='Conseil : crée une première sauvegarde et range-la dans ton dossier OneDrive.';return}
  const when=new Date(meta.at).toLocaleString('fr-FR');
  el.textContent=`Dernière sauvegarde : ${when}${changes?` · ${changes} modification${changes>1?'s':''} depuis`:''}.`;
}
function registerProtectedChange(){
  const n=Number(hgGet(CHANGE_COUNTER_KEY)||0)+1;
  hgSet(CHANGE_COUNTER_KEY,String(n));updateBackupReminder();
}
function markBackupCreated(filename){
  hgSet(BACKUP_META_KEY,JSON.stringify({at:new Date().toISOString(),filename}));
  hgSet(CHANGE_COUNTER_KEY,'0');clearDirty();updateBackupReminder();
}
function createEmergencyCheckpoint(reason='opération sensible'){
  const snapshot=herbierStorageSnapshot();
  const record={reason,createdAt:new Date().toISOString(),snapshot};
  hgSet(EMERGENCY_BACKUP_KEY,JSON.stringify(record));
  return snapshot;
}
async function exportBackupNow(){
  try{
    const backup=herbierStorageSnapshot();if(window.hgMediaExport)backup.media=await window.hgMediaExport();const filename=backupFilename(),text=JSON.stringify(backup,null,2);
    if(typeof window.showSaveFilePicker==='function'){
      try{
        const handle=await window.showSaveFilePicker({
          suggestedName:filename,
          types:[{description:'Sauvegarde Herbier Gourmand',accept:{'application/json':['.hgbak']}}]
        });
        const writable=await handle.createWritable();
        await writable.write(text);
        await writable.close();
        markBackupCreated(filename);
        $('#dataTransferStatus').textContent=`Sauvegarde exportée : ${filename} · ${backupDeviceLabel()} · ${new Date().toLocaleString('fr-CH')}`;
        rememberLastDeviceAction('Export',filename);
        return true;
      }catch(e){
        if(e?.name==='AbortError'){
          $('#dataTransferStatus').textContent='Export annulé.';
          return false;
        }
        console.warn('Enregistrer sous indisponible, repli sur téléchargement',e);
      }
    }
    downloadTextFile(filename,text);
    markBackupCreated(filename);
    $('#dataTransferStatus').textContent=`Sauvegarde exportée dans les téléchargements : ${filename} · ${backupDeviceLabel()} · ${new Date().toLocaleString('fr-CH')}`;
    rememberLastDeviceAction('Export',filename);
    return true;
  }catch(err){console.error(err);alert('Impossible de créer la sauvegarde.');return false;}
}
$('#exportData').onclick=()=>exportBackupNow();
// Échanges légers ChatGPT : jamais une sauvegarde de sécurité.
const HG_CHAT_GROUPS={
  catalogue:['hg-ingredient-catalog-v1','hg-ingredient-catalog-lists-v1'],
  encyclopedies:['hg-encyclopedias-v1','hg-encyclopedias-unlinked-v83'],
  plantes:['hg-herbs-spices-v28'], fruits:['hg-fruits-vegetables-v282'], recettes:[recipeStore],
  sorties:['hg-restaurants-v26'], producteurs:['hg-producers-v27'],
  stock:[stockStore,stockProductStore], courses:[shoppingStore]
};
const HG_CHAT_LABELS={catalogue:'Catalogue',encyclopedies:'Six encyclopédies',plantes:'Herbes & Épices',fruits:'Végétaux & Dérivés',recettes:'Recettes',sorties:'Sorties',producteurs:'Producteurs',stock:'Stock',courses:'Courses'};
function hgChatClean(v){
  if(Array.isArray(v))return v.map(hgChatClean);
  if(v&&typeof v==='object'){
    const out={};for(const [k,x] of Object.entries(v)){
      if(/^(image|images|photo|photos|thumbnail|avatar|media|blob|dataurl|base64|photoid|imageid|cover|photourl|imageurl|_importphotourl)$/i.test(k))continue;
      if(typeof x==='string'&&(/^(data:image\/|blob:)/i.test(x)||/^https?:\/\/[^\s]+\.(png|jpe?g|webp|gif)(\?|$)/i.test(x)))continue;
      out[k]=hgChatClean(x);
    }return out;
  }return v;
}
const hgChatPanel=$('#hgChatOptions'),hgChatChoices=$('#hgChatChoices');
if(hgChatChoices){hgChatChoices.innerHTML=Object.keys(HG_CHAT_GROUPS).map(k=>`<label style="display:inline-flex;align-items:center;gap:5px;margin-right:10px"><input type="checkbox" data-chat-group="${k}" ${['catalogue','encyclopedies','plantes','fruits'].includes(k)?'checked':''}>${HG_CHAT_LABELS[k]}</label>`).join('')}
$('#hgChatExport').onclick=()=>{hgChatPanel.hidden=false;hgChatPanel.scrollIntoView({block:'nearest',behavior:'smooth'})};
$('#hgChatCancel').onclick=()=>{hgChatPanel.hidden=true};
// ZIP autonome (sans bibliothèque externe) : un JSON UTF-8 par archive.
// Entrées ZIP « stored » : compatible avec les outils ZIP usuels, même hors ligne.
function hgChatZip(jsonFilename,jsonText){
  const encoder=new TextEncoder(),name=encoder.encode(jsonFilename),content=encoder.encode(jsonText);
  if(name.length>65535||content.length>0xffffffff)throw Error('Export trop volumineux pour le ZIP.');
  let crc=0xffffffff;
  for(const byte of content){crc^=byte;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
  crc=(crc^0xffffffff)>>>0;
  const local=new Uint8Array(30+name.length),lh=new DataView(local.buffer);
  lh.setUint32(0,0x04034b50,true);lh.setUint16(4,20,true);lh.setUint16(6,0x0800,true);
  lh.setUint16(8,0,true);lh.setUint32(14,crc,true);lh.setUint32(18,content.length,true);
  lh.setUint32(22,content.length,true);lh.setUint16(26,name.length,true);local.set(name,30);
  const central=new Uint8Array(46+name.length),ch=new DataView(central.buffer);
  ch.setUint32(0,0x02014b50,true);ch.setUint16(4,20,true);ch.setUint16(6,20,true);
  ch.setUint16(8,0x0800,true);ch.setUint16(10,0,true);ch.setUint32(16,crc,true);
  ch.setUint32(20,content.length,true);ch.setUint32(24,content.length,true);
  ch.setUint16(28,name.length,true);central.set(name,46);
  const end=new Uint8Array(22),eh=new DataView(end.buffer);
  eh.setUint32(0,0x06054b50,true);eh.setUint16(8,1,true);eh.setUint16(10,1,true);
  eh.setUint32(12,central.length,true);eh.setUint32(16,local.length+content.length,true);
  return new Blob([local,content,central,end],{type:'application/zip'});
}
function hgChatDownloadZip(filename,blob){
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
$('#hgChatDownload').onclick=()=>{
  try{
    const selected=[...hgChatChoices.querySelectorAll('input:checked')].map(x=>x.dataset.chatGroup);
    if(!selected.length)throw Error('Sélectionne au moins une rubrique.');
    const data={},snap=herbierStorageSnapshot().data;
    for(const group of selected)for(const key of HG_CHAT_GROUPS[group]){
      if(typeof snap[key]!=='string')continue;
      let parsed;try{parsed=JSON.parse(snap[key])}catch{continue}
      data[key]=hgChatClean(parsed);
    }
    const payload={format:'HerbierGourmandChatExport',formatVersion:1,appVersion:APP_VERSION,exportedAt:new Date().toISOString(),groups:selected,data};
    const basename=`Herbier-Gourmand_ChatGPT_${backupStamp()}`;
    const json=JSON.stringify(payload),zip=hgChatZip(`${basename}.json`,json);
    const filename=`${basename}.zip`;
    hgChatDownloadZip(filename,zip);
    $('#hgChatStatus').textContent=`Export ZIP créé : ${filename} · ${Math.round(zip.size/1024)} Ko (JSON sans images). Ne remplace pas une sauvegarde complète.`;
  }catch(err){$('#hgChatStatus').textContent=`Export impossible : ${err.message}`}
};
$('#hgChatImport').onchange=async event=>{
  const file=event.target.files?.[0];event.target.value='';if(!file)return;
  try{
    const patch=JSON.parse(await file.text());
    // v3.0.50 : import additif et idempotent des préparations maison.
    if(patch.format==='HerbierGourmandMaisonAdditions'){
      if(patch.formatVersion!==1||!patch.data||typeof patch.data!=='object')throw Error('Format des ajouts non reconnu.');
      const catalogKey='hg-ingredient-catalog-v1',encyKey='hg-encyclopedias-v1',herbsKey='hg-herbs-spices-v28',produceKey='hg-fruits-vegetables-v282';
      const permitted=[catalogKey,encyKey,herbsKey,produceKey];
      if(Object.keys(patch.data).some(k=>!permitted.includes(k)))throw Error('Rubrique inattendue dans le fichier.');
      const staged=new Map();for(const key of permitted){const raw=hgGet(key);if(!raw)throw Error('Rubrique absente : '+key);staged.set(key,JSON.parse(raw));}
      const incoming=patch.data[catalogKey];
      if(!Array.isArray(incoming)||incoming.length!==47||new Set(incoming.map(x=>x.id)).size!==47)throw Error('La liste des 47 préparations est incomplète.');
      const existingCatalog=staged.get(catalogKey),catalogById=new Map(existingCatalog.map(x=>[x.id,x]));
      const newIds=new Set(incoming.map(x=>x.id)),newNames=new Set();let created=0,skipped=0;
      for(const row of incoming){
        if(!row||typeof row.id!=='string'||!/^hg-maison-20261113-\d{3}$/.test(row.id)||typeof row.name!=='string'||!row.name.includes('fait maison')||typeof row.group!=='string'||typeof row.aisle!=='string'||row.image!=='')throw Error('Article maison invalide.');
        const normalized=row.name.trim().toLocaleLowerCase('fr');if(newNames.has(normalized))throw Error('Nom en double dans le fichier : '+row.name);newNames.add(normalized);
        const found=catalogById.get(row.id);
        if(found){if(found.name!==row.name||found.group!==row.group)throw Error('Conflit avec un article existant : '+row.name);skipped++;continue;}
        if(existingCatalog.some(x=>String(x.name||'').trim().toLocaleLowerCase('fr')===normalized))throw Error('Nom déjà utilisé dans le Catalogue : '+row.name);
        existingCatalog.push({...row});catalogById.set(row.id,row);created++;
      }
      let fiches=0;
      for(const key of [encyKey,herbsKey,produceKey]){
        const source=patch.data[key];if(!source)throw Error('Rubrique manquante : '+key);
        const destination=staged.get(key);
        const kinds=key===encyKey?Object.keys(source):[null];
        for(const kind of kinds){
          const items=kind===null?source:source[kind];
          const target=kind===null?destination:destination[kind];
          if(!Array.isArray(items)||!Array.isArray(target))throw Error('Encyclopédie non reconnue : '+kind);
          for(const row of items){
            if(!row||!newIds.has(row.catalogId)||catalogById.get(row.catalogId)?.name!==row.name)throw Error('Fiche non liée au Catalogue : '+row?.name);
            const present=target.find(x=>x.catalogId===row.catalogId||x.id===row.id);
            if(present){if(present.catalogId!==row.catalogId||present.name!==row.name)throw Error('Conflit dans une encyclopédie : '+row.name);continue;}
            target.push({...row});fiches++;
          }
        }
      }
      const expected=Object.values(patch.data[encyKey]).reduce((n,a)=>n+a.length,0)+patch.data[herbsKey].length+patch.data[produceKey].length;
      if(expected!==47||created+skipped!==47)throw Error('Contrôle des 47 associations impossible.');
      if(!confirm(`Ajout contrôlé : ${created} articles et ${fiches} fiches à créer ; ${skipped} articles déjà présents. Aucune donnée existante ne sera remplacée. Continuer ?`))return;
      createEmergencyCheckpoint('avant ajout des 47 préparations maison');
      for(const [key,records] of staged)await hgSet(key,JSON.stringify(records));
      await hgFlush();alert(`Import terminé : ${created} articles et ${fiches} fiches ajoutés. La page va être rechargée.`);location.reload();return;
    }
    if(patch.format!=='HerbierGourmandChatPatch'||patch.formatVersion!==1||!Array.isArray(patch.changes)||!patch.changes.length)throw Error('Fichier de corrections non reconnu.');
    const allowed=new Set(Object.values(HG_CHAT_GROUPS).flat());
    const staged=new Map(),issues=[];
    const documentaryFields=new Set(['latinName','availability','season','description','benefits','pairings','benefitPairings','preparation','conservation','uses','notes','category','catalogCategory']);
    for(const change of patch.changes){
      if(!change||!allowed.has(change.store)||typeof change.id!=='string'||!change.id||!change.fields||typeof change.fields!=='object'||Array.isArray(change.fields))throw Error('Correction invalide : clé, identifiant ou champs.');
      if(!staged.has(change.store)){
        const raw=hgGet(change.store);if(!raw)throw Error(`Rubrique absente : ${change.store}`);
        const records=JSON.parse(raw);if(!Array.isArray(records)&&!(change.store==='hg-encyclopedias-v1'&&records&&typeof records==='object'))throw Error(`Rubrique non compatible avec une correction par fiche : ${change.store}`);
        staged.set(change.store,records);
      }
      const records=staged.get(change.store);
      const target=Array.isArray(records)?records:(change.store==='hg-encyclopedias-v1'&&['meat','fish','condiments','drinks','dairyPasta','baking'].includes(change.kind)?(records[change.kind] ||= []):null);
      if(!Array.isArray(target))throw Error(`Rubrique ou encyclopédie invalide : ${change.kind||change.store}`);
      // v66 : création contrôlée des fiches liées au Catalogue, sans écriture au Catalogue.
      if(change.action==='create'){
        if(change.store!=='hg-encyclopedias-v1'||!['dairyPasta','baking'].includes(change.kind))throw Error('Création limitée aux deux nouvelles encyclopédies.');
        const permitted=['category','part','season','uses','pairings','preparation','conservation','description','benefits','benefitPairings','notes','freezable','raw','cooked'];
        if(Object.keys(change.fields).some(k=>!permitted.includes(k)))throw Error('Champ de création interdit.');
        const cid=change.catalogId;
        if(!cid||change.id!=='catalog:'+cid)throw Error('Identifiant Catalogue incohérent.');
        const catalogue=staged.get('hg-ingredient-catalog-v1')||JSON.parse(hgGet('hg-ingredient-catalog-v1')||'[]');
        const source=catalogue.find(c=>c.id===cid&&c.name===change.name);
        if(!source)throw Error('Article absent ou renommé dans le Catalogue : '+change.name);
        if(target.some(x=>x.id===change.id||x.catalogId===cid)){
          issues.push('Fiche déjà présente : '+change.name);continue;
        }
        target.push({id:change.id,name:source.name,catalogId:cid,category:source.group||'',...change.fields});
        continue;
      }
      const matches=target.filter(x=>String(x?.id)===change.id);
      const row=change.name!==undefined
        ?matches.find(x=>String(x?.name||'')===change.name)
        :(matches.length===1?matches[0]:null);
      if(matches.length>1){issues.push(`Identifiant dupliqué ${change.id} : fusion préalable nécessaire`);continue}
      if(!row){issues.push(`${change.store} / ${change.id} introuvable`);continue}
      for(const [field,value] of Object.entries(change.fields)){
        const enriched=(change.store==='hg-fruits-vegetables-v282'&&documentaryFields.has(field))||(change.store==='hg-encyclopedias-v1'&&['meat','fish','dairyPasta','baking'].includes(change.kind)&&['season','description','uses','pairings','preparation','conservation','benefits','benefitPairings','notes'].includes(field));
        if((!Object.prototype.hasOwnProperty.call(row,field)&&!enriched)||/^(id|image|photo|media|photoid|imageid)$/i.test(field)||value!==null&&typeof value==='object')throw Error(`Champ interdit ou absent : ${field}`);
        if(change.before&&Object.prototype.hasOwnProperty.call(change.before,field)&&JSON.stringify(row[field]===undefined?null:row[field])!==JSON.stringify(change.before[field])){issues.push(`Conflit ${change.id} / ${field}`);continue}
        row[field]=value;
      }
    }
    if(issues.length)throw Error(`Aucune correction importée : ${issues.slice(0,5).join(' ; ')}`);
    if(!confirm(`${patch.changes.length} correction(s) dans ${staged.size} rubrique(s). Une sauvegarde complète récente est indispensable. Continuer ?`))return;
    createEmergencyCheckpoint('avant corrections ChatGPT');
    for(const [key,records] of staged)await hgSet(key,JSON.stringify(records));
    await hgFlush();alert('Corrections intégrées. La page va être rechargée.');location.reload();
  }catch(err){console.error(err);alert(`Import ChatGPT annulé : ${err.message}`)}
};

$('#leaveGuardStay').onclick=()=>{leaveGuardTarget=null;$('#leaveGuardDialog').close()};
$('#leaveGuardLeave').onclick=()=>finishGuardedLeave(false);
$('#leaveGuardSave').onclick=async()=>{const btn=$('#leaveGuardSave');btn.disabled=true;const ok=await exportBackupNow();btn.disabled=false;if(ok)finishGuardedLeave(true)};
$('#dataImportFile').onchange=async e=>{
  const file=e.target.files?.[0];if(!file)return;
  try{
    const parsed=JSON.parse(await file.text());
    if(parsed?.format!=='HerbierGourmandBackup'||parsed?.formatVersion!==1||!parsed.data||typeof parsed.data!=='object')throw new Error('format de sauvegarde non reconnu');
    const keys=Object.keys(parsed.data).filter(k=>k.startsWith('hg-')&&typeof parsed.data[k]==='string');
    if(!keys.length)throw new Error('aucune donnée Herbier Gourmand trouvée');
    pendingDataImport={...parsed,data:Object.fromEntries(keys.map(k=>[k,parsed.data[k]])),_filename:file.name};
    let recipeCount='inconnu',shoppingCount='inconnu',planCount='inconnu';
    try{recipeCount=JSON.parse(pendingDataImport.data[recipeStore]||'[]').length}catch{}
    try{shoppingCount=JSON.parse(pendingDataImport.data[shoppingStore]||'[]').length}catch{}
    try{planCount=(JSON.parse(pendingDataImport.data[planStore]||'{}').items||[]).length}catch{}
    const when=parsed.exportedAt?new Date(parsed.exportedAt).toLocaleString('fr-CH'):'date inconnue';
    $('#dataImportSummary').innerHTML=`<strong>${esc(file.name)}</strong><br>Sauvegarde du ${esc(when)}<br>${recipeCount} recette(s) · ${planCount} repas planifié(s) · ${shoppingCount} article(s) de courses.<br><span class="muted">Les données actuelles de cet appareil seront remplacées après confirmation.</span>`;
    $('#dataImportDialog').showModal();
  }catch(err){console.error(err);pendingDataImport=null;alert(`Import impossible : ${err.message}`);}
  finally{e.target.value='';}
};
if($('#importPaprikaBackup'))$('#importPaprikaBackup').onclick=()=>$('#importPaprika')?.click();
$('#closeDataImport').onclick=$('#cancelDataImport').onclick=()=>{$('#dataImportDialog').close();pendingDataImport=null};
$('#dataImportForm').onsubmit=async e=>{
  e.preventDefault();if(!pendingDataImport)return;
  try{
    createEmergencyCheckpoint('avant import');
    const currentHgKeys=hgAllEntries().map(([key])=>key).filter(key=>key?.startsWith('hg-')&&key!==EMERGENCY_BACKUP_KEY);
    currentHgKeys.forEach(key=>hgRemove(key));
    Object.entries(pendingDataImport.data).forEach(([key,value])=>hgSet(key,value));
    if(window.hgMediaImport&&Array.isArray(pendingDataImport.media))await window.hgMediaImport(pendingDataImport.media);
    const importedRecipes=(()=>{try{return JSON.parse(pendingDataImport.data[recipeStore]||'[]')}catch{return []}})();
    const remotePhotos=importedRecipes.filter(r=>r?._importPhotoUrl&&!r.photoId);
    if(remotePhotos.length&&window.hgMediaImportRemotePhoto){
      let ok=0,failed=0;
      for(const r of remotePhotos){try{r.photoId=await window.hgMediaImportRemotePhoto(r.id,r._importPhotoUrl);delete r._importPhotoUrl;ok++}catch(err){console.warn('Photo distante',r.title,err);failed++}}
      hgSet(recipeStore,JSON.stringify(importedRecipes));
      if(failed)console.warn(`${failed} photo(s) distante(s) non importée(s)`);
    }
    const importedName=pendingDataImport._filename||'sauvegarde importée';
    hgSet(BACKUP_META_KEY,JSON.stringify({at:pendingDataImport.exportedAt||new Date().toISOString(),filename:importedName}));
    hgSet(CHANGE_COUNTER_KEY,'0');
    hgSet(LAST_DEVICE_ACTION_KEY,`Import ${importedName}`);
    $('#dataImportDialog').close();
    await hgFlush();
    alert('Import terminé avec succès. Herbier Gourmand va recharger les données.');
    location.reload();
  }catch(err){console.error(err);alert('Impossible d’importer les données. Le point de restauration local a été conservé lorsque sa création a réussi.');}
};


// v2.7 — partage, lecture seule, GitHub et producteurs locaux
const producerStore='hg-producers-v27';
const READONLY=new URLSearchParams(location.search).get('readonly')==='1';
let producers=[],viewedProducerId=null,previousProducerView='producers',dirty=false;
function markDirty(){dirty=true;document.body.classList.add('has-unsaved');const el=$('#saveState');if(el){el.textContent='Modifications non sauvegardées';el.classList.add('dirty')}}
function clearDirty(){dirty=false;document.body.classList.remove('has-unsaved');const el=$('#saveState');if(el){el.textContent='À jour';el.classList.remove('dirty')}}
addEventListener('beforeunload',e=>{if(dirty&&!READONLY){e.preventDefault();e.returnValue='';}});
function inferredGithubConfig(){const host=location.hostname,parts=location.pathname.split('/').filter(Boolean);return {owner:host.endsWith('.github.io')?host.split('.')[0]:'',repo:parts[0]||'',branch:'main',path:'herbier-latest.hgbak'};}
function githubConfig(){try{return {...inferredGithubConfig(),...JSON.parse(hgGet('hg-github-config-v27')||'{}')}}catch{return inferredGithubConfig()}}
async function autoLoadSharedBackup(){if(!READONLY)return;try{const r=await fetch(`herbier-latest.hgbak?_=${Date.now()}`,{cache:'no-store'});if(!r.ok)return;const b=await r.json();if(b?.format!=='HerbierGourmandBackup'||!b.data)return;Object.entries(b.data).forEach(([k,v])=>{if(k.startsWith('hg-')&&typeof v==='string')hgSet(k,v)});sessionStorage.setItem('hg-readonly-loaded',b.exportedAt||'loaded');}catch(e){console.warn('Sauvegarde partagée indisponible',e)}}
function applyReadonlyMode(){if(!READONLY)return;document.body.classList.add('readonly-mode');document.querySelector('header p').textContent+=' · Lecture seule';['#newRecipe','#importPaprika','#exportRecipeTable','#newRestaurant','#newProducer','#newHerb','#newProduce','#savePlan','#buildShopping','#addShopping','#addShoppingBottom','#clearChecks','#removeChecked','#clearShopping','#exportData','#importData','#saveToGithub','#githubSettings','#manageAisles','#addStock','#manageStockProducts'].forEach(s=>{const e=$(s);if(e)e.classList.add('hidden')});$$('[data-edit],[data-edit-restaurant],#editViewedRecipe,#editViewedRestaurant,#editViewedProducer,#editViewedHerb,#editViewedProduce,.restaurant-card-edit,.producer-card-edit').forEach(e=>e.classList.add('hidden'));}
$('#openReadonly').onclick=()=>open(`${location.origin}${location.pathname}?readonly=1`,'_blank');
$('#githubSettings').onclick=()=>{const c=githubConfig();$('#githubOwner').value=c.owner;$('#githubRepo').value=c.repo;$('#githubBranch').value=c.branch;$('#githubPath').value=c.path;$('#githubToken').value=sessionStorage.getItem('hg-github-token-v27')||'';$('#githubDialog').showModal()};
$('#closeGithub').onclick=$('#cancelGithub').onclick=()=>$('#githubDialog').close();
$('#githubForm').onsubmit=e=>{e.preventDefault();const c={owner:$('#githubOwner').value.trim(),repo:$('#githubRepo').value.trim(),branch:$('#githubBranch').value.trim(),path:$('#githubPath').value.trim()};hgSet('hg-github-config-v27',JSON.stringify(c));sessionStorage.setItem('hg-github-token-v27',$('#githubToken').value.trim());$('#githubDialog').close();$('#githubStatus').textContent='Configuration enregistrée pour ce navigateur.'};
function bytesToBase64(text){return btoa(unescape(encodeURIComponent(text)))}
async function githubPutFile(path,text,message){const c=githubConfig(),token=sessionStorage.getItem('hg-github-token-v27');if(!c.owner||!c.repo||!token)throw new Error('Configuration GitHub ou jeton manquant');const url=`https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(c.branch)}`;let sha='';const old=await fetch(url,{headers:{Accept:'application/vnd.github+json',Authorization:`Bearer ${token}`}});if(old.ok)sha=(await old.json()).sha||'';else if(old.status!==404)throw new Error(`Lecture GitHub impossible (${old.status})`);const body={message,content:bytesToBase64(text),branch:c.branch,...(sha?{sha}:{})};const put=await fetch(url.split('?')[0],{method:'PUT',headers:{Accept:'application/vnd.github+json',Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body)});if(!put.ok)throw new Error(`Enregistrement GitHub impossible (${put.status})`);return put.json();}
$('#saveToGithub').onclick=async()=>{try{const btn=$('#saveToGithub');btn.disabled=true;$('#githubStatus').textContent='Sauvegarde en cours…';const snap=herbierStorageSnapshot(),text=JSON.stringify(snap,null,2),c=githubConfig(),d=new Date(),pad=n=>String(n).padStart(2,'0'),dated=`backups/Herbier_Gourmand_${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}.hgbak`;await githubPutFile(c.path,text,`Herbier Gourmand : sauvegarde ${d.toLocaleString('fr-FR')}`);await githubPutFile(dated,text,`Herbier Gourmand : archive ${d.toLocaleString('fr-FR')}`);markBackupCreated(c.path);clearDirty();$('#githubStatus').textContent='Sauvegarde GitHub terminée. La version en lecture seule est à jour.';btn.disabled=false;}catch(e){console.error(e);$('#githubStatus').textContent=e.message;$('#saveToGithub').disabled=false;}};

function normalizeProducer(p={}){return {id:String(p.id||slug(p.name||'producteur')),name:String(p.name||'Producteur sans nom'),type:String(p.type||''),categories:Array.isArray(p.categories)?p.categories:[],region:String(p.region||''),city:String(p.city||''),address:String(p.address||''),postalCode:String(p.postalCode||''),country:String(p.country||'Suisse'),phone:String(p.phone||''),website:String(p.website||''),hours:String(p.hours||''),products:Array.isArray(p.products)?p.products:[],featuredProducts:Array.isArray(p.featuredProducts)?p.featuredProducts:[],salesModes:Array.isArray(p.salesModes)?p.salesModes:[],labels:Array.isArray(p.labels)?p.labels:[],tags:Array.isArray(p.tags)?p.tags:[],notes:String(p.notes||''),description:String(p.description||''),services:String(p.services||''),directSale:String(p.directSale||''),source:String(p.source||''),catalogLinks:Array.isArray(p.catalogLinks)?p.catalogLinks:[],legacyProducerMigrated:!!p.legacyProducerMigrated};}
// Migration conservatrice, une seule fois par fiche : aucun effacement automatique du mémo.
function migrateProducerLegacy(){let changed=false;producers.forEach(p=>{if(p.legacyProducerMigrated)return;const terms=producerTerms(p);if(terms.length){const memo='Produits / tags à classer : '+terms.join(', ');if(!p.notes.includes(memo))p.notes=memo+(p.notes?'\n'+p.notes:'')}p.products=[];p.featuredProducts=[];p.tags=[];p.categories=[];p.salesModes=[];p.labels=[];p.legacyProducerMigrated=true;changed=true});if(changed){hgSet(producerStore,JSON.stringify(producers));registerProtectedChange();markDirty()}}
function producerCatalog(){return shoppingCatalogEntries()}
function producerCategories(){return [...new Set(producerCatalog().map(x=>String(x.group||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'))}
function producerLinkName(link){if(link.kind==='category')return link.name;const item=producerCatalog().find(x=>String(x.id)===String(link.id));return item?.name||'Produit absent du Catalogue'}
function producerLinksMarkup(p,editable=false){return (p.catalogLinks||[]).map((l,i)=>`<span class="producer-link-chip">${l.kind==='category'?'▦':'◈'} ${esc(producerLinkName(l))}${editable?` <button type="button" data-remove-producer-link="${i}" title="Retirer cette association">×</button>`:''}</span>`).join('')}
let producerDraftLinks=[];
function producerRenderDraft(){const el=$('#producerLinkedChips');if(!el)return;el.innerHTML=producerLinksMarkup({catalogLinks:producerDraftLinks},true)||'<span class="muted">Aucune association</span>';el.querySelectorAll('[data-remove-producer-link]').forEach(b=>b.onclick=()=>{producerDraftLinks.splice(Number(b.dataset.removeProducerLink),1);producerRenderDraft()})}
function producerSuggest(){const input=$('#producerCatalogQuery'),results=$('#producerCatalogSuggestions');if(!input||!results)return;const q=norm(input.value),kind=$('#producerCatalogKind').value;const choices=(kind==='category'?producerCategories().map(name=>({kind,name})):producerCatalog().map(x=>({kind:'product',id:String(x.id),name:x.name}))).filter(x=>!q||norm(x.name).includes(q)).slice(0,35);results.innerHTML=choices.map((x,i)=>`<button type="button" data-producer-choice="${i}">${esc(x.name)}</button>`).join('');results.querySelectorAll('button').forEach(b=>b.onclick=()=>{const x=choices[Number(b.dataset.producerChoice)];if(!x)return;if(!producerDraftLinks.some(l=>l.kind===x.kind&&(x.kind==='category'?l.name===x.name:String(l.id)===String(x.id))))producerDraftLinks.push(x);input.value='';results.innerHTML='';producerRenderDraft()})}
function producerOpenLink(p,index){const l=p.catalogLinks?.[index];if(!l)return;if(l.kind==='category'){switchView('ingredientCatalog');const group=$('#ingredientCatalogGroup');if(group){group.value=l.name;group.dispatchEvent(new Event('change',{bubbles:true}))}return}const item=producerCatalog().find(x=>String(x.id)===String(l.id));if(!item)return alert('Ce produit n’existe plus dans le Catalogue.');const matches=[...(typeof herbs!=='undefined'?herbs:[]),...(typeof produceItems!=='undefined'?produceItems:[])].filter(x=>norm(x.name)===norm(item.name));const action=matches.length?prompt(`« ${item.name} »\n1 — Catalogue\n2 — Encyclopédie`, '1'):'1';if(action==='2'&&matches.length){const h=(typeof herbs!=='undefined'?herbs:[]).find(x=>norm(x.name)===norm(item.name));if(h)showHerb(h.id,'producerView');else showProduce(matches[0].id,'producerView');return}if(action==='1'){switchView('ingredientCatalog');const search=$('#ingredientCatalogSearch')||$('#catalogSearch');if(search){search.value=item.name;search.dispatchEvent(new Event('input',{bubbles:true}))}}}
function saveProducers(){hgSet(producerStore,JSON.stringify(producers));registerProtectedChange();markDirty()}
async function initProducers(){try{const stored=JSON.parse(hgGet(producerStore)||'null');if(stored)producers=stored;else{const r=await fetch(`producers.json?_=${Date.now()}`,{cache:'no-store'});producers=r.ok?await r.json():[];hgSet(producerStore,JSON.stringify(producers))}producers=producers.map(normalizeProducer);migrateProducerLegacy();renderProducerFilters();refreshProducerCitySuggestions();renderProducers()}catch(e){console.error(e);producers=[];renderProducers()}}
function producerTerms(p){return [...new Set([...(p.products||[]),...(p.featuredProducts||[]),...(p.tags||[]),...(p.categories||[]),...(p.salesModes||[]),...(p.labels||[])].map(x=>String(x||'').trim()).filter(Boolean))]}
function producerTypes(p){return [...new Set([p.type,...(p.categories||[])].map(x=>String(x||'').trim()).filter(Boolean))]}
function producerValues(field){return [...new Set(producers.flatMap(p=>field==='tags'?producerTerms(p):field==='type'?producerTypes(p):[p[field]]).map(x=>String(x||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}))}
function fillProducerSelect(id,values,label){const e=$(id),v=e.value;e.innerHTML=`<option value="">${label}</option>`+values.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('');if(values.includes(v))e.value=v}
function producerFacetPool(exclude){const q=norm($('#producerSearch').value),region=$('#producerRegion').value,city=$('#producerCity').value,type=$('#producerType').value,tag=$('#producerTag').value;return producers.filter(p=>(!q||norm(JSON.stringify(p)).includes(q))&&(exclude==='region'||!region||p.region===region)&&(exclude==='city'||!city||p.city===city)&&(exclude==='type'||!type||producerTypes(p).includes(type))&&(exclude==='tags'||!tag||producerTerms(p).includes(tag)))}
function producerFacetValues(field){const pool=producerFacetPool(field);return [...new Set(pool.flatMap(p=>field==='tags'?producerTerms(p):field==='type'?producerTypes(p):[p[field]]).map(x=>String(x||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}))}
function renderProducerFilters(){fillProducerSelect('#producerRegion',producerFacetValues('region'),'Toutes les régions');fillProducerSelect('#producerCity',producerFacetValues('city'),'Tous les lieux');fillProducerSelect('#producerType',producerFacetValues('type'),'Tous les types');fillProducerSelect('#producerTag',producerFacetValues('tags'),'Tous les produits')}
function filteredProducers(){const q=norm($('#producerSearch').value),region=$('#producerRegion').value,city=$('#producerCity').value,type=$('#producerType').value,tag=$('#producerTag').value;return producers.filter(p=>(!q||norm(JSON.stringify(p)).includes(q))&&(!region||p.region===region)&&(!city||p.city===city)&&(!type||producerTypes(p).includes(type))&&(!tag||producerTerms(p).includes(tag))).sort((a,b)=>a.name.localeCompare(b.name,'fr',{sensitivity:'base'}))}
function producerCard(p){return `<article class="restaurant-card producer-card"><button class="restaurant-card-main" data-view-producer="${esc(p.id)}"><div class="meta">${esc([p.type,p.city,p.region].filter(Boolean).join(' · '))}</div><h3>${esc(p.name)}</h3><div class="badges">${(p.catalogLinks||[]).slice(0,6).map(l=>`<span>${esc(producerLinkName(l))}</span>`).join('')}</div></button><button class="restaurant-card-edit producer-card-edit" data-edit-producer="${esc(p.id)}">Modifier</button></article>`}
function renderProducers(){const list=filteredProducers();$('#producerCount').textContent=`${list.length} adresse${list.length>1?'s':''}`;$('#producerList').innerHTML=list.map(producerCard).join('')||'<p>Aucun producteur trouvé.</p>';$$('[data-view-producer]').forEach(b=>b.onclick=()=>showProducer(b.dataset.viewProducer,'producers'));$$('[data-edit-producer]').forEach(b=>b.onclick=()=>openProducer(b.dataset.editProducer));if(READONLY)applyReadonlyMode()}
['#producerSearch','#producerRegion','#producerCity','#producerType','#producerTag'].forEach(id=>{const e=$(id);e.addEventListener(e.tagName==='INPUT'?'input':'change',()=>{renderProducerFilters();renderProducers()})});$('#clearProducerFilters').onclick=()=>{$('#producerSearch').value='';$('#producerRegion').value='';$('#producerCity').value='';$('#producerType').value='';$('#producerTag').value='';renderProducerFilters();renderProducers()};
function showProducer(id,from=''){const p=producers.find(x=>x.id===id);if(!p)return;if(from){rememberScroll(from);previousProducerView=from}else if(!previousProducerView)previousProducerView='producers';viewedProducerId=id;const lines=[p.address,[p.postalCode,p.city].filter(Boolean).join(' '),p.country].filter(Boolean);const details=[['Coordonnées',lines.join('\n')+(p.phone?'\n'+p.phone:'')+(p.website?'\n'+p.website:'')],['Horaires',p.hours],['Vente directe',p.directSale],['Produits proposés',''],['Remarques',p.notes]];$('#producerViewContent').innerHTML=`<div class="restaurant-detail-head"><div class="meta">${esc([p.type,p.region].filter(Boolean).join(' · '))}</div><h2>${esc(p.name)}</h2></div><div class="producer-compact-detail">${details.map(([title,value])=>`<section><h3>${title}</h3>${title==='Produits proposés'?`<div class="producer-linked-view">${(p.catalogLinks||[]).map((l,i)=>`<button type="button" data-open-producer-link="${i}" class="producer-link-chip">${l.kind==='category'?'▦':'◈'} ${esc(producerLinkName(l))}</button>`).join('')||'À compléter'}</div>`:`<p>${esc(value||'—').replace(/\n/g,'<br>')}</p>`}</section>`).join('')}</div>`;$$('[data-open-producer-link]').forEach(b=>b.onclick=()=>producerOpenLink(p,Number(b.dataset.openProducerLink)));switchView('producerView')}
$('#backFromProducer').onclick=()=>switchView(previousProducerView);$('#editViewedProducer').onclick=()=>openProducer(viewedProducerId);
function openProducer(id){if(READONLY)return;const p=producers.find(x=>x.id===id);$('#producerDialogTitle').textContent=p?'Modifier le producteur':'Nouveau producteur';$('#producerId').value=p?.id||'';$('#producerName').value=p?.name||'';fillEditableSelect($('#producerTypeField'),producerValues('type'),p?.type||'','Choisir…');fillEditableSelect($('#producerRegionField'),producerValues('region'),p?.region||'','Choisir…');refreshProducerCitySuggestions();$('#producerCityField').value=p?.city||'';$('#producerAddress').value=p?.address||'';$('#producerPostal').value=p?.postalCode||'';$('#producerCountry').value=p?.country||'Suisse';$('#producerPhone').value=p?.phone||'';$('#producerWebsite').value=p?.website||'';$('#producerDirectSale').value=p?.directSale||'';$('#producerHours').value=p?.hours||'';producerDraftLinks=(p?.catalogLinks||[]).map(x=>({...x}));$('#producerCatalogQuery').value='';$('#producerCatalogSuggestions').innerHTML='';producerRenderDraft();$('#producerNotes').value=p?.notes||'';$('#deleteProducer').classList.toggle('hidden',!p);$('#duplicateProducer').classList.toggle('hidden',!p);$('#producerDialog').showModal()}
// Confirmation intégrée : libellés Non / Oui indépendants du navigateur.
function producerConfirmCreate(name){
 return new Promise(resolve=>{
  const dialog=document.createElement('dialog');dialog.className='hg-producer-confirm';
  const message=document.createElement('p');message.textContent=`« ${name} » n'existe pas dans le Catalogue.\nVoulez-vous l'enregistrer ?`;
  const actions=document.createElement('div');actions.className='hg-confirm-actions';
  const no=document.createElement('button');no.type='button';no.textContent='Non';
  const yes=document.createElement('button');yes.type='button';yes.textContent='Oui';yes.className='primary';
  actions.append(no,yes);dialog.append(message,actions);document.body.appendChild(dialog);
  let result=false;no.onclick=()=>dialog.close();yes.onclick=()=>{result=true;dialog.close()};
  dialog.addEventListener('close',()=>{dialog.remove();resolve(result)},{once:true});dialog.showModal();
 });
}
// Création explicite dans le Catalogue : conserver le brouillon Producteur tant que la création n'est pas validée.
let producerCatalogPending=false;
async function producerCreateUnknown(){
 const input=$('#producerCatalogQuery'),name=input.value.trim();
 if($('#producerCatalogKind').value!=='product'||!name)return;
 const found=producerCatalog().find(x=>norm(x.name)===norm(name));
 if(found){if(!producerDraftLinks.some(l=>l.kind==='product'&&String(l.id)===String(found.id)))producerDraftLinks.push({kind:'product',id:String(found.id),name:found.name});input.value='';$('#producerCatalogSuggestions').innerHTML='';producerRenderDraft();return}
 if(!await producerConfirmCreate(name))return;
 // Réutiliser exactement le parcours Courses : ouverture, attente de l'enregistrement,
 // et restauration du dialogue Producteurs même en cas d'annulation.
 const producerDialog=$('#producerDialog');producerDialog.close();
 let created=null;
 try{created=await shoppingCatalogCreate(name)}finally{if(!producerDialog.open)producerDialog.showModal()}
 if(created?.id){
  if(!producerDraftLinks.some(l=>l.kind==='product'&&String(l.id)===String(created.id)))producerDraftLinks.push({kind:'product',id:String(created.id),name:created.name});
  input.value='';$('#producerCatalogSuggestions').innerHTML='';producerRenderDraft();
 }
}
$('#producerCatalogQuery').addEventListener('input',producerSuggest);
$('#producerCatalogKind').addEventListener('change',producerSuggest);
$('#producerCatalogCreate').addEventListener('click',producerCreateUnknown);
$('#producerCatalogQuery').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();producerCreateUnknown()}});
$('#newProducer').onclick=()=>openProducer();$('#closeProducer').onclick=()=>$('#producerDialog').close();
function producerFromForm(newId=''){const old=producers.find(x=>x.id===$('#producerId').value);return normalizeProducer({...old,id:newId||$('#producerId').value||slug($('#producerName').value),name:$('#producerName').value.trim(),type:$('#producerTypeField').value.trim(),region:$('#producerRegionField').value.trim(),city:$('#producerCityField').value.trim(),address:$('#producerAddress').value.trim(),postalCode:$('#producerPostal').value.trim(),country:$('#producerCountry').value.trim(),phone:$('#producerPhone').value.trim(),website:$('#producerWebsite').value.trim(),directSale:$('#producerDirectSale').value.trim(),hours:$('#producerHours').value.trim(),catalogLinks:producerDraftLinks.map(x=>({...x})),notes:$('#producerNotes').value.trim()})}
$('#producerForm').onsubmit=e=>{e.preventDefault();const p=producerFromForm(),i=producers.findIndex(x=>x.id===p.id);if(i>=0)producers[i]=p;else producers.push(p);saveProducers();renderProducerFilters();refreshProducerCitySuggestions();renderProducers();$('#producerDialog').close();if(viewedProducerId===p.id)showProducer(p.id)};
$('#deleteProducer').onclick=()=>{const id=$('#producerId').value;if(id&&confirm('Supprimer définitivement ce producteur ?')){producers=producers.filter(p=>p.id!==id);saveProducers();renderProducerFilters();refreshProducerCitySuggestions();renderProducers();$('#producerDialog').close();switchView('producers')}};
$('#duplicateProducer').onclick=()=>{const p=producerFromForm(slug($('#producerName').value));p.name+=' (copie)';producers.push(p);saveProducers();renderProducerFilters();renderProducers();$('#producerDialog').close()};
if($('#producerCityField')){
  $('#producerCityField').addEventListener('input',renderProducerCityMatches);
  $('#producerCityField').addEventListener('focus',renderProducerCityMatches);
  $('#producerCityField').addEventListener('keydown',e=>{if(e.key==='Escape')closeProducerCityMatches()});
}
document.addEventListener('click',e=>{if(!e.target.closest('.producer-city-autocomplete'))closeProducerCityMatches()});


// v2.9.7.8 — suggestions tactiles : alternative explicite à Tab sur smartphone
function datalistValuesForInput(input){
  const listId=input?.getAttribute('list');
  if(!listId)return [];
  const dl=document.getElementById(listId);
  if(!dl)return [];
  return [...dl.querySelectorAll('option')].map(o=>String(o.value||'').trim()).filter(Boolean);
}
function suggestionTokenInfo(input){
  const raw=String(input.value||'');
  // Les tags acceptent plusieurs valeurs séparées par des virgules : on complète le dernier terme.
  if(input.id==='recipeTags'){
    const parts=raw.split(',');
    return {prefix:parts.slice(0,-1).join(',').trim(),query:(parts.at(-1)||'').trim()};
  }
  return {prefix:'',query:raw.trim()};
}
function applyTouchSuggestion(input,value){
  if(input.id==='recipeTags'){
    const raw=String(input.value||''), parts=raw.split(',');
    parts[parts.length-1]=' '+value;
    input.value=parts.join(',').replace(/^\s+/, '');
  }else input.value=value;
  input.dispatchEvent(new Event('input',{bubbles:true}));
  input.dispatchEvent(new Event('change',{bubbles:true}));
  closeTouchSuggestions(input);
  input.focus();
}
function ensureTouchSuggestionBox(input){
  if(input?._hgSuggestionBox)return input._hgSuggestionBox;
  const wrap=document.createElement('div');wrap.className='hg-touch-choice-wrap';
  input.parentNode.insertBefore(wrap,input);wrap.appendChild(input);
  const box=document.createElement('div');box.className='hg-touch-choice-list';box.setAttribute('role','listbox');
  wrap.appendChild(box);input._hgSuggestionBox=box;return box;
}
function positionTouchSuggestions(input){
  const box=input?._hgSuggestionBox;if(!box||!box.classList.contains('open'))return;
  window.hgPlaceChoices?.(input,box);
}
function closeTouchSuggestions(input){
  const box=input?._hgSuggestionBox;
  if(box){box.classList.remove('open');box.innerHTML='';box.style.cssText=''}
}
function renderTouchSuggestions(input){
  if(!input)return;
  document.querySelectorAll('input[list]').forEach(other=>{if(other!==input)closeTouchSuggestions(other)});
  const values=datalistValuesForInput(input);
  if(!values.length){closeTouchSuggestions(input);return}
  const {query}=suggestionTokenInfo(input), q=norm(query);
  const matches=(q?values.filter(v=>norm(v).startsWith(q)||norm(v).includes(q)):values).slice(0,12);
  const box=ensureTouchSuggestionBox(input);
  box.innerHTML=matches.length?matches.map(v=>`<button type="button" role="option" data-hg-touch-choice="${esc(v)}">${esc(v)}</button>`).join(''):'<div class="hg-touch-choice-empty">Aucun résultat</div>';
  box.classList.add('open');positionTouchSuggestions(input);
  box.querySelectorAll('[data-hg-touch-choice]').forEach(btn=>btn.onclick=()=>applyTouchSuggestion(input,btn.dataset.hgTouchChoice));
}
function initTouchChoiceFields(){
  document.querySelectorAll('input[list]').forEach(input=>{
    if(input.dataset.hgTouchChoiceReady==='1')return;
    input.dataset.hgTouchChoiceReady='1';
    ensureTouchSuggestionBox(input); // créé avant la saisie : le champ ne bouge plus après la première lettre
    input.addEventListener('input',()=>renderTouchSuggestions(input));
    input.addEventListener('focus',()=>renderTouchSuggestions(input));
    input.addEventListener('keydown',e=>{
      const box=input._hgSuggestionBox, first=box?.querySelector('[data-hg-touch-choice]');
      if((e.key==='Enter'||e.key==='Tab')&&first&&box.classList.contains('open')){
        e.preventDefault();applyTouchSuggestion(input,first.dataset.hgTouchChoice);
      }else if(e.key==='Escape')closeTouchSuggestions(input);
    });
  });
}
const repositionOpenTouchSuggestions=()=>document.querySelectorAll('input[list]').forEach(input=>{if(input._hgSuggestionBox?.classList.contains('open'))positionTouchSuggestions(input)});
window.visualViewport?.addEventListener('resize',repositionOpenTouchSuggestions);
window.visualViewport?.addEventListener('scroll',repositionOpenTouchSuggestions);
window.addEventListener('resize',repositionOpenTouchSuggestions);
document.addEventListener('pointerdown',e=>{
  document.querySelectorAll('input[list]').forEach(input=>{if(!e.target.closest('.hg-touch-choice-wrap')&&e.target!==input)closeTouchSuggestions(input)});
});
initTouchChoiceFields();


async function checkForUpdate(){try{await fetch(`version.json?_=${Date.now()}`,{cache:'no-store'}).then(r=>r.json())}catch{}}
/* v2.9.7.15.3 — bouton d’installation retiré du bandeau ; le navigateur garde ses propres commandes d’installation. */
init().catch(failStartup);


function fillEditableSelect(el,values,current='',empty='Choisir…'){if(!el)return;const list=[...new Set(values.map(x=>String(x||'').trim()).filter(Boolean))];if(current&&!list.includes(current))list.push(current);list.sort((a,b)=>a==='-'?-1:b==='-'?1:a.localeCompare(b,'fr',{sensitivity:'base'}));if(!list.includes('-'))list.unshift('-');el.innerHTML=`<option value="">${empty}</option>`+list.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('')+'<option value="__other__">Autre…</option>';el.value=current||'';}
function producerCityMatches(query=''){const q=norm(query);const values=producerValues('city');return (q?values.filter(v=>norm(v).includes(q)):values).slice(0,40)}
function closeProducerCityMatches(){const box=$('#producerCityMatches');if(box)box.classList.remove('open')}
function renderProducerCityMatches(){const input=$('#producerCityField'),box=$('#producerCityMatches');if(!input||!box)return;const typed=input.value.trim(),matches=producerCityMatches(typed);if(!typed){box.innerHTML='';box.classList.remove('open');return}box.innerHTML=matches.map(v=>`<button type="button" role="option" data-producer-city-choice="${esc(v)}">${esc(v)}</button>`).join('');box.classList.toggle('open',matches.length>0);$$('[data-producer-city-choice]').forEach(btn=>btn.onclick=()=>{input.value=btn.dataset.producerCityChoice;closeProducerCityMatches();input.focus()})}
function refreshProducerCitySuggestions(){renderProducerCityMatches()}

// v2.6 — Envie d’une sortie ?
const restaurantStore='hg-restaurants-v26';
let restaurants=[], viewedRestaurantId=null, previousRestaurantView='restaurants', restaurantReturnContext=null;
function normalizeRestaurant(r={}){return {id:String(r.id||slug(r.name||'restaurant')),name:String(r.name||'Restaurant sans nom'),tenant:String(r.tenant||''),address:String(r.address||''),postalCode:String(r.postalCode||''),city:String(r.city||''),country:String(r.country||''),region:String(r.region||''),phone:String(r.phone||''),phones:Array.isArray(r.phones)?r.phones:[],email:String(r.email||''),website:String(r.website||''),hours:String(r.hours||''),specialties:Array.isArray(r.specialties)?r.specialties:[],notes:String(r.notes||''),source:String(r.source||'')};}
function saveRestaurants(){hgSet(restaurantStore,JSON.stringify(restaurants));registerProtectedChange();markDirty();}
async function initRestaurants(){
  try{const stored=JSON.parse(hgGet(restaurantStore)||'null');if(stored)restaurants=stored;else{const res=await fetch(`restaurants.json?_=${Date.now()}`,{cache:'no-store'});restaurants=res.ok?await res.json():[];saveRestaurants();}restaurants=restaurants.map(normalizeRestaurant);renderRestaurantFilters();renderRestaurants();}
  catch(e){console.error(e);restaurants=[];renderRestaurants();}
}
// Régions suisses disponibles même si aucune fiche existante n'en contient encore.
const SWISS_RESTAURANT_REGIONS=['Argovie','Appenzell Rhodes-Extérieures','Appenzell Rhodes-Intérieures','Bâle-Campagne','Bâle-Ville','Berne','Fribourg','Genève','Glaris','Grisons','Jura','Lucerne','Neuchâtel','Nidwald','Obwald','Saint-Gall','Schaffhouse','Schwytz','Soleure','Tessin','Thurgovie','Uri','Valais','Vaud','Zoug','Zurich'];
function restaurantRegionOptions(country='Suisse'){
  const existing=uniqueRestaurantValues('region');
  const swiss=norm(country||'Suisse')==='suisse'||norm(country)==='switzerland'||norm(country)==='schweiz';
  return [...new Set([...(swiss?SWISS_RESTAURANT_REGIONS:[]),...existing])];
}
function refreshRestaurantRegionField(){
  const field=$('#restaurantRegionField');
  if(!field)return;
  const selected=field.value;
  fillEditableSelect(field,restaurantRegionOptions($('#restaurantCountryField')?.value||'Suisse'),selected,'Choisir…');
}
function uniqueRestaurantValues(field){return [...new Set(restaurants.flatMap(r=>field==='specialties'?r.specialties:[r[field]]).map(x=>String(x||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}));}
function fillRestaurantSelect(id,values,firstLabel){const el=$(id),current=el.value;el.innerHTML=`<option value="">${firstLabel}</option>`+values.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('');if(values.includes(current))el.value=current;}
function renderRestaurantFilters(){fillRestaurantSelect('#restaurantRegion',uniqueRestaurantValues('region'),'Toutes les régions');fillRestaurantSelect('#restaurantCity',uniqueRestaurantValues('city'),'Tous les lieux');fillRestaurantSelect('#restaurantCountry',uniqueRestaurantValues('country'),'Tous les pays');fillRestaurantSelect('#restaurantSpecialty',uniqueRestaurantValues('specialties'),'Toutes les spécialités');}
function restaurantFiltered(){const q=norm($('#restaurantSearch').value),region=$('#restaurantRegion').value,city=$('#restaurantCity').value,country=$('#restaurantCountry').value,tag=$('#restaurantSpecialty').value;return restaurants.filter(r=>(!q||norm(r.name).includes(q))&&(!region||r.region===region)&&(!city||r.city===city)&&(!country||r.country===country)&&(!tag||r.specialties.includes(tag))).sort((a,b)=>a.name.localeCompare(b.name,'fr',{sensitivity:'base'}));}
function restaurantCard(r){const locality=[r.postalCode,r.city,r.country].filter(Boolean).join(' · '),hours=String(r.hours||'Horaires à compléter').replace(/\s*\n\s*/g,' · ');return `<article class="restaurant-card restaurant-card-compact"><button class="restaurant-card-main" data-view-restaurant="${esc(r.id)}"><div class="restaurant-line restaurant-line-main"><h3>${esc(r.name)}</h3><span class="meta">${esc(locality||'Lieu à compléter')}</span></div><div class="restaurant-line restaurant-line-info"><span class="restaurant-hours">${esc(hours)}</span><span class="badges restaurant-tags">${r.specialties.slice(0,5).map(t=>`<span>${esc(t)}</span>`).join('')}</span></div></button><button class="restaurant-card-edit" data-edit-restaurant="${esc(r.id)}">Modifier</button></article>`;}
function renderRestaurants(){const found=restaurantFiltered();$('#restaurantCount').textContent=`${found.length} adresse${found.length>1?'s':''}`;$('#restaurantList').innerHTML=found.map(restaurantCard).join('')||'<p>Aucun restaurant trouvé.</p>';$$('[data-view-restaurant]').forEach(b=>b.onclick=()=>showRestaurant(b.dataset.viewRestaurant,'restaurants'));$$('[data-edit-restaurant]').forEach(b=>b.onclick=()=>openRestaurant(b.dataset.editRestaurant));}
['#restaurantSearch','#restaurantRegion','#restaurantCity','#restaurantCountry','#restaurantSpecialty'].forEach(id=>{const el=$(id);el.addEventListener(el.tagName==='INPUT'?'input':'change',renderRestaurants)});
$('#clearRestaurantFilters').onclick=()=>{$('#restaurantSearch').value='';$('#restaurantRegion').value='';$('#restaurantCity').value='';$('#restaurantCountry').value='';$('#restaurantSpecialty').value='';renderRestaurants();};
function linkMarkup(url,label){if(!url)return'';let href=url;if(!/^https?:\/\//i.test(href))href='https://'+href;return `<a href="${esc(href)}" target="_blank" rel="noopener">${label}</a>`;}
function showRestaurant(id,from=''){const r=restaurants.find(x=>x.id===id);if(!r)return;if(from){rememberScroll(from);previousRestaurantView=from;if(from==='restaurants')restaurantReturnContext={scrollY:scrollY,search:$('#restaurantSearch').value,region:$('#restaurantRegion').value,city:$('#restaurantCity').value,country:$('#restaurantCountry').value,specialty:$('#restaurantSpecialty').value}}else if(!previousRestaurantView)previousRestaurantView='restaurants';viewedRestaurantId=id;const address=[r.address,[r.postalCode,r.city].filter(Boolean).join(' '),r.country].filter(Boolean).map(esc).join('<br>');$('#restaurantViewContent').innerHTML=`<div class="restaurant-detail-head"><div><div class="meta">${esc([r.city,r.country].filter(Boolean).join(' · '))}</div><h2>${esc(r.name)}</h2>${r.tenant?`<p><strong>Tenancier :</strong> ${esc(r.tenant)}</p>`:''}</div></div><div class="restaurant-detail-grid"><section><h3>Coordonnées</h3>${address?`<p>${address}</p>`:''}${r.phone?`<p><a href="tel:${esc(r.phone.replace(/\s/g,''))}">${esc(r.phone)}</a></p>`:''}${r.email?`<p><a href="mailto:${esc(r.email)}">${esc(r.email)}</a></p>`:''}${r.website?`<p>${linkMarkup(r.website,'Ouvrir le site internet')}</p>`:''}</section><section><h3>Heures d’ouverture</h3><p>${r.hours?esc(r.hours).replace(/\n/g,'<br>'):'À compléter'}</p></section><section><h3>Spécialités</h3><div class="badges">${r.specialties.length?r.specialties.map(t=>`<span>${esc(t)}</span>`).join(''):'À compléter'}</div></section><section><h3>Remarques</h3><p>${r.notes?esc(r.notes).replace(/\n/g,'<br>'):'—'}</p></section></div>`;switchView('restaurantView');}
$('#backFromRestaurant').onclick=()=>{if(previousRestaurantView==='restaurants'&&restaurantReturnContext){$('#restaurantSearch').value=restaurantReturnContext.search||'';$('#restaurantRegion').value=restaurantReturnContext.region||'';$('#restaurantCity').value=restaurantReturnContext.city||'';$('#restaurantCountry').value=restaurantReturnContext.country||'';$('#restaurantSpecialty').value=restaurantReturnContext.specialty||'';renderRestaurants();viewScrollPositions.restaurants=restaurantReturnContext.scrollY||0}switchView(previousRestaurantView)};$('#editViewedRestaurant').onclick=()=>openRestaurant(viewedRestaurantId);
function openRestaurant(id){const r=restaurants.find(x=>x.id===id);$('#restaurantDialogTitle').textContent=r?'Modifier le restaurant':'Nouveau restaurant';$('#restaurantId').value=r?.id||'';$('#restaurantName').value=r?.name||'';$('#restaurantTenant').value=r?.tenant||'';$('#restaurantAddress').value=r?.address||'';$('#restaurantPostal').value=r?.postalCode||'';fillEditableSelect($('#restaurantRegionField'),restaurantRegionOptions(r?.country||'Suisse'),r?.region||'','Choisir…');fillEditableSelect($('#restaurantCityField'),uniqueRestaurantValues('city'),r?.city||'','Choisir…');fillEditableSelect($('#restaurantCountryField'),uniqueRestaurantValues('country'),r?.country||'Suisse','Choisir…');$('#restaurantPhone').value=r?.phone||'';$('#restaurantWebsite').value=r?.website||'';$('#restaurantHours').value=r?.hours||'';$('#restaurantSpecialties').value=(r?.specialties||[]).join(', ');$('#restaurantNotes').value=r?.notes||'';$('#deleteRestaurant').classList.toggle('hidden',!r);$('#duplicateRestaurant').classList.toggle('hidden',!r);$('#restaurantDialog').showModal();}
$('#restaurantCountryField').addEventListener('change',refreshRestaurantRegionField);
$('#newRestaurant').onclick=()=>openRestaurant();$('#closeRestaurant').onclick=()=>$('#restaurantDialog').close();
function restaurantFromForm(newId=''){const existing=restaurants.find(x=>x.id===$('#restaurantId').value);return normalizeRestaurant({...existing,id:newId||$('#restaurantId').value||slug($('#restaurantName').value),name:$('#restaurantName').value.trim(),tenant:$('#restaurantTenant').value.trim(),address:$('#restaurantAddress').value.trim(),postalCode:$('#restaurantPostal').value.trim(),region:$('#restaurantRegionField').value.trim(),city:$('#restaurantCityField').value.trim(),country:$('#restaurantCountryField').value.trim(),phone:$('#restaurantPhone').value.trim(),website:$('#restaurantWebsite').value.trim(),hours:$('#restaurantHours').value.trim(),specialties:$('#restaurantSpecialties').value.split(',').map(x=>x.trim()).filter(Boolean),notes:$('#restaurantNotes').value.trim()});}
$('#restaurantForm').onsubmit=e=>{e.preventDefault();const r=restaurantFromForm();const i=restaurants.findIndex(x=>x.id===r.id);if(i>=0)restaurants[i]=r;else restaurants.unshift(r);saveRestaurants();renderRestaurantFilters();renderRestaurants();$('#restaurantDialog').close();if(viewedRestaurantId===r.id)showRestaurant(r.id);};
$('#deleteRestaurant').onclick=()=>{const id=$('#restaurantId').value;if(id&&confirm('Supprimer définitivement ce restaurant ?')){restaurants=restaurants.filter(r=>r.id!==id);saveRestaurants();renderRestaurantFilters();renderRestaurants();$('#restaurantDialog').close();switchView('restaurants')}};
$('#duplicateRestaurant').onclick=()=>{const r=restaurantFromForm(`${slug($('#restaurantName').value)}-${Date.now()}`);r.name+=' (copie)';restaurants.unshift(r);saveRestaurants();renderRestaurantFilters();renderRestaurants();$('#restaurantDialog').close();};
updateBackupReminder();


// v2.8 Bloc B — Grand Herbier : Herbes & Épices
const herbStore='hg-herbs-spices-v28';
const HERB_HARMONISATION_67=[{"id":"persil-plat","oldName":"Persil plat","name":"Persil plat","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"persil-frise","oldName":"Persil frisé","name":"Persil frisé","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"basilic-genois","oldName":"Basilic génois","name":"Basilic génois","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"basilic-thai","oldName":"Basilic thaï","name":"Basilic thaï","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"basilic-citron","oldName":"Basilic citron","name":"Basilic citron","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"basilic-pourpre","oldName":"Basilic pourpre","name":"Basilic pourpre","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"ciboulette","oldName":"Ciboulette","name":"Ciboulette","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"ciboule","oldName":"Ciboule","name":"Ciboule","botanical":"Herbe aromatique","catalogue":"Légumes"},{"id":"thym-commun","oldName":"Thym","name":"Thym","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"thym-citron","oldName":"Thym citron","name":"Thym citron","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"serpolet","oldName":"Serpolet","name":"Serpolet","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"romarin","oldName":"Romarin","name":"Romarin","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"origan-grec","oldName":"Origan grec","name":"Origan grec","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"origan-mexicain","oldName":"Origan mexicain","name":"Origan mexicain","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"marjolaine","oldName":"Marjolaine","name":"Marjolaine","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"sauge-officinale","oldName":"Sauge officinale","name":"Sauge officinale","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"sauge-ananas","oldName":"Sauge ananas","name":"Sauge ananas","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"menthe-poivree","oldName":"Menthe poivrée","name":"Menthe poivrée","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"menthe-verte","oldName":"Menthe verte","name":"Menthe verte","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"menthe-marocaine","oldName":"Menthe marocaine","name":"Menthe marocaine","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"melisse","oldName":"Mélisse","name":"Mélisse","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"aneth","oldName":"Aneth","name":"Aneth","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"estragon-francais","oldName":"Estragon","name":"Estragon","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"cerfeuil","oldName":"Cerfeuil","name":"Cerfeuil","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"liveche","oldName":"Livèche","name":"Livèche","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"sarriette-d-ete","oldName":"Sarriette d'été","name":"Sarriette d'été","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"sarriette-d-hiver","oldName":"Sarriette d'hiver","name":"Sarriette d'hiver","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"laurier-sauce","oldName":"Laurier sauce","name":"Laurier","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"coriandre-fraiche","oldName":"Coriandre fraîche","name":"Coriandre","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"roquette","oldName":"Roquette","name":"Roquette (Rucola)","botanical":"Herbe aromatique","catalogue":"Salades"},{"id":"oseille","oldName":"Oseille","name":"Oseille","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"hysope","oldName":"Hysope","name":"Hysope","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"verveine-citronnee","oldName":"Verveine citronnée","name":"Verveine citronnée","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"achillee-millefeuille","oldName":"Achillée millefeuille","name":"Achillée millefeuille","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"angelique","oldName":"Angélique","name":"Angélique","botanical":"Herbe aromatique","catalogue":"Épices"},{"id":"armoise","oldName":"Armoise","name":"Armoise","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"bourrache","oldName":"Bourrache","name":"Bourrache","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"capucine","oldName":"Capucine","name":"Capucine","botanical":"Herbe aromatique","catalogue":"Fleurs comestibles"},{"id":"camomille","oldName":"Camomille","name":"Camomille","botanical":"Herbe aromatique","catalogue":"Fleurs comestibles"},{"id":"cresson-alenois","oldName":"Cresson alénois","name":"Cresson alénois","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"fenouil-feuille","oldName":"Fenouil feuille","name":"Fenouil feuille","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"myrte","oldName":"Myrte","name":"Myrte","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"shiso-vert","oldName":"Shiso vert","name":"Shiso vert","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"shiso-rouge","oldName":"Shiso rouge","name":"Shiso rouge","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"stevia-feuille","oldName":"Stévia feuille","name":"Stévia feuille","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"asperule-odorante","oldName":"Aspérule odorante","name":"Aspérule odorante","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"pimprenelle","oldName":"Pimprenelle","name":"Pimprenelle","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"ail-des-ours","oldName":"Ail des ours","name":"Ail des ours","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"mauve","oldName":"Mauve","name":"Mauve","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"ortie","oldName":"Ortie","name":"Ortie","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"pissenlit","oldName":"Pissenlit","name":"Pissenlit (Dent-de-lion)","botanical":"Herbe aromatique","catalogue":"Salades"},{"id":"plantain-lanceole","oldName":"Plantain lancéolé","name":"Plantain lancéolé","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"pourpier","oldName":"Pourpier","name":"Pourpier","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"reine-des-pres","oldName":"Reine-des-prés","name":"Reine-des-Prés","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"melilot","oldName":"Mélilot","name":"Mélilot","botanical":"Herbe aromatique","catalogue":"Épices"},{"id":"monarde","oldName":"Monarde","name":"Monarde","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"agastache","oldName":"Agastache","name":"Agastache","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"epazote","oldName":"Épazote","name":"Épazote","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"culantro","oldName":"Culantro","name":"Culantro","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"feuille-de-curry","oldName":"Kaloupilé (Feuille de curry)","name":"Kaloupilé (Feuille de curry)","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"citronnelle","oldName":"Citronnelle","name":"Citronnelle","botanical":"Herbe aromatique","catalogue":"Légumes"},{"id":"feuille-de-combava","oldName":"Combava feuille","name":"Combava feuille","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"feuille-de-pandan","oldName":"Pandan feuille","name":"Pandan feuille","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"feuille-de-moutarde","oldName":"Moutarde feuille","name":"Moutarde feuille","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"feuille-de-fenugrec","oldName":"Fenugrec feuille","name":"Fenugrec feuille","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"feuille-de-celeri","oldName":"Céleri feuille","name":"Céleri feuille","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"mitsuba","oldName":"Mitsuba","name":"Mitsuba","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"cresson-de-fontaine","oldName":"Cresson de fontaine","name":"Cresson de fontaine","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"tagete-citron","oldName":"Tagète citron","name":"Tagète citron","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"mertensia-maritime","oldName":"Mertensia maritime","name":"Mertensia maritime","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"rau-ram","oldName":"Rau ram","name":"Rau ram (Coriandre vietnamienne)","botanical":"Herbe aromatique","catalogue":"Herbes aromatiques"},{"id":"curcuma","oldName":"Curcuma","name":"Curcuma","botanical":"Épice","catalogue":"Épices"},{"id":"gingembre","oldName":"Gingembre","name":"Gingembre","botanical":"Épice","catalogue":"Épices"},{"id":"galanga","oldName":"Galanga","name":"Galanga","botanical":"Épice","catalogue":"Épices"},{"id":"cannelle-de-ceylan","oldName":"Cannelle de Ceylan","name":"Cannelle de Ceylan","botanical":"Épice","catalogue":"Épices"},{"id":"cannelle-cassia","oldName":"Cannelle Cassia (Cannelle de Chine)","name":"Cannelle Cassia (Cannelle de Chine)","botanical":"Épice","catalogue":"Épices"},{"id":"poivre-noir","oldName":"Poivre noir","name":"Poivre noir","botanical":"Épice","catalogue":"Épices"},{"id":"poivre-blanc","oldName":"Poivre blanc","name":"Poivre blanc","botanical":"Épice","catalogue":"Épices"},{"id":"poivre-vert","oldName":"Poivre vert","name":"Poivre vert","botanical":"Épice","catalogue":"Épices"},{"id":"poivre-long","oldName":"Poivre long","name":"Poivre long","botanical":"Épice","catalogue":"Épices"},{"id":"poivre-de-kampot","oldName":"Poivre de Kampot","name":"Poivre de Kampot","botanical":"Épice","catalogue":"Épices"},{"id":"paprika-doux","oldName":"Paprika doux","name":"Paprika doux","botanical":"Épice","catalogue":"Épices"},{"id":"paprika-fume","oldName":"Paprika fumé","name":"Paprika fumé","botanical":"Épice","catalogue":"Épices"},{"id":"paprika-fort","oldName":"Paprika fort","name":"Paprika fort","botanical":"Épice","catalogue":"Épices"},{"id":"piment-de-cayenne","oldName":"Piment de Cayenne","name":"Piment de Cayenne","botanical":"Épice","catalogue":"Épices"},{"id":"piment-d-espelette","oldName":"Piment d'Espelette","name":"Piment d'Espelette","botanical":"Épice","catalogue":"Épices"},{"id":"piment-chipotle","oldName":"Piment chipotle","name":"Piment chipotle","botanical":"Épice","catalogue":"Épices"},{"id":"piment-ancho","oldName":"Piment ancho","name":"Piment ancho","botanical":"Épice","catalogue":"Épices"},{"id":"piment-guajillo","oldName":"Piment guajillo","name":"Piment guajillo","botanical":"Épice","catalogue":"Épices"},{"id":"piment-habanero","oldName":"Piment habanero","name":"Piment habanero","botanical":"Épice","catalogue":"Épices"},{"id":"piment-oiseau","oldName":"Piment oiseau","name":"Piment oiseau","botanical":"Épice","catalogue":"Épices"},{"id":"cumin","oldName":"Cumin","name":"Cumin","botanical":"Épice","catalogue":"Épices"},{"id":"coriandre-graine","oldName":"Coriandre graine","name":"Coriandre graine","botanical":"Épice","catalogue":"Graines"},{"id":"fenouil-graine","oldName":"Fenouil graine","name":"Fenouil (graine)","botanical":"Épice","catalogue":"Graines"},{"id":"anis-vert","oldName":"Anis vert","name":"Anis vert","botanical":"Épice","catalogue":"Épices"},{"id":"anis-etoile","oldName":"Anis étoilé","name":"Anis étoilé","botanical":"Épice","catalogue":"Épices"},{"id":"cardamome-verte","oldName":"Cardamome verte","name":"Cardamome verte","botanical":"Épice","catalogue":"Épices"},{"id":"cardamome-noire","oldName":"Cardamome noire","name":"Cardamome noire","botanical":"Épice","catalogue":"Épices"},{"id":"clou-de-girofle","oldName":"Clou de girofle","name":"Clou de girofle","botanical":"Épice","catalogue":"Épices"},{"id":"noix-de-muscade","oldName":"Noix de muscade","name":"Noix de muscade","botanical":"Épice","catalogue":"Épices"},{"id":"macis","oldName":"Macis","name":"Macis","botanical":"Épice","catalogue":"Épices"},{"id":"safran","oldName":"Safran","name":"Safran","botanical":"Épice","catalogue":"Épices"},{"id":"nigelle","oldName":"Nigelle","name":"Nigelle","botanical":"Épice","catalogue":"Épices"},{"id":"sumac","oldName":"Sumac","name":"Sumac","botanical":"Épice","catalogue":"Épices"},{"id":"moutarde-jaune","oldName":"Moutarde jaune","name":"Moutarde jaune","botanical":"Épice","catalogue":"Épices"},{"id":"moutarde-noire","oldName":"Moutarde noire","name":"Moutarde noire","botanical":"Épice","catalogue":"Épices"},{"id":"genievre","oldName":"Genièvre","name":"Genièvre","botanical":"Épice","catalogue":"Épices"},{"id":"baies-roses","oldName":"Baie rose","name":"Baie rose","botanical":"Épice","catalogue":"Baies"},{"id":"carvi","oldName":"Carvi","name":"Carvi","botanical":"Épice","catalogue":"Épices"},{"id":"ajowan","oldName":"Ajowan (Cumin royal)","name":"Ajowan (Cumin royal)","botanical":"Épice","catalogue":"Épices"},{"id":"asafoetida","oldName":"Asafoetida","name":"Asafoetida","botanical":"Épice","catalogue":"Épices"},{"id":"vanille","oldName":"Vanille","name":"Vanille","botanical":"Épice","catalogue":"Épices"},{"id":"poivre-de-sichuan","oldName":"Poivre de Sichuan","name":"Poivre de Sichuan","botanical":"Épice","catalogue":"Épices"},{"id":"poivre-sansho","oldName":"Poivre Sansho","name":"Poivre Sansho","botanical":"Épice","catalogue":"Épices"},{"id":"feve-tonka","oldName":"Tonka fève","name":"Tonka fève","botanical":"Épice","catalogue":"Épices"},{"id":"reglisse","oldName":"Réglisse","name":"Réglisse","botanical":"Épice","catalogue":"Épices"},{"id":"mahaleb","oldName":"Mahaleb","name":"Mahaleb","botanical":"Épice","catalogue":"Épices"},{"id":"cubebe","oldName":"Cubèbe","name":"Cubèbe","botanical":"Épice","catalogue":"Épices"},{"id":"maniguette","oldName":"Maniguette","name":"Maniguette","botanical":"Épice","catalogue":"Épices"},{"id":"graines-de-paradis","oldName":"Graines de paradis","name":"Paradis (graine)","botanical":"Épice","catalogue":"Graines"},{"id":"rocou","oldName":"Rocou","name":"Rocou","botanical":"Épice","catalogue":"Épices"},{"id":"amchoor","oldName":"Amchoor","name":"Amchoor","botanical":"Épice","catalogue":"Épices"},{"id":"citron-noir-seche","oldName":"Citron noir séché","name":"Citron noir séché","botanical":"Épice","catalogue":"Épices"},{"id":"piment-de-jamaique","oldName":"Piment de Jamaïque","name":"Piment de Jamaïque","botanical":"Épice","catalogue":"Épices"},{"id":"wasabi-en-poudre","oldName":"Wasabi poudre","name":"Wasabi poudre","botanical":"Épice","catalogue":"Épices"},{"id":"sesame-blanc","oldName":"Sésame blanc","name":"Sésame blanc","botanical":"Graine","catalogue":"Graines"},{"id":"sesame-noir","oldName":"Sésame noir","name":"Sésame noir","botanical":"Graine","catalogue":"Graines"},{"id":"pavot-bleu","oldName":"Pavot bleu","name":"Pavot bleu","botanical":"Graine","catalogue":"Graines"},{"id":"pavot-blanc","oldName":"Pavot blanc","name":"Pavot blanc","botanical":"Graine","catalogue":"Graines"},{"id":"fenugrec","oldName":"Fenugrec","name":"Fenugrec","botanical":"Graine","catalogue":"Graines"},{"id":"lin-brun","oldName":"Lin brun","name":"Lin brun","botanical":"Graine","catalogue":"Graines"},{"id":"lin-dore","oldName":"Lin doré","name":"Lin doré","botanical":"Graine","catalogue":"Graines"},{"id":"chia","oldName":"Chia","name":"Chia","botanical":"Graine","catalogue":"Graines"},{"id":"chanvre-decortique","oldName":"Chanvre graine","name":"Chanvre graine","botanical":"Graine","catalogue":"Graines"},{"id":"tournesol","oldName":"Tournesol","name":"Tournesol","botanical":"Graine","catalogue":"Graines"},{"id":"courge","oldName":"Courge","name":"Courge (graine)","botanical":"Graine","catalogue":"Graines"},{"id":"carthame","oldName":"Carthame","name":"Carthame","botanical":"Graine","catalogue":"Graines"},{"id":"quinoa-souffle","oldName":"Quinoa soufflé","name":"Quinoa soufflé","botanical":"Graine","catalogue":"Graines"},{"id":"amarante-soufflee","oldName":"Amarante soufflée","name":"Amarante soufflée","botanical":"Graine","catalogue":"Graines"},{"id":"coriandre-concassee","oldName":"Coriandre concassée","name":"Coriandre concassée","botanical":"Graine","catalogue":"Graines"},{"id":"moutarde-concassee","oldName":"Moutarde concassée","name":"Moutarde concassée","botanical":"Graine","catalogue":"Graines"},{"id":"cumin-noir","oldName":"Cumin noir","name":"Cumin noir","botanical":"Graine","catalogue":"Graines"},{"id":"graines-de-celeri","oldName":"Céleri graine","name":"Céleri graine","botanical":"Graine","catalogue":"Graines"},{"id":"graines-d-aneth","oldName":"Aneth graine","name":"Aneth graine","botanical":"Graine","catalogue":"Graines"},{"id":"graines-d-oignon","oldName":"Oignon graine","name":"Oignon graine","botanical":"Graine","catalogue":"Graines"},{"id":"rose-comestible","oldName":"Rose comestible","name":"Rose comestible","botanical":"Fleur comestible","catalogue":"Fleurs comestibles"},{"id":"lavande-culinaire","oldName":"Lavande","name":"Lavande","botanical":"Fleur comestible","catalogue":"Fleurs comestibles"},{"id":"fleur-de-sureau","oldName":"Sureau fleur","name":"Sureau fleur","botanical":"Fleur comestible","catalogue":"Fleurs comestibles"},{"id":"hibiscus","oldName":"Hibiscus","name":"Hibiscus","botanical":"Fleur comestible","catalogue":"Fleurs comestibles"},{"id":"bleuet","oldName":"Bleuet","name":"Bleuet","botanical":"Fleur comestible","catalogue":"Fleurs comestibles"},{"id":"calendula","oldName":"Calendula","name":"Calendula","botanical":"Fleur comestible","catalogue":"Fleurs comestibles"},{"id":"violette","oldName":"Violette","name":"Violette","botanical":"Fleur comestible","catalogue":"Fleurs comestibles"},{"id":"jasmin","oldName":"Jasmin","name":"Jasmin","botanical":"Fleur comestible","catalogue":"Fleurs comestibles"},{"id":"fleur-d-oranger","oldName":"Oranger fleur","name":"Fleur d'oranger","botanical":"Fleur comestible","catalogue":"Fleurs comestibles"},{"id":"chrysantheme-comestible","oldName":"Chrysanthème","name":"Chrysanthème","botanical":"Fleur comestible","catalogue":"Fleurs comestibles"},{"id":"trefle-rouge","oldName":"Trèfle rouge","name":"Trèfle rouge","botanical":"Fleur comestible","catalogue":"Fleurs comestibles"},{"id":"primevere","oldName":"Primevère","name":"Primevère","botanical":"Fleur comestible","catalogue":"Fleurs comestibles"},{"id":"fleur-de-courgette","oldName":"Courgette fleur","name":"Courgette fleur","botanical":"Fleur comestible","catalogue":"Fleurs comestibles"},{"id":"fleur-de-fenouil","oldName":"Fenouil fleur","name":"Fenouil fleur","botanical":"Fleur comestible","catalogue":"Fleurs comestibles"},{"id":"fleur-de-basilic","oldName":"Basilic","name":"Basilic","botanical":"Fleur comestible","catalogue":"Herbes aromatiques"},{"id":"ail","oldName":"Ail","name":"Ail","botanical":"Aromate","catalogue":"Légumes"},{"id":"ail-noir","oldName":"Ail noir","name":"Ail noir","botanical":"Aromate","catalogue":"Légumes"},{"id":"echalote","oldName":"Échalote","name":"Échalote","botanical":"Aromate","catalogue":"Légumes"},{"id":"oignon-jaune","oldName":"Oignon jaune","name":"Oignon jaune","botanical":"Aromate","catalogue":"Légumes"},{"id":"oignon-rouge","oldName":"Oignon rouge","name":"Oignon rouge","botanical":"Aromate","catalogue":"Légumes"},{"id":"oignon-nouveau","oldName":"Oignon nouveau","name":"Oignon nouveau","botanical":"Aromate","catalogue":"Légumes"},{"id":"poireau","oldName":"Poireau","name":"Poireau","botanical":"Aromate","catalogue":"Légumes"},{"id":"celeri-branche","oldName":"Céleri branche","name":"Céleri branche","botanical":"Aromate","catalogue":"Légumes"},{"id":"celeri-rave","oldName":"Céleri rave","name":"Céleri rave","botanical":"Aromate","catalogue":"Racines"},{"id":"raifort","oldName":"Raifort","name":"Raifort","botanical":"Aromate","catalogue":"Épices"},{"id":"wasabi-frais","oldName":"Wasabi frais","name":"Wasabi frais","botanical":"Aromate","catalogue":"Épices"},{"id":"citron","oldName":"Citron","name":"Citron","botanical":"Aromate","catalogue":"Agrumes"},{"id":"citron-vert","oldName":"Citron vert","name":"Citron vert","botanical":"Aromate","catalogue":"Agrumes"},{"id":"yuzu","oldName":"Yuzu","name":"Yuzu","botanical":"Aromate","catalogue":"Agrumes"},{"id":"combava","oldName":"Combava (Citrus hystrix)","name":"Combava (Citrus hystrix)","botanical":"Aromate","catalogue":"Agrumes"},{"id":"orange-amere","oldName":"Orange amère","name":"Orange amère","botanical":"Aromate","catalogue":"Agrumes"},{"id":"mandarine","oldName":"Mandarine","name":"Mandarine","botanical":"Aromate","catalogue":"Agrumes"},{"id":"tamarin","oldName":"Tamarin","name":"Tamarin","botanical":"Aromate","catalogue":"Épices"},{"id":"rhubarbe","oldName":"Rhubarbe","name":"Rhubarbe","botanical":"Aromate","catalogue":"Légumes"},{"id":"capres","oldName":"Câpre","name":"Câpre","botanical":"Aromate","catalogue":"Légumineuses"}];
function harmoniseHerbs67(){
 const done='hg-herbs-harmonisation-2981167';if(hgGet(done)==='1')return;
 const byId=new Map(HERB_HARMONISATION_67.map(x=>[x.id,x]));
 if(herbs.length!==180||HERB_HARMONISATION_67.some(x=>!herbs.some(h=>h.id===x.id))){console.warn('Migration Herbes & Épices suspendue : identifiants ou nombre de fiches différents');return;}
 hgSet('hg-herbs-before-harmonisation-2981167',JSON.stringify(herbs));
 for(const h of herbs){const r=byId.get(h.id);if(!r)continue;
  if(h.name===r.oldName)h.name=r.name;
  // Famille d'origine conservée : seul le nouveau champ est renseigné.
  h.catalogCategory=r.catalogue;
 }
 hgSet(herbStore,JSON.stringify(herbs));hgSet(done,'1');
}

let herbs=[], herbKnowledge={accords:[],melanges:[],substitutions:[],techniques:[]}, viewedHerbId=null, previousHerbView='herbs';
function herbUnique(field){return [...new Set(herbs.map(h=>String(h[field]||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}));}
function refreshHerbEditorSelects(h={}){fillEditableSelect($('#herbEditFamily'),herbUnique('family'),h.family||'','Choisir…');fillEditableSelect($('#herbEditCatalogCategory'),herbUnique('catalogCategory'),h.catalogCategory||'','Choisir…');fillEditableSelect($('#herbEditSeason'),herbUnique('season'),h.season||'','Choisir…');fillEditableSelect($('#herbEditIntensity'),herbUnique('intensity'),h.intensity||'','Choisir…');fillEditableSelect($('#herbEditForms'),herbUnique('forms'),h.forms||'','Choisir…');}
function fillHerbSelect(id,values,label){const e=$(id),v=e.value;e.innerHTML=`<option value="">${label}</option>`+values.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('');if(values.includes(v))e.value=v;}
function herbFacetPool(exclude){const q=norm($('#herbSearch')?.value),family=$('#herbFamily')?.value||'',season=$('#herbSeason')?.value||'',intensity=$('#herbIntensity')?.value||'';return herbs.filter(h=>(exclude==='family'||!family||h.family===family)&&(exclude==='season'||!season||h.season===season)&&(exclude==='intensity'||!intensity||h.intensity===intensity)&&(!q||norm(Object.values(h).join(' ')).includes(q)))}
function herbFacetValues(field){return [...new Set(herbFacetPool(field).map(h=>String(h[field]||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}))}
window.hgHerbFacets48=()=>({herbFamily:herbUnique('family'),herbSeason:herbUnique('season'),herbIntensity:herbUnique('intensity')});
function renderHerbFilters(){fillHerbSelect('#herbFamily',herbFacetValues('family'),'Toutes les familles');fillHerbSelect('#herbSeason',herbFacetValues('season'),'Toutes les saisons');fillHerbSelect('#herbIntensity',herbFacetValues('intensity'),'Toutes les intensités');}
const herbBenefits2984=[["Basilic","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Persil","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Ciboulette","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Coriandre (feuilles)","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Menthe poivrée","Huiles essentielles et polyphénols aromatiques","Traditionnellement utilisé en infusion pour le confort digestif et la détente"],["Menthe verte","Huiles essentielles et polyphénols aromatiques","Traditionnellement utilisé en infusion pour le confort digestif et la détente"],["Thym","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Romarin","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Origan","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Marjolaine","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Sauge","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Estragon","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Aneth","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Cerfeuil","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Laurier","Polyphénols et composés aromatiques variables","Contribue à la diversité des saveurs et à l'apport de composés végétaux"],["Sarriette","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Mélisse","Huiles essentielles et polyphénols aromatiques","Traditionnellement utilisé en infusion pour le confort digestif et la détente"],["Verveine citronnée","Huiles essentielles et polyphénols aromatiques","Traditionnellement utilisé en infusion pour le confort digestif et la détente"],["Hysope","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Livèche","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Fenouil (feuilles)","Polyphénols et composés aromatiques variables","Contribue à la diversité des saveurs et à l'apport de composés végétaux"],["Bourrache","Polyphénols et composés aromatiques variables","Contribue à la diversité des saveurs et à l'apport de composés végétaux"],["Capucine","Polyphénols et composés aromatiques variables","Contribue à la diversité des saveurs et à l'apport de composés végétaux"],["Oseille","Polyphénols et composés aromatiques variables","Contribue à la diversité des saveurs et à l'apport de composés végétaux"],["Ail des ours","Composés soufrés ou phénoliques et huiles aromatiques","Apport antioxydant; traditionnellement associé au confort digestif"],["Shiso","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Culantro","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Citronnelle","Huiles essentielles, flavonoïdes et composés citronnés","Apport aromatique et antioxydant; aide à parfumer sans ajouter beaucoup de sel ou sucre"],["Feuille de curry","Polyphénols et composés aromatiques variables","Contribue à la diversité des saveurs et à l'apport de composés végétaux"],["Épazote","Polyphénols et composés aromatiques variables","Contribue à la diversité des saveurs et à l'apport de composés végétaux"],["Anis vert","Huiles essentielles et polyphénols aromatiques","Apport antioxydant et aromatique; utile pour parfumer sans excès de sucre"],["Badiane","Huiles essentielles et polyphénols aromatiques","Apport antioxydant et aromatique; utile pour parfumer sans excès de sucre"],["Cumin","Fibres, minéraux et composés aromatiques variables","Soutient la diversité alimentaire; certaines graines contribuent aux apports en fibres et minéraux"],["Coriandre (graines)","Fibres, minéraux et composés aromatiques variables","Soutient la diversité alimentaire; certaines graines contribuent aux apports en fibres et minéraux"],["Fenugrec","Fibres, minéraux et composés aromatiques variables","Soutient la diversité alimentaire; certaines graines contribuent aux apports en fibres et minéraux"],["Carvi","Fibres, minéraux et composés aromatiques variables","Soutient la diversité alimentaire; certaines graines contribuent aux apports en fibres et minéraux"],["Nigelle","Fibres, minéraux et composés aromatiques variables","Soutient la diversité alimentaire; certaines graines contribuent aux apports en fibres et minéraux"],["Moutarde jaune","Fibres, minéraux et composés aromatiques variables","Soutient la diversité alimentaire; certaines graines contribuent aux apports en fibres et minéraux"],["Moutarde brune","Fibres, minéraux et composés aromatiques variables","Soutient la diversité alimentaire; certaines graines contribuent aux apports en fibres et minéraux"],["Graines de céleri","Fibres, minéraux et composés aromatiques variables","Soutient la diversité alimentaire; certaines graines contribuent aux apports en fibres et minéraux"],["Graines d'aneth","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Graines de pavot","Fibres, minéraux et composés aromatiques variables","Soutient la diversité alimentaire; certaines graines contribuent aux apports en fibres et minéraux"],["Sésame","Fibres, minéraux et composés aromatiques variables","Soutient la diversité alimentaire; certaines graines contribuent aux apports en fibres et minéraux"],["Ajowan","Fibres, minéraux et composés aromatiques variables","Soutient la diversité alimentaire; certaines graines contribuent aux apports en fibres et minéraux"],["Cardamome verte","Huiles essentielles et polyphénols aromatiques","Apport antioxydant et aromatique; utile pour parfumer sans excès de sucre"],["Cardamome noire","Huiles essentielles et polyphénols aromatiques","Apport antioxydant et aromatique; utile pour parfumer sans excès de sucre"],["Poivre noir","Composés aromatiques, polyphénols; pipérine pour certains poivres","Apporte des antioxydants et relève les plats, ce qui peut aider à réduire le sel"],["Poivre blanc","Composés aromatiques, polyphénols; pipérine pour certains poivres","Apporte des antioxydants et relève les plats, ce qui peut aider à réduire le sel"],["Poivre vert","Composés aromatiques, polyphénols; pipérine pour certains poivres","Apporte des antioxydants et relève les plats, ce qui peut aider à réduire le sel"],["Poivre long","Composés aromatiques, polyphénols; pipérine pour certains poivres","Apporte des antioxydants et relève les plats, ce qui peut aider à réduire le sel"],["Poivre de Sichuan","Composés aromatiques, polyphénols; pipérine pour certains poivres","Apporte des antioxydants et relève les plats, ce qui peut aider à réduire le sel"],["Baies roses","Polyphénols et composés aromatiques variables","Apport aromatique et antioxydant; usage traditionnel en cuisine ou infusion"],["Piment de la Jamaïque","Capsaïcinoïdes (selon variété), caroténoïdes, vitamine E","Antioxydants; les variétés piquantes peuvent stimuler temporairement la thermogenèse"],["Baies de genièvre","Polyphénols et composés aromatiques variables","Contribue à la diversité des saveurs et à l'apport de composés végétaux"],["Sumac","Polyphénols, acides organiques","Antioxydants; apporte une acidité qui peut remplacer une partie du sel"],["Paprika doux","Capsaïcinoïdes (selon variété), caroténoïdes, vitamine E","Antioxydants; les variétés piquantes peuvent stimuler temporairement la thermogenèse"],["Paprika fumé","Capsaïcinoïdes (selon variété), caroténoïdes, vitamine E","Antioxydants; les variétés piquantes peuvent stimuler temporairement la thermogenèse"],["Piment de Cayenne","Capsaïcinoïdes (selon variété), caroténoïdes, vitamine E","Antioxydants; les variétés piquantes peuvent stimuler temporairement la thermogenèse"],["Piment d'Espelette","Capsaïcinoïdes (selon variété), caroténoïdes, vitamine E","Antioxydants; les variétés piquantes peuvent stimuler temporairement la thermogenèse"],["Piment ancho","Capsaïcinoïdes (selon variété), caroténoïdes, vitamine E","Antioxydants; les variétés piquantes peuvent stimuler temporairement la thermogenèse"],["Piment chipotle","Capsaïcinoïdes (selon variété), caroténoïdes, vitamine E","Antioxydants; les variétés piquantes peuvent stimuler temporairement la thermogenèse"],["Piment guajillo","Capsaïcinoïdes (selon variété), caroténoïdes, vitamine E","Antioxydants; les variétés piquantes peuvent stimuler temporairement la thermogenèse"],["Piment d'Alep","Capsaïcinoïdes (selon variété), caroténoïdes, vitamine E","Antioxydants; les variétés piquantes peuvent stimuler temporairement la thermogenèse"],["Piment oiseau","Capsaïcinoïdes (selon variété), caroténoïdes, vitamine E","Antioxydants; les variétés piquantes peuvent stimuler temporairement la thermogenèse"],["Curcuma","Composés soufrés ou phénoliques et huiles aromatiques","Apport antioxydant; traditionnellement associé au confort digestif"],["Gingembre","Composés soufrés ou phénoliques et huiles aromatiques","Apport antioxydant; traditionnellement associé au confort digestif"],["Galanga","Composés soufrés ou phénoliques et huiles aromatiques","Apport antioxydant; traditionnellement associé au confort digestif"],["Zédoaire","Composés soufrés ou phénoliques et huiles aromatiques","Apport antioxydant; traditionnellement associé au confort digestif"],["Raifort","Composés soufrés ou phénoliques et huiles aromatiques","Apport antioxydant; traditionnellement associé au confort digestif"],["Wasabi","Composés soufrés ou phénoliques et huiles aromatiques","Apport antioxydant; traditionnellement associé au confort digestif"],["Safran","Crocin, crocétine, safranal","Riche en composés antioxydants; utilisé en très petites quantités"],["Cannelle de Ceylan","Huiles essentielles et polyphénols aromatiques","Apport antioxydant et aromatique; utile pour parfumer sans excès de sucre"],["Cannelle cassia","Huiles essentielles et polyphénols aromatiques","Apport antioxydant et aromatique; utile pour parfumer sans excès de sucre"],["Clou de girofle","Huiles essentielles et polyphénols aromatiques","Apport antioxydant et aromatique; utile pour parfumer sans excès de sucre"],["Noix de muscade","Huiles essentielles et polyphénols aromatiques","Apport antioxydant et aromatique; utile pour parfumer sans excès de sucre"],["Macis","Huiles essentielles et polyphénols aromatiques","Apport antioxydant et aromatique; utile pour parfumer sans excès de sucre"],["Vanille","Huiles essentielles et polyphénols aromatiques","Apport antioxydant et aromatique; utile pour parfumer sans excès de sucre"],["Cacao non sucré","Flavanols, magnésium, fer","Antioxydants et apport minéral lorsqu'il est peu sucré"],["Réglisse","Glycyrrhizine et flavonoïdes","Usage traditionnel digestif; prudence en consommation importante ou régulière"],["Asafoetida","Composés soufrés ou phénoliques et huiles aromatiques","Apport antioxydant; traditionnellement associé au confort digestif"],["Amchoor","Acides organiques, polyphénols, fibres variables","Saveur acidulée; contribue à aromatiser les plats avec moins de sel"],["Tamarin","Acides organiques, polyphénols, fibres variables","Saveur acidulée; contribue à aromatiser les plats avec moins de sel"],["Kokum","Acides organiques, polyphénols, fibres variables","Saveur acidulée; contribue à aromatiser les plats avec moins de sel"],["Achiote / roucou","Caroténoïdes, notamment bixine","Colorant naturel et apport antioxydant"],["Mahleb","Huiles essentielles et polyphénols aromatiques","Apport antioxydant et aromatique; utile pour parfumer sans excès de sucre"],["Mastic de Chios","Huiles essentielles et polyphénols aromatiques","Apport antioxydant et aromatique; utile pour parfumer sans excès de sucre"],["Cubèbe","Composés aromatiques, polyphénols; pipérine pour certains poivres","Apporte des antioxydants et relève les plats, ce qui peut aider à réduire le sel"],["Maniguette","Composés aromatiques, polyphénols; pipérine pour certains poivres","Apporte des antioxydants et relève les plats, ce qui peut aider à réduire le sel"],["Poivre de Timut","Composés aromatiques, polyphénols; pipérine pour certains poivres","Apporte des antioxydants et relève les plats, ce qui peut aider à réduire le sel"],["Poivre de Kampot","Composés aromatiques, polyphénols; pipérine pour certains poivres","Apporte des antioxydants et relève les plats, ce qui peut aider à réduire le sel"],["Poivre de Tasmanie","Composés aromatiques, polyphénols; pipérine pour certains poivres","Apporte des antioxydants et relève les plats, ce qui peut aider à réduire le sel"],["Poivre de Selim","Composés aromatiques, polyphénols; pipérine pour certains poivres","Apporte des antioxydants et relève les plats, ce qui peut aider à réduire le sel"],["Poivre de Voatsiperifery","Composés aromatiques, polyphénols; pipérine pour certains poivres","Apporte des antioxydants et relève les plats, ce qui peut aider à réduire le sel"],["Poivre de Penja","Composés aromatiques, polyphénols; pipérine pour certains poivres","Apporte des antioxydants et relève les plats, ce qui peut aider à réduire le sel"],["Sansho","Composés aromatiques, polyphénols; pipérine pour certains poivres","Apporte des antioxydants et relève les plats, ce qui peut aider à réduire le sel"],["Lavande culinaire","Huiles essentielles et polyphénols aromatiques","Traditionnellement utilisé en infusion pour le confort digestif et la détente"],["Rose (pétales)","Polyphénols et composés aromatiques variables","Apport aromatique et antioxydant; usage traditionnel en cuisine ou infusion"],["Fleur d'oranger","Polyphénols et composés aromatiques variables","Apport aromatique et antioxydant; usage traditionnel en cuisine ou infusion"],["Hibiscus","Polyphénols et composés aromatiques variables","Apport aromatique et antioxydant; usage traditionnel en cuisine ou infusion"],["Camomille","Huiles essentielles et polyphénols aromatiques","Traditionnellement utilisé en infusion pour le confort digestif et la détente"],["Tilleul","Huiles essentielles et polyphénols aromatiques","Traditionnellement utilisé en infusion pour le confort digestif et la détente"],["Myrte","Polyphénols et composés aromatiques variables","Apport aromatique et antioxydant; usage traditionnel en cuisine ou infusion"],["Feuille de figuier","Polyphénols et composés aromatiques variables","Apport aromatique et antioxydant; usage traditionnel en cuisine ou infusion"],["Feuille de combava","Huiles essentielles, flavonoïdes et composés citronnés","Apport aromatique et antioxydant; aide à parfumer sans ajouter beaucoup de sel ou sucre"],["Zeste de citron","Huiles essentielles, flavonoïdes et composés citronnés","Apport aromatique et antioxydant; aide à parfumer sans ajouter beaucoup de sel ou sucre"],["Zeste d'orange","Huiles essentielles, flavonoïdes et composés citronnés","Apport aromatique et antioxydant; aide à parfumer sans ajouter beaucoup de sel ou sucre"],["Zeste de combava","Huiles essentielles, flavonoïdes et composés citronnés","Apport aromatique et antioxydant; aide à parfumer sans ajouter beaucoup de sel ou sucre"],["Pandan","Polyphénols et composés aromatiques variables","Apport aromatique et antioxydant; usage traditionnel en cuisine ou infusion"],["Menthe chocolat","Huiles essentielles et polyphénols aromatiques","Traditionnellement utilisé en infusion pour le confort digestif et la détente"],["Basilic thaï","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Basilic sacré (tulsi)","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Basilic citron","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Origan mexicain","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Thym citron","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Sauge ananas","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Estragon mexicain","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Ciboule","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Ail","Composés soufrés ou phénoliques et huiles aromatiques","Apport antioxydant; traditionnellement associé au confort digestif"],["Échalote séchée","Composés soufrés ou phénoliques et huiles aromatiques","Apport antioxydant; traditionnellement associé au confort digestif"],["Oignon séché","Composés soufrés ou phénoliques et huiles aromatiques","Apport antioxydant; traditionnellement associé au confort digestif"],["Angélique","Polyphénols et composés aromatiques variables","Apport aromatique et antioxydant; usage traditionnel en cuisine ou infusion"],["Anis hysope","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Mélilot","Polyphénols et composés aromatiques variables","Apport aromatique et antioxydant; usage traditionnel en cuisine ou infusion"],["Cerfeuil musqué","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Persil plat","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Persil frisé","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Menthe marocaine","Huiles essentielles et polyphénols aromatiques","Traditionnellement utilisé en infusion pour le confort digestif et la détente"],["Menthe pomme","Huiles essentielles et polyphénols aromatiques","Traditionnellement utilisé en infusion pour le confort digestif et la détente"],["Sarriette d'hiver","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"],["Sarriette d'été","Polyphénols, composés aromatiques; vitamines variables selon la plante","Contribue à la diversité végétale et antioxydante; permet d'aromatiser avec moins de sel"]];
function herbBenefitMatchKey2984(value){return norm(String(value||'').replace(/\([^)]*\)/g,' ').replace(/[’']/g,' ').replace(/[-–—]/g,' ')).replace(/\s+/g,' ').trim();}
function applyHerbBenefits2984(items){
  const migrationKey='hg-migration-herb-benefits-2984';
  if(hgGet(migrationKey)==='1')return false;
  const byName=new Map();
  herbBenefits2984.forEach(([name,apports,bienfaits])=>{
    const full=norm(name), simple=herbBenefitMatchKey2984(name);
    byName.set(full,{apports,bienfaits}); if(simple&&!byName.has(simple))byName.set(simple,{apports,bienfaits});
  });
  let changed=0;
  items.forEach(h=>{const info=byName.get(norm(h.name))||byName.get(herbBenefitMatchKey2984(h.name));if(!info)return;h.benefits=`Apports : ${info.apports}\nBienfaits : ${info.bienfaits}`;changed++;});
  hgSet(migrationKey,'1');
  if(changed)hgSet(herbStore,JSON.stringify(items));
  console.info(`v2.9.8.4 — Bienfaits Herbes & Épices : ${changed} fiche(s) mise(s) à jour.`);
  return changed>0;
}
function mergeHerbText(a,b){const x=String(a||'').trim(),y=String(b||'').trim();if(!x)return y;if(!y||x===y)return x;return x+'\n'+y;}
function migrateHerbFields(h){
 const p=mergeHerbText(h.idealFoods,h.recommendedPairings),c=mergeHerbText(h.cookingBehavior,h.preparation);
 if(!Object.prototype.hasOwnProperty.call(h,'pairings'))h.pairings=p;
 else h.pairings=mergeHerbText(h.pairings,p);
 h.preparation=c;
 delete h.idealFoods;delete h.recommendedPairings;delete h.cookingBehavior;
 return h;
}
function normalizeHerb(h={}){return {...h,id:String(h.id||slug(h.name||'plante')),name:String(h.name||'Plante sans nom')};}
async function initHerbs(){
 try{
  const res=await fetch(`herbs-spices.json?_=${Date.now()}`,{cache:'no-store'}),payload=res.ok?await res.json():{herbs:[]};
  herbKnowledge={accords:payload.accords||[],melanges:payload.melanges||[],substitutions:payload.substitutions||[],techniques:payload.techniques||[]};
  const stored=JSON.parse(hgGet(herbStore)||'null');
  herbs=(stored&&stored.length?stored:payload.herbs||[]).map(normalizeHerb).map(migrateHerbFields);
  // v2.9.8.11.48 : harmonisation des noms validés, sans toucher aux autres champs.
  {const m={"achillee-millefeuille":"Achillée millefeuille","agastache":"Agastache","ail":"Ail","ail-des-ours":"Ail des ours","ail-noir":"Ail noir","ajowan":"Ajowan (Cumin royal)","amarante-soufflee":"Amarante soufflée","amchoor":"Amchoor","aneth":"Aneth","angelique":"Angélique","anis-etoile":"Anis étoilé","anis-vert":"Anis vert","armoise":"Armoise","asafoetida":"Asafoetida","asperule-odorante":"Aspérule odorante","baies-roses":"Baie rose","basilic-citron":"Basilic citron","basilic-genois":"Basilic génois","basilic-pourpre":"Basilic pourpre","basilic-thai":"Basilic thaï","bleuet":"Bleuet","bourrache":"Bourrache","calendula":"Calendula","camomille":"Camomille","cannelle-cassia":"Cannelle Cassia (Cannelle de Chine)","cannelle-de-ceylan":"Cannelle de Ceylan","capres":"Câpre","capucine":"Capucine","cardamome-noire":"Cardamome noire","cardamome-verte":"Cardamome verte","carthame":"Carthame","carvi":"Carvi","celeri-branche":"Céleri branche","celeri-rave":"Céleri rave","cerfeuil":"Cerfeuil","chanvre-decortique":"Chanvre graine","chia":"Chia","chrysantheme-comestible":"Chrysanthème","ciboule":"Ciboule","ciboulette":"Ciboulette","citron":"Citron","citron-noir-seche":"Citron noir séché","citron-vert":"Citron vert","citronnelle":"Citronnelle","clou-de-girofle":"Clou de girofle","combava":"Combava (Citrus hystrix)","coriandre-concassee":"Coriandre concassée","coriandre-fraiche":"Coriandre fraîche","coriandre-graine":"Coriandre graine","courge":"Courge","cresson-alenois":"Cresson alénois","cresson-de-fontaine":"Cresson de fontaine","cubebe":"Cubèbe","culantro":"Culantro","cumin":"Cumin","cumin-noir":"Cumin noir","curcuma":"Curcuma","echalote":"Échalote","epazote":"Épazote","estragon-francais":"Estragon","fenouil-feuille":"Fenouil feuille","fenouil-graine":"Fenouil graine","fenugrec":"Fenugrec","feuille-de-celeri":"Céleri feuille","feuille-de-combava":"Combava feuille","feuille-de-curry":"Kaloupilé (Feuille de curry)","feuille-de-fenugrec":"Fenugrec feuille","feuille-de-moutarde":"Moutarde feuille","feuille-de-pandan":"Pandan feuille","feve-tonka":"Tonka fève","fleur-de-basilic":"Basilic","fleur-de-courgette":"Courgette fleur","fleur-de-fenouil":"Fenouil fleur","fleur-de-sureau":"Sureau fleur","fleur-d-oranger":"Oranger fleur","galanga":"Galanga","genievre":"Genièvre","gingembre":"Gingembre","graines-d-aneth":"Aneth graine","graines-de-celeri":"Céleri graine","graines-de-paradis":"Graines de paradis","graines-d-oignon":"Oignon graine","hibiscus":"Hibiscus","hysope":"Hysope","jasmin":"Jasmin","laurier-sauce":"Laurier sauce","lavande-culinaire":"Lavande","lin-brun":"Lin brun","lin-dore":"Lin doré","liveche":"Livèche","macis":"Macis","mahaleb":"Mahaleb","mandarine":"Mandarine","maniguette":"Maniguette","marjolaine":"Marjolaine","mauve":"Mauve","melilot":"Mélilot","melisse":"Mélisse","menthe-marocaine":"Menthe marocaine","menthe-poivree":"Menthe poivrée","menthe-verte":"Menthe verte","mertensia-maritime":"Mertensia maritime","mitsuba":"Mitsuba","monarde":"Monarde","moutarde-concassee":"Moutarde concassée","moutarde-jaune":"Moutarde jaune","moutarde-noire":"Moutarde noire","myrte":"Myrte","nigelle":"Nigelle","noix-de-muscade":"Noix de muscade","oignon-jaune":"Oignon jaune","oignon-nouveau":"Oignon nouveau","oignon-rouge":"Oignon rouge","orange-amere":"Orange amère","origan-grec":"Origan grec","origan-mexicain":"Origan mexicain","ortie":"Ortie","oseille":"Oseille","paprika-doux":"Paprika doux","paprika-fort":"Paprika fort","paprika-fume":"Paprika fumé","pavot-blanc":"Pavot blanc","pavot-bleu":"Pavot bleu","persil-frise":"Persil frisé","persil-plat":"Persil plat","piment-ancho":"Piment ancho","piment-chipotle":"Piment chipotle","piment-de-cayenne":"Piment de Cayenne","piment-de-jamaique":"Piment de Jamaïque","piment-d-espelette":"Piment d'Espelette","piment-guajillo":"Piment guajillo","piment-habanero":"Piment habanero","piment-oiseau":"Piment oiseau","pimprenelle":"Pimprenelle","pissenlit":"Pissenlit","plantain-lanceole":"Plantain lancéolé","poireau":"Poireau","poivre-blanc":"Poivre blanc","poivre-de-kampot":"Poivre de Kampot","poivre-de-sichuan":"Poivre de Sichuan","poivre-long":"Poivre long","poivre-noir":"Poivre noir","poivre-sansho":"Poivre Sansho","poivre-vert":"Poivre vert","pourpier":"Pourpier","primevere":"Primevère","quinoa-souffle":"Quinoa soufflé","raifort":"Raifort","rau-ram":"Rau ram","reglisse":"Réglisse","reine-des-pres":"Reine-des-prés","rhubarbe":"Rhubarbe","rocou":"Rocou","romarin":"Romarin","roquette":"Roquette","rose-comestible":"Rose comestible","safran":"Safran","sarriette-d-ete":"Sarriette d'été","sarriette-d-hiver":"Sarriette d'hiver","sauge-ananas":"Sauge ananas","sauge-officinale":"Sauge officinale","serpolet":"Serpolet","sesame-blanc":"Sésame blanc","sesame-noir":"Sésame noir","shiso-rouge":"Shiso rouge","shiso-vert":"Shiso vert","stevia-feuille":"Stévia feuille","sumac":"Sumac","tagete-citron":"Tagète citron","tamarin":"Tamarin","thym-citron":"Thym citron","thym-commun":"Thym","tournesol":"Tournesol","trefle-rouge":"Trèfle rouge","vanille":"Vanille","verveine-citronnee":"Verveine citronnée","violette":"Violette","wasabi-en-poudre":"Wasabi poudre","wasabi-frais":"Wasabi frais","yuzu":"Yuzu"};let changed=false;for(const item of herbs){const next=m[String(item.id)];if(next&&item.name!==next){item.name=next;changed=true}}if(changed)hgSet(herbStore,JSON.stringify(herbs));}
  harmoniseHerbs67();
  hgSet(herbStore,JSON.stringify(herbs));
  applyHerbBenefits2984(herbs);
  renderHerbFilters();renderHerbs();
 }catch(e){console.error('Grand Herbier',e);herbs=[];renderHerbs();}
}
function hgCatalogMasterName(id){if(!id)return null;try{const rows=JSON.parse(hgGet('hg-ingredient-catalog-v1')||'[]');return rows.find(c=>String(c.id)===String(id))?.name||null}catch{return null}}
function herbFiltered(){const unlinked=hgAssocRead('hg-encyclopedias-unlinked-v83',{});/* Résoudre les noms une seule fois par recherche, sans relire le Catalogue pour chaque fiche. */let masterNames=new Map();try{masterNames=new Map(JSON.parse(hgGet('hg-ingredient-catalog-v1')||'[]').map(c=>[String(c.id),c.name]))}catch(e){console.warn('Catalogue maître indisponible',e)}for(const h of herbs){const n=masterNames.get(String(h.catalogId||h.catalogueId||''));if(n)h.name=n;}const q=norm($('#herbSearch')?.value),family=$('#herbFamily')?.value||'',season=$('#herbSeason')?.value||'',intensity=$('#herbIntensity')?.value||'';return herbs.filter(h=>hgEncyVisibleRow('herbs',h,unlinked)&&(!family||h.family===family)&&(!season||h.season===season)&&(!intensity||h.intensity===intensity)&&(!q||norm(Object.values(h).join(' ')).includes(q))).sort((a,b)=>a.name.localeCompare(b.name,'fr',{sensitivity:'base'}));}
function herbCard(h){return `<article class="herb-card"><button data-view-herb="${esc(h.id)}"><div class="herb-card-title"><h3>${esc(h.name)}</h3><span class="meta">${esc([h.family,h.intensity].filter(Boolean).join(' · '))}</span></div><p>${esc(h.flavor||h.uses||'')}</p><div class="badges">${[h.season,h.origin,h.dishTypes].filter(Boolean).slice(0,3).map(x=>`<span>${esc(x)}</span>`).join('')}</div></button></article>`;}
// v3.0.36 : vues Recettes dans les deux encyclopédies historiques (lecture seule des associations).
const hgLegacyModes={herbs:'products',produce:'products'};
function hgLegacyPreparationRecipes(kind){return recipes.filter(r=>r.encyclopediaPreparation===kind).sort((a,b)=>a.title.localeCompare(b.title,'fr',{sensitivity:'base'}));}
function hgLegacyRecipeCards(kind){
 const prefix=kind==='herbs'?'herb':'produce';
 const q=norm(document.getElementById(prefix+'Search')?.value||'');
 return hgLegacyPreparationRecipes(kind).filter(r=>!q||norm([r.title,r.category,(r.tags||[]).join(' ')].join(' ')).includes(q));
}
function hgLegacySetMode(kind,mode){
 hgLegacyModes[kind]=mode;
 const prefix=kind==='herbs'?'herb':'produce';
 document.getElementById(prefix+'Products')?.classList.toggle('primary',mode==='products');
 document.getElementById(prefix+'Preparations')?.classList.toggle('primary',mode==='preparations');
 const searchGrid=document.querySelector('#'+kind+' .'+(kind==='herbs'?'herb':'produce')+'-search-grid');
 if(searchGrid)searchGrid.querySelectorAll('label').forEach((el,i)=>{if(i>0)el.hidden=mode==='preparations'});
 if(kind==='herbs')renderHerbs();else renderProduce();
}
for(const kind of ['herbs','produce']){
 const prefix=kind==='herbs'?'herb':'produce';
 document.getElementById(prefix+'Products')?.addEventListener('click',()=>hgLegacySetMode(kind,'products'));
 document.getElementById(prefix+'Preparations')?.addEventListener('click',()=>hgLegacySetMode(kind,'preparations'));
}
window.addEventListener('hg:recipe-saved',e=>{
 const kind=e.detail?.encyclopediaPreparation;
 if(kind==='herbs'||kind==='produce')hgLegacySetMode(kind,'preparations');
 else{if(hgLegacyModes.herbs==='preparations')renderHerbs();if(hgLegacyModes.produce==='preparations')renderProduce();}
});
function renderHerbs(){const count=$('#herbCount'),list=$('#herbList');if(!count||!list)return;if(hgLegacyModes.herbs==='preparations'){const found=hgLegacyRecipeCards('herbs');count.textContent=`${found.length} préparation${found.length>1?'s':''}`;list.innerHTML=found.map(r=>`<article class="herb-card"><button type="button" data-hg-legacy-recipe="${esc(r.id)}"><h3>${esc(r.title)}</h3><span class="meta">${esc(r.category||'Préparation')}</span></button>${window.hgMediaSlot?.("recipe",r.id,r.photoId,"small",true)||""}</article>`).join('')||'<p>Aucune préparation associée.</p>';list.querySelectorAll('[data-hg-legacy-recipe]').forEach(b=>b.onclick=()=>showRecipe(b.dataset.hgLegacyRecipe,'herbs'));return}const found=herbFiltered();count.textContent=`${found.length} plante${found.length>1?'s':''} et épice${found.length>1?'s':''}`;list.innerHTML=found.map(herbCard).join('')||'<p>Aucune plante ou épice trouvée.</p>';$$('[data-view-herb]').forEach(b=>b.onclick=()=>showHerb(b.dataset.viewHerb,'herbs'));}
let hgHerbSearchTimer;['#herbSearch','#herbFamily','#herbSeason','#herbIntensity'].forEach(id=>{const e=$(id);if(e)e.addEventListener(e.tagName==='INPUT'?'input':'change',()=>{clearTimeout(hgHerbSearchTimer);if(e.tagName==='INPUT'){hgHerbSearchTimer=setTimeout(()=>{renderHerbFilters();renderHerbs()},160)}else{renderHerbFilters();renderHerbs()}})});
if($('#clearHerbFilters'))$('#clearHerbFilters').onclick=()=>{$('#herbSearch').value='';$('#herbFamily').value='';$('#herbSeason').value='';$('#herbIntensity').value='';renderHerbFilters();renderHerbs();};
if($('#randomHerb'))$('#randomHerb').onclick=()=>{if(hgLegacyModes.herbs==='preparations'){const rows=hgLegacyRecipeCards('herbs');if(!rows.length)return alert('Aucune préparation à découvrir dans cette sélection.');return showRecipe(rows[Math.floor(Math.random()*rows.length)].id,'herbs')}const rows=herbFiltered();if(!rows.length)return alert('Aucune fiche à découvrir dans cette sélection.');showHerb(rows[Math.floor(Math.random()*rows.length)].id,'herbs')};
function terms(s){return String(s||'').split(/[,;+]|\bou\b/gi).map(x=>norm(x)).filter(x=>x.length>2)}
function linkedRecipes(h){
 // Correspondance stricte sur les ingrédients, jamais sur les usages ou associations.
 const target=norm(h.name).trim();
 if(!target)return [];
 let catalogue=[];try{catalogue=JSON.parse(hgGet('hg-ingredient-catalog-v1')||'[]')}catch{}
 const entry=catalogue.find(x=>norm(x.name||x.nom||x.Nom||'')===target);
 const id=entry?.id;
 return recipes.filter(r=>(r.ingredients||[]).some(i=>{
   const name=Array.isArray(i)?i[0]:(i?.name||i?.nom||i?.ingredient||'');
   const ingredientId=Array.isArray(i)?null:(i?.catalogId||i?.catalogueId||i?.catalogue?.id);
   if(id&&ingredientId&&String(id)===String(ingredientId))return true;
   return norm(String(name||'').trim())===target;
 }));
}
function hgDirectProductMention(text,name){
 const value=norm(text),target=norm(name);
 if(!value||!target)return false;
 // Respecter les mots entiers et distinguer « basilic » de « basilic citron ».
 const escapeRegex=v=>v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const re=new RegExp('(^|[^a-z0-9])'+escapeRegex(target)+'(?=$|[^a-z0-9])','g');
 let m;while((m=re.exec(value))){
  const following=value.slice(m.index+m[0].length);
  if(target==='basilic'&&/^\s+(citron|thai|sacre|pourpre)\b/.test(following))continue;
  return true;
 }
 return false;
}
function matchingMixes(h){return (herbKnowledge.melanges||[]).filter(m=>hgDirectProductMention(m['Proportions en volumes'],h.name));}
function matchingSubstitutions(h){return (herbKnowledge.substitutions||[]).filter(s=>hgDirectProductMention(s['Ingrédient manquant'],h.name)||hgDirectProductMention(s['Remplacement'],h.name));}
function matchingAccords(h){return (herbKnowledge.accords||[]).filter(a=>hgDirectProductMention(a['Association signature'],h.name));}
function fieldBlock(title,value,always=false){return value?`<section><h3>${title}</h3><p>${esc(value).replace(/\n/g,'<br>')}</p></section>`:(always?`<section><h3>${title}</h3><p class="muted">—</p></section>`:'');}
// v3.0.70 — Vue pilote Herbes & Épices, en cohérence avec le masque Produit.
function hgHerbViewRow(label,value){const text=String(value??'').trim();return `<div class="hg-herb-view-row"><div class="hg-herb-view-label">${esc(label)}</div><div class="hg-herb-view-value">${text?esc(text).replace(/\n/g,'<br>'):'—'}</div></div>`}
function hgHerbViewMerged(parts){return parts.map(([label,value])=>String(value??'').trim()?`${label} : ${String(value).trim()}`:'').filter(Boolean).join('\n')}
function hgHerbExtraModal(title,html){const dlg=$('#hgHerbExtraDialog');if(!dlg)return;$('#hgHerbExtraTitle').textContent=title;$('#hgHerbExtraBody').innerHTML=html;dlg.showModal()}

// v3.0.75 — présentation partagée des fiches des autres encyclopédies.
function hgSharedDetailRows(rows){return `<div class="hg-herb-view-grid">${rows.map(([label,value])=>hgHerbViewRow(label,value)).join('')}</div>`}
function hgSharedRecipes(name){
 const normalized=norm(name);
 return (typeof recipes!=='undefined'&&Array.isArray(recipes)?recipes:[]).filter(r=>{
  const ingredients=Array.isArray(r.ingredients)?r.ingredients:[];
  return ingredients.some(i=>hgDirectProductMention(typeof i==='string'?i:(i.name||i.ingredient||i.product||''),name));
 });
}
function hgSharedExtraButtons(host,name,origin){
 const area=document.createElement('div');area.className='hg-herb-extra-actions';
 area.innerHTML='<button type="button" data-shared="recipes">Recettes de ton Herbier</button><button type="button" data-shared="techniques">Techniques utiles</button>';
 host.append(area);
 area.querySelector('[data-shared="recipes"]').onclick=()=>{
  const list=hgSharedRecipes(name);
  hgHerbExtraModal('Recettes de ton Herbier · '+name,`<div class="link-list">${list.length?list.map(r=>`<button type="button" data-shared-recipe="${esc(r.id)}">${esc(r.title||r.name)}</button>`).join(''):'<p class="muted">Aucune recette contenant ce produit dans ses ingrédients.</p>'}</div>`);
  $('#hgHerbExtraBody').querySelectorAll('[data-shared-recipe]').forEach(b=>b.onclick=()=>{$('#hgHerbExtraDialog').close();showRecipe(b.dataset.sharedRecipe,origin)});
 };
 area.querySelector('[data-shared="techniques"]').onclick=()=>{
  const matching=(herbKnowledge.techniques||[]).filter(t=>[t['Herbes / épices'],t['Herbes / épices conseillées'],t['Ingrédient'],t['Aliment'],t['Produit'],t['Produits concernés']].some(v=>v&&String(v).split(/[,;\n]/).some(n=>norm(n.trim())===norm(name))));
  const accords=(herbKnowledge.accords||[]).filter(x=>hgDirectProductMention(x['Association signature'],name));
  const mixes=(herbKnowledge.melanges||[]).filter(x=>hgDirectProductMention(x['Proportions en volumes'],name));
  const subs=(herbKnowledge.substitutions||[]).filter(x=>hgDirectProductMention(x['Ingrédient manquant'],name)||hgDirectProductMention(x['Remplacement'],name));
  const section=(title,items,render)=>items.length?`<section class="knowledge-links"><h3>${title}</h3>${items.map(render).join('')}</section>`:'';
  const html=section('Accords par aliment',accords,x=>`<article><strong>${esc(x['Aliment principal'])}</strong><p>${esc([x['Techniques idéales'],x['Association signature']].filter(Boolean).join(' · '))}</p></article>`)+section('Mélanges maison',mixes,x=>`<article><strong>${esc(x['Nom du mélange'])}</strong><p>${esc(x['Proportions en volumes'])}</p></article>`)+section('Substitutions',subs,x=>`<article><strong>${esc(x['Ingrédient manquant'])} → ${esc(x['Remplacement'])}</strong><p>${esc(x['Résultat attendu'])}</p></article>`)+section('Techniques utiles',matching,x=>`<article><strong>${esc(x['Technique'])}</strong><p>${esc(x['Méthode'])}</p></article>`);
  hgHerbExtraModal('Techniques utiles · '+name,`<div class="hg-herb-tech-compact">${html||'<p class="muted">Aucune information spécifique référencée pour ce produit.</p>'}</div>`);
 };
}

// v3.0.78 — Dissociation non destructive des deux encyclopédies historiques.
function hgLegacyDissociate(kind,row){
 if(!row)return;
 const catalog=shoppingCatalogEntries();
 const match=catalog.find(c=>String(c.id)===String(row.catalogId||row.catalogueId||''))||catalog.find(c=>norm(c.name)===norm(row.name));
 if(!match)return alert('Cette fiche n’est pas associée à un produit du Catalogue.');
 if(!confirm(`Dissocier « ${row.name} » du Catalogue ?\nLa fiche, le produit du Catalogue et les recettes seront conservés.`))return;
 const key='hg-encyclopedias-unlinked-v83';let state={};try{state=JSON.parse(hgGet(key)||'{}')}catch(_){}
 state[kind]=[...new Set([...(state[kind]||[]),String(match.id)])];
 hgSet(key,JSON.stringify(state));registerProtectedChange();markDirty();
 if(kind==='herbs'){renderHerbs();switchView('herbs',{top:true})}
 else{renderProduce();switchView('produce',{top:true})}
}
function hgLegacyDissociateButton(kind,row){
 const id=kind==='herbs'?'dissociateViewedHerb':'dissociateViewedProduce';const button=document.getElementById(id);if(!button)return;
 const linked=shoppingCatalogEntries().some(c=>String(c.id)===String(row.catalogId||row.catalogueId||'')||norm(c.name)===norm(row.name));
 button.hidden=!linked;button.onclick=()=>hgLegacyDissociate(kind,row);
}
function showHerb(id,from=''){
 const h=herbs.find(x=>x.id===id);if(!h)return;
 if(from){rememberScroll(from);previousHerbView=from}else if(!previousHerbView)previousHerbView='herbs';viewedHerbId=id;hgLegacyDissociateButton('herbs',h);
 const rec=linkedRecipes(h),mix=matchingMixes(h),sub=matchingSubstitutions(h),acc=matchingAccords(h);
 const recipeHTML=`<div class="link-list">${rec.length?rec.map(r=>`<button type="button" data-herb-recipe="${esc(r.id)}">${esc(r.title)}</button>`).join(''):'<p class="muted">Aucune recette contenant ce produit dans ses ingrédients.</p>'}</div>`;
 const techniqueRows=(herbKnowledge.techniques||[]).filter(t=>{
   const reference=[t['Herbes / épices'],t['Herbes / épices conseillées'],t['Ingrédient'],t['Aliment'],t['Produit'],t['Produits concernés']].filter(Boolean);
   return reference.some(v=>String(v).split(/[,;\n]/).some(part=>norm(part.trim())===norm(h.name)));
 });
 const techSection=(title,rows,render,empty)=>rows.length?`<section class="knowledge-links"><h3>${title}</h3>${rows.map(render).join('')}</section>`:'';
 const techHTML=`<div class="hg-herb-tech-compact">${techSection('Accords par aliment',acc,a=>`<article><strong>${esc(a['Aliment principal'])}</strong><p>${esc([a['Techniques idéales'],a['Association signature']].filter(Boolean).join(' · '))}</p></article>`,'Aucun accord spécifique.')}${techSection('Mélanges maison',mix,m=>`<article><strong>${esc(m['Nom du mélange'])}</strong><p>${esc(m['Proportions en volumes'])}</p><small>${esc(m['Utilisations'])}</small></article>`,'Aucun mélange référencé.')}${techSection('Substitutions',sub,x=>`<article><strong>${esc(x['Ingrédient manquant'])} → ${esc(x['Remplacement'])}</strong><p>${esc(x['Résultat attendu'])}</p></article>`,'Aucune substitution référencée.')}${techSection('Techniques utiles',techniqueRows,t=>`<article><strong>${esc(t['Technique'])}</strong><p>${esc(t['Méthode'])}</p><small>${esc(t['Point de vigilance'])}</small></article>`,'Aucune technique spécifique référencée.')}${!(acc.length||mix.length||sub.length||techniqueRows.length)?'<p class="muted">Aucune information spécifique référencée pour ce produit.</p>':''}</div>`;
 const merged=(title,parts)=>hgHerbViewRow(title,hgHerbViewMerged(parts));
 $('#herbViewContent').innerHTML=`<div class="herb-detail-head hg-herb-compact-head"><div class="hg-herb-heading-text"><div class="meta">${esc([h.family,h.catalogCategory,h.origin,h.season].filter(Boolean).join(' · '))}</div><h2>${esc(h.name)}</h2><p class="herb-flavor">${esc(h.flavor||'')}</p><div class="badges">${[h.intensity,h.forms,h.worldCuisines].filter(Boolean).map(x=>`<span>${esc(x)}</span>`).join('')}</div></div></div><div class="hg-herb-view-grid">${hgHerbViewRow('Nom',h.name)}${hgHerbViewRow('Catégorie Catalogue',h.catalogCategory)}${hgHerbViewRow('Disponibilité/Saison',h.season)}${hgHerbViewRow('Description',h.description)}${merged('Partie utilisée / Intensité et Formes',[['Intensité',h.intensity],['Formes',h.forms]])}${merged('Localisation / Origine / Catégorie botanique',[['Catégorie botanique',h.family],['Origine',h.origin]])}${merged('Utilisations culinaires / Quantités',[['Profil gustatif',h.flavor],['Utilisations culinaires',h.uses],['Quantité indicative',h.quantity]])}${merged('Modes de préparation',[['Préparation',h.preparation]])}${merged('À associer avec',[['Aliments idéaux',h.idealFoods],['Associations recommandées',h.pairings]])}${hgHerbViewRow('Conservation',h.conservation)}${hgHerbViewRow('Bienfaits / Caractéristiques',h.benefits)}${hgHerbViewRow('Associations renforçant les bienfaits',h.benefitPairings)}${hgHerbViewRow('Substitution',h.substitution)}${merged('Remarques',[['Erreur à éviter',h.avoid],['Où acheter',h.whereToBuy],['Idées de recettes',h.recipeIdeas],['Astuce du chef',h.chefTip]])}</div>`;
 const head=$('#herbViewContent .herb-detail-head');const actions=document.createElement('div');actions.className='hg-herb-extra-actions';actions.innerHTML='<button type="button" data-hg-herb-extra="recipes">Recettes de ton Herbier</button><button type="button" data-hg-herb-extra="techniques">Techniques utiles</button>';head.append(actions);
 actions.querySelector('[data-hg-herb-extra="recipes"]').onclick=()=>{hgHerbExtraModal('Recettes de ton Herbier · '+h.name,recipeHTML);$('#hgHerbExtraBody').querySelectorAll('[data-herb-recipe]').forEach(b=>b.onclick=()=>{$('#hgHerbExtraDialog').close();showRecipe(b.dataset.herbRecipe,'herbView')})};
 actions.querySelector('[data-hg-herb-extra="techniques"]').onclick=()=>hgHerbExtraModal('Techniques utiles · '+h.name,techHTML);
 switchView('herbView',{top:true});
}

function openHerbEditor(id=viewedHerbId){
 if(READONLY)return;
 const existing=herbs.find(x=>x.id===id),h=existing||{id:'',name:''},isNew=!existing;
 $('#herbDialogTitle').textContent=isNew?'Ajouter une plante ou une épice':'Modifier Plante & Épice';
 $('#herbEditId').value=isNew?'':h.id;refreshHerbEditorSelects(h);
 const map={Name:'name',Family:'family',CatalogCategory:'catalogCategory',Origin:'origin',Season:'season',Intensity:'intensity',Forms:'forms',Flavor:'flavor',Uses:'uses',Benefits:'benefits',Pairings:'pairings',Preparation:'preparation',Quantity:'quantity',Substitution:'substitution',Avoid:'avoid',Conservation:'conservation',Where:'whereToBuy',RecipeIdeas:'recipeIdeas',ChefTip:'chefTip'};
 Object.entries(map).forEach(([suffix,key])=>{$(`#herbEdit${suffix}`).value=h[key]||(isNew&&key!=='name'&&key!=='catalogCategory'?'non renseigné':'')});if(isNew)$('#herbEditName').value='';$('#deleteHerb')?.classList.toggle('hidden',isNew);hgHerbPilotLoad();$('#herbDialog').showModal()
}
if($('#newHerb'))$('#newHerb').addEventListener('click',e=>{if(hgLegacyModes.herbs==='preparations'){e.preventDefault();e.stopImmediatePropagation();openEncyclopediaPreparation('herbs');}},true);
if($('#newHerb'))$('#newHerb').onclick=()=>openHerbEditor('');
if($('#editViewedHerb'))$('#editViewedHerb').onclick=()=>openHerbEditor();
if($('#closeHerbDialog'))$('#closeHerbDialog').onclick=()=>$('#herbDialog').close();
if($('#deleteHerb'))$('#deleteHerb').onclick=async()=>{const id=$('#herbEditId').value,h=herbs.find(x=>x.id===id);if(!h)return;if(!confirm(`Supprimer définitivement « ${h.name} » ?`))return;const photoId=h.photoId||'';herbs=herbs.filter(x=>x.id!==id);hgSet(herbStore,JSON.stringify(herbs));if(photoId&&window.hgMediaDeletePhoto)try{await window.hgMediaDeletePhoto(photoId)}catch(err){console.warn('Suppression photo',err)}registerProtectedChange();markDirty();viewedHerbId=null;renderHerbFilters();renderHerbs();$('#herbDialog').close();switchView('herbs')};
// v3.0.5 — Renommage des fiches liées par identifiant Catalogue stable.
function hgRenameLinkedCatalogArticle(catalogId,newName){
 if(!catalogId||!newName)return true;
 const key='hg-ingredient-catalog-v1';let entries;
 try{entries=JSON.parse(hgGet(key)||'[]')}catch{return false}
 if(!Array.isArray(entries))return false;
 const target=entries.find(x=>String(x.id)===String(catalogId));
 if(!target)return false;
 if(entries.some(x=>String(x.id)!==String(catalogId)&&norm(x.name)===norm(newName))){alert('Ce nom existe déjà dans le Catalogue.');return false}
 const oldName=target.name;
 target.name=newName;
 // v3.0.10 : conserver l'historique des désignations par identifiant Catalogue.
 // Une liste créée avant la liaison par ID peut ainsi suivre plusieurs renommages.
 const historyKey='hg-catalog-rename-history-v3010';
 let history={};try{history=JSON.parse(hgGet(historyKey)||'{}')||{}}catch{}
 const previous=Array.isArray(history[String(catalogId)])?history[String(catalogId)]:[];
 const aliases=[...new Set([...previous,oldName].filter(Boolean))];
 const otherNames=new Set(entries.filter(x=>String(x.id)!==String(catalogId)).map(x=>norm(x.name)));
 const aliasNames=new Set(aliases.map(norm).filter(n=>!otherNames.has(n)));
 const renamed=item=>item&&(String(item.catalogId||item.catalogueId||'')===String(catalogId)||(!item.catalogId&&!item.catalogueId&&aliasNames.has(norm(item.name))));

 const stockChanged=[];
 for(const [store,field] of [[stockStore,'stock'],[stockProductStore,'products'],[shoppingStore,'shopping']]){
  let rows;try{rows=JSON.parse(hgGet(store)||'[]')}catch{continue}
  if(!Array.isArray(rows))continue;
  let touched=false;
  for(const item of rows){if(renamed(item)){item.name=newName;if(store!==stockProductStore)item.catalogId=catalogId;touched=true}}
  if(touched)stockChanged.push([store,JSON.stringify(rows),field]);
 }

 // Conserver les fiches et leurs identifiants ; seule la désignation change.
 const stores=['hg-fruits-vegetables-v282','hg-herbs-spices-v28','hg-encyclopedias-v1'];
 const changes=[];
 for(const store of stores){
  let data;try{data=JSON.parse(hgGet(store)||'null')}catch{continue}
  const groups=Array.isArray(data)?[data]:data&&typeof data==='object'?Object.values(data).filter(Array.isArray):[];
  let changed=false;
  for(const rows of groups)for(const item of rows){
   if(String(item.catalogId||item.catalogueId||item.catalogue?.id||'')===String(catalogId)){
    if(item.name!==newName){item.name=newName;changed=true}
   }
  }
  if(changed)changes.push([store,JSON.stringify(data)]);
 }
 try{
  hgSet(key,JSON.stringify(entries));
  history[String(catalogId)]=aliases;hgSet(historyKey,JSON.stringify(history));
  for(const [store,data] of changes)hgSet(store,data);
  for(const [store,data] of stockChanged)hgSet(store,data);
  // Actualiser également les tableaux en mémoire, sans attendre le rechargement.
  for(const item of stock)if(renamed(item)){item.name=newName;item.catalogId=catalogId}
  for(const item of stockProducts)if(renamed(item))item.name=newName;
  for(const item of shopping)if(renamed(item)){item.name=newName;item.catalogId=catalogId}
  if(stockChanged.some(([store])=>store===stockStore))renderStock();
  if(stockChanged.some(([store])=>store===shoppingStore)){
   rememberShoppingAssignments();publishMaVieShoppingStatus();
   if(typeof renderShopping==='function')renderShopping();
  }
  registerProtectedChange();markDirty();
  window.dispatchEvent(new Event('hg:catalog-associations-changed'));
  // Les listes Herbes/Fruits restent en mémoire : les actualiser avant le rendu.
  for(const row of herbs){if(String(row.catalogId||row.catalogueId||'')===String(catalogId))row.name=newName;}
  for(const row of produceItems){if(String(row.catalogId||row.catalogueId||'')===String(catalogId))row.name=newName;}
  renderHerbFilters();renderHerbs();renderProduceFilters();renderProduce();
  window.dispatchEvent(new CustomEvent('hg:catalog-name-changed',{detail:{id:catalogId,oldName,newName}}));
  return true;
 }catch(err){console.error('Synchronisation du nom',err);alert('Renommage non synchronisé : vérifiez la sauvegarde.');return false}
}
// v3.0.91 — Avant suppression Catalogue, figer le dernier nom dans les fiches liées.
// Ne touche ni aux recettes, ni aux autres articles, ni aux fiches non associées.
function hgDetachDeletedCatalogArticle(article){
 const id=String(article?.id||'');if(!id)return false;
 const name=String(article.name||'');
 const stores=['hg-encyclopedias-v1','hg-fruits-vegetables-v282','hg-herbs-spices-v28'];
 const updates=[];
 const detach=row=>{
  if(!row||typeof row!=='object')return false;
  const linked=String(row.catalogId||row.catalogueId||row.catalogue?.id||
   (String(row.id||'').startsWith('catalog:')?String(row.id).slice(8):''));
  if(linked!==id)return false;
  row.name=name;delete row.catalogId;delete row.catalogueId;delete row.catalogue;
  row.needsCatalogLink=true;
  return true;
 };
 try{
  for(const store of stores){
   const raw=hgGet(store);if(!raw)continue;
   const data=JSON.parse(raw);
   const groups=Array.isArray(data)?[data]:data&&typeof data==='object'?Object.values(data).filter(Array.isArray):[];
   let changed=false;
   for(const rows of groups)for(const row of rows)if(detach(row))changed=true;
   if(changed)updates.push([store,JSON.stringify(data)]);
  }
  // Tout préparer avant la première écriture ; conserver l'ancien état en cas d'échec.
  const previous=updates.map(([key])=>[key,hgGet(key)]);
  try{for(const [key,value] of updates)hgSet(key,value)}catch(err){
   for(const [key,value] of previous)try{hgSet(key,value)}catch{}
   throw err;
  }
  // Les encyclopédies gardent aussi des tableaux chargés en mémoire.
  window.dispatchEvent(new CustomEvent('hg:catalog-item-detached',{detail:{id,name}}));
  registerProtectedChange();markDirty();
  return true;
 }catch(err){console.error('Dissociation après suppression Catalogue',err);
  alert('Suppression interrompue : les fiches associées n’ont pas pu être conservées.');return false}
}
// v3.0.68 — Pilote Herbes & Épices : masque Produit du laboratoire.
// Les valeurs historiques restent stockées dans leurs clés d'origine (aucune migration).
const hgHerbPilotGroups=[
 ['Partie utilisée / Intensité et Formes',[['Intensity','Intensité'],['Forms','Formes']]],
 ['Localisation / Origine / Catégorie botanique',[['Family','Catégorie botanique'],['Origin','Origine']]],
 ['Utilisations culinaires / Quantités',[['Flavor','Profil gustatif'],['Uses','Utilisations culinaires'],['Quantity','Quantité indicative']]],
 ['À associer avec',[['IdealFoods','Aliments idéaux'],['Pairings','Associations recommandées']]],
 ['Modes de préparation',[['Cooking','Cuisson'],['Preparation','Préparation']]],
 ['Remarques',[['Avoid','Erreur à éviter'],['Where','Où acheter'],['RecipeIdeas','Idées de recettes'],['ChefTip','Astuce du chef']]]
];
let hgHerbPilotSnapshot={};
function hgHerbPilotLoad(){
 for(const [title,parts] of hgHerbPilotGroups){
  const area=document.querySelector('[data-hg-pilot="'+title+'"]');if(!area)continue;
  area.value=parts.map(([id,label])=>{const node=$('#herbEdit'+id);return node&&node.value.trim()?label+' : '+node.value.trim():''}).filter(Boolean).join('\n');
  hgHerbPilotSnapshot[title]=area.value;
 }
}
function hgHerbPilotSync(){
 for(const [title,parts] of hgHerbPilotGroups){
  const area=document.querySelector('[data-hg-pilot="'+title+'"]');if(!area||area.value===hgHerbPilotSnapshot[title])continue;
  const text=area.value.trim();const lines=text.split('\n');let active=null;const chunks={};
  if(/^(?:[-–—]|non renseigné)$/i.test(text)){for(const [id] of parts)chunks[id]=/^[-–—]$/.test(text)?'–':'non renseigné';lines.length=0;}
  for(const line of lines){
   const match=parts.find(([,label])=>line.toLocaleLowerCase('fr').startsWith(label.toLocaleLowerCase('fr')+' :'));
   if(match){active=match[0];chunks[active]=line.slice(line.indexOf(':')+1).trim();}
   else if(active)chunks[active]+='\n'+line;
   else if(line.trim()){alert('Chaque information du champ « '+title+' » doit commencer par son identifiant suivi de « : ».');area.focus();return false;}
  }
  for(const [id] of parts){const node=$('#herbEdit'+id);if(node){
   const val=(chunks[id]||'').trim();
   if(node.tagName==='SELECT'&&val&&![...node.options].some(o=>o.value===val))node.add(new Option(val,val));
   node.value=val;
  }}
 }
 return true;
}
(function hgInstallHerbPilot(){
 const form=$('#herbForm');if(!form)return;
 form.classList.add('hg-herb-pilot');
 const name=$('#herbEditName')?.closest('label');
 const category=$('#herbEditCatalogCategory')?.closest('label');
 const season=$('#herbEditSeason')?.closest('label');
 const benefits=$('#herbEditBenefits')?.closest('label');
 const conservation=$('#herbEditConservation')?.closest('label');
 const substitution=$('#herbEditSubstitution')?.closest('label');
 const grid=document.createElement('div');grid.className='hg-herb-pilot-grid';
 const field=(title,parts)=>{const label=document.createElement('label');label.textContent=title;const area=document.createElement('textarea');area.rows=2;area.dataset.hgPilot=title;label.append(area);return label};
 const direct=[['Nom',name],['Catégorie Catalogue',category],['Disponibilité/Saison',season],['Description',null],
 ['Partie utilisée / Intensité et Formes',null],['Localisation / Origine / Catégorie botanique',null],
 ['Utilisations culinaires / Quantités',null],['Modes de préparation',null],['À associer avec',null],
 ['Conservation',conservation],['Bienfaits / Caractéristiques',benefits],['Associations renforçant les bienfaits',null],
 ['Substitution',substitution],['Remarques',null]];
 for(const [title,existing] of direct){
  const group=hgHerbPilotGroups.find(x=>x[0]===title);
  if(existing){grid.append(existing);continue}
  const label=field(title,group?.[1]);
  if(!group){label.querySelector('textarea').disabled=true;label.querySelector('textarea').placeholder='—';}
  grid.append(label);
 }
 // Original form controls remain in the DOM for the existing persistence logic.
 const original=document.createElement('div');original.className='hg-herb-pilot-original';
 const actions=form.querySelector('.dialog-actions');
 for(const child of [...form.children])if(child!==actions&&child.id!=='herbEditId'&&child!==grid)original.append(child);
 form.insertBefore(grid,actions);form.insertBefore(original,actions);
 // Restore the original close control outside the hidden legacy fields.
 const closeButton=original.querySelector('#closeHerbDialog');
 if(closeButton){closeButton.classList.add('hg-herb-pilot-close');form.insertBefore(closeButton,grid);}
 // Keep the historical fields accessible to existing handlers but out of view.
 form.addEventListener('submit',e=>{if(!hgHerbPilotSync()){e.preventDefault();e.stopImmediatePropagation()}},true);
})();

if($('#herbForm'))$('#herbForm').onsubmit=async e=>{e.preventDefault();const oldId=$('#herbEditId').value;let h=oldId?herbs.find(x=>x.id===oldId):null;const map={Name:'name',Family:'family',CatalogCategory:'catalogCategory',Origin:'origin',Season:'season',Intensity:'intensity',Forms:'forms',Flavor:'flavor',Uses:'uses',Benefits:'benefits',Pairings:'pairings',Preparation:'preparation',Quantity:'quantity',Substitution:'substitution',Avoid:'avoid',Conservation:'conservation',Where:'whereToBuy',RecipeIdeas:'recipeIdeas',ChefTip:'chefTip'};if(!h){const name=$('#herbEditName').value.trim();let id=slug(name||`plante-${Date.now()}`);if(herbs.some(x=>x.id===id))id=`${id}-${Date.now()}`;h=normalizeHerb({id,name});herbs.push(h)}const nextName=$('#herbEditName').value.trim();if(!nextName)return alert('Indique un nom.');if(h.catalogId&&nextName!==h.name&&!hgRenameLinkedCatalogArticle(h.catalogId,nextName))return;Object.entries(map).forEach(([suffix,key])=>h[key]=$(`#herbEdit${suffix}`).value.trim());const master=shoppingCatalogEntries().find(c=>String(c.id)===String(h.catalogId||h.catalogueId||''));if(master)h.catalogCategory=master.group||'';migrateHerbFields(h);try{await window.hgEncyclopediaRead.persist('herbs',herbs,{read:hgGet,write:hgSet})}catch(err){console.error(err);alert('Enregistrement non confirmé : '+err.message);return}registerProtectedChange();markDirty();renderHerbFilters();renderHerbs();$('#herbDialog').close();showHerb(h.id)};
if($('#backFromHerb'))$('#backFromHerb').onclick=()=>switchView(previousHerbView);


// v2.9.1 — Producteurs consolidés
const produceStore='hg-fruits-vegetables-v282';
let produceItems=[], viewedProduceId=null, previousProduceView='produce';
let produceEditorOrigin=null;
const produceBenefits2983=[["Pomme","Fibres, vitamine C, polyphénols","Transit, satiété et santé cardiovasculaire"],["Poire","Fibres, cuivre, vitamine C","Transit intestinal et satiété"],["Banane","Potassium, vitamine B6, fibres","Fonction musculaire, énergie et transit"],["Orange","Vitamine C, folates, fibres","Immunité et absorption du fer"],["Mandarine","Vitamine C, flavonoïdes","Immunité et antioxydants"],["Clémentine","Vitamine C, folates","Immunité et formation cellulaire"],["Citron","Vitamine C, flavonoïdes","Antioxydants et absorption du fer"],["Pamplemousse","Vitamine C, vitamine A","Immunité et peau"],["Kiwi","Vitamines C et K, fibres","Immunité et digestion"],["Fraise","Vitamine C, manganèse, polyphénols","Antioxydants et santé cardiovasculaire"],["Framboise","Fibres, vitamine C, manganèse","Transit et satiété"],["Mûre","Fibres, vitamines C et K","Transit et antioxydants"],["Myrtille","Anthocyanes, vitamine C, fibres","Santé cardiovasculaire et antioxydants"],["Cassis","Vitamine C, anthocyanes","Immunité et protection cellulaire"],["Groseille","Vitamine C, fibres","Transit et antioxydants"],["Raisin","Polyphénols, vitamine K","Santé cardiovasculaire et antioxydants"],["Cerise","Polyphénols, vitamine C","Protection antioxydante"],["Pêche","Vitamine C, caroténoïdes, eau","Hydratation, peau et vision"],["Nectarine","Vitamine C, caroténoïdes","Peau, vision et antioxydants"],["Abricot","Bêta-carotène, potassium, fibres","Vision, peau et transit"],["Prune","Fibres, vitamine K, polyphénols","Transit et antioxydants"],["Mirabelle","Fibres, caroténoïdes","Transit et protection cellulaire"],["Quetsche","Fibres, polyphénols","Transit et antioxydants"],["Figue","Fibres, potassium, calcium","Transit et apport minéral"],["Datte","Fibres, potassium, glucides","Énergie et transit"],["Grenade","Polyphénols, vitamine C","Protection antioxydante"],["Kaki","Bêta-carotène, fibres, vitamine C","Vision, transit et immunité"],["Coing","Fibres, vitamine C","Transit et satiété"],["Pastèque","Eau, lycopène, vitamine C","Hydratation et antioxydants"],["Melon","Eau, bêta-carotène, vitamine C","Hydratation, peau et vision"],["Ananas","Vitamine C, manganèse","Immunité et métabolisme"],["Mangue","Vitamines A et C, folates","Vision, peau et immunité"],["Papaye","Vitamines C et A, folates","Immunité, peau et digestion"],["Fruit de la passion","Fibres, vitamines A et C","Transit et antioxydants"],["Goyave","Vitamine C, fibres, folates","Immunité et transit"],["Litchi","Vitamine C, cuivre","Immunité et métabolisme"],["Noix de coco","Fibres, manganèse, lipides","Satiété et énergie"],["Avocat","Graisses insaturées, fibres, folates","Santé cardiovasculaire et satiété"],["Carambole","Vitamine C, fibres","Antioxydants et transit"],["Pitaya","Fibres, vitamine C, magnésium","Transit et antioxydants"],["Physalis","Vitamine C, caroténoïdes","Immunité et protection cellulaire"],["Nèfle","Caroténoïdes, fibres, potassium","Vision et transit"],["Nashi","Eau, fibres, vitamine C","Hydratation et transit"],["Canneberge","Polyphénols, vitamine C","Protection antioxydante"],["Sureau (baies cuites)","Anthocyanes, vitamine C","Antioxydants; à consommer cuit"],["Mûre blanche","Fibres, vitamine C, fer","Transit et micronutriments"],["Feijoa","Vitamine C, fibres","Immunité et transit"],["Chérimole","Vitamines B6 et C, fibres","Métabolisme et transit"],["Corossol","Vitamine C, fibres, potassium","Immunité et transit"],["Tamarin","Fibres, magnésium, potassium","Transit et minéraux"],["Kumquat","Vitamine C, fibres","Immunité et transit"],["Pomelo","Vitamine C, potassium","Immunité et équilibre hydrique"],["Bergamote","Vitamine C, flavonoïdes","Apport antioxydant"],["Yuzu","Vitamine C, composés aromatiques","Immunité et antioxydants"],["Longane","Vitamine C, cuivre","Immunité et métabolisme"],["Ramboutan","Vitamine C, cuivre","Immunité et métabolisme"],["Mangoustan","Fibres, vitamine C","Transit et antioxydants"],["Jacquier","Fibres, vitamine C, potassium","Transit et énergie"],["Durian","Fibres, vitamines B, potassium","Énergie et fonction nerveuse"],["Figue de Barbarie","Fibres, vitamine C, magnésium","Transit et antioxydants"],["Açaï","Polyphénols, fibres, lipides","Antioxydants et satiété"],["Aronia","Anthocyanes, polyphénols","Forte contribution antioxydante"],["Argousier","Vitamine C, caroténoïdes","Immunité et protection cellulaire"],["Jujube","Vitamine C, fibres","Immunité et transit"],["Sapote","Fibres, vitamine C, caroténoïdes","Transit, peau et antioxydants"],["Carotte","Bêta-carotène, fibres, potassium","Vision, peau et transit"],["Brocoli","Vitamines C et K, folates, fibres","Immunité, os et transit"],["Chou-fleur","Vitamine C, folates, fibres","Immunité et digestion"],["Chou vert","Vitamines C et K, fibres","Santé osseuse et transit"],["Chou rouge","Anthocyanes, vitamines C et K","Antioxydants et os"],["Chou frisé (kale)","Vitamines K, A et C","Os, vision et immunité"],["Chou de Bruxelles","Vitamines C et K, fibres","Transit et santé osseuse"],["Chou-rave","Vitamine C, fibres, potassium","Immunité et transit"],["Chou chinois","Vitamines A, C, K, folates","Vision, immunité et os"],["Pak-choï","Vitamines A, C, K, calcium","Os, vision et immunité"],["Épinard","Folates, vitamines K et A, fer","Formation cellulaire, os et vision"],["Blette","Vitamines K et A, magnésium","Os et fonction musculaire"],["Laitue","Folates, vitamine K, eau","Hydratation et formation cellulaire"],["Roquette","Vitamine K, folates, calcium","Santé osseuse"],["Mâche","Folates, vitamine C, caroténoïdes","Immunité et vision"],["Endive","Fibres, folates, vitamine K","Transit et os"],["Chicorée","Fibres, folates, vitamine K","Transit et microbiote"],["Cresson","Vitamines K, C et A","Os, immunité et vision"],["Tomate","Lycopène, vitamine C, potassium","Antioxydants et santé cardiovasculaire"],["Poivron rouge","Vitamine C, caroténoïdes","Immunité, peau et vision"],["Poivron vert","Vitamine C, folates, fibres","Immunité et transit"],["Aubergine","Fibres, polyphénols","Transit et antioxydants"],["Courgette","Eau, vitamine C, potassium","Hydratation et fibres"],["Concombre","Eau, vitamine K","Hydratation"],["Courge butternut","Bêta-carotène, fibres, potassium","Vision, peau et transit"],["Potiron","Bêta-carotène, potassium, fibres","Vision et satiété"],["Potimarron","Bêta-carotène, fibres, potassium","Vision et transit"],["Citrouille","Bêta-carotène, vitamine C, fibres","Vision et immunité"],["Pâtisson","Vitamine C, fibres, potassium","Transit et équilibre hydrique"],["Fenouil","Fibres, vitamine C, potassium","Transit et satiété"],["Céleri-branche","Eau, vitamine K, potassium","Hydratation et équilibre hydrique"],["Céleri-rave","Fibres, vitamine K, phosphore","Transit et os"],["Poireau","Fibres, folates, vitamine K","Transit et formation cellulaire"],["Oignon","Flavonoïdes, composés soufrés","Apport antioxydant"],["Ail","Composés soufrés, manganèse","Santé cardiovasculaire"],["Échalote","Flavonoïdes, composés soufrés","Protection antioxydante"],["Artichaut","Fibres, folates, magnésium","Transit et satiété"],["Asperge","Folates, vitamine K, fibres","Formation cellulaire et transit"],["Haricot vert","Fibres, folates, vitamine K","Transit et os"],["Petit pois","Fibres, protéines végétales, folates","Satiété et transit"],["Pois mange-tout","Fibres, vitamine C, folates","Transit et immunité"],["Fève","Protéines végétales, fibres, folates","Satiété et formation cellulaire"],["Maïs doux","Fibres, vitamines B, caroténoïdes","Énergie et transit"],["Betterave","Folates, nitrates naturels, manganèse","Formation cellulaire et circulation"],["Navet","Vitamine C, fibres, potassium","Immunité et transit"],["Panais","Fibres, folates, potassium","Transit et satiété"],["Radis","Vitamine C, eau, composés soufrés","Hydratation et antioxydants"],["Radis noir","Fibres, vitamine C, composés soufrés","Transit et antioxydants"],["Rutabaga","Vitamine C, fibres, potassium","Immunité et transit"],["Topinambour","Inuline, fibres, potassium","Microbiote et transit"],["Salsifis","Fibres, potassium, folates","Transit et satiété"],["Scorsonère","Fibres, potassium, fer","Transit et minéraux"],["Patate douce","Bêta-carotène, fibres, potassium","Vision, satiété et transit"],["Pomme de terre","Potassium, vitamine C, amidon","Énergie et fonction musculaire"],["Manioc","Amidon, vitamine C, manganèse","Énergie; bien cuire"],["Igname","Fibres, potassium, vitamine C","Énergie et transit"],["Taro","Amidon, fibres, potassium","Énergie et satiété"],["Gombo","Fibres, folates, vitamine C","Transit et formation cellulaire"],["Pousses de bambou","Fibres, cuivre, potassium","Transit et minéraux"],["Cœur de palmier","Fibres, cuivre, manganèse","Satiété et minéraux"],["Champignon de Paris","Vitamines B, sélénium, cuivre","Métabolisme et antioxydants"],["Pleurote","Vitamines B, cuivre, fibres","Métabolisme et transit"],["Shiitaké","Vitamines B, cuivre, fibres","Métabolisme énergétique"],["Cèpe","Fibres, cuivre, vitamines B","Transit et métabolisme"],["Girolle","Fibres, cuivre, caroténoïdes","Transit et micronutriments"]];
function applyProduceBenefits2983(items){
  const migrationKey='hg-migration-produce-benefits-2983';
  if(hgGet(migrationKey)==='1')return false;
  const byName=new Map(produceBenefits2983.map(([name,apports,bienfaits])=>[norm(name),{apports,bienfaits}]));
  let changed=0;
  items.forEach(p=>{const info=byName.get(norm(p.name));if(!info)return;p.benefits=`Apports : ${info.apports}\nBienfaits : ${info.bienfaits}`;changed++;});
  hgSet(migrationKey,'1');
  if(changed)hgSet(produceStore,JSON.stringify(items));
  console.info(`v2.9.8.3 — Bienfaits enrichis : ${changed} fiche(s) mise(s) à jour.`);
  return changed>0;
}

// v2.9.8.11.66 — harmonisation validée Végétaux & Dérivés ; Catalogue non modifié.
const PRODUCE_HARMONISATION_66=[{"id":"carotte","oldName":"Carotte","name":"Carotte","botanical":"Légume-racine","catalogue":"Racines"},{"id":"panais","oldName":"Panais","name":"Panais","botanical":"Légume-racine","catalogue":"Racines"},{"id":"navet","oldName":"Navet","name":"Navet","botanical":"Légume-racine","catalogue":"Racines"},{"id":"betterave-rouge","oldName":"Betterave rouge","name":"Betterave rouge","botanical":"Légume-racine","catalogue":"Racines"},{"id":"betterave-jaune","oldName":"Betterave jaune","name":"Betterave jaune","botanical":"Légume-racine","catalogue":"Racines"},{"id":"radis-rouge","oldName":"Radis rouge","name":"Radis","botanical":"Légume-racine","catalogue":"Racines"},{"id":"radis-noir","oldName":"Radis noir","name":"Radis noir","botanical":"Légume-racine","catalogue":"Racines"},{"id":"rutabaga","oldName":"Rutabaga","name":"Rutabaga","botanical":"Légume-racine","catalogue":"Racines"},{"id":"celeri-rave","oldName":"Céleri rave","name":"Céleri rave","botanical":"Légume-racine","catalogue":"Racines"},{"id":"persil-tubereux","oldName":"Persil tubéreux","name":"Persil tubéreux","botanical":"Légume-racine","catalogue":"Racines"},{"id":"oignon-jaune","oldName":"Oignon jaune","name":"Oignon jaune","botanical":"Bulbe","catalogue":"Légumes"},{"id":"oignon-rouge","oldName":"Oignon rouge","name":"Oignon rouge","botanical":"Bulbe","catalogue":"Légumes"},{"id":"oignon-blanc","oldName":"Oignon blanc","name":"Oignon blanc","botanical":"Bulbe","catalogue":"Légumes"},{"id":"echalote","oldName":"Échalote","name":"Échalote","botanical":"Bulbe","catalogue":"Légumes"},{"id":"ail","oldName":"Ail","name":"Ail","botanical":"Bulbe","catalogue":"Légumes"},{"id":"poireau","oldName":"Poireau","name":"Poireau","botanical":"Bulbe","catalogue":"Légumes"},{"id":"pomme-de-terre","oldName":"Pomme de terre","name":"Pomme de terre","botanical":"Tubercule","catalogue":"Légumes"},{"id":"patate-douce","oldName":"Patate douce","name":"Patate douce","botanical":"Tubercule","catalogue":"Légumes"},{"id":"topinambour","oldName":"Topinambour","name":"Topinambour","botanical":"Tubercule","catalogue":"Racines"},{"id":"crosne","oldName":"Crosne","name":"Crosne","botanical":"Tubercule","catalogue":"Légumes"},{"id":"salsifis","oldName":"Salsifis","name":"Salsifis","botanical":"Légume","catalogue":"Légumes"},{"id":"scorsonere","oldName":"Scorsonère","name":"Scorsonère (Salsifis)","botanical":"Légume","catalogue":"Légumes"},{"id":"fenouil","oldName":"Fenouil","name":"Fenouil","botanical":"Légume","catalogue":"Légumes"},{"id":"celeri-branche","oldName":"Céleri branche","name":"Céleri branche","botanical":"Légume","catalogue":"Légumes"},{"id":"epinard","oldName":"Épinard","name":"Épinard","botanical":"Légume-feuille","catalogue":"Légumes"},{"id":"bette","oldName":"Côte de bette","name":"Côte de bette","botanical":"Légume-feuille","catalogue":"Légumes"},{"id":"laitue-romaine","oldName":"Laitue romaine","name":"Laitue romaine","botanical":"Salade","catalogue":"Salades"},{"id":"laitue-pommee","oldName":"Laitue pommée","name":"Laitue pommée","botanical":"Salade","catalogue":"Salades"},{"id":"mache","oldName":"Mâche","name":"Mâche","botanical":"Salade","catalogue":"Salades"},{"id":"roquette","oldName":"Roquette","name":"Roquette (Rucola)","botanical":"Salade","catalogue":"Salades"},{"id":"brocoli","oldName":"Brocoli","name":"Brocoli","botanical":"Chou","catalogue":"Choux"},{"id":"chou-fleur","oldName":"Chou-fleur","name":"Chou-fleur","botanical":"Chou","catalogue":"Choux"},{"id":"chou-blanc","oldName":"Chou blanc","name":"Chou blanc","botanical":"Chou","catalogue":"Choux"},{"id":"chou-rouge","oldName":"Chou rouge","name":"Chou rouge","botanical":"Chou","catalogue":"Choux"},{"id":"chou-de-bruxelles","oldName":"Choux de Bruxelles","name":"Chou de Bruxelles","botanical":"Chou","catalogue":"Choux"},{"id":"chou-rave","oldName":"Chou-rave","name":"Chou-rave","botanical":"Chou","catalogue":"Choux"},{"id":"chou-kale","oldName":"Chou kale","name":"Chou kale","botanical":"Chou","catalogue":"Choux"},{"id":"chou-chinois","oldName":"Chou chinois","name":"Chou chinois","botanical":"Chou","catalogue":"Choux"},{"id":"pak-choi","oldName":"Pak-choï","name":"Pak-choï","botanical":"Chou","catalogue":"Choux"},{"id":"romanesco","oldName":"Romanesco","name":"Romanesco","botanical":"Chou","catalogue":"Choux"},{"id":"tomate","oldName":"Tomate","name":"Tomate","botanical":"Légume-fruit","catalogue":"Légumes"},{"id":"tomate-cerise","oldName":"Tomate cerise","name":"Tomate cerise","botanical":"Légume-fruit","catalogue":"Légumes"},{"id":"courgette","oldName":"Courgette","name":"Courgette","botanical":"Légume-fruit","catalogue":"Cucurbitacés"},{"id":"concombre","oldName":"Concombre","name":"Concombre","botanical":"Légume-fruit","catalogue":"Légumes"},{"id":"aubergine","oldName":"Aubergine","name":"Aubergine","botanical":"Légume-fruit","catalogue":"Légumes"},{"id":"poivron-vert","oldName":"Poivron vert","name":"Poivron vert","botanical":"Légume-fruit","catalogue":"Légumes"},{"id":"poivron-rouge","oldName":"Poivron rouge","name":"Poivron rouge","botanical":"Légume-fruit","catalogue":"Légumes"},{"id":"poivron-jaune","oldName":"Poivron jaune","name":"Poivron jaune","botanical":"Légume-fruit","catalogue":"Légumes"},{"id":"piment-doux","oldName":"Piment doux","name":"Piment doux","botanical":"Légume-fruit","catalogue":"Légumes"},{"id":"courge-spaghetti","oldName":"Courge spaghetti","name":"Courge spaghetti","botanical":"Légume-fruit","catalogue":"Cucurbitacés"},{"id":"potiron","oldName":"Potiron","name":"Potiron","botanical":"Légume-fruit","catalogue":"Cucurbitacés"},{"id":"potimarron","oldName":"Potimarron","name":"Potimarron","botanical":"Légume-fruit","catalogue":"Cucurbitacés"},{"id":"butternut","oldName":"Butternut","name":"Butternut","botanical":"Légume-fruit","catalogue":"Cucurbitacés"},{"id":"courge-musquee","oldName":"Courge musquée","name":"Courge musquée","botanical":"Légume-fruit","catalogue":"Cucurbitacés"},{"id":"patisson","oldName":"Pâtisson","name":"Pâtisson","botanical":"Légume-fruit","catalogue":"Cucurbitacés"},{"id":"mais-doux","oldName":"Maïs doux","name":"Maïs (épi)","botanical":"Légume-fruit","catalogue":"Légumes"},{"id":"gombo","oldName":"Gombo","name":"Gombo","botanical":"Légume-fruit","catalogue":"Légumes"},{"id":"tomatillo","oldName":"Tomatillo","name":"Tomatillo","botanical":"Légume-fruit","catalogue":"Légumes"},{"id":"physalis","oldName":"Physalis","name":"Physalis","botanical":"Légume-fruit","catalogue":"Fruits exotiques"},{"id":"chayote","oldName":"Chayote","name":"Chayote","botanical":"Légume-fruit","catalogue":"Fruits exotiques"},{"id":"pomme","oldName":"Pomme","name":"Pomme","botanical":"Fruit à pépins","catalogue":"Fruits à pépins"},{"id":"poire","oldName":"Poire","name":"Poire","botanical":"Fruit à pépins","catalogue":"Fruits à pépins"},{"id":"coing","oldName":"Coing","name":"Coing","botanical":"Fruit à pépins","catalogue":"Fruits à pépins"},{"id":"nashi","oldName":"Nashi","name":"Nashi","botanical":"Fruit à pépins","catalogue":"Fruits à pépins"},{"id":"pomme-sauvage","oldName":"Pomme sauvage","name":"Pomme sauvage","botanical":"Fruit à pépins","catalogue":"Fruits à pépins"},{"id":"poire-williams","oldName":"Poire Williams","name":"Poire Williams","botanical":"Fruit à pépins","catalogue":"Fruits à pépins"},{"id":"poire-conference","oldName":"Poire Conférence","name":"Poire Conférence","botanical":"Fruit à pépins","catalogue":"Fruits à pépins"},{"id":"pomme-boskoop","oldName":"Pomme Boskoop","name":"Pomme Boskoop","botanical":"Fruit à pépins","catalogue":"Fruits à pépins"},{"id":"pomme-gala","oldName":"Pomme Gala","name":"Pomme Gala","botanical":"Fruit à pépins","catalogue":"Fruits à pépins"},{"id":"pomme-golden","oldName":"Pomme Golden","name":"Pomme Golden","botanical":"Fruit à pépins","catalogue":"Fruits à pépins"},{"id":"abricot","oldName":"Abricot","name":"Abricot","botanical":"Fruit à noyau","catalogue":"Fruits à noyau"},{"id":"peche","oldName":"Pêche","name":"Pêche","botanical":"Fruit à noyau","catalogue":"Fruits à noyau"},{"id":"nectarine","oldName":"Nectarine","name":"Nectarine","botanical":"Fruit à noyau","catalogue":"Fruits à noyau"},{"id":"prune","oldName":"Prune","name":"Prune","botanical":"Fruit à noyau","catalogue":"Fruits à noyau"},{"id":"mirabelle","oldName":"Mirabelle","name":"Mirabelle","botanical":"Fruit à noyau","catalogue":"Fruits à noyau"},{"id":"quetsche","oldName":"Quetsche","name":"Quetsche","botanical":"Fruit à noyau","catalogue":"Fruits à noyau"},{"id":"reine-claude","oldName":"Reine-Claude","name":"Reine-Claude (Prune Reine-Claude)","botanical":"Fruit à noyau","catalogue":"Fruits à noyau"},{"id":"cerise","oldName":"Cerise","name":"Cerise","botanical":"Fruit à noyau","catalogue":"Fruits à noyau"},{"id":"griotte","oldName":"Griotte","name":"Griotte","botanical":"Fruit à noyau","catalogue":"Fruits à noyau"},{"id":"pruneau","oldName":"Pruneau","name":"Pruneau","botanical":"Fruit à noyau","catalogue":"Fruits à noyau"},{"id":"fraise","oldName":"Fraise","name":"Fraise","botanical":"Petit fruit","catalogue":"Fruits des bois"},{"id":"framboise","oldName":"Framboise","name":"Framboise","botanical":"Petit fruit","catalogue":"Fruits des bois"},{"id":"mure","oldName":"Mûre","name":"Mûre","botanical":"Petit fruit","catalogue":"Fruits des bois"},{"id":"myrtille","oldName":"Myrtille","name":"Myrtille","botanical":"Petit fruit","catalogue":"Fruits des bois"},{"id":"cassis","oldName":"Cassis","name":"Cassis","botanical":"Petit fruit","catalogue":"Fruits des bois"},{"id":"groseille","oldName":"Groseille","name":"Groseille","botanical":"Petit fruit","catalogue":"Fruits des bois"},{"id":"airelle","oldName":"Airelle","name":"Airelle","botanical":"Petit fruit","catalogue":"Fruits des bois"},{"id":"sureau-baies","oldName":"Sureau baie","name":"Sureau baie","botanical":"Petit fruit","catalogue":"Fruits des bois"},{"id":"noix","oldName":"Noix","name":"Noix","botanical":"Fruit à coque","catalogue":"Fruits à coque"},{"id":"noisette","oldName":"Noisette","name":"Noisette","botanical":"Fruit à coque","catalogue":"Fruits à coque"},{"id":"orange","oldName":"Orange","name":"Orange","botanical":"Agrume","catalogue":"Agrumes"},{"id":"mandarine","oldName":"Mandarine","name":"Mandarine","botanical":"Agrume","catalogue":"Agrumes"},{"id":"clementine","oldName":"Clémentine","name":"Clémentine","botanical":"Agrume","catalogue":"Agrumes"},{"id":"citron","oldName":"Citron","name":"Citron","botanical":"Agrume","catalogue":"Agrumes"},{"id":"citron-vert","oldName":"Citron vert","name":"Citron vert","botanical":"Agrume","catalogue":"Agrumes"},{"id":"pamplemousse","oldName":"Pamplemousse","name":"Pamplemousse","botanical":"Agrume","catalogue":"Agrumes"},{"id":"pomelo","oldName":"Pomelo","name":"Pomelo","botanical":"Agrume","catalogue":"Agrumes"},{"id":"kumquat","oldName":"Kumquat","name":"Kumquat","botanical":"Agrume","catalogue":"Agrumes"},{"id":"bergamote","oldName":"Bergamote","name":"Bergamote","botanical":"Agrume","catalogue":"Agrumes"},{"id":"yuzu","oldName":"Yuzu","name":"Yuzu","botanical":"Agrume","catalogue":"Agrumes"},{"id":"banane","oldName":"Banane","name":"Banane","botanical":"Fruit exotique","catalogue":"Fruits exotiques"},{"id":"ananas","oldName":"Ananas","name":"Ananas","botanical":"Fruit exotique","catalogue":"Fruits exotiques"},{"id":"mangue","oldName":"Mangue","name":"Mangue","botanical":"Fruit exotique","catalogue":"Fruits à noyau"},{"id":"papaye","oldName":"Papaye","name":"Papaye","botanical":"Fruit exotique","catalogue":"Fruits à pépins"},{"id":"kiwi","oldName":"Kiwi","name":"Kiwi","botanical":"Fruit exotique","catalogue":"Fruits à pépins"},{"id":"grenade","oldName":"Grenade","name":"Grenade","botanical":"Fruit exotique","catalogue":"Fruits exotiques"},{"id":"litchi","oldName":"Litchi","name":"Litchi","botanical":"Fruit exotique","catalogue":"Fruits à noyau"},{"id":"fruit-de-la-passion","oldName":"Fruit de la passion","name":"Fruit de la passion","botanical":"Fruit exotique","catalogue":"Fruits à pépins"},{"id":"kaki","oldName":"Kaki","name":"Kaki","botanical":"Fruit exotique","catalogue":"Baies"},{"id":"noix-de-coco","oldName":"Noix de coco","name":"Noix de coco","botanical":"Fruit exotique","catalogue":"Fruits exotiques"},{"id":"melon","oldName":"Melon","name":"Melon","botanical":"Fruit","catalogue":"Cucurbitacés"},{"id":"pasteque","oldName":"Pastèque","name":"Pastèque","botanical":"Fruit","catalogue":"Cucurbitacés"},{"id":"figue","oldName":"Figue","name":"Figue","botanical":"Fruit","catalogue":"Fruits exotiques"},{"id":"raisin","oldName":"Raisin","name":"Raisin","botanical":"Fruit","catalogue":"Fruits à pépins"},{"id":"rhubarbe","oldName":"Rhubarbe","name":"Rhubarbe","botanical":"Fruit","catalogue":"Légumes"},{"id":"chataigne","oldName":"Châtaigne","name":"Châtaigne","botanical":"Fruit à coque","catalogue":"Fruits à coque"},{"id":"coqueret-du-perou","oldName":"Coqueret du Pérou","name":"Coqueret du Pérou","botanical":"Fruit","catalogue":"Fruits exotiques"},{"id":"canneberge","oldName":"Canneberge","name":"Canneberge","botanical":"Fruit","catalogue":"Fruits"},{"id":"baie-de-goji","oldName":"Baie de goji","name":"Baie de goji","botanical":"Fruit","catalogue":"Fruits"},{"id":"carambole","oldName":"Carambole","name":"Carambole","botanical":"Fruit","catalogue":"Fruits exotiques"},{"id":"concombre-nostrano-mtg74jsi6oa","oldName":"Concombre Nostrano","name":"Concombre Nostrano","botanical":"Légume-fruit","catalogue":"Légumes"}];
function harmoniseProduce66(){
 const done='hg-produce-harmonisation-2981166';if(hgGet(done)==='1')return;
 const byId=new Map(PRODUCE_HARMONISATION_66.map(x=>[x.id,x]));
 if(produceItems.length!==121||PRODUCE_HARMONISATION_66.some(x=>!produceItems.some(p=>p.id===x.id))){console.warn('Migration Végétaux & Dérivés suspendue : identifiants ou nombre de fiches différents');return;}
 hgSet('hg-produce-before-harmonisation-2981166',JSON.stringify(produceItems));
 for(const p of produceItems){const r=byId.get(p.id);if(!r)continue;
  if(p.name===r.oldName)p.name=r.name;
  // L'ancienne catégorie botanique reste inchangée.
  p.catalogCategory=r.catalogue;
 }
 hgSet(produceStore,JSON.stringify(produceItems));hgSet(done,'1');
}
function normalizeProduce(p={}){return {...p,id:String(p.id||slug(p.name||'produit')),name:String(p.name||'Produit sans nom')};}
function produceUnique(field){return [...new Set(produceItems.map(p=>String(p[field]||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}));}
function refreshProduceEditorSelects(p={}){fillEditableSelect($('#produceEditCategory'),produceUnique('category'),p.category||'','Choisir…');fillEditableSelect($('#produceEditCatalogCategory'),produceUnique('catalogCategory'),p.catalogCategory||'','Choisir…');fillEditableSelect($('#produceEditSeason'),produceUnique('season'),p.season||'','Choisir…');}
function fillProduceSelect(id,values,label){const e=$(id),v=e?.value||'';if(!e)return;e.innerHTML=`<option value="">${label}</option>`+values.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('');if(values.includes(v))e.value=v;}
function produceFacetPool(exclude){const q=norm($('#produceSearch')?.value),category=$('#produceCategory')?.value||'',season=$('#produceSeason')?.value||'',availability=$('#produceAvailability')?.value||'';return produceItems.filter(p=>(exclude==='category'||!category||p.category===category)&&(exclude==='season'||!season||p.season===season)&&(exclude==='availability'||!availability||p.availability===availability)&&(!q||norm(Object.values(p).join(' ')).includes(q)))}
function produceFacetValues(field){return [...new Set(produceFacetPool(field).map(p=>String(p[field]||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}))}
window.hgProduceFacets48=()=>({produceCategory:produceUnique('category'),produceSeason:produceUnique('season'),produceAvailability:produceUnique('availability')});
function renderProduceFilters(){fillProduceSelect('#produceCategory',produceFacetValues('category'),'Toutes les catégories');fillProduceSelect('#produceSeason',produceFacetValues('season'),'Toutes les saisons');fillProduceSelect('#produceAvailability',produceFacetValues('availability'),'Toutes les disponibilités');}
async function initProduce(){
 try{
  const res=await fetch(`fruits-vegetables.json?_=${Date.now()}`,{cache:'no-store'}),payload=res.ok?await res.json():{products:[]};
  const stored=JSON.parse(hgGet(produceStore)||'null');
  produceItems=(stored&&stored.length?stored:payload.products||[]).map(normalizeProduce);
  // v2.9.8.11.48 : harmonisation des noms validés, sans toucher aux autres champs.
  {const m={"abricot":"Abricot","ail":"Ail","airelle":"Airelle","ananas":"Ananas","aubergine":"Aubergine","baie-de-goji":"Baie de goji","banane":"Banane","bergamote":"Bergamote","bette":"Côte de bette","betterave-jaune":"Betterave jaune","betterave-rouge":"Betterave rouge","brocoli":"Brocoli","butternut":"Butternut","canneberge":"Canneberge","carambole":"Carambole","carotte":"Carotte","cassis":"Cassis","celeri-branche":"Céleri branche","celeri-rave":"Céleri rave","cerise":"Cerise","chataigne":"Châtaigne","chayote":"Chayote","chou-blanc":"Chou blanc","chou-chinois":"Chou chinois","chou-de-bruxelles":"Choux de Bruxelles","chou-kale":"Chou kale","chou-rouge":"Chou rouge","chou-fleur":"Chou-fleur","chou-rave":"Chou-rave","citron":"Citron","citron-vert":"Citron vert","clementine":"Clémentine","coing":"Coing","concombre":"Concombre","coqueret-du-perou":"Coqueret du Pérou","courge-musquee":"Courge musquée","courge-spaghetti":"Courge spaghetti","courgette":"Courgette","crosne":"Crosne","echalote":"Échalote","epinard":"Épinard","fenouil":"Fenouil","figue":"Figue","fraise":"Fraise","framboise":"Framboise","fruit-de-la-passion":"Fruit de la passion","gombo":"Gombo","grenade":"Grenade","griotte":"Griotte","groseille":"Groseille","kaki":"Kaki","kiwi":"Kiwi","kumquat":"Kumquat","laitue-pommee":"Laitue pommée","laitue-romaine":"Laitue romaine","litchi":"Litchi","mache":"Mâche","mais-doux":"Maïs doux","mandarine":"Mandarine","mangue":"Mangue","melon":"Melon","mirabelle":"Mirabelle","mure":"Mûre","myrtille":"Myrtille","nashi":"Nashi","navet":"Navet","nectarine":"Nectarine","noisette":"Noisette","noix":"Noix","noix-de-coco":"Noix de coco","oignon-blanc":"Oignon blanc","oignon-jaune":"Oignon jaune","oignon-rouge":"Oignon rouge","orange":"Orange","pak-choi":"Pak-choï","pamplemousse":"Pamplemousse","panais":"Panais","papaye":"Papaye","pasteque":"Pastèque","patate-douce":"Patate douce","patisson":"Pâtisson","peche":"Pêche","persil-tubereux":"Persil tubéreux","physalis":"Physalis","piment-doux":"Piment doux","poire":"Poire","poire-conference":"Poire Conférence","poire-williams":"Poire Williams","poireau":"Poireau","poivron-jaune":"Poivron jaune","poivron-rouge":"Poivron rouge","poivron-vert":"Poivron vert","pomelo":"Pomelo","pomme":"Pomme","pomme-boskoop":"Pomme Boskoop","pomme-de-terre":"Pomme de terre","pomme-gala":"Pomme Gala","pomme-golden":"Pomme Golden","pomme-sauvage":"Pomme sauvage","potimarron":"Potimarron","potiron":"Potiron","prune":"Prune","pruneau":"Pruneau","quetsche":"Quetsche","radis-noir":"Radis noir","radis-rouge":"Radis rouge","raisin":"Raisin","reine-claude":"Reine-Claude","rhubarbe":"Rhubarbe","romanesco":"Romanesco","roquette":"Roquette","rutabaga":"Rutabaga","salsifis":"Salsifis","scorsonere":"Scorsonère","sureau-baies":"Sureau baie","tomate":"Tomate","tomate-cerise":"Tomate cerise","tomatillo":"Tomatillo","topinambour":"Topinambour","yuzu":"Yuzu"};let changed=false;for(const item of produceItems){const next=m[String(item.id)];if(next&&item.name!==next){item.name=next;changed=true}}if(changed)hgSet(produceStore,JSON.stringify(produceItems));}
  if(!stored)hgSet(produceStore,JSON.stringify(produceItems));
  harmoniseProduce66();
  applyProduceBenefits2983(produceItems);
  renderProduceFilters();
  renderProduce();
 }catch(e){console.error('Végétaux & Dérivés',e);produceItems=[];renderProduce();}
}
function produceFiltered(){const unlinked=hgAssocRead('hg-encyclopedias-unlinked-v83',{});const catalogNames=new Map();try{for(const c of JSON.parse(hgGet('hg-ingredient-catalog-v1')||'[]'))catalogNames.set(String(c.id),c.name)}catch(e){console.warn('Catalogue maître indisponible',e)}for(const h of produceItems){const n=catalogNames.get(String(h.catalogId||h.catalogueId||''));if(n)h.name=n;}const q=norm($('#produceSearch')?.value),category=$('#produceCategory')?.value||'',season=$('#produceSeason')?.value||'',availability=$('#produceAvailability')?.value||'';return produceItems.filter(p=>hgEncyVisibleRow('produce',p,unlinked)&&(!category||p.category===category)&&(!season||p.season===season)&&(!availability||p.availability===availability)&&(!q||norm(Object.values(p).join(' ')).includes(q))).sort((a,b)=>a.name.localeCompare(b.name,'fr',{sensitivity:'base'}));}
function produceCard(p){return `<article class="produce-card"><button data-view-produce="${esc(p.id)}"><div class="produce-card-title"><h3>${esc(p.name)}</h3><span class="meta">${esc([p.category,p.catalogCategory,p.season].filter(Boolean).join(' · '))}</span></div><p>${esc(p.description||p.uses||'')}</p><div class="badges">${[p.availability,p.preparation,p.conservation].filter(Boolean).slice(0,3).map(x=>`<span>${esc(x)}</span>`).join('')}</div></button></article>`;}
function renderProduce(){const count=$('#produceCount'),list=$('#produceList');if(!count||!list)return;if(hgLegacyModes.produce==='preparations'){const found=hgLegacyRecipeCards('produce');count.textContent=`${found.length} préparation${found.length>1?'s':''}`;list.innerHTML=found.map(r=>`<article class="produce-card"><button type="button" data-hg-legacy-recipe="${esc(r.id)}"><h3>${esc(r.title)}</h3><span class="meta">${esc(r.category||'Préparation')}</span></button>${window.hgMediaSlot?.("recipe",r.id,r.photoId,"small",true)||""}</article>`).join('')||'<p>Aucune préparation associée.</p>';list.querySelectorAll('[data-hg-legacy-recipe]').forEach(b=>b.onclick=()=>showRecipe(b.dataset.hgLegacyRecipe,'produce'));return}const found=produceFiltered();count.textContent=`${found.length} produit${found.length>1?'s':''}`;list.innerHTML=found.map(produceCard).join('')||'<p>Aucun fruit ou légume trouvé.</p>';$$('[data-view-produce]').forEach(b=>b.onclick=()=>showProduce(b.dataset.viewProduce,'produce'));}
['#produceSearch','#produceCategory','#produceSeason','#produceAvailability'].forEach(id=>{const e=$(id);if(e)e.addEventListener(e.tagName==='INPUT'?'input':'change',()=>{renderProduceFilters();renderProduce()})});
if($('#clearProduceFilters'))$('#clearProduceFilters').onclick=()=>{$('#produceSearch').value='';$('#produceCategory').value='';$('#produceSeason').value='';$('#produceAvailability').value='';renderProduceFilters();renderProduce();};
if($('#randomProduce'))$('#randomProduce').onclick=()=>{if(produceItems.length)showProduce(produceItems[Math.floor(Math.random()*produceItems.length)].id)};
function linkedProduceRecipes(p){const names=[p.name,...terms(p.name)].filter(Boolean);return recipes.filter(r=>r.ingredients.some(i=>names.some(t=>norm(i[0]).includes(t)||t.includes(norm(i[0]))))).slice(0,40);}
function linkedProduceHerbs(p){const hay=norm([p.pairings,p.benefitPairings,p.preparation,p.uses].join(' '));return herbs.filter(h=>{const base=norm(h.name).split(' ')[0];return base.length>2&&hay.includes(base)}).slice(0,24);}
function linkedProduceProducers(p){const n=norm(p.name).split(' ')[0];return producers.filter(x=>norm([...(x.products||[]),x.notes||''].join(' ')).includes(n)).slice(0,20);}
function showProduce(id,from=''){const p=produceItems.find(x=>x.id===id);if(!p)return;if(from){rememberScroll(from);previousProduceView=from}else if(!previousProduceView)previousProduceView='produce';viewedProduceId=id;hgLegacyDissociateButton('produce',p);const rec=linkedProduceRecipes(p),hs=linkedProduceHerbs(p),prod=linkedProduceProducers(p);$('#produceViewContent').innerHTML=`<div class="produce-detail-head hg-herb-compact-head"><div class="hg-herb-heading-text"><div class="meta">${esc([p.category,p.catalogCategory,p.season,p.availability].filter(Boolean).join(' · '))}</div><h2>${esc(p.name)}</h2>${p.latinName?`<p class="latin-name"><em>${esc(p.latinName)}</em></p>`:''}<p class="produce-description">${esc(p.description||'')}</p></div></div>${hgSharedDetailRows([['Nom',p.name],['Catégorie botanique',p.category],['Catégorie Catalogue',p.catalogCategory],['Disponibilité / Saison',[p.season,p.availability].filter(Boolean).join(' · ')],['Utilisations culinaires',p.uses],['Bienfaits / Caractéristiques',p.benefits],['À associer avec',p.pairings],['Associations renforçant les bienfaits',p.benefitPairings],['Modes de préparation',p.preparation],['Conservation',p.conservation],['Remarques',p.notes]])}<section class="knowledge-links"><h3>Herbes & Épices associées</h3><div class="link-list">${hs.length?hs.map(h=>`<button data-produce-herb="${esc(h.id)}">${esc(h.name)}</button>`).join(''):'<p class="muted">Aucun lien automatique trouvé dans les accords de cette fiche.</p>'}</div></section><section class="knowledge-links"><h3>Producteurs locaux</h3><div class="link-list">${prod.length?prod.map(x=>`<button data-produce-producer="${esc(x.id)}">${esc(x.name)}</button>`).join(''):'<p class="muted">Aucun producteur correspondant automatiquement pour l’instant.</p>'}</div></section>`;hgSharedExtraButtons($('#produceViewContent .produce-detail-head'),p.name,'produceView');$$('[data-produce-recipe]').forEach(b=>b.onclick=()=>showRecipe(b.dataset.produceRecipe,'produceView'));$$('[data-produce-herb]').forEach(b=>b.onclick=()=>showHerb(b.dataset.produceHerb,'produceView'));$$('[data-produce-producer]').forEach(b=>b.onclick=()=>showProducer(b.dataset.produceProducer,'produceView'));switchView('produceView',{top:true});}
function openProduceEditor(id=viewedProduceId){
 if(READONLY)return;
 produceEditorOrigin=activeViewId()==='ingredientCatalog'?'ingredientCatalog':null;
 const existing=produceItems.find(x=>x.id===id),p=existing||{id:'',name:''},isNew=!existing;
 $('#produceDialogTitle').textContent=isNew?'Ajouter un fruit ou un légume':'Modifier Fruit & Légume';
 $('#produceEditId').value=isNew?'':p.id;refreshProduceEditorSelects(p);
 const map={Name:'name',Category:'category',CatalogCategory:'catalogCategory',Latin:'latinName',Availability:'availability',Season:'season',Description:'description',Benefits:'benefits',Pairings:'pairings',BenefitPairings:'benefitPairings',Preparation:'preparation',Conservation:'conservation',Uses:'uses',Notes:'notes'};
 Object.entries(map).forEach(([suffix,key])=>{$(`#produceEdit${suffix}`).value=p[key]||(isNew&&key!=='name'&&key!=='catalogCategory'?'non renseigné':'')});if(isNew)$('#produceEditName').value='';$('#deleteProduce')?.classList.toggle('hidden',isNew);$('#produceDialog').showModal()
}
if($('#newProduce'))$('#newProduce').addEventListener('click',e=>{if(hgLegacyModes.produce==='preparations'){e.preventDefault();e.stopImmediatePropagation();openEncyclopediaPreparation('produce');}},true);
if($('#newProduce'))$('#newProduce').onclick=()=>openProduceEditor('');
if($('#editViewedProduce'))$('#editViewedProduce').onclick=()=>openProduceEditor();
if($('#closeProduceDialog'))$('#closeProduceDialog').onclick=()=>{produceEditorOrigin=null;$('#produceDialog').close()};
if($('#deleteProduce'))$('#deleteProduce').onclick=async()=>{const id=$('#produceEditId').value,p=produceItems.find(x=>x.id===id);if(!p)return;if(!confirm(`Supprimer définitivement « ${p.name} » ?`))return;if(produceItems.filter(x=>x.id===id).length>1){alert('Identifiant partagé par plusieurs fiches : suppression bloquée. Utilisez Fusionner pour conserver les renseignements.');return;}const photoId=p.photoId||'';produceItems=produceItems.filter(x=>x!==p);hgSet(produceStore,JSON.stringify(produceItems));if(photoId&&window.hgMediaDeletePhoto)try{await window.hgMediaDeletePhoto(photoId)}catch(err){console.warn('Suppression photo',err)}registerProtectedChange();markDirty();viewedProduceId=null;renderProduceFilters();renderProduce();$('#produceDialog').close();if(produceEditorOrigin==='ingredientCatalog'){produceEditorOrigin=null;switchView('ingredientCatalog')}else switchView('produce')};
if($('#produceForm'))$('#produceForm').onsubmit=async e=>{e.preventDefault();const oldId=$('#produceEditId').value;let p=oldId?produceItems.find(x=>x.id===oldId):null;const map={Name:'name',Category:'category',CatalogCategory:'catalogCategory',Latin:'latinName',Availability:'availability',Season:'season',Description:'description',Benefits:'benefits',Pairings:'pairings',BenefitPairings:'benefitPairings',Preparation:'preparation',Conservation:'conservation',Uses:'uses',Notes:'notes'};if(!p){const name=$('#produceEditName').value.trim();let id=slug(name||`produit-${Date.now()}`);if(produceItems.some(x=>x.id===id))id=`${id}-${Date.now()}`;p=normalizeProduce({id,name});produceItems.push(p)}Object.entries(map).forEach(([suffix,key])=>p[key]=$(`#produceEdit${suffix}`).value.trim());const master=shoppingCatalogEntries().find(c=>String(c.id)===String(p.catalogId||p.catalogueId||''));if(master)p.catalogCategory=master.group||'';try{await window.hgEncyclopediaRead.persist('produce',produceItems,{read:hgGet,write:hgSet})}catch(err){console.error(err);alert('Enregistrement non confirmé : '+err.message);return}registerProtectedChange();markDirty();renderProduceFilters();renderProduce();$('#produceDialog').close();if(produceEditorOrigin==='ingredientCatalog'){produceEditorOrigin=null;switchView('ingredientCatalog');}else showProduce(p.id)};
if($('#backFromProduce'))$('#backFromProduce').onclick=()=>switchView(previousProduceView);



// v3.0.28 — Fusion prudente pour les deux encyclopédies historiques.
(()=>{
 const dlg=$('#hgLegacyMergeDialog'),keep=$('#hgLegacyMergeKeep'),remove=$('#hgLegacyMergeRemove'),apply=$('#hgLegacyMergeApply');
 if(!dlg||!keep||!remove||!apply)return;
 let kind='';
 const records=()=>kind==='herbs'?herbs:produceItems;
 const normalizeName=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 const catId=x=>String(x.catalogId||x.catalogueId||x.catalogue?.id||(String(x.id||'').startsWith('catalog:')?String(x.id).slice(8):''));
 const compatible=(a,b)=>{const ai=catId(a),bi=catId(b);return ai&&bi?ai===bi:!ai&&!bi&&normalizeName(a.name)===normalizeName(b.name)};
 const eligible=()=>records().map((x,i)=>({x,i})).filter(({x})=>x&&!x.recipe&&!x.sourceRecipeId);
 const refresh=()=>{
  const rows=records(),a=keep.value===''?null:rows[Number(keep.value)],b=remove.value===''?null:rows[Number(remove.value)];
  apply.disabled=!(a&&b&&a!==b);
 };
 const searchKeep=$('#hgLegacyMergeKeepSearch'),searchRemove=$('#hgLegacyMergeRemoveSearch');
 const alphabetical=(a,b)=>String(a.x.name||'').localeCompare(String(b.x.name||''),'fr',{sensitivity:'base',numeric:true});
 const clean=s=>normalizeName(s).replace(/[^a-z0-9]+/g,' ');
 const fill=(select,search,other,preferred)=>{
  const query=clean(search.value),previous=preferred===undefined?select.value:preferred;
  const rows=eligible().sort(alphabetical).filter(({x,i})=>String(i)!==other.value&&(!query||clean([x.name,x.id].join(' ')).includes(query)));
  select.replaceChildren(...rows.map(({x,i})=>new Option(x.name||'Sans nom',String(i))));
  if(rows.some(({i})=>String(i)===previous))select.value=previous;
  else if(rows.length)select.value=String(rows[0].i);
  else select.selectedIndex=-1;
 };
 const sync=changed=>{
  if(changed==='keep')fill(remove,searchRemove,keep);
  else if(changed==='remove')fill(keep,searchKeep,remove);
  else{fill(keep,searchKeep,{value:''});fill(remove,searchRemove,keep)}
  refresh();
 };
 function open(kindNext){
  kind=kindNext;searchKeep.value='';searchRemove.value='';keep.value='';remove.value='';
  sync('all');
  $('#hgLegacyMergeTitle').textContent=kind==='herbs'?'Fusionner — Herbes & Épices':'Fusionner — Végétaux & Dérivés';
  dlg.showModal();
 }
 searchKeep.addEventListener('input',()=>{fill(keep,searchKeep,remove);sync('keep')});
 searchRemove.addEventListener('input',()=>{fill(remove,searchRemove,keep);sync('remove')});
 $('#mergeHerbs').onclick=()=>open('herbs');$('#mergeProduce').onclick=()=>open('produce');
 $('#hgLegacyMergeClose').onclick=$('#hgLegacyMergeCancel').onclick=()=>dlg.close();
 keep.onchange=()=>{sync('keep')};remove.onchange=()=>{sync('remove')};
 apply.onclick=async()=>{
  const rows=records(),ki=Number(keep.value),ri=Number(remove.value),a=keep.value===''?null:rows[ki],b=remove.value===''?null:rows[ri];
  if(!a||!b||ki===ri)return;
  if(!confirm(`Remplacer « ${b.name} » par « ${a.name} » ?\nLa fiche à conserver gardera son nom et son association au Catalogue, avec les informations complémentaires de la fiche remplacée.\nLe Catalogue ne sera pas modifié.`))return;
  try{downloadTextFile(`Herbier_Gourmand_AVANT_fusion_${kind}_${Date.now()}.hgbak.json`,JSON.stringify(herbierStorageSnapshot(),null,2))}
  catch(err){alert('Sauvegarde impossible : fusion annulée. '+err.message);return}
  const merged={...a},notes=[];
  const protectedKeys=new Set(['id','name','catalogId','catalogueId','catalogue','category','catalogCategory','family','photoId','photo','image','imageUrl','recipe','sourceRecipeId']);
  for(const [k,v] of Object.entries(b)){
   if(protectedKeys.has(k)||v===null||v===undefined||v==='')continue;
   if(merged[k]===undefined||merged[k]===null||merged[k]==='')merged[k]=v;
   else if(JSON.stringify(merged[k])!==JSON.stringify(v))notes.push(`${k} (${b.name}) : ${typeof v==='string'?v:JSON.stringify(v)}`);
  }
  for(const k of ['category','catalogCategory','family'])if(b[k]&&JSON.stringify(b[k])!==JSON.stringify(a[k]))notes.push(`${k} (${b.name}) : ${typeof b[k]==='string'?b[k]:JSON.stringify(b[k])}`);
  if(notes.length)merged.notes=[merged.notes||'',`Informations de « ${b.name} » :\n${notes.join('\n')}`].filter(Boolean).join('\n\n');
  const next=rows.map((x,i)=>i===ki?merged:x).filter((x,i)=>i!==ri);
  try{await window.hgEncyclopediaRead.persist(kind,next,{read:hgGet,write:hgSet});}
  catch(err){alert('Fusion non enregistrée : '+err.message);return}
  if(kind==='herbs'){herbs=next;renderHerbFilters();renderHerbs()}
  else{produceItems=next;renderProduceFilters();renderProduce()}
  registerProtectedChange();markDirty();dlg.close();
 };
})();

function printField(label,value){return `<section class="print-field"><h3>${esc(label)}</h3><p>${esc(value||'—').replace(/\n/g,'<br>')}</p></section>`}
function printHerb(h){if(!h)return;const body=`<h1>${esc(h.name)}</h1><p>${esc([h.family,h.catalogCategory,h.origin,h.season,h.intensity].filter(Boolean).join(' · '))}</p>${printField('Catégorie botanique',h.family)}${printField('Catégorie Catalogue',h.catalogCategory)}<div class="columns"><div>${printField('Profil gustatif',h.flavor)}${printField('Utilisations culinaires',h.uses)}${printField('Bienfaits / Caractéristiques',h.benefits)}${printField('À associer avec',h.pairings)}</div><div>${printField('Modes de préparation',h.preparation)}${printField('Quantité indicative',h.quantity)}${printField('Substitution possible',h.substitution)}${printField('Erreur à éviter',h.avoid)}${printField('Conservation',h.conservation)}${printField('Où l’acheter en Suisse',h.whereToBuy)}${printField('Idées de recettes',h.recipeIdeas)}${printField('Astuce du chef',h.chefTip)}</div></div>`;printDocument(h.name,body)}
function printProduce(p){if(!p)return;const body=`<h1>${esc(p.name)}</h1><p>${esc([p.category,p.catalogCategory,p.season,p.availability].filter(Boolean).join(' · '))}</p>${p.latinName?`<p><em>${esc(p.latinName)}</em></p>`:''}${printField('Catégorie botanique',p.category)}${printField('Catégorie Catalogue',p.catalogCategory)}${printField('Description',p.description)}<div class="columns"><div>${printField('Utilisations culinaires',p.uses)}${printField('Bienfaits',p.benefits)}${printField('À associer avec',p.pairings)}${printField('Associations renforçant les bienfaits',p.benefitPairings)}</div><div>${printField('Modes de préparation',p.preparation)}${printField('Conservation',p.conservation)}${printField('Remarques',p.notes)}</div></div>`;printDocument(p.name,body)}
// v3.0.42 — Impression intégrée, sans ouverture de fenêtre contextuelle.
function hgPrintInline(title,body){printDocument(title,body)}
function printHerbList(){const found=hgLegacyModes.herbs==='preparations'?hgLegacyRecipeCards('herbs'):herbFiltered();if(!found.length)return alert('Aucune fiche à imprimer.');if(hgLegacyModes.herbs==='preparations'){hgPrintInline('Herbes & Épices — Préparations',`<h1>Herbes & Épices — Préparations</h1><p>${found.length} préparation(s)</p>${found.map(r=>`<div class="day"><h2>${esc(r.title)}</h2><p>${esc(r.category||'')}</p></div>`).join('')}`);return}hgPrintInline('Herbes & Épices',`<h1>Herbes & Épices</h1><p>${found.length} fiche${found.length>1?'s':''} affichée${found.length>1?'s':''}</p>${found.map(h=>`<div class="day"><h2>${esc(h.name)}</h2><p><strong>${esc([h.family,h.intensity].filter(Boolean).join(' · '))}</strong></p><p>${esc(h.flavor||h.uses||'')}</p><p>${esc([h.season,h.origin,h.dishTypes].filter(Boolean).join(' · '))}</p></div>`).join('')}`)}
function printProduceList(){const found=produceFiltered();if(!found.length)return alert('Aucune fiche à imprimer.');hgPrintInline('Végétaux & Dérivés',`<h1>Végétaux & Dérivés</h1><p>${found.length} fiche${found.length>1?'s':''} affichée${found.length>1?'s':''}</p>${found.map(p=>`<div class="day"><h2>${esc(p.name)}</h2><p><strong>${esc([p.category,p.catalogCategory,p.season].filter(Boolean).join(' · '))}</strong></p><p>${esc(p.description||p.uses||'')}</p><p>${esc([p.availability,p.preparation,p.conservation].filter(Boolean).join(' · '))}</p></div>`).join('')}`)}
if($('#printViewedHerb'))$('#printViewedHerb').onclick=()=>printHerb(herbs.find(x=>x.id===viewedHerbId));
if($('#printHerbList'))$('#printHerbList').onclick=printHerbList;
if($('#printViewedProduce'))$('#printViewedProduce').onclick=()=>printProduce(produceItems.find(x=>x.id===viewedProduceId));
if($('#printProduceList'))$('#printProduceList').onclick=printProduceList;

function bindEditableOtherSelect(selector,label){const el=$(selector);if(!el)return;el.addEventListener('change',()=>{if(el.value==='__other__'){const value=prompt(`Nouveau ${label} :`);if(value?.trim()){addSelectOption(el,value.trim());el.value=value.trim()}else el.value=''}})}
['#recipeCategory','#restaurantRegionField','#restaurantCityField','#restaurantCountryField','#producerTypeField','#producerRegionField','#herbEditFamily','#herbEditSeason','#herbEditIntensity','#herbEditForms','#produceEditCategory','#produceEditCatalogCategory','#produceEditSeason'].forEach((id,i)=>bindEditableOtherSelect(id,['catégorie','région','lieu','pays','type','région','famille','saison','intensité','forme','catégorie','saison'][i]));

/* v2.9.7.15.5 — recherche flottante, extension prudente du mécanisme validé.
   Aucun remplacement de switchView/navigation : chaque bouton observe seulement le scroll. */
(()=>{
  const configs=[
    ['recipeFloatingSearch','recipes','search'],
    ['restaurantFloatingSearch','restaurants','restaurantSearch'],
    ['producerFloatingSearch','producers','producerSearch'],
    ['herbFloatingSearch','herbs','herbSearch'],
    ['produceFloatingSearch','produce','produceSearch']
  ];
  const items=configs.map(([buttonId,viewId,searchId])=>({
    button:document.getElementById(buttonId),
    view:document.getElementById(viewId),
    search:document.getElementById(searchId)
  })).filter(x=>x.button&&x.view&&x.search);
  if(!items.length)return;
  let scheduled=false;
  const refresh=()=>{
    scheduled=false;
    items.forEach(({button,view,search})=>{
      const active=view.classList.contains('active');
      if(!active){button.classList.remove('visible');return;}
      const rect=search.getBoundingClientRect();
      button.classList.toggle('visible',rect.bottom<12);
    });
  };
  const requestRefresh=()=>{
    if(scheduled)return;
    scheduled=true;
    requestAnimationFrame(refresh);
  };
  items.forEach(({button,search})=>button.addEventListener('click',()=>{
    search.scrollIntoView({behavior:'smooth',block:'center'});
    setTimeout(()=>{try{search.focus({preventScroll:true})}catch{search.focus()}},280);
  }));
  window.addEventListener('scroll',requestRefresh,{passive:true});
  window.addEventListener('resize',requestRefresh,{passive:true});
  document.addEventListener('click',requestRefresh);
  requestRefresh();
})();


/* v2.9.8.11.44 — Catalogue maître : Nom · Catégorie · Rayon · Image. */
(()=>{
 const STORE='hg-ingredient-catalog-v1';
 const LIST_STORE='hg-ingredient-catalog-lists-v1';
 let extraLists={aisle:[],group:[]};
 function loadLists(){try{const x=JSON.parse(hgGet(LIST_STORE)||'{}');extraLists={aisle:Array.isArray(x.aisle)?x.aisle:[],group:Array.isArray(x.group)?x.group:[]}}catch(_){extraLists={aisle:[],group:[]}}}
 function saveLists(){hgSet(LIST_STORE,JSON.stringify(extraLists));registerProtectedChange();markDirty()}
 loadLists();
 $('#backHerbsToLibrary')?.addEventListener('click',()=>switchView('library',{top:true}));
 $('#backProduceToLibrary')?.addEventListener('click',()=>switchView('library',{top:true}));
 const source=Array.isArray(window.HG_FRIGO_CATALOG_SOURCE)?window.HG_FRIGO_CATALOG_SOURCE:[];
 let catalog=[];
 const normalizeItem=(x={},migrate=false)=>{const y={...x};delete y._editing;if(migrate&&y.aisle==null){y.aisle=String(y.group||'À classer');y.group=''}else{y.aisle=String(y.aisle||'À classer');y.group=String(y.group||'')}return y};
 const load=()=>{try{const raw=hgGet(STORE),saved=raw?JSON.parse(raw):null;if(Array.isArray(saved)){const needsMigration=saved.some(x=>x.aisle==null);catalog=saved.map(x=>normalizeItem(x,true));if(needsMigration)hgSet(STORE,JSON.stringify(catalog));return true}catalog=source.map(x=>normalizeItem(x,true));return false}catch(err){console.error('Lecture Catalogue',err);catalog=[];return false}};
 const save=()=>{const stable=catalog.map(x=>normalizeItem(x));catalog=stable;hgSet(STORE,JSON.stringify(stable));hgSyncCatalogCategories(stable);registerProtectedChange();markDirty()};
 const unique=field=>[...new Set(catalog.map(x=>String(x[field]||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'));
 const listValues=field=>[...new Set([...unique(field),...(extraLists[field]||[])])].sort((a,b)=>a.localeCompare(b,'fr'));
 const aisles=()=>listValues('aisle'),groups=()=>listValues('group'),names=()=>unique('name');
 function refreshFilters(){const a=$('#ingredientCatalogAisle'),g=$('#ingredientCatalogGroup');if(a){const keep=a.value;a.innerHTML='<option value="">Tous les rayons</option><option value="__none__">Sans rayon</option>'+aisles().map(v=>`<option>${esc(v)}</option>`).join('');if([...a.options].some(o=>o.value===keep))a.value=keep}if(g){const keep=g.value;g.innerHTML='<option value="">Toutes les catégories</option><option value="__none__">Sans catégorie</option>'+groups().map(v=>`<option>${esc(v)}</option>`).join('');if([...g.options].some(o=>o.value===keep))g.value=keep}}
 // Filtre du Catalogue : les associations réelles, sans modifier aucune fiche.
 function refreshEncyclopediaFilter(){
  const sel=$('#ingredientCatalogEncyclopedia');if(!sel)return;
  const keep=sel.value;
  sel.innerHTML='<option value="">Toutes les encyclopédies</option><option value="__none__">Sans encyclopédie</option>'+HG_ASSOC_CHOICES.map(([kind,label])=>`<option value="${kind}">${esc(label)}</option>`).join('');
  sel.value=[...sel.options].some(o=>o.value===keep)?keep:'';
 }
 function encyclopediaIdsForFilter(kind){
  if(!kind)return null;
  const all=hgAssocRead('hg-encyclopedias-v1',{}),excluded=hgAssocRead('hg-encyclopedias-unlinked-v83',{});
  const idsByKind=new Map();
  for(const [key] of HG_ASSOC_CHOICES){
   const rows=key==='produce'?hgAssocRead('hg-fruits-vegetables-v282',[]):key==='herbs'?hgAssocRead('hg-herbs-spices-v28',[]):all[key]||[];
   const ids=new Set();
   for(const x of Array.isArray(rows)?rows:[]){const id=x.catalogId||x.catalogueId||(typeof x.id==='string'&&x.id.startsWith('catalog:')?x.id.slice(8):typeof x.id==='string'&&x.id.startsWith('catalog-')?x.id.slice(8):null);if(id)ids.add(id)}
   const denied=new Set(excluded[key]||[]);
   idsByKind.set(key,{ids,denied});
  }
  const has=(x,key)=>{
   const item=idsByKind.get(key);if(!item||item.denied.has(x.id))return false;
   const normal=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
   const implicit=key==='condiments'&&normal(x.group)==='sauces'||key==='drinks'&&(/^(jus de fruits|boissons|sirops|cocktails|jus)$/i.test((x.group||'').trim())||/boissons|jus/i.test(x.aisle||''));
   return item.ids.has(x.id)||implicit;
  };
  return x=>kind==='__none__'?!HG_ASSOC_CHOICES.some(([key])=>has(x,key)):has(x,kind);
 }
 // Vérification réelle des photos (une URL enregistrée n'est pas nécessairement affichable).
 const catalogPhotoState=new Map();
 let catalogPhotoQueue=[],catalogPhotoRunning=0,catalogPhotoTimer=0;
 const catalogPhotoKey=x=>String(x.image||'');
 function catalogPhotoStatus(x){
  if(!x.image)return 'missing';
  const v=catalogPhotoState.get(x.id);
  return v&&v.src===catalogPhotoKey(x)?v.status:'pending';
 }
 function updateCatalogPhotoCount(){
  const count=$('#ingredientCatalogCount');if(!count)return;
  const found=filtered(),ok=catalog.filter(x=>catalogPhotoStatus(x)==='ok').length;
  const missing=catalog.filter(x=>catalogPhotoStatus(x)==='missing').length;
  const pending=catalog.length-ok-missing;
  count.textContent=`${catalog.length} articles · ${ok} photos présentes · ${missing} photos manquantes${pending?' · '+pending+' à vérifier':''}${found.length!==catalog.length?' · '+found.length+' affichés':''}`;
 }
 function scheduleCatalogPhotoRefresh(){
  if(catalogPhotoTimer)return;
  catalogPhotoTimer=setTimeout(()=>{catalogPhotoTimer=0;updateCatalogPhotoCount();
   if($('#ingredientCatalogPhotoFilter')?.value==='missing')render();
  },180);
 }
 function processCatalogPhotoQueue(){
  while(catalogPhotoRunning<5&&catalogPhotoQueue.length){
   const {id,src}=catalogPhotoQueue.shift();
   const current=catalog.find(x=>x.id===id);
   if(!current||catalogPhotoKey(current)!==src)continue;
   catalogPhotoRunning++;
   const img=new Image();
   let finished=false;
   const finish=ok=>{if(finished)return;finished=true;catalogPhotoRunning--;
    const item=catalog.find(x=>x.id===id);
    if(item&&catalogPhotoKey(item)===src)catalogPhotoState.set(id,{src,status:ok?'ok':'missing'});
    scheduleCatalogPhotoRefresh();processCatalogPhotoQueue();
   };
   img.onload=()=>finish(img.naturalWidth>0&&img.naturalHeight>0);
   img.onerror=()=>finish(false);
   img.src=src;
   if(img.complete)finish(img.naturalWidth>0&&img.naturalHeight>0);
  }
 }
 function verifyCatalogPhotos(){
  for(const x of catalog){
   const src=catalogPhotoKey(x),known=catalogPhotoState.get(x.id);
   if(!src){catalogPhotoState.set(x.id,{src,status:'missing'});continue;}
   if(known?.src===src)continue;
   catalogPhotoState.set(x.id,{src,status:'pending'});
   catalogPhotoQueue.push({id:x.id,src});
  }
  processCatalogPhotoQueue();
 }
 function filtered(){const q=norm($('#ingredientCatalogSearch')?.value||''),a=$('#ingredientCatalogAisle')?.value||'',g=$('#ingredientCatalogGroup')?.value||'',photo=$('#ingredientCatalogPhotoFilter')?.value||'',ency=$('#ingredientCatalogEncyclopedia')?.value||'',matchesEncyclopedia=encyclopediaIdsForFilter(ency);return catalog.filter(x=>(!matchesEncyclopedia||matchesEncyclopedia(x))&&(photo!=='missing'||catalogPhotoStatus(x)==='missing')&&(!a||(a==='__none__'?!String(x.aisle||'').trim():x.aisle===a))&&(!g||(g==='__none__'?!String(x.group||'').trim():x.group===g))&&(!q||norm(x.name).includes(q)||norm(x.aisle).includes(q)||norm(x.group).includes(q))).sort((x,y)=>x.name.localeCompare(y.name,'fr'))}
 function optionList(values,current,specialLabel,emptyLabel=''){let out=emptyLabel?`<option value=""${!current?' selected':''}>${esc(emptyLabel)}</option>`:'';out+=`<option value="__new__">${esc(specialLabel)}</option>`;out+=values.map(v=>`<option value="${esc(v)}"${v===current?' selected':''}>${esc(v)}</option>`).join('');return out}
 function row(x,associationIndex){const editing=x._editing;return `<div class="ingredient-catalog-row" data-catalog-id="${esc(x.id)}">${bulkActive?`<input type="checkbox" class="catalog-bulk-check" data-bulk-id="${esc(x.id)}" aria-label="Sélectionner ${esc(x.name)}" ${bulkSelected.has(x.id)?'checked':''}>`:''}<button type="button" class="ingredient-catalog-photo-hit" data-catalog-photo aria-label="${x.image?'Modifier la photo de ':'Ajouter une photo à '}${esc(x.name)}" title="${x.image?'Changer ou retirer la photo':'Ajouter une photo'}"><img class="ingredient-catalog-thumb" loading="lazy" decoding="async" src="${x.image||''}" alt=""></button><div class="ingredient-catalog-info"><div class="ingredient-catalog-name">${editing?`<textarea class="catalog-edit-name" aria-label="Nom" rows="2" maxlength="200">${esc(x.name)}</textarea>`:esc(x.name)}</div><div class="ingredient-catalog-meta"><span class="ingredient-catalog-aisle"><strong>Rayon : </strong>${editing?`<select class="catalog-edit-aisle" aria-label="Rayon">${optionList(aisles(),x.aisle||'À classer','➕ Nouveau rayon…')}</select>`:esc(x.aisle||'À classer')}</span><span class="ingredient-catalog-meta-sep" aria-hidden="true"> · </span><span class="ingredient-catalog-group"><strong>Catégorie : </strong>${editing?`<select class="catalog-edit-group" aria-label="Catégorie">${optionList(groups(),x.group||'','➕ Nouvelle catégorie…','— Catégorie —')}</select>`:esc(x.group||'—')}</span></div></div><div class="ingredient-catalog-actions">${READONLY?'':`<button type="button" data-catalog-edit>${editing?'Enregistrer':'Modifier'}</button><button type="button" data-catalog-associate>${hgCatalogAssociationLabel(x,associationIndex)}</button><button type="button" data-home-product>Fait maison…</button><button type="button" data-catalog-mutate>Muter…</button><button type="button" data-catalog-delete class="danger">Supprimer</button>`}</div></div>`}

 function bindSpecialSelects(list){
  for(const [cls,field,label,values] of [['.catalog-edit-aisle','aisle','rayon',aisles],['.catalog-edit-group','group','catégorie',groups]])list.querySelectorAll(cls).forEach(sel=>sel.onchange=()=>{if(sel.value!=='__new__')return;const r=sel.closest('[data-catalog-id]'),x=catalog.find(y=>y.id===r.dataset.catalogId);const v=prompt(`Nom du nouveau ${label} :`,x?.[field]||'')?.trim();if(!v){sel.value=x?.[field]||'';return}const existing=values().find(z=>norm(z)===norm(v)),value=existing||v,o=document.createElement('option');o.value=o.textContent=value;sel.insertBefore(o,sel.lastElementChild);sel.value=value});
 }
 let bulkActive=false;
 const bulkSelected=new Set();
 const bulkCount=()=>{const count=$('#catalogBulkSelectionCount');if(count)count.textContent=`${bulkSelected.size} produit(s) sélectionné(s)`};
 const bulkToolbar=()=>{let bar=$('#catalogBulkToolbar');if(!bar){bar=document.createElement('div');bar.id='catalogBulkToolbar';bar.className='catalog-bulk-toolbar';$('#ingredientCatalogList').before(bar)}bar.hidden=!bulkActive;if(bulkActive)bar.innerHTML='<strong id="catalogBulkSelectionCount"></strong><button type="button" id="catalogBulkEditSelection">Exécuter la modification</button><button type="button" id="catalogBulkSelectVisible">Sélectionner les produits filtrés</button><button type="button" id="catalogBulkClearSelection">Tout désélectionner</button><button type="button" id="catalogBulkFinish">Terminer</button>';bulkCount();if(!bulkActive)return;$('#catalogBulkEditSelection').onclick=openBulkDialog;$('#catalogBulkSelectVisible').onclick=()=>{filtered().forEach(x=>bulkSelected.add(x.id));render()};$('#catalogBulkClearSelection').onclick=()=>{bulkSelected.clear();render()};$('#catalogBulkFinish').onclick=()=>{bulkActive=false;bulkSelected.clear();render()}};
 const photoInput=$('#ingredientCatalogPhotoFile');
 let photoTargetId='';
 photoInput?.addEventListener('change',async e=>{const file=e.target.files?.[0],id=photoTargetId;e.target.value='';photoTargetId='';if(!file||!id)return;const item=catalog.find(x=>x.id===id);if(!item)return;try{const data=await imageToDataURL(file);item.image=data;item.filename=file.name;save();render()}catch(err){alert('Photo non enregistrée : '+err.message)}});
 function render(){const previousY=window.scrollY;refreshFilters();refreshEncyclopediaFilter();const list=$('#ingredientCatalogList'),count=$('#ingredientCatalogCount');if(!list||!count)return;const found=filtered();verifyCatalogPhotos();updateCatalogPhotoCount();const associationIndex=hgCatalogAssociationIndex();list.innerHTML=found.map(x=>row(x,associationIndex)).join('')||'<p class="ingredient-catalog-empty">Aucun élément trouvé.</p>';bulkToolbar();list.classList.toggle('catalog-bulk-active',bulkActive);list.querySelectorAll('[data-bulk-id]').forEach(box=>box.onchange=()=>{if(box.checked)bulkSelected.add(box.dataset.bulkId);else bulkSelected.delete(box.dataset.bulkId);bulkCount()});bindSpecialSelects(list);list.querySelectorAll('[data-catalog-photo]').forEach(b=>b.onclick=()=>{const r=b.closest('[data-catalog-id]'),x=catalog.find(y=>y.id===r?.dataset.catalogId);if(!x)return;let choice='1';if(x.image){choice=prompt(`Photo de « ${x.name} » :\n1 — Changer la photo\n2 — Retirer la photo\n0 — Annuler`,'1');if(choice===null||choice==='0')return;}if(choice==='2'){if(!confirm(`Retirer la photo de « ${x.name} » ? L'article sera conservé.`))return;x.image='';x.filename='';save();render();return;}if(choice!=='1')return;photoTargetId=x.id;if(photoInput){photoInput.value='';photoInput.click()}});list.querySelectorAll('[data-catalog-edit]').forEach(b=>b.onclick=()=>{const r=b.closest('[data-catalog-id]'),x=catalog.find(y=>y.id===r.dataset.catalogId);if(!x)return;if(x._editing){const n=r.querySelector('.catalog-edit-name').value.trim(),a=r.querySelector('.catalog-edit-aisle').value.trim(),g=r.querySelector('.catalog-edit-group').value.trim();if(/,\s*fait maison$/i.test(n))return alert('Une préparation maison appartient à Préparations culinaires.');if(!n||n==='__new__')return alert('Choisissez un nom.');if(!a||a==='__new__')return alert('Choisissez un rayon.');if(g==='__new__')return alert('Choisissez une catégorie.');const dup=catalog.find(y=>y.id!==x.id&&norm(y.name)===norm(n));if(dup)return alert(`« ${n} » existe déjà dans le catalogue.`);if(n!==x.name&&!hgRenameLinkedCatalogArticle(x.id,n))return;x.name=n;x.aisle=a;x.group=g;delete x._editing;save()}else{x._editing=true}render()});list.querySelectorAll('[data-catalog-associate]').forEach(b=>b.onclick=()=>{const r=b.closest('[data-catalog-id]'),x=catalog.find(y=>y.id===r?.dataset.catalogId);if(x)window.dispatchEvent(new CustomEvent('hg:catalog-associate',{detail:{...x}}))});list.querySelectorAll('[data-catalog-mutate]').forEach(b=>b.onclick=()=>{
 const r=b.closest('[data-catalog-id]'),article=catalog.find(x=>x.id===r?.dataset.catalogId);
 if(!article)return;
 const sources=hgCatalogAssociations(article);
 if(sources.length!==1)return alert(sources.length?'Plusieurs associations : cette mutation nécessite une source unique.':'Ce produit n’est pas encore associé. Utilise « Associer ».');
 const choices=HG_ASSOC_CHOICES.filter(([kind])=>kind!==sources[0]);
 const answer=prompt('Muter « '+article.name+' » vers :\n'+choices.map((c,i)=>(i+1)+' — '+c[1]).join('\n')+'\n\nIndique un numéro (Annuler = aucune modification) :');
 if(answer===null)return;
 const chosen=choices[Number(answer)-1];if(!chosen)return alert('Destination non reconnue.');
 if(!confirm('Muter « '+article.name+' » de '+HG_ASSOC_CHOICES.find(c=>c[0]===sources[0])?.[1]+' vers '+chosen[1]+' ?\n\nTous les champs documentaires seront copiés. Les valeurs incompatibles seront conservées en remarques. La fiche source sera archivée, sans suppression.'))return;
 try{
  downloadTextFile('Herbier_Gourmand_AVANT_mutation_'+Date.now()+'.hgbak.json',JSON.stringify(herbierStorageSnapshot(),null,2));
  if(!confirm('La sauvegarde AVANT mutation est-elle bien téléchargée ?\nOK pour poursuivre ; Annuler pour ne rien changer.'))return;
  hgMutateCatalogArticle(article,chosen[0]);render();alert('Mutation effectuée. Vérifie la fiche dans la nouvelle encyclopédie.');
 }catch(err){console.error(err);alert('Mutation interrompue : '+err.message)}
});list.querySelectorAll('[data-catalog-delete]').forEach(b=>b.onclick=()=>{const r=b.closest('[data-catalog-id]'),x=catalog.find(y=>y.id===r.dataset.catalogId);if(!x)return;if(!confirm(`Supprimer « ${x.name} » du catalogue ?\nLes fiches encyclopédiques seront conservées sous ce dernier nom.`))return;if(!hgDetachDeletedCatalogArticle(x))return;catalog=catalog.filter(y=>y.id!==x.id);save();render()})}
 window.addEventListener('hg:catalog-associations-changed',()=>{if(activeViewId()==='ingredientCatalog')render()});
 window.addEventListener('hg:catalog-association-reviewed',e=>{
  const id=String(e.detail?.id||'');
  // Depuis « Fiches en suspens », le Catalogue n'est pas nécessairement chargé en mémoire.
  // Recharger les données persistantes avant toute sauvegarde, jamais une liste vide.
  load();
  const item=catalog.find(x=>String(x.id)===id);
  if(!item){console.warn('Association non enregistrée : article absent du Catalogue',id);return}
  item.associationReviewed=true;
  save();if(activeViewId()==='ingredientCatalog')render();window.dispatchEvent(new Event('hg:pending-refresh'));
 });
 function catalogBackupName(){return `Herbier-Gourmand_Catalogue_${backupStamp()}.hgcat`}
 function exportCatalog(){const stable=catalog.map(x=>normalizeItem(x)),payload={format:'HerbierGourmandIngredientCatalog',formatVersion:1,appVersion:APP_VERSION,exportedAt:new Date().toISOString(),catalog:stable,lists:extraLists};downloadTextFile(catalogBackupName(),JSON.stringify(payload,null,2));const st=$('#ingredientCatalogBackupStatus');if(st)st.textContent=`Sauvegarde du catalogue créée · ${stable.length} éléments.`}
 async function importCatalogFile(file){
  try{
   const parsed=JSON.parse(await file.text());
   if(parsed?.format!=='HerbierGourmandIngredientCatalog'||parsed.formatVersion!==1||!Array.isArray(parsed.catalog))throw new Error('format de sauvegarde du catalogue non reconnu');
   // Récupération non destructive : les produits actuels ont toujours priorité.
   await hgFlush();load();
   const before=catalog.map(x=>normalizeItem(x));
   const keys=new Set(before.map(x=>norm(x.name)));
   const additions=[];
   for(const raw of parsed.catalog){if(!raw||!String(raw.name||'').trim())continue;const item=normalizeItem(raw,true),key=norm(item.name);if(keys.has(key))continue;keys.add(key);additions.push(item)}
   const incomingLists=parsed.lists||{};
   const mergedLists={aisle:[...new Set([...(extraLists.aisle||[]),...(Array.isArray(incomingLists.aisle)?incomingLists.aisle:[])])],group:[...new Set([...(extraLists.group||[]),...(Array.isArray(incomingLists.group)?incomingLists.group:[])])]};
   if(!confirm(`Fusionner ${parsed.catalog.length} produits de la sauvegarde avec les ${before.length} produits actuels ?\n\n${additions.length} produits manquants seront ajoutés. Les produits actuels (et leurs photos) seront conservés.\n\nUne sauvegarde de sécurité sera téléchargée avant la fusion.`))return;
   const stamp=new Date().toISOString().replace(/[:.]/g,'-');
   downloadTextFile(`Herbier_Gourmand_Catalogue_AVANT_fusion_${stamp}.hgcat.json`,JSON.stringify({format:'HerbierGourmandIngredientCatalog',formatVersion:1,appVersion:APP_VERSION,exportedAt:new Date().toISOString(),catalog:before,lists:extraLists},null,2));
   if(!confirm('La sauvegarde AVANT fusion est-elle bien présente dans Téléchargements ?\n\nOK = lancer la fusion ; Annuler = ne rien modifier.'))return;
   const merged=[...before,...additions];const serialized=JSON.stringify(merged);
   await hgQueue(()=>hgIdbPut(STORE,serialized));
   const verified=await new Promise((resolve,reject)=>{const tx=hgDb.transaction(HG_DB_STORE,'readonly'),req=tx.objectStore(HG_DB_STORE).get(STORE);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
   if(verified!==serialized)throw new Error('Vérification IndexedDB échouée.');
   hgCache.set(STORE,serialized);catalog=merged;extraLists=mergedLists;await hgSet(LIST_STORE,JSON.stringify(extraLists));registerProtectedChange();markDirty();render();
   const st=$('#ingredientCatalogBackupStatus');if(st)st.textContent=`✓ Fusion vérifiée : ${catalog.length} produits (${additions.length} récupérés), listes conservées.`;
   alert(`Fusion réussie : ${catalog.length} produits. Les ${before.length} produits actuels ont été conservés.`);
  }catch(e){console.error('Fusion Catalogue',e);alert(`Fusion interrompue : ${e.message}`)}
 }

 const openCatalogFromLibrary=()=>{const recovered=load();render();switchView('ingredientCatalog',{top:true});const st=$('#ingredientCatalogBackupStatus');if(st&&recovered)st.textContent='Catalogue chargé depuis le stockage permanent.'};
 const listsDialog=$('#catalogListsDialog');
 const kindEl=$('#catalogListKind'), valueEl=$('#catalogListValue');
 function refreshListManager(keep=''){const field=kindEl.value,values=listValues(field);valueEl.innerHTML='<option value="">— Choisir —</option>'+values.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('');if(values.includes(keep))valueEl.value=keep;$('#catalogListCount').textContent=`${values.length} ${field==='aisle'?'rayons':'catégories'}`}
 $('#manageCatalogLists')?.addEventListener('click',()=>{if(READONLY)return;refreshListManager();listsDialog.showModal()});
 $('#catalogListsClose')?.addEventListener('click',()=>listsDialog.close());
 kindEl?.addEventListener('change',()=>refreshListManager());
 $('#catalogListAdd')?.addEventListener('click',()=>{const field=kindEl.value,label=field==='aisle'?'rayon':'catégorie',v=prompt(`Nouveau ${label} :`)?.trim();if(!v)return;if(listValues(field).some(x=>norm(x)===norm(v)))return alert('Ce nom existe déjà.');extraLists[field].push(v);saveLists();refreshListManager(v);render()});
 // v2.9.8.12.33 — Fusions contrôlées du Catalogue.
 const mergeDialog=$('#catalogMergeDialog');
 const mergeType=$('#catalogMergeType'),mergeFrom=$('#catalogMergeFrom'),mergeTo=$('#catalogMergeTo'),mergeSearch=$('#catalogMergeSearch'),mergePreview=$('#catalogMergePreview');
 const mergeChoices=()=>mergeType.value==='product'?catalog.map(x=>({id:x.id,name:x.name})).sort((a,b)=>a.name.localeCompare(b.name,'fr')):listValues(mergeType.value).map(x=>({id:x,name:x}));
 function mergeRefresh(){const choices=mergeChoices(),q=norm(mergeSearch.value),from=mergeFrom.value,to=mergeTo.value;const opts=(selected)=>'<option value="">— Choisir —</option>'+choices.filter(x=>!q||norm(x.name).includes(q)||x.id===selected).map(x=>`<option value="${esc(x.id)}"${x.id===selected?' selected':''}>${esc(x.name)}</option>`).join('');mergeFrom.innerHTML=opts(from);mergeTo.innerHTML=opts(to);mergeShowPreview()}
 function mergeShowPreview(){const a=mergeFrom.value,b=mergeTo.value,type=mergeType.value;if(!a||!b||a===b){mergePreview.textContent='Choisis deux éléments différents. Le second sera conservé.';return}const src=mergeChoices().find(x=>x.id===a),dst=mergeChoices().find(x=>x.id===b);if(!src||!dst){mergePreview.textContent='Sélection invalide.';return}if(type==='product'){const old=catalog.find(x=>x.id===a),keep=catalog.find(x=>x.id===b);mergePreview.textContent=`« ${old.name} » → « ${keep.name} ». L’identifiant conservé sera celui de « ${keep.name} ». Les références explicites seront transférées. ${old.image&&!keep.image?'La photo manquante sera récupérée.':old.image&&keep.image?'Deux photos existent : celle du produit conservé sera gardée.':''} Une sauvegarde complète sera téléchargée avant l’opération.`}else{const n=catalog.filter(x=>x[type]===a).length;mergePreview.textContent=`« ${a} » → « ${b} » : ${n} article(s) du Catalogue à mettre à jour. L’ancien libellé sera retiré des listes. Une sauvegarde complète sera téléchargée.`}}
 $('#openCatalogMerge')?.addEventListener('click',()=>{if(READONLY)return;load();mergeType.value='product';mergeSearch.value='';mergeRefresh();mergeDialog.showModal()});
 $('#catalogMergeClose')?.addEventListener('click',()=>mergeDialog.close());
 mergeType?.addEventListener('change',()=>{mergeSearch.value='';mergeFrom.value='';mergeTo.value='';mergeRefresh()});
 mergeSearch?.addEventListener('input',mergeRefresh);
 mergeFrom?.addEventListener('change',mergeShowPreview);
 mergeTo?.addEventListener('change',mergeShowPreview);
 $('#catalogMergeApply')?.addEventListener('click',async()=>{
  if(READONLY)return;
  const type=mergeType.value,a=mergeFrom.value,b=mergeTo.value;
  if(!a||!b||a===b)return alert('Choisis deux éléments différents.');
  const choices=mergeChoices();if(!choices.some(x=>x.id===a)||!choices.some(x=>x.id===b))return alert('Éléments introuvables.');
  const sourceItem=catalog.find(x=>x.id===a),targetItem=catalog.find(x=>x.id===b);
  if(type==='product'&&(!sourceItem||!targetItem))return alert('Produit introuvable.');
  const description=type==='product'?`Fusionner « ${sourceItem.name} » dans « ${targetItem.name} » ?`:`Fusionner « ${a} » dans « ${b} » ?`;
  if(!confirm(description+'\nUne sauvegarde complète sera téléchargée AVANT modification.\nCette opération nécessite ensuite un rechargement de la page.'))return;
  const before=hgAllEntries();
  try{
   const stamp=backupStamp();
   downloadTextFile(`Herbier_Gourmand_AVANT_fusion_${stamp}.hgbak.json`,JSON.stringify({format:'HerbierGourmandBackup',formatVersion:1,appVersion:APP_VERSION,exportedAt:new Date().toISOString(),data:Object.fromEntries(before)},null,2));
   // Transform only explicit Catalogue references, never arbitrary text or unrelated IDs.
   const modified=[];
   if(type==='product'){
    const replace=(obj)=>{if(!obj||typeof obj!=='object')return false;let changed=false;if(Array.isArray(obj)){for(const item of obj)changed=replace(item)||changed;return changed}
     let linked=false;for(const key of ['catalogId','catalogueId','ingredientCatalogId'])if(obj[key]===a){obj[key]=b;linked=true;changed=true}
     if(typeof obj.id==='string'&&(obj.id==='catalog:'+a||obj.id==='catalog-'+a)){obj.id=obj.id.replace(a,b);changed=true}
     if(linked&&typeof obj.name==='string'&&norm(obj.name)===norm(sourceItem.name)){obj.name=targetItem.name;changed=true}
     for(const [key,val] of Object.entries(obj))if(val&&typeof val==='object'&&key!=='catalogue')changed=replace(val)||changed;
     if(obj.catalogue&&typeof obj.catalogue==='object'&&obj.catalogue.id===a){obj.catalogue={...targetItem};changed=true}
     return changed};
    for(const [key,raw] of before){if(key===STORE||key===LIST_STORE||!raw||!raw.trim().startsWith('[')&&!raw.trim().startsWith('{'))continue;let obj;try{obj=JSON.parse(raw)}catch{continue}if(replace(obj))modified.push([key,JSON.stringify(obj)])}
    if(!targetItem.image&&sourceItem.image){targetItem.image=sourceItem.image;targetItem.filename=sourceItem.filename||''}
    // Preserve destination metadata; only fill empty fields from the source.
    for(const key of ['group','aisle'])if(!targetItem[key]&&sourceItem[key])targetItem[key]=sourceItem[key];
    catalog=catalog.filter(x=>x.id!==a);
   }else{
    for(const x of catalog)if(x[type]===a)x[type]=b;
    extraLists[type]=[...new Set(extraLists[type].filter(x=>x!==a).concat(b))];
   }
   modified.push([STORE,JSON.stringify(catalog.map(x=>normalizeItem(x)))]);
   if(type!=='product')modified.push([LIST_STORE,JSON.stringify(extraLists)]);
   // Verify storage writes and restore originals on any failure.
   try{for(const [key,value] of modified){await hgSet(key,value);if(hgGet(key)!==value)throw new Error('Vérification échouée : '+key)}await hgFlush()}catch(err){for(const [key] of modified){const original=before.find(x=>x[0]===key);if(original)await hgSet(key,original[1])}await hgFlush();load();loadLists();throw err}
   registerProtectedChange();markDirty();mergeDialog.close();
   alert(`Fusion enregistrée (${modified.length} zone(s) de données actualisée(s)).\nLa sauvegarde AVANT fusion a été téléchargée.\nLa page va être rechargée pour actualiser toutes les rubriques.`);
   location.reload();
  }catch(err){console.error('Fusion Catalogue',err);alert('Fusion interrompue : '+err.message+'\nConserve la sauvegarde téléchargée.');}
 });
 $('#catalogListRename')?.addEventListener('click',()=>{const field=kindEl.value,old=valueEl.value;if(!old)return alert('Choisis un élément.');const v=prompt('Nouveau nom :',old)?.trim();if(!v||v===old)return;if(listValues(field).some(x=>x!==old&&norm(x)===norm(v)))return alert('Ce nom existe déjà.');const affected=catalog.filter(x=>x[field]===old).length;if(!confirm(`Renommer « ${old} » en « ${v} » pour ${affected} article(s) ?`))return;catalog.forEach(x=>{if(x[field]===old)x[field]=v});extraLists[field]=extraLists[field].filter(x=>x!==old);extraLists[field].push(v);saveLists();save();refreshListManager(v);render()});
 const addDialog=$('#catalogAddDialog');if(addDialog&&addDialog.parentElement!==document.body)document.body.appendChild(addDialog);
 $('#addIngredientCatalog')?.addEventListener('click',()=>{if(READONLY)return;load();for(const [field,values] of [['catalogAisleSuggestions',aisles()],['catalogGroupSuggestions',groups()]]){$('#'+field).innerHTML=values.map(v=>`<option value="${esc(v)}"></option>`).join('')}$('#catalogAddForm').reset();const preview=$('#catalogAddPhotoPreview');if(preview){preview.hidden=true;preview.removeAttribute('src')}addDialog.showModal();$('#catalogAddName').focus()});
 // Suggestions sous le champ, dans le flux du dialogue : compatibles avec le clavier mobile.
 for(const [fieldId,listId,valuesFn] of [['catalogAddAisle','catalogAislePick',aisles],['catalogAddGroup','catalogGroupPick',groups]]){
  const field=$('#'+fieldId),list=$('#'+listId);if(!field||!list)continue;
  field.removeAttribute('list');
  list.style.position='static';list.style.width='100%';list.style.maxHeight='155px';
  list.style.overflowY='auto';list.style.zIndex='1';
  const close=()=>list.classList.remove('open');
  const refresh=()=>{
   const q=norm(field.value.trim());
   const matches=valuesFn().filter(v=>!q||norm(v).includes(q)).slice(0,25);
   list.replaceChildren();
   for(const v of matches){
    const b=document.createElement('button');b.type='button';b.textContent=v;
    b.addEventListener('pointerdown',e=>e.preventDefault());
    b.addEventListener('click',()=>{field.value=v;close();field.dispatchEvent(new Event('change',{bubbles:true}));field.focus()});
    list.appendChild(b);
   }
   list.classList.toggle('open',matches.length>0);
   if(matches.length&&document.activeElement===field){
    requestAnimationFrame(()=>{const rect=list.getBoundingClientRect();const vv=window.visualViewport;const visibleBottom=(vv?.offsetTop||0)+(vv?.height||window.innerHeight);if(rect.top>visibleBottom-55)field.scrollIntoView({block:'center',behavior:'smooth'})});
   }
  };
  field.addEventListener('focus',refresh);field.addEventListener('input',refresh);
  field.addEventListener('blur',()=>setTimeout(close,240));
  field.addEventListener('keydown',e=>{if(e.key==='Escape')close();if(e.key==='Enter'&&list.classList.contains('open')){const first=list.querySelector('button');if(first){e.preventDefault();first.click()}}});
  addDialog.addEventListener('close',close);
 }
 $('#catalogAddClose')?.addEventListener('click',()=>addDialog.close());
 $('#catalogAddCancel')?.addEventListener('click',()=>addDialog.close());
 const addPhoto=$('#catalogAddPhoto'),addPreview=$('#catalogAddPhotoPreview');
 addPhoto?.addEventListener('change',async()=>{const f=addPhoto.files?.[0];if(addPreview){addPreview.hidden=true;addPreview.removeAttribute('src')}if(!f)return;try{const data=await imageToDataURL(f);if(addPreview){addPreview.src=data;addPreview.hidden=false}}catch(e){alert('Photo non reconnue : '+e.message);addPhoto.value=''}});
 $('#catalogAddForm')?.addEventListener('submit',async e=>{e.preventDefault();await hgFlush();load();const name=$('#catalogAddName').value.trim(),aisle=$('#catalogAddAisle').value.trim(),group=$('#catalogAddGroup').value.trim();if(!name||!aisle)return;if(/,?\s+fait maison$/i.test(name))return alert('Une préparation maison appartient à Préparations culinaires.');if(catalog.some(x=>norm(x.name)===norm(name)))return alert(`« ${name} » existe déjà dans le Catalogue.`);const id='catalog-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);let image='',filename='';const file=addPhoto?.files?.[0];if(file){try{image=await imageToDataURL(file);filename=file.name}catch(err){alert('Photo non enregistrée : '+err.message);return}}catalog.push({id,name,aisle,group,image,filename});save();$('#ingredientCatalogSearch').value='';$('#ingredientCatalogAisle').value='';$('#ingredientCatalogGroup').value='';addDialog.close();render();if(window.hgEncyCatalogReturn){const cb=window.hgEncyCatalogReturn;window.hgEncyCatalogReturn=null;cb({id,name,aisle,group});}else window.dispatchEvent(new CustomEvent('hg:catalog-created',{detail:{id,name,aisle,group}}));});
 window.addEventListener('hg:open-catalog-create',e=>{const name=e.detail?.name||'';$('#addIngredientCatalog')?.click();$('#catalogAddName').value=name;$('#catalogAddName').focus()});
 $('#libraryOpenCatalog')?.addEventListener('click',openCatalogFromLibrary);
 $('#openIngredientCatalog')?.addEventListener('click',openCatalogFromLibrary);
 $('#backFromIngredientCatalog')?.addEventListener('click',()=>switchView('library'));

 // Choix multiples : valeurs du Catalogue et associations par identifiant stable.
 const bulkDialog=$('#catalogBulkDialog'),bulkField=$('#catalogBulkField'),bulkValue=$('#catalogBulkValue');
 function bulkValues(){const field=bulkField.value,keep=bulkValue.value;
  const options=field==='ency'?HG_ASSOC_CHOICES.map(([value,label])=>({value,label})):listValues(field).map(v=>({value:v,label:v}));
  bulkValue.innerHTML='<option value="">— Choisir —</option>'+options.map(o=>`<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('');
  if(options.some(o=>o.value===keep))bulkValue.value=keep;
 }
 function openBulkDialog(){if(READONLY)return;if(!bulkSelected.size)return alert('Sélectionne au moins un produit dans le Catalogue.');bulkField.value='ency';bulkValue.value='';bulkValues();$('#catalogBulkCount').textContent=`${bulkSelected.size} produit(s) sélectionné(s).`;if(typeof bulkDialog.showModal==='function')bulkDialog.showModal();else bulkDialog.setAttribute('open','');}
 $('#catalogBulkOpen')?.addEventListener('click',()=>{if(READONLY)return;if(!bulkActive){bulkActive=true;render();alert('Mode Choix multiples activé. Coche les produits, puis clique sur « Exécuter la modification » au-dessus de la liste.');return;}openBulkDialog()});
 $('#catalogBulkClose')?.addEventListener('click',()=>bulkDialog.close());
 $('#catalogBulkCancel')?.addEventListener('click',()=>bulkDialog.close());
 bulkField?.addEventListener('change',()=>{bulkValue.value='';bulkValues()});
 $('#catalogBulkApply')?.addEventListener('click',()=>{
  const ids=[...bulkSelected].filter(id=>catalog.some(x=>x.id===id)),field=bulkField.value,value=bulkValue.value;
  if(!ids.length)return alert('Sélectionne au moins un produit dans la liste du Catalogue.');
  if(!value)return alert('Choisis une nouvelle valeur.');
  const label=field==='ency'?'encyclopédie':field==='group'?'catégorie':'rayon';
  const dest=field==='ency'?HG_ASSOC_CHOICES.find(([k])=>k===value)?.[1]:value;
  if(!confirm(`Remplacer ${label} par « ${dest} » pour ${ids.length} produit(s) ?\n\nLes autres champs resteront inchangés. Une sauvegarde du Catalogue sera téléchargée.`))return;
  // Copie de sauvegarde du Catalogue avant toute modification.
  exportCatalog();
  if(field==='ency'){
   // Conserver toutes les fiches existantes ; seule l'association est changée.
   const original=ids.map(id=>catalog.find(x=>x.id===id));
   const keys=['hg-fruits-vegetables-v282','hg-herbs-spices-v28','hg-encyclopedias-v1','hg-encyclopedias-unlinked-v83'];
   const before=new Map(keys.map(key=>[key,hgGet(key)]));
   downloadTextFile('Herbier_Gourmand_associations_avant_choix_multiple_'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify(Object.fromEntries(before),null,2));
   try{
    for(const article of original){
     const previous=hgCatalogAssociations(article);
     if(!previous.includes(value)&&!hgAssociateFromCatalog(article,false,value,false))throw new Error('Association impossible : '+article.name);
     hgTransferEncyDetails(article,previous,value);
     for(const kind of previous)if(kind!==value&&!hgDissociateCatalog(article,kind))throw new Error('Dissociation impossible : '+article.name);
    }
   }catch(error){for(const [key,raw] of before){if(raw!==null&&raw!==undefined)hgSet(key,raw)}alert('Opération interrompue : '+error.message+'\nRecharge la page pour retrouver les données précédentes.');return;}
   window.dispatchEvent(new Event('hg:catalog-associations-changed'));
  }else{for(const article of catalog)if(bulkSelected.has(article.id))article[field]=value;save();}
  bulkDialog.close();render();alert(`${ids.length} produit(s) mis à jour. La sélection est conservée pour une autre opération.`);
 });
 window.hgPhotoCatalogOpen=(id)=>{load();const x=catalog.find(v=>String(v.id)===String(id));if(!x)return;for(const key of ['ingredientCatalogAisle','ingredientCatalogGroup','ingredientCatalogPhotoFilter','ingredientCatalogEncyclopedia'])$('#'+key).value='';$('#ingredientCatalogSearch').value=x.name;switchView('ingredientCatalog',{top:true});render();};
 let catalogSearchTimer;$('#ingredientCatalogSearch')?.addEventListener('input',()=>{clearTimeout(catalogSearchTimer);catalogSearchTimer=setTimeout(render,160)});
 $('#ingredientCatalogPhotoFilter')?.addEventListener('change',render);
 $('#ingredientCatalogAisle')?.addEventListener('change',render);
 $('#ingredientCatalogGroup')?.addEventListener('change',render);
 $('#ingredientCatalogEncyclopedia')?.addEventListener('change',render);
 $('#clearIngredientCatalogFilters')?.addEventListener('click',()=>{$('#ingredientCatalogSearch').value='';$('#ingredientCatalogAisle').value='';$('#ingredientCatalogGroup').value='';$('#ingredientCatalogPhotoFilter').value='';$('#ingredientCatalogEncyclopedia').value='';render()});
 $('#exportIngredientCatalog')?.addEventListener('click',exportCatalog);
 $('#hgCatalogQuickName')?.addEventListener('click',()=>{
  const r=$('#ingredientCatalogList .catalog-edit-name')?.closest('[data-catalog-id]');
  if(!r)return;
  const x=catalog.find(y=>y.id===r.dataset.catalogId);if(!x)return;
  const v=prompt('Corriger ou saisir le nouveau nom :',r.querySelector('.catalog-edit-name')?.value||x.name)?.trim();
  if(!v)return;
  if(catalog.some(y=>y.id!==x.id&&norm(y.name)===norm(v)))return alert(`« ${v} » existe déjà dans le catalogue.`);
  const sel=r.querySelector('.catalog-edit-name');
  sel.value=v;
  r.querySelector('[data-catalog-edit]')?.click();
 });
 $('#ingredientCatalogImportFile')?.addEventListener('change',e=>{const f=e.target.files?.[0];if(f)importCatalogFile(f);e.target.value=''});

 // Recovery is deliberately distinct from full restore: only missing pictures are added.
 const repairInput=document.createElement('input');
 repairInput.type='file';repairInput.accept='.json,.hgcat,application/json';repairInput.hidden=true;
 repairInput.id='catalogRepairPhotosFile';
 const repairButton=document.createElement('button');repairButton.type='button';
 repairButton.id='catalogRepairPhotos';repairButton.textContent='Récupérer photos';
 const backupButton=$('#exportIngredientCatalog');
 if(backupButton?.parentNode){backupButton.parentNode.insertBefore(repairButton,backupButton.nextSibling);backupButton.parentNode.appendChild(repairInput)}
 repairButton.addEventListener('click',()=>repairInput.click());
 repairInput.addEventListener('change',async e=>{
  const file=e.target.files?.[0];e.target.value='';if(!file)return;
  const status=$('#ingredientCatalogBackupStatus');
  repairButton.disabled=true;
  try{
   const data=JSON.parse(await file.text());
   if(data?.format!=='HerbierGourmandIngredientCatalog'||!Array.isArray(data.catalog))throw new Error('Fichier de catalogue non reconnu.');
   // Refresh from persisted storage before calculating the merge.
   const persisted=await new Promise((resolve,reject)=>{const tx=hgDb.transaction(HG_DB_STORE,'readonly'),req=tx.objectStore(HG_DB_STORE).get(STORE);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
   const current=Array.isArray(JSON.parse(persisted||'null'))?JSON.parse(persisted):catalog;
   const byId=new Map(data.catalog.filter(x=>x?.id).map(x=>[String(x.id),x]));
   const byName=new Map();
   for(const x of data.catalog){if(!x?.name)continue;const k=norm(x.name);if(!byName.has(k))byName.set(k,[]);byName.get(k).push(x)}
   let added=0,ambiguous=0;
   const updated=current.map(x=>{
    if(x.image)return x;
    let source=byId.get(String(x.id));
    if(source&&norm(source.name)!==norm(x.name))source=null;
    if(!source){const matches=byName.get(norm(x.name))||[];if(matches.length===1)source=matches[0];else if(matches.length>1)ambiguous++}
    if(!source?.image)return x;
    added++;return {...x,image:source.image,filename:source.filename||x.filename||''};
   });
   if(!added){status.textContent=`Aucune photo manquante récupérable · ${ambiguous} correspondances ambiguës.`;return}
   if(!confirm(`${added} photos manquantes retrouvées.\n\nUne sauvegarde du Catalogue ACTUEL sera d'abord téléchargée. Vérifie sa présence dans Téléchargements avant de confirmer la réparation.\n\nContinuer ?`))return;
   const stamp=new Date().toISOString().replace(/[:.]/g,'-');
   downloadTextFile(`Herbier_Gourmand_Catalogue_AVANT_reparation_${stamp}.hgcat.json`,JSON.stringify({format:'HerbierGourmandIngredientCatalog',formatVersion:1,appVersion:APP_VERSION,exportedAt:new Date().toISOString(),catalog:current}));
   if(!confirm('La sauvegarde AVANT réparation est-elle bien présente dans Téléchargements ?\n\nOK = enregistrer les photos récupérées ; Annuler = ne rien modifier.'))return;
   status.textContent=`Enregistrement de ${added} photos en cours…`;await new Promise(r=>setTimeout(r,30));
   const serialized=JSON.stringify(updated);
   await hgQueue(()=>hgIdbPut(STORE,serialized));
   const verified=await new Promise((resolve,reject)=>{const tx=hgDb.transaction(HG_DB_STORE,'readonly'),req=tx.objectStore(HG_DB_STORE).get(STORE);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
   if(verified!==serialized)throw new Error('Vérification de lecture IndexedDB échouée.');
   hgCache.set(STORE,serialized);catalog=updated.map(x=>normalizeItem(x));render();
   registerProtectedChange();markDirty();
   status.textContent=`✓ ${added} photos récupérées et vérifiées dans IndexedDB. ${ambiguous} correspondances ambiguës ignorées. Fais maintenant une sauvegarde du Catalogue.`;
   alert(`${added} photos récupérées et enregistrement vérifié. Les autres informations des articles sont inchangées.`);
  }catch(err){console.error(err);status.textContent='Échec de récupération : '+err.message;alert('Récupération interrompue : '+err.message)}
  finally{repairButton.disabled=false}
 });

})();;


/* v2.9.8.11.56 — Quatre encyclopédies, structure commune et fiches liées au Catalogue. */
(()=>{
 const labels={meat:'Viandes & Volailles',fish:'Produits aquatiques',condiments:'Condiments & Sauces',drinks:'Boissons & Cocktails',dairyPasta:'Produits animaux, Laitages & Dérivés',baking:'Préparations culinaires'};
 const STORE='hg-encyclopedias-v1',CATALOG='hg-ingredient-catalog-v1',EXCLUDED='hg-encyclopedias-unlinked-v83';
 const SEED=[{"id":"sauce-teriyaki-maison-mset0slqaja","name":"Sauce Teriyaki maison","category":"Sauce","preparation":"Dans une casserole, mélanger la sauce soja, l'eau, le mirin, le sucre roux et le miel.\nAjouter l'ail écrasé et le gingembre râpé.\nPorter à ébullition, puis laisser mijoter 10 minutes à feu doux afin que les arômes se développent.\nRetirer l'ail et le gingembre si vous souhaitez une sauce lisse (facultatif).\nMélanger la fécule de maïs avec les 2 cuillères à soupe d'eau froide.\nVerser ce mélange dans la casserole en fouettant.\nPoursuivre la cuisson 1 à 2 minutes, jusqu'à ce que la sauce épaississe et devienne brillante.\nAjouter l'huile de sésame si désiré.\nLaisser refroidir avant de verser dans une bouteille ou un bocal propre.\nConservation : au réfrigérateur, jusqu'à 3 semaines dans un récipient hermétique.\nBien secouer avant chaque utilisation.\nUtilisation : Cette sauce est parfaite pour le poulet teriyaki, le saumon, les crevettes, le bœuf sauté, les légumes au wok ou les nouilles et le riz.","sourceRecipeId":"sauce-teriyaki-maison-mset0slqaja","photoId":"","ingredients":[["sauce soja",180,"ml"],["eau",120,"ml"],["mirin",60,"ml"],["sucre roux",2,"c. à soupe"],["miel",2,"c. à soupe"],["gousse d'ail",2,"u"],["gingembre frais",2,"cm"],["fécule de maïs",1,"c. à soupe"],["huile de sésame",1,"c. à café"]]},{"id":"huile-a-l-ail-et-au-piment-garlic-chili-oil-mserjq4a1nc","name":"Huile à l'ail et au piment (Garlic Chili Oil)","category":"Sauce","preparation":"Hacher finement l'ail.\nMélanger dans un bocal résistant à la chaleur : l'ail, les flocons de piment, le sucre, le sel et les graines de sésame.\nChauffer l'huile jusqu'à ce qu'elle soit très chaude (sans la faire fumer).\nVerser délicatement l'huile chaude sur le mélange.\nMélanger et laisser refroidir complètement.\nFermer le bocal et conserver au réfrigérateur.\nDélicieuse avec : des nouilles, du riz, des raviolis, des légumes sautés, des œufs ou pour relever une marinade.","sourceRecipeId":"huile-a-l-ail-et-au-piment-garlic-chili-oil-mserjq4a1nc","photoId":"","ingredients":[["gousse d'ail",12,"u"],["flocons de piment",4,"c. à soupe"],["graines de sésame",1,"c. à café"],["sucre",1,"c. à café"],["sel",1,"c. à café"],["huile neutre",250,"ml"]]},{"id":"sauce-chili-douce-sweet-chili-sauce-msercw7fo6y","name":"Sauce chili douce (Sweet Chili Sauce)","category":"Sauce","preparation":"Mixer les piments, l'ail et l'eau.\nVerser dans une casserole.\nAjouter le sucre, le vinaigre et le sel.\nPorter à ébullition puis laisser mijoter 10 à 15 minutes.\nMélanger la fécule avec les 2 cuillères à soupe d'eau.\nL'incorporer à la sauce en remuant jusqu'à épaississement.\nLaisser refroidir avant de verser dans une bouteille ou un bocal stérilisé.\nConservation : Au réfrigérateur pendant 2 à 3 semaines.","sourceRecipeId":"sauce-chili-douce-sweet-chili-sauce-msercw7fo6y","photoId":"","ingredients":[["piment rouge frais",6,"u"],["gousse d'ail",3,"u"],["eau",250,"ml"],["sucre",200,"g"],["vinaigre de riz (ou vinaigre blanc)",120,"ml"],["fécule de maïs",1,"c. à soupe"],["sel",1,"c. à café"]]},{"id":"vinaigrette-du-jardin-mrryzey5tfk","name":"Vinaigrette du jardin","category":"Sauce","preparation":"Mélanger le vinaigre, l'huile et le bouillon.\nAjouter les petits radis et les herbes, mélanger et assaisonner.","sourceRecipeId":"vinaigrette-du-jardin-mrryzey5tfk","photoId":"photo-1788101408156-9bgx700","ingredients":[["radis rouge",5,"u"],["persil",2,"c. à soupe"],["ciboulette",2,"c. à soupe"],["vinaigre aux herbes",0.75,"dl"],["huile d'olive",1,"dl"],["bouillon de légumes",0.5,"dl"],["aneth",2,"c. à soupe"],["sel",0,""],["poivre",0,""]]},{"id":"sauce-a-salade-asiatique-mrryzetmh71","name":"Sauce à salade asiatique","category":"Sauce","preparation":"Mettre tous les ingrédients dans un bol.\nMixer bien jusqu'à l'obtention d'une crème.\nPeut-être conserver 2-3 jours au frigo.","sourceRecipeId":"sauce-a-salade-asiatique-mrryzetmh71","photoId":"photo-1788101407748-1m7eog6","ingredients":[["vinaigre de riz",80,"g"],["sauce de soja",80,"g"],["huile de colza",60,"g"],["échalote",50,"g"],["carotte",50,"g"],["gousse d'ail",20,"g"],["sucre",10,"g"],["orange",1,"u"],["pomme",1,"u"],["sésame blanc",30,"g"]]},{"id":"pappa-al-pomodoro-mrryzelv781","name":"Pappa al pomodoro","category":"Sauce","preparation":"Tomates:\nRéaliser une incision en croix sous les tomates.\nRecouvrir d'eau bouillante.\nLaisser reposer 30 sec.\nPasser sous l'eau froide.\nPeler et couper en dés.\nOu utiliser des tomates pelées en boîte.\nFaire fondre le beurre, ajouter l'ail, faire revenir.\nAjouter les tomates et le basilic, faire revenir.\nMouiller avec le bouillon et porter à ébullition.\nAjouter le pain et le sucre.\nAssaisonner et laisser mijoter env. 20 min à couvert.\nServir la pappa al pomodoro.\nDécorer avec du basilic.\nServir avec du Sbrinz.","sourceRecipeId":"pappa-al-pomodoro-mrryzelv781","photoId":"photo-1788101407211-o8z9z73","ingredients":[["d'ail pressée",1,"gousse"],["boîte",700,"g tomates ou de tomates pelées en"],["haché",0.5,"bouquet basilic"],["bouillon",6,"dl"],["dés",100,"g pain de la veille coupé en"],["sucre",1,"c. à café"],["sel","",""],["poivre","",""],["basilic pour décorer","",""],["râpé",50,"g Sbrinz"]]},{"id":"feta-fouettee-mrryzeiehc3","name":"Féta fouettée","category":"Sauce","preparation":"Mettre tous les ingrédients dans un bol haut et mixer. Éventuellement ajouter un peu d'eau.","sourceRecipeId":"feta-fouettee-mrryzeiehc3","photoId":"photo-1788101407021-aglqctz","ingredients":[["Féta",200,"g"],["crème",100,"g fromage frais double"],["citron",2,"tsp jus de"],["eau",2,"c. à soupe"],["colza",1,"tbsp huile de"],["sel",0,""],["poivre",0,""]]},{"id":"bolognaise-aux-lentilles-mrryzefkzk0","name":"Bolognaise aux lentilles","category":"Sauce","preparation":"Tremper les champignons séchés dans de l'eau tiède.\nHacher finement l'oignon.\nCouper les carottes et le céleri en petits dés.\nFaire revenir l'oignon dans le beurre à rôtir chaud.\nAjouter les carottes, le céleri, l'ail pressé et le sucre.\nCuire à feu moyen.\nAjouter le concentré de tomates.\nChauffer brièvement.\nMouiller avec le vin rouge ou le bouillon.\nAjouter les tomates pelées, les lentilles, les champignons avec l'eau de trempage, le bouillon restant et la feuille de laurier.\nPorter à ébullition.\nAssaisonner.\nCouvrir et laisser mijoter 40-50 min à feu doux jusqu'à ce que les lentilles soient cuites.\nRetirer la feuille de laurier.","sourceRecipeId":"bolognaise-aux-lentilles-mrryzefkzk0","photoId":"photo-1788101406818-fxx69te","ingredients":[["oignon",1,"u"],["beurre à rôtir",0,""],["carotte",200,"g"],["céleri-rave",150,"g"],["gousse d'ail",2,""],["sucre",1,"c. à café"],["concentré de tomates",2,"c. à soupe"],["vin rouge",0.5,"dl"],["tomate pelée",400,"g"],["lentille verte",230,"g"],["champignon séché",2,"c. à soupe"],["bouillon",3,"dl"],["laurier",1,"feuille"],["sel",0,""],["poivre",0,""]]}];
 const fields={category:'hgEncyFieldCategory',part:'hgEncyPart',season:'hgEncySeason',uses:'hgEncyUses',pairings:'hgEncyPairings',preparation:'hgEncyPreparation',conservation:'hgEncyConservation',description:'hgEncyDescription',benefits:'hgEncyBenefits',benefitPairings:'hgEncyBenefitPairings',notes:'hgEncyNotes',raw:'hgEncyRaw',cooked:'hgEncyCooked',freezable:'hgEncyFreezable',origin:'hgEncyOrigin',latinName:'hgEncyLatin',availability:'hgEncyAvailability',intensity:'hgEncyIntensity',forms:'hgEncyForms',flavor:'hgEncyFlavor',quantity:'hgEncyQuantity',substitution:'hgEncySubstitution',avoid:'hgEncyAvoid',whereToBuy:'hgEncyWhere',recipeIdeas:'hgEncyRecipeIdeas',chefTip:'hgEncyChefTip'};
 const names={category:'Catégorie',part:'Partie utilisée',season:'Saison',uses:'Utilisations culinaires',pairings:'À associer avec',preparation:'Modes de préparation',conservation:'Conservation',description:'Description',benefits:'Bienfaits / caractéristiques',benefitPairings:'Associations renforçant les bienfaits',notes:'Remarques',origin:'Origine',latinName:'Nom latin',availability:'Disponibilité',intensity:'Intensité',forms:'Formes',flavor:'Profil gustatif',quantity:'Quantité indicative',substitution:'Substitution',avoid:'Erreur à éviter',whereToBuy:'Où acheter',recipeIdeas:'Idées de recettes',chefTip:'Astuce du chef'};
 let active='condiments',chosen=null,editing=null,db={meat:[],fish:[],condiments:[],drinks:[],dairyPasta:[],baking:[]};
 const get=id=>document.getElementById(id), clean=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 let condimentMode='products';
 function exclusions(){try{return JSON.parse(hgGet(EXCLUDED)||'{}')}catch{return {}}}
 function excluded(kind,id){return !!exclusions()[kind]?.includes(id)}
 function exclude(kind,id){const all=exclusions();all[kind]=[...new Set([...(all[kind]||[]),id])];hgSet(EXCLUDED,JSON.stringify(all));registerProtectedChange();markDirty()}
 function unexclude(kind,id){const all=exclusions();all[kind]=(all[kind]||[]).filter(v=>v!==id);hgSet(EXCLUDED,JSON.stringify(all))}
 const isSauce=r=>clean(r.category)==='sauce';
 const productSauces=()=>catalog().filter(x=>clean(x.group)==='sauces');
 const preparationSauces=()=>recipes.filter(isSauce);
 const preparationRecipes=kind=>recipes.filter(r=>r.encyclopediaPreparation===kind||(!r.encyclopediaPreparation&&!r.encyclopediaDetached&&kind==='condiments'&&isSauce(r)));

 function showMode(){const bar=get('hgCondimentModes');if(bar)bar.hidden=false;get('hgEncyAdd').hidden=false;const a=get('hgCondimentProducts'),b=get('hgCondimentPreparations');if(a){a.classList.toggle('primary',condimentMode==='products');b.classList.toggle('primary',condimentMode==='preparations')}}
 // v68 : le Catalogue maître fournit toujours le nom et la catégorie des fiches liées.
 // Projection sans écriture : les données encyclopédiques restent intactes.
 function masterView(rows){
  const entries=catalog(),byId=new Map(entries.map(c=>[String(c.id),c]));
  const byName=new Map();for(const c of entries){const key=clean(c.name);if(!byName.has(key))byName.set(key,c);}
  return rows.map(x=>{
   if(x.recipe)return x;
   const id=x.catalogId||x.catalogueId||x.catalogue?.id||(String(x.id||'').startsWith('catalog:')?String(x.id).slice(8):'');
   const c=(id&&byId.get(String(id)))||(!id&&byName.get(clean(x.name)));
   return c?{...x,name:c.name,category:c.group||'',catalogId:c.id,catalogue:c}:x;
  });
 }
 // Actualiser les fiches déjà chargées sans réintroduire leur ancien nom au prochain enregistrement.
 window.addEventListener('hg:catalog-item-detached',event=>{
  const id=String(event.detail?.id||''),name=String(event.detail?.name||'');
  if(!id)return;
  for(const rows of Object.values(db))for(const row of rows){
   if(String(row.catalogId||row.catalogueId||row.catalogue?.id||
    (String(row.id||'').startsWith('catalog:')?String(row.id).slice(8):''))!==id)continue;
   row.name=name;delete row.catalogId;delete row.catalogueId;delete row.catalogue;
   row.needsCatalogLink=true;
  }
  if(activeViewId()==='hgEncyclopedia')render();
 });
 function sourceItems(){
  // La section Préparations prime sur les traitements Catalogue propres à chaque encyclopédie.
  if(condimentMode==='preparations')return preparationRecipes(active).map(r=>({id:'recipe:'+r.id,name:r.title,category:r.category||'Préparation',recipe:r}));
  if(active==='drinks'){
   // Le Catalogue reste la source des produits; compléter uniquement l'affichage.
   // Aucune écriture ni création automatique dans les données sauvegardées.
   const saved=Array.isArray(db.drinks)?db.drinks:[];
   const drinksCatalog=catalog().filter(c=>!excluded('drinks',c.id)).filter(c=>/^(jus de fruits|boissons|sirops|cocktails|jus)$/i.test(String(c.group||'').trim())||/boissons|jus/i.test(String(c.aisle||'')));
   const linked=drinksCatalog.map(c=>{
    const existing=saved.find(v=>v.catalogId===c.id||v.catalogueId===c.id||clean(v.name)===clean(c.name));
    return {...existing,id:existing?.id||'catalog:'+c.id,name:c.name,category:c.group||existing?.category||'Boissons',catalogId:c.id,catalogue:c};
   });
   return masterView([...linked,...saved.filter(v=>!excluded('drinks',v.catalogId||v.catalogueId||v.id.replace(/^catalog:/,''))&&!linked.some(x=>x.id===v.id||clean(x.name)===clean(v.name)))].filter(x=>hgEncyVisibleRow('drinks',x)));
  }
  if(active!=='condiments')return masterView(db[active].filter(x=>hgEncyVisibleRow(active,x)));
  // v77 : les associations explicites priment sur la catégorie du Catalogue.
  // Une fiche liée à Condiments & Sauces reste visible même si son produit
  // est classé, par exemple, dans « Produits laitiers ».
  const allCatalog=catalog(), saved=Array.isArray(db.condiments)?db.condiments:[];
  const linked=allCatalog.filter(c=>!excluded('condiments',c.id)&&(clean(c.group)==='sauces'||saved.some(v=>v.catalogId===c.id||v.catalogueId===c.id||v.id==='catalog:'+c.id)))
   .map(c=>{const existing=saved.find(v=>v.catalogId===c.id||v.catalogueId===c.id||v.id==='catalog:'+c.id);
    return {...existing,id:existing?.id||'catalog:'+c.id,name:c.name,category:c.group||existing?.category||'Sauces',catalogId:c.id,catalogue:c};});
  return masterView([...linked,...saved.filter(v=>hgEncyVisibleRow('condiments',v)&&!excluded('condiments',v.catalogId||v.catalogueId||v.id.replace(/^catalog:/,''))&&!linked.some(x=>x.id===v.id||(v.catalogId&&x.catalogId===v.catalogId)))]);
 }
 function showPreparation(r){chosen='recipe:'+r.id;showRecipe(r.id,'hgEncyclopedia');}

 function catalog(){try{return JSON.parse(hgGet(CATALOG)||'[]')}catch{return []}}
 // v2.9.8.12.57 : importer une seule fois les articles du rayon Boucherie.
 // Association par ID stable : le Catalogue et ses photos restent inchangés.
 const MEAT_IMPORT_FLAG='hg-meat-boucherie-import-v57';
 function importBoucherieOnce(){
  if(hgGet(MEAT_IMPORT_FLAG)==='done')return;
  const articles=catalog().filter(c=>clean(c.aisle)==='boucherie'&&c.id&&c.name);
  if(!articles.length)return; // Attendre que le stockage permanent soit prêt.
  const current=Array.isArray(db.meat)?db.meat:[];
  const knownIds=new Set(current.map(x=>String(x.catalogId||x.catalogueId||'').trim()).filter(Boolean));
  const knownNames=new Set(current.map(x=>clean(x.name)));
  let added=0;
  for(const c of articles){
   if(knownIds.has(c.id)||knownNames.has(clean(c.name))||excluded('meat',c.id))continue;
   current.push({id:'catalog:'+c.id,name:c.name,catalogId:c.id,category:c.group||''});
   knownIds.add(c.id);knownNames.add(clean(c.name));added++;
  }
  db.meat=current;
  if(added)hgSet(STORE,JSON.stringify(db));
  hgSet(MEAT_IMPORT_FLAG,'done');
 }
 // v2.9.8.12.58 : importer une seule fois le rayon Poissonnerie.
 // Les fiches sont liées au Catalogue par leur identifiant, sans modifier ses données.
 const FISH_IMPORT_FLAG='hg-fish-poissonnerie-import-v58';
 function importPoissonnerieOnce(){
  if(hgGet(FISH_IMPORT_FLAG)==='done')return;
  const articles=catalog().filter(c=>clean(c.aisle)==='poissonnerie'&&c.id&&c.name);
  if(!articles.length)return;
  const current=Array.isArray(db.fish)?db.fish:[];
  const knownIds=new Set(current.map(x=>String(x.catalogId||x.catalogueId||'').trim()).filter(Boolean));
  const knownNames=new Set(current.map(x=>clean(x.name)));
  let added=0;
  for(const c of articles){
   if(knownIds.has(c.id)||knownNames.has(clean(c.name))||excluded('fish',c.id))continue;
   current.push({id:'catalog:'+c.id,name:c.name,catalogId:c.id,category:c.group||''});
   knownIds.add(c.id);knownNames.add(clean(c.name));added++;
  }
  db.fish=current;
  if(added)hgSet(STORE,JSON.stringify(db));
  hgSet(FISH_IMPORT_FLAG,'done');
 }
 function init(){try{const x=JSON.parse(hgGet(STORE)||'null');if(x&&typeof x==='object')for(const k of Object.keys(labels))if(Array.isArray(x[k]))db[k]=x[k]}catch(e){console.error('Encyclopédies',e)}
  if(!hgGet(STORE)){db.condiments=SEED.map(x=>({...x,needsCatalogLink:!catalog().some(c=>clean(c.name)===clean(x.name))}));hgSet(STORE,JSON.stringify(db));}
 }
 // v3.0.87 — réparation ponctuelle et volontaire du doublon Pecorino (ID Catalogue fm-514).
 // Ne s'exécute que si les deux enregistrements précis de l'export du 15.11.2026 sont présents.
 async function repairPecorinoDuplicate(){
  const rows=db.dairyPasta;
  if(!Array.isArray(rows))return;
  const matches=rows.filter(x=>x?.id==='catalog:fm-514'&&x?.catalogId==='fm-514');
  if(matches.length!==2||!matches.some(x=>x.name==='Pecorino')||!matches.some(x=>x.name==='Pecorino (doublon)'))return;
  const filled=matches.find(x=>x.name==='Pecorino (doublon)');
  const other=matches.find(x=>x.name==='Pecorino');
  if(!filled||!other||filled.benefitPairings!=='-'||!filled.notes?.includes('Fromage italien au lait de brebis'))return;
  const catalogRow=catalog().find(x=>x.id==='fm-514');
  if(!catalogRow||clean(catalogRow.name)!=='pecorino')return;
  if(!confirm('Réparer le doublon Pecorino ?\n\nDeux fiches ont le même identifiant Catalogue fm-514. Une seule fiche « Pecorino » sera conservée avec les renseignements déjà complétés.\n\nUne sauvegarde de sécurité sera téléchargée avant la réparation. Le Catalogue, les recettes et les photos ne seront pas modifiés.'))return;
  try{
   const snapshot=createEmergencyCheckpoint('avant fusion du doublon Pecorino fm-514');
   downloadTextFile(`Herbier_Gourmand_AVANT_reparation_Pecorino_${backupStamp()}.hgbak`,JSON.stringify(snapshot,null,2));
   const combined={...other,...filled,name:'Pecorino',id:'catalog:fm-514',catalogId:'fm-514',category:catalogRow.group||filled.category};
   // Préserver les éventuels champs utiles présents uniquement dans l'autre fiche.
   for(const [key,value] of Object.entries(other)){
    if(['id','name','catalogId','category','notes','benefitPairings'].includes(key))continue;
    if((combined[key]===undefined||combined[key]===null||combined[key]===''||combined[key]==='non renseigné')&&value!==undefined&&value!==null&&value!==''&&value!=='non renseigné')combined[key]=value;
   }
   const previous=rows.slice();let used=false;
   db.dairyPasta=rows.filter(x=>{
    if(x!==filled&&x!==other)return true;
    if(x===filled&&!used){used=true;return true}
    return false;
   }).map(x=>x===filled?combined:x);
   if(db.dairyPasta.length!==previous.length-1)throw Error('Contrôle du nombre de fiches échoué.');
   try{await hgSet(STORE,JSON.stringify(db));await hgFlush()}
   catch(err){db.dairyPasta=previous;await hgSet(STORE,JSON.stringify(db));await hgFlush();throw err}
   registerProtectedChange();markDirty();
   alert('Doublon Pecorino réparé : une seule fiche conservée. Vérifie « Fiches en suspens » : le compteur devrait être à 0.');
   location.reload();
  }catch(err){console.error('Réparation Pecorino',err);alert('Réparation annulée : '+err.message)}
 }
 // v70 : retrait unique des anciennes fiches locales de Condiments & Sauces.
 // Les produits du Catalogue et les recettes originales ne sont jamais effacés.
 const CLEANUP_KEY='hg-condiments-legacy-cleanup-2981170';
 function clearLegacyCondiments(){
  if(hgGet(CLEANUP_KEY))return;
  const old=db.condiments;
  if(!Array.isArray(old))return;
  try{
   if(old.length){
    const backupKey='hg-condiments-legacy-backup-2981170';
    hgSet(backupKey,JSON.stringify(old));
    if(hgGet(backupKey)!==JSON.stringify(old))return;
    db.condiments=[];
    hgSet(STORE,JSON.stringify(db));
    if(JSON.parse(hgGet(STORE)||'{}').condiments?.length!==0)return;
    registerProtectedChange();markDirty();
   }
   hgSet(CLEANUP_KEY,'done');
  }catch(e){console.error('Nettoyage anciennes sauces',e)}
 }
 async function save(){await window.hgEncyclopediaRead.persist(active,db[active],{read:hgGet,write:hgSet,sharedSnapshot:db});registerProtectedChange();markDirty()}
 function item(){return sourceItems().find(x=>x.id===chosen)}
 function back(){switchView('hgEncyclopedia',{top:true})}
 function open(k){active=k;chosen=null;get('hgEncySearch').value='';get('hgEncyCategory').value='';get('hgEncyTitle').textContent=labels[k];condimentMode='products';showMode();render();switchView('hgEncyclopedia',{top:true})}
 function render(){const q=clean(get('hgEncySearch').value),sel=get('hgEncyCategory'),prev=sel.value;
  const items=sourceItems();
  const catalogById=new Map(catalog().map(c=>[c.id,c]));
  const cats=[...new Set(items.map(x=>x.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'));
  window.hgEncyFacets48=()=>[...new Set(sourceItems().map(x=>String(x.category||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'));
  sel.innerHTML='<option value="">Toutes les catégories</option>'+cats.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');sel.value=cats.includes(prev)?prev:'';
  const filtered=items.filter(x=>(!sel.value||x.category===sel.value)&&(!q||clean(Object.values(x).filter(v=>typeof v==='string').join(' ')).includes(q))).sort((a,b)=>a.name.localeCompare(b.name,'fr'));
  get('hgEncyCount').textContent=`${filtered.length} fiche${filtered.length>1?'s':''} · ${items.length} au total`;
  get('hgEncyList').innerHTML=filtered.map(x=>{const c=x.catalogue||catalogById.get(x.catalogId||x.catalogueId);const photo=x.image||x.photo||c?.image||'';const summary=x.description||x.uses||x.preparation||'';const meta=[x.part,x.season,x.availability].filter(Boolean).join(' · ');const pills=[x.conservation,x.forms,x.flavor].filter(Boolean);return `<button type="button" class="hg-ency-card" data-id="${esc(x.id)}"><div class="hg-ency-card-main"><div class="hg-ency-card-heading"><strong>${esc(x.name)}</strong><small>${esc([x.category,meta].filter(Boolean).join(' · '))}</small></div>${summary?`<p>${esc(summary.length>130?summary.slice(0,127)+'…':summary)}</p>`:''}${pills.length?`<div class="hg-ency-pills">${pills.map(v=>`<span>${esc(v)}</span>`).join('')}</div>`:''}</div>${x.recipe&&window.hgMediaSlot?(x.recipe.photoId?`<img data-photo-id="${esc(x.recipe.photoId)}" alt="">`:''):photo?`<img src="${esc(photo)}" alt="" loading="lazy">`:''}</button>`}).join('')||'<p class="muted">Aucune fiche.</p>';
  window.hgMediaHydrate?.(get('hgEncyList'));get('hgEncyList').querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>detail(b.dataset.id));
 }
 function detail(id){chosen=id;const x=item();if(!x)return;if(x.recipe)return showPreparation(x.recipe);get('hgEncyEdit').hidden=false;get('hgEncyDeleteDetail').hidden=!!x.recipe;get('hgEncyDeleteDetail').textContent=(x.catalogId||x.catalogueId||x.catalogue||x.id.startsWith('catalog:'))?'Dissocier':'Supprimer';const detailNames={...names};if(active==='dairyPasta'){detailNames.part='Origine / type de pâte';detailNames.season='Variété / fabrication'}if(active==='baking'){detailNames.part='Type de préparation';detailNames.season='Levée / cuisson'}const sections=Object.entries(detailNames).filter(([k])=>k!=='category'&&x[k]).map(([k,n])=>`<section class="hg-ency-block"><h3>${esc(k==='season'&&(active==='meat'||active==='fish')?'Localisation':n)}</h3><p style="white-space:pre-wrap">${esc(x[k])}</p></section>`).join('');
  const linkedCatalog=x.catalogue||catalog().find(c=>(x.catalogId&&c.id===x.catalogId)||(x.catalogueId&&c.id===x.catalogueId)||clean(c.name)===clean(x.name));
 const sharedPhoto=(x.image||x.photo||linkedCatalog?.image||'');
 const sharedPhotoHtml=x.photoId?`<img data-photo-id="${esc(x.photoId)}" alt="Photo de ${esc(x.name)}">`:sharedPhoto?`<img src="${esc(sharedPhoto)}" alt="Photo de ${esc(x.name)}">`:'';
 const ingredients=Array.isArray(x.ingredients)&&x.ingredients.length?`<section class="hg-ency-block"><h3>Ingrédients de la recette source</h3><p>${x.ingredients.map(i=>esc(Array.isArray(i)?i.filter(v=>v!==null&&v!=='').join(' '):String(i))).join(' · ')}</p></section>`:'';
  get('hgEncyDetailContent').innerHTML=`<div class="herb-detail-head hg-herb-compact-head"><div class="hg-herb-heading-text"><div class="meta">${esc(x.category||'')}</div><h2>${esc(x.name)}</h2></div><div class="hg-ency-photo">${sharedPhotoHtml}</div></div>${hgSharedDetailRows([['Nom',x.name],['Catégorie',x.category],...Object.entries(detailNames).filter(([k])=>k!=='category').map(([k,n])=>[k==='season'&&(active==='meat'||active==='fish')?'Localisation':n,x[k]]),['Catégorie Catalogue',linkedCatalog?.group],['Rayon',linkedCatalog?.aisle]])}${ingredients}${x.sourceRecipeId?'<p class="muted">Recette originale conservée dans Recettes.</p>':''}`;
  hgSharedExtraButtons(get('hgEncyDetailContent').querySelector('.herb-detail-head'),x.name,'hgEncyclopediaDetail');
  // v3.0.77 : restaurer les commandes photo pour les fiches issues du Catalogue.
  // Les changements portent uniquement sur la photo du Catalogue, jamais sur les champs encyclopédiques.
  const photoHost=get('hgEncyDetailContent').querySelector('.hg-ency-photo');
  const catalogPhotoOwner=linkedCatalog&&catalog().find(c=>String(c.id)===String(linkedCatalog.id));
  if(photoHost&&catalogPhotoOwner){
   const controls=document.createElement('div');controls.className='hg-ency-photo-controls';
   controls.innerHTML='<button type="button" data-hg-ency-photo-replace>Remplacer</button><button type="button" data-hg-ency-photo-remove>Supprimer</button>';
   get('hgEncyDetailContent').querySelector('.hg-herb-extra-actions')?.append(controls);
   const fileInput=document.createElement('input');fileInput.type='file';fileInput.accept='image/*';fileInput.hidden=true;photoHost.append(fileInput);
   const savePhoto=(image,filename)=>{const rows=catalog();const row=rows.find(c=>String(c.id)===String(catalogPhotoOwner.id));if(!row)return;row.image=image;row.filename=filename;hgSet(CATALOG,JSON.stringify(rows));registerProtectedChange();markDirty();detail(id)};
   controls.querySelector('[data-hg-ency-photo-replace]').onclick=()=>fileInput.click();
   fileInput.onchange=async()=>{const f=fileInput.files?.[0];if(!f)return;try{savePhoto(await imageToDataURL(f),f.name)}catch(e){alert('Photo non enregistrée : '+e.message)}};
   controls.querySelector('[data-hg-ency-photo-remove]').onclick=()=>{if(confirm('Supprimer la photo du Catalogue pour « '+x.name+' » ?'))savePhoto('','')};
  }

  window.hgMediaHydrate?.(get('hgEncyDetailContent'));
  switchView('hgEncyclopediaDetail',{top:true})
 }
 // v78 : catégories dynamiques, reprise de la catégorie du Catalogue et « Autre… ».
 function refreshEncyCategoryChoices(){
  const list=get('hgEncyCategorySuggestions');if(!list)return;
  const values=[...new Set(sourceItems().map(x=>x.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'));
  list.innerHTML=values.map(v=>`<option value="${esc(v)}"></option>`).join('')+'<option value="Autre…"></option>';
 }
 const categoryField=get('hgEncyFieldCategory');
 categoryField?.addEventListener('change',()=>{
  if(categoryField.value!=='Autre…')return;
  const v=prompt('Nouvelle catégorie :','')?.trim();categoryField.value=v||'';
 });
 get('hgEncyName')?.addEventListener('change',()=>{
  const c=catalog().find(x=>x.name===get('hgEncyName').value);
  if(c&&categoryField)categoryField.value=c.group||'';
 });
 function options(current){const all=catalog().sort((a,b)=>a.name.localeCompare(b.name,'fr'));const values=all.map(x=>x.name);if(current&&!values.some(x=>clean(x)===clean(current)))values.unshift(current);return values.map(n=>`<option value="${esc(n)}">${esc(n)}${n===current&&!all.some(x=>clean(x.name)===clean(current))?' (à relier)':''}</option>`).join('')}
 function edit(id=null){const partInput=get('hgEncyPart');if(partInput){const label=partInput.closest('label');if(label)label.firstChild.textContent=active==='dairyPasta'?'Origine / type de pâte':active==='baking'?'Type de préparation':'Partie utilisée';partInput.placeholder=active==='dairyPasta'?'Ex. Lait de vache, pâte fraîche, blé dur…':active==='baking'?'Ex. Pâte levée, pâte feuilletée, appareil…':'Ex. Filet, feuille, fruit…';}const seasonInput=get('hgEncySeason');const anatomical=active==='meat'||active==='fish';if(seasonInput){const seasonLabel=seasonInput.closest('label');if(seasonLabel)seasonLabel.firstChild.textContent=anatomical?'Localisation':active==='dairyPasta'?'Variété / fabrication':active==='baking'?'Levée / cuisson':'Saison';seasonInput.placeholder=anatomical?'Ex. Dos, côtes, flancs… (laisser vide pour un animal entier)':active==='dairyPasta'?'Ex. Affinage, fermentation, séchage…':active==='baking'?'Ex. Temps de repos, four, température…':'Ex. Été, toute l’année…';}if(id?.startsWith('recipe:'))return openRecipe(id.slice(7));editing=id;const x=id?(sourceItems().find(v=>v.id===id)||db[active].find(v=>v.id===id)):null;get('hgEncyDialogTitle').textContent=x?'Modifier la fiche':'Nouvelle fiche';get('hgEncyName').value=x?.name||'';get('hgEncyNameSuggestions').innerHTML=options(x?.name||'');
  for(const [k,field] of Object.entries(fields)){const el=get(field);if(!el)continue;if(el.type==='checkbox')el.checked=!!x?.[k];else el.value=x?.[k]||(!x&&k!=='category'?'non renseigné':'')}
  refreshEncyCategoryChoices();const selected=catalog().find(c=>clean(c.name)===clean(get('hgEncyName').value))||(x?.catalogId&&catalog().find(c=>c.id===x.catalogId));if(selected&&categoryField)categoryField.value=selected.group||'';
  updateFreezing();const isLinked=!!(x&&(x.catalogId||x.catalogueId||x.catalogue||x.id.startsWith('catalog:')));get('hgEncyDelete').hidden=!x||!isLinked;get('hgEncyDeletePermanent').hidden=!x;get('hgEncyDialog').showModal();
 }
 const freeze=get('hgEncyFreezable'),raw=get('hgEncyRaw'),cooked=get('hgEncyCooked');
 function updateFreezing(){raw.disabled=cooked.disabled=!freeze.checked;if(!freeze.checked){raw.checked=false;cooked.checked=false}}
 freeze.addEventListener('change',updateFreezing);
 get('hgEncyForm').addEventListener('submit',async e=>{e.preventDefault();const name=get('hgEncyName').value.trim();if(!name)return;const c=catalog(),prior=editing?db[active].find(y=>y.id===editing):null;
  // v3.0.90 : lors d'un renommage, l'identifiant Catalogue d'origine prime sur le nouveau nom.
  // Ne jamais réassocier silencieusement une fiche à un autre article existant.
  const previousCatalogId=prior?.catalogId||prior?.catalogueId||prior?.catalogue?.id||'';
  const byNewName=c.find(x=>clean(x.name)===clean(name));
  const originalCatalog=previousCatalogId?c.find(x=>String(x.id)===String(previousCatalogId)):null;
  if(editing&&previousCatalogId&&byNewName&&String(byNewName.id)!==String(previousCatalogId)){
   alert('Ce nom appartient déjà à un autre article du Catalogue. Le renommage est interrompu.');return;
  }
  const match=originalCatalog||(previousCatalogId?null:byNewName);
  if(editing&&originalCatalog&&clean(name)!==clean(originalCatalog.name)){alert('Cette fiche est liée au Catalogue. Renomme d’abord l’article dans le Catalogue pour conserver une seule désignation et son identifiant.');return;}if(!match&&!editing&&confirm(`Voulez-vous également ajouter « ${name} » au Catalogue ?`)){window.hgEncyCatalogReturn=()=>{get('hgEncyForm').requestSubmit()};window.dispatchEvent(new CustomEvent('hg:open-catalog-create',{detail:{name}}));return;}
  // Ne pas transformer une fiche affichée depuis une source dérivée en nouvelle fiche dupliquée.
  const existingRow=editing?db[active].find(y=>y.id===editing):null;
  const sourcedRow=editing&&!existingRow?sourceItems().find(y=>y.id===editing):null;
  if(editing&&!existingRow&&!sourcedRow){alert('Fiche d’origine introuvable. Aucun nouvel enregistrement créé.');return;}
  const x=existingRow|| (sourcedRow?{...sourcedRow}: {id:'ency-'+Date.now()+'-'+Math.random().toString(36).slice(2,6)});
  // v3.0.88 : une fiche historique déjà dupliquée doit rester modifiable.
  // Refuser uniquement la création d'un nouveau doublon ou le changement vers un nom occupé.
  const oldName=editing?String(x?.name||''):'';
  if((!editing||clean(name)!==clean(oldName))&&db[active].some(y=>y!==x&&clean(y.name)===clean(name)))return alert('Une fiche porte déjà ce nom dans cette encyclopédie.');
  // Ne jamais créer une deuxième fiche liée au même article du Catalogue.
  if(!editing&&match&&db[active].some(y=>String(y.catalogId||y.catalogueId||y.catalogue?.id||'')===String(match.id)))return alert('Cet article possède déjà une fiche dans cette encyclopédie. Ouvrez la fiche existante pour la modifier.');
  x.name=name;x.needsCatalogLink=!match;
  updateFreezing();
  for(const [k,field] of Object.entries(fields)){const el=get(field);if(!el)continue;x[k]=el.type==='checkbox'?el.checked:el.value.trim()}
  if(match){x.category=match.group||'';x.catalogId=match.id;unexclude(active,match.id);}if(x.catalogue){delete x.catalogue;}if(existingRow&&db[active].filter(v=>v.id===x.id).length>1){alert('Identifiant partagé par plusieurs fiches : enregistrement bloqué pour éviter toute modification ambiguë.');return;}
  if(!existingRow){
   if(db[active].some(v=>v.id===x.id)){alert('Identifiant déjà utilisé : enregistrement interrompu.');return;}
   db[active].push(x);
  }
  try{await save()}catch(err){console.error(err);alert('Enregistrement non confirmé : '+err.message);return}get('hgEncyDialog').close();render();detail(x.id)
 });
 async function deleteEncyclopediaItem(id,permanent=false){
  const x=sourceItems().find(v=>v.id===id);if(!x||x.recipe)return;
  const linked=!!(x.catalogId||x.catalogueId||x.catalogue||x.id.startsWith('catalog:'));
  const catalogId=x.catalogId||x.catalogueId||x.catalogue?.id||(x.id.startsWith('catalog:')?x.id.slice(8):'');
  const question=linked&&!permanent?`Dissocier « ${x.name} » de ${labels[active]} ?\nLe produit du Catalogue et les recettes seront conservés.`:`Supprimer la fiche « ${x.name} » de ${labels[active]} ?\nLe Catalogue et les recettes seront conservés.`;
  // Protection v3.0.89 : plusieurs lignes peuvent partager un identifiant historique.
  // Ne jamais supprimer ou exclure un groupe entier à la place d'une seule fiche.
  if(db[active].filter(v=>v.id===x.id).length>1){alert('Suppression bloquée : plusieurs fiches partagent cet identifiant. Une correction contrôlée est nécessaire.');return;}
  if(!confirm(question))return;
  // Transaction logique : en cas d'échec, rétablir les fiches ET les exclusions.
  const previousRows=db[active];const previousExclusions=hgGet(EXCLUDED);
  const nextRows=linked&&!permanent?previousRows:previousRows.filter(v=>v.id!==x.id);
  db[active]=nextRows;
  try{
   if(!linked||permanent)await save();
   if(linked&&catalogId){
    const all=exclusions();all[active]=[...new Set([...(all[active]||[]),catalogId])];
    await hgSet(EXCLUDED,JSON.stringify(all));await hgFlush();
    registerProtectedChange();markDirty();
   }
  }catch(err){
   db[active]=previousRows;
   try{await window.hgEncyclopediaRead.persist(active,previousRows,{read:hgGet,write:hgSet,sharedSnapshot:db});
    if(previousExclusions===null||previousExclusions===undefined)await hgSet(EXCLUDED,'{}');else await hgSet(EXCLUDED,previousExclusions);
    await hgFlush();}catch(rollbackErr){console.error('Restauration après échec',rollbackErr)}
   console.error(err);alert('Suppression ou dissociation non confirmée : '+err.message);return;
  }
  get('hgEncyDialog').close();chosen=null;editing=null;render();back();
 }

 get('hgEncyDelete').onclick=()=>{if(editing)deleteEncyclopediaItem(editing)};
 get('hgEncyDeletePermanent').onclick=()=>{if(editing)deleteEncyclopediaItem(editing,true)};
 get('hgEncyDeleteDetail').onclick=()=>{if(chosen)deleteEncyclopediaItem(chosen)};
 get('hgEncyClose').onclick=get('hgEncyCancel').onclick=()=>get('hgEncyDialog').close();
 get('hgEncyBack').onclick=()=>switchView('library',{top:true});get('hgEncyDetailBack').onclick=()=>{if(window.hgPhotoPendingOrigin){window.hgPhotoPendingOrigin=false;switchView('more')}else back()};
 get('hgEncyAdd').onclick=()=>{if(condimentMode==='preparations'){openEncyclopediaPreparation(active);if(active==='condiments'){ensureSelectValue(document.getElementById('recipeCategory'),'Sauce');document.getElementById('recipeCategory').value='Sauce';}}else edit()};get('hgEncyEdit').onclick=()=>edit(chosen);
 get('hgCondimentProducts').onclick=()=>{condimentMode='products';chosen=null;showMode();render()};
 get('hgCondimentPreparations').onclick=()=>{condimentMode='preparations';chosen=null;showMode();render()};
 get('hgEncySearch').oninput=render;get('hgEncyCategory').onchange=render;get('hgEncyClearFilters').onclick=()=>{get('hgEncySearch').value='';get('hgEncyCategory').value='';render()};
 get('hgEncyPrint').onclick=()=>{const x=item();if(x)printDocument(x.name,`<h1>${esc(x.name)}</h1>`+get('hgEncyDetailContent').innerHTML)};
 // v3.0.38 — mêmes actions dans les six encyclopédies génériques.
 const mergeDialog=get('hgEncyMergeDialog'),mergeKeep=get('hgEncyMergeKeep'),mergeRemove=get('hgEncyMergeRemove');
 const mergeKeepSearch=get('hgEncyMergeKeepSearch'),mergeRemoveSearch=get('hgEncyMergeRemoveSearch'),mergeApply=get('hgEncyMergeApply');
 const mergeName=x=>clean(x.name);
 const mergeEligible=()=>sourceItems().filter(x=>!x.recipe&&!x.sourceRecipeId && db[active].some(y=>y.id===x.id));
 function mergeFill(select,search,other){
  const previous=select.value,q=clean(search.value);
  const rows=mergeEligible().filter(x=>x.id!==other.value&&(!q||mergeName(x).includes(q))).sort((a,b)=>a.name.localeCompare(b.name,'fr',{sensitivity:'base',numeric:true}));
  select.replaceChildren(...rows.map(x=>new Option(x.name,x.id)));
  if(rows.some(x=>x.id===previous))select.value=previous;
 }
 function mergeSync(changed){
  if(changed==='keep')mergeFill(mergeRemove,mergeRemoveSearch,mergeKeep);
  else if(changed==='remove')mergeFill(mergeKeep,mergeKeepSearch,mergeRemove);
  else{mergeFill(mergeKeep,mergeKeepSearch,{value:''});mergeFill(mergeRemove,mergeRemoveSearch,mergeKeep)}
  mergeApply.disabled=!mergeKeep.value||!mergeRemove.value||mergeKeep.value===mergeRemove.value;
 }
 get('hgEncyMerge').onclick=()=>{
  if(condimentMode==='preparations'){alert('La fusion des recettes se fait depuis la rubrique Recettes, pour préserver leurs liens avec le Planning et les autres rubriques.');return}
  mergeKeepSearch.value='';mergeRemoveSearch.value='';mergeKeep.value='';mergeRemove.value='';mergeSync();
  mergeDialog.showModal();
 };
 mergeKeepSearch.oninput=()=>{mergeFill(mergeKeep,mergeKeepSearch,mergeRemove);mergeSync('keep')};
 mergeRemoveSearch.oninput=()=>{mergeFill(mergeRemove,mergeRemoveSearch,mergeKeep);mergeSync('remove')};
 mergeKeep.onchange=()=>mergeSync('keep');mergeRemove.onchange=()=>mergeSync('remove');
 get('hgEncyMergeClose').onclick=get('hgEncyMergeCancel').onclick=()=>mergeDialog.close();
 mergeApply.onclick=async()=>{
  const a=db[active].find(x=>x.id===mergeKeep.value),b=db[active].find(x=>x.id===mergeRemove.value);
  if(!a||!b||a===b)return;
  if(db[active].filter(x=>x.id===a.id||x.id===b.id).length!==2){alert('Fusion bloquée : identifiants dupliqués. Ne pas fusionner ces fiches par ce bouton.');return;}
  if(!confirm(`Remplacer « ${b.name} » par « ${a.name} » ?\nLe Catalogue et les recettes ne seront pas modifiés.`))return;
  try{downloadTextFile(`Herbier_Gourmand_AVANT_fusion_${active}_${Date.now()}.hgbak.json`,JSON.stringify(herbierStorageSnapshot(),null,2))}
  catch(err){alert('Sauvegarde impossible : fusion annulée. '+err.message);return}
  const merged={...a},extra=[];
  const protectedFields=new Set(['id','name','catalogId','catalogueId','catalogue','category','photoId','photo','image','imageUrl','recipe','sourceRecipeId']);
  for(const [key,value] of Object.entries(b)){
   if(protectedFields.has(key)||value===null||value===undefined||value==='')continue;
   if(merged[key]===undefined||merged[key]===null||merged[key]==='')merged[key]=value;
   else if(JSON.stringify(merged[key])!==JSON.stringify(value))extra.push(`${key} (${b.name}) : ${typeof value==='string'?value:JSON.stringify(value)}`);
  }
  if(extra.length)merged.notes=[merged.notes||'',`Informations de « ${b.name} » :\n${extra.join('\n')}`].filter(Boolean).join('\n\n');
  const next=db[active].map(x=>x.id===a.id?merged:x).filter(x=>x.id!==b.id);
  try{await window.hgEncyclopediaRead.persist(active,next,{read:hgGet,write:hgSet,sharedSnapshot:{...db,[active]:next}})}
  catch(err){alert('Fusion non enregistrée : '+err.message);return}
  db[active]=next;registerProtectedChange();markDirty();mergeDialog.close();render();
 };
 get('hgEncyRandom').onclick=()=>{
  const q=clean(get('hgEncySearch').value),category=get('hgEncyCategory').value;
  const rows=sourceItems().filter(x=>(!category||x.category===category)&&(!q||clean(Object.values(x).filter(v=>typeof v==='string').join(' ')).includes(q)));
  if(!rows.length){alert(condimentMode==='preparations'?'Aucune préparation associée à cette encyclopédie. Sélectionnez « Produits » pour découvrir une fiche produit.':'Aucune fiche à découvrir dans cette sélection.');return}
  const x=rows[Math.floor(Math.random()*rows.length)];detail(x.id);
 };
 // v3.0.44 : construire la vue une seule fois par impression (au lieu d'une fois par fiche).
 get('hgEncyPrintList').onclick=()=>{const byId=new Map(sourceItems().map(x=>[String(x.id),x]));const rows=[...get('hgEncyList').querySelectorAll('[data-id]')].map(b=>byId.get(b.dataset.id)).filter(Boolean);if(!rows.length)return alert('Aucune fiche à imprimer.');hgPrintInline(labels[active],`<h1>${esc(labels[active])}</h1><p>${rows.length} fiche(s)</p>`+rows.map(x=>`<div class="day"><h2>${esc(x.name)}</h2><p>${esc(x.category||'')}</p><p>${esc(x.uses||x.description||'')}</p></div>`).join(''))};
 document.querySelectorAll('[data-encyclopedia]').forEach(b=>b.onclick=()=>open(b.dataset.encyclopedia));
 window.hgPhotoEncyRows=kind=>{const a=active,m=condimentMode;try{active=kind;condimentMode='products';return sourceItems()}finally{active=a;condimentMode=m}};
 window.addEventListener('hg:photo-ency-open',e=>{const {kind,id}=e.detail;open(kind);detail(id)});
 window.addEventListener('hg:encyclopedia-edit-target',e=>{const {kind,id}=e.detail||{};if(!labels[kind])return;open(kind);edit(id);window.hgMarkEncyPending?.('hgEncyDialog');});
 window.addEventListener('hg:encyclopedia-linked',e=>{if(labels[e.detail?.kind]){try{const latest=JSON.parse(hgGet(STORE)||'{}');if(Array.isArray(latest[e.detail.kind]))db[e.detail.kind]=latest[e.detail.kind]}catch(err){console.error(err)}}});
 window.addEventListener('hg:recipe-saved',e=>{if(!get('hgEncyclopedia').classList.contains('hidden')){const kind=e.detail?.encyclopediaPreparation;if(kind===active||!kind||active==='condiments'){if(kind===active)condimentMode='preparations';showMode();render();}}});
 window.addEventListener('hg:storage-ready',()=>{init();clearLegacyCondiments();importBoucherieOnce();importPoissonnerieOnce();repairPecorinoDuplicate();});
 // Les associations sont chargées depuis les données persistées, sans injection spécifique.

})();

/* v2.9.8.11.75 — référencement volontaire Catalogue → Encyclopédies.
   Les données du Catalogue ne sont jamais réécrites par cette opération. */
function hgAssociateFromCatalog(article,ask=true,chosenKind=null,openAfter=true){if(!article?.id)return;
 if(ask){
  // Boîte de dialogue interne : libellés explicites « Non » et « Oui ».
  const dialog=document.createElement('dialog');
  dialog.setAttribute('aria-label','Association à une encyclopédie');
  dialog.style.cssText='border:0;border-radius:16px;padding:0;max-width:min(440px,calc(100vw - 32px));width:100%;box-shadow:0 16px 50px #0004;color:#20382a;background:#fffdf7';
  const panel=document.createElement('div');panel.style.cssText='padding:22px;display:flex;flex-direction:column;gap:18px';
  const question=document.createElement('p');question.style.cssText='margin:0;font-size:1.1rem;line-height:1.5';
  question.textContent=`Voulez-vous également intégrer « ${article.name} » dans une encyclopédie ?`;
  const actions=document.createElement('div');actions.style.cssText='display:flex;justify-content:flex-end;gap:10px';
  const no=document.createElement('button');no.type='button';no.textContent='Non';
  const yes=document.createElement('button');yes.type='button';yes.textContent='Oui';yes.className='primary';
  const close=()=>{if(dialog.open)dialog.close();dialog.remove()};
  no.addEventListener('click',close);
  yes.addEventListener('click',()=>{close();hgAssociateFromCatalog(article,false,chosenKind)});
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  actions.append(no,yes);panel.append(question,actions);dialog.append(panel);document.body.append(dialog);
  dialog.showModal();return;
 }
 const choices=[['produce','Végétaux & Dérivés'],['herbs','Herbes & Épices'],['meat','Viandes & Volailles'],['fish','Produits aquatiques'],['condiments','Condiments & Sauces'],['drinks','Boissons & Cocktails'],['dairyPasta','Produits animaux, Laitages & Dérivés'],['baking','Préparations culinaires']];
 const answer=chosenKind===null?prompt('Dans quelle encyclopédie ?\n'+choices.map((c,i)=>`${i+1}. ${c[1]}`).join('\n')+'\n\nIndiquez un numéro (Annuler = plus tard) :'):null;
 if(chosenKind===null&&answer===null)return;
 const choice=chosenKind!==null?choices.find(c=>c[0]===chosenKind):choices[Number(answer)-1];if(!choice){alert('Choix non reconnu : aucune fiche créée.');return;}
 const [kind,label]=choice;
 const normName=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const store=kind==='produce'?'hg-fruits-vegetables-v282':kind==='herbs'?'hg-herbs-spices-v28':'hg-encyclopedias-v1';
 let saved;try{saved=JSON.parse(hgGet(store)||'null')}catch{saved=null}
 const isGeneral=!['produce','herbs'].includes(kind);
 if(isGeneral){if(!saved||typeof saved!=='object'||Array.isArray(saved)){alert('Données de l’encyclopédie indisponibles : aucune modification.');return;}if(!Array.isArray(saved[kind]))saved[kind]=[];}
 else if(!Array.isArray(saved)){alert('Encyclopédie non chargée : aucune modification.');return;}
 const rows=isGeneral?saved[kind]:saved;
 // Une association retirée auparavant peut être rétablie explicitement.
 try{const excluded=JSON.parse(hgGet('hg-encyclopedias-unlinked-v83')||'{}');if(Array.isArray(excluded[kind])){excluded[kind]=excluded[kind].filter(id=>id!==article.id);hgSet('hg-encyclopedias-unlinked-v83',JSON.stringify(excluded));}}catch(e){console.error(e)}
 let item=rows.find(x=>x.catalogId===article.id||x.catalogueId===article.id||x.id==='catalog:'+article.id||x.id==='catalog-'+article.id||x.id==='ency-'+kind+'-'+article.id||normName(x.name)===normName(article.name));
 const existed=!!item;
 if(!item){
  item={id:isGeneral?'catalog:'+article.id:'catalog-'+article.id,name:article.name,catalogId:article.id};
  if(kind==='produce'){item.catalogCategory=article.group||'';for(const field of ['latinName','availability','season','description','benefits','pairings','benefitPairings','preparation','conservation','uses','notes','category'])item[field]='non renseigné';}
  else if(kind==='herbs')item.catalogCategory=article.group||'';
  else item.category=article.group||'';
  rows.push(item);
 }else if(!item.catalogId){item.catalogId=article.id;}
 item[['herbs','produce'].includes(kind)?'catalogCategory':'category']=article.group||'';
 try{hgSet(store,JSON.stringify(saved));if(kind==='produce')produceItems=saved;else if(kind==='herbs')herbs=saved;window.dispatchEvent(new CustomEvent('hg:encyclopedia-linked',{detail:{kind}}));registerProtectedChange();markDirty()}catch(e){console.error(e);alert('Impossible d’enregistrer le lien : vérifiez votre sauvegarde.');return;}
 // Ouvrir directement la fiche, sans troisième confirmation.
 const openEditor=()=>{
  if(kind==='produce'){renderProduceFilters();renderProduce();openProduceEditor(item.id);window.hgMarkEncyPending?.('produceDialog');}
  else if(kind==='herbs'){renderHerbFilters();renderHerbs();openHerbEditor(item.id);window.hgMarkEncyPending?.('herbDialog');}
  else {window.dispatchEvent(new CustomEvent('hg:encyclopedia-edit-target',{detail:{kind,id:item.id}}));}
 };
 if(openAfter){openEditor();return true;}
 return true;
}
/* v85 — associations consultables et modifiables sans toucher au Catalogue. */
const HG_ASSOC_CHOICES=[['produce','Végétaux & Dérivés'],['herbs','Herbes & Épices'],['meat','Viandes & Volailles'],['fish','Produits aquatiques'],['condiments','Condiments & Sauces'],['drinks','Boissons & Cocktails'],['dairyPasta','Produits animaux, Laitages & Dérivés'],['baking','Préparations culinaires']];
function hgAssocRead(key,fallback){try{return JSON.parse(hgGet(key)||'null')||fallback}catch{return fallback}}
function hgCatalogAssociationIndex(){
 const all=hgAssocRead('hg-encyclopedias-v1',{}),ex=hgAssocRead('hg-encyclopedias-unlinked-v83',{}),index=new Map();
 for(const [kind] of HG_ASSOC_CHOICES){
  const rows=kind==='produce'?hgAssocRead('hg-fruits-vegetables-v282',[]):kind==='herbs'?hgAssocRead('hg-herbs-spices-v28',[]):all[kind]||[];
  const ids=new Set();for(const x of Array.isArray(rows)?rows:[]){for(const id of [x.catalogId,x.catalogueId])if(id)ids.add(id);if(typeof x.id==='string'&&/^catalog[:-]/.test(x.id))ids.add(x.id.slice(8));}
  index.set(kind,{ids,excluded:new Set(ex[kind]||[])});
 }return index;
}
function hgCatalogAssociations(article,index=hgCatalogAssociationIndex()){
 const cat=article.group||'',aisle=article.aisle||'';
 return HG_ASSOC_CHOICES.filter(([kind])=>{
  const {ids,excluded}=index.get(kind);
  const implicit=kind==='condiments'&&norm(cat)==='sauces'||kind==='drinks'&&(/^(jus de fruits|boissons|sirops|cocktails|jus)$/i.test(cat.trim())||/boissons|jus/i.test(aisle));
  return (ids.has(article.id)||implicit)&&!excluded.has(article.id);
 }).map(([kind])=>kind);
}
function hgCatalogAssociationLabel(article,index){const kinds=hgCatalogAssociations(article,index);if(!kinds.length)return 'Associer';if(kinds.length>1)return `${kinds.length} encyclopédies`;return HG_ASSOC_CHOICES.find(([k])=>k===kinds[0])[1]}
function hgOpenCatalogAssociations(article){
 if(!article?.id)return;
 // Mémoriser la position et l'article avant l'ouverture du dialogue.
 const originView=activeViewId();
 const originY=window.scrollY;
 const catalogReturnY=window.scrollY;
 const catalogRow=document.querySelectorAll('#ingredientCatalogList [data-catalog-id]');
 const sourceRow=[...catalogRow].find(row=>row.dataset.catalogId===String(article.id));
 const sourceOffset=sourceRow?sourceRow.getBoundingClientRect().top:null;
 const restoreCatalogOrigin=()=>{
  if(originView!=='ingredientCatalog'){
   if(activeViewId()!==originView)switchView(originView);
   requestAnimationFrame(()=>requestAnimationFrame(()=>window.scrollTo(0,originY)));
   return;
  }
  if(activeViewId()!=='ingredientCatalog')switchView('ingredientCatalog');
  const restore=()=>{
   const row=[...document.querySelectorAll('#ingredientCatalogList [data-catalog-id]')].find(el=>el.dataset.catalogId===String(article.id));
   const y=row&&sourceOffset!==null?window.scrollY+row.getBoundingClientRect().top-sourceOffset:catalogReturnY;
   const finalY=Math.max(0,y);
   viewScrollPositions.ingredientCatalog=finalY;
   window.scrollTo(0,finalY);
  };
  // Laisser le temps à la liste de se reconstruire et à la vue de redevenir visible.
  requestAnimationFrame(()=>requestAnimationFrame(restore));
  setTimeout(restore,160);
 };

 let dialog=document.getElementById('hgCatalogAssociationsDialog');
 if(!dialog){dialog=document.createElement('dialog');dialog.id='hgCatalogAssociationsDialog';dialog.style.cssText='border:1px solid #d7d4c9;border-radius:16px;padding:20px;max-width:min(94vw,570px);width:100%;background:#f6f1e6;color:#24372b';document.body.append(dialog)}
 const escText=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const initial=new Set(hgCatalogAssociations(article));
 const chosen=new Set(initial);
 const typeKey='hg-catalog-association-types-v1';
 const savedTypes=hgAssocRead(typeKey,{});
 const articleTypes={...(savedTypes[String(article.id)]||{})};
 const defaultType=kind=>kind==='baking'?'preparation':'produit';
 for(const kind of chosen)if(!articleTypes[kind])articleTypes[kind]=defaultType(kind);
 let noneSelected=!initial.size&&Boolean(article.associationReviewed);
 let target=HG_ASSOC_CHOICES.find(([k])=>chosen.has(k))?.[0]||'produce';
 const labelFor=kind=>HG_ASSOC_CHOICES.find(([k])=>k===kind)?.[1]||kind;
 const chooseType=kind=>{
  const popup=document.createElement('dialog');
  popup.style.cssText='border:1px solid #d7d4c9;border-radius:16px;padding:20px;max-width:min(92vw,430px);width:100%;background:#fffdf7;color:#24372b;box-shadow:0 12px 40px #0004';
  const current=articleTypes[kind]||defaultType(kind);
  popup.innerHTML=`<h3 style="margin:0 0 12px">${escText(labelFor(kind))}</h3><p>Associer cette fiche en tant que :</p><label style="display:flex;align-items:center;gap:12px;margin:12px 0;cursor:pointer"><input style="margin:0;flex:0 0 auto;width:18px;height:18px" type="radio" name="hgAssocType" value="produit" ${current==='produit'?'checked':''}> Produit</label><label style="display:flex;align-items:center;gap:12px;margin:12px 0;cursor:pointer"><input style="margin:0;flex:0 0 auto;width:18px;height:18px" type="radio" name="hgAssocType" value="preparation" ${current==='preparation'?'checked':''}> Préparation</label><div style="display:flex;gap:10px;justify-content:flex-end;margin-top:18px"><button type="button" data-type-cancel>Annuler</button><button type="button" data-type-ok>OK</button></div>`;
  document.body.append(popup);
  const close=()=>{popup.close();popup.remove()};
  popup.querySelector('[data-type-cancel]').onclick=close;
  popup.querySelector('[data-type-ok]').onclick=()=>{articleTypes[kind]=popup.querySelector('input[name="hgAssocType"]:checked').value;chosen.add(kind);noneSelected=false;target=kind;close();draw()};
  popup.addEventListener('cancel',e=>{e.preventDefault();close()});
  popup.showModal();
 };
 const draw=()=>{
  dialog.innerHTML=`<h2 style="margin:0 0 8px;font-size:1.35rem">Associations — ${escText(article.name)}</h2><p style="margin:0 0 12px">Choisis une encyclopédie, puis précise Produit ou Préparation.</p><div class="hg-assoc-options"><label class="hg-assoc-option ${noneSelected?'is-selected':''}"><input type="checkbox" data-assoc-none ${noneSelected?'checked':''}><span class="hg-assoc-name">Aucune</span><span class="hg-assoc-status">${noneSelected?'✓ Sélectionné':'Non sélectionné'}</span></label>${HG_ASSOC_CHOICES.map(([kind,label])=>`<label class="hg-assoc-option ${chosen.has(kind)?'is-selected':''}"><input type="checkbox" data-assoc-kind="${kind}" ${chosen.has(kind)?'checked':''}><span class="hg-assoc-name">${label}</span><span class="hg-assoc-status">${chosen.has(kind)?'✓ '+(articleTypes[kind]==='preparation'?'Préparation':'Produit'):'Non sélectionné'}</span></label>`).join('')}</div><div class="hg-assoc-editor-target"><label for="hgAssocTarget">Fiche à ouvrir après enregistrement</label><select id="hgAssocTarget">${HG_ASSOC_CHOICES.filter(([kind])=>chosen.has(kind)).map(([kind,label])=>`<option value="${kind}" ${target===kind?'selected':''}>${label}</option>`).join('')}</select></div><div class="hg-assoc-actions"><button type="button" data-assoc-save>Enregistrer</button><button type="button" class="primary" data-assoc-edit>Enregistrer et ouvrir la fiche</button><button type="button" data-assoc-cancel>Annuler</button></div>`;
  dialog.querySelector('[data-assoc-none]').onchange=box=>{noneSelected=box.target.checked;if(noneSelected)chosen.clear();draw()};
  dialog.querySelectorAll('[data-assoc-kind]').forEach(box=>box.onchange=()=>{const kind=box.dataset.assocKind;if(box.checked){chooseType(kind)}else{chosen.delete(kind);draw()}});
  dialog.querySelector('#hgAssocTarget').onchange=e=>target=e.target.value;
  dialog.querySelector('[data-assoc-cancel]').onclick=()=>{dialog.close();restoreCatalogOrigin()};
  dialog.querySelector('[data-assoc-save]').onclick=()=>commit(false);
  dialog.querySelector('[data-assoc-edit]').onclick=()=>commit(true);
  dialog.querySelector('[data-assoc-edit]').disabled=!chosen.size;
 };
 const commit=openEditor=>{
  if(!chosen.size&&!noneSelected){alert('Choisis une encyclopédie ou « Aucune ».');return}
  const removed=[...initial].filter(k=>!chosen.has(k));
  const added=[...chosen].filter(k=>!initial.has(k));
  for(const kind of added){if(!hgAssociateFromCatalog(article,false,kind,false)){alert('Association interrompue. Vérifie les données avant de réessayer.');return}}
  for(const kind of removed){if(!hgDissociateCatalog(article,kind))return}
  const nextTypes={...savedTypes,[String(article.id)]:Object.fromEntries([...chosen].map(kind=>[kind,articleTypes[kind]||defaultType(kind)]))};
  hgSet(typeKey,JSON.stringify(nextTypes));
  registerProtectedChange();markDirty();
  window.dispatchEvent(new CustomEvent('hg:catalog-association-reviewed',{detail:{id:article.id}}));
  window.dispatchEvent(new Event('hg:catalog-associations-changed'));
  dialog.close();
  if(openEditor&&chosen.size){
   const kind=chosen.has(target)?target:[...chosen][0];
   const editor=document.getElementById(kind==='produce'?'produceDialog':kind==='herbs'?'herbDialog':'hgEncyDialog');
   if(editor){const back=()=>{editor.removeEventListener('close',back);setTimeout(()=>{window.dispatchEvent(new Event('hg:catalog-associations-changed'));restoreCatalogOrigin()},0)};editor.addEventListener('close',back,{once:true})}
   hgAssociateFromCatalog(article,false,kind,true);
  }else restoreCatalogOrigin();
 };
 draw();dialog.showModal();
}
// v3.0.5 : une fiche dissociée est archivée dans les données, mais non affichée.
function hgEncyVisibleRow(kind,row,ex){
 ex=ex||hgAssocRead('hg-encyclopedias-unlinked-v83',{});
 const raw=String(row.id||'');
 const id=row.catalogId||row.catalogueId||(raw.startsWith('catalog:')?raw.slice(8):raw.startsWith('catalog-')?raw.slice(8):raw.startsWith('ency-'+kind+'-')?raw.slice(('ency-'+kind+'-').length):'');
 return !id||!(ex[kind]||[]).some(v=>String(v)===String(id));
}
// Copier les champs documentaires sans écraser les valeurs déjà renseignées.
function hgSyncCatalogCategories(catalogRows){
 const byId=new Map(catalogRows.map(c=>[String(c.id),c]));
 const ex=hgAssocRead('hg-encyclopedias-unlinked-v83',{});
 for(const [key,kinds] of [['hg-herbs-spices-v28',['herbs']],['hg-fruits-vegetables-v282',['produce']],['hg-encyclopedias-v1',HG_ASSOC_CHOICES.map(x=>x[0]).filter(k=>!['herbs','produce'].includes(k))]]){
  const data=hgAssocRead(key,null);if(!data)continue;const changed=[];
  for(const kind of kinds){const rows=Array.isArray(data)?data:data[kind];if(!Array.isArray(rows))continue;let dirty=false;
   for(const row of rows){if(!hgEncyVisibleRow(kind,row,ex))continue;const id=String(row.catalogId||row.catalogueId||String(row.id||'').replace(/^catalog[:-]/,'').replace(new RegExp('^ency-'+kind+'-'),''));const c=byId.get(id);if(!c)continue;const field=['herbs','produce'].includes(kind)?'catalogCategory':'category';if(row[field]!==String(c.group||'')){row[field]=String(c.group||'');dirty=true;}}
   if(dirty)changed.push(kind);
  }
  if(changed.length){hgSet(key,JSON.stringify(data));if(changed.includes('herbs'))herbs=data;if(changed.includes('produce'))produceItems=data;for(const kind of changed)window.dispatchEvent(new CustomEvent('hg:encyclopedia-linked',{detail:{kind}}));}
 }
}
function hgTransferEncyDetails(article,fromKinds,toKind){
 const key=k=>k==='produce'?'hg-fruits-vegetables-v282':k==='herbs'?'hg-herbs-spices-v28':'hg-encyclopedias-v1';
 const read=k=>hgAssocRead(key(k),k==='produce'||k==='herbs'?[]:{});
 const rows=(data,k)=>k==='produce'||k==='herbs'?data:data[k];
 const matches=(x,k)=>x&&(x.catalogId===article.id||x.catalogueId===article.id||x.id==='catalog:'+article.id||x.id==='catalog-'+article.id||x.id==='ency-'+k+'-'+article.id);
 const missing=v=>v===undefined||v===null||String(v).trim()===''||['non renseigné','-','–','—'].includes(String(v).trim().toLowerCase());
 const destination=read(toKind),destRows=rows(destination,toKind);
 if(!Array.isArray(destRows))throw new Error('Encyclopédie de destination indisponible');
 const targets=destRows.filter(x=>matches(x,toKind));
 if(targets.length!==1)throw new Error('Identifiant ambigu ou fiche de destination absente : '+article.name);
 const target=targets[0],differences=[];
 for(const kind of fromKinds){if(kind===toKind)continue;
  const sourceRows=rows(read(kind),kind);
  if(!Array.isArray(sourceRows))throw new Error('Encyclopédie source indisponible : '+kind);
  const sources=sourceRows.filter(x=>matches(x,kind));
  if(sources.length!==1)throw new Error('Identifiant ambigu ou fiche source absente : '+article.name+' ('+kind+')');
  for(const field of ['image','photo','photoId','filename','imageUrl'])if(missing(target[field])&&!missing(sources[0][field]))target[field]=sources[0][field];
  for(const [field,value] of Object.entries(sources[0])){
   if(['id','catalogId','catalogueId','catalogue','name','category','catalogCategory','image','filename','photo','photoId','notes'].includes(field)||missing(value))continue;
   if(missing(target[field]))target[field]=value;
   else if(JSON.stringify(target[field])!==JSON.stringify(value))differences.push(kind+' / '+field+' : '+(typeof value==='string'?value:JSON.stringify(value)));
  }
  if(!missing(sources[0].notes)){
   if(missing(target.notes))target.notes=sources[0].notes;
   else if(target.notes!==sources[0].notes)differences.push(kind+' / remarques : '+sources[0].notes);
  }
 }
 if(differences.length){
  const appendix='Informations conservées lors de la mutation :\n'+differences.join('\n');
  target.notes=[missing(target.notes)?'':target.notes,appendix].filter(Boolean).join('\n\n');
 }
 hgSet(key(toKind),JSON.stringify(destination));if(toKind==='herbs')herbs=destination;if(toKind==='produce')produceItems=destination;
 window.dispatchEvent(new CustomEvent('hg:encyclopedia-linked',{detail:{kind:toKind}}));
}
// Mutation contrôlée depuis une fiche du Catalogue : sauvegarde, copie, puis dissociation.
function hgMutateCatalogArticle(article,toKind){
 const sources=hgCatalogAssociations(article);
 if(!sources.length)throw new Error('Aucune encyclopédie source pour « '+article.name+' ». Utilise Associer.');
 if(sources.length>1)throw new Error('Plusieurs encyclopédies sources : choisis d’abord une fiche unique pour « '+article.name+' ».');
 if(sources[0]===toKind)return false;
 const keys=['hg-fruits-vegetables-v282','hg-herbs-spices-v28','hg-encyclopedias-v1','hg-encyclopedias-unlinked-v83','hg-catalog-association-types-v85'];
 const before=new Map(keys.map(k=>[k,hgGet(k)]));
 try{
  if(!hgAssociateFromCatalog(article,false,toKind,false))throw new Error('Association de destination impossible');
  hgTransferEncyDetails(article,sources,toKind);
  if(!hgDissociateCatalog(article,sources[0]))throw new Error('Dissociation de la source impossible');
  registerProtectedChange();markDirty();
  window.dispatchEvent(new Event('hg:catalog-associations-changed'));
  return true;
 }catch(err){for(const [k,v] of before)hgSet(k,v===null||v===undefined?(k==='hg-encyclopedias-unlinked-v83'?'{}':'null'):v);window.dispatchEvent(new Event('hg:catalog-associations-changed'));throw err;}
}
function hgDissociateCatalog(article,kind){
 // v3.0.25 : dissociation non destructive. La fiche et son identifiant
 // Catalogue restent intacts dans le stockage, seule sa visibilité change.
 const key=kind==='produce'?'hg-fruits-vegetables-v282':kind==='herbs'?'hg-herbs-spices-v28':'hg-encyclopedias-v1';
 const saved=hgAssocRead(key,kind==='produce'||kind==='herbs'?[]:{});
 const rows=kind==='produce'||kind==='herbs'?saved:saved[kind];
 if(!Array.isArray(rows)){alert('Encyclopédie indisponible : association inchangée.');return false}
 const ex=hgAssocRead('hg-encyclopedias-unlinked-v83',{});
 ex[kind]=[...new Set([...(ex[kind]||[]),article.id])];
 try{
  // Ne jamais réécrire les données documentaires pendant une dissociation.
  hgSet('hg-encyclopedias-unlinked-v83',JSON.stringify(ex));
  registerProtectedChange();markDirty();
  window.dispatchEvent(new CustomEvent('hg:encyclopedia-linked',{detail:{kind}}));
  return true;
 }catch(e){console.error(e);alert('Dissociation impossible : aucune modification confirmée.');return false}
}
window.addEventListener('hg:catalog-created',event=>{if(!window.hgBulkCatalogCreating)hgAssociateFromCatalog(event.detail,true)});
window.addEventListener('hg:catalog-associate',event=>hgOpenCatalogAssociations(event.detail));

/* v2.9.8.11.59 — bouton de retour unique, commun aux six encyclopédies et au Catalogue */
(()=>{const b=document.getElementById('hgLibraryFloatingBack');if(b)b.addEventListener('click',()=>switchView('library',{top:true}));})();

/* v2.9.8.11.82 — protection des saisies des six encyclopédies. */
(()=>{
 const pairs=[['produceDialog','produceForm'],['herbDialog','herbForm'],['hgEncyDialog','hgEncyForm']];
 const initial=new WeakMap(),pending=new WeakSet(),allowClose=new WeakSet();
 const snapshot=form=>Array.from(form.querySelectorAll('input,select,textarea')).map(x=>JSON.stringify([x.id||x.name,x.type==='checkbox'?x.checked:x.value])).join('|');
 const changed=(dialog,form)=>pending.has(dialog)||snapshot(form)!==initial.get(dialog);
 let decisionDialog=null;
 function askUnsaved(){
  return new Promise(resolve=>{
   if(!decisionDialog){
    decisionDialog=document.createElement('dialog');decisionDialog.id='hgUnsavedDecision';
    decisionDialog.setAttribute('aria-labelledby','hgUnsavedTitle');
    decisionDialog.innerHTML=`<div style="padding:22px;max-width:460px;box-sizing:border-box;color:#243b30;font-family:inherit">
     <h2 id="hgUnsavedTitle" style="margin:0 0 12px;font-size:1.4rem">Modifications non enregistrées</h2>
     <p style="margin:0 0 18px;line-height:1.45">Vous n’avez pas encore enregistré votre saisie. Que souhaitez-vous faire ?</p>
     <button type="button" data-choice="continue" style="display:block;width:100%;text-align:left;padding:15px 17px;margin-bottom:10px;border-radius:12px;border:2px solid #315e49;background:#e6f1e9;color:#203b2c;font:inherit;cursor:pointer"><strong style="display:block;font-size:1.08rem">✎ Continuer la saisie</strong><span style="display:block;margin-top:4px;font-size:.89rem">Pour terminer et enregistrer les modifications</span></button>
     <button type="button" data-choice="quit" style="display:block;width:100%;text-align:left;padding:15px 17px;border-radius:12px;border:1px solid #bb7772;background:#fff5f3;color:#83352f;font:inherit;cursor:pointer"><strong style="display:block;font-size:1.08rem">✕ Quitter sans enregistrer</strong><span style="display:block;margin-top:4px;font-size:.89rem">Les modifications de cette fiche seront abandonnées</span></button>
    </div>`;
    decisionDialog.style.cssText='border:0;border-radius:18px;padding:0;max-width:calc(100vw - 32px);width:460px;box-shadow:0 18px 65px #0005;';
    document.body.appendChild(decisionDialog);
   }
   const popup=decisionDialog;
   const finish=value=>{popup.removeEventListener('click',choose);popup.removeEventListener('cancel',cancel);popup.close();resolve(value)};
   const choose=e=>{const button=e.target.closest('button[data-choice]');if(button)finish(button.dataset.choice)};
   const cancel=e=>{e.preventDefault();finish('continue')};
   popup.addEventListener('click',choose);popup.addEventListener('cancel',cancel);
   popup.showModal();
  });
 }
 const checking=new WeakSet();
 async function attempt(dialog,form){
  if(checking.has(dialog))return;
  if(!changed(dialog,form)){allowClose.add(dialog);dialog.close();return;}
  checking.add(dialog);
  try{
   const choice=await askUnsaved();
   if(choice!=='quit')return;
   pending.delete(dialog);allowClose.add(dialog);dialog.close();
  }finally{checking.delete(dialog)}
 }
 window.hgMarkEncyPending=id=>{const d=document.getElementById(id);if(d?.open)pending.add(d)};
 for(const [did,fid] of pairs){
  const d=document.getElementById(did),f=document.getElementById(fid);if(!d||!f)continue;
  new MutationObserver(()=>{if(d.open){initial.set(f,snapshot(f));allowClose.delete(d)}else{pending.delete(d)}}).observe(d,{attributes:true,attributeFilter:['open']});
  d.addEventListener('cancel',e=>{e.preventDefault();attempt(d,f)});
  d.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;
   if(t.type==='submit'||/supprimer/i.test(t.textContent||''))return;
   if(t.id===({produceDialog:'closeProduceDialog',herbDialog:'closeHerbDialog',hgEncyDialog:'hgEncyClose'}[did])||t.id==='hgEncyCancel'){
    e.preventDefault();e.stopImmediatePropagation();attempt(d,f);
   }
  },true);
  f.addEventListener('submit',()=>{pending.delete(d);allowClose.add(d)},true);
 }
})();


// Phase C v2.9.8.12.15 — lecture seule, aucun changement aux fiches.
// Critère unique : champs à sélection (simple ou multiple) vides.
(function(){
 const $p=id=>document.getElementById(id);
 const isEmpty=v=>v==null||typeof v==='string'&&(/^(?:non renseigné)$/i.test(v.trim())||v.trim()===''||v==='__new__'||v==='__other__')||Array.isArray(v)&&v.length===0;
 const specs=[
  ['Catalogue','catalog',()=>shoppingCatalogEntries(),[['Rayon','aisle'],['Catégorie','group']]],
  ['Sans encyclopédie','unassociated',()=>{try{return JSON.parse(hgGet('hg-ingredient-catalog-v1')||'[]')}catch{return []}},[]],
  ['Imports Internet','internet',()=>hgInternetDrafts(),[['Validation','validated']]],
  ['Recettes','recipe',()=>recipes,[['Catégorie','category'],['Type','type'],['Effort','effort'],['Difficulté','difficulty'],['Spécial','special'],['Température','temperature'],['Saison','season'],['Période','period']]],
  ['Producteurs','producer',()=>producers,[['Type','type'],['Région','region'],['Produits proposés','catalogLinks']]],
  ['Sorties','restaurant',()=>restaurants,[['Région','region'],['Lieu','city'],['Pays','country']]],
  ['Herbes & Épices','herb',()=>herbs,[['Catégorie botanique','family'],['Catégorie Catalogue','catalogCategory'],['Saison','season'],['Intensité','intensity'],['Formes','forms']]],
  ['Végétaux & Dérivés','produce',()=>produceItems,[['Catégorie botanique','category'],['Catégorie Catalogue','catalogCategory'],['Saison','season']]]
 ];
 // Champs éditables des encyclopédies : les identifiants, photos, liens Catalogue,
 // métadonnées techniques et indicateurs booléens ne sont pas des champs à renseigner.
 const encyclopediaFields={
  category:'Catégorie',part:'Partie utilisée',season:'Saison / localisation',uses:'Utilisations culinaires',pairings:'À associer avec',preparation:'Modes de préparation',conservation:'Conservation',description:'Description',benefits:'Bienfaits / caractéristiques',benefitPairings:'Associations renforçant les bienfaits',notes:'Remarques',origin:'Origine',latinName:'Nom latin',availability:'Disponibilité',intensity:'Intensité',forms:'Formes',flavor:'Profil gustatif',quantity:'Quantité indicative',substitution:'Substitution',avoid:'Erreur à éviter',whereToBuy:'Où acheter',recipeIdeas:'Idées de recettes',chefTip:'Astuce du chef',family:'Catégorie botanique',catalogCategory:'Catégorie Catalogue'
 };
 const encyclopediaKeys={
  herb:['family','catalogCategory','origin','season','intensity','forms','flavor','uses','benefits','pairings','preparation','quantity','substitution','avoid','conservation','whereToBuy','recipeIdeas','chefTip'],
  produce:['category','catalogCategory','latinName','availability','season','description','benefits','pairings','benefitPairings','preparation','conservation','uses','notes'],
  standard:['part','season','uses','pairings','preparation','conservation','description','benefits','benefitPairings','notes','origin','latinName','availability','intensity','forms','flavor','quantity','substitution','avoid','whereToBuy','recipeIdeas','chefTip']
 };
 // Définir ces rubriques une seule fois : ne jamais enrichir specs dans collect().
 for(const [kind,label] of HG_ASSOC_CHOICES){
  if(kind==='produce'||kind==='herbs')continue;
  specs.push([label,'ency:'+kind,()=>hgAssocRead('hg-encyclopedias-v1',{})[kind]||[],[]]);
 }
 const missingEncyclopedia=(item,kind)=>{
  const keys=encyclopediaKeys[kind]||encyclopediaKeys.standard;
  // Pour les fiches anciennes, ne contrôler que les champs effectivement
  // présents dans leur structure, plus les champs textuels communs.
  return keys.filter(key=>Object.hasOwn(item,key)&&isEmpty(item[key])).map(key=>encyclopediaFields[key]||key);
 };
 let pending=[];
 // Diagnostic en lecture seule. Les imports anciens ont déjà converti les lignes
 // en triplets : une structure originale perdue ne peut pas être reconstituée.
 function ingredientIssues(recipe,maps){
  const issues=[];
  (recipe.ingredients||[]).forEach((row,index)=>{
   const number=index+1;
   if(!Array.isArray(row)||row.length!==3){issues.push(`Structure à corriger — ligne ${number}`);return}
   const [name,quantity,unit]=hgRecoveredIngredient(row,maps.byName);
   const n=String(name??'').trim(),u=String(unit??'').trim();
   // Une précision facultative n'est acceptée que sous forme de parenthèses
   // fermées en toute fin de l'unité (ex. « kg (différentes couleurs) »).
   // Le texte avant la parenthèse reste soumis au contrôle habituel.
   const unitWithoutFinalNote=u.replace(/\s+\([^()]+\)\s*$/u,'').trim();
   // Les intertitres des ingrédients (ex. « Sorbet : / 0 / ») ne sont pas des anomalies.
   // Ne masquer que les intertitres purs, sans quantité ni unité significative.
   if(isIntertitleText(n)&&(quantity==null||String(quantity).trim()===''||Number(quantity)===0)&&!u)return;
   if(!n||typeof quantity==='string'&&quantity.trim()!==''&&!Number.isFinite(Number(quantity))){
    issues.push(`Structure à corriger — ligne ${number} : ${n||'(sans nom)'}`);return;
   }
   // Les quantités 0 et les unités vides sont autorisées (sel, poivre, etc.).
   // Détecter uniquement les inversions manifestes : une unité avec description.
   if(/^(?:g|kg|mg|ml|cl|dl|l|u)\s+\S/i.test(unitWithoutFinalNote)){
    issues.push(`Structure à vérifier — ligne ${number} : ${n} / ${quantity??''} / ${u}`);return;
   }
   const linked=(recipe.ingredientCatalogIds||[])[index];
   if(linked&&maps.byId.has(String(linked)))return;
   const matches=maps.byName.get(norm(n))||[];
   if(matches.length!==1)issues.push(`Association à effectuer — ligne ${number} : ${n}${matches.length>1?' (doublon Catalogue)':''}`);
  });
  return issues;
 }
 function collect(){
  pending=[];
  const maps=recipeCatalogNameMap();
  // Construire une fois les associations pour tout le Catalogue :
  // l'ancienne version relisait et reparsait les encyclopédies pour chaque article.
  const linkedIds=new Set();
  const all=hgAssocRead('hg-encyclopedias-v1',{});
  const excluded=hgAssocRead('hg-encyclopedias-unlinked-v83',{});
  for(const [kind] of HG_ASSOC_CHOICES){
   const rows=kind==='produce'?hgAssocRead('hg-fruits-vegetables-v282',[]):kind==='herbs'?hgAssocRead('hg-herbs-spices-v28',[]):all[kind]||[];
   const denied=new Set(excluded[kind]||[]);
   for(const row of Array.isArray(rows)?rows:[]){
    const raw=String(row.id||'');
    const id=row.catalogId||row.catalogueId||(raw.startsWith('catalog:')?raw.slice(8):raw.startsWith('catalog-')?raw.slice(8):'');
    if(id&&hgEncyVisibleRow(kind,row,excluded))linkedIds.add(String(id));
   }
  }
  const hasAssociation=item=>{
   if(linkedIds.has(String(item.id)))return true;
   const cat=norm(item.group||''),aisle=norm(item.aisle||'');
   const implicitCondiments=cat==='sauces'&&!(excluded.condiments||[]).includes(item.id);
   const implicitDrinks=(/^(jus de fruits|boissons|sirops|cocktails|jus)$/.test(cat)||/boissons|jus/.test(aisle))&&!(excluded.drinks||[]).includes(item.id);
   return implicitCondiments||implicitDrinks;
  };
for(const [module,kind,get,fields] of specs){let rows=[];try{rows=get()||[]}catch(e){console.warn('Suspens',module,e)}for(const item of rows){if(!item||!item.id&&!item.name)continue;const encKind=kind==='herb'?'herbs':kind==='produce'?'produce':kind.startsWith('ency:')?kind.slice(5):null;if(encKind&&!hgEncyVisibleRow(encKind,item,excluded))continue;const missing=kind==='herb'||kind==='produce'||kind.startsWith('ency:')?missingEncyclopedia(item,kind.startsWith('ency:')?'standard':kind):fields.filter(([label,key])=>isEmpty(kind==='recipe'&&key==='type'?hgEffectiveRecipeType(item):item[key])).map(x=>x[0]);if(kind==='recipe')missing.push(...ingredientIssues(item,maps));if(kind==='unassociated'&&!item.associationReviewed&&!hasAssociation(item))missing.push('Association à vérifier');if(missing.length)pending.push({module,kind,id:String(item.id||''),name:String(item.title||item.name||'Sans nom'),missing})}}}
 function render(){collect();const module=$p('pendingModule'),search=$p('pendingSearch'),summary=$p('pendingSummary'),list=$p('pendingList');if(!list)return;const keep=module.value;module.innerHTML='<option value="">Toutes les rubriques</option>'+specs.map(([name])=>`<option value="${esc(name)}">${esc(name)}</option>`).join('');module.value=keep;summary.innerHTML=specs.map(([name])=>{const n=pending.filter(x=>x.module===name).length;return `<button type="button" data-pending-module="${esc(name)}">${esc(name)} : ${n}</button>`}).join('');summary.querySelectorAll('[data-pending-module]').forEach(b=>b.onclick=()=>{module.value=b.dataset.pendingModule;renderList()});renderList()}
 function renderList(){const module=$p('pendingModule').value,q=norm($p('pendingSearch').value),list=$p('pendingList');const rows=pending.filter(x=>(!module||x.module===module)&&(!q||norm(x.name+' '+x.missing.join(' ')).includes(q)));$p('pendingCount').textContent=`${rows.length} fiche${rows.length!==1?'s':''} en suspens${module?' dans '+module:''} · ${pending.length} au total`;list.innerHTML=rows.map((x,i)=>`<div class="pending-row"><div class="pending-info"><strong>${esc(x.name)}</strong><small>${esc(x.module)} · ${esc(x.missing.join(', '))}</small></div><button type="button" data-pending-open="${i}">Ouvrir</button></div>`).join('')||'<div class="pending-empty">Aucune fiche en suspens pour cette recherche.</div>';list.querySelectorAll('[data-pending-open]').forEach(b=>b.onclick=()=>open(rows[Number(b.dataset.pendingOpen)]))}
 function open(x){if(!x)return;try{if(x.kind.startsWith('ency:')){window.dispatchEvent(new CustomEvent('hg:encyclopedia-edit-target',{detail:{kind:x.kind.slice(5),id:x.id}}));return}switch(x.kind){case 'internet':case 'recipe':openRecipe(x.id);break;case 'producer':openProducer(x.id);break;case 'restaurant':openRestaurant(x.id);break;case 'herb':openHerbEditor(x.id);break;case 'produce':openProduceEditor(x.id);break;case 'unassociated':{const entries=JSON.parse(hgGet('hg-ingredient-catalog-v1')||'[]');const article=entries.find(v=>String(v.id)===x.id);if(article)hgOpenCatalogAssociations(article);break}case 'catalog':{switchView('ingredientCatalog');const input=$p('ingredientCatalogSearch');if(input){input.value=x.name;input.dispatchEvent(new Event('input',{bubbles:true}))}break}}}catch(e){console.error(e);alert('Ouverture indisponible pour cette fiche.')}}
 function printPending(){
  // Impression de la sélection courante, sans modifier aucune fiche.
  collect();const module=$p('pendingModule').value,q=norm($p('pendingSearch').value);
  const rows=pending.filter(x=>(!module||x.module===module)&&(!q||norm(x.name+' '+x.missing.join(' ')).includes(q)));
  if(!rows.length){alert('Aucune fiche en suspens à imprimer pour cette sélection.');return}
  const title='Fiches en suspens'+(module?' — '+module:'');
  const body=`<h1>${esc(title)}</h1><p>${rows.length} fiche${rows.length>1?'s':''} · ${esc(new Date().toLocaleDateString('fr-CH'))}</p><table style="width:100%;border-collapse:collapse;font-size:11px"><thead><tr><th style="text-align:left;border-bottom:1px solid #555;padding:5px">Rubrique</th><th style="text-align:left;border-bottom:1px solid #555;padding:5px">Fiche</th><th style="text-align:left;border-bottom:1px solid #555;padding:5px">Champs manquants</th></tr></thead><tbody>${rows.map(x=>`<tr><td style="padding:4px;border-bottom:1px solid #ddd;vertical-align:top">${esc(x.module)}</td><td style="padding:4px;border-bottom:1px solid #ddd;vertical-align:top">${esc(x.name)}</td><td style="padding:4px;border-bottom:1px solid #ddd;vertical-align:top">${esc(x.missing.join(', '))}</td></tr>`).join('')}</tbody></table>`;
  printDocument(title,body);
 }
 $p('pendingUnassociated')?.addEventListener('click',()=>{render();$p('pendingModule').value='Sans encyclopédie';$p('pendingSearch').value='';renderList();$p('pendingList')?.scrollIntoView({block:'start',behavior:'smooth'})});
 window.addEventListener('hg:pending-refresh',render);
 $p('pendingPrint')?.addEventListener('click',printPending);
 $p('pendingRefresh')?.addEventListener('click',render);$p('pendingModule')?.addEventListener('change',renderList);$p('pendingSearch')?.addEventListener('input',renderList);
 document.querySelectorAll('nav button[data-view="more"], [data-go="more"]').forEach(b=>b.addEventListener('click',()=>setTimeout(render,0)));
 // Le tableau est recalculé lors de chaque retour à « Plus… » et sur Actualiser.
 window.hgRenderPending=render;
})();

// Diagnostic à la demande : aucune analyse globale au chargement.
document.getElementById("recipeIngredientCheck")?.addEventListener("click",recipeIngredientDiagnostic);
// v3.0.11 : proposer l'association au Catalogue dès qu'une ligne est saisie.
{const field=document.getElementById('recipeIngredients');if(field){let last='';field.addEventListener('input',()=>{const lines=field.value.split(/\r?\n/);const line=lines[lines.length-1]?.trim()||'';if(line&&line.includes('/')&&line!==last){last=line;recipeIngredientDiagnostic()}})}}


/* v2.9.8.12.26 — Harmonisation groupée, explicitement validée, sans modification des quantités. */
(function(){
 const el=id=>document.getElementById(id),state={groups:[],catalog:[],filter:''};
 const normKey=v=>norm(String(v||'').trim());
 function scan(){
  const groups=new Map();const maps=recipeCatalogNameMap();
  state.catalog=shoppingCatalogEntries().filter(x=>x&&x.id&&x.name).sort((a,b)=>String(a.name).localeCompare(String(b.name),'fr'));
  recipes.forEach(recipe=>(recipe.ingredients||[]).forEach((line,index)=>{
   if(!Array.isArray(line)||line.length!==3)return;
   const [raw,quantity,unit]=line,name=String(raw||'').trim();
   if(!name||name.endsWith(':')||name.includes('/')||typeof quantity==='string'&&quantity.trim()!==''&&!Number.isFinite(Number(quantity)))return;
   if(/^(?:g|kg|mg|ml|cl|dl|l|u)\s+\S/i.test(String(unit||'').trim()))return;
   const linked=(recipe.ingredientCatalogIds||[])[index];
   if(linked&&maps.byId.has(String(linked)))return;
   const matches=maps.byName.get(normKey(name))||[];
   if(matches.length===1)return; // déjà reconnu à l'affichage
   const key=normKey(name);if(!key)return;
   if(!groups.has(key))groups.set(key,{key,name,occurrences:[],ambiguous:matches.length>1});
   groups.get(key).occurrences.push({recipe,index});
  }));
  state.groups=[...groups.values()].sort((a,b)=>b.occurrences.length-a.occurrences.length||a.name.localeCompare(b.name,'fr'));
 }
 function openContext(g,chosen){
  const dialog=el('hgBulkContextDialog'),list=el('hgBulkContextList');if(!dialog||!list)return;
  el('hgBulkContextTitle').textContent=`Recettes contenant « ${g.name} »`;
  el('hgBulkContextInfo').textContent=`${g.occurrences.length} ligne(s) dans ${new Set(g.occurrences.map(o=>String(o.recipe.id))).size} recette(s). Décoche les lignes qui ne correspondent pas au même ingrédient.`;
  list.replaceChildren();const checks=[];
  for(const {recipe,index} of g.occurrences){
   const key=`${String(recipe.id)}:${index}`,line=recipe.ingredients?.[index]||[];
   const row=document.createElement('div');row.className='hg-bulk-context-row';
   const cb=document.createElement('input');cb.type='checkbox';cb.checked=chosen.has(key);cb.setAttribute('aria-label','Sélectionner '+recipe.title);checks.push({cb,key});
   const label=document.createElement('label');const title=document.createElement('strong');title.textContent=recipe.title||'Recette sans titre';
   const detail=document.createElement('small');detail.textContent=line.map(v=>String(v??'')).join(' / ');label.append(title,detail);
   cb.addEventListener('change',()=>{if(cb.checked)chosen.add(key);else chosen.delete(key)});
   label.addEventListener('click',()=>{cb.checked=!cb.checked;cb.dispatchEvent(new Event('change'))});
   const open=document.createElement('button');open.type='button';open.textContent='Ouvrir';
   open.onclick=()=>{dialog.close();showRecipe(recipe.id,'more')};
   row.append(cb,label,open);list.append(row);
  }
  el('hgBulkSelectAll').onclick=()=>{checks.forEach(({cb,key})=>{cb.checked=true;chosen.add(key)})};
  el('hgBulkSelectNone').onclick=()=>{checks.forEach(({cb,key})=>{cb.checked=false;chosen.delete(key)})};
  el('hgBulkContextClose').onclick=()=>dialog.close();
  el('hgBulkContextCancel').onclick=()=>dialog.close();
  el('hgBulkContextUse').onclick=()=>dialog.close();
  dialog.showModal();
 }
 function render(){
  const root=el('hgBulkRows');if(!root)return;
  const q=normKey(el('hgBulkSearch')?.value);const shown=state.groups.filter(g=>!q||normKey(g.name).includes(q));
  el('hgBulkStats').textContent=`${state.groups.length} noms distincts non associés · ${state.groups.reduce((n,g)=>n+g.occurrences.length,0)} occurrences · ${shown.length} noms affichés`;
  const limited=shown.slice(0,60);
  root.replaceChildren();
  for(const g of limited){
   const row=document.createElement('div');row.className='pending-row';row.style.cssText='display:flex;align-items:center;flex-wrap:wrap;gap:8px';
   const label=document.createElement('div');label.style.cssText='flex:1;min-width:180px';
   const title=document.createElement('strong');title.textContent=g.name;
   const meta=document.createElement('small');meta.style.display='block';meta.textContent=`${g.occurrences.length} occurrence(s)${g.ambiguous?' · doublon Catalogue':''}`;
   label.append(title,meta);row.append(label);
   const chosen=new Set(g.occurrences.map(o=>`${String(o.recipe.id)}:${o.index}`));
   const context=document.createElement('button');context.type='button';context.textContent=`Recettes (${new Set(g.occurrences.map(o=>String(o.recipe.id))).size})`;
   context.onclick=()=>openContext(g,chosen);row.append(context);

   const picker=document.createElement('div');picker.className='hg-bulk-picker';
   const input=document.createElement('input');input.type='search';input.placeholder='Taper un nom du Catalogue…';input.setAttribute('aria-label','Rechercher dans le Catalogue pour '+g.name);input.autocomplete='off';
   const suggestions=document.createElement('div');suggestions.className='hg-bulk-suggestions';suggestions.setAttribute('role','listbox');
   let selectedId='';
   function suggest(){
    selectedId='';
    const q=normKey(input.value);suggestions.replaceChildren();
    if(!q){suggestions.hidden=true;return}
    const found=state.catalog.filter(item=>normKey(item.name).includes(q)).slice(0,12);
    for(const item of found){
     const option=document.createElement('button');option.type='button';option.textContent=item.name;option.setAttribute('role','option');
     option.addEventListener('pointerdown',e=>e.preventDefault());
     option.addEventListener('click',()=>{selectedId=String(item.id);input.value=item.name;suggestions.hidden=true;input.focus()});
     suggestions.append(option);
    }
    if(!found.length){const note=document.createElement('div');note.className='muted';note.textContent='Aucun produit correspondant';suggestions.append(note)}
    if(!READONLY){
     const other=document.createElement('button');other.type='button';other.textContent='autre …';other.setAttribute('role','option');
     other.addEventListener('pointerdown',e=>e.preventDefault());
     other.onclick=async()=>{
      if(other.disabled)return;other.disabled=true;suggestions.hidden=true;
      window.hgBulkCatalogCreating=true;
      try{
       const item=await shoppingCatalogCreate(input.value.trim()||g.name);
       if(!item)return;
       state.catalog=shoppingCatalogEntries().filter(x=>x&&x.id&&x.name).sort((a,b)=>String(a.name).localeCompare(String(b.name),'fr'));
       if(!state.catalog.some(x=>String(x.id)===String(item.id)))state.catalog.push(item);
       selectedId=String(item.id);input.value=item.name;suggestions.hidden=true;
      }catch(err){alert('Création du produit impossible : '+err.message)}
      finally{window.hgBulkCatalogCreating=false;other.disabled=false}
     };
     suggestions.append(other);
    }
    suggestions.hidden=false;window.hgPlaceChoices?.(input,suggestions);
   }
   input.addEventListener('input',suggest);
   input.addEventListener('focus',()=>{if(input.value&&!selectedId)suggest()});
   input.addEventListener('blur',()=>setTimeout(()=>{suggestions.hidden=true},180));
   suggestions.hidden=true;picker.append(input,suggestions);row.append(picker);
   const btn=document.createElement('button');btn.type='button';btn.textContent='Appliquer';btn.onclick=()=>{
    if(typeof READONLY!=='undefined'&&READONLY)return alert('Mode lecture seule.');
    const item=state.catalog.find(x=>String(x.id)===selectedId);if(!item)return alert('Tape un nom et sélectionne le produit proposé dans le Catalogue.');
    const targets=g.occurrences.filter(o=>chosen.has(`${String(o.recipe.id)}:${o.index}`));
    const count=targets.length;if(!count)return alert('Sélectionne au moins une ligne de recette.');
    if(!confirm(`Associer « ${g.name} » à « ${item.name} » dans ${count} ligne(s) de recettes ?\n\nLes quantités et unités resteront inchangées. Cette opération modifiera les recettes enregistrées.`))return;
    let changed=0;
    for(const {recipe,index} of targets){
     const line=recipe.ingredients?.[index];if(!Array.isArray(line)||normKey(line[0])!==g.key)continue;
     if(!Array.isArray(recipe.ingredientCatalogIds))recipe.ingredientCatalogIds=[];
     const existing=recipe.ingredientCatalogIds[index];if(existing&&recipeCatalogNameMap().byId.has(String(existing)))continue;
     recipe.ingredients[index]=[item.name,line[1],line[2]];recipe.ingredientCatalogIds[index]=item.id;changed++;
    }
    if(changed){saveRecipes();scan();render();window.hgRenderPending?.();alert(`${changed} ligne(s) harmonisée(s) avec « ${item.name} ». Pense à exporter une sauvegarde.`)}
   };row.append(btn);root.append(row);
  }
  if(shown.length>60){const note=document.createElement('p');note.className='muted';note.textContent='60 premiers noms affichés. Utilise la recherche pour trouver les autres.';root.append(note)}
  if(!shown.length)root.textContent='Aucun ingrédient à associer pour cette recherche.';
 }
 el('hgBulkJump')?.addEventListener('click',()=>{scan();render();el('hgBulkPanel')?.scrollIntoView({behavior:'smooth',block:'start'})});
 el('hgBulkRefresh')?.addEventListener('click',()=>{scan();render()});
 el('hgBulkSearch')?.addEventListener('input',render);
 document.querySelectorAll('nav button[data-view="more"], [data-go="more"]').forEach(b=>b.addEventListener('click',()=>setTimeout(()=>{scan();render()},0)));
 scan();render();
})();


// Positionner les suggestions dans la partie visible, clavier compris.
window.hgPlaceChoices=function(anchor,panel){
 const r=anchor.getBoundingClientRect(),v=window.visualViewport;
 const top=v?.offsetTop||0,left=v?.offsetLeft||0,bottom=top+(v?.height||window.innerHeight),right=left+(v?.width||window.innerWidth);
 const below=Math.max(0,bottom-r.bottom-8),above=Math.max(0,r.top-top-8),up=below<Math.min(180,above);
 const room=up?above:below, height=Math.max(36,Math.min(250,room));
 const width=Math.max(36,Math.min(r.width,right-left-8));
 const y=Math.max(top+4,Math.min(bottom-height-4,up?r.top-height-4:r.bottom+4));
 Object.assign(panel.style,{position:'fixed',left:Math.max(left+4,Math.min(r.left,right-width-4))+'px',right:'auto',width:width+'px',top:y+'px',bottom:'auto',maxHeight:height+'px',boxSizing:'border-box',overflowY:'auto',zIndex:'1200'});
};
function hgRepositionChoices(){document.querySelectorAll('.hg-search-select-options:not([hidden]),.hg-filter-combo.hg-open .hg-filter-options,.hg-bulk-suggestions:not([hidden]),.hg-touch-choice-list.open').forEach(p=>{const a=p.parentElement.querySelector('input');if(a&&a.getClientRects().length)window.hgPlaceChoices(a,p);});}
window.visualViewport?.addEventListener('resize',hgRepositionChoices);window.visualViewport?.addEventListener('scroll',hgRepositionChoices);window.addEventListener('resize',hgRepositionChoices);document.addEventListener('scroll',hgRepositionChoices,true);
/* v2.9.8.12.34 — Recherche clavier dans les listes longues, sans changer leurs valeurs. */
(()=>{
 const normSearch=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const encyclopediaFilterIds=new Set(['herbFamily','herbSeason','herbIntensity','produceCategory','produceSeason','produceAvailability','hgEncyCategory','ingredientCatalogAisle','ingredientCatalogGroup','ingredientCatalogEncyclopedia','producerRegion','producerCity','producerType','producerTag','restaurantRegion','restaurantCity','restaurantCountry','restaurantSpecialty','category','recipeTypeFilter','recipeTemperatureFilter','recipeSeasonFilter','recipePeriodFilter']);
 const skip=sel=>encyclopediaFilterIds.has(sel.id)||sel.multiple||sel.size>1||sel.dataset.hgSearch==='off'||(sel.options.length<=3&&!sel.classList.contains('catalog-edit-aisle')&&!sel.classList.contains('catalog-edit-group'))||[...sel.options].every(o=>/^\d+$/.test(o.value));
 function enhance(sel){
  if(sel.dataset.hgSearch||skip(sel))return;
  sel.dataset.hgSearch='yes';
  const holder=document.createElement('span');holder.className='hg-search-select';
  const input=document.createElement('input');input.type='search';input.className='hg-search-select-input';input.autocomplete='off';input.setAttribute('aria-label',sel.getAttribute('aria-label')||sel.closest('label')?.textContent?.trim()||'Choisir');
  const panel=document.createElement('div');panel.className='hg-search-select-options';panel.hidden=true;
  sel.parentNode.insertBefore(holder,sel);holder.append(input,sel,panel);
  const label=()=>sel.selectedOptions[0]?.textContent||'';
  const sync=()=>{if(document.activeElement!==input)input.value=label()};
  const draw=()=>{
   const q=normSearch(input.value.trim());panel.replaceChildren();
   let choices=[...sel.options].filter(o=>!o.disabled&&(!q||normSearch(o.textContent).includes(q)));
   if(!choices.length){const msg=document.createElement('div');msg.className='hg-search-select-empty';msg.textContent='Aucun résultat';panel.append(msg)}
   choices.slice(0,60).forEach(o=>{const b=document.createElement('button');b.type='button';b.className='hg-search-select-choice';b.textContent=o.textContent;b.addEventListener('mousedown',e=>e.preventDefault());b.onclick=()=>{sel.value=o.value;sel.dispatchEvent(new Event('change',{bubbles:true}));input.value=sel.selectedOptions[0]?.textContent||o.textContent;panel.hidden=true;input.blur()};panel.append(b)});
   panel.hidden=false;window.hgPlaceChoices(input,panel);
  };
  input.addEventListener('focus',()=>{input.select();input.value='';draw()});
  input.addEventListener('input',draw);
  input.addEventListener('keydown',e=>{if(e.key==='Escape'){panel.hidden=true;input.value=label();input.blur()}if(e.key==='Enter'&&!panel.hidden){e.preventDefault();panel.querySelector('button')?.click()}});
  input.addEventListener('blur',()=>setTimeout(()=>{panel.hidden=true;sync()},130));
  sel.addEventListener('change',sync);
  const observer=new MutationObserver(()=>{if(document.activeElement!==input)sync()});observer.observe(sel,{childList:true,subtree:true,attributes:true,attributeFilter:['selected']});
  sync();
 }
 let queued=false;
 function scan(){document.querySelectorAll('select').forEach(enhance)}
 function queue(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;scan()})}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',scan);else scan();
 new MutationObserver(records=>{if(records.some(r=>r.target instanceof HTMLSelectElement||Array.from(r.addedNodes).some(n=>n.nodeType===1&&(n.matches('select')||n.querySelector('select')))))queue()}).observe(document.body,{childList:true,subtree:true});
})();

// v3.0.83 : remplacement immédiat de la mention dans les champs éditables.
for(const dialogId of ['herbDialog','produceDialog','hgEncyDialog']){
 const dialog=document.getElementById(dialogId);if(!dialog)continue;
 dialog.addEventListener('focusin',event=>{
  const field=event.target;
  if((field instanceof HTMLInputElement||field instanceof HTMLTextAreaElement)&&field.type!=='checkbox'&&field.value.trim().toLowerCase()==='non renseigné')field.select();
 });
}

/* v3.1.20 — alternatives maison, liens persistants par identifiant. */
var hgHomeDraft=[],hgHomeSideDraft=[],hgHomeIndex=new Map(),hgHomeNames=new Map();
function hgHomeTitle(title,kind){return kind==='baking'?String(title).replace(/(?:,?\s+fait maison)+$/i,'')+', fait maison':title;}
function hgHomeLinks(){try{return JSON.parse(hgGet('hg-home-alternatives-v1')||'{}')||{}}catch{return {}}}
function hgHomePreparations(){return recipes.filter(r=>r.encyclopediaPreparation==='baking');}
function hgHomeReady(r){return !!(r.ingredients?.some(i=>!isIntertitleText(i[0]))&&r.steps?.length);}
function hgHomeBuildIndex(){const byId=new Map(hgHomePreparations().map(r=>[r.id,r]));hgHomeIndex=new Map();hgHomeNames=recipeCatalogNameMap().byName;for(const [id,ids] of Object.entries(hgHomeLinks()))if(Array.isArray(ids))hgHomeIndex.set(id,ids.map(x=>byId.get(x)).filter(Boolean));}
function hgHomeAlternatives(id,name){const key=String(id||'');const resolved=hgHomeNames.get(norm(name))||[];const alternatives=hgHomeIndex.get(key)|| (resolved.length===1?hgHomeIndex.get(String(resolved[0].id)):null)||[];return alternatives.filter(r=>r.id!==$('#recipeId').value);}
function hgHomeDialog(title){const d=document.createElement('dialog');d.style.cssText='width:min(760px,94vw);max-height:85vh;overflow:auto;padding:16px;box-sizing:border-box';const h=document.createElement('h2');h.textContent=title;d.append(h);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});return d;}
function hgHomeButton(root,text,fn){const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;root.append(b);return b;}
function hgHomeReplace(index,alternatives){const lines=hgRecipeIngredientLines(),line=lines[index],id=recipeIngredientLinks[index]||(hgHomeNames.get(norm(hgSplitRecipeIngredient(line)[0]))||[])[0]?.id||'';const d=hgHomeDialog('Alternatives faites maison');const note=document.createElement('p');note.textContent=line;d.append(note);for(const r of alternatives){const b=hgHomeButton(d,r.title+(hgHomeReady(r)?'':' (à compléter)'),()=>{if(hgHomeSideDraft.includes(r.id))return alert('Cette préparation est déjà associée. Rétablis ou retire son lien avant de la réutiliser.');if(!hgHomeReady(r)&&!confirm('Cette préparation est incomplète. Complète-la avant de transférer la recette vers Planning ou Courses. Continuer ?'))return;if(!confirm('Remplacer cet ingrédient par « '+r.title+' » ? Vérifie le rendement de la préparation.'))return;hgHomeDraft.push({recipeId:r.id,line,catalogId:id,index});hgHomeSideDraft.push(r.id);lines.splice(index,1);recipeIngredientLinks.splice(index,1);hgIngredientSetLines(lines);d.close();});b.style.display='block';b.style.margin='6px 0';}hgHomeButton(d,'Annuler',()=>d.close());d.showModal();}
function hgHomeRestore(id){const x=hgHomeDraft.find(x=>x.recipeId===id);if(!x)return false;const product=shoppingCatalogEntries().find(p=>p.id===x.catalogId);if(x.catalogId&&!product){alert('Le produit original a disparu du Catalogue. Rétablis-le avant de retirer cette préparation.');return false;}const lines=hgRecipeIngredientLines(),i=Math.min(x.index,lines.length);const parts=hgSplitRecipeIngredient(x.line);lines.splice(i,0,product?[product.name,...parts.slice(1)].join(' / '):x.line);recipeIngredientLinks.splice(i,0,x.catalogId);hgHomeDraft=hgHomeDraft.filter(y=>y!==x);hgHomeSideDraft=hgHomeSideDraft.filter(y=>y!==id);hgIngredientSetLines(lines);return true;}
function hgHomeManage(productId='',prepId=''){if(READONLY)return;const products=shoppingCatalogEntries(),preps=hgHomePreparations(),links=hgHomeLinks();const d=hgHomeDialog('Associations « Fait maison »');const search=document.createElement('input');search.type='search';search.placeholder='Rechercher un produit du Catalogue';if(!productId)d.append(search);const list=document.createElement('div');d.append(list);const base=t=>norm(String(t).replace(/,?\s+fait maison$/i,''));function render(){list.replaceChildren();const q=norm(search.value);const found=products.filter(p=>productId?p.id===productId:prepId?(!q||norm(p.name).includes(q)):q?norm(p.name).includes(q):preps.some(r=>base(r.title)===base(p.name))||links[p.id]?.length);for(const p of found.slice(0,100)){const row=document.createElement('div');row.style.cssText='border-bottom:1px solid #ddd;padding:8px 0';const label=document.createElement('strong');label.textContent=p.name;row.append(label);const selected=new Set(links[p.id]||[]);const candidates=preps.filter(r=>selected.has(r.id)||r.id===prepId||base(r.title)===base(p.name));const pick=document.createElement('select');pick.dataset.hgSearch='off';pick.add(new Option('Choisir une préparation…',''));const prepSearch=document.createElement('input');prepSearch.type='search';prepSearch.placeholder='Rechercher une préparation maison';prepSearch.setAttribute('aria-label','Rechercher une préparation maison');row.append(prepSearch);const refill=()=>{const previous=pick.value;pick.replaceChildren(new Option('Choisir une préparation…',''));const matches=preps.filter(r=>norm(r.title).includes(norm(prepSearch.value)));for(const r of matches.sort((a,b)=>a.title.localeCompare(b.title,'fr')))pick.add(new Option(r.title+(hgHomeReady(r)?'':' (à compléter)'),r.id));if(matches.some(r=>r.id===previous))pick.value=previous;else if(matches.length===1)pick.value=matches[0].id;else if(!matches.length)pick.add(new Option('Aucun résultat',''));};prepSearch.oninput=refill;refill();row.append(pick);const show=()=>{chips.replaceChildren();for(const r of preps.filter(r=>selected.has(r.id))){hgHomeButton(chips,r.title+' ×',()=>{selected.delete(r.id);show()});}};const chips=document.createElement('div');row.append(chips);show();hgHomeButton(row,'Ajouter',()=>{if(pick.value){selected.add(pick.value);show()}});for(const r of candidates.filter(r=>!selected.has(r.id)))hgHomeButton(row,'Proposition : '+r.title,()=>{selected.add(r.id);show()});hgHomeButton(row,'Enregistrer',()=>{if(pick.value)selected.add(pick.value);links[p.id]=[...selected];show();hgSet('hg-home-alternatives-v1',JSON.stringify(links));registerProtectedChange();markDirty();hgHomeBuildIndex();alert('Associations enregistrées.');});list.append(row);}if(!found.length)list.textContent='Aucun résultat. Recherche un produit du Catalogue.';}search.oninput=render;hgHomeButton(d,'Fermer',()=>d.close());render();d.showModal();}
document.addEventListener('click',e=>{const b=e.target.closest('[data-home-product]');if(b)hgHomeManage(b.closest('[data-catalog-id]').dataset.catalogId);});
document.getElementById('hgHomeManage')?.addEventListener('click',()=>hgHomeManage());
document.getElementById('hgHomePrepManage')?.addEventListener('click',()=>{const id=$('#recipeId').value;if(!id||!hgHomePreparations().some(r=>r.id===id))return alert('Enregistre d’abord une préparation culinaire.');hgHomeManage('',id);});

// v3.1.29 — audit photo indépendant, sans écriture dans les fiches.
(()=>{
 const el=id=>document.getElementById(id);
 const panel=el('pendingPhotoPanel'),toggle=el('pendingPhotoToggle');if(!panel||!toggle)return;
 let generation=0,missing=[],running=false;
 const groups=['Catalogue',...HG_ASSOC_CHOICES.map(x=>x[1]),'Recettes'];
 const checkImage=src=>new Promise(resolve=>{if(!src)return resolve(false);const img=new Image();let done=false;const finish=v=>{if(done)return;done=true;clearTimeout(timer);img.onload=img.onerror=null;resolve(v)};const timer=setTimeout(()=>finish(null),12000);img.onload=()=>finish(img.naturalWidth>0);img.onerror=()=>finish(false);img.src=src;});
 function draw(){const group=el('pendingPhotoGroup').value,q=norm(el('pendingPhotoSearch').value);const rows=missing.filter(x=>(!group||x.group===group)&&(!q||norm(x.name).includes(q)));el('pendingPhotoSummary').innerHTML=groups.map(g=>`<button type="button" data-group="${esc(g)}">${esc(g)} : ${missing.filter(x=>x.group===g).length}</button>`).join('');el('pendingPhotoSummary').querySelectorAll('button').forEach(b=>b.onclick=()=>{el('pendingPhotoGroup').value=b.dataset.group;draw()});el('pendingPhotoList').innerHTML=rows.map((x,i)=>`<div class="pending-row"><div class="pending-info"><strong>${esc(x.name)}</strong><small>${esc(x.group)}</small></div><button type="button" data-open="${i}">Ouvrir</button></div>`).join('')||'<p class="muted">Aucune photo manquante dans cette sélection.</p>';el('pendingPhotoList').querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{const x=rows[+b.dataset.open];window.hgPhotoPendingOrigin=x.kind.startsWith('ency:');if(x.kind==='catalog')window.hgPhotoCatalogOpen(x.id);else if(x.kind==='recipe')showRecipe(x.id,'more');else if(x.kind==='herb')showHerb(x.id,'more');else if(x.kind==='produce')showProduce(x.id,'more');else window.dispatchEvent(new CustomEvent('hg:photo-ency-open',{detail:{kind:x.kind.slice(5),id:x.id}}));});}
 async function scan(){const token=++generation;running=true;el('pendingPhotoStatus').textContent='Vérification des photos…';const candidates=[],catalog=shoppingCatalogEntries(),ex=hgAssocRead('hg-encyclopedias-unlinked-v83',{});const byId=new Map(catalog.map(c=>[String(c.id),c]));const add=(group,kind,x,src='',pid='')=>candidates.push({group,kind,id:String(x.id),name:String(x.title||x.name),src,pid});
 for(const c of catalog)add('Catalogue','catalog',c,c.image);
 for(const r of recipes)add('Recettes','recipe',r,'',r.photoId);
 for(const [kind,label] of HG_ASSOC_CHOICES){if(kind==='herbs'||kind==='produce'){const k=kind==='herbs'?'herb':'produce';for(const x of (k==='herb'?herbs:produceItems))if(hgEncyVisibleRow(kind,x,ex))add(label,k,x,x.photoHidden?'':window.hgMediaCatalogPhoto?.(k,x.id),x.photoId);}else for(const x of (window.hgPhotoEncyRows?.(kind)||[])){const c=x.catalogue||byId.get(String(x.catalogId||x.catalogueId||''))||catalog.find(c=>norm(c.name)===norm(x.name));add(label,'ency:'+kind,x,x.image||x.photo||c?.image,x.photoId);}}
 const found=[],cache=new Map();let next=0,unknown=0;async function worker(){while(next<candidates.length&&token===generation){const x=candidates[next++];const key=x.pid?'id:'+x.pid:x.src;let promise=cache.get(key);if(!promise){promise=x.pid?window.hgMediaPhotoSource(x.pid).then(checkImage).catch(()=>null):checkImage(x.src);cache.set(key,promise)}const ok=await promise;if(ok===false)found.push(x);else if(ok===null)unknown++;}}
 await Promise.all(Array.from({length:8},worker));if(token!==generation)return;running=false;missing=found.sort((a,b)=>a.name.localeCompare(b.name,'fr'));toggle.textContent='Photo manquante ('+missing.length+')';el('pendingPhotoStatus').textContent=missing.length+' fiche(s) sans photo'+(unknown?' · '+unknown+' vérification(s) indéterminée(s)':'');draw();}
 el('pendingPhotoGroup').innerHTML='<option value="">Toutes les rubriques</option>'+groups.map(g=>`<option>${esc(g)}</option>`).join('');el('pendingPhotoGroup').onchange=draw;el('pendingPhotoSearch').oninput=draw;toggle.onclick=()=>{panel.hidden=!panel.hidden;if(!panel.hidden){scan();panel.scrollIntoView({block:'start'})}};el('pendingPhotoRefresh').onclick=scan;window.hgPhotoPendingRefresh=()=>{window.hgPhotoPendingOrigin=false;if(!panel.hidden)scan()};el('pendingPhotoCatalogBack').onclick=()=>switchView('more');
})();

// v3.1.48 — assaisonnements et harmonisation explicite.
function hgSeasoningMarkup(r){return r.salt||r.pepper?'<li>'+ (r.salt&&r.pepper?'Sel et Poivre':r.salt?'Sel':'Poivre')+'</li>':''}
function hgMigrateSeasoning(){let changed=0;for(const r of recipes){const removed=[];for(let i=0;i<r.ingredients.length;i++){const [n,q,u]=r.ingredients[i];const name=norm(n);if(!['sel','fleur de sel','poivre','poivre noir','sel et poivre'].includes(name))continue;const unit=norm(u);if(!((q==null||q===''||q===0||q==='0'||norm(q)==='selon gout')&&(!unit||['selon gout','au gout'].includes(unit)) || ['pincee','pincees','prise','prises'].includes(unit)))continue;if(['sel','fleur de sel','sel et poivre'].includes(name))r.salt=true;if(['poivre','poivre noir','sel et poivre'].includes(name))r.pepper=true;removed.push(i);changed++;}if(!removed.length)continue;const gone=new Set(removed);r.ingredients=r.ingredients.filter((_,i)=>!gone.has(i));r.ingredientCatalogIds=r.ingredientCatalogIds.filter((_,i)=>!gone.has(i));r.homeReplacements=(r.homeReplacements||[]).filter(x=>!gone.has(x.index));for(const x of r.homeReplacements)if(Number.isInteger(x.index))x.index-=removed.filter(i=>i<x.index).length;}return changed}
function hgHarmonisation(){
 const d=$('#hgHarmDialog'), mode=$('#hgHarmMode'), group=$('#hgHarmGroup'), search=$('#hgHarmSearch'), list=$('#hgHarmRows'), count=$('#hgHarmCount');
 const missingQ=q=>q==null||String(q).trim()===''||Number(q)===0;
 const missingU=u=>!String(u??'').trim();
 const validQ=q=>typeof parseNumber(q)==='number'&&Number.isFinite(parseNumber(q))&&parseNumber(q)>0;
 let rows=[],filtered=[],shown=[],selected=new Set();
 function scan(){rows=[];for(const r of recipes)for(const [i,a] of r.ingredients.entries()){if(!Array.isArray(a)||isIntertitleText(a[0]))continue;rows.push({r,i,a,key:JSON.stringify([r.id,i])});}}
 const tests={all:()=>true,q:x=>missingQ(x.a[1])&&!missingU(x.a[2]),u:x=>!missingQ(x.a[1])&&missingU(x.a[2]),both:x=>missingQ(x.a[1])&&missingU(x.a[2]),invalid:x=>!missingQ(x.a[1])&&!validQ(x.a[1]),remarks:x=>/[()]/.test(String(x.a[2]||'')),unknown:x=>!missingU(x.a[2])&&!/^(g|gr|kg|mg|ml|cl|dl|l|lt|u|pi[eè]ces?|cs|cc|c\. à soupe|c\. à café|pincées?|prises?|bouquets?|brins?|gousses?|feuilles?|bottes?|cubes?|boîtes?|sachets?|selon goût|au goût)$/i.test(String(x.a[2]).trim())};
 let activeGroups=new Set();
 const key=x=>group.value==='unit'?String(x.a[2]||''):String(x.a[0]||'');
 let scrollGroups=0,scrollRows=0;
 function rememberScroll(){scrollGroups=$('#hgHarmValue').scrollTop;scrollRows=list.scrollTop;}
 function render(preserve=true){
  if(preserve)rememberScroll();else{scrollGroups=0;scrollRows=0;}
  const t=norm(search.value);filtered=rows.filter(x=>tests[mode.value](x)&&(!t||norm([x.r.title,...x.a].join(' ')).includes(t)));
  const groups=new Map();for(const x of filtered){const k=key(x);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x);}
  const g=$('#hgHarmValue');g.replaceChildren();
  for(const [k,items] of [...groups].sort((a,b)=>a[0].localeCompare(b[0],'fr'))){const label=document.createElement('label'),cb=document.createElement('input');cb.type='checkbox';cb.checked=activeGroups.has(k);cb.onchange=()=>{if(cb.checked){activeGroups.add(k);for(const x of items)selected.add(x.key);}else{activeGroups.delete(k);for(const x of items)selected.delete(x.key);}render();};label.append(cb,document.createTextNode(' '+(k||'(vide)')+' ('+items.length+')'));g.append(label);}
  shown=filtered.filter(x=>activeGroups.has(key(x)));count.textContent=filtered.length+' occurrences · '+shown.length+' affichées';
  list.innerHTML=shown.map((x,j)=>`<div class="hg-harm-row"><input type="checkbox" data-harm-check="${j}" ${selected.has(x.key)?'checked':''}><div><strong>${esc(x.a[0])}</strong><br><small>${esc(x.r.title)}</small></div><span>${esc(x.a[1]??'')} ${esc(x.a[2]??'')}</span><button type="button" data-harm-open="${j}">Voir</button></div>`).join('');
  list.querySelectorAll('[data-harm-check]').forEach(b=>b.onchange=()=>{const k=shown[+b.dataset.harmCheck].key;b.checked?selected.add(k):selected.delete(k);status()});
  list.querySelectorAll('[data-harm-open]').forEach(b=>b.onclick=()=>{const x=shown[+b.dataset.harmOpen];rememberScroll();const savedG=scrollGroups,savedR=scrollRows;d.close();showRecipe(x.r.id,'more');hgRecipeViewTab('ingredients');$('#backFromRecipe').addEventListener('click',()=>{scan();d.showModal();render(false);$('#hgHarmValue').scrollTop=savedG;list.scrollTop=savedR},{once:true})});status();
  g.scrollTop=scrollGroups;list.scrollTop=scrollRows;
 }
 function status(){$('#hgHarmApply').textContent='Appliquer ('+selected.size+')';$('#hgHarmApply').disabled=!selected.size||READONLY;}
 mode.onchange=group.onchange=search.oninput=()=>{activeGroups.clear();selected.clear();render(false)};
 $('#hgHarmAll').onclick=()=>{for(const x of shown)selected.add(x.key);render()};$('#hgHarmNone').onclick=()=>{selected.clear();render()};
 const cq=$('#hgHarmClearQty'),cu=$('#hgHarmClearUnit'),qi=$('#hgHarmQty'),ui=$('#hgHarmUnit');
 function syncClear(){for(const [c,i] of [[cq,qi],[cu,ui]]){i.disabled=c.checked;i.placeholder=c.checked?'Sera effacée':'Inchangée';}}
 cq.onchange=cu.onchange=syncClear;syncClear();
 $('#hgHarmApply').onclick=()=>{const q=$('#hgHarmQty').value.trim(),u=$('#hgHarmUnit').value.trim();if(!q&&!u&&!cq.checked&&!cu.checked)return alert('Indique une quantité ou une unité, ou coche Effacer.');if(!cq.checked&&q&&!validQ(q))return alert('Quantité non valide.');const targets=shown.filter(x=>selected.has(x.key));if(!targets.length||!confirm('Modifier '+targets.length+' occurrence(s) ?'))return;for(const x of targets){if(cq.checked)x.a[1]='';else if(q)x.a[1]=parseNumber(q);if(cu.checked)x.a[2]='';else if(u)x.a[2]=u;}saveRecipes();renderPlan();invalidateShopping('Ingrédients modifiés : retransfère les repas concernés dans Courses.');selected.clear();activeGroups.clear();$('#hgHarmQty').value='';$('#hgHarmUnit').value='';cq.checked=cu.checked=false;syncClear();scan();render();};scan();d.showModal();render(false);
}
$('#hgHarmOpen').onclick=hgHarmonisation;
