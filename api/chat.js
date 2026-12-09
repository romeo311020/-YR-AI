const COMPETITIONS = {
  "الدوري الإنجليزي": "PL", "الإنجليزي": "PL", "premier league": "PL",
  "الدوري الإسباني": "PD", "الليجا": "PD", "la liga": "PD",
  "الدوري الإيطالي": "SA", "serie a": "SA",
  "الدوري الألماني": "BL1", "bundesliga": "BL1",
  "الدوري الفرنسي": "FL1", "ligue 1": "FL1",
  "دوري أبطال أوروبا": "CL", "ابطال اوروبا": "CL", "champions league": "CL",
  "كأس العالم": "WC", "world cup": "WC",
  "الدوري الهولندي": "DED", "eredivisie": "DED",
  "الدوري البرتغالي": "PPL", "primeira liga": "PPL"
};
function detectCompetition(q) {
  const s=q.toLowerCase();
  for (const [name,code] of Object.entries(COMPETITIONS)) if(s.includes(name.toLowerCase())) return {name,code};
  return null;
}
function isStandings(q){return /ترتيب|جدول|الصدارة|النقاط|standings|table/i.test(q)}
function isMatches(q){return /مباراة|مباريات|نتائج|نتيجة|يلعب|متى|ماتش|fixtures|matches|score/i.test(q)}
async function getFootballContext(q) {
  const token=process.env.FOOTBALL_DATA_TOKEN;
  if(!token) return null;
  const comp=detectCompetition(q); if(!comp) return null;
  const kind=isStandings(q)?"standings":isMatches(q)?"matches":null; if(!kind)return null;
  const today=new Date().toISOString().slice(0,10);
  const url=kind==="standings"
    ?`https://api.football-data.org/v4/competitions/${comp.code}/standings`
    :`https://api.football-data.org/v4/competitions/${comp.code}/matches?dateFrom=${today}&dateTo=${today}`;
  const r=await fetch(url,{headers:{"X-Auth-Token":token}});
  if(!r.ok) throw new Error(`FOOTBALL_DATA_${r.status}`);
  const json=await r.json();
  if(kind==="standings"){
    const total=(json.standings||[]).find(x=>x.type==="TOTAL")||json.standings?.[0];
    return {source:"football-data.org",updatedAt:json.season?.currentMatchday?new Date().toISOString():new Date().toISOString(),type:"standings",competition:json.competition?.name||comp.name,table:(total?.table||[]).map(x=>({position:x.position,team:x.team?.name,played:x.playedGames,won:x.won,draw:x.draw,lost:x.lost,points:x.points,goalsFor:x.goalsFor,goalsAgainst:x.goalsAgainst}))};
  }
  return {source:"football-data.org",updatedAt:new Date().toISOString(),type:"matches",competition:json.competition?.name||comp.name,matches:(json.matches||[]).map(m=>({home:m.homeTeam?.name,away:m.awayTeam?.name,status:m.status,utcDate:m.utcDate,score:m.score?.fullTime}))};
}
module.exports = async (req,res) => {
  res.setHeader("Content-Type","application/json; charset=utf-8");
  if(req.method!=="POST"){res.status(405).json({error:"Method not allowed"});return}
  const {message,history=[]}=req.body||{};
  if(typeof message!=="string"||!message.trim()||message.length>1200){res.status(400).json({error:"اكتب سؤالًا صحيحًا (حتى 1200 حرف)."});return}
  if(!process.env.GEMINI_API_KEY){res.status(503).json({error:"لم يتم إعداد GEMINI_API_KEY في إعدادات المشروع بعد."});return}
  try{
    let sportsData=null, sources=[];
    try{sportsData=await getFootballContext(message);if(sportsData)sources.push("football-data.org")}
    catch(e){console.error("Sports data error:",e.message)}
    const system=`أنت YR AI، المساعد الرياضي الرسمي التجريبي لمنصة يلا رياضة. أجب بالعربية الواضحة ما لم يطلب المستخدم لغة أخرى. كن دقيقًا ومنظمًا ومختصرًا نسبيًا. لا تخترع نتائج أو أرقامًا أو تواريخ أو انتقالات أو أخبارًا. إذا سأل المستخدم عن معلومة حديثة ولم تتوفر لك بيانات موثوقة في سياق السؤال، وضّح أن بياناتها الحية غير متاحة حاليًا واطلب منه التحقق من مصدر رسمي. لا تدّعِ أنك بحثت في الإنترنت. ميّز بوضوح بين الحقائق والتحليل والرأي. لا تخمن ترتيبًا أو نتيجة مباراة. البيانات الرياضية الحية المتاحة (إن وجدت) مرفقة أدناه، وهي المصدر المرجعي الوحيد للنتائج والترتيب في هذا الرد. إذا كانت القائمة فارغة فقل إن بيانات البطولة غير متصلة حاليًا.`;
    const contents=[];
    const recent=Array.isArray(history)?history.slice(-8):[];
    for(const m of recent){if((m.role==="user"||m.role==="assistant")&&typeof m.content==="string")contents.push({role:m.role==="assistant"?"model":"user",parts:[{text:m.content.slice(0,1800)}]})}
    let prompt=message.trim();
    if(sportsData) prompt+=`\n\nبيانات رياضية موثوقة من ${sportsData.source}:\n${JSON.stringify(sportsData)}\nاستخدم هذه البيانات كما هي ولا تضف إليها أرقامًا غير موجودة.`;
    contents.push({role:"user",parts:[{text:prompt}]});
    const model=process.env.GEMINI_MODEL||"gemini-2.5-flash";
    const endpoint=`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`;
    const ai=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents,generationConfig:{temperature:0.35,maxOutputTokens:850}})});
    const result=await ai.json();
    if(!ai.ok){console.error("Gemini error",result);res.status(502).json({error:"تعذر على محرك الذكاء الاصطناعي الرد. راجع إعدادات Gemini API."});return}
    const answer=(result.candidates?.[0]?.content?.parts||[]).map(p=>p.text||"").join("").trim();
    if(!answer)throw new Error("Empty AI response");
    res.status(200).json({answer,sources,updatedAt:sportsData?.updatedAt||null});
  }catch(e){console.error(e);res.status(500).json({error:"حدث خطأ داخلي. حاول مرة أخرى."})}
};