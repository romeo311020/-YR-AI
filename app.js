const $ = (s) => document.querySelector(s);
const form = $("#chatForm"), input = $("#question"), messagesEl = $("#messages"), welcome = $("#welcome");
let messages = [], conversations = JSON.parse(localStorage.getItem("yr_ai_history") || "[]"), busy = false;

function toast(msg){const el=$("#toast");el.textContent=msg;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2600)}
function saveHistory(){localStorage.setItem("yr_ai_history",JSON.stringify(conversations.slice(0,30)));renderHistory()}
function renderHistory(){const el=$("#history");el.innerHTML="";if(!conversations.length){el.innerHTML='<div class="empty-history">ستظهر محادثاتك هنا</div>';return}
 conversations.slice(0,12).forEach((c,i)=>{const b=document.createElement("button");b.className="history-item";b.textContent=c.title;b.onclick=()=>loadConversation(i);el.appendChild(b)})}
function loadConversation(i){const c=conversations[i];messages=c.messages||[];renderMessages();welcome.classList.toggle("hidden",messages.length>0);$("#sidebar").classList.remove("open")}
function renderMessages(){messagesEl.innerHTML="";messages.forEach(m=>addMessage(m.role,m.content,m.meta,false))}
function addMessage(role,content,meta="",save=true){const wrap=document.createElement("div");wrap.className="message "+(role==="user"?"user":"assistant");const avatar=document.createElement("div");avatar.className="avatar";avatar.textContent=role==="user"?"أنت":"YR";const bubble=document.createElement("div");bubble.className="bubble";bubble.textContent=content;if(meta){const small=document.createElement("div");small.className="answer-meta";small.textContent=meta;bubble.appendChild(small)}wrap.append(avatar,bubble);messagesEl.appendChild(wrap);if(save)messagesEl.scrollIntoView({behavior:"smooth",block:"end"})}
function newChat(){messages=[];messagesEl.innerHTML="";welcome.classList.remove("hidden");input.value="";$("#sidebar").classList.remove("open")}
$("#newChat").onclick=newChat;$("#clearChat").onclick=()=>{newChat();toast("تم بدء محادثة جديدة")};$("#mobileMenu").onclick=()=>$("#sidebar").classList.toggle("open");
document.querySelectorAll(".suggestion").forEach(b=>b.onclick=()=>{input.value=b.dataset.prompt;sendMessage()});
input.addEventListener("input",()=>{input.style.height="auto";input.style.height=Math.min(input.scrollHeight,140)+"px"});
input.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();sendMessage()}});
form.addEventListener("submit",e=>{e.preventDefault();sendMessage()});
async function sendMessage(){const q=input.value.trim();if(!q||busy)return;busy=true;$("#sendBtn").disabled=true;welcome.classList.add("hidden");input.value="";input.style.height="35px";messages.push({role:"user",content:q});addMessage("user",q);$("#typing").classList.remove("hidden");
 try{const res=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:q,history:messages.slice(-8)})});const data=await res.json();if(!res.ok)throw new Error(data.error||"حدث خطأ أثناء الاتصال");const answer=data.answer||"لم أتمكن من تجهيز إجابة.";const meta=data.sources?.length?("المصادر: "+data.sources.join("، ")+(data.updatedAt?" · آخر تحديث: "+new Date(data.updatedAt).toLocaleString("ar-EG"):"")):"إجابة مولّدة بالذكاء الاصطناعي · ليست تحديثًا مباشرًا";messages.push({role:"assistant",content:answer,meta});addMessage("assistant",answer,meta);if(messages.filter(m=>m.role==="user").length===1){conversations.unshift({title:q.slice(0,42),messages:[...messages]});saveHistory()}else if(conversations.length){conversations[0].messages=[...messages];saveHistory()}}
 catch(err){toast(err.message);addMessage("assistant","تعذر الاتصال بالخدمة حاليًا. تأكد من إعداد مفاتيح API ثم حاول مرة أخرى.")}finally{$("#typing").classList.add("hidden");busy=false;$("#sendBtn").disabled=false;input.focus()}}
renderHistory();