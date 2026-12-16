import { prompts } from "./prompts.ts";

// Bearer credentials are explicit headers; no browser cookies are used.
// The RPC authenticates every host/player operation and grants no table access.
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-mortplash-host",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "3600",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
const respond = (data: unknown, status = 200) => Response.json(data, { status, headers });
async function readBody(request: Request): Promise<Record<string, unknown>> {
  const token=request.headers.get('x-mortplash-host')||'';
  const limit=/^[a-f0-9]{64}$/.test(token)?262144:4096;
  if (Number(request.headers.get("content-length"))>limit) throw new RangeError();
  const reader=request.body?.getReader();
  if (!reader) throw new SyntaxError();
  let raw="",length=0;
  const decoder=new TextDecoder();
  try {
    for (;;) {
      const { done,value }=await reader.read();
      if (done) break;
      length+=value.byteLength;
      if (length>limit) { await reader.cancel(); throw new RangeError(); }
      raw+=decoder.decode(value,{stream:true});
    }
    raw+=decoder.decode();
  } finally { reader.releaseLock(); }
  const body=JSON.parse(raw);
  if (!body||typeof body!=="object"||Array.isArray(body)||typeof body.action!=="string") throw new SyntaxError();
  if(length>4096&&!['question_bank_save','question_bank_import_preview','question_bank_import_apply'].includes(body.action))throw new RangeError();
  return body;
}
Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response(null,{status:204,headers});
  if (request.method !== "POST") return respond({error:"Method not allowed."},405);
  try {
    const body=await readBody(request);
    if (body.action === "join" && typeof body.nickname === "string") body.nickname=body.nickname.normalize("NFKC").trim().replace(/\s+/g," ");
    let keys: Record<string,string>={};
    try { keys=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}"); } catch {}
    const key=keys.default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const url=Deno.env.get("SUPABASE_URL");
    if (!key||!url) return respond({error:"The game is getting ready. Please try again shortly."},503);
    const response=await fetch(url+"/rest/v1/rpc/mortplash_web_api",{
      method:"POST",
      headers:{"Content-Type":"application/json",apikey:key,...(key.startsWith("sb_secret_")?{}:{Authorization:"Bearer "+key})},
      body:JSON.stringify({
        _request:body,
        _host_token:request.headers.get("x-mortplash-host")||"",
        _player_token:request.headers.get("authorization")?.replace(/^Bearer /,"")||"",
        _client_ip:request.headers.get("cf-connecting-ip")||request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()||"unknown",
      }),
    });
    const result=await response.json();
    if (!response.ok) {
      console.error("Mortplash web database request failed",result.code??response.status);
      return respond({error:"Could not reach the game. Please try again shortly."},503);
    }
    const data=result.data;
    if (data?.room) {
      if (data.room.gameMode !== "quiz") {
        data.room.prompt=Number.isInteger(data.room.promptId)?prompts[data.room.promptId]??null:null;
      }
      delete data.room.promptId;
    }
    return respond(data,Number.isInteger(result.status)?result.status:500);
  } catch (error) {
    if (error instanceof RangeError) return respond({error:"This request is too large."},413);
    if (error instanceof SyntaxError) return respond({error:"Invalid request."},400);
    console.error("Mortplash web request failed");
    return respond({error:"Could not reach the game. Please try again shortly."},503);
  }
});
