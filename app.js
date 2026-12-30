let allCustomers = [], filtered = [], page = 1, churnChart, geoChart, ageChart;
const $ = id => document.getElementById(id);
const fmt = n => Number(n).toLocaleString("en-IN");
const pct = n => `${(n*100).toFixed(1)}%`;
const money = n => "₹" + Number(n).toLocaleString("en-IN",{maximumFractionDigits:0});
const colors = {purple:"#7868e8", coral:"#f07878", green:"#25a982", blue:"#6d9ee8", amber:"#e5a64d"};
const chartText = "#8993a5", gridColor = "#eef0f5";

async function init(){
  try{
    const response = await fetch("data/customers.json");
    if(!response.ok) throw new Error("Could not load data/customers.json");
    allCustomers = await response.json();
    const geos = [...new Set(allCustomers.map(c=>c.geography))].sort();
    geos.forEach(g=> $("geoFilter").add(new Option(g,g)));
    bindEvents(); applyFilters(); updateRisk();
  }catch(err){
    document.querySelector(".main-content").insertAdjacentHTML("afterbegin",
      `<div style="background:#fff0ef;color:#b94e4e;padding:14px;border-radius:8px;margin:15px 0">Unable to load dataset. Open this folder using VS Code Live Server (not by double-clicking index.html). Details: ${err.message}</div>`);
  }
}
function bindEvents(){
  ["geoFilter","genderFilter","statusFilter"].forEach(id=>$(id).addEventListener("change",()=>{page=1;applyFilters()}));
  $("resetBtn").onclick=()=>{["geoFilter","genderFilter","statusFilter"].forEach(id=>$(id).value="all");$("searchInput").value="";page=1;applyFilters()};
  $("searchInput").addEventListener("input",()=>{page=1;renderTable()});
  $("pageSize").onchange=()=>{page=1;renderTable()};
  $("prevPage").onclick=()=>{page--;renderTable()};
  $("nextPage").onclick=()=>{page++;renderTable()};
  $("exportBtn").onclick=exportView;
  ["riskAge","riskCredit","riskProducts","riskActive","riskGeo"].forEach(id=>$(id).addEventListener("input",updateRisk));
  $("menuToggle").onclick=()=>$("sidebar").classList.toggle("open");
  document.querySelectorAll(".nav-link").forEach(a=>a.addEventListener("click",()=>$("sidebar").classList.remove("open")));
}
function applyFilters(){
  const geo=$("geoFilter").value, gender=$("genderFilter").value, status=$("statusFilter").value;
  filtered=allCustomers.filter(c=>(geo==="all"||c.geography===geo)&&(gender==="all"||c.gender===gender)&&(status==="all"||String(c.exited)===status));
  updateKPIs(); updateCharts(); updateInsights(); renderTable();
}
function updateKPIs(){
  const n=filtered.length, churn=filtered.filter(c=>c.exited===1).length, retained=n-churn;
  $("totalCustomers").textContent=fmt(n); $("churnRate").textContent=n?pct(churn/n):"0.0%";
  $("churnCount").textContent=fmt(churn); $("retainedCount").textContent=fmt(retained);
  $("averageAge").textContent=n?(filtered.reduce((s,c)=>s+c.age,0)/n).toFixed(1):"—";
  $("donutRate").textContent=n?pct(churn/n):"0%";
}
function commonChartOptions(){
  return {responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{backgroundColor:"#202b43",padding:10,titleFont:{family:"DM Sans"},bodyFont:{family:"DM Sans"}}},scales:{x:{grid:{display:false},ticks:{color:chartText,font:{size:10}}},y:{beginAtZero:true,grid:{color:gridColor},ticks:{color:chartText,font:{size:9}}}}};
}
function updateCharts(){
  const churn=filtered.filter(c=>c.exited===1).length, stay=filtered.length-churn;
  if(churnChart)churnChart.destroy();
  churnChart=new Chart($("churnChart"),{type:"doughnut",data:{labels:["Retained","Churned"],datasets:[{data:[stay,churn],backgroundColor:[colors.green,colors.coral],borderWidth:0,hoverOffset:7}]},options:{responsive:true,maintainAspectRatio:false,cutout:"76%",plugins:{legend:{display:false}}}});
  $("churnLegend").innerHTML=`<div><div class="legend-item"><i class="legend-dot" style="background:${colors.green}"></i> Retained</div><strong>${fmt(stay)}</strong></div><div><div class="legend-item"><i class="legend-dot" style="background:${colors.coral}"></i> Churned</div><strong>${fmt(churn)}</strong></div>`;
  const geos=[...new Set(allCustomers.map(c=>c.geography))].sort();
  const rates=geos.map(g=>{const rows=filtered.filter(c=>c.geography===g);return rows.length?rows.filter(c=>c.exited===1).length/rows.length*100:0});
  if(geoChart)geoChart.destroy();
  geoChart=new Chart($("geoChart"),{type:"bar",data:{labels:geos,datasets:[{data:rates,backgroundColor:[colors.purple,colors.blue,colors.coral],borderRadius:6,maxBarThickness:45}]},options:{...commonChartOptions(),scales:{...commonChartOptions().scales,y:{...commonChartOptions().scales.y,ticks:{...commonChartOptions().scales.y.ticks,callback:v=>v+"%"},suggestedMax:50}}}});
  const bands=[["18–25",18,25],["26–35",26,35],["36–45",36,45],["46–55",46,55],["56–65",56,65],["66+",66,100]];
  const ageRates=bands.map(([label,min,max])=>{const rows=filtered.filter(c=>c.age>=min&&c.age<=max);return rows.length?rows.filter(c=>c.exited===1).length/rows.length*100:0});
  if(ageChart)ageChart.destroy();
  ageChart=new Chart($("ageChart"),{type:"line",data:{labels:bands.map(b=>b[0]),datasets:[{data:ageRates,borderColor:colors.purple,backgroundColor:"rgba(120,104,232,.10)",fill:true,tension:.35,pointBackgroundColor:"#fff",pointBorderColor:colors.purple,pointBorderWidth:2,pointRadius:4}]},options:{...commonChartOptions(),scales:{...commonChartOptions().scales,y:{...commonChartOptions().scales.y,ticks:{...commonChartOptions().scales.y.ticks,callback:v=>v+"%"},suggestedMax:60}}}});
}
function updateInsights(){
  if(!filtered.length){$("insightTitle").textContent="No customers in this view";$("insightText").textContent="Change or reset your filters to view insights.";$("activeInsightText").textContent="No records available.";return}
  const byGeo=[...new Set(filtered.map(c=>c.geography))].map(g=>{const a=filtered.filter(c=>c.geography===g);return {g,rate:a.filter(c=>c.exited===1).length/a.length,n:a.length}}).sort((a,b)=>b.rate-a.rate);
  const high=byGeo[0], active=filtered.filter(c=>c.active===1), inactive=filtered.filter(c=>c.active===0);
  const activeChurn=active.length?active.filter(c=>c.exited===1).length/active.length:0;
  const inactiveChurn=inactive.length?inactive.filter(c=>c.exited===1).length/inactive.length:0;
  $("insightTitle").textContent=`${high.g} has the highest churn rate in this view`;
  $("insightText").textContent=`${pct(high.rate)} of ${fmt(high.n)} customers in ${high.g} have exited. This is a descriptive pattern, not proof of cause.`;
  $("activeInsightText").textContent=`Churn rate is ${pct(activeChurn)} among active members and ${pct(inactiveChurn)} among inactive members in the current view.`;
}
function renderTable(){
  const query=$("searchInput").value.trim().toLowerCase();
  const rows=filtered.filter(c=>String(c.customerId).includes(query));
  const size=Number($("pageSize").value), pages=Math.max(1,Math.ceil(rows.length/size)); page=Math.min(Math.max(1,page),pages);
  const start=(page-1)*size, slice=rows.slice(start,start+size);
  $("customerRows").innerHTML=slice.length?slice.map(c=>`<tr><td class="customer-id">#${c.customerId}</td><td>${c.geography}</td><td>${c.age}</td><td>${c.creditScore}</td><td>${c.products}</td><td>${c.active?"Yes":"No"}</td><td>${money(c.balance)}</td><td><span class="status ${c.exited?"churned":"retained"}">${c.exited?"Churned":"Retained"}</span></td></tr>`).join(""):`<tr><td colspan="8" style="text-align:center;padding:25px">No matching customers found</td></tr>`;
  $("tableCount").textContent=`Showing ${rows.length?start+1:0}–${Math.min(start+size,rows.length)} of ${fmt(rows.length)} customers`;
  $("pageLabel").textContent=`${page} / ${pages}`;$("prevPage").disabled=page===1;$("nextPage").disabled=page===pages;
}
function updateRisk(){
  const age=+$("riskAge").value, credit=+$("riskCredit").value, products=+$("riskProducts").value, active=+$("riskActive").value, geo=$("riskGeo").value;
  $("ageOutput").textContent=age;$("creditOutput").textContent=credit;
  // Transparent heuristic for an educational UI only; not trained or calibrated.
  let score=18;
  if(age>=50)score+=24;else if(age>=40)score+=12;else if(age<25)score+=4;
  if(credit<550)score+=14;else if(credit<650)score+=7;
  if(products===1)score+=15;else if(products>=3)score+=9;
  if(!active)score+=18;
  if(geo==="Germany")score+=6;
  score=Math.min(95,Math.max(5,score));
  $("riskScore").innerHTML=`${score}<small>ILLUSTRATIVE SCORE / 100</small>`;
  $("riskGauge").style.setProperty("--score",`${score*3.6}deg`);
  const label=score>=65?"Elevated signal":score>=40?"Moderate signal":"Lower signal";
  $("riskLabel").textContent=label;$("riskHeadline").textContent=score>=65?"Review this customer profile":score>=40?"Monitor engagement signals":"Fewer risk flags in this example";
  $("riskExplanation").textContent=`Score reflects the selected demo rules: age ${age}, credit score ${credit}, ${products} product(s), ${active?"active":"inactive"} membership, and ${geo}. It is not a model probability.`;
}
function exportView(){
  const cols=["customerId","geography","gender","age","creditScore","tenure","balance","products","hasCard","active","salary","exited"];
  const csv=[cols.join(","),...filtered.map(c=>cols.map(k=>JSON.stringify(c[k]??"")).join(","))].join("\n");
  const blob=new Blob([csv],{type:"text/csv"}),url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download="churn_filtered_customers.csv";a.click();URL.revokeObjectURL(url);
  $("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),2200);
}
init();
