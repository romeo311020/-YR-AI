const $ = (s) => document.querySelector(s);
const form = $("#chatForm"), input = $("#question"), messagesEl = $("#messages"), welcome = $("#welcome");
let messages = [];
let conversations = [];
try { conversations = JSON.parse(localStorage.getItem("yr_ai_history") || "[]"); } catch { conversations = []; }
let busy = false;

const SYSTEM_PROMPT = `أنت YR AI، المساعد الرياضي التجريبي لمنصة يلا رياضة.
أجب بالعربية الواضحة ما لم يطلب المستخدم لغة أخرى. كن دقيقًا ومنظمًا.
لا تخترع نتائج أو أرقامًا أو تواريخ أو انتقالات أو أخبارًا. لا تدّعِ أن لديك وصولًا مباشرًا لنتائج المباريات أو ترتيب الدوريات أو الأخبار اللحظية ما لم تكن البيانات متاحة صراحة داخل المحادثة.
إذا سُئلت عن معلومة رياضية حديثة أو مباشرة ولا تملك مصدرًا محدثًا لها، وضّح أن الاتصال ببيانات رياضية حية غير مفعّل في هذه النسخة، ولا تخمّن.
ميّز بين الحقائق والتحليل والرأي، واذكر عند الحاجة أن الإحصائيات يجب مراجعتها من مصدر رسمي.`;

function toast(msg){const el=$("#toast");el.textContent=msg;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),3000)}
function saveHistory(){localStorage.setItem("yr_ai_history",JSON.stringify(conversations.slice(0,30)));renderHistory()}
function renderHistory(){
 const el=$("#history");el.innerHTML="";
 if(!conversations.length){el.innerHTML='<div class="empty-history">ستظهر محادثاتك هنا</div>';return}
 conversations.slice(0,12).forEach((c,i)=>{const b=document.createElement("button");b.className="history-item";b.textContent=c.title;b.onclick=()=>loadConversation(i);el.appendChild(b)});
}
function loadConversation(i){const c=conversations[i];messages=c.messages||[];renderMessages();welcome.classList.toggle("hidden",messages.length>0);$("#sidebar").classList.remove("open")}
function addMessage(role,content,meta="",scroll=true){
 const wrap=document.createElement("div");wrap.className="message "+(role==="user"?"user":"assistant");
 const avatar=document.createElement("div");avatar.className="avatar";avatar.textContent=role==="user"?"أنت":"YR";
 const bubble=document.createElement("div");bubble.className="bubble";bubble.textContent=content;
 if(meta){const small=document.createElement("div");small.className="answer-meta";small.textContent=meta;bubble.appendChild(small)}
 wrap.append(avatar,bubble);messagesEl.appendChild(wrap);
 if(scroll) messagesEl.scrollIntoView({behavior:"smooth",block:"end"});
}
function renderMessages(){messagesEl.innerHTML="";messages.forEach(m=>addMessage(m.role,m.content,m.meta,false))}
function newChat(){messages=[];messagesEl.innerHTML="";welcome.classList.remove("hidden");input.value="";$("#sidebar").classList.remove("open")}
$("#newChat").onclick=newChat;
$("#clearChat").onclick=()=>{newChat();toast("تم بدء محادثة جديدة")};
$("#mobileMenu").onclick=()=>$("#sidebar").classList.toggle("open");
document.querySelectorAll(".suggestion").forEach(b=>b.onclick=()=>{input.value=b.dataset.prompt;sendMessage()});
input.addEventListener("input",()=>{input.style.height="auto";input.style.height=Math.min(input.scrollHeight,140)+"px"});
input.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();sendMessage()}});
form.addEventListener("submit",e=>{e.preventDefault();sendMessage()});

async function askGemini(question){
 const cfg=window.YR_AI_CONFIG||{};
 const key=(cfg.GEMINI_API_KEY||"").trim();
 const model=(cfg.GEMINI_MODEL||"gemini-3.5-flash-lite").trim();
 if(!key || key==="PUT_YOUR_GEMINI_API_KEY_HERE") throw new Error("أضف مفتاح Gemini في ملف config.js أولًا.");
 const contents=[];
 // نرسل آخر الرسائل السابقة، ثم السؤال الحالي، مع أدوار Gemini الصحيحة.
 for(const m of messages.slice(-9)){
   if((m.role==="user"||m.role==="assistant") && typeof m.content==="string"){
     contents.push({role:m.role==="assistant"?"model":"user",parts:[{text:m.content.slice(0,3000)}]});
   }
 }
 const response=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,{
   method:"POST",
   headers:{"Content-Type":"application/json","x-goog-api-key":key},
   body:JSON.stringify({
     systemInstruction:{parts:[{text:SYSTEM_PROMPT}]},
     contents,
     generationConfig:{temperature:0.35,maxOutputTokens:900}
   })
 });
 const data=await response.json().catch(()=>({}));
 if(!response.ok){
   const detail=data.error?.message||"تعذر الاتصال بـ Gemini.";
   if(response.status===400) throw new Error("طلب غير صحيح من Gemini: "+detail);
   if(response.status===403) throw new Error("مفتاح Gemini غير مصرح له أو لا يملك صلاحية استخدام النموذج. راجع إعدادات المفتاح.");
   if(response.status===429) throw new Error("تم الوصول إلى حد الاستخدام المؤقت لـ Gemini. انتظر قليلًا ثم جرّب.");
   throw new Error(`Gemini أعاد خطأ (${response.status}): ${detail}`);
 }
 const answer=(data.candidates?.[0]?.content?.parts||[]).map(p=>p.text||"").join("").trim();
 if(!answer) throw new Error("وصل رد فارغ من Gemini. جرّب سؤالًا آخر.");
 return answer;
}
async function sendMessage(){
 const q=input.value.trim();if(!q||busy)return;
 busy=true;$("#sendBtn").disabled=true;welcome.classList.add("hidden");
 input.value="";input.style.height="35px";
 messages.push({role:"user",content:q});addMessage("user",q);
 $("#typing").classList.remove("hidden");
 try{
   const answer=await askGemini(q);
   const meta="إجابة مولّدة بواسطة Gemini · البيانات الرياضية المباشرة غير متصلة في هذه النسخة";
   messages.push({role:"assistant",content:answer,meta});addMessage("assistant",answer,meta);
   const existing=conversations.findIndex(c=>c.id===window._yrCurrentConversation);
   if(existing>=0){conversations[existing].messages=[...messages]}
   else{
     const id=Date.now().toString();
     window._yrCurrentConversation=id;
     conversations.unshift({id,title:q.slice(0,42),messages:[...messages]});
   }
   saveHistory();
 }catch(err){
   toast(err.message);
   const safeMessage="تعذر الحصول على إجابة الآن.\n"+err.message;
   messages.push({role:"assistant",content:safeMessage});addMessage("assistant",safeMessage);
 }finally{
   $("#typing").classList.add("hidden");busy=false;$("#sendBtn").disabled=false;input.focus();
 }
}
renderHistory();
