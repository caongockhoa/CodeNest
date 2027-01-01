import {SUPABASE_URL,SUPABASE_KEY} from "./config.js";
const $=id=>document.getElementById(id);
const chat_has=()=>cur.msgs.length>0;
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
const set=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
let sb,user=null,chats=[],cur,engine,loaded,file=null,busy=false,used=get("guestUsed",0);
const bubble=m=>{const d=document.createElement("div");d.className=m.role==="user"?"m me":"m";d.textContent=m.content;$("log").append(d);$("log").scrollTop=1e9;return d};
function render(){
  $("who").textContent=user?user.email:"Guest trial: "+Math.max(0,3-used)+" messages left";
  $("helpBtn").hidden=!!user;
  $("auth").textContent=user?"Log out":"Log in / Sign up";
  sidebar();
  $("log").replaceChildren();
  if(cur.msgs.length)cur.msgs.forEach(bubble);else{const h=document.createElement("div");h.className="hello";h.textContent="Good to see you. What are we building?";$("log").append(h)}
}
const fresh=()=>{cur={msgs:[]};render()};
function load(u){user=u;chats=u?get("chats:"+u.id,[]):[];fresh()}
load(null);
if(SUPABASE_URL&&SUPABASE_KEY){
  try{
    const {createClient}=await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm");
    sb=createClient(SUPABASE_URL,SUPABASE_KEY);
    sb.auth.onAuthStateChange((_,s)=>{const u=s?.user??null;if(u?.id!==user?.id)load(u)});
  }catch{$("note").textContent="Login service could not load."}
}
async function sign(kind){
  if(!sb){$("note").textContent="Accounts are not set up yet.";return}
  const email=$("email").value.trim(),password=$("pass").value;
  if(!email||password.length<8){$("note").textContent="Enter an email and 8+ characters.";return}
  const {data,error}=await sb.auth[kind]({email,password});
  $("pass").value="";
  if(error)$("note").textContent=error.message;
  else if(data.session)$("dlg").close();
  else $("note").textContent="Check your email and click the confirmation link.";
}
$("verify").onclick=async()=>{
  const email=$("email").value.trim(),token=$("code").value.trim();
  if(!sb||!email||!token){$("note").textContent="Enter your email and the code.";return}
  const {error}=await sb.auth.verifyOtp({email,token,type:"email"});
  if(error){$("note").textContent=error.message;return}
  $("code").value="";$("otp").hidden=true;$("dlg").close();
};
const oauth=async provider=>{
  if(!sb){$("note").textContent="Accounts are not set up yet.";return}
  const {error}=await sb.auth.signInWithOAuth({provider,options:{redirectTo:location.origin+location.pathname}});
  if(error)$("note").textContent=error.message;
};
$("gh").onclick=()=>oauth("github");
$("nt").onclick=()=>oauth("notion");
$("dc").onclick=()=>oauth("discord");
$("in").onclick=()=>sign("signInWithPassword");
$("up").onclick=()=>sign("signUp");
$("auth").onclick=async()=>{if(busy)return;if(user)await sb.auth.signOut();else $("dlg").showModal()};
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>b.closest("dialog").close());
$("plansBtn").onclick=()=>$("plans").showModal();
$("helpBtn").onclick=()=>$("help").showModal();
$("add").onclick=()=>$("file").click();
$("file").onchange=async()=>{
  const f=$("file").files[0];$("file").value="";
  if(!f)return;
  if(f.size>6000){$("chip").textContent="File too large (max 6 KB).";file=null;return}
  file={name:f.name,text:await f.text()};$("chip").textContent="📎 "+f.name;
};
$("q").onkeydown=e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();$("f").requestSubmit()}};
$("new").onclick=()=>{if(!busy)fresh()};
$("f").onsubmit=async e=>{
  e.preventDefault();
  const q=$("q").value.trim();
  if(!q||busy)return;
  if(!user&&used>=3){$("dlg").showModal();$("note").textContent="Trial finished. Sign up to continue.";return}
  busy=true;$("send").disabled=true;$("q").value="";
  const content=file?q+"\n\nFile "+file.name+":\n"+file.text:q;file=null;$("chip").textContent="";
  if(!chat_has())$("log").replaceChildren();
  const chat=cur,list=chats,who=user,msg={role:"user",content};
  bubble(msg);const out=bubble({content:"…"});
  try{
    if(!navigator.gpu)throw new Error("This browser does not support WebGPU.");
    const model=$("model").value;
    if(!engine||loaded!==model){
      out.textContent="";out.classList.add("loading");
      if(engine){await engine.unload();engine=null}
      const {CreateMLCEngine}=await import("https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/+esm");
      engine=await CreateMLCEngine(model,{initProgressCallback:p=>out.style.setProperty("--p",p.progress*100+"%")});
      loaded=model;
      out.classList.remove("loading");out.textContent="…";
    }
    const stream=await engine.chat.completions.create({stream:true,temperature:.2,max_tokens:who?800:350,messages:[{role:"system",content:systemPrompt()},...chat.msgs.slice(-2),msg]});
    let text="";
    for await(const c of stream){text+=c.choices[0]?.delta.content||"";out.textContent=text;$("log").scrollTop=1e9}
    if(!list.includes(chat))list.unshift(chat);
    chat.msgs.push(msg,{role:"assistant",content:text});
    afterReply(text);
    if(who)set("chats:"+who.id,list);else set("guestUsed",++used);
    if(user?.id===who?.id){cur=chat;render()}
  }catch(err){out.classList.remove("loading");out.textContent="Error: "+err.message}
  busy=false;$("send").disabled=false;
};

// Settings (saved on this device)
const prefs={size:"16px",theme:"dark",model:$("model").value,enter:true,nick:"",lang:"",style:"brief",custom:"",...get("prefs",{})};
const PLUGINS={bug:" Find the bug, explain the cause, then fix it.",teach:" Teach like a patient teacher with a small exercise.",secure:" Point out security risks in the code.",web:" For web pages, make responsive and accessible designs."};
const fields=["speak","beep","review","theme","size","defModel","enter","nick","lang","style","custom"];
const key=id=>id==="defModel"?"model":id;
function systemPrompt(){
  return "You are a helpful coding assistant. Give working code. "+(prefs.style==="brief"?"Explain briefly. ":"Explain step by step for a beginner. ")+(prefs.lang?"Reply in "+prefs.lang+". ":"Reply in the user's language. ")+(prefs.nick?"Call the user "+prefs.nick+". ":"")+prefs.custom+(prefs.review?" Double-check the code for errors before answering.":"")+(prefs.plugins||[]).map(p=>PLUGINS[p]).join("");
}
$("defModel").innerHTML=$("model").innerHTML;
const applyPrefs=()=>{
  fields.forEach(id=>{const el=$(id);if(el.type==="checkbox")el.checked=!!prefs[key(id)];else el.value=prefs[key(id)]});
  $("log").style.fontSize=$("q").style.fontSize=prefs.size;
  document.body.classList.toggle("light",prefs.theme==="light");
};
applyPrefs();$("model").value=prefs.model;
fields.forEach(id=>$(id).onchange=()=>{
  prefs[key(id)]=$(id).type==="checkbox"?$(id).checked:$(id).value;
  if(id==="defModel")$("model").value=prefs.model;
  set("prefs",prefs);applyPrefs();
});
const tab=name=>document.querySelectorAll("[data-panel]").forEach(p=>p.hidden=p.dataset.panel!==name);
document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>tab(b.dataset.tab));
$("setBtn").onclick=()=>{
  fillPanels();
  $("acc").textContent=user?"Signed in as "+(user.email||"your account"):"You are using the guest trial.";
  $("accBtn").textContent=user?"Log out":"Log in / Sign up";$("settings").showModal();
};
$("accBtn").onclick=()=>{$("settings").close();$("auth").click()};
$("export").onclick=()=>{
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(chats,null,2)],{type:"application/json"}));
  a.download="codenest-chats.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
$("q").onkeydown=e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing&&prefs.enter){e.preventDefault();$("f").requestSubmit()}};
let armed=false;
$("wipe").onclick=()=>{
  if(busy)return;
  if(!armed){armed=true;$("wipe").textContent="Click again to delete";return}
  armed=false;$("wipe").textContent="Delete all chats";
  chats.length=0;if(user)set("chats:"+user.id,chats);fresh();$("settings").close();
};

// Sidebar, archive, library and plugins
function keep(){if(user)set("chats:"+user.id,chats)}
function chatButton(c){const b=document.createElement("button");b.textContent=(c===cur?"● ":"")+c.msgs[0].content.slice(0,24);b.onclick=()=>{if(!busy){cur=c;render()}};return b}
function sidebar(){
  const q=$("search").value.toLowerCase(),list=chats.filter(c=>c.msgs.length&&!c.arch&&c.msgs.some(m=>m.content.toLowerCase().includes(q)));
  const groups=new Map();
  for(const c of [...list].sort((a,b)=>(b.pinned?2:b.proj?1:0)-(a.pinned?2:a.proj?1:0))){const g=c.pinned?"📌 Pinned":c.proj?"📁 "+c.proj:"Recent";if(!groups.has(g))groups.set(g,[]);groups.get(g).push(c)}
  $("list").replaceChildren(...[...groups].flatMap(([g,cs])=>{const t=document.createElement("small");t.textContent=g;return [t,...cs.map(chatButton)]}));
  $("tools").hidden=!cur.msgs.length;
}
$("search").oninput=sidebar;
document.querySelectorAll("[data-act]").forEach(b=>b.onclick=()=>{
  if(busy||!cur.msgs.length)return;
  const act=b.dataset.act;
  if(act==="proj"){$("pname").hidden=false;$("pname").value=cur.proj||"";$("pname").focus();return}
  if(act==="pin")cur.pinned=!cur.pinned;
  if(act==="arch"){cur.arch=true;keep();fresh();return}
  if(act==="del"){chats.splice(chats.indexOf(cur),1);keep();fresh();return}
  keep();sidebar();
});
$("pname").onkeydown=e=>{if(e.key==="Enter"){cur.proj=$("pname").value.trim();$("pname").hidden=true;keep();sidebar()}};
function fillPanels(){
  const size=new Blob([JSON.stringify(chats)]).size;
  $("usage").textContent=chats.filter(c=>c.msgs.length).length+" chats, about "+Math.ceil(size/1024)+" KB.";
  $("archList").replaceChildren(...chats.filter(c=>c.arch).map(c=>{const b=document.createElement("button");b.textContent="Restore: "+c.msgs[0].content.slice(0,30);b.onclick=()=>{c.arch=false;keep();sidebar();fillPanels()};return b}));
  if(!$("archList").children.length)$("archList").textContent="No archived chats.";
}
$("libBtn").onclick=()=>{
  const blocks=chats.flatMap(c=>c.msgs).filter(m=>m.role==="assistant").flatMap(m=>[...m.content.matchAll(/```[\w-]*\n([\s\S]*?)```/g)].map(x=>x[1]));
  $("libList").replaceChildren(...blocks.map(code=>{const d=document.createElement("div"),p=document.createElement("pre"),b=document.createElement("button");p.textContent=code;b.textContent="Copy";b.onclick=()=>navigator.clipboard.writeText(code).then(()=>b.textContent="Copied");d.append(p,b);return d}));
  if(!blocks.length)$("libList").textContent="No code yet. Code from AI answers will appear here.";
  $("lib").showModal();
};
$("plugBtn").onclick=()=>$("plug").showModal();
document.querySelectorAll("[data-plug]").forEach(x=>{
  x.checked=(prefs.plugins||[]).includes(x.dataset.plug);
  x.onchange=()=>{prefs.plugins=[...document.querySelectorAll("[data-plug]:checked")].map(i=>i.dataset.plug);set("prefs",prefs)};
});
function afterReply(text){
  if(prefs.speak&&window.speechSynthesis){speechSynthesis.cancel();speechSynthesis.speak(new SpeechSynthesisUtterance(text.replace(/```[\s\S]*?```/g,"")))}
  if(prefs.beep){try{const a=new AudioContext(),o=a.createOscillator();o.connect(a.destination);o.start();o.stop(a.currentTime+.15)}catch{}}
}
sidebar();
