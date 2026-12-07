/* Import Internet direct, puis Worker Cloudflare en secours. */
const hgInternetWorker="https://herbier-gourmand.serge-zehntner.workers.dev/";
let hgInternetEditing=null;
const hgInternetKey='hg-internet-drafts-v1';
function hgInternetDrafts(){try{return JSON.parse(hgGet(hgInternetKey)||'[]')}catch{return []}}
function hgInternetStore(rows){hgSet(hgInternetKey,JSON.stringify(rows));registerProtectedChange();markDirty();window.dispatchEvent(new Event('hg:pending-refresh'));}
function hgInternetEditorMode(){const active=!!hgInternetEditing;for(const id of ['hgInternetInfo','hgInternetReject','hgInternetSave'])document.getElementById(id).hidden=!active;$('#hgRecipeSubmit').textContent=active?'Valider et enregistrer':'Enregistrer';$('#hgInternetSource').textContent=active?'Source : '+hgInternetEditing.source+' — '+(hgInternetEditing.photoId?'photo récupérée':'photo à compléter'+(hgInternetEditing.photoError?' ('+hgInternetEditing.photoError+')':''))+' · Vérifie toutes les valeurs proposées.':'';}
function hgInternetText(v){const d=new DOMParser().parseFromString(String(v??''),'text/html');return (d.body.textContent||'').replace(/\s+/g,' ').trim()}
function hgInternetFind(v){if(!v||typeof v!=='object')return null;if([v['@type']].flat().some(t=>String(t).split(/[\/#:]/).pop()==='Recipe'))return v;for(const child of Object.values(v)){if(child&&typeof child==='object'){const found=hgInternetFind(child);if(found)return found}}return null}
function hgInternetSteps(v){if(Array.isArray(v))return v.flatMap(hgInternetSteps);if(v&&typeof v==='object'){return v.itemListElement?[...(v.name?[hgInternetText(v.name)+':']:[]),...hgInternetSteps(v.itemListElement)]:hgInternetSteps(v.text||v.name||'')}return String(v||'').split(/\r?\n/).map(hgInternetText).filter(Boolean)}
function hgInternetWorkerError(data,status){return (data?.error||'HTTP '+status)+(data?.host?' — '+data.host:'')+(data?.status&&!String(data.error||'').includes(String(data.status))?' (HTTP '+data.status+')':'');}
async function hgInternetPhoto(url){
 let direct;try{return await window.hgMediaImportInternetPhoto(url)}catch(e){direct=e.message}
 const endpoint=new URL(hgInternetWorker);endpoint.searchParams.set('url',url);endpoint.searchParams.set('mode','image');
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),35000);
 try{const response=await fetch(endpoint.href,{mode:'cors',credentials:'omit',cache:'no-store',signal:ctrl.signal});if(!response.ok){const data=await response.json().catch(()=>null);throw Error(hgInternetWorkerError(data,response.status))}const blob=await response.blob();if(!/^image\/(jpeg|png|webp|gif|avif)$/i.test(blob.type)||blob.size>8000000||!blob.size)throw Error('Photo non compatible');return await window.hgMediaImportInternetFile(blob)}catch(e){throw Error('Accès direct : '+direct+' ; Cloudflare : '+e.message)}finally{clearTimeout(timer)}
}
function hgInternetIngredient(v,maps=recipeCatalogNameMap()){
 const text=String(v??'').trim();
 const fractions={'½':'1/2','¼':'1/4','¾':'3/4','⅓':'1/3','⅔':'2/3','⅛':'1/8','⅜':'3/8','⅝':'5/8','⅞':'7/8'};
 const input=text.replace(/[½¼¾⅓⅔⅛⅜⅝⅞]/g,(c,i)=>((i&&/\d/.test(text[i-1]))?' ':'')+fractions[c]).replace(/⁄/g,'/');
 const m=input.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?)(?=\s|[a-zà-ÿ]|$)\s*(.*)$/i);
 if(!m||!m[2]||/^(?:[-–—]|à\s+\d|\/)/i.test(m[2]))return [text,'?',''];
 const qty=parseNumber(m[1]);if(!Number.isFinite(qty))return [text,'?',''];
 let name=m[2].trim(),unit='pièce';
 const units=[['c.s.',/^(?:c\s*\.\s*s\s*\.?|c\s*\.\s*à\s*\. ?\s*s\.?|cuill(?:ère|er)ées? à soupe|cuillères? à soupe|cs)/i],['c.c.',/^(?:c\s*\.\s*c\s*\.?|c\s*\.\s*à\s*\. ?\s*c\.?|cuillères? à café|cc)/i],['kg',/^(?:kg|kilogrammes?)/i],['mg',/^(?:mg|milligrammes?)/i],['g',/^(?:grammes?|g)/i],['ml',/^(?:ml|millilitres?)/i],['cl',/^(?:cl|centilitres?)/i],['dl',/^(?:dl|décilitres?)/i],['l',/^(?:litres?|l)/i],['gousse',/^gousses?/i],['feuille',/^feuilles?/i],['verre',/^verres?/i],['pincée',/^pincées?/i],['sachet',/^sachets?/i],['botte',/^bottes?/i],['branche',/^branches?/i],['tranche',/^tranches?/i],['pièce',/^(?:pièces?|unités?)/i]];
 for(const [u,re] of units){const hit=name.match(re);if(hit&&/^\s|^d['’]|^$/.test(name.slice(hit[0].length))){unit=u;name=name.slice(hit[0].length).trim();break}}
 name=name.replace(/^(?:de\s+|d['’])/i,'').trim();if(!name)return [text,'?',''];
 // Conserver les précisions dans l'unité, selon le format déjà accepté par le contrôle.
 const note=name.match(/\s+(\([^()]+\))$/);if(note){name=name.slice(0,note.index).trim();unit+=' '+note[1]}
 const matches=maps.byName.get(norm(name))||[];if(matches.length===1)name=matches[0].name;
 return [name,qty,unit];
}
function hgInternetIngredientRows(raw){const maps=recipeCatalogNameMap();const ingredients=raw.map(v=>hgInternetIngredient(v,maps));return {ingredients,rawLines:ingredients.map(r=>r.join(' / ')),ingredientCatalogIds:ingredients.map(r=>{const hits=maps.byName.get(norm(r[0]))||[];return r[1]!=='?'&&hits.length===1?hits[0].id:''})};}
function hgInternetUnique(values){const seen=new Set();return values.filter(v=>{const k=v.toLocaleLowerCase('fr').trim();if(!k||seen.has(k))return false;seen.add(k);return true})}
function hgInternetFallback(doc){
 const roots=[...doc.querySelectorAll('article,main,.wprm-recipe-container,.tasty-recipes,.recipe-card')];
 for(const root of roots){
 const ing=[...root.querySelectorAll('.wprm-recipe-ingredient,.tasty-recipes-ingredients li,.recipe-ingredients li,.ingredients li,[class*="ingredient-list"] li')];
 const steps=[...root.querySelectorAll('.wprm-recipe-instruction-text,.tasty-recipes-instructions li,.recipe-instructions li,.instructions li,.recipe-steps li,.preparation li')];
 const name=root.querySelector('.wprm-recipe-name,.tasty-recipes-title,h1')?.textContent||doc.querySelector('h1')?.textContent;
 if(name&&ing.length&&steps.length)return {name,recipeIngredient:ing.map(x=>x.textContent),recipeInstructions:steps.map(x=>x.textContent)};
 }return null;
}
function hgInternetPhotos(data,doc,url){const candidates=[data.image, ...[...doc.querySelectorAll('meta[property="og:image"],meta[property="og:image:secure_url"],meta[name="twitter:image"],link[rel="image_src"]')].map(e=>e.content||e.getAttribute('href'))].flat(Infinity);return [...new Set(candidates.flatMap(image=>{try{const raw=typeof image==='string'?image:image?.url||image?.contentUrl;if(!raw)return [];const u=new URL(raw,url);return /^https?:$/.test(u.protocol)?[u.href]:[]}catch{return []}}))];}
function hgInternetDuration(v){const m=String(v||'').match(/^PT(?:(\d+)H)?(?:(\d+)M)?/i);return m?(+m[1]||0)*60+(+m[2]||0):0}
// Lecture des données structurées HTML (Microdata et RDFa), sans exécuter les scripts.
function hgInternetStructured(doc){
 for(const script of doc.querySelectorAll('script[type="application/ld+json"]')){try{const found=hgInternetFind(JSON.parse(script.textContent.replace(/^\uFEFF/, '').trim()));if(found)return found}catch{}}
 const roots=doc.querySelectorAll('[itemtype],[typeof]');
 for(const root of roots){if(!String(root.getAttribute('itemtype')||root.getAttribute('typeof')).split(/\s+/).some(t=>t.split(/[\/#:]/).pop()==='Recipe'))continue;
  const values=key=>Array.from(root.querySelectorAll('[itemprop],[property]')).filter(el=>String(el.getAttribute('itemprop')||el.getAttribute('property')).split(/\s+/).some(t=>t.split(/[\/#:]/).pop()===key)).map(el=>el.getAttribute('content')||el.getAttribute('datetime')||el.getAttribute('src')||el.getAttribute('href')||el.innerText||el.textContent||'').filter(Boolean);
  const name=values('name')[0],ingredients=values('recipeIngredient'),steps=values('recipeInstructions');
  if(name&&ingredients.length&&steps.length)return {name,recipeIngredient:ingredients,recipeInstructions:steps,image:values('image'),recipeCategory:values('recipeCategory'),recipeYield:values('recipeYield'),keywords:values('keywords'),totalTime:values('totalTime')[0],prepTime:values('prepTime')[0],cookTime:values('cookTime')[0]};
 }return null;
}
function hgInternetParse(html,url){const doc=new DOMParser().parseFromString(html,'text/html');const data=hgInternetStructured(doc)||hgInternetFallback(doc);if(!data)throw Error('Aucune recette exploitable trouvée (JSON-LD, Microdata, RDFa ou structure HTML reconnue). Vérifie que l’adresse ouvre une recette individuelle.');const title=hgInternetText(data.name);if(!title)throw Error('Titre de recette absent.');const raw=[data.recipeIngredient||[]].flat().map(hgInternetText).filter(Boolean);if(!raw.length||!hgInternetSteps(data.recipeInstructions).length)throw Error('Recette structurée incomplète : ingrédients ou préparation absents.');const parsed=hgInternetIngredientRows(raw);const photoUrls=hgInternetPhotos(data,doc,url),photoUrl=photoUrls[0]||'';const category=hgInternetText([data.recipeCategory||'Importée'].flat()[0])||'Importée';const servings=Number(String([data.recipeYield||''].flat()[0]).match(/\d+/)?.[0])||4;return {...normalizeRecipe({id:'internet-'+crypto.randomUUID(),title,category,servings,time:hgInternetDuration(data.totalTime)||hgInternetDuration(data.prepTime)+hgInternetDuration(data.cookTime),ingredients:parsed.ingredients,ingredientCatalogIds:parsed.ingredientCatalogIds,steps:hgInternetSteps(data.recipeInstructions),source:url,tags:hgInternetUnique([data.keywords||[]].flat().flatMap(x=>String(x).split(',')).map(hgInternetText))}),photoUrl,photoUrls,originalIngredients:raw,rawLines:parsed.rawLines};}
async function hgInternetRequest(url,worker=false){const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),worker?35000:12000);try{const response=await fetch(url,{mode:'cors',credentials:'omit',cache:'no-store',signal:ctrl.signal});if(worker){const data=await response.json();if(!response.ok||!data.ok||typeof data.html!=='string')throw Error(hgInternetWorkerError(data,response.status));return {html:data.html,url:data.url};}if(!response.ok)throw Error('HTTP '+response.status);return {html:await response.text(),url:response.url||url}}finally{clearTimeout(timer)}}
async function hgInternetFetch(url,button){
 let directError;
 try{const page=await hgInternetRequest(url);return hgInternetParse(page.html,page.url||url)}catch(e){directError=e}
 button.textContent='Cloudflare…';
 try{const endpoint=new URL(hgInternetWorker);endpoint.searchParams.set('url',url);const page=await hgInternetRequest(endpoint.href,true);return hgInternetParse(page.html,page.url||url)}catch(e){throw Error('Accès direct : '+directError.message+'\nCloudflare : '+e.message)}
}
$('#hgInternetImport').onclick=async()=>{if(READONLY)return;const input=prompt('Adresse Internet de la recette :');if(!input)return;let url;try{url=new URL(input.trim());if(!/^https?:$/.test(url.protocol))throw Error()}catch{alert('Adresse Internet invalide.');return}const button=$('#hgInternetImport');button.disabled=true;button.textContent='Analyse…';try{const draft=await hgInternetFetch(url.href,button);draft.source=url.href;if([...recipes,...hgInternetDrafts()].some(r=>norm(r.title)===norm(draft.title)||r.source===draft.source)){if(!confirm('Une recette similaire existe déjà. Importer quand même provisoirement ?'))return}const photoErrors=[];for(const photo of (draft.photoUrls||[]).slice(0,5)){try{draft.photoId=await hgInternetPhoto(photo);if(draft.photoId)break}catch(e){photoErrors.push(new URL(photo).hostname+' : '+e.message)}}draft.photoError=draft.photoId?'':(photoErrors.join(' | ')||'Aucune adresse de photo trouvée');hgInternetStore([...hgInternetDrafts(),draft]);alert('Recette importée provisoirement : '+draft.title+'\nÀ vérifier dans Plus… → Fiches en suspens → Imports Internet.'+(draft.photoId?'':'\nPhoto non récupérée.'));}catch(e){alert('Import Internet : '+e.message)}finally{button.disabled=false;button.textContent='Import Internet'}};
$('#hgInternetSave').onclick=()=>{if(!hgInternetEditing)return;const old=hgInternetEditing;const draft={...old,...formRecipe(),id:old.id,rawLines:hgRecipeIngredientLines(),ingredientCatalogIds:recipeIngredientLinks.slice()};hgInternetStore(hgInternetDrafts().map(x=>x.id===old.id?draft:x));hgCloseRecipeEditor()};
$('#hgInternetReject').onclick=()=>{if(!hgInternetEditing||!confirm('Rejeter définitivement cette importation provisoire ?'))return;const old=hgInternetEditing;hgInternetStore(hgInternetDrafts().filter(x=>x.id!==old.id));hgCloseRecipeEditor();if(old.photoId)window.hgMediaDeletePhoto?.(old.photoId)};
$('#hgInternetPhoto').onchange=async e=>{const draft=hgInternetEditing,file=e.target.files[0];e.target.value='';if(!draft||!file)return;try{const id=await window.hgMediaImportInternetFile(file);const current=hgInternetDrafts().find(x=>x.id===draft.id);if(!current){await window.hgMediaDeletePhoto(id);return}const old=current.photoId;current.photoId=id;hgInternetStore(hgInternetDrafts().map(x=>x.id===current.id?current:x));if(hgInternetEditing?.id===current.id){hgInternetEditing.photoId=id;$('#hgRecipeEditPhoto').innerHTML=`<img data-photo-id="${esc(id)}" alt="Photo provisoire">`;window.hgMediaHydrate($('#hgRecipeEditPhoto'));hgInternetEditorMode()}if(old)await window.hgMediaDeletePhoto(old)}catch(e){alert('Photo impossible : '+e.message)}};
