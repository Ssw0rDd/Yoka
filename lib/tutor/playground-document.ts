// Documento completo do playground: CSP, base visual e kit window.Yoka em volta do HTML do modelo.
// CSP do quadro: nenhum pedido de rede; só script e estilo inline e imagem data:/blob:.
const POLITICA = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src 'none'; frame-src 'none'; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'">`;

// Base visual do playground: preto e branco, legível, com um acento só para o que muda.
// Vem antes do HTML do modelo, então o exemplo ainda pode ajustar layout e o próprio acento.
// --roxo, --rosa, --verde, --amarelo e --azul ficam como apelidos para exemplos antigos.
const BASE = `<meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{color-scheme:dark;--fundo:#0a0a0a;--texto:#fafafa;--suave:#a3a3a3;--cinza:#525252;--linha:#262626;--campo:#141414;--acento:#ec4899;--acento-2:#7c3aed;--roxo:var(--acento-2);--rosa:var(--acento);--verde:var(--suave);--amarelo:var(--suave);--azul:var(--suave)}html,body{margin:0;background:var(--fundo);color:var(--texto);font:15px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}body{padding:16px}h1,h2,h3{margin:0 0 8px;line-height:1.25}h1{font-size:20px}h2{font-size:17px}h3{font-size:15px}p{margin:0 0 10px}[aria-live]{color:var(--texto)}label{display:block;margin:12px 0 6px;color:var(--suave);font-size:14px}label b,label output,label strong,output{color:var(--texto);font-variant-numeric:tabular-nums}input[type=range]{width:100%;accent-color:var(--acento);height:28px;cursor:pointer}input[type=number],input[type=text],select{background:var(--campo);color:var(--texto);border:1px solid var(--cinza);border-radius:8px;padding:8px 10px;font:inherit}button{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:36px;background:var(--texto);color:var(--fundo);border:1px solid var(--texto);border-radius:999px;padding:8px 16px;font:600 14px/1.1 system-ui,sans-serif;letter-spacing:.01em;cursor:pointer;transition:transform .15s,background-color .15s,border-color .15s,color .15s}button:hover{background:#d4d4d4;transform:translateY(-1px)}button:active{transform:translateY(0) scale(.97)}button.secundario,button[aria-pressed=false]{background:transparent;color:var(--texto);border-color:var(--cinza)}button.secundario:hover,button[aria-pressed=false]:hover{background:var(--campo);border-color:var(--suave)}button[aria-pressed=true]{background:transparent;color:var(--texto);border-color:var(--acento)}button:disabled{opacity:.45;cursor:default}:focus-visible{outline:2px solid var(--texto);outline-offset:2px}svg,canvas{display:block;max-width:100%;height:auto}canvas{width:100%}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid var(--linha);padding:6px 8px;text-align:left}@media (prefers-reduced-motion:reduce){*{animation-duration:1ms!important;transition-duration:1ms!important}}</style>`;

// Depois do HTML do modelo: sem degradê, sem sombra e com o fundo preto, mesmo se o exemplo pedir.
const TRAVA = `<style>*,*::before,*::after{background-image:none!important;box-shadow:none!important;text-shadow:none!important}html,body{background:var(--fundo)!important}</style>`;

// Sem rolagem dentro do quadro: mede a altura do conteúdo e avisa a página
// por postMessage ({ yoka: "altura" }), para o iframe crescer junto.
const MEDIDA = `<style>*,*::before,*::after{box-sizing:border-box}html,body{width:100%;max-width:100%;height:auto!important;min-height:0!important;overflow-x:hidden!important;overflow-y:hidden!important}</style><script>(function(){function medir(){var r=document.body||document.documentElement;var h=Math.ceil(Math.max(r.scrollHeight,r.offsetHeight));parent.postMessage({yoka:"altura",h:h},"*");}addEventListener("load",medir);addEventListener("resize",medir);if(window.ResizeObserver){var o=new ResizeObserver(medir);o.observe(document.documentElement);if(document.body)o.observe(document.body);}setTimeout(medir,40);})();</script>`;

// Kit do playground (window.Yoka): o andaime que todo exemplo precisa, pronto e igual
// em todos. Plano quadriculado com eixos numerados, controle com nome/valor/faixa,
// frase viva e botão. Só createElement/createElementNS e textContent, nada de innerHTML.
// Roda dentro do quadro isolado, sob a mesma CSP, antes do HTML do modelo; não conta
// no TETO_PLAYGROUND. Cada linha termina em ";" ou "{"/"}" seguro: as quebras somem.
const KIT_CSS = `<style>.yoka-plano{width:100%;max-width:560px;margin:8px 0;touch-action:manipulation}.yoka-controle{margin:2px 0 12px}.yoka-controle label{margin:8px 0 4px}.yoka-controle output{display:inline-block;min-width:2.6em;margin-left:2px;padding:1px 9px;border:1px solid var(--cinza);border-radius:999px;background:var(--campo);text-align:center;transition:transform .16s ease-out,border-color .16s}.yoka-controle output.yoka-pulo{transform:scale(1.12);border-color:var(--acento)}.yoka-trilho{position:relative;height:28px}.yoka-trilho::before{content:"";position:absolute;left:0;right:0;top:50%;height:6px;margin-top:-3px;border-radius:3px;background:var(--linha)}.yoka-cheio{position:absolute;left:0;top:50%;height:6px;margin-top:-3px;border-radius:3px;background:var(--acento);pointer-events:none;transition:width .12s ease-out}.yoka-trilho input[type=range]{position:relative;-webkit-appearance:none;appearance:none;display:block;width:100%;height:28px;margin:0;background:transparent;cursor:pointer}.yoka-trilho input[type=range]:focus-visible{outline:none}.yoka-trilho input[type=range]::-webkit-slider-runnable-track{height:6px;background:transparent;border:0}.yoka-trilho input[type=range]::-moz-range-track{height:6px;background:transparent;border:0}.yoka-trilho input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;margin-top:-6px;border-radius:50%;background:var(--texto);border:3px solid var(--acento);transition:transform .15s}.yoka-trilho input[type=range]::-moz-range-thumb{width:12px;height:12px;border-radius:50%;background:var(--texto);border:3px solid var(--acento);transition:transform .15s}.yoka-trilho input[type=range]:active::-webkit-slider-thumb{transform:scale(1.18)}.yoka-trilho input[type=range]:active::-moz-range-thumb{transform:scale(1.18)}.yoka-trilho input[type=range]:focus-visible::-webkit-slider-thumb{outline:2px solid var(--texto);outline-offset:3px}.yoka-trilho input[type=range]:focus-visible::-moz-range-thumb{outline:2px solid var(--texto);outline-offset:3px}.yoka-faixa{display:flex;justify-content:space-between;margin-top:2px;color:var(--suave);font-size:12px;font-variant-numeric:tabular-nums}.yoka-leitura{min-height:1.55em;margin:10px 0}.yoka-botoes{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}.yoka-passos{margin:8px 0 12px;padding:0;list-style:none;counter-reset:yp}.yoka-passos li{counter-increment:yp;position:relative;margin:6px 0;padding:7px 12px 7px 40px;border:1px solid var(--linha);border-radius:10px;color:var(--suave);transition:border-color .2s,color .2s}.yoka-passos li::before{content:counter(yp);position:absolute;left:10px;top:7px;width:20px;height:20px;border:1px solid var(--cinza);border-radius:50%;font-size:12px;line-height:20px;text-align:center}.yoka-passos li.agora{border-color:var(--acento);color:var(--texto)}.yoka-passos li.agora::before{background:var(--acento);border-color:var(--acento);color:var(--fundo);font-weight:700}.yoka-passos li.feito{color:var(--texto)}.yoka-passos li.feito::before{content:"✓";border-color:var(--suave)}</style>`;

// Animação: curva e ponto deslizam ~250 ms do desenho anterior ao novo (requestAnimationFrame);
// a primeira curva de um plano se desenha com o traço (stroke-dashoffset). Com
// prefers-reduced-motion, tudo vai direto ao estado final. p.limpar() cancela o que estava em curso.
export const KIT_PLAYGROUND = `(function(){
var NS="http://www.w3.org/2000/svg",AC="#ec4899",TX="#fafafa",SU="#a3a3a3",CI="#525252",LI="#262626",FU="#0a0a0a",SERIES=[AC,TX,SU],nid=0,RAF=window.requestAnimationFrame&&window.requestAnimationFrame.bind(window),calmo=!!(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches);
function alvo(el){if(typeof el==="string")el=document.querySelector(el);if(!el){el=document.createElement("div");document.body.appendChild(el);}return el;}
function s(tag,at,pai){var e=document.createElementNS(NS,tag),k;for(k in at)if(at[k]!=null)e.setAttribute(k,String(at[k]));if(pai)pai.appendChild(e);return e;}
function h(tag,cls,pai,tx){var e=document.createElement(tag);if(cls)e.className=cls;if(tx!=null)e.textContent=String(tx);if(pai)pai.appendChild(e);return e;}
function num(v,c){v=+v;if(!isFinite(v))return "—";c=c==null?2:c;var r=Number(v.toFixed(c));if(r===0)r=0;return r.toLocaleString("pt-BR",{maximumFractionDigits:c}).replace("-","−");}
function bom(d){var b=Math.pow(10,Math.floor(Math.log(d)/Math.LN10)),m=d/b;return(m<=1.0001?1:m<=2.0001?2:m<=5.0001?5:10)*b;}
function cl(v,a,b){return Math.max(a,Math.min(b,v));}
function esvaziar(e){while(e.firstChild)e.removeChild(e.firstChild);}
function rot(t,x,y,anc,pai,cor,tam){var e=s("text",{x:x,y:y,"text-anchor":anc,fill:cor||TX,"font-size":tam||13,"paint-order":"stroke",stroke:FU,"stroke-width":3,"stroke-linejoin":"round"},pai);e.textContent=t;return e;}
var NPL=0;
function plano(el,o){
el=alvo(el);o=o||{};
var x0=+o.xmin,x1=+o.xmax,y0=+o.ymin,y1=+o.ymax;
if(!(x1>x0)){x0=-5;x1=5;}if(!(y1>y0)){y0=-5;y1=5;}
var W=480,ml=36,mr=24,mt=24,mb=28,pw=W-ml-mr,alt=o.altura>0?+o.altura:500;
var px=o.passo>0?+o.passo:bom((x1-x0)/14),cel=pw*px/(x1-x0),py;
if(o.passoY>0)py=+o.passoY;else if(o.passo>0)py=+o.passo;else py=bom((y1-y0)/Math.max(1,Math.floor(alt/cel)));
while((y1-y0)/py*cel>alt*1.001)py=bom(py*1.01);
var sx=cel/px,sy=cel/py,ph=(y1-y0)*sy,H=Math.ceil(mt+ph+mb),N=Math.max(160,Math.round(pw)),ger=0,vivo=0,at={c:[],p:{},n:0},an={c:[],p:{}};
function X(x){return ml+(x-x0)*sx;}
function Y(y){return mt+(y1-y)*sy;}
function anima(ms,f){var g=ger,t0;if(calmo||!RAF)return f(1);f(0);RAF(function q(t){if(g!==ger)return;t0=t0||t;var u=Math.min(1,(t-t0)/ms);f(1-Math.pow(1-u,3));if(u<1)RAF(q);});}
function dd(v){var d="",ok=0,b=0,k,a;for(k=0;k<=N;k++){a=v[k];if(a===a){if(ok&&Math.abs(a-b)>ph)ok=0;d+=(ok?"L":"M")+(ml+pw*k/N).toFixed(1)+" "+a.toFixed(1);ok=1;b=a;}else ok=0;}return d||"M0 0";}
var svg=s("svg",{viewBox:"0 0 "+W+" "+H,"class":"yoka-plano",role:"img","aria-label":o.descricao||("Plano cartesiano: x de "+num(x0)+" a "+num(x1)+", y de "+num(y0)+" a "+num(y1))},el);
var g=s("g",{stroke:LI,"stroke-width":1},svg),i,v,k0=Math.ceil(x0/px-1e-9),k1=Math.floor(x1/px+1e-9),j0=Math.ceil(y0/py-1e-9),j1=Math.floor(y1/py+1e-9);
s("rect",{x:ml,y:mt,width:pw,height:ph,fill:"none"},g);
for(i=k0;i<=k1;i++){v=X(i*px);s("line",{x1:v,y1:mt,x2:v,y2:mt+ph},g);}
for(i=j0;i<=j1;i++){v=Y(i*py);s("line",{x1:ml,y1:v,x2:ml+pw,y2:v},g);}
var ox=X(cl(0,x0,x1)),oy=Y(cl(0,y0,y1)),eix=s("g",{stroke:SU,"stroke-width":1.5,fill:SU},svg),nums=s("g",{},svg),zero=x0<=0&&x1>=0&&y0<=0&&y1>=0;
s("line",{x1:ml,y1:oy,x2:ml+pw+12,y2:oy},eix);s("path",{d:"M"+(ml+pw+18)+" "+oy+"l-10 -5v10z",stroke:"none"},eix);
s("line",{x1:ox,y1:mt+ph,x2:ox,y2:mt-12},eix);s("path",{d:"M"+ox+" "+(mt-18)+"l-5 10h10z",stroke:"none"},eix);
var pula=k1-k0>16?2:1;
for(i=k0;i<=k1;i++){v=i*px;if(zero&&Math.abs(v)<1e-9)continue;s("line",{x1:X(v),y1:oy-4,x2:X(v),y2:oy+4},eix);if(i%pula===0)rot(num(v,6),X(v),oy+17,"middle",nums,SU,12);}
pula=j1-j0>16?2:1;
for(i=j0;i<=j1;i++){v=i*py;if(zero&&Math.abs(v)<1e-9)continue;s("line",{x1:ox-4,y1:Y(v),x2:ox+4,y2:Y(v)},eix);if(i%pula===0)rot(num(v,6),ox-7,Y(v)+4,"end",nums,SU,12);}
if(zero)rot("0",ox-7,oy+17,"end",nums,SU,12);
rot(o.rotuloX||"x",ml+pw+18,oy-10,"end",nums,TX,14);
rot(o.rotuloY||"y",ox+10,mt-8,"start",nums,TX,14);
var cid="ykc"+(++NPL),cp=s("clipPath",{id:cid},s("defs",{},svg));s("rect",{x:ml,y:mt,width:pw,height:ph},cp);
var corte=s("g",{"clip-path":"url(#"+cid+")"},svg),marcas=s("g",{},svg),leg=s("g",{},svg),series=[],caixas=[];
function lugar(t,cx,cy,fim){var w=t.length*7.2+4,h=15,c=[[9,-9,"start"],[-9,-9,"end"],[9,21,"start"],[-9,21,"end"]],k,x,y,l,r,tp;if(fim)c=[c[1],c[0],c[3],c[2]];
for(k=0;k<c.length;k++){x=cx+c[k][0];y=cy+c[k][1];l=c[k][2]=="start"?x:x-w;r=l+w;tp=y-12;
if(l>=ml&&r<=ml+pw&&tp>=mt&&tp+h<=mt+ph&&!caixas.some(function(b){return l<b.r&&r>b.l&&tp<b.b&&tp+h>b.t;})){caixas.push({l:l,r:r,t:tp,b:tp+h});return[x,y,c[k][2]];}}
x=cx+(fim?-9:9);y=cy-9;return[x,y,fim?"end":"start"];}
function legenda(){esvaziar(leg);var l=series.filter(function(e){return e.rotulo;}),w=0,k,y;if(!l.length)return;
for(k=0;k<l.length;k++)w=Math.max(w,l[k].rotulo.length*7+40);
s("rect",{x:ml+6,y:mt+6,width:w,height:l.length*20+8,fill:FU,stroke:CI,rx:4},leg);
for(k=0;k<l.length;k++){y=mt+20+k*20;s("line",{x1:ml+14,y1:y-4,x2:ml+34,y2:y-4,stroke:l[k].cor,"stroke-width":3,"stroke-dasharray":l[k].tr?"5 4":null},leg);rot(l[k].rotulo,ml+40,y,"start",leg,TX,13);}}
var p={svg:svg,xPara:X,yPara:Y,
deX:function(q){return x0+(q-ml)/sx;},deY:function(q){return y1-(q-mt)/sy;},
curva:function(fn,op){op=op||{};var cor=op.cor||SERIES[series.length%3],lim=(y1-y0)*4,w=[],k,y,pv=an.c[at.c.length],e,L;
for(k=0;k<=N;k++){try{y=+fn(x0+(x1-x0)*k/N);}catch(er){y=NaN;}w.push(isFinite(y)&&y>y0-lim&&y<y1+lim?Y(y):NaN);}
at.c.push(w);at.u=1;series.push({cor:cor,rotulo:op.rotulo?String(op.rotulo):"",tr:!!op.tracejada});legenda();
e=s("path",{d:dd(w),fill:"none",stroke:cor,"stroke-width":2.5,"stroke-linejoin":"round","stroke-linecap":"round","stroke-dasharray":op.tracejada?"7 5":null},corte);
if(pv)anima(250,function(t){e.setAttribute("d",dd(t<1?w.map(function(b,k){var a=pv[k];return a===a&&b===b?a+(b-a)*t:b;}):w));});
else if(!vivo&&!op.tracejada&&e.getTotalLength){L=e.getTotalLength()+1;e.style.strokeDasharray=L;anima(700,function(t){e.style.strokeDashoffset=L*(1-t);});}
return e;},
ponto:function(x,y,op){op=op||{};x=+x;y=+y;if(!isFinite(x)||!isFinite(y)||x<x0||x>x1||y<y0||y>y1)return null;
var cx=X(x),cy=Y(y),e=s("g",{},marcas),t=(op.rotulo?op.rotulo+" ":"")+(op.coordenadas===false?"":"("+num(x)+"; "+num(y)+")"),fim=cx>ml+pw*0.65,ch=op.rotulo?"r"+op.rotulo:at.n++,pv=an.p[ch];
at.p[ch]=[cx,cy];at.u=1;
s("circle",{cx:cx,cy:cy,r:5,fill:op.cor||AC,stroke:FU,"stroke-width":2},e);
caixas.push({l:cx-6,r:cx+6,t:cy-6,b:cy+6});if(t.trim()){var q=lugar(t.trim(),cx,cy,fim);rot(t.trim(),q[0],q[1],q[2],e,TX,13);}
if(pv&&(pv[0]!==cx||pv[1]!==cy))anima(250,function(u){e.setAttribute("transform","translate("+(pv[0]-cx)*(1-u)+" "+(pv[1]-cy)*(1-u)+")");});
return e;},
linha:function(a,b,c,d,op){op=op||{};var e=s("line",{x1:X(a),y1:Y(b),x2:X(c),y2:Y(d),stroke:op.cor||SU,"stroke-width":op.cor?2.5:1.5,"stroke-dasharray":op.tracejada?"6 5":null},corte);
if(op.rotulo)rot(String(op.rotulo),(X(a)+X(c))/2,(Y(b)+Y(d))/2-7,"middle",marcas,op.cor||SU,13);return e;},
texto:function(x,y,t,op){op=op||{};return rot(String(t),X(x),Y(y),op.ancora||"middle",marcas,op.cor||TX,op.tamanho||13);},
limpar:function(){ger++;if(at.u){an=at;if(at.c.length)vivo=1;}at={c:[],p:{},n:0};esvaziar(corte);esvaziar(marcas);esvaziar(leg);series=[];caixas=[];}};
return p;}
function controle(el,o){
el=alvo(el);o=o||{};nid++;
var id="yoka-c"+nid,min=o.min!=null?+o.min:0,max=o.max!=null?+o.max:10,passo=o.passo>0?+o.passo:1,un=o.unidade?" "+o.unidade:"",casas=(String(passo).split(".")[1]||"").length,tp;
var cx=h("div","yoka-controle",el),lab=h("label","",cx),nm=h("span","",lab,(o.nome||"Valor")+": "),out=h("output","",lab),tr=h("div","yoka-trilho",cx),ch=h("div","yoka-cheio",tr),inp=h("input","",tr),fx=h("div","yoka-faixa",cx);
lab.htmlFor=id;out.setAttribute("for",id);
inp.type="range";inp.id=id;inp.min=String(min);inp.max=String(max);inp.step=String(passo);inp.value=String(o.valor!=null?o.valor:min);
fx.setAttribute("aria-hidden","true");h("span","",fx,num(min,casas)+un);h("span","",fx,num(max,casas)+un);
function ver(){var t=num(+inp.value,casas)+un;out.textContent=t;inp.setAttribute("aria-valuetext",t);ch.style.width="calc(9px + (100% - 18px) * "+cl((+inp.value-min)/(max-min||1),0,1).toFixed(4)+")";}
function mudou(){ver();out.classList.add("yoka-pulo");clearTimeout(tp);tp=setTimeout(function(){out.classList.remove("yoka-pulo");},200);if(typeof o.aoMudar==="function")o.aoMudar(+inp.value);}
inp.addEventListener("input",mudou);ver();
return {el:inp,valor:function(){return +inp.value;},definir:function(v){inp.value=String(v);mudou();}};}
function leitura(el){el=alvo(el);var p=el.tagName==="P"?el:h("p","",el);p.setAttribute("aria-live","polite");p.classList.add("yoka-leitura");return {el:p,dizer:function(t){p.textContent=String(t);}};}
function botao(el,t,fn,op){var b=h("button",op&&op.secundario?"secundario":"",alvo(el),t);b.type="button";if(typeof fn==="function")b.addEventListener("click",fn);return b;}
function passos(el,l,op){el=alvo(el);var ol=h("ol","yoka-passos",el),it=[],k=0;ol.setAttribute("aria-label","Passo a passo");
(l||[]).forEach(function(t){it.push(h("li","",ol,t));});
function ir(i){k=cl(i|0,0,it.length);it.forEach(function(li,j){li.className=j<k?"feito":j===k?"agora":"";if(j===k)li.setAttribute("aria-current","step");else li.removeAttribute("aria-current");});return k;}
if(op&&op.botao)botao(el,"Próximo passo",function(){ir(k+1<it.length?k+1:0);},{secundario:1});
ir(0);return {el:ol,ir:ir,atual:function(){return k;},proximo:function(){return ir(k+1);}};}
function polinomio(c,x){x=x||"x";var sup=["","","²","³","⁴","⁵","⁶","⁷","⁸","⁹"],n=c.length-1,r="",i,a,g,m;
for(i=0;i<=n;i++){a=+c[i];g=n-i;if(!a)continue;m=Math.abs(a);r+=(r?(a<0?" − ":" + "):(a<0?"−":""))+(m===1&&g>0?"":num(m))+(g>0?x+(g>1?sup[g]||"^"+g:""):"");}
return r||"0";}
window.Yoka={plano:plano,controle:controle,leitura:leitura,botao:botao,passos:passos,num:num,polinomio:polinomio};
})();`.replace(/\n/g, "");

const KIT = `${KIT_CSS}<script>${KIT_PLAYGROUND}</script>`;

// A CSP precisa ser o primeiro elemento interpretado. Procurar <head> com
// regex permite que um comentário ou string enganosa desloque a política.
export function encaixarPlayground(html: string): string {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">${POLITICA}${BASE}${KIT}</head><body>${html}${TRAVA}${MEDIDA}</body></html>`;
}
