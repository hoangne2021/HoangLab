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
