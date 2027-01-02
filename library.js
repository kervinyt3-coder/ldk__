"use strict";
let libraryObjectUrls=[];
let currentLibraryBookId=null;
function libraryDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open("LDKPremiumDatabase",3);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function escapeLibrary(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function fileKind(b){const n=(b.name||"").toLowerCase(),t=(b.type||"").toLowerCase();return t.includes("pdf")||n.endsWith(".pdf")?"pdf":t.startsWith("image/")||/\.(jpg|jpeg|png|webp)$/.test(n)?"image":"office";}
function prettySize(bytes){if(!bytes)return "0 B";const u=["B","KB","MB","GB"];let n=bytes,i=0;while(n>=1024&&i<u.length-1){n/=1024;i++;}return n.toFixed(i?1:0)+" "+u[i];}
function libraryWrite(item){return libraryDB().then(db=>new Promise((resolve,reject)=>{const tx=db.transaction("books","readwrite");tx.objectStore("books").put(item);tx.oncomplete=()=>{db.close();resolve(item);};tx.onerror=()=>{const error=tx.error;db.close();reject(error);};}));}
async function updateLibraryBook(id,patch){const current=await findBook(id);if(!current)throw new Error("This library item could not be found.");return libraryWrite({...current,...patch});}
async function addLibraryFiles(){
 const input=document.getElementById("bookFiles"),files=[...input.files];if(!files.length)return alert("Choose at least one file.");
 const subject=document.getElementById("bookSubject").value,title=document.getElementById("bookTitle").value.trim(),folder=document.getElementById("bookFolder").value.trim(),tags=document.getElementById("bookTags").value.split(",").map(x=>x.trim()).filter(Boolean),allowed=["pdf","doc","docx","ppt","pptx","jpg","jpeg","png","webp"],accepted=files.filter(f=>allowed.includes(f.name.split(".").pop().toLowerCase()));
 if(!accepted.length)return alert("Choose a supported file: PDF, Word, PowerPoint or image.");
 const db=await libraryDB();let count=0;
 try{
  for(const file of accepted){
   const item={id:crypto.randomUUID(),name:file.name,title:title&&accepted.length===1?title:file.name.replace(/\.[^.]+$/,""),subject,folder,tags,type:file.type||file.name.split(".").pop().toLowerCase(),size:file.size,added:new Date().toISOString(),blob:file,progress:0,currentPage:0,totalPages:0,notes:""};
   await new Promise((res,rej)=>{const tx=db.transaction("books","readwrite");tx.objectStore("books").put(item);tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});count++;
  }
 }finally{db.close();}
 input.value="";document.getElementById("bookTitle").value="";document.getElementById("bookFolder").value="";document.getElementById("bookTags").value="";
 await renderLibrary();alert(count+" material(s) saved locally."+(count<files.length?" Unsupported files were skipped.":""));
}
async function getBooks(){const db=await libraryDB();try{return await new Promise((res,rej)=>{const r=db.transaction("books").objectStore("books").getAll();r.onsuccess=()=>res((r.result||[]).sort((a,b)=>(b.added||"").localeCompare(a.added||"")));r.onerror=()=>rej(r.error);});}finally{db.close();}}
async function renderLibrary(){
 const root=document.getElementById("libraryItems");if(!root)return;
 const q=(document.getElementById("bookSearch")?.value||"").trim().toLowerCase(),filter=document.getElementById("bookFilter")?.value||"",folderFilter=document.getElementById("bookFolderFilter")?.value||"",kindFilter=document.getElementById("bookTypeFilter")?.value||"",sort=document.getElementById("bookSort")?.value||"newest";
 let books=[];try{books=await getBooks();}catch(e){root.innerHTML='<p class="muted">Could not read the local library. Reload the app.</p>';return;}
 const subjects=[...new Set(books.map(b=>b.subject).filter(Boolean))].sort(),folders=[...new Set(books.map(b=>(b.folder||"").trim()).filter(Boolean))].sort();
 const subjectSel=document.getElementById("bookFilter"),oldSubject=subjectSel?.value||"";
 if(subjectSel){subjectSel.innerHTML='<option value="">All subjects</option>'+subjects.map(s=>'<option value="'+escapeLibrary(s)+'">'+escapeLibrary(s)+'</option>').join("");subjectSel.value=subjects.includes(oldSubject)?oldSubject:"";}
 const folderSel=document.getElementById("bookFolderFilter"),oldFolder=folderSel?.value||"";
 if(folderSel){folderSel.innerHTML='<option value="">All folders</option>'+folders.map(s=>'<option value="'+escapeLibrary(s)+'">'+escapeLibrary(s)+'</option>').join("");folderSel.value=folders.includes(oldFolder)?oldFolder:"";}
 const bytes=books.reduce((n,b)=>n+(b.size||0),0),inProgress=books.filter(b=>(b.progress||0)>0&&(b.progress||0)<100).length,stat=(id,v)=>{const e=document.getElementById(id);if(e)e.textContent=v;};
 stat("libraryTotal",books.length);stat("librarySubjects",subjects.length);stat("libraryInProgress",inProgress);stat("libraryStorage",prettySize(bytes));
 let shown=books.filter(b=>(!filter||b.subject===filter)&&(!folderFilter||(b.folder||"")===folderFilter)&&(!kindFilter||fileKind(b)===kindFilter)&&[b.title,b.name,b.subject,b.folder,...(b.tags||[]),b.notes].join(" ").toLowerCase().includes(q));
 shown.sort((a,b)=>sort==="oldest"?(a.added||"").localeCompare(b.added||""):sort==="title"?(a.title||a.name).localeCompare(b.title||b.name):sort==="largest"?(b.size||0)-(a.size||0):sort==="progress"?(b.progress||0)-(a.progress||0):(b.added||"").localeCompare(a.added||""));
 stat("libraryResultCount",shown.length+" of "+books.length+" materials");
 root.innerHTML=shown.length?shown.map(b=>{
  const k=fileKind(b),label=k==="pdf"?"PDF":k==="image"?"IMG":(b.name||"").toLowerCase().match(/\.(ppt|pptx)$/)?"PPT":"DOC",tags=(b.tags||[]).map(t=>'<span class="book-tag">'+escapeLibrary(t)+'</span>').join(""),progress=Math.max(0,Math.min(100,Number(b.progress)||0)),location=b.folder||"Unfiled";
  return '<article class="book-card"><div class="book-card-top"><span class="file-icon '+k+'">'+label+'</span><span class="book-size">'+prettySize(b.size||0)+'</span></div><h4>'+escapeLibrary(b.title||b.name)+'</h4><p class="book-filename">'+escapeLibrary(b.name)+'</p><div class="book-meta-line"><span class="book-subject">'+escapeLibrary(b.subject||"Unsorted")+'</span><span class="book-folder">'+escapeLibrary(location)+'</span></div><div class="book-tags">'+tags+'</div><div class="book-card-progress"><div><span>Reading progress</span><b>'+progress+'%</b></div><div class="reader-progress-track"><span style="width:'+progress+'%"></span></div></div><div class="book-actions"><button class="primary" onclick="openBook(\''+b.id+'\')">Open</button><button onclick="moveBook(\''+b.id+'\')">Move</button><button onclick="downloadBook(\''+b.id+'\')">Download</button><button class="danger" onclick="deleteBook(\''+b.id+'\')">Delete</button></div></article>';
 }).join(""):'<div class="library-empty"><div class="library-empty-icon">▤</div><h3>'+(books.length?"No matching materials":"Your bookshelf is ready")+'</h3><p class="muted">'+(books.length?"Try another search or filter.":"Add your first textbook, notes or presentation to get started.")+'</p></div>';
}
async function findBook(id){return (await getBooks()).find(b=>b.id===id);}
function revokeLibraryUrls(){for(const u of libraryObjectUrls)URL.revokeObjectURL(u);libraryObjectUrls=[];}
function updateReaderProgressPreview(){
 const current=Math.max(0,Number(document.getElementById("readerCurrentPage").value)||0),total=Math.max(0,Number(document.getElementById("readerTotalPages").value)||0),pct=total?Math.min(100,Math.round(current/total*100)):0;
 document.getElementById("readerProgressBar").style.width=pct+"%";document.getElementById("readerProgressLabel").textContent=total?("Page "+Math.min(current,total)+" of "+total+" · "+pct+"%"):"Enter the total page count to calculate progress";
}
async function openBook(id){
 const b=await findBook(id);if(!b)return;
 revokeLibraryUrls();currentLibraryBookId=id;
 const panel=document.getElementById("bookReader"),content=document.getElementById("readerContent"),kind=fileKind(b);
 document.getElementById("readerTitle").textContent=b.title||b.name;
 document.getElementById("readerMeta").textContent=[b.subject||"Unsorted",b.folder||"Unfiled",prettySize(b.size||0)].join(" · ");
 document.getElementById("readerNotes").value=b.notes||"";document.getElementById("readerNotesStatus").textContent="";
 document.getElementById("readerCurrentPage").value=b.currentPage??0;document.getElementById("readerTotalPages").value=b.totalPages||"";
 updateReaderProgressPreview();panel.hidden=false;document.body.classList.add("library-reader-open");content.replaceChildren();
 const url=URL.createObjectURL(b.blob);libraryObjectUrls.push(url);
 if(kind==="pdf"){
  const frame=document.createElement("iframe");frame.className="book-preview";frame.src=url+"#toolbar=1&navpanes=0&view=Fit&zoom=page-fit";frame.title=b.title||b.name;frame.setAttribute("allowfullscreen","");content.append(frame);
 }else if(kind==="image"){
  const img=document.createElement("img");img.className="book-image";img.src=url;img.alt=b.title||b.name;content.append(img);
 }else{
  const message=document.createElement("div");message.className="reader-unavailable";message.innerHTML='<div class="file-icon office">DOC</div><h3>Preview not available for this format</h3><p>This file is safely stored in your local library. Download it to open it in a compatible app.</p><button class="primary" type="button" onclick="downloadCurrentBook()">Download file</button>';content.append(message);
 }
}
function closeBookReader(){
 const panel=document.getElementById("bookReader");if(!panel)return;panel.hidden=true;document.body.classList.remove("library-reader-open");revokeLibraryUrls();document.getElementById("readerContent").replaceChildren();currentLibraryBookId=null;
}
async function saveReadingProgress(){
 if(!currentLibraryBookId)return;
 const current=Math.max(0,Math.floor(Number(document.getElementById("readerCurrentPage").value)||0)),total=Math.max(0,Math.floor(Number(document.getElementById("readerTotalPages").value)||0)),page=total?Math.min(current,total):current,progress=total?Math.min(100,Math.round(page/total*100)):0;
 await updateLibraryBook(currentLibraryBookId,{currentPage:page,totalPages:total,progress,lastOpened:new Date().toISOString()});
 document.getElementById("readerCurrentPage").value=page;updateReaderProgressPreview();await renderLibrary();
}
async function saveBookNotes(){
 if(!currentLibraryBookId)return;
 const button=document.querySelector(".reader-notes-panel button");button.disabled=true;
 try{await updateLibraryBook(currentLibraryBookId,{notes:document.getElementById("readerNotes").value,notesUpdated:new Date().toISOString()});document.getElementById("readerNotesStatus").textContent="Saved on this device.";}
 catch(error){document.getElementById("readerNotesStatus").textContent="Could not save notes. Please try again.";}
 finally{button.disabled=false;}
}
async function moveBook(id){
 const b=await findBook(id);if(!b)return;
 const folder=prompt("Move this item to which folder? Leave blank for Unfiled.",b.folder||"");
 if(folder===null)return;
 await updateLibraryBook(id,{folder:folder.trim()});await renderLibrary();
}
async function downloadCurrentBook(){if(currentLibraryBookId)await downloadBook(currentLibraryBookId);}
async function downloadBook(id){const b=await findBook(id);if(!b)return;const u=URL.createObjectURL(b.blob),a=document.createElement("a");a.href=u;a.download=b.name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1500);}
async function deleteBook(id){
 const b=await findBook(id);if(!b||!confirm('Delete "'+(b.title||b.name)+'" from this device? This cannot be undone.'))return;
 const db=await libraryDB();try{await new Promise((res,rej)=>{const tx=db.transaction("books","readwrite");tx.objectStore("books").delete(id);tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});}finally{db.close();}
 if(currentLibraryBookId===id)closeBookReader();await renderLibrary();
}
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!document.getElementById("bookReader")?.hidden)closeBookReader();});
document.addEventListener("DOMContentLoaded",()=>{
 const current=document.getElementById("readerCurrentPage"),total=document.getElementById("readerTotalPages");
 current?.addEventListener("input",updateReaderProgressPreview);total?.addEventListener("input",updateReaderProgressPreview);
});


/* Online Gemini study companion. The API key stays in the Cloudflare Worker. */
async function askLDKGemini(){
 const question=(document.getElementById("helperQuestion")?.value||"").trim();
 const out=document.getElementById("geminiHelperResult");
 const task=document.getElementById("helperTask")?.value||"explain";
 if(!out)return;
 if(!question){out.innerHTML='<p class="small">Enter a textbook question first.</p>';return;}
 const button=document.getElementById("askGeminiButton");
 if(button){button.disabled=true;button.textContent="Thinking…";}
 out.innerHTML='<p class="small">Connecting to Gemini…</p>';
 try{
  let deviceKey=localStorage.getItem("ldk_gemini_device_key")||"";
  if(!deviceKey){
   deviceKey=prompt("Enter the private Gemini access key for this computer. It will be saved in this browser only.")||"";
   if(!deviceKey){out.innerHTML='<p class="small">Gemini access was not unlocked.</p>';return;}
   localStorage.setItem("ldk_gemini_device_key",deviceKey);
  }
  const response=await fetch("https://ldk-study-api.kervinyt3.workers.dev",{
   method:"POST",
   headers:{"Content-Type":"application/json","X-LDK-Device-Key":deviceKey},
   body:JSON.stringify({question,task}),
   signal:AbortSignal.timeout(35000)
  });
  let data={};
  try{data=await response.json();}catch{}
  if(!response.ok||!data.success||typeof data.answer!=="string"){
   throw new Error(data.error||"The study service is unavailable.");
  }
  out.innerHTML='<div class="helper-result-top"><span class="status-pill">Gemini · Online</span><span class="helper-command">'+(task==="summarise"?"Revision summary":task==="practice"?"Practice question":"Explanation")+'</span></div><div class="gemini-answer">'+escapeLibrary(data.answer).replace(/\n/g,"<br>")+'</div><p class="small">Check important facts and calculations against your textbook or teacher’s notes.</p>';
 }catch(error){
  out.innerHTML='<div class="helper-tip"><b>Gemini is unavailable.</b> '+escapeLibrary(error.message||"Check your connection and try again.")+' Your offline “Guide me through it” tool is still available.</div>';
 }finally{
  if(button){button.disabled=false;button.textContent="Ask Gemini";}
 }
}

/* Offline textbook question helper — guided study, not generative AI. */
function guideTextbookQuestion(){
 const field=document.getElementById("helperQuestion"),out=document.getElementById("offlineHelperResult");
 if(!field||!out)return;
 const question=field.value.trim();
 if(!question){out.innerHTML='<p class="small">Add a question first, then choose “Guide me through it”.</p>';return;}
 const q=question.toLowerCase();
 const commands=[
  {words:["compare","contrast","differentiate","distinguish"],name:"Compare / contrast",meaning:"Show how the ideas are alike and/or different. Do not describe each one separately without linking them.",steps:["Identify the two or more things being compared.","Choose clear points of comparison.","Explain each similarity or difference using the same points.","Finish with the most important overall difference or similarity."]},
  {words:["evaluate","assess","to what extent","how effective"],name:"Evaluate",meaning:"Make a reasoned judgement. Give evidence on more than one side, then decide how convincing or effective it is.",steps:["Identify what you are judging and the criteria.","Give supporting evidence or advantages.","Consider limitations or opposing evidence.","Make a clear conclusion and justify it."]},
  {words:["justify","give reasons","why"],name:"Justify / explain why",meaning:"Give a reason and connect it to the question. A bare statement is usually not enough.",steps:["State your main point.","Give a relevant reason or piece of evidence.","Explain how that reason supports your point.","Add an example where useful."]},
  {words:["explain","describe how","account for"],name:"Explain",meaning:"Show how or why something happens. Link causes, steps or evidence rather than only naming facts.",steps:["Give the key idea or cause.","Describe the process in a logical order.","Explain the result or consequence.","Use a relevant example or scientific fact."]},
  {words:["calculate","compute","determine","find"],name:"Calculate / determine",meaning:"Work out a value or result. Show the method and include units where relevant.",steps:["List the information and values given.","Choose the relevant formula or method.","Substitute values carefully and show working.","Check the result and include the correct unit."]},
  {words:["discuss","examine","comment on"],name:"Discuss",meaning:"Explore the issue using relevant points and evidence. A balanced response is often stronger than a one-sided list.",steps:["Introduce the issue briefly.","Develop two or more relevant points.","Support each point with evidence or an example.","End with a balanced conclusion."]},
  {words:["define","state","name","list","identify"],name:"Recall / identify",meaning:"Give the exact fact, term or short list requested. Keep it focused on the wording.",steps:["Find the key term in the question.","Give a precise definition or fact.","Include only the number of examples requested.","Check that you answered the exact command word."]}
 ];
 let found=commands.find(c=>c.words.some(w=>q.includes(w)));
 if(!found)found={name:"Open-ended question",meaning:"The question does not contain a common command word. Break it into its topic, task and expected evidence before answering.",steps:["Underline the main topic or concept.","Circle what the question asks you to do.","Recall the relevant rule, fact, formula or example.","Build the answer in short, logical points."]};
 const complexity=(question.length>180?1:0)+(q.split(/\b(and|also|then|whereas|while)\b/).length>3?1:0)+(commands.filter(c=>c.words.some(w=>q.includes(w))).length>1?1:0);
 const level=complexity>=2?"Multi-part / challenging":complexity===1?"Needs careful unpacking":"Standard question";
 out.innerHTML='<div class="helper-result-top"><span class="status-pill">'+level+'</span><span class="helper-command">'+found.name+'</span></div><h4>What it is asking</h4><p>'+escapeLibrary(found.meaning)+'</p><h4>A good way to approach it</h4><ol>'+found.steps.map(s=>'<li>'+escapeLibrary(s)+'</li>').join("")+'</ol><div class="helper-tip"><b>Quick check:</b> Before finishing, reread the question and make sure every part has been answered.</div><p class="small">Guidance is generated from question wording, so check subject facts and calculations against your textbook or teacher’s notes.</p>';
}
function clearTextbookHelper(){
 const q=document.getElementById("helperQuestion"),out=document.getElementById("geminiHelperResult");
 const offlineOut=document.getElementById("offlineHelperResult");
 if(q)q.value="";
 if(out)out.innerHTML='<p class="small">Gemini\u2019s explanation will appear here.</p>';
 if(offlineOut)offlineOut.innerHTML='<p class="small">Your offline guidance will appear here.</p>';
}
function makeTextbookPracticePrompt(){
 const subject=(document.getElementById("readerMeta")?.textContent||"your subject").split(" · ")[0]||"your subject";
 const prompts=[
  "Explain one important concept from "+subject+" and give a real or textbook example.",
  "Compare two related ideas from "+subject+". Give at least two clear differences.",
  "Describe a process from "+subject+" in logical steps, then explain why it matters.",
  "Create a short worked example from a topic you recently studied in "+subject+" and check each step."
 ];
 const index=(new Date().getDate()+new Date().getMonth())%prompts.length;
 const q=document.getElementById("helperQuestion");if(q){q.value=prompts[index];q.focus();}
 guideTextbookQuestion();
}

function checkTextbookAnswer(){
 const question=(document.getElementById("helperQuestion")?.value||"").trim();
 const answer=(document.getElementById("helperAnswer")?.value||"").trim();
 const out=document.getElementById("helperFeedback");
 if(!out)return;
 if(!question){out.innerHTML='<p class="small">Enter the question first so the helper knows what to check.</p>';return;}
 if(!answer){out.innerHTML='<p class="small">Write a first attempt, even if it is incomplete. The helper can then suggest what to improve.</p>';return;}
 const q=question.toLowerCase(),a=answer.toLowerCase(),words=answer.match(/[\p{L}\p{N}]+/gu)||[],feedback=[];
 const hasExample=/\b(for example|for instance|such as|e\.g\.)\b/.test(a);
 const hasReason=/\b(because|therefore|since|as a result|this means|so that)\b/.test(a);
 const hasConclusion=/\b(in conclusion|therefore|overall|to conclude|thus)\b/.test(a);
 const hasCompare=/\b(whereas|while|unlike|similarly|both|however|in contrast)\b/.test(a);
 const hasSteps=/\b(first|second|next|then|finally|step)\b/.test(a);
 const calc=/\b(calculate|compute|determine|find the value)\b/.test(q);
 const compare=/\b(compare|contrast|differentiate|distinguish)\b/.test(q);
 const explain=/\b(explain|describe how|account for|why)\b/.test(q);
 const evaluate=/\b(evaluate|assess|to what extent|how effective)\b/.test(q);
 if(words.length<12)feedback.push("Your answer is quite short. Check whether you have explained every part and included enough detail.");
 else if(words.length>220)feedback.push("Your answer is detailed. Check that each paragraph stays focused on the question.");
 else feedback.push("You have made a reasonable start. Check that each sentence adds a useful fact, reason or explanation.");
 if((explain||evaluate)&&!hasReason)feedback.push("Add a clear reason or link. Explain why your point matters, not just what happens.");
 if(compare&&!hasCompare)feedback.push("This asks for a comparison. Link the ideas directly with similarities or differences (for example, ‘whereas’ or ‘both’).");
 if((explain||evaluate)&&!hasExample)feedback.push("Consider adding a relevant example, fact or piece of evidence if the question allows it.");
 if(evaluate&&!hasConclusion)feedback.push("For an evaluation, finish with a justified judgement. State which side is stronger and why.");
 if(calc){
  if(!/[=×÷*\\/]/.test(answer))feedback.push("For a calculation, show the formula or mathematical working, not only the final result.");
  if(!/\b(cm|mm|m|km|g|kg|s|sec|minutes?|hours?|m\/s|km\/h|n|j|w|v|a|°c|%)\b/i.test(answer))feedback.push("Check whether the final answer needs a unit.");
 }
 if(hasSteps)feedback.push("You have used sequence words. Make sure the steps are in the correct order and none are missing.");
 if(!feedback.length)feedback.push("No obvious structure issue was detected. Verify your facts, definitions and examples against your textbook.");
 out.innerHTML='<div class="helper-result-top"><span class="status-pill">Structure check</span><span class="helper-command">'+(feedback.length>2?"A few things to review":"Keep checking")+'</span></div><ul>'+feedback.map(x=>'<li>'+escapeLibrary(x)+'</li>').join("")+'</ul><div class="helper-tip"><b>Remember:</b> This offline checker looks for writing patterns only. It cannot confirm scientific, historical or mathematical correctness, so compare your answer with your notes or marking guide.</div>';
}

// Keep online and offline study tools distinct, and never block native textarea paste.
function updateTextbookHelperMode(){
 const online=navigator.onLine;
 const offlinePanel=document.getElementById("offlineHelperPanel");
 const controls=document.getElementById("geminiControls");
 const badge=document.getElementById("helperConnectionBadge");
 const hint=document.getElementById("helperOfflineHint");
 if(offlinePanel)offlinePanel.hidden=online;
 if(controls)controls.hidden=!online;
 if(badge){badge.textContent=online?"Online":"Offline";badge.classList.toggle("ready",online);badge.classList.toggle("pending",!online);}
 if(hint)hint.hidden=online;
}
async function pasteTextbookQuestion(){
 const field=document.getElementById("helperQuestion");
 const out=document.getElementById("geminiHelperResult");
 if(!field)return;
 try{
  if(!navigator.clipboard?.readText)throw new Error("Clipboard access is not available here. Click the question box and press Ctrl+V instead.");
  const text=await navigator.clipboard.readText();
  if(!text.trim()){if(out)out.innerHTML='<p class="small">Your clipboard is empty. Copy a question first, then paste it.</p>';return;}
  field.value=(field.value?field.value+"\n":"")+text;
  field.focus();
  field.dispatchEvent(new Event("input",{bubbles:true}));
 }catch(error){
  if(out)out.innerHTML='<p class="small">'+escapeLibrary(error.message||"Clipboard access was blocked. Click the question box and press Ctrl+V.")+'</p>';
  field.focus();
 }
}
window.addEventListener("online",updateTextbookHelperMode);
window.addEventListener("offline",updateTextbookHelperMode);
document.addEventListener("DOMContentLoaded",updateTextbookHelperMode);
