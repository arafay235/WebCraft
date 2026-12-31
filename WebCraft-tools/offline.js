// Small DOM adapter for the offline edition. Keep the live frame mounted between edits.
function createStore(init){
 let value=init()
 const subs=new Set()
 return {getState:()=>value,setState:patch=>{value={...value,...patch};subs.forEach(fn=>fn())},subscribe:fn=>subs.add(fn)}
}
const app=setup(createStore,(p,change)=>{const draft=structuredClone(p);change(draft);return draft})
let dragId
function Drag({source,cls,onClick},...kids){
 const el=h('button',{className:cls,onClick},...kids)
 el.draggable=true
 el.ondragstart=e=>{dragId=source;e.dataTransfer.setData('text/plain',source)}
 el.ondragend=()=>{dragId=null;app.target(null,null)}
 return el
}
function Drop({zone,cls},...kids){
 const el=h('div',{id:'slot-'+zone,className:cls},...kids)
 el.ondragover=e=>{if(dragId){e.preventDefault();e.stopPropagation();app.target(dragId,zone)}}
 el.ondrop=e=>{if(dragId){e.preventDefault();e.stopPropagation();app.target(dragId,zone,true);dragId=null}}
 return el
}
function h(tag,attrs,...kids){
 if(typeof tag==='function')return tag(attrs,...kids)
 const svg=['svg','path'].includes(tag)
 const el=svg?document.createElementNS('http://www.w3.org/2000/svg',tag):document.createElement(tag)
 for(const child of kids)if(child!=null)el.append(child)
 for(const [k,v] of Object.entries(attrs)){
 if(v===undefined||k==='key')continue
 if(k==='style')Object.assign(el.style,v)
 else if(k==='onChange')el.addEventListener(tag==='select'||attrs.type==='color'?'change':'input',v)
 else if(k==='onClick')el.onclick=v
 else if(k==='srcDoc')el.srcdoc=v
 else if(svg||k==='sandbox'||k.startsWith('aria-'))el.setAttribute(k.replace(/^stroke([A-Z])/,(_,s)=>'stroke-'+s.toLowerCase()),v)
 else el[k]=v
 }
 return el
}
function paint(){
 const old=document.querySelector('.shell')
 const active=document.activeElement,id=active.id,start=active.selectionStart,end=active.selectionEnd
 const fresh=view(h,Drag,Drop,app)
 if(!old){document.querySelector('#root').append(fresh);return}
 for(const selector of ['header','aside','section','.props','.world h2']){
 const a=old.querySelector(selector),b=fresh.querySelector(selector)
 const scroll=a.querySelector('.canvas,.outline')||a
 const left=scroll.scrollLeft,top=scroll.scrollTop
 a.replaceWith(b)
 const target=b.querySelector('.canvas,.outline')||b
 target.scrollLeft=left;target.scrollTop=top
 }
 for(const s of ['.world','.frame'])old.querySelector(s).className=fresh.querySelector(s).className
 if(id){
 const input=document.getElementById(id)
 input?.focus({preventScroll:true})
 if(start!=null)input?.setSelectionRange(start,end)
 }
}
app.store.subscribe(paint);paint()