/* LDK Focus Room 3.0 — daily subject sessions */
(function(){
 const EXAM=["Mathematics","English","Chemistry","Physics","Biology and Health Sciences","Kinyarwanda","History and Citizenship","Entrepreneurship","Geography and Environment"];
 let tickHandle=null,activeId=null;
 function todayPlan(){return data.focusPlans&&data.focusPlans[key()];}
 function sessionById(id){const p=todayPlan();return p&&p.sessions.find(s=>s.id===id);}
 function remaining(s){
  const elapsed=(s.elapsedSeconds||0)+(s.status==="running"?Math.max(0,Math.floor((Date.now()-(s.startedAt||Date.now()))/1000)):0);
  return Math.max(0,s.minutes*60-elapsed);
 }
 function makePlan(){
  data.focusPlans=data.focusPlans||{};
  const date=key();
  if(data.focusPlans[date])return data.focusPlans[date];
  const day=new Date().getDay(),weekend=day===0||day===6;
  const count=weekend?4:3;
  const start=day===0?6:day===6?3:(day-1)*3;
  const names=Array.from({length:count},(_,i)=>EXAM[(start+i)%EXAM.length]);
  const total=weekend?Number(data.weekend)||0:Number(data.weekday)||0;
  const weights=names.map(n=>{const m=average(n,"Term 1");return 1+Math.max(0,100-(m===null?55:m))/45;});
  const sum=weights.reduce((a,b)=>a+b,0);
  const mins=weights.map(w=>Math.floor((total*w/sum)/5)*5);
  let left=total-mins.reduce((a,b)=>a+b,0);
  for(let i=0;left>=5;i=(i+1)%mins.length){mins[i]+=5;left-=5;}
  if(left)mins[mins.length-1]+=left;
  const plan={date:date,sessions:names.map((n,i)=>({id:date+"-"+i,subject:n,minutes:mins[i],elapsedSeconds:0,status:"pending",startedAt:null,completedAt:null}))};
  data.focusPlans[date]=plan;
  persist().catch(console.error);
  return plan;
 }
 function renderSessions(){
  const plan=makePlan();
  const dayName=new Date().toLocaleDateString(undefined,{weekday:"long"});
  const completed=plan.sessions.filter(s=>s.status==="completed").length;
  const cards=plan.sessions.map(s=>{
   const mark=average(s.subject,"Term 1");
   const task=mark===null?"Build foundations and practise questions":mark<60?"Revisit core concepts, then practise":mark<75?"Strengthen weak topics and exam technique":"Maintain mastery with exam-style practice";
   const status=s.status==="completed"?"COMPLETED":s.status==="running"?"RUNNING":s.status==="paused"?"PAUSED":"READY";
   let actions="";
   if(s.status==="completed")actions='<button disabled>Completed</button>';
   else if(s.status==="running")actions='<button onclick="pauseSubjectSession(\''+s.id+'\')">Pause</button><button class="primary" onclick="completeSubjectSession(\''+s.id+'\')">Complete</button>';
   else actions='<button class="primary" onclick="startSubjectSession(\''+s.id+'\')">'+(s.status==="paused"?"Resume":"Start session")+'</button><button onclick="completeSubjectSession(\''+s.id+'\')">Complete</button>';
   return '<article class="revision-session '+s.status+'"><div class="revision-session-top"><div><span class="status-pill">'+status+'</span><h4>'+safe(s.subject)+'</h4><p class="small">Term 1: '+(mark===null?"No mark":mark.toFixed(1)+"%")+' · '+task+'</p></div><strong class="revision-time">'+s.minutes+' min</strong></div><div class="revision-session-bottom"><span class="small">'+clockText(remaining(s))+' remaining</span><div class="revision-actions">'+actions+'</div></div></article>';
  }).join("");
  const intro='<p class="small"><b>'+dayName+' revision</b> · '+plan.sessions.length+' national-exam sessions · '+plan.sessions.reduce((n,s)=>n+s.minutes,0)+' planned minutes. Lower Term 1 marks receive more time.</p>';
  const footer='<p class="small">Completed: '+completed+'/'+plan.sessions.length+'. All nine exam subjects rotate through the weekly plan.</p>';
  $("dailyPlan").innerHTML=intro+cards+footer;
  if($("focusDailyPlan"))$("focusDailyPlan").innerHTML=intro+cards+footer;
 }
 function updateClock(){
  const plan=todayPlan();if(!plan)return;
  const active=plan.sessions.find(s=>s.status==="running");
  if(!active){activeId=null;return;}
  activeId=active.id;
  const left=remaining(active);
  $("timer").textContent=clockText(left);
  $("phaseLabel").textContent="SUBJECT SESSION";
  $("focusMode").textContent=active.subject.toUpperCase();
  $("timerStatus").textContent="Individual subject timer running · "+active.minutes+" minutes allocated.";
  const card=[...document.querySelectorAll(".revision-session")].find(el=>el.querySelector("h4")?.textContent===active.subject);
  const label=card?.querySelector(".revision-session-bottom .small");
  if(label)label.textContent=clockText(left)+" remaining";
  if(left<=0)completeSubjectSession(active.id);
 }
 window.renderPlan=renderSessions;
 const oldRenderFocusRoom=window.renderFocusRoom;
 window.renderFocusRoom=function(){oldRenderFocusRoom();renderSessions();updateClock();};
 window.startSubjectSession=async function(id){
  const plan=todayPlan();if(!plan||mode()==="friday")return;
  const chosen=sessionById(id);if(!chosen||chosen.status==="completed")return;
  plan.sessions.forEach(s=>{
   if(s.status==="running"&&s.id!==id){
    s.elapsedSeconds=Math.min(s.minutes*60,(s.elapsedSeconds||0)+Math.max(0,Math.floor((Date.now()-(s.startedAt||Date.now()))/1000)));
    s.status="paused";s.startedAt=null;
   }
  });
  chosen.status="running";chosen.startedAt=Date.now();activeId=id;
  if(tickHandle)clearInterval(tickHandle);
  await persist();renderSessions();updateClock();
  tickHandle=setInterval(updateClock,1000);
 };
 window.pauseSubjectSession=async function(id){
  const s=sessionById(id);if(!s||s.status!=="running")return;
  s.elapsedSeconds=Math.min(s.minutes*60,(s.elapsedSeconds||0)+Math.max(0,Math.floor((Date.now()-(s.startedAt||Date.now()))/1000)));
  s.status="paused";s.startedAt=null;activeId=null;
  if(tickHandle)clearInterval(tickHandle);tickHandle=null;
  await persist();renderSessions();updateClock();
 };
 window.completeSubjectSession=async function(id){
  const s=sessionById(id);if(!s||s.status==="completed")return;
  if(s.status==="running")s.elapsedSeconds=Math.min(s.minutes*60,(s.elapsedSeconds||0)+Math.max(0,Math.floor((Date.now()-(s.startedAt||Date.now()))/1000)));
  s.status="completed";s.startedAt=null;s.completedAt=Date.now();
  if(tickHandle)clearInterval(tickHandle);tickHandle=null;activeId=null;
  const minutes=Math.floor((s.elapsedSeconds||0)/60);
  if(minutes>0){
   snapshot();data.study[key()]=(data.study[key()]||0)+minutes;
   data.focusHistory.push({type:"focus",subject:s.subject,minutes:minutes,date:key(),time:new Date().toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}),completedAt:Date.now(),source:"daily-plan"});
   if(data.focusHistory.length>200)data.focusHistory=data.focusHistory.slice(-200);
  }
  await persist();renderAll();
  if(minutes>0)notifyFocus("Revision session completed",s.subject+" · "+minutes+" minutes recorded.");
 };
 // Recover a timer safely after a reload: preserve elapsed time, but pause it.
 const plan=makePlan();
 plan.sessions.forEach(s=>{
  if(s.status==="running"){
   s.elapsedSeconds=Math.min(s.minutes*60,(s.elapsedSeconds||0)+Math.max(0,Math.floor((Date.now()-(s.startedAt||Date.now()))/1000)));
   s.status="paused";s.startedAt=null;
  }
 });
 if(plan.sessions.length)persist().catch(console.error);
 // The individual cards own the timer; hide the legacy single-session controls.
 const style=document.createElement("style");
 style.textContent=".focus-console>.focus-actions,.focus-console>.focus-presets{display:none}.revision-session{padding:13px 0;border-bottom:1px solid var(--border)}.revision-session:last-child{border-bottom:0}.revision-session-top,.revision-session-bottom{display:flex;align-items:center;justify-content:space-between;gap:12px}.revision-session h4{font-size:15px;margin:8px 0 4px}.revision-session p{margin:4px 0}.revision-time{white-space:nowrap;color:var(--accent);font-size:17px}.revision-session-bottom{margin-top:10px;flex-wrap:wrap}.revision-actions{display:flex;gap:7px;flex-wrap:wrap}.revision-actions button{padding:7px 10px;font-size:12px}.revision-session.completed{opacity:.72}.revision-session.running{border-left:3px solid var(--accent);padding-left:11px}@media(max-width:560px){.revision-session-top{align-items:flex-start}.revision-actions{width:100%}.revision-actions button{flex:1}}";
 document.head.appendChild(style);
})();