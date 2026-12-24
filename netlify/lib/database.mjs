import {publicRow, revision} from "./admin.mjs";
import {check, loadCatalog} from "./models.mjs";

const columns = {
  prediction_logs:["id","actor","project","input_json","output_json","created_at","edited_at"],
  starred_items:["id","actor","project","label","input_json","output_json","created_at","edited_at"],
  saved_samples:["actor","project","input_json"],
  users:["name","role","created_at","display_name","locked"],
  catalog_movies:["movie_id","title","genres","mean_rating","ratings"],
  catalog_neighbors:["movie_id","neighbor_id","similarity","common_raters"]
};

async function readBatch(items, fn) {
  const result=[];
  for(let i=0;i<items.length;i+=8) result.push(...await Promise.all(items.slice(i,i+8).map(fn)));
  return result;
}

async function accountRows(store, table) {
  const {blobs}=await store.list({prefix:"user/"});
  const users=await readBatch(blobs, async ({key})=>{
    const record=await store.get(key,{type:"json"});
    if(!record) return null;
    // An explicit allowlist keeps credentials and sessions out of both export formats.
    const {uid,name}=record;
    return {uid,name,row:publicRow("users",name,null,record)};
  });
  const accounts=users.filter(Boolean);
  const rows={users:accounts.map(u=>u.row),
    prediction_logs:[],starred_items:[],saved_samples:[]};
  if(table==="users") return rows;
  await readBatch(accounts, async ({uid,name})=>{
    const data=await store.get("data/"+uid,{type:"json"});
    for(const [project,d] of Object.entries(data||{})) {
      if(!table||table==="prediction_logs") for(const r of d.history||[])
        rows.prediction_logs.push(publicRow("prediction_logs",name,project,r));
      if(!table||table==="starred_items") for(const r of d.stars||[])
        rows.starred_items.push(publicRow("starred_items",name,project,r));
      if(d.item) rows.saved_samples.push(publicRow("saved_samples",name,project,d.item));
    }
  });
  return rows;
}

function csvCell(value) {
  let s=String(value??"");
  if(typeof value==="string" && /^[\t\r\n]|^\s*[=+@-]/.test(s)) s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}

export async function database(store,path,query,reply) {
  const match=/^db\/(table|export)\/([a-z_]+)$/.exec(path);
  if(path==="db/overview") {
    const rows=await accountRows(store);
    return reply({engine:"blobs",label:"hoanglab-v1",tables:Object.entries(rows)
      .map(([name,data])=>({name,rows:data.length,source:"Blobs"}))});
  }
  check(match && Object.hasOwn(columns,match[2]),404,"Không tìm thấy bảng.");
  const [,action,name]=match;
  const keys=action==="export" && name==="users"?columns.users.slice(0,3):columns[name];
  const q=(query.get("q")||"").trim().toLowerCase(), project=query.get("project");
  const limit=Number(query.get("limit")??20), offset=Number(query.get("offset")??0);
  check(q.length<=200 && (!project || /^da[1-4]$/.test(project)) &&
    Number.isInteger(limit)&&limit>=1&&limit<=100&&Number.isSafeInteger(offset)&&offset>=0);
  let rows;
  if(name.startsWith("catalog_")) {
    const {list,graph}=await loadCatalog();
    rows=name==="catalog_movies"?list:Object.entries(graph).flatMap(([id,links])=>links.map(link=>[Number(id),...link]));
  } else {
    rows=(await accountRows(store,name))[name];
    if(keys.includes("project")) {
      if(project) rows=rows.filter(r=>r[keys.indexOf("project")]===project);
      rows.sort((a,b)=>(keys.includes("created_at")?b[keys.indexOf("created_at")]-a[keys.indexOf("created_at")]:0)||String(a[0]).localeCompare(String(b[0]))||String(a[1]).localeCompare(String(b[1])));
    }
  }
  if(q) rows=rows.filter(r=>r.some(v=>String(v??"").toLowerCase().includes(q)));
  if(action==="table") {
    const page=rows.slice(offset,offset+limit);
    return reply({columns:keys,rows:page,total:rows.length,
      revisions:name.startsWith("catalog_")?undefined:page.map(revision)});
  }
  if(name==="users") rows=rows.map(row=>row.slice(0,keys.length));
  const format=query.get("format")||"csv";
  check(["json","csv"].includes(format));
  const csv=format==="csv";
  const body=csv?"\uFEFF"+[keys,...rows].map(row=>row.map(csvCell).join(",")).join("\r\n")
    :JSON.stringify(rows.map(r=>Object.fromEntries(keys.map((key,i)=>[key,r[i]]))));
  check(Buffer.byteLength(body)<4200000,413,"Hãy lọc bớt dữ liệu trước khi xuất.");
  return new Response(body,{headers:{"Cache-Control":"private, no-store",
    "Content-Disposition":'attachment; filename="'+name+'.'+format+'"',
    "Content-Type":(csv?"text/csv":"application/json")+"; charset=utf-8"}});
}
