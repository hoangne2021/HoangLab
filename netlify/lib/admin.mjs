import {createHash} from "node:crypto";
import {check, info, predict} from "./models.mjs";

export const userKey=name=>"user/"+createHash("sha256").update(name.toLowerCase()).digest("hex");
export function brief(p,o) {
  if (p==="da4") return {movie:o.movie[1],count:o.items.length,top_match:o.items[0]?.[1]};
  if (p==="da3") return {forecast:o.forecast,current:o.current,aqi_band:o.aqi_band};
  return {label:o.label,p:o.p,diagnosis:o.diagnosis,species:o.species};
}

// Only these public row fields participate in conflict detection. Never expose the
// account blob, its ETag, its credential data, or a client-selected storage key.
export const revision=row=>createHash("sha256").update(JSON.stringify(row)).digest("hex");
export function publicRow(table, name, project, record) {
  if(table==="users") return [name,record.role==="admin"?"admin":"user",record.created_at??null,
    record.displayName||"",record.locked===true];
  if(table==="saved_samples") return [name,project,JSON.stringify(record)];
  return [record.id,name,project,...(table==="starred_items"?[record.label]:[]),
    JSON.stringify(record.input),JSON.stringify(record.output),record.created_at,record.edited_at??null];
}

const conflict="Bản ghi đã thay đổi. Hãy đóng cửa sổ, làm mới và kiểm tra lại.";
function fields(obj, keys) {
  check(obj && typeof obj==="object" && !Array.isArray(obj) &&
    Object.keys(obj).length===keys.length && keys.every(k=>Object.hasOwn(obj,k)));
}

async function validateSample(project, input) {
  if(project==="da2") {
    fields(input,["id"]);
    check(info.da2.cases.some(c=>c.id===input.id),422,"Mã mẫu không có trong bộ Wisconsin.");
  } else {
    fields(input,project==="da1"?["x"]:project==="da3"?["station","hour"]:["id"]);
    await predict(project,input);
  }
}

export async function editRow(store,path,b) {
  const match=/^db\/(edit|remove)\/(users|prediction_logs|starred_items|saved_samples)$/.exec(path);
  check(match,405,"Bảng này chỉ cho phép xem.");
  const [,action,table]=match, removing=action==="remove";
  const account=table==="users", sample=table==="saved_samples";
  fields(b,["actor","revision",...(account?[]:["project"]),...(account||sample?[]:["id"]),...(removing?[]:["changes"])]);
  const {actor,project,id,changes}=b;
  check(typeof actor==="string" && /^[\w.-]{3,32}$/.test(actor) && typeof b.revision==="string");
  const key=userKey(actor);
  const owner=await store.getWithMetadata(key,{type:"json"});
  check(owner?.data?.name===actor,409,conflict);
  const user=owner.data;
  const verify=record=>check(record && revision(publicRow(table,actor,project,record))===b.revision,409,conflict);
  // Do not retry a stale administrator's change on top of someone else's write.
  const save=async (key,blob)=>{
    const written=await store.setJSON(key,blob.data,{onlyIfMatch:blob.etag});
    check(written.modified,409,conflict);
    return {ok:true};
  };
  if(account) {
    check(!removing,405,"Không thể xóa tài khoản ở đây.");
    verify(user);
    fields(changes,["displayName","locked"]);
    const {displayName,locked}=changes;
    check(typeof displayName==="string" && displayName.trim().length<=60 && !/[\x00-\x1f\x7f]/.test(displayName));
    check(typeof locked==="boolean");
    check(!locked || user.role!=="admin",403,"Không thể khóa tài khoản quản trị.");
    user.displayName=displayName.trim();
    if(locked!==Boolean(user.locked)) {
      user.locked=locked;
      user.version=(user.version??0)+1;
    }
    return save(key,owner);
  }
  check(typeof project==="string" && /^da[1-4]$/.test(project));
  const dataKey="data/"+user.uid;
  const blob=await store.getWithMetadata(dataKey,{type:"json"});
  const data=blob?.data?.[project];
  check(data,409,conflict);
  if(sample) {
    verify(data.item);
    if(!removing) {
      fields(changes,["input"]);
      await validateSample(project,changes.input);
    }
    data.item=removing?null:changes.input;
  } else {
    const star=table==="starred_items";
    const records=star?data.stars:data.history;
    const index=records.findIndex(r=>r.id===id);
    const row=records[index];
    verify(row);
    if(removing) records.splice(index,1);
    else {
      if(star) {
        fields(changes,["label"]);
        check(typeof changes.label==="string" && changes.label.trim().length>0 && changes.label.trim().length<=120);
        row.label=changes.label.trim();
      } else {
        fields(changes,["input"]);
        row.output=brief(project,await predict(project,changes.input));
        row.input=changes.input;
      }
      row.edited_at=Math.floor(Date.now()/1000);
    }
  }
  return save(dataKey,blob);
}
