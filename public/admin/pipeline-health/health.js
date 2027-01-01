const $ = id => document.getElementById(id);
const labels = { healthy:"Healthy", degraded:"Degraded", stale:"Stale", failed:"Failed", unknown:"Unverified", expected:"Expected" };
const severity = { failed:0, stale:1, degraded:2, unknown:3, healthy:4, expected:5 };
const attention = new Set(["failed","stale","degraded"]);
const zone = "America/New_York";
const timeFormat = new Intl.DateTimeFormat("en-US", { timeZone:zone, month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short" });
const clock = value => value && Number.isFinite(Date.parse(value)) ? timeFormat.format(new Date(value)) : "Not reported";
function age(value, checkedAt) {
  const n = (Date.parse(checkedAt)-Date.parse(value))/60000;
  if(!Number.isFinite(n)) return "Unknown";
  if(n < -5) return "Future time";
  if(n < 1) return "<1 min";
  if(n < 60) return Math.floor(n)+" min";
  if(n < 1440) return (n/60).toFixed(1)+" hr";
  return (n/1440).toFixed(1)+" days";
}
const el = (tag,className,text) => {
  const x = document.createElement(tag);
  if(className) x.className = className;
  if(text != null) x.textContent = text;
  return x;
};
const badge = status => el("span","badge "+(labels[status] ? status : "unknown"),labels[status] || "Unverified");
const history = new Map();
let snapshot = null, busy = false, timer = null;
function updateHistory(rows, at) {
  for(const r of rows) {
    const prior = history.get(r.id) || { lastHealthy:null, streak:0 };
    const streak = attention.has(r.status) ? prior.streak+1 : 0;
    history.set(r.id, { lastHealthy:r.status==="healthy" ? at : prior.lastHealthy, streak });
  }
}
function render() {
  if(!snapshot) return;
  const rows = snapshot.rows;
  const counts = Object.fromEntries(Object.keys(labels).map(s=>[s,rows.filter(r=>r.status===s).length]));
  const issues = rows.filter(r=>attention.has(r.status)).sort((a,b)=>severity[a.status]-severity[b.status]);
  $("healthy").textContent=counts.healthy;
  $("attention").textContent=issues.length;
  $("unknown").textContent=counts.unknown;
  $("expected").textContent=counts.expected;
  const overall = counts.failed || counts.stale ? "failed" : counts.degraded ? "degraded" : counts.unknown ? "unknown" : "healthy";
  $("overall").dataset.state=overall;
  $("overallTitle").textContent=({failed:"Action required",degraded:"Limited data",unknown:"Verification incomplete",healthy:"No flagged problems"})[overall];
  $("overallDetail").textContent=`${rows.length} checks · ${counts.failed} failed · ${counts.stale} stale · ${counts.degraded} degraded`;
  $("segments").replaceChildren(...[...rows].sort((a,b)=>severity[a.status]-severity[b.status]).map(r=>{const x=el("span",r.status);x.title=r.name+": "+labels[r.status];return x;}));
  $("priorityCount").textContent=issues.length+" flagged";
  $("priorityList").replaceChildren();
  if(!issues.length) $("priorityList").append(el("p","muted",counts.unknown?"No confirmed failures or stale data. Some freshness checks remain unverified.":"No confirmed failures, stale data or degraded feeds."));
  for(const r of issues) {
    const item=el("a","issue"); item.href="#check-"+r.id;
    item.addEventListener("click",()=>{if($("filter").value!=="all"){ $("filter").value="all"; render(); }});
    const title=el("strong",null,r.name);
    const body=el("div",null,r.detail);body.append(el("small",null,r.action));
    item.append(badge(r.status),title,body);$("priorityList").append(item);
  }
  const filter=$("filter").value;
  const shown=rows.filter(r=>filter==="all" || (filter==="attention"?attention.has(r.status):r.status===filter));
  const expanded=new Set([...document.querySelectorAll(".check details[open]")].map(x=>x.parentElement.id));
  $("checks").replaceChildren();
  if(!shown.length){$("checks").append(el("div","empty","No checks match this filter."));return;}
  for(const name of [...new Set(shown.map(r=>r.group))]){
    const group=el("section","group");group.append(el("h3",null,name));
    const grid=el("div","check-grid"); group.append(grid);
    for(const r of shown.filter(r=>r.group===name)) grid.append(card(r,expanded));
    $("checks").append(group);
  }
}
function card(r,expanded) {
  const article=el("article","check"); article.id="check-"+r.id;
  const top=el("div","check-top");const head=el("div","check-header");head.append(el("h4",null,r.name),badge(r.status));top.append(head,el("p",null,r.detail));
  const primaryClock = r.clockLabel==="Dataset generated" ? r.generatedAt : r.clockLabel==="Last upstream fetch" ? r.fetchedAt : r.sourceAt;
  const clockRow=el("div","clock");
  const clockName=el("div");clockName.append(el("span",null,r.clockLabel),el("small",null,r.warnMinutes==null?"No issue-time contract":`Warn >${r.warnMinutes}m · stale >${r.staleMinutes}m`));
  const clockVal=el("div","clock-value");clockVal.append(el("strong",null,age(primaryClock,snapshot.checkedAt)),el("small",null,clock(primaryClock)));
  clockRow.append(clockName,clockVal);top.append(clockRow);
  const session=history.get(r.id)||{};
  const mini=el("div","mini");
  const metrics=[["HTTP / latency",`${r.httpStatus ?? "—"} · ${r.latencyMs==null?"—":(r.latencyMs/1000).toFixed(2)+"s"}`],
    ["Last healthy (session)",session.lastHealthy ? clock(session.lastHealthy) : "Not yet"],
    ["Consecutive flagged checks",String(session.streak??0)],
    ["Upstream fetch",clock(r.fetchedAt)]];
  if(r.generatedAt && r.sourceAt) metrics.push(["Repository generation",clock(r.sourceAt)]);
  for(const [label,value] of metrics){const m=el("div");m.append(el("span",null,label),el("strong",null,value));mini.append(m);}
  top.append(mini);article.append(top);
  const details=el("details"); details.open=expanded.has(article.id);
  details.append(el("summary",null,r.children?.length?`Inspect ${r.children.length} sources & diagnostics`:"Inspect diagnostics"));
  const body=el("div","details-body");
  if(r.facts?.length){const facts=el("ul","facts");for(const item of r.facts) facts.append(el("li",null,item));body.append(facts);}
  for(const c of r.children||[]){const row=el("div","child");const text=el("div");text.append(el("strong",null,c.name),el("small",null,`${c.detail} · ${clock(c.sourceAt)}`));row.append(text,badge(c.status));body.append(row);}
  body.append(el("p",null,r.action));
  const link=el("a","endpoint","Open public API ↗");link.href=r.endpoint;link.target="_blank";link.rel="noopener noreferrer";body.append(link);details.append(body);article.append(details);
  return article;
}
function message(value,error=false){$("message").textContent=value;$("message").classList.toggle("error",error);}
async function refresh(){
  if(busy)return;
  busy=true;$("refresh").disabled=true;$("refresh").textContent="Checking…";$("checks").setAttribute("aria-busy","true");
  message("Checking production endpoints. Slow or unresponsive sources may take up to 18 seconds.");
  const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),28000);
  try{
    const response=await fetch("/api/router?route=admin/pipeline-health",{credentials:"same-origin",cache:"no-store",signal:controller.signal});
    if(response.status===401){location.assign("/admin/login.html?next="+encodeURIComponent("/admin/pipeline-health/index.html"));return;}
    if(!response.ok)throw new Error("Check request unsuccessful");
    const data=await response.json();
    if(!Array.isArray(data.rows)||!data.rows.length||!data.checkedAt)throw new Error("Invalid check response");
    snapshot=data;updateHistory(data.rows,data.checkedAt);render();
    message(`Last checked ${clock(data.checkedAt)} · ${(data.durationMs/1000).toFixed(1)}s total · ${data.rows.length} checks`);
  }catch{
    message("Could not complete the dashboard check. "+(snapshot?`Previous results are still shown from ${clock(snapshot.checkedAt)}; they are not current.`:"No production health results available."),true);
  }finally{
    clearTimeout(timeout);busy=false;$("refresh").disabled=false;$("refresh").textContent="↻ Check now";$("checks").setAttribute("aria-busy","false");
  }
}
$("refresh").addEventListener("click",refresh);
$("filter").addEventListener("change",render);
$("auto").addEventListener("change",()=>{
  if(timer)clearInterval(timer);
  timer=$("auto").checked?setInterval(()=>{if(document.visibilityState==="visible")refresh();},300000):null;
});
refresh();
