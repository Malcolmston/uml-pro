import {expect,test} from "bun:test";
import {databaseUrlFor} from "./database-config";
const preview={VERCEL_ENV:"preview",VERCEL_GIT_COMMIT_REF:"development",DATABASE_URL:"postgresql://test@example.com/db"};
test("development preview cannot fall back to shared database",()=>{
    expect(()=>databaseUrlFor(preview)).toThrow("not configured");
    expect(()=>databaseUrlFor({...preview,UMLDEV_DATABASE_URL:"postgresql://test@example-pooler.com/db"})).toThrow("must not match");
    expect(databaseUrlFor({...preview,UMLDEV_DATABASE_URL:"postgresql://test@dev.example.com/db"})).toBe("postgresql://test@dev.example.com/db");
});
test("explicit dev domain origin selects isolated database; production stays unchanged",()=>{
    const env={...preview,VERCEL_GIT_COMMIT_REF:undefined,APP_ORIGIN:"https://dev.umlpro.app",UMLDEV_DATABASE_URL:"postgresql://test@dev.example.com/db"};
    expect(databaseUrlFor(env)).toBe(env.UMLDEV_DATABASE_URL);
    expect(databaseUrlFor({...env,VERCEL_ENV:"production"})).toBe(env.DATABASE_URL);
});
