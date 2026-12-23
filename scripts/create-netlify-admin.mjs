// Run from a linked, already deployed project. No credentials are passed on the command line.
import {randomBytes,randomUUID,createHash,scryptSync} from "node:crypto";
import {readFileSync,writeFileSync,mkdtempSync,rmSync,realpathSync} from "node:fs";
import {tmpdir} from "node:os";
import {resolve,dirname,join,sep} from "node:path";
import {execFileSync} from "node:child_process";

const [siteId,destination]=process.argv.slice(2);
if(!siteId || !destination || JSON.parse(readFileSync(".netlify/state.json","utf8")).siteId!==siteId)
  throw Error("Run this in the linked project with its site ID and a private output path.");
if((realpathSync(dirname(resolve(destination)))+sep).startsWith(realpathSync(".")+sep))
  throw Error("Save the password outside the project.");
const cli=process.env.NETLIFY_BIN||"netlify", store="hoanglab-v1", name="admin";
const key="user/"+createHash("sha256").update(name).digest("hex");
const listing=JSON.parse(execFileSync(cli,["blobs:list",store,"--prefix",key,"--json"],{encoding:"utf8"}));
if(listing.blobs.length) throw Error("Account already exists. Refusing to overwrite.");
const password=randomBytes(24).toString("base64url");
const salt=randomBytes(16).toString("hex");
const data={uid:randomUUID(),name,role:"admin",salt,hash:scryptSync(password,salt,64).toString("hex"),created_at:Math.floor(Date.now()/1000)};
const temp=mkdtempSync(join(tmpdir(),"hoanglab-"));
try {
  const seed=join(temp,"record.json");
  writeFileSync(seed,JSON.stringify(data),{flag:"wx",mode:0o600});
  writeFileSync(destination,["HoangLab / Netlify","Trang quản trị  /db","Tên đăng nhập  "+name,"Mật khẩu tạm  "+password,
    "Vào Tài khoản → Đổi mật khẩu sau khi đăng nhập. Giữ riêng tệp này, xóa sau khi đổi mật khẩu.",""].join("\n"),{flag:"wx",mode:0o600});
  execFileSync(cli,["blobs:set",store,key,"--input",seed],{stdio:["ignore","pipe","pipe"]});
  console.log("Created administrator for site",siteId);
} finally {
  rmSync(temp,{recursive:true,force:true});
}
