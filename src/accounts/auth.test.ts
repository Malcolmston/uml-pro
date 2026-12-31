import {createHmac} from "node:crypto";
import { expect, test } from "bun:test";
import { memoryAdapter } from "better-auth/adapters/memory";
import { makeAuth, googleCredentials } from "./auth";
import { sessionCheck } from "./session";
import { protectedPage } from "./access";

const person = { name: "Ada", username: "Ada_L", age: 36, password: "correct horse" };

function start() {
    const db = { user: [] as Record<string, unknown>[], session: [], account: [] as Record<string, unknown>[], verification: [], rateLimit: [], passkey: [], twoFactor: [] };
    const auth = makeAuth(memoryAdapter(db));
    const post = async (path: string, body: unknown, cookie = "", origin = "http://localhost:3000") => {
        const res = await auth.handler(new Request(`http://localhost:3000/api/auth${path}`, {
            method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", host: "localhost:3000", origin, cookie },
        }));
        const data=await res.json().catch(()=>null);
        return { status: res.status, message:data?.message, data, cookie: res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") };
    };
    return { db, post, auth };
}

test("an account is made, and signs in by username in any case", async () => {
    const { db, post } = start();
    expect((await post("/sign-up/email", person)).status).toBe(200);
    expect(db.user[0]).toMatchObject({ name: "Ada", username: "ada_l", displayUsername: "Ada_L", age: 36, email: "ada_l@accounts.invalid" });
    expect(JSON.stringify(db)).not.toContain(person.password);
    expect((await post("/sign-in/username", { username: "ADA_L", password: person.password })).status).toBe(200);
    expect((await post("/sign-in/username", { username: "ada_l", password: "wrong password" })).status).toBe(401);
});

test("the server refuses what the form wouldn't send", async () => {
    const { db, post } = start();
    for (const wrong of [{ age: 12 }, { age: undefined }, { age: "36" }, { username: "a b" }, { username: undefined }, { name: " " }, { password: "short" }]) {
        expect((await post("/sign-up/email", { ...person, ...wrong })).status).toBe(400);
    }
    expect((await post("/sign-up/email", { ...person, age: 12 })).message).toBe("You need to be 13 or older to have an account.");
    expect(db.user).toHaveLength(0);
});

test("a username belongs to one account, and nobody can claim an email", async () => {
    const { db, post } = start();
    await post("/sign-up/email", { ...person, email: "someone@gmail.com", emailVerified: true });
    expect(db.user[0]).toMatchObject({ email: "ada_l@accounts.invalid", emailVerified: false });
    expect((await post("/sign-up/email", { ...person, username: "ADA_l" })).status).toBeGreaterThanOrEqual(400);
    expect(db.user).toHaveLength(1);
});

test("changes are checked, need a session, and must come from the site", async () => {
    const { db, post } = start();
    const { cookie } = await post("/sign-up/email", person);
    expect((await post("/update-user", { age: 5 }, cookie)).status).toBe(400);
    expect((await post("/update-user", { age: 40 })).status).toBe(401);
    expect((await post("/update-user", { age: 40 }, cookie, "https://evil.example")).status).toBe(403);
    expect((await post("/update-user", { age: 40 }, cookie)).status).toBe(200);
    expect((await post("/update-user", { username: "Ada_2" }, cookie)).status).toBe(200);
    expect(db.user[0]).toMatchObject({ age: 40, username: "ada_2", displayUsername: "Ada_2" });
});

test("a real signed session can open the workspace; logout invalidates access", async () => {
    const { post, auth } = start();
    const verify = sessionCheck(auth);
    const page = (cookie = "") => protectedPage(new Request("http://localhost:3000/dashboard", {
        headers: { host: "localhost:3000", cookie },
    }), "dashboard", "workspace", verify);
    expect((await page()).status).toBe(302);
    const { cookie, status } = await post("/sign-up/email", person);
    expect(status).toBe(200);
    expect((await page(cookie)).status).toBe(200);
    expect((await post("/sign-out", {}, cookie)).status).toBe(200);
    expect((await page(cookie)).status).toBe(302);
});

test("Google OAuth starts with the app callback and basic identity scopes", async () => {
    const db = { user: [], session: [], account: [], verification: [], rateLimit: [], passkey: [], twoFactor: [] };
    const auth = makeAuth(memoryAdapter(db), { clientId:"example.apps.googleusercontent.com", clientSecret:"test-only-secret" });
    const res = await auth.handler(new Request("http://localhost:3000/api/auth/sign-in/social", {
        method:"POST", headers:{"content-type":"application/json",host:"localhost:3000",origin:"http://localhost:3000"},
        body:JSON.stringify({provider:"google",callbackURL:"/dashboard",disableRedirect:true})
    }));
    expect(res.status).toBe(200);
    const body=await res.json() as {url:string};
    const url=new URL(body.url);
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("redirect_uri")).toBe("http://localhost:3000/api/auth/callback/google");
    expect(url.searchParams.get("client_id")).toBe("example.apps.googleusercontent.com");
    expect(url.searchParams.get("state")).toBeTruthy();
    expect(url.searchParams.get("scope")).toContain("openid");
    expect(url.searchParams.get("scope")).not.toContain("drive");
    expect(body.url).not.toContain("test-only-secret");
});


test("Google credentials tolerate accidental CLI line endings", () => {
    expect(googleCredentials("client.apps.googleusercontent.com\n", "secret\r\n")).toEqual({clientId:"client.apps.googleusercontent.com",clientSecret:"secret"});
    expect(googleCredentials(" ", "secret")).toBeUndefined();
});

test("authenticator codes require enrollment and a second factor for password sign-in",async()=>{
    const {post,auth}=start();
    const signed=await post("/sign-up/email",person);
    const enrollment=await post("/two-factor/enable",{password:person.password,method:"totp"},signed.cookie);
    expect(enrollment.status).toBe(200);
    const secret=new URL(enrollment.data.totpURI).searchParams.get("secret")!;
    const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    let bits="";
    for(const ch of secret.toUpperCase().replace(/=+$/,""))bits+=alphabet.indexOf(ch).toString(2).padStart(5,"0");
    const key=Buffer.from(bits.match(/.{8}/g)!.map(s=>parseInt(s,2)));
    const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30_000)));
    const digest=createHmac("sha1",key).update(counter).digest();
    const offset=digest[digest.length-1]!&15;
    const code=String((digest.readUInt32BE(offset)&0x7fffffff)%1_000_000).padStart(6,"0");
    const verification=await post("/two-factor/verify-totp",{code,trustDevice:false},signed.cookie);
    expect(verification.status).toBe(200);
    await post("/sign-out",{},verification.cookie||signed.cookie);
    const challenge=await post("/sign-in/username",{username:person.username,password:person.password});
    expect(challenge.status).toBe(200);expect(challenge.data.twoFactorRedirect).toBe(true);
    const verify=sessionCheck(auth);
    expect(await verify(new Headers({host:"localhost:3000",cookie:challenge.cookie}))).toBeNull();
    const wrong=await post("/two-factor/verify-backup-code",{code:"wrong-code",trustDevice:false},challenge.cookie);
    expect(wrong.status).not.toBe(200);
    const recovery=await post("/two-factor/verify-backup-code",{code:enrollment.data.backupCodes[0],trustDevice:false},challenge.cookie);
    expect(recovery.status).toBe(200);
    expect(await verify(new Headers({host:"localhost:3000",cookie:recovery.cookie}))).not.toBeNull();
});
test("passkey registration is session-bound and requires verified authenticators",async()=>{
    const {post,auth}=start();
    const options=(cookie="")=>auth.handler(new Request("http://localhost:3000/api/auth/passkey/generate-register-options",{headers:{host:"localhost:3000",origin:"http://localhost:3000",cookie}}));
    expect((await options()).status).toBeGreaterThanOrEqual(400);
    const signed=await post("/sign-up/email",person);
    const r=await options(signed.cookie);expect(r.status).toBe(200);
    const info=await r.json();expect(info.rp.id).toBe("localhost");expect(info.authenticatorSelection.userVerification).toBe("required");
});

test("Apple OAuth uses only app callback, identity scopes and opaque state",async()=>{
    const db={user:[],session:[],account:[],verification:[],rateLimit:[],passkey:[],twoFactor:[]};
    const auth=makeAuth(memoryAdapter(db),undefined,{clientId:"app.umlpro.web.dev",clientSecret:"test-only-secret"});
    const response=await auth.handler(new Request("http://localhost:3000/api/auth/sign-in/social",{
        method:"POST",headers:{"content-type":"application/json",host:"localhost:3000",origin:"http://localhost:3000"},
        body:JSON.stringify({provider:"apple",callbackURL:"/dashboard",disableRedirect:true})
    }));
    expect(response.status).toBe(200);
    const url=new URL((await response.json()).url);
    expect(url.origin).toBe("https://appleid.apple.com");
    expect(url.searchParams.get("client_id")).toBe("app.umlpro.web.dev");
    expect(url.searchParams.get("redirect_uri")).toBe("http://localhost:3000/api/auth/callback/apple");
    expect(url.searchParams.get("state")).toBeTruthy();
    expect(url.href).not.toContain("test-only-secret");
});

test("passkey setup requires a fresh login and works after signing in again",async()=>{
    const {db,auth,post}=start();
    const options=(cookie:string)=>auth.handler(new Request("http://localhost:3000/api/auth/passkey/generate-register-options",{
        headers:{host:"localhost:3000",origin:"http://localhost:3000",cookie},
    }));
    const old=await post("/sign-up/email",person);
    Object.assign(db.session[0]!,{createdAt:new Date(Date.now()-25*3600000)});
    const rejected=await options(old.cookie);
    expect(rejected.status).toBe(403);
    expect((await rejected.json()).code).toBe("SESSION_NOT_FRESH");
    const again=await post("/sign-in/username",{username:person.username,password:person.password},old.cookie);
    expect(again.status).toBe(200);
    const result=await options(again.cookie);
    expect(result.status).toBe(200);
    expect((await result.json()).authenticatorSelection).toMatchObject({residentKey:"required",userVerification:"required"});
});
