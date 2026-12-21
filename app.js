(function(){
'use strict';
var D=JSON.parse(document.getElementById('data').textContent),I=D.items;
function $(s,r){return (r||document).querySelector(s);}
function $$(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));}
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;}
function eur(c){return (c/100).toFixed(2).replace('.',',')+' €';}
var reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
function store(k,v){try{if(v===undefined)return JSON.parse(localStorage.getItem(k));localStorage.setItem(k,JSON.stringify(v));}catch(e){return null;}}

/* ---------- splash ---------- */
var splash=$('#splash'),seen=false;try{seen=sessionStorage.getItem('jova-seen');}catch(e){}
function openMenu(){if(!splash||splash.classList.contains('gone'))return;splash.classList.add('gone');document.body.classList.remove('locked');try{sessionStorage.setItem('jova-seen','1');}catch(e){}setTimeout(function(){splash.remove();},1000);}
if(seen||reduce){splash.remove();document.body.classList.remove('locked');}else{splash.addEventListener('click',openMenu);setTimeout(openMenu,3600);}

/* ---------- language ---------- */
var LANGS=D.langs,lang=store('jova-lang');if(LANGS.indexOf(lang)<0)lang='de';
function L(k){return D.ui[k][lang]||D.ui[k].de;}
function nm(it){return (it.nl&&it.nl[lang])||it.n;}
var lmenu=$('#lang-menu'),lbtn=$('#lang');
function applyLang(){document.documentElement.lang=lang;$$('[data-de]').forEach(function(e){e.textContent=e.getAttribute('data-'+lang)||e.getAttribute('data-de');});
 $('#lang-cur').textContent=lang.toUpperCase();$$('button',lmenu).forEach(function(b){b.classList.toggle('on',b.getAttribute('data-l')===lang);});renderFavs();}
function langMenu(open){lmenu.hidden=!open;lbtn.setAttribute('aria-expanded',open?'true':'false');}
lbtn.addEventListener('click',function(ev){ev.stopPropagation();langMenu(lmenu.hidden);});
$$('button',lmenu).forEach(function(b){b.addEventListener('click',function(){lang=b.getAttribute('data-l');store('jova-lang',lang);applyLang();langMenu(false);});});
document.addEventListener('click',function(ev){if(!lmenu.hidden&&!ev.target.closest('.lang-wrap'))langMenu(false);});

/* ---------- options: a saved entry is "<dish id>~<group>:<item>.<item>;<group>:..." ---------- */
var O=D.opts||{};
function tr(o){return o[lang]||o.de;}
function baseId(k){return k.split('~')[0];}
function parseKey(k){var m={},p=k.split('~')[1];if(p)p.split(';').forEach(function(x){var a=x.split(':');if(O[a[0]]&&a[1])m[a[0]]=a[1].split('.').map(Number).filter(function(i){return !!O[a[0]].items[i];});});return m;}
function full(id,m){var d={};(I[id].o||[]).forEach(function(g){if(m[g])d[g]=m[g];else if(O[g].def!=null)d[g]=[O[g].def];});return d;}
function keyOf(id,m){var p=[];(I[id].o||[]).forEach(function(g){var v=(m[g]||[]).slice().sort(function(a,b){return a-b;});if(!v.length||(O[g].def!=null&&v.length===1&&v[0]===O[g].def))return;p.push(g+':'+v.join('.'));});return p.length?id+'~'+p.join(';'):id;}
function extra(k){var m=parseKey(k),t=0;Object.keys(m).forEach(function(g){m[g].forEach(function(i){t+=O[g].items[i].p||0;});});return t;}
function priceOf(k){return I[baseId(k)].p+extra(k);}
function optText(k){var m=parseKey(k),out=[];(I[baseId(k)].o||[]).forEach(function(g){(m[g]||[]).forEach(function(i){out.push(tr(O[g].items[i].n));});});return out.join(' · ');}
function keysOf(id){return Object.keys(favs).filter(function(k){return baseId(k)===id;});}
function needs(id){return (I[id].o||[]).some(function(g){return O[g].min>0&&O[g].def==null;});}

/* ---------- favourites ---------- */
var favs=store('jova-favs')||{};Object.keys(favs).forEach(function(k){if(!I[baseId(k)])delete favs[k];});
function count(){var n=0,t=0;Object.keys(favs).forEach(function(k){n+=favs[k];t+=favs[k]*priceOf(k);});return {n:n,t:t};}
function burst(x,y){if(reduce)return;for(var i=0;i<10;i++){var s=el('i','spark'),a=Math.PI*2*i/10,d=26+Math.random()*26;s.style.left=x-4+'px';s.style.top=y-4+'px';if(i%2)s.style.background='#E2B04A';document.body.appendChild(s);
 s.animate([{transform:'translate(0,0) scale(1)',opacity:1},{transform:'translate('+Math.cos(a)*d+'px,'+Math.sin(a)*d+'px) scale(0)',opacity:0}],{duration:520,easing:'cubic-bezier(.2,.8,.2,1)'}).onfinish=(function(n){return function(){n.remove();};})(s);}}
function fx(from){if(from){var r=from.getBoundingClientRect();burst(r.left+r.width/2,r.top+r.height/2);}if(navigator.vibrate)navigator.vibrate(12);}
function toggleFav(id,from){if(I[id].out)return;var ks=keysOf(id);if(ks.length)ks.forEach(function(k){delete favs[k];});
 else{if(needs(id)){openDish(id,null);return;}favs[id]=1;fx(from);}
 store('jova-favs',favs);renderFavs(true);}
function renderFavs(bump){var c=count(),bar=$('#favbar'),has={};bar.hidden=c.n===0;$('#fav-n').textContent=c.n;$('#fav-total').textContent=eur(c.t);
 if(bump&&c.n){bar.classList.remove('bump');void bar.offsetWidth;bar.classList.add('bump');}
 Object.keys(favs).forEach(function(k){has[baseId(k)]=1;});
 $$('.dish').forEach(function(d){$('.heart',d).setAttribute('aria-pressed',has[d.getAttribute('data-id')]?'true':'false');});
 var ul=$('#f-list');ul.textContent='';Object.keys(favs).forEach(function(k){var it=I[baseId(k)],li=el('li'),im=el('img'),b=el('b',null,nm(it)),ot=optText(k);im.src=it.img;im.alt='';if(ot)b.appendChild(el('small',null,ot));
  li.appendChild(im);li.appendChild(b);li.appendChild(el('em',null,eur(priceOf(k)*favs[k])));
  var q=el('span','qty'),m=el('button',null,'−'),p=el('button',null,'+');m.type=p.type='button';m.setAttribute('aria-label',L('less'));p.setAttribute('aria-label',L('more'));
  m.onclick=function(){favs[k]--;if(favs[k]<1)delete favs[k];store('jova-favs',favs);renderFavs();if(!count().n)$('#favs').close();};p.onclick=function(){favs[k]=Math.min(20,favs[k]+1);store('jova-favs',favs);renderFavs();};
  q.appendChild(m);q.appendChild(el('span',null,String(favs[k])));q.appendChild(p);li.appendChild(q);ul.appendChild(li);});
 $('#f-total').textContent=eur(c.t);
 if(cur){var on=!!(curKey&&favs[curKey]);$('#d-fav').classList.toggle('on',on);$('#d-fav').disabled=!!I[cur].out;$('#d-fav-t').textContent=I[cur].out?L('out'):on?L('saved'):L('save');}}
$('#favbar').addEventListener('click',function(){$('#favs').showModal();});
$('#f-clear').addEventListener('click',function(){favs={};store('jova-favs',favs);renderFavs();$('#favs').close();});

/* ---------- dish detail ---------- */
var cur=null,curKey=null,sel={},tilt=$('#d-tilt');
function drawOpts(){var box=$('#d-opts'),it=I[cur],was={};$$('details',box).forEach(function(d){was[d.getAttribute('data-g')]=d.open;});box.textContent='';
 (it.o||[]).forEach(function(g){var G=O[g],v=sel[g]||[],w=el(G.fold?'details':'div','og'),t=el(G.fold?'summary':'p','og-t',tr(G.n)),hint='';
  if(G.fold){w.open=was[g]!=null?was[g]:v.length>0;if(v.length)hint=String(v.length);}
  else if(G.max>1)hint=L('upto').replace('{n}',G.max)+' · '+v.length+'/'+G.max;else if(G.min>0&&G.def==null&&!v.length)hint=L('choose');
  if(hint)t.appendChild(el('small',null,hint));w.setAttribute('data-g',g);w.appendChild(t);var row=el('div','og-i');
  G.items.forEach(function(x,i){var b=el('button','oc',tr(x.n));b.type='button';b.setAttribute('aria-pressed',v.indexOf(i)>-1?'true':'false');if(g.indexOf('gr-')===0)b.appendChild(el('small',null,eur(it.p+(x.p||0))));else if(x.p)b.appendChild(el('small',null,(x.p>0?'+':'−')+eur(Math.abs(x.p))));
   b.addEventListener('click',function(){pick(g,i);});row.appendChild(b);});
  w.appendChild(row);box.appendChild(w);});
 $('#d-price').textContent=eur(it.p+extra(keyOf(cur,sel)));}
function flag(g){var w=$('.og[data-g="'+g+'"]');if(!w)return;w.classList.remove('need');void w.offsetWidth;w.classList.add('need');if(w.scrollIntoView)w.scrollIntoView({block:'nearest'});}
function pick(g,i){var G=O[g],v=(sel[g]||[]).slice(),at=v.indexOf(i);
 if(G.max===1){if(at>-1){if(G.min>0)return;v=[];}else v=[i];}
 else if(at>-1)v.splice(at,1);else{if(v.length>=G.max){flag(g);return;}v.push(i);}
 sel[g]=v;var nk=keyOf(cur,sel);
 if(curKey&&favs[curKey]&&nk!==curKey){var q=favs[curKey];delete favs[curKey];favs[nk]=Math.min(20,(favs[nk]||0)+q);curKey=nk;store('jova-favs',favs);}
 drawOpts();renderFavs();}
function openDish(id,fromImg){var it=I[id],ks=keysOf(id);cur=id;curKey=ks.length?ks[0]:null;sel=full(id,curKey?parseKey(curKey):{});
 $('#d-img').src=it.img;$('#d-cat').textContent=(D.cats[it.cat][lang]||D.cats[it.cat].de)+(it.nr?' · Nr. '+it.nr:'');$('#d-name').textContent=nm(it);$('#d-text').textContent=it.d[lang]||it.d.de;
 var tg=$('#d-tags');tg.textContent='';it.tags.forEach(function(t,i){var s=el('span',null,D.tags[t][lang]||D.tags[t].de),src=$('.chip[data-tag="'+t+'"] svg');if(src)s.insertBefore(src.cloneNode(true),s.firstChild);s.style.animationDelay=(.25+i*.08)+'s';tg.appendChild(s);});
 var al=$('#d-al'),codes=(it.al.match(/\b[A-R]\b/g)||[]);al.hidden=!codes.length;al.textContent=codes.length?L('al')+codes.map(function(c){var a=D.alg[c];return c+(a?' – '+(a[lang]||a.de):'');}).join(', '):'';
 $('#d-opts').textContent='';drawOpts();
 tilt.classList.toggle('still',!!it.dr);tilt.classList.toggle('photo',!!it.photo);$('#d-stage').classList.toggle('warm',!!it.warm);tilt.style.setProperty('--rx','0deg');tilt.style.setProperty('--ry','0deg');
 var dlg=$('#detail');if(!dlg.open)dlg.showModal();$('.d-body',dlg).scrollTop=0;renderFavs();
 if(fromImg&&!reduce&&tilt.animate){var a=fromImg.getBoundingClientRect(),b=tilt.getBoundingClientRect(),s=a.width/b.width,dx=a.left+a.width/2-(b.left+b.width/2),dy=a.top+a.height/2-(b.top+b.height/2);
  tilt.animate([{transform:'translate('+dx+'px,'+dy+'px) scale('+s+') rotate(-40deg)'},{transform:'translate(0,0) scale(1.06) rotate(6deg)',offset:.75},{transform:'none'}],{duration:440,easing:'cubic-bezier(.2,.8,.2,1)'});}}
$('#d-fav').addEventListener('click',function(){if(curKey&&favs[curKey]){delete favs[curKey];curKey=null;}
 else{var miss=(I[cur].o||[]).filter(function(g){return (sel[g]||[]).length<O[g].min;});if(miss.length){flag(miss[0]);return;}curKey=keyOf(cur,sel);favs[curKey]=Math.min(20,(favs[curKey]||0)+1);fx(this);}
 store('jova-favs',favs);renderFavs(true);});
var stage=$('#d-stage');
stage.addEventListener('pointermove',function(ev){var r=stage.getBoundingClientRect(),x=(ev.clientX-r.left)/r.width-.5,y=(ev.clientY-r.top)/r.height-.5;tilt.style.setProperty('--ry',(x*36).toFixed(1)+'deg');tilt.style.setProperty('--rx',(-y*30).toFixed(1)+'deg');});
stage.addEventListener('pointerleave',function(){tilt.style.setProperty('--rx','0deg');tilt.style.setProperty('--ry','0deg');});
window.addEventListener('deviceorientation',function(ev){if(!$('#detail').open||ev.gamma==null)return;tilt.style.setProperty('--ry',Math.max(-22,Math.min(22,ev.gamma*.6)).toFixed(1)+'deg');tilt.style.setProperty('--rx',Math.max(-18,Math.min(18,(ev.beta-45)*-.4)).toFixed(1)+'deg');});
function bind(d){var id=d.getAttribute('data-id');
 d.addEventListener('click',function(ev){if(ev.target.closest('.heart')){toggleFav(id,ev.target.closest('.heart'));return;}openDish(id,$('.dish-img',d));});
 d.addEventListener('keydown',function(ev){if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();openDish(id,$('.dish-img',d));}});}
$$('.dish').forEach(bind);
$$('.feat').forEach(function(f){f.addEventListener('click',function(){openDish(f.getAttribute('data-id'),$('.feat-img',f));});});
$$('[data-close]').forEach(function(b){b.addEventListener('click',function(){b.closest('dialog').close();});});
/* a tap anywhere outside the sheet (also beside the dish picture that sticks out above it) closes it */
$$('dialog').forEach(function(d){d.addEventListener('click',function(ev){if(ev.target===d){d.close();return;}if(!ev.clientX&&!ev.clientY)return;
 var r=d.getBoundingClientRect();if(ev.clientX>=r.left&&ev.clientX<=r.right&&ev.clientY>=r.top&&ev.clientY<=r.bottom)return;
 var t=$('#d-tilt',d);if(t){var b=t.getBoundingClientRect(),dx=ev.clientX-(b.left+b.width/2),dy=ev.clientY-(b.top+b.height/2);if(dx*dx+dy*dy<124*124)return;}d.close();});});
$('#detail').addEventListener('close',function(){if(!this.open){cur=null;curKey=null;}});

/* ---------- reveal, scroll effects, category spy ---------- */
if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){es.forEach(function(en){if(en.isIntersecting){en.target.classList.add('in');io.unobserve(en.target);}});},{threshold:.12});$$('.dish').forEach(function(d){io.observe(d);});
 var bubs=$$('.bub'),bar=$('.cats-in');var spy=new IntersectionObserver(function(es){es.forEach(function(en){if(!en.isIntersecting)return;bubs.forEach(function(b){var on=b.getAttribute('data-cat')===en.target.id;b.classList.toggle('on',on);
  if(on)bar.scrollTo({left:b.offsetLeft-bar.clientWidth/2+b.clientWidth/2,behavior:reduce?'auto':'smooth'});});});},{rootMargin:'-35% 0px -55% 0px'});$$('.sec').forEach(function(s){spy.observe(s);});}
else{$$('.dish').forEach(function(d){d.classList.add('in');});}
var spins=[],ghosts=[],tick=false;
function onScroll(){tick=false;if(reduce)return;var vh=innerHeight;
 spins.forEach(function(s){var r=s.getBoundingClientRect();s.firstElementChild.style.transform='rotate('+((r.top+r.height/2-vh/2)*.09).toFixed(1)+'deg)';});
 ghosts.forEach(function(g){var r=g.parentNode.getBoundingClientRect();g.style.transform='translateX('+(-(vh-r.top)*.16).toFixed(1)+'px)';});}
function track(list,item,on){var i=list.indexOf(item);if(on&&i<0)list.push(item);if(!on&&i>-1)list.splice(i,1);}
if(!reduce){if('IntersectionObserver' in window){var near=new IntersectionObserver(function(es){es.forEach(function(en){var t=en.target;t.classList.toggle('vis',en.isIntersecting);
  if(t.hasAttribute('data-spin'))track(spins,t,en.isIntersecting);else track(ghosts,$('[data-par]',t),en.isIntersecting);});onScroll();},{rootMargin:'160px 0px'});
  $$('[data-spin],.sec').forEach(function(e){near.observe(e);});}
 else{spins=$$('[data-spin]');ghosts=$$('[data-par]');}
 addEventListener('scroll',function(){if(!tick){tick=true;requestAnimationFrame(onScroll);}},{passive:true});onScroll();}

/* ---------- filters ---------- */
var active=[];
function applyFilter(){var any=false;$$('.sec').forEach(function(s){var n=0;$$('.dish',s).forEach(function(d){var t=d.getAttribute('data-tags').split(' '),ok=active.every(function(a){return t.indexOf(a)>-1||(a==='veg'&&t.indexOf('vegan')>-1);});d.classList.toggle('out',!ok);if(ok){n++;d.classList.add('in');}});s.hidden=!n;if(n)any=true;});
 $('#empty').hidden=any;$$('.bub').forEach(function(b){b.hidden=document.getElementById(b.getAttribute('data-cat')).hidden;});}
$$('.chip').forEach(function(c){c.addEventListener('click',function(){var t=c.getAttribute('data-tag'),i=active.indexOf(t);if(i<0)active.push(t);else active.splice(i,1);c.setAttribute('aria-pressed',i<0?'true':'false');applyFilter();});});

/* ---------- search ---------- */
var sbox=$('#search'),q=$('#q');
function results(){var s=q.value.trim().toLowerCase(),ul=$('#s-list');ul.textContent='';Object.keys(I).forEach(function(id,i){var it=I[id];if(s&&(it.nr+' '+it.n+' '+nm(it)+' '+it.d.de+' '+(it.d[lang]||'')).toLowerCase().indexOf(s)<0)return;
 var li=el('li'),im=el('img'),w=el('div');im.src=it.img;im.alt='';w.appendChild(el('b',null,nm(it)));w.appendChild(el('small',null,it.d[lang]||it.d.de));li.appendChild(im);li.appendChild(w);li.appendChild(el('em',null,eur(it.p)));
 li.style.animationDelay=Math.min(i,10)*25+'ms';li.addEventListener('click',function(){sbox.hidden=true;openDish(id,null);});ul.appendChild(li);});
 if(!ul.children.length)ul.appendChild(el('li',null,L('nothing')));}
$('#open-search').addEventListener('click',function(){sbox.hidden=false;q.value='';results();q.focus();});
$('#close-search').addEventListener('click',function(){sbox.hidden=true;});
q.addEventListener('input',results);
document.addEventListener('keydown',function(ev){if(ev.key==='Escape'&&!sbox.hidden)sbox.hidden=true;});

/* ---------- changes made in the panel (overrides.json): prices, texts, marks, sold out, hidden, new dishes, option groups ---------- */
function setTx(e,de,m){e.setAttribute('data-de',de);LANGS.forEach(function(l){if(l==='de')return;if(m&&m[l])e.setAttribute('data-'+l,m[l]);else e.removeAttribute('data-'+l);});}
function szg(it){var o=it.o||[];for(var i=0;i<o.length;i++)if(o[i].indexOf('gr-')===0&&O[o[i]])return O[o[i]];return null;}
function price(d,it){var p=$('.price',d),G=szg(it);if(!p)return;p.textContent='';p.classList.toggle('multi',!!G);
 if(!G){p.textContent=eur(it.p).replace(' ','\u00a0');return;}
 G.items.forEach(function(x){var w=el('span');w.appendChild(el('small',null,x.n.de));w.appendChild(document.createTextNode(eur(it.p+(x.p||0)).replace(' ','\u00a0')));p.appendChild(w);});}
function sizePrices(){Object.keys(I).forEach(function(id){if(szg(I[id])||$('.dish[data-id="'+id+'"] .price.multi')){var d=$('.dish[data-id="'+id+'"]');if(d)price(d,I[id]);}});}
function paint(id){var it=I[id],d=$('.dish[data-id="'+id+'"]');if(!d)return;var body=$('.dish-body',d),p=$('p',body),meta=$('.dish-meta',d),tg=$('.tags',d),nr=$('.nr',d),so=$('.so',d),di=$('.dish-img',d),im=$('img',di);
 if(im.getAttribute('src')!==it.img)im.src=it.img;d.classList.toggle('photo',!!it.photo);
 if(it.photo&&di.hasAttribute('data-spin')){if(near)near.unobserve(di);track(spins,di,false);di.removeAttribute('data-spin');di.classList.remove('vis');im.style.transform='';}
 setTx($('h3',d),it.n,it.nl);
 if(it.d.de){if(!p){p=el('p');body.insertBefore(p,meta);}setTx(p,it.d.de,it.d);}else if(p)p.remove();
 price(d,it);
 d.setAttribute('data-tags',it.tags.join(' '));tg.textContent='';it.tags.forEach(function(t){var src=$('.chip[data-tag="'+t+'"] i');if(!src)return;var i=el('i','tag t-'+t);i.title=D.tags[t].de;i.innerHTML=src.innerHTML;tg.appendChild(i);});
 if(it.nr){if(!nr){nr=el('span','nr');meta.appendChild(nr);}nr.textContent='Nr. '+it.nr;}else if(nr)nr.remove();
 d.classList.toggle('soldout',!!it.out);if(it.out&&!so){so=el('span','so');setTx(so,D.ui.out.de,D.ui.out);meta.appendChild(so);}if(!it.out&&so)so.remove();}
var isLocal=/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
function okImg(x){return typeof x==='string'&&(/^img\/[\w\/.-]+$/.test(x)||(isLocal&&/^data:image\//.test(x)));}
function applyOv(ov){if(!ov||typeof ov!=='object')return;var g=ov.opts||{},its=ov.items||{},cs=ov.cats||{},od=ov.order||{},secs=$$('.sec'),main=secs[0].parentNode,cbar=$('.cats-in');
 Object.keys(g).forEach(function(k){var G=g[k];if(G&&G.n&&Array.isArray(G.items)&&G.items.length){G.min=+G.min||0;G.max=Math.max(1,+G.max||1);G.items.forEach(function(x){x.p=+x.p||0;x.n=x.n||{de:''};});if(!(G.def>=0&&G.def<G.items.length))delete G.def;O[k]=G;}else delete O[k];});
 /* categories: new ones, other names */
 Object.keys(cs).forEach(function(c){var o=cs[c],sec=document.getElementById(c),b=$('.bub[data-cat="'+c+'"]');if(!o||!o.n||!o.n.de)return;
  if(!D.cats[c]){if(!o.new||sec||!/^k[a-z0-9]+$/.test(c))return;
   sec=el('section','sec');sec.id=c;var gh=el('div','sec-ghost'),gs=el('span');gh.setAttribute('aria-hidden','true');gs.setAttribute('data-par','1');gh.appendChild(gs);sec.appendChild(gh);sec.appendChild(el('h2'));sec.appendChild(el('div','dishes'));
   main.insertBefore(sec,secs[secs.length-1].nextSibling);secs.push(sec);
   b=el('a','bub');b.href='#'+c;b.setAttribute('data-cat',c);var bi=el('span','bub-img'),im=el('img');im.src='img/plate.svg';im.alt='';im.width=64;im.height=64;bi.appendChild(im);b.appendChild(bi);b.appendChild(el('span'));cbar.appendChild(b);
   if(bubs)bubs.push(b);if(spy)spy.observe(sec);if(near)near.observe(sec);}
  if(!sec||!b)return;D.cats[c]=o.n;setTx($('h2',sec),o.n.de,o.n);$('.sec-ghost span',sec).textContent=o.n.de.toUpperCase();setTx(b.lastElementChild,o.n.de,o.n);});
 /* dishes */
 Object.keys(its).forEach(function(id){var o=its[id],it=I[id],card=$('.dish[data-id="'+id+'"]');if(!o)return;
  if(!it){if(!o.new||o.off||!D.cats[o.cat])return;var sec=document.getElementById(o.cat),first=sec&&$('.dish',sec),tpl=first||$('.dish');if(!sec||!tpl)return;
   it=I[id]={n:'',nl:{},d:{de:''},p:0,img:first?I[first.getAttribute('data-id')].img:'img/plate.svg',tags:[],cat:o.cat,warm:false,photo:false,al:'',nr:''};
   card=tpl.cloneNode(true);card.setAttribute('data-id',id);card.className='dish in';var di=$('.dish-img',card);di.removeAttribute('data-spin');di.className='dish-img';$('img',di).style.transform='';
   $('.heart',card).setAttribute('aria-pressed','false');$('.dishes',sec).appendChild(card);bind(card);
   var cb=$('.bub[data-cat="'+o.cat+'"] img');if(!first&&cb&&okImg(o.img))cb.src=o.img;}
  if(o.off){delete I[id];if(card)card.remove();return;}
  ['n','nl','d','p','tags','al','nr','o'].forEach(function(f){if(o[f]!==undefined&&o[f]!==null)it[f]=o[f];});
  if(okImg(o.img)){it.img=o.img;it.photo=!!o.photo;}
  it.out=!!o.out;it.p=+it.p||0;it.n=String(it.n||'');it.nl=it.nl||{};it.d=it.d||{};it.d.de=it.d.de||'';it.tags=(it.tags||[]).filter(function(t){return !!D.tags[t];});it.al=String(it.al||'');it.nr=String(it.nr||'');
  paint(id);});
 /* order of categories and of the dishes inside a category */
 if(Array.isArray(ov.catOrder)&&ov.catOrder.length){var all=$$('.sec'),anchor=all[all.length-1].nextSibling,ord=[];
  ov.catOrder.forEach(function(c){var x=document.getElementById(c);if(x&&all.indexOf(x)>-1&&ord.indexOf(x)<0)ord.push(x);});all.forEach(function(x){if(ord.indexOf(x)<0)ord.push(x);});
  ord.forEach(function(x){main.insertBefore(x,anchor);var b=$('.bub[data-cat="'+x.id+'"]');if(b)cbar.appendChild(b);});}
 Object.keys(od).forEach(function(c){var sec=document.getElementById(c),box=sec&&$('.dishes',sec);if(!box||!Array.isArray(od[c]))return;var cards=$$('.dish',box),ord=[];
  od[c].forEach(function(id){var x=cards.filter(function(d){return d.getAttribute('data-id')===id;})[0];if(x&&ord.indexOf(x)<0)ord.push(x);});cards.forEach(function(d){if(ord.indexOf(d)<0)ord.push(d);});
  ord.forEach(function(d){box.appendChild(d);});});
 Object.keys(I).forEach(function(id){if(I[id].o)I[id].o=I[id].o.filter(function(x){return !!O[x];});});
 Object.keys(favs).forEach(function(k){if(!I[baseId(k)])delete favs[k];});
 sizePrices();applyFilter();applyLang();}

sizePrices();applyLang();
(function(){var t=null;try{t=/^(localhost|127\.0\.0\.1)$/.test(location.hostname)&&localStorage.getItem('jova-test:overrides.json');}catch(e){}
 if(t){try{applyOv(JSON.parse(t));}catch(e){}return;}
 if(window.fetch)fetch('overrides.json',{cache:'no-cache'}).then(function(r){return r.ok?r.json():null;}).then(applyOv).catch(function(){});})();
})();
