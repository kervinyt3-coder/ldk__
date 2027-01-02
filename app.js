
"use strict";
const SUBJECTS=[
["Mathematics",89],["English",93],["Chemistry",82.3],["Physics",90.5],
["Biology and Health Sciences",92],["French",70.3],["Kinyarwanda",80.5],
["History and Citizenship",92],["Kiswahili",54.7],["Entrepreneurship",92.8],
["Geography and Environment",66.7],["ICT",90],
["Physical Education and Sports",94],["Religion and Ethics",86.5],
["Music, Dance and Drama",55]
];
const DAYS=["Monday","Tuesday","Wednesday","Thursday","Friday"];
const STORE="ldk-premium-v2";
const fresh=()=>({
 version:3,term:"Term 1",weekday:180,weekend:300,theme:"auto",fridayModeEnabled:true,
 marks:Object.fromEntries(SUBJECTS.map(([n,m])=>[n,{"Term 1":m,"Term 2":null,"Term 3":null}])),
 assignments:[],timetable:{},study:{},pin:null,
 widgets:{average:true,target:true,assignments:true,streak:true},completedDays:{},
 termDates:{"Term 1":{start:"",end:""},"Term 2":{start:"",end:""},"Term 3":{start:"",end:""}},focusSettings:{focus:25,short:5,long:15},focusHistory:[],focusCycle:0
});
let data=fresh(),db,timer=null,seconds=0,sessionStart=0,undoData=null;
let focusRemaining=1500,focusPhase="focus",focusRunning=false,focusPaused=false,focusCycle=0,focusDeadline=0;

const $=id=>document.getElementById(id);
const safe=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const key=()=>new Date().toLocaleDateString("en-CA");
const today=()=>new Date().getDay();
const rwandaClock=()=>{const parts=new Intl.DateTimeFormat("en-US",{timeZone:"Africa/Kigali",weekday:"short",hour:"2-digit",hourCycle:"h23"}).formatToParts(new Date());return {day:parts.find(p=>p.type==="weekday")?.value,hour:Number(parts.find(p=>p.type==="hour")?.value??0)};};
const isFridayRestTime=()=>{const t=rwandaClock();return t.day==="Fri"&&t.hour>=17&&data.fridayModeEnabled!==false;};
const mode=()=>{const t=rwandaClock();return isFridayRestTime()?"friday":t.day==="Sat"||t.day==="Sun"?"weekend":"weekday";};
const target=()=>mode()==="friday"?0:mode()==="weekend"?data.weekend:data.weekday;

function openDB(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open("LDKPremiumDatabase",3);
  req.onupgradeneeded=()=>{
   const d=req.result;
   if(!d.objectStoreNames.contains("app"))d.createObjectStore("app");
   if(!d.objectStoreNames.contains("books"))d.createObjectStore("books",{keyPath:"id"});
  };
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error);
 });
}
async function load(){
 try{
  db=await openDB();
  window.ldkDatabase=db;
  const value=await new Promise((resolve,reject)=>{
   const r=db.transaction("app").objectStore("app").get(STORE);
   r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
  });
  if(value){
   data={...fresh(),...value};
   data.theme=({weekday:"ldk-premium",friday:"midnight",weekend:"deepsea"}[data.theme]||data.theme);
   data.marks={...fresh().marks,...value.marks};
   data.widgets={...fresh().widgets,...value.widgets};
   data.completedDays={...fresh().completedDays,...(value.completedDays||{})};
   data.focusSettings={...fresh().focusSettings,...(value.focusSettings||{})};
   data.focusHistory=Array.isArray(value.focusHistory)?value.focusHistory:[];
   focusCycle=Math.max(0,Math.min(4,Number(value.focusCycle)||0));
   if(![25,40,50,60].includes(Number(data.focusSettings.focus)))data.focusSettings.focus=25;
   if(![5,10].includes(Number(data.focusSettings.short)))data.focusSettings.short=5;
   if(![15,20,30].includes(Number(data.focusSettings.long)))data.focusSettings.long=15;
  }
  $("databaseStatus").textContent="IndexedDB connected · Local storage active";
 }catch(e){
  $("databaseStatus").textContent="Database unavailable. Changes may not persist.";
  console.error(e);
 }
 focusRemaining=focusMinutes()*60;
 populate();renderAll();
  if(data.pin){$("lockLoading").hidden=true;$("lockEntry").hidden=false;$("lockScreen").style.display="grid";}
  else{$("lockScreen").style.display="none";}
  document.documentElement.classList.remove("app-booting");
  if(data.pin)setTimeout(()=>$("unlockPin")?.focus(),80);
}
async function persist(){
 if(!db)return;
 $("saveStatus").textContent="● Saving...";
 await new Promise((resolve,reject)=>{
  const tx=db.transaction("app","readwrite");
  tx.objectStore("app").put(data,STORE);
  tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
 });
 $("saveStatus").textContent="● Saved";
}
function snapshot(){
 undoData=JSON.stringify(data);
}
async function saveChange(){
 await persist();renderAll();
}
function go(id,button){
 document.querySelectorAll(".view").forEach(x=>x.classList.remove("active"));
 $(id).classList.add("active");
 document.querySelectorAll("aside button").forEach(x=>x.classList.remove("active"));
 button.classList.add("active");
 renderAll();
}
function populate(){
 const subjectOptions=SUBJECTS.map(([name])=>`<option value="${safe(name)}">${safe(name)}</option>`).join("");
 for(const id of ["aSubject","studySubject","bookSubject","quickSubject"]){
  const el=$(id); if(!el) continue;
  const previous=el.value;
  el.replaceChildren();
  if(id==="aSubject"||id==="quickSubject"){
   const placeholder=document.createElement("option");
   placeholder.value=""; placeholder.textContent="Choose a subject"; placeholder.disabled=true; placeholder.selected=true;
   el.appendChild(placeholder);
  }
  el.insertAdjacentHTML("beforeend",subjectOptions);
  if(previous && SUBJECTS.some(([name])=>name===previous)) el.value=previous;
  else if(id==="studySubject"||id==="bookSubject") el.selectedIndex=0;
  el.disabled=false;
  el.style.pointerEvents="auto";
 }
 if($("bookFilter"))$("bookFilter").innerHTML='<option value="">All subjects</option>'+subjectOptions;
}
function grade(n){
 if(n===null||n===undefined)return "—";
 if(n>=80)return "A";if(n>=70)return "B";if(n>=60)return "C";
 if(n>=50)return "S";return "D";
}
function average(name,term){
 const a=data.assignments.filter(x=>x.subject===name&&x.term===term&&x.score!==null);
 if(a.length){
  const total=a.reduce((s,x)=>s+x.max,0);
  return total?100*a.reduce((s,x)=>s+x.score,0)/total:null;
 }
 return data.marks[name]?.[term]??null;
}
function currentAverage(term){
 const values=SUBJECTS.map(s=>average(s[0],term)).filter(v=>v!==null);
 return values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
}
function applyTheme(){
 const todayMode=mode();
 const theme=data.theme==="auto"?(todayMode==="friday"?"midnight":todayMode==="weekend"?"deepsea":"ldk-premium"):data.theme;
 // Keep the Friday layout mode separate from the selected colour palette.
 document.body.className=[todayMode==="friday"?"friday":"",theme].filter(Boolean).join(" ");
}
function studyToday(){return data.study[key()]||0}
function streak(){
 let count=0,d=new Date();
 if(d.getDay()===5)d.setDate(d.getDate()-1);
 while(true){
  if(d.getDay()===5){d.setDate(d.getDate()-1);continue}
  const k=d.toLocaleDateString("en-CA");
  if((data.study[k]||0)>0||data.completedDays?.[k]){count++;d.setDate(d.getDate()-1)}
  else break;
 }
 return count;
}

function renderAll(){
 const todayKey=key();
 applyTheme();
 const now=new Date();
 const hour=now.getHours();
 $("greeting").textContent=data.completedDays?.[key()]?"Good night, Kervin!":hour<5?"Good night, Kervin!":hour<12?"Good morning, Kervin!":hour<17?"Good afternoon, Kervin!":hour<21?"Good evening, Kervin!":"Good night, Kervin!";
 $("today").textContent=now.toLocaleDateString(undefined,{weekday:"long",year:"numeric",month:"long",day:"numeric"});
 $("currentTerm").value=data.term;$("subjectTerm").value=data.term;$("aTerm").value=data.term;
 $("weekdayTarget").value=data.weekday;$("weekendTarget").value=data.weekend;
 $("themeChoice").value=data.theme;
 renderFridaySeal();
 const avg=currentAverage(data.term);
 $("average").textContent=avg===null?"—":avg.toFixed(1)+"%";
 $("termName").textContent=data.term;
 $("target").textContent=target()+" min";
 $("studyDone").textContent=studyToday()+" minutes completed";
 $("pending").textContent=data.assignments.filter(a=>a.score===null).length;
 $("streak").textContent=streak()+" days";
 $("progress").style.width=Math.min(100,studyToday()/Math.max(1,target())*100)+"%";
 $("progressLabel").textContent=studyToday()+" / "+target()+" minutes";

 const m=mode();
 const msg=m==="friday"?"You got nothin' to do here. Enjoy your evening!":m==="weekend"?"Weekend Revision Mode · Intensive revision. Prioritise exam subjects and weaker areas.":"School Revision Mode · Review today's classes and prepare for tomorrow.";
 $("modeMessage").textContent=msg;
 const isFridayEvening=isFridayRestTime();
 document.body.classList.toggle("friday",isFridayEvening);
 $("fridayHero").hidden=!isFridayEvening;
 $("fridayHero").style.display=isFridayEvening?"flex":"none";
 $("normalDashboard").hidden=isFridayEvening;
 $("completeDayButton").disabled=!!data.completedDays[key()];
 $("completionStatus").textContent=data.completedDays[key()]?"Today's programme marked complete.":"Not marked complete yet.";

 renderSubjects();renderAssignments();renderTimetable();renderAnalytics();renderCalendar();renderPlan();renderWidgets();renderFocusRoom();if(typeof renderLibrary==="function")renderLibrary();updateConnection();
}
function renderSubjects(){
 const term=$("subjectTerm").value;
 $("subjectRows").innerHTML=SUBJECTS.map(([name])=>{
  const n=average(name,term);
  return `<tr><td>${safe(name)}</td><td>${n===null?"—":n.toFixed(1)+"%"}</td><td>${grade(n)}</td><td><div class="bar"><div style="width:${n||0}%"></div></div></td></tr>`;
 }).join("");
}
$("assignmentForm").addEventListener("submit",async e=>{
 e.preventDefault();
 const subject=$("aSubject").value;
 if(!subject)return alert("Please choose a subject.");
 const max=Number($("aMax").value);
 const score=$("aScore").value===""?null:Number($("aScore").value);
 if(max<=0||!Number.isFinite(max))return alert("Enter a valid maximum mark.");
 if(score!==null&&(score<0||score>max))return alert("The score must be between zero and the maximum.");
 snapshot();
 data.assignments.push({id:crypto.randomUUID(),subject,term:data.term,name:$("aName").value,max,score,due:$("aDate").value});
 e.target.reset();$("aSubject").value="";$("aTerm").value=data.term;await saveChange();
});
async function deleteAssignment(id){
 snapshot();data.assignments=data.assignments.filter(a=>a.id!==id);await saveChange();
}
async function gradeAssignment(id){
 const a=data.assignments.find(x=>x.id===id);if(!a)return;
 const v=prompt("Enter marks earned out of "+a.max,a.score??"");
 if(v===null)return;
 const n=Number(v);if(!Number.isFinite(n)||n<0||n>a.max)return alert("Invalid score.");
 snapshot();a.score=n;await saveChange();
}
function renderAssignments(){
 $("assignmentRows").innerHTML=data.assignments.map(a=>`<tr>
 <td>${safe(a.name)}</td><td>${safe(a.subject)}</td><td>${safe(a.term)}</td>
 <td>${a.score===null?"Pending":a.score+"/"+a.max}</td><td>${safe(a.due||"—")}</td>
 <td><button onclick="gradeAssignment('${a.id}')">Grade</button> <button class="danger" onclick="deleteAssignment('${a.id}')">×</button></td></tr>`).join("");
 const upcoming=data.assignments.filter(a=>a.score===null).sort((a,b)=>(a.due||"9999").localeCompare(b.due||"9999")).slice(0,5);
 $("upcoming").innerHTML=upcoming.length?upcoming.map(a=>`<p>${safe(a.name)} · ${safe(a.subject)} · ${safe(a.due||"No date")}</p>`).join(""):"No pending assessments.";
}
function renderTimetable(){
 const day=$("daySelect").value,slots=data.timetable[day]||Array(9).fill("");
 const blocks=["Morning","After morning break","After lunch"];
 $("timetableSlots").innerHTML=blocks.map((b,i)=>`<h3>${b}</h3>`+
 slots.slice(i*3,i*3+3).map((v,j)=>`<div class="slot"><span class="small">Period ${i*3+j+1}</span><select class="lesson"><option value="">Choose subject</option>${SUBJECTS.map(s=>`<option ${v===s[0]?"selected":""}>${safe(s[0])}</option>`).join("")}</select></div>`).join("")).join("");
}
async function saveTimetable(){
 snapshot();data.timetable[$("daySelect").value]=[...document.querySelectorAll(".lesson")].map(x=>x.value);await saveChange();alert("Timetable saved.");
}
function renderPlan(){
 const national=["Mathematics","English","Chemistry","Physics","Biology and Health Sciences","Kinyarwanda","History and Citizenship","Entrepreneurship","Geography and Environment"];
 const weekdayNames=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
 const dayName=weekdayNames[new Date().getDay()];
 const weekend=dayName==="Saturday"||dayName==="Sunday";
 const totalMinutes=weekend?data.weekend:data.weekday;
 // The planner deliberately uses Term 1 marks, even when another term is selected.
 const markFor=name=>average(name,"Term 1");
 const byNeed=(a,b)=>(markFor(a)??55)-(markFor(b)??55);
 const examSubjects=national.slice().sort(byNeed);
 const supportingSubjects=SUBJECTS.map(x=>x[0]).filter(x=>!national.includes(x)).sort(byNeed);
 const dayIndex=new Date().getDay();
 // Two national-exam subjects every weekday (three on weekends), rotating through all nine.
 const examCount=weekend?3:2;
 const start=(dayIndex===0?4:dayIndex===6?2:(dayIndex-1)*2)%examSubjects.length;
 const chosen=[];
 for(let i=0;i<examCount;i++)chosen.push(examSubjects[(start+i)%examSubjects.length]);
 // Add one supporting subject, with weaker Term 1 subjects appearing earlier in the rotation.
 chosen.push(supportingSubjects[(dayIndex+(weekend?1:0))%supportingSubjects.length]);
 const weights=chosen.map(name=>{
  const mark=markFor(name);
  const need=mark===null?1.35:Math.max(.35,(100-mark)/45);
  return need*(national.includes(name)?1.7:0.75);
 });
 const totalWeight=weights.reduce((a,b)=>a+b,0);
 let remaining=totalMinutes;
 const rows=chosen.map((name,i)=>{
  const mins=i===chosen.length-1?remaining:Math.max(20,Math.round((totalMinutes*weights[i]/totalWeight)/5)*5);
  remaining-=mins;
  const mark=markFor(name);
  const category=national.includes(name)?"National exam priority":"Supporting subject";
  const task=mark===null?"Build foundations and practise key questions":mark<60?"Relearn key concepts, then do guided practice":mark<75?"Strengthen weak topics and practise exam questions":"Maintain mastery with timed exam-style practice";
  return `<div class="plan-row"><span>◈ <b>${safe(name)}</b><small>${category} · Term 1: ${mark===null?"No mark recorded":mark.toFixed(1)+"%"} · ${task}</small></span><strong>${mins} min</strong></div>`;
 }).join("");
 $("dailyPlan").innerHTML=`<p class="small"><b>${dayName} plan</b> · ${examCount} of ${chosen.length} sessions are for the 9 national examination subjects. Priorities are calculated from Term 1 marks.</p>`+rows+`<p class="small">Total: ${totalMinutes} minutes. Revise actively: recall without notes, practise questions, then correct mistakes.</p>`;
 if($("focusDailyPlan"))$("focusDailyPlan").innerHTML=$("dailyPlan").innerHTML;
}

function renderAnalytics(){
 $("termComparison").innerHTML=["Term 1","Term 2","Term 3"].map(t=>{
  const n=currentAverage(t);
  return `<p>${t}: <b>${n===null?"No marks":n.toFixed(1)+"%"}</b></p><div class="bar"><div style="width:${n||0}%"></div></div>`;
 }).join("");
 const ordered=SUBJECTS.map(s=>[s[0],average(s[0],data.term)]).filter(x=>x[1]!==null).sort((a,b)=>a[1]-b[1]);
 $("performance").innerHTML=ordered.map(x=>`<p>${safe(x[0])} <b>${x[1].toFixed(1)}%</b></p>`).join("");
 let minutes=0;for(let i=0;i<7;i++){const d=new Date();d.setDate(d.getDate()-i);minutes+=data.study[d.toLocaleDateString("en-CA")]||0}
 $("weeklyReport").textContent="Recorded study time over the last seven days: "+minutes+" minutes.";
 const weak=ordered.slice(0,5);
 $("weakSubjects").innerHTML=weak.map(x=>`<p>${safe(x[0])}: <b>${x[1].toFixed(1)}%</b></p>`).join("")||"No marks recorded yet.";
}
function renderCalendar(){
 $("termDates").innerHTML=["Term 1","Term 2","Term 3"].map(t=>`<h3>${t}</h3>
 <div class="row"><div><label>Start date</label><input type="date" id="${t.replace(" ","")}_start" value="${data.termDates[t].start}"></div>
 <div><label>End date</label><input type="date" id="${t.replace(" ","")}_end" value="${data.termDates[t].end}"></div></div>`).join("");
 const items=data.assignments.filter(a=>a.due).sort((a,b)=>a.due.localeCompare(b.due));
 $("calendarItems").innerHTML=items.length?items.map(a=>`<p>${safe(a.due)} · ${safe(a.name)} (${safe(a.subject)})</p>`).join(""):"No dated assignments.";
}
async function saveTermDates(){
 snapshot();
 for(const t of ["Term 1","Term 2","Term 3"]){
  const id=t.replace(" ","");
  const start=$(id+"_start").value,end=$(id+"_end").value;
  if(start&&end&&end<start)return alert("A term end date cannot be before its start date.");
  data.termDates[t]={start,end};
 }
 const now=key();
 const found=["Term 1","Term 2","Term 3"].find(t=>data.termDates[t].start&&data.termDates[t].end&&now>=data.termDates[t].start&&now<=data.termDates[t].end);
 if(found)data.term=found;
 await saveChange();
}
async function saveSettings(){
 snapshot();data.term=$("currentTerm").value;
 data.weekday=Math.max(0,Number($("weekdayTarget").value)||180);
 data.weekend=Math.max(0,Number($("weekendTarget").value)||300);
 data.theme=$("themeChoice").value;await saveChange();
}
function renderFridaySeal(){
 const enabled=data.fridayModeEnabled!==false;
 const isFriday=new Date().getDay()===5;
 $("fridaySealStatus").textContent=enabled
  ?(isFriday?"The seal is intact. Friday Mode is active. You may break it today.":"The seal is intact. Breaking it is available on Fridays only.")
  :"The seal is broken. Friday Mode is disabled.";
 $("fridaySealButton").textContent=enabled?"Break the seal":"Restore Friday Mode";
 $("fridaySealButton").disabled=enabled&&!isFriday;
 $("fridaySealButton").title=enabled&&!isFriday?"You can only break the seal on Friday.":"";
 $("fridaySealButton").classList.toggle("danger",enabled);
}
function requestFridayModeChange(){
 if(data.fridayModeEnabled===false){
  if(!confirm("Restore the Friday seal and protect your Friday evenings again?"))return;
  snapshot();data.fridayModeEnabled=true;saveChange();return;
 }
 if(new Date().getDay()!==5){
  alert("The seal can only be broken on Friday.");
  return;
 }
 $("sealModal").hidden=false;
}
function cancelFridaySeal(){$("sealModal").hidden=true}
async function confirmFridaySeal(){
 if(new Date().getDay()!==5){
  $("sealModal").hidden=true;
  renderFridaySeal();
  alert("The seal can only be broken on Friday.");
  return;
 }
 const modal=$("sealModal");
 if(modal.classList.contains("seal-breaking"))return;
 modal.classList.add("seal-breaking");
 const accept=modal.querySelector(".danger");
 if(accept)accept.disabled=true;
 await new Promise(resolve=>setTimeout(resolve,1050));
 snapshot();data.fridayModeEnabled=false;modal.hidden=true;modal.classList.remove("seal-breaking");
 if(accept)accept.disabled=false;
 await saveChange();renderFridaySeal();
}
function renderWidgets(){
 $("widgetOptions").innerHTML=Object.entries(data.widgets).map(([k,v])=>`<label><input style="width:auto" type="checkbox" data-widget-option="${k}" ${v?"checked":""}> ${k}</label>`).join("");
 document.querySelectorAll("[data-widget]").forEach(el=>{
  el.classList.toggle("hidden-widget",!data.widgets[el.dataset.widget]);
 });
}
async function saveWidgets(){
 snapshot();document.querySelectorAll("[data-widget-option]").forEach(x=>data.widgets[x.dataset.widget]=x.checked);
 await saveChange();
}
async function setPin(){
 const p=$("newPin").value;
 if(!/^\d{4}$/.test(p))return alert("Choose exactly four digits.");
 snapshot();data.pin=p;$("newPin").value="";await saveChange();alert("Welcome PIN saved. It is a decorative opening screen, not a security feature.");
}
async function removePin(){
 if(!data.pin)return alert("No welcome PIN is set.");
 if(!confirm("Remove the welcome PIN screen?"))return;
 snapshot();data.pin=null;await saveChange();
}
function unlock(){
 const screen=$("lockScreen");
 if($("unlockPin").value===data.pin){
  $("unlockPin").value="";$("lockError").textContent="";
  screen.classList.add("pin-unlocking");
  document.body.classList.add("ldk-entering");
  setTimeout(()=>{screen.style.display="none";screen.classList.remove("pin-unlocking");document.body.classList.remove("ldk-entering");},720);
 }else{$("lockError").textContent="That PIN doesn't match. Try again.";$("unlockPin").select();}
}
async function undo(){
 if(!undoData)return alert("Nothing to undo.");
 data=JSON.parse(undoData);undoData=null;await persist();renderAll();alert("Last change restored.");
}
function backup(){
 const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});
 const a=document.createElement("a");a.href=URL.createObjectURL(blob);
 a.download="LDK-S3-Premium-Backup.json";a.click();URL.revokeObjectURL(a.href);
}
async function restore(){
 const f=$("restoreFile").files[0];if(!f)return alert("Choose a backup file.");
 try{
  const v=JSON.parse(await f.text());
  if(!v.marks||!Array.isArray(v.assignments)||!v.timetable)throw Error();
  snapshot();data={...fresh(),...v};await saveChange();alert("Backup restored.");
 }catch(e){alert("Invalid backup file.");}
}
function focusMinutes(){return Number(data.focusSettings?.focus)||25}
function focusDuration(){return focusPhase==="focus"?focusMinutes():focusPhase==="short"?Number(data.focusSettings?.short)||5:Number(data.focusSettings?.long)||15}
function clockText(total){const m=Math.floor(total/60),s=total%60;return String(m).padStart(2,"0")+":"+String(s).padStart(2,"0")}
function todayFocusSessions(){return data.focusHistory.filter(x=>x.date===key()&&x.type==="focus")}
function renderFocusRoom(){
 if(!$('timer'))return;
 const settings=data.focusSettings||{focus:25,short:5,long:15};
 $('focusDuration').value=String(settings.focus);$('shortBreakDuration').value=String(settings.short);$('longBreakDuration').value=String(settings.long);
 renderFocusGuide();
 $('timer').textContent=clockText(focusRemaining);
 $('phaseLabel').textContent=focusPhase==="focus"?"FOCUS":focusPhase==="short"?"SHORT BREAK":"LONG BREAK";
 $('focusMode').textContent=focusPhase==="focus"?"FOCUS SESSION":focusPhase==="short"?"SHORT RESET":"LONG RESET";
 $('cycleLabel').textContent=`Cycle ${Math.min(focusCycle+1,4)} of 4`;
 $('startButton').disabled=mode()==="friday"||focusRunning;
 $('startButton').textContent=focusRunning?"Running…":focusPaused?"Resume":focusPhase==="focus"?"Start focus":`Start ${focusPhase} break`;
 $('pauseButton').disabled=!focusRunning;$('pauseButton').textContent=focusPaused?"Resume":"Pause";
 $('timerStatus').textContent=mode()==="friday"?"Friday Mode is protecting your evening.":focusRunning?"Session in progress · Stay with one task.":focusPaused?"Paused · Resume whenever you're ready.":focusPhase==="focus"?"Ready when you are.":"Your break is ready when you are.";
 $('focusRing').classList.toggle('is-break',focusPhase!=="focus");
 const sessions=todayFocusSessions();$('focusTotal').textContent=studyToday()+" min";$('focusSessions').textContent=sessions.length;
 $('focusProgress').style.width=(Math.min(focusCycle,4)/4*100)+"%";$('focusProgressLabel').textContent=`${Math.min(focusCycle,4)} of 4 focus sessions completed`;
 $('longBreakButton').disabled=focusCycle<4||focusRunning||mode()==="friday";$('longBreakButton').textContent=focusCycle>=4?`Start long break · ${settings.long} min`:"Long break · Locked";
 $('breakStatus').textContent=focusCycle>=4?"UNLOCKED":"SHORT BREAK";$('breakMessage').textContent=focusCycle>=4?"Four focus sessions completed. Your long break is unlocked.":"A short reset follows each completed focus session.";
 const history=data.focusHistory.slice().reverse().slice(0,6);
 $('focusHistory').innerHTML=history.length?history.map(x=>`<div class="focus-history-row"><div><b>${safe(x.subject||"Study session")}</b><span>${safe(x.date||"")} · ${safe(x.time||"")}</span></div><strong>${x.minutes} min</strong></div>`).join(""):'<p class="small">Completed sessions will appear here.</p>';
}
function renderFocusGuide(){
 const subject=$("studySubject")?.value;
 if(!subject||!data)return;
 const term="Term 1";
 const nationalExamSubjects=["Mathematics","English","Chemistry","Physics","Biology and Health Sciences","Kinyarwanda","History and Citizenship","Entrepreneurship","Geography and Environment"];
 const isNationalExamSubject=nationalExamSubjects.includes(subject);
 const mark=average(subject,term);
 const pending=data.assignments.filter(x=>x.subject===subject&&x.score===null)
  .sort((a,b)=>(a.due||"9999").localeCompare(b.due||"9999"));
 const scored=data.assignments.filter(x=>x.subject===subject&&x.score!==null);
 const latest=pending[0];
 const pct=mark===null?null:Math.round(mark);
 let priority="BUILD CONSISTENCY",summary=`Use this session to strengthen one topic in ${subject}.`;
 if(latest){priority="UPCOMING WORK";summary=`Prepare for “${latest.name}” in ${subject}${latest.due?` · due ${latest.due}`:""}.`}
 else if(pct!==null&&pct<60){priority="REVISIT FOUNDATIONS";summary=`Your recorded ${term} average is ${pct}%. Focus on understanding a core idea and correcting one gap.`}
 else if(pct!==null&&pct>=80){priority="EXTEND YOUR LEARNING";summary=`Your recorded ${term} average is ${pct}%. Practise applying what you know to a more challenging example.`}
 else if(pct!==null){priority="STRENGTHEN MASTERY";summary=`Your recorded ${term} average is ${pct}%. Consolidate the key ideas and practise retrieval.`}
 $("guidePriority").textContent=(isNationalExamSubject?"NATIONAL EXAM · ":"SUPPORTING · ")+priority;
 $("guideSummary").textContent=summary+(isNationalExamSubject?" This is one of your nine national examination subjects, so it receives priority in the daily plan.":" This subject supports your wider academic progress; the nine national examination subjects remain the main focus.");
 const steps=latest?[
  `Write down what the assessment “${latest.name}” covers.`,
  "Review the relevant textbook notes and worked examples.",
  "Attempt practice questions without looking at the answers.",
  "Check your work and note one point to revisit."
 ]:[
  "Choose one lesson topic or learning objective.",
  "Read the relevant notes or textbook section actively.",
  "Close your notes and explain the main idea from memory.",
  "Try a few questions and record what to review next."
 ];
 $("guideSteps").innerHTML=steps.map(x=>`<li>${safe(x)}</li>`).join("");
 $("guideTask").textContent=latest?`Next assessment: ${latest.name}${latest.due?` · Due ${latest.due}`:""}`:`${scored.length} graded assessment${scored.length===1?"":"s"} recorded for this subject in total.`;
}
async function updateFocusSettings(){
 if(focusRunning){alert("Pause the current session before changing timer settings.");renderFocusRoom();return;}
 snapshot();data.focusSettings={focus:Number($('focusDuration').value),short:Number($('shortBreakDuration').value),long:Number($('longBreakDuration').value)};
 if(!focusPaused){focusPhase="focus";focusRemaining=focusMinutes()*60;}
 await persist();renderFocusRoom();
}
function startTimer(){
 if(mode()==="friday"||focusRunning)return;
 if(focusRemaining<=0)focusRemaining=focusDuration()*60;
 focusRunning=true;focusPaused=false;focusDeadline=Date.now()+focusRemaining*1000;
 $('startButton').disabled=true;$('pauseButton').disabled=false;renderFocusRoom();
 timer=setInterval(()=>{
  focusRemaining=Math.max(0,Math.ceil((focusDeadline-Date.now())/1000));$('timer').textContent=clockText(focusRemaining);
  if(focusRemaining<=0)finishFocusPhase();
 },250);
}
function pauseTimer(){
 if(!focusRunning)return;
 focusRemaining=Math.max(0,Math.ceil((focusDeadline-Date.now())/1000));clearInterval(timer);timer=null;focusRunning=false;focusPaused=true;renderFocusRoom();
}
function resetTimer(){
 if(timer)clearInterval(timer);timer=null;focusRunning=false;focusPaused=false;focusPhase="focus";focusRemaining=focusMinutes()*60;renderFocusRoom();
}
async function finishFocusPhase(){
 if(timer)clearInterval(timer);timer=null;focusRunning=false;focusPaused=false;focusRemaining=0;
 if(focusPhase==="focus"){
  const minutes=focusMinutes(),subject=$('studySubject').value;
  snapshot();data.study[key()]=(data.study[key()]||0)+minutes;
  data.focusHistory.push({type:"focus",subject,minutes,date:key(),time:new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}),completedAt:Date.now()});
  focusCycle++;data.focusCycle=focusCycle;
  if(data.focusHistory.length>200)data.focusHistory=data.focusHistory.slice(-200);
  focusPhase=focusCycle>=4?"long":"short";focusRemaining=focusDuration()*60;
  await persist();renderAll();
  notifyFocus("Focus session complete",focusCycle>=4?"Four sessions completed. Your long break is unlocked.":"Great work. Your short break is ready.");
 }else{
  const wasLong=focusPhase==="long";
  if(wasLong){focusCycle=0;data.focusCycle=0;}
  focusPhase="focus";focusRemaining=focusMinutes()*60;renderFocusRoom();
  notifyFocus("Break complete", "Your next focus session is ready when you are.");
  await persist();
 }
}
function startBreak(kind){
 if(focusRunning||mode()==="friday")return;
 if(kind==="long"&&focusCycle<4)return;
 focusPhase=kind;focusRemaining=focusDuration()*60;focusPaused=false;startTimer();
}
function notifyFocus(title,body){if("Notification" in window&&Notification.permission==="granted"&&document.visibilityState!=="visible")new Notification(title,{body});}
async function toggleFocusFullscreen(){
 const el=$("study");
 try{
  if(!document.fullscreenElement){
   if(!el.requestFullscreen)throw new Error("Fullscreen API unavailable");
   await el.requestFullscreen();
  }else await document.exitFullscreen();
 }catch(e){$("timerStatus").textContent="Fullscreen is not available in this browser.";}
}
document.addEventListener("fullscreenchange",()=>{
 const button=$("fullscreenButton");
 if(button)button.textContent=document.fullscreenElement?"⤢ Exit fullscreen":"⛶ Enter fullscreen";
});
async function enableNotifications(){
 if(!("Notification"in window))return alert("Notifications are not supported by this browser.");
 const p=await Notification.requestPermission();
 if(p==="granted")new Notification("LDK S3",{body:"Desktop notifications are enabled."});
}
function searchApp(q){
 if(!q)return;
 const result=SUBJECTS.filter(s=>s[0].toLowerCase().includes(q.toLowerCase()));
 $("searchBox").title=result.map(s=>s[0]).join(", ");
}
function openSearch(){
 const q=$("searchBox").value.trim().toLowerCase();if(!q)return;
 const match=SUBJECTS.find(s=>s[0].toLowerCase().includes(q));
 if(match){go("subjects",document.querySelector('[data-view="subjects"]'));$("subjectTerm").value=data.term;renderSubjects();}
 else{
  const a=data.assignments.find(x=>x.name.toLowerCase().includes(q));
  if(a)go("assignments",document.querySelector('[data-view="assignments"]'));
  else alert("No matching subject or assignment found.");
 }
}
document.addEventListener("keydown",e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){
  e.preventDefault();$("searchBox").focus();
 }
});

// Daily completion and compact Friday assignment capture.
async function completeDay(){
 if(mode()==="friday")return;
 if(!confirm("Mark today's programme as complete? Unfinished assignments will remain saved."))return;
 snapshot();data.completedDays=data.completedDays||{};data.completedDays[key()]=true;await saveChange();
 $("greeting").textContent="Good night, Kervin!";
}
function openQuickAssignment(){$("quickAssignment").hidden=false;$("quickName").focus()}
function closeQuickAssignment(){$("quickAssignment").hidden=true}
async function saveQuickAssignment(){
 const name=$("quickName").value.trim();if(!name)return alert("Enter an assignment name.");
 snapshot();data.assignments.push({id:crypto.randomUUID(),subject:$("quickSubject").value,term:data.term,name,max:1,score:null,due:$("quickDate").value});
 $("quickName").value="";$("quickDate").value="";closeQuickAssignment();await saveChange();
}
function updateConnection(){
 const el=$("connectionStatus");
 if(el){
  const online=navigator.onLine;
  el.textContent=online?"● Online":"● Offline";
  el.title=online?"Internet connection available":"No internet connection — locally cached app may still work";
  el.classList.toggle("is-offline",!online);
  el.classList.toggle("is-online",online);
 }
 if(typeof checkOfflineReadiness==="function")checkOfflineReadiness();
}
async function checkOfflineReadiness(){
 const summary=$("offlineSummary"),badge=$("offlineBadge"),checks=$("offlineChecks");
 if(!summary||!badge||!checks)return;
 const required=["./","./index.html","./styles.css","./app.js","./focus3.js","./library.js","./manifest.json","./assets/ldk-mark.svg"];
 let cached=0,controlled=!!navigator.serviceWorker?.controller,registrationActive=false,storageText="Browser storage estimate unavailable",storageOK=true;
 try{
  const reg=await navigator.serviceWorker?.getRegistration();
  registrationActive=!!reg?.active;
 }catch(error){}
 try{
  const results=await Promise.all(required.map(async file=>{
   try{return !!(await caches.match(new URL(file,location.href).href,{ignoreSearch:true}));}
   catch(error){return false;}
  }));
  cached=results.filter(Boolean).length;
 }catch(error){}
 try{
  if(navigator.storage?.estimate){
   const e=await navigator.storage.estimate(),used=e.usage||0,quota=e.quota||0;
   storageText=quota?Math.round(used/1048576)+" MB used · "+Math.round(quota/1048576)+" MB available quota":"Estimate unavailable";
   storageOK=!!quota&&used<quota*.95;
  }
 }catch(error){storageOK=false;}
 const filesOK=cached===required.length;
 const ready=controlled&&registrationActive&&filesOK;
 const rows=[
  ["Internet",navigator.onLine?"Connected":"Offline",navigator.onLine],
  ["Service worker",controlled?"Controlling this page":registrationActive?"Active — reload once":"Not active",controlled],
  ["Core app files",cached+" / "+required.length+" cached",filesOK],
  ["Device storage",storageText,storageOK]
 ];
 checks.innerHTML=rows.map(([label,value,ok])=>'<div class="offline-check"><span class="check-dot '+(ok?"good":"pending")+'"></span><span>'+label+'</span><b>'+value+'</b></div>').join("");
 summary.textContent=ready?"Offline-ready: the app shell is cached. Your saved records and imported books remain in this browser on this device.":"Not fully verified yet. Stay online, open the app once, then check again. A service-worker update may need one reload.";
 badge.textContent=ready?"Offline ready":"Setup incomplete";
 badge.className="status-pill "+(ready?"ready":"pending");
 return {ready,cached,total:required.length,controlled,registrationActive,storageOK};
}
window.addEventListener("online",updateConnection);
window.addEventListener("offline",updateConnection);
if("serviceWorker" in navigator)navigator.serviceWorker.addEventListener("controllerchange",updateConnection);
if("serviceWorker" in navigator && location.protocol!=="file:"){
 window.addEventListener("load",async()=>{
  try{
   const registration=await navigator.serviceWorker.register("./sw.js");
   await registration.update().catch(()=>{});
   if(!navigator.serviceWorker.controller){
    await new Promise(resolve=>{
     const timeout=setTimeout(resolve,2500);
     navigator.serviceWorker.addEventListener("controllerchange",()=>{clearTimeout(timeout);resolve();},{once:true});
    });
   }
   updateConnection();
  }catch(error){console.warn("PWA service worker registration failed",error);updateConnection();}
 });
}

load();
