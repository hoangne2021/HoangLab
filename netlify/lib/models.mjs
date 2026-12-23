// Same fitted parameters as the Python services. No retraining during deployment.
import iris from "../../da1/iris.json" with { type: "json" };
import params from "../../da2/artifacts/parameters.json" with { type: "json" };
import meta from "../../da2/artifacts/metadata.json" with { type: "json" };
import sampleCases from "../../da2/artifacts/cases.json" with { type: "json" };
import air from "../../da3/artifacts/metrics.json" with { type: "json" };
import rows from "../../da3/artifacts/replay.json" with { type: "json" };
import raw from "../../da3/artifacts/sample.json" with { type: "json" };
import movies from "../../da4/results/metrics.json" with { type: "json" };
import trees from "../model/trees.json" with { type: "json" };
import forest64 from "../model/forest.mjs";
import catalog64 from "../model/movie.mjs";

const keys = meta.feature_names;
const cases = sampleCases.map(({id, actual, features}) => ({id, actual, x: keys.map(k => features[k])}));
const centroids = [[5.006,3.428,1.462,0.246],[5.936,2.770,4.260,1.326],[6.588,2.974,5.552,2.026]];
export const info = {
  da1: {name:"Iris", model:"SVM Linear", cv:iris.cv, accuracy:iris.mean, count:150, centroids},
  da2: {name:"Wisconsin", model:"SVM RBF", keys, bounds:keys.map(k=>meta.bounds[k]), cases,
    metrics:meta.metrics, best_params:meta.best_params, support:meta.support},
  da3: {name:"AirScope", model:air.selected, names:air.stations, rows, test:air.test,
    validation:air.validation, importance:air.importance || {}},
  da4: {name:"MovieMatch", model:"Item-based kNN", metrics:movies}
};

export function check(ok, status=422, message="Dữ liệu không hợp lệ.") {
  if (!ok) throw Object.assign(new Error(message), {status});
}
const sum = a => a.reduce((s,v)=>s+v,0);
const dot = (x,y) => sum(x.map((v,i)=>v*y[i]));
const avg = a => sum(a)/a.length;
const round = (x,n=4) => Number(x.toFixed(n));
const within = (v,l,h) => Number.isFinite(v) && v>=l && v<=h;
const validX = (x, bounds) => Array.isArray(x) && x.length===bounds.length &&
  x.every((v,i)=>within(v,...bounds[i]));
const sigmoid = f => Math.min(1-1e-7,Math.max(1e-7,1/(1+Math.exp(f))));

// Wu–Lin–Weng pairwise probability coupling as used by the exported SVC.
function couple(pair) {
  const n = pair.length;
  const Q = pair.map((row,i)=>row.map((v,j)=>i===j ?
    sum(pair.map(r=>r[i]**2)) : -v*pair[j][i]));
  const p = Array(n).fill(1/n);
  for(let iter=0;iter<100;iter++) {
    const qp = Q.map(r=>dot(r,p));
    let pqp = dot(p,qp);
    if (qp.every(v=>Math.abs(v-pqp)<0.005/n)) break;
    for(let i=0;i<n;i++) {
      const d = (pqp-qp[i])/Q[i][i];
      p[i] += d;
      pqp = (pqp+d*(d*Q[i][i]+2*qp[i]))/(1+d)**2;
      for(let j=0;j<n;j++) {
        qp[j] = (qp[j]+d*Q[i][j])/(1+d);
        p[j] /= 1+d;
      }
    }
  }
  return p;
}

function flowers({x}) {
  check(validX(x,[10,6,9,4].map(h=>[0.1,h])));
  const votes=[0,0,0], margins=[0,0,0], pair=votes.map(()=>[0,0,0]);
  [[0,1],[0,2],[1,2]].forEach(([i,j],k)=>{
    const f=dot(x,iris.w[k])+iris.b[k];
    votes[f>0?i:j]++;
    margins[i]+=f; margins[j]-=f;
    pair[i][j]=sigmoid(iris.A[k]*f+iris.B[k]);
    pair[j][i]=1-pair[i][j];
  });
  const p=couple(pair), label=votes.indexOf(Math.max(...votes));
  const sorted=[...p].sort((a,b)=>b-a);
  return {label,p,species:["Setosa","Versicolor","Virginica"][label],
    confidence:round(sorted[0],6),margin:round(sorted[0]-sorted[1],6),
    decision_scores:margins.map((v,i)=>round(votes[i]+v/(3*(1+Math.abs(v))))),
    centroid_distances:centroids.map(c=>round(Math.hypot(...x.map((v,i)=>v-c[i])),3))};
}

function cells({x}) {
  check(validX(x,info.da2.bounds));
  const z=x.map((v,i)=>(v-params.mu[i])/params.sd[i]);
  const kernels=params.vectors.map(s=>Math.exp(-params.gamma*sum(s.map((v,i)=>(v-z[i])**2))));
  const f=dot(params.alpha,kernels)+params.bias;
  const label=Number(f>=0), prob=sigmoid(-params.A*f+params.B);
  const p=couple([[0,prob],[1-prob,0]]);
  const top_features=keys.map((name,i)=>({name,value:round(x[i]),mean:round(params.mu[i]),z:round(z[i],3)}))
    .sort((a,b)=>Math.abs(b.z)-Math.abs(a.z)).slice(0,6);
  return {label,p,diagnosis:label?"benign":"malignant",confidence:round(Math.max(...p),6),
    decision_margin:round(f),risk_level:p[0]>=.7?"high":p[0]>=.3?"moderate":"low",top_features};
}

async function unpack(encoded) {
  const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).arrayBuffer();
}
let forest, catalog;
async function predictTrees(x) {
  forest ??= unpack(forest64).then(buf=>new DataView(buf));
  const view=await forest;
  const estimates=trees.roots.map(root=>{
    let i=root*11;
    while(view.getUint8(i)!==255) {
      const left=x[view.getUint8(i)]<=view.getFloat64(i+3,true);
      i+=11*(left?1:view.getUint16(i+1,true));
    }
    return view.getFloat64(i+3,true);
  });
  const {n1,n2,bias,coef,intercept}=trees;
  const base=[avg(estimates.slice(0,n1)),avg(estimates.slice(n1,n1+n2)),bias+sum(estimates.slice(n1+n2))];
  return [...base,dot(base,[.4,.35,.25]),dot(base,coef)+intercept].map(d=>Math.max(0,x[0]+d));
}

// Build the same 52 features as da3/app/features.py, carrying observations up to 3h.
async function forecast({station:i,hour,value=null}, data=raw) {
  check(Number.isInteger(i)&&within(i,0,11)&&Number.isInteger(hour)&&within(hour,0,167)
    &&(value===null||within(value,0,1000)));
  const t=hour+24, last=data[t][1][i][0];
  if (value===null && last==null) return {forecast:null};
  const read=(lag,j=i,k=0)=>{
    if (lag===0 && j===i && k===0 && value!==null) return value;
    for(let d=0;d<=3 && t-lag-d>=0;d++) {
      const v=data[t-lag-d][1][j][k];
      if(Number.isFinite(v)) return v;
    }
    return NaN;
  };
  const region=lag=>{
    const a=air.stations.map((_,j)=>read(lag,j)).filter(Number.isFinite);
    return sum(a)/Math.max(a.length,1);
  };
  const current=read(0), dt=new Date(data[t][0].slice(0,19)+"Z");
  const x=Array.from({length:11},(_,k)=>read(0,i,k));
  for(const [v,n] of [[dt.getUTCHours(),24],[(dt.getUTCDay()+6)%7,7],[dt.getUTCMonth(),12]]) {
    const a=v*(2*Math.PI/n); x.push(Math.sin(a),Math.cos(a));
  }
  for(const lag of [1,2,3,6,12,24]) x.push(read(lag));
  for(const w of [3,6,12,24]) {
    const a=Array.from({length:w},(_,j)=>read(w-j)), mu=avg(a);
    x.push(mu,Math.sqrt(sum(a.map(v=>(v-mu)**2))/(w-1)));
  }
  x.push(current-read(1),current-read(3),region(0)-current,region(0)-region(1),x[1]-current);
  for(const k of [5,3,4,10]) x.push(x[k]-read(1,i,k));
  x.push(...air.stations.map((_,j)=>Number(i===j)));
  if(!x.every(Number.isFinite)) return {forecast:null};
  const values=await predictTrees(x.map(Math.fround));
  const predicted=round(values[trees.index]);
  const bands=["good","moderate","sensitive","unhealthy","very_unhealthy","hazardous"];
  const models=Object.fromEntries([...Object.keys(air.test).slice(0,5)].map((name,k)=>[name,round(values[k],2)]));
  const window=[...data.slice(t-23,t).map(r=>r[1][i][0]),current].filter(Number.isFinite);
  return {forecast:predicted,current:round(current),delta:round(predicted-current),models,
    aqi_band:bands[[35,75,115,150,250,Infinity].findIndex(max=>predicted<=max)],
    window_stats:{station:air.stations[i],min:round(Math.min(...window),2),max:round(Math.max(...window),2),mean:round(avg(window),2)}};
}

export async function live(station) {
  check(Number.isInteger(station)&&within(station,0,11));
  const base="https://beijing-observation-simulator.onrender.com/api/v1/live";
  const json=async path=>(await fetch(base+path,{signal:AbortSignal.timeout(4500)})).json();
  try {
    const seq=(await json("")).current_sequence;
    const {events}=await json("/events?after_sequence="+Math.max(-1,seq-76)+"&limit=100");
    const fields="pm25 pm10 so2 no2 co o3 temperature pressure dew_point rain wind_speed".split(" ");
    const series=[];
    let prev;
    for (const e of events) {
      const d=new Date(Date.parse(e.source_datetime)+8*3600000);
      if(prev && (prev.session_id!==e.session_id || prev.sequence+1!==e.sequence || prev.cycle!==e.cycle ||
        Date.parse(e.source_datetime)-Date.parse(prev.source_datetime)!==3600000)) series.length=0;
      const obs=new Map(e.observations.map(o=>[o.station,o]));
      series.push([d.toISOString().slice(0,19)+"+08:00",air.stations.map(s=>fields.map(k=>obs.get(s)?.[k]??null))]);
      prev=e;
    }
    if(series.length<25) throw Error();
    return await Promise.all(series.slice(24).map(async ([ts,a],h)=>[ts,a.map(r=>r[0]),
      await Promise.all(a.map(async (_,i)=>(await forecast({station:i,hour:h},series)).forecast))])).then(x=>x.slice(-49));
  } catch { check(false,503,"Nguồn mô phỏng chưa sẵn sàng. Hãy chọn Phát lại."); }
}

export async function loadCatalog() {
  catalog ??= unpack(catalog64).then(buf=>{
    const [list,graph]=JSON.parse(new TextDecoder().decode(buf));
    return {list,graph,byId:new Map(list.map(m=>[m[0],m]))};
  });
  return catalog;
}
export async function search(q) {
  check(q?.trim() && q.length<=100);
  return (await loadCatalog()).list.filter(m=>m[1].toLowerCase().includes(q.trim().toLowerCase())).slice(0,12);
}
async function recommendations({id,limit=10}) {
  check(Number.isInteger(id)&&within(id,1,999999)&&Number.isInteger(limit)&&within(limit,1,20));
  const {byId,graph}=await loadCatalog(), movie=byId.get(id);
  check(movie,404,"Không tìm thấy phim.");
  const items=(graph[id]||[]).slice(0,limit).map(([mid,s,n])=>[...byId.get(mid),s,n]);
  const genres=m=>m[2].split("|").filter(g=>g&&g!=="(no genres listed)").sort();
  const source_genres=genres(movie);
  return {movie,items,analytics:{source_genres,
    avg_similarity:round(avg(items.map(m=>m[5]))||0),
    avg_rec_rating:round(avg(items.map(m=>m[3]).filter(Number.isFinite))||0,2),
    max_common_raters:Math.max(0,...items.map(m=>m[6])),
    shared_genres:items.map(m=>({id:m[0],genres:genres(m).filter(g=>source_genres.includes(g))}))}};
}
export async function predict(project,body) {
  const fields={da1:["x"],da2:["x"],da3:["station","hour","value"],da4:["id","limit"]};
  check(Object.hasOwn(fields,project) && body && Object.keys(body).every(k=>fields[project].includes(k)));
  return ({da1:flowers,da2:cells,da3:forecast,da4:recommendations})[project](body);
}
