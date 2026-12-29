import {SUPABASE_URL,SUPABASE_KEY} from "./config.js";
const $=id=>document.getElementById(id);
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
const set=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
let sb,user=null,chats=[],cur,engine,busy=false,used=get("guestUsed",0);
const bubble=m=>{const d=document.createElement("div");d.className=m.role==="user"?"m me":"m";d.textContent=m.content;$("log").append(d);$("log").scrollTop=1e9;return d};
function render(){
  $("who").textContent=user?user.email:"Guest trial: "+Math.max(0,3-used)+" messages left";
  $("auth").textContent=user?"Log out":"Log in / Sign up";
  $("list").replaceChildren(...chats.filter(c=>c.msgs.length).map(c=>{const b=document.createElement("button");b.textContent=c.msgs[0].content.slice(0,24);b.onclick=()=>{if(!busy){cur=c;render()}};return b}));
  $("log").replaceChildren();
  if(cur.msgs.length)cur.msgs.forEach(bubble);else bubble({content:"What can I help you code today?"});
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
  else $("note").textContent="Check your email to confirm your account.";
}
$("in").onclick=()=>sign("signInWithPassword");
$("up").onclick=()=>sign("signUp");
$("auth").onclick=async()=>{if(busy)return;if(user)await sb.auth.signOut();else $("dlg").showModal()};
$("x").onclick=()=>$("dlg").close();
$("pro").onclick=()=>$("plans").showModal();
$("y").onclick=()=>$("plans").close();
$("new").onclick=()=>{if(!busy)fresh()};
$("f").onsubmit=async e=>{
  e.preventDefault();
  const q=$("q").value.trim();
  if(!q||busy)return;
  if(!user&&used>=3){$("dlg").showModal();$("note").textContent="Trial finished. Sign up to continue.";return}
  busy=true;$("send").disabled=true;$("q").value="";
  const chat=cur,list=chats,who=user,msg={role:"user",content:q};
  bubble(msg);const out=bubble({content:"…"});
  try{
    if(!navigator.gpu)throw new Error("This browser does not support WebGPU.");
    if(!engine){
      const {CreateMLCEngine}=await import("https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/+esm");
      engine=await CreateMLCEngine("Qwen2.5-Coder-1.5B-Instruct-q4f16_1-MLC",{initProgressCallback:p=>out.textContent="Loading model (first time about 1 GB): "+Math.round(p.progress*100)+"%"});
    }
    const stream=await engine.chat.completions.create({stream:true,temperature:.2,max_tokens:who?800:350,messages:[{role:"system",content:"You are a helpful coding assistant. Give short working code and a brief explanation. Reply in the user's language."},...chat.msgs.slice(-4),msg]});
    let text="";
    for await(const c of stream){text+=c.choices[0]?.delta.content||"";out.textContent=text;$("log").scrollTop=1e9}
    if(!list.includes(chat))list.unshift(chat);
    chat.msgs.push(msg,{role:"assistant",content:text});
    if(who)set("chats:"+who.id,list);else set("guestUsed",++used);
    if(user?.id===who?.id){cur=chat;render()}
  }catch(err){out.textContent="Error: "+err.message}
  busy=false;$("send").disabled=false;
};
