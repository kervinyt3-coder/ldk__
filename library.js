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
 const current=Math.max(1,Number(document.getElementById("readerCurrentPage").value)||1),total=Math.max(0,Number(document.getElementById("readerTotalPages").value)||0),pct=total?Math.min(100,Math.round(current/total*100)):0;
 document.getElementById("readerProgressBar").style.width=pct+"%";document.getElementById("readerProgressLabel").textContent=total?("Page "+Math.min(current,total)+" of "+total+" · "+pct+"%"):"Enter the total page count to calculate progress";
}
async function openBook(id){
 const b=await findBook(id);if(!b)return;
 revokeLibraryUrls();currentLibraryBookId=id;
 const panel=document.getElementById("bookReader"),content=document.getElementById("readerContent"),kind=fileKind(b);
 document.getElementById("readerTitle").textContent=b.title||b.name;
 document.getElementById("readerMeta").textContent=[b.subject||"Unsorted",b.folder||"Unfiled",prettySize(b.size||0)].join(" · ");
 document.getElementById("readerNotes").value=b.notes||"";document.getElementById("readerNotesStatus").textContent="";
 document.getElementById("readerCurrentPage").value=b.currentPage||1;document.getElementById("readerTotalPages").value=b.totalPages||"";
 updateReaderProgressPreview();panel.hidden=false;document.body.classList.add("library-reader-open");content.replaceChildren();
 const url=URL.createObjectURL(b.blob);libraryObjectUrls.push(url);
 if(kind==="pdf"){
  const frame=document.createElement("iframe");frame.className="book-preview";frame.src=url+"#toolbar=1&navpanes=0&view=FitH&zoom=page-width";frame.title=b.title||b.name;frame.setAttribute("allowfullscreen","");content.append(frame);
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
 const current=Math.max(1,Math.floor(Number(document.getElementById("readerCurrentPage").value)||1)),total=Math.max(0,Math.floor(Number(document.getElementById("readerTotalPages").value)||0)),page=total?Math.min(current,total):current,progress=total?Math.min(100,Math.round(page/total*100)):0;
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
