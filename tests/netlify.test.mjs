import {test} from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {handle} from "../netlify/lib/api.mjs";
import {predict,info,search} from "../netlify/lib/models.mjs";

test("Netlify models match reference outputs",async()=>{
  const r=await predict("da1",{x:[5.1,3.5,1.4,.2]});
  assert.equal(r.species,"Setosa");
  assert.equal(r.confidence,.976349);
  let hits=0;
  for(const {x,actual} of info.da2.cases) hits+=Number((await predict("da2",{x})).label===actual);
  assert.equal(hits,111);
  for (const [hour,row] of info.da3.rows.entries())
    for (const [station,expected] of row[2].entries())
      assert.equal((await predict("da3",{station,hour})).forecast,expected);
  assert.equal((await predict("da3",{hour:74,station:3,value:80})).forecast,104.0762);
  assert.equal((await predict("da4",{id:1})).items[0][0],3114);
  assert.equal((await search("Toy Story"))[0][0],1);
});

class Store {
  records=new Map();
  async getWithMetadata(k){return structuredClone(this.records.get(k) || null)}
  async get(k){return (await this.getWithMetadata(k))?.data??null}
  async delete(k){this.records.delete(k)}
  async setJSON(k,v,options={}) {
    const prev=this.records.get(k);
    if((options.onlyIfNew&&prev)||(options.onlyIfMatch&&prev?.etag!==options.onlyIfMatch)) return {modified:false};
    this.records.set(k,{data:structuredClone(v),etag:String(Number(prev?.etag||0)+1)});
    return {modified:true};
  }
}
test("History, account isolation, stars, retries and deletion",async()=>{
  const store=new Store();
  const client=()=>{
    let cookie="";
    return async (path,method="GET",data,status=200,headers={})=>{
      const req=new Request("https://example.test/api/"+path,{method,body:JSON.stringify(data),
        headers:{cookie,"x-hoanglab-request":"1",...headers}});
      const res=await handle(req,store);
      const output=await res.json();
      assert.equal(res.status,status,path+" "+JSON.stringify(output).slice(0,80));
      if(res.headers.has("set-cookie")) cookie=res.headers.get("set-cookie").split(";")[0];
      return output;
    };
  };
  const a=client(),b=client(),sample={x:[5.1,3.5,1.4,.2]},pw=randomBytes(12).toString("hex");
  await a("history","DELETE",undefined,401);
  await a("register","POST",{name:"abc",password:pw});
  await b("register","POST",{name:"ABC",password:pw},409);
  await b("register","POST",{name:"def",password:pw});
  await a("da1/saved","POST",sample);
  await a("da1/stars","POST",{input:sample,output:{},label:"Iris"});
  await a("da4/predict?preview=1","POST",{id:1});
  assert.equal((await a("da4/history")).total,0);
  await Promise.all([a("da1/predict","POST",sample),a("da1/predict","POST",sample)]);
  const {total,history}=await a("da1/history?limit=1");
  assert.equal(total,2);
  assert.equal(history.length,1);
  const id=history[0].id;
  await b("da1/history/"+id,"DELETE",undefined,404);
  await a("da2/history/"+id,"DELETE",undefined,404);
  await a("da1/history","DELETE",undefined,403,{"sec-fetch-site":"cross-site"});
  await a("history","DELETE",undefined,409,{"x-hoanglab-account":"def"});
  await b("da1/predict","POST",sample);
  await a("da4/predict","POST",{id:1});
  assert.equal((await a("da1/history/"+id,"DELETE")).deleted,1);
  assert.equal((await a("da1/history","DELETE")).deleted,1);
  assert.equal((await a("history","DELETE")).deleted,1);
  assert.equal((await b("da1/history")).total,1);
  assert.equal((await a("da1/history")).stars.length,1);
  assert.deepEqual((await a("da1/saved")).item,sample);
  await a("logout","POST",{});
  await a("da1/history","GET",undefined,401);
});

test("Admin access requires a provisioned role, respects revocation and only returns public fields",async()=>{
  const store=new Store();
  store.list=async ({prefix})=>({blobs:[...store.records.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))});
  let cookie="";
  async function request(path,status=200,data,method=data?"POST":"GET") {
    const res=await handle(new Request("https://example.test/api/"+path,{method,headers:{cookie,"x-hoanglab-request":"1"},body:JSON.stringify(data)}),store);
    assert.equal(res.status,status,path);
    if(res.headers.has("set-cookie")) cookie=res.headers.get("set-cookie").split(";")[0];
    return res.headers.get("content-type").includes("json")?res.json():res.text();
  }
  await request("db/overview",403);
  const password=randomBytes(24).toString("hex");
  await request("register",409,{name:"AdMin",password});
  const login={name:"student",password};
  await request("register",200,{...login,role:"admin"});
  assert.equal((await request("session")).role,"user");
  await request("db/table/users",403);
  await request("db/export/users?format=json",403);
  await request("da1/predict",200,{x:[5.1,3.5,1.4,.2]});
  await request("da1/stars",200,{input:{},output:{},label:"=1+1"});
  await request("da1/saved",200,{x:[5.1,3.5,1.4,.2]});
  await request("logout",200,{});
  const record=[...store.records].find(([key])=>key.startsWith("user/"))[1].data;
  record.role="admin";
  await request("login",200,login);
  assert.equal((await request("session")).role,"admin");
  const ov=await request("db/overview");
  assert.deepEqual(ov.tables.map(t=>t.rows),[1,1,1,1]);
  for(const tbl of [...ov.tables.map(t=>t.name),"catalog_movies","catalog_neighbors"]){
    const data=await request("db/table/"+tbl+"?limit=1");
    assert.equal(data.rows.length,1);
    assert.equal(data.columns.length,data.rows[0].length);
  }
  assert.equal((await request("db/table/prediction_logs?project=da2")).total,0);
  assert.equal((await request("db/table/catalog_movies?q=toy%20story&offset=1&limit=1")).rows.length,1);
  assert.deepEqual(Object.keys((await request("db/export/users?format=json"))[0]),["name","role","created_at"]);
  assert.match(await request("db/export/starred_items?format=csv"),/"'=1\+1"/);
  await request("db/table/sessions",404);
  await request("db/table/users?offset=-4",422);
  await request("db/logs",405,undefined,"DELETE");
  const previous=cookie;
  await request("change-password",200,{current_password:password,new_password:randomBytes(18).toString("hex")});
  const current=cookie;
  assert.notEqual(current,previous);
  cookie=previous;
  await request("db/overview",403);
  cookie=current;
  await request("db/overview");
  record.role="user";
  const saved=[...store.records].find(([key])=>key.startsWith("user/"))[1].data;
  saved.role="user";
  await request("db/overview",403);
});

test("Admin edits are scoped, validated and conditional, with session revocation on lock",async()=>{
  const store=new Store();
  store.list=async ({prefix})=>({blobs:[...store.records.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))});
  const password=randomBytes(18).toString("hex");
  function client(name) {
    let cookie="";
    return async (path,body,status=200,extra={})=>{
      const res=await handle(new Request("https://example.test/api/"+path,{
        method:body?"POST":"GET", body:JSON.stringify(body),
        headers:{cookie,"x-hoanglab-request":"1",...(path.startsWith("db/")?{"x-hoanglab-account":name}:{}),...extra}
      }),store);
      assert.equal(res.status,status,path);
      if(res.headers.has("set-cookie")) cookie=res.headers.get("set-cookie").split(";")[0];
      return res.json();
    };
  }
  const admin=client("teacher"), student=client("student");
  await admin("register",{name:"teacher",password});
  const teacher=[...store.records].find(([k])=>k.startsWith("user/"))[1];
  teacher.data.role="admin";
  await student("register",{name:"student",password});
  const first={x:[5.1,3.5,1.4,.2]},second={x:[6.5,3,5.8,2.2]};
  for(const input of [first,second]) await student("da1/predict",input);
  await student("da1/stars",{label:"Iris",input:first,output:{}});
  await student("da1/saved",first);
  await admin("da1/saved",second);
  const getRow=async(table,actor="student",project="da1")=>{
    const data=await admin("db/table/"+table);
    const i=data.rows.findIndex(r=>r[data.columns.indexOf(table==="users"?"name":"actor")]===actor &&
      (table==="users"||r[data.columns.indexOf("project")]===project));
    assert.ok(i>=0);
    const row=Object.fromEntries(data.columns.map((k,j)=>[k,data.rows[i][j]]));
    return {actor,revision:data.revisions[i],...(row.project?{project}:{}),...(row.id?{id:row.id}:{})};
  };
  const path="db/edit/prediction_logs";
  const target=await getRow("prediction_logs");
  const patch={...target,changes:{input:{x:[5.9,2.8,4.3,1.3]}}};
  await student(path,patch,403);
  await admin(path,patch,403,{"sec-fetch-site":"cross-site"});
  await admin(path,patch,409,{"x-hoanglab-account":"student"});
  await admin(path,{...patch,actor:"teacher"},409);
  await admin(path,{...patch,changes:{input:first,output:{}}},422);
  await admin(path,{...patch,changes:{input:{x:[100,0,0,0]}}},422);
  await admin("db/edit/catalog_movies",patch,405);
  await admin(path,patch);
  await admin("db/remove/prediction_logs",target,409);
  let history=(await student("da1/history")).history;
  assert.equal(history.length,2);
  const edited=history.find(r=>r.id===target.id);
  assert.equal(edited.output.species,"Versicolor");
  assert.ok(edited.edited_at>=edited.created_at);
  await admin("db/remove/prediction_logs",await getRow("prediction_logs"));
  assert.equal((await student("da1/history")).total,1);
  const star=await getRow("starred_items");
  await admin("db/edit/starred_items",{...star,changes:{label:"  New name  "}});
  assert.equal((await student("da1/history")).stars[0].label,"New name");
  await admin("db/remove/starred_items",await getRow("starred_items"));
  assert.deepEqual((await student("da1/history")).stars,[]);
  const saved=await getRow("saved_samples");
  const original=store.setJSON.bind(store);
  store.setJSON=async (key,value,options)=>{
    assert.ok(options.onlyIfMatch);
    return {modified:false};
  };
  await admin("db/edit/saved_samples",{...saved,changes:{input:second}},409);
  store.setJSON=original;
  assert.deepEqual((await student("da1/saved")).item,first);
  await admin("db/edit/saved_samples",{...saved,changes:{input:second}});
  await admin("db/remove/saved_samples",saved,409);
  await admin("db/remove/saved_samples",await getRow("saved_samples"));
  assert.equal((await student("da1/saved")).item,null);
  assert.deepEqual((await admin("da1/saved")).item,second);
  for(const [project,source,input] of [
    ["da2",{id:info.da2.cases[0].id},{id:info.da2.cases[1].id}],
    ["da3",{station:1,hour:70},{station:2,hour:90}],
    ["da4",{id:1},{id:2}],
  ]){
    await student(project+"/saved",source);
    const selection=await getRow("saved_samples","student",project);
    await admin("db/edit/saved_samples",{...selection,changes:{input}});
    assert.deepEqual((await student(project+"/saved")).item,input);
  }
  const member=await getRow("users"), changes={locked:true,displayName:"Sinh viên"};
  await admin("db/edit/users",{...member,changes:{...changes,role:"admin"}},422);
  await admin("db/edit/users",{...await getRow("users","teacher"),changes},403);
  await admin("db/remove/users",member,405);
  await admin("db/edit/users",{...member,changes});
  assert.equal((await student("session")).name,null);
  await student("login",{name:"student",password},403);
  await admin("db/edit/users",{...await getRow("users"),changes:{...changes,locked:false}});
  assert.equal((await student("session")).name,null);
  await student("login",{name:"student",password});
  assert.equal((await student("session")).displayName,"Sinh viên");
  assert.equal((await student("session")).role,"user");
});
