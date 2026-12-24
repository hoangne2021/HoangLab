import {createHash, randomBytes, randomUUID, scrypt, timingSafeEqual} from "node:crypto";
import {promisify} from "node:util";
import {check, info, live, predict, search} from "./models.mjs";

import {brief, editRow, userKey} from "./admin.mjs";
import {database} from "./database.mjs";

const derive=promisify(scrypt);
const digest=text=>createHash("sha256").update(text).digest("hex");
const now=()=>Math.floor(Date.now()/1000);
const cookie=(token="")=>"__Host-hoanglab="+token+"; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age="+(token?86400:0);
const reply=(value,status=200,headers={})=>Response.json(value,{status,headers:{"cache-control":"private, no-store",...headers}});
const loginRequired=()=>check(false,401,"Hãy đăng nhập lại.");
const db={engine:"blobs",label:"Netlify Blobs"};
const json=(store,key)=>store.get(key,{type:"json"});
const validPassword=p=>typeof p==="string" && p.length>=10 && p.length<=128;

async function credentials(password) {
  const salt=randomBytes(16).toString("hex");
  const hash=(await derive(password,salt,64)).toString("hex");
  return {salt,hash};
}
async function verify(account,pw) {
  check(typeof pw==="string" && pw.length<=128);
  const hash=await derive(pw,account?.salt || "0".repeat(32),64);
  check(account && timingSafeEqual(Buffer.from(account.hash,"hex"),hash),401,"Sai tài khoản hoặc mật khẩu.");
}

// Conditional writes protect simultaneous predictions and deletes from lost updates.
async function change(store,key,update) {
  for(let attempt=0;attempt<5;attempt++) {
    const old=await store.getWithMetadata(key,{type:"json"});
    const data=old?.data || {};
    const result=update(data);
    const write=await store.setJSON(key,data,old?{onlyIfMatch:old.etag}:{onlyIfNew:true});
    if(write.modified) return result;
  }
  check(false,409,"Dữ liệu đã thay đổi. Hãy thử lại.");
}

function canBookmark(p,b) {
  const id=b.id;
  if(p==="da1") return Array.isArray(b.x) && b.x.length===4 && b.x.every((v,i)=>Number.isFinite(v)&&v>=.1&&v<=[10,6,9,4][i]);
  if(p==="da3") return Number.isInteger(b.hour)&&b.hour>=0&&b.hour<168 && Number.isInteger(b.station)&&b.station>=0&&b.station<12;
  return Number.isInteger(id) && (p==="da4" ? id>0&&id<1000000 : id>=0&&id<569);
}

async function dispatch(req,store) {
  const url=new URL(req.url), path=url.pathname.slice(5), query=url.searchParams;
  const method=req.method;
  const get=method==="GET", del=method==="DELETE", post=method==="POST";
  check(get||post||del,405);
  if(!get) {
    check(req.headers.get("x-hoanglab-request")==="1" && req.headers.get("sec-fetch-site")!=="cross-site",403,"Yêu cầu bị từ chối.");
    check(Number(req.headers.get("content-length")||0)<=16384,413);
  }
  let b={};
  if(post) {
    const text=await req.text();
    check(Buffer.byteLength(text)<=16384,413);
    try { b=JSON.parse(text); } catch { check(false,400); }
    check(b && typeof b==="object" && !Array.isArray(b));
  }
  if(get && path==="health") return reply({ok:true,app:"HoangLab",db,modules:Object.keys(info)});
  const route=/^(da[1-4])\/(info|health|predict|search|live|history|stars|saved)(?:\/([a-z0-9-]+))?$/.exec(path);
  const [,project,action,id]=route || [];
  if(get && !id) {
    if(action==="info") return reply(info[project],200,{"cache-control":"public, max-age=300"});
    if(action==="health") return reply({ok:true});
    if(action==="search" && project==="da4") return reply(await search(query.get("q")));
    if(action==="live" && project==="da3") return reply(await live(Number(query.get("station"))));
  }
  const token=req.headers.get("cookie")?.match(/(?:^|;\s*)__Host-hoanglab=([a-f0-9]{64})(?:;|$)/)?.[1];
  const sessionKey=token && "session/"+digest(token);
  if(post && path==="logout") {
    if(sessionKey) await store.delete(sessionKey);
    return reply({ok:true},200,{"set-cookie":cookie()});
  }
  if(post && (path==="register"||path==="login")) {
    check(typeof b.name==="string" && /^[A-Za-z0-9_.-]{3,32}$/.test(b.name) && validPassword(b.password),
      422,"Tên gồm 3–32 chữ không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới. Mật khẩu 10–128 ký tự.");
    const key=userKey(b.name);
    let user;
    if(path==="register") {
      check(b.name.toLowerCase()!=="admin",409,"Tên đã được dành riêng.");
      user={name:b.name,uid:randomUUID(),role:"user",created_at:now(),...await credentials(b.password)};
      const {modified}=await store.setJSON(key,user,{onlyIfNew:true});
      check(modified,409,"Tên đã có người dùng.");
    } else {
      user=await json(store,key);
      await verify(user,b.password);
      check(!user.locked,403,"Tài khoản đã bị khóa. Hãy liên hệ quản trị viên.");
    }
    const newToken=randomBytes(32).toString("hex");
    await store.setJSON("session/"+digest(newToken),{uid:user.uid,name:user.name,version:user.version??0,expires:now()+86400});
    if(sessionKey) await store.delete(sessionKey);
    return reply({ok:true},200,{"set-cookie":cookie(newToken)});
  }
  const session=sessionKey && await json(store,sessionKey);
  const active=session && session.expires>now()?session:null;
  const account=active && await json(store,userKey(active.name));
  const user=account && !account.locked && account.uid===active.uid && (active.version??0)===(account.version??0)?account:null;
  const role=user?(user.role==="admin"?"admin":"user"):null;
  if(get && path==="session") return reply({name:user?.name??null,displayName:user?.displayName||"",role,mode:"local",db});
  const expected=req.headers.get("x-hoanglab-account");
  if(expected!==null && expected!==(user?.name||"")) check(false,409,"Tài khoản đã thay đổi. Hãy tải lại trang.");
  if(path.startsWith("db/")) {
    check(role==="admin",403,"Không có quyền truy cập.");
    if(post) {
      check(expected===user.name,409,"Hãy tải lại trang quản trị.");
      return reply(await editRow(store,path,b));
    }
    check(get,405);
    return database(store,path,query,reply);
  }
  const key=user && "data/"+user.uid;
  if(post && path==="change-password") {
    if(!user) loginRequired();
    check(validPassword(b.new_password));
    const accountKey=userKey(user.name);
    const old=await store.getWithMetadata(accountKey,{type:"json"});
    check(old?.data?.uid===user.uid && !old.data.locked && (old.data.version??0)===(user.version??0),409);
    await verify(old?.data,b.current_password);
    const version=(old.data.version??0)+1;
    const {modified}=await store.setJSON(accountKey,{...old.data,version,...await credentials(b.new_password)},{onlyIfMatch:old.etag});
    check(modified,409);
    const replacement=randomBytes(32).toString("hex");
    await store.setJSON("session/"+digest(replacement),{uid:user.uid,name:user.name,version,expires:now()+86400});
    await store.delete(sessionKey);
    return reply({ok:true},200,{"set-cookie":cookie(replacement)});
  }
  if(del && path==="history") {
    if(!user) loginRequired();
    return reply(await change(store,key,data=>{
      let deleted=0;
      for(const v of Object.values(data)) {
        deleted+=v.history.length;
        v.history=[];
      }
      return {deleted};
    }));
  }
  check(route && (!id || ["history","stars"].includes(action) && del),404,"Không tìm thấy.");
  const empty=()=>({history:[],stars:[],item:null});
  const mutate=fn=>change(store,key,data=>fn(data[project]??=empty()));
  if(post && action==="predict") {
    const output=await predict(project,b);
    if(user && !(project==="da4" && query.get("preview")==="1")) {
      const row={id:randomUUID(),input:b,output:brief(project,output),created_at:now()};
      await mutate(d=>{
        d.history.unshift(row);
        d.history.length=Math.min(2000,d.history.length);
      });
    }
    return reply(output);
  }
  if(!user) loginRequired();
  if(get && ["history","saved"].includes(action)) {
    const data=(await json(store,key))?.[project] || empty();
    if(action==="saved") return reply({item:data.item});
    const limit=Number(query.get("limit")??30);
    check(Number.isInteger(limit)&&limit>0&&limit<=2000);
    return reply({history:data.history.slice(0,limit),stars:data.stars,total:data.history.length});
  }
  if(action==="saved" && (post||del)) {
    check(del || canBookmark(project,b));
    return reply(await mutate(d=>({item:d.item=del?null:b})));
  }
  if(post && action==="stars") {
    check(typeof b.label==="string" && b.label.length>0 && b.label.length<=120 &&
      b.input && typeof b.input==="object" && b.output && typeof b.output==="object");
    return reply(await mutate(d=>{
      const saved=d.stars.find(s=>JSON.stringify(s.input)===JSON.stringify(b.input));
      if(saved) return saved;
      const entry={id:randomUUID(),input:b.input,output:b.output,label:b.label,created_at:now()};
      d.stars=[entry,...d.stars].slice(0,100);
      return entry;
    }));
  }
  if(del && (action==="history" || (action==="stars"&&id))) {
    return reply(await mutate(d=>{
      const n=d[action].length;
      d[action]=id?d[action].filter(r=>r.id!==id):[];
      const deleted=n-d[action].length;
      check(!id || deleted,404,"Không tìm thấy phiên đã chọn.");
      return {deleted};
    }));
  }
  check(false,404);
}

export async function handle(req,store) {
  try { return await dispatch(req,store); }
  catch(e) {
    if(e.status>=400&&e.status<500) return reply({error:e.message},e.status);
    console.error("HoangLab request failed",e.name,e.status||500);
    return reply({error:"Dịch vụ chưa sẵn sàng. Vui lòng thử lại."},503);
  }
}
