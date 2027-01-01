import {expect,test} from "bun:test";
import {blankSnapshot,canEdit,projectCommand,snapshotSchema} from "./contracts";
import {githubRawUrl} from "../lib/github-import";
test("project snapshot rejects invalid references, invalid structure, and excessive collections",()=>{
 expect(snapshotSchema.safeParse(blankSnapshot).success).toBe(true);
 expect(snapshotSchema.safeParse({...blankSnapshot,diagram:{...blankSnapshot.diagram,links:[{from:"a",to:"b",type:"extends"}]}}).success).toBe(false);
 expect(snapshotSchema.safeParse({...blankSnapshot,offsets:{a:{x:Infinity,y:0}}}).success).toBe(false);
 expect(snapshotSchema.safeParse({...blankSnapshot,diagram:{...blankSnapshot.diagram,nodes:Array.from({length:501},(_,i)=>({id:"n"+i,kind:"class",level:0}))}}).success).toBe(false);
});
test("commands validate identity, revision and public tokens",()=>{
 expect(projectCommand.safeParse({action:"save",id:"not-uuid",revision:1,snapshot:blankSnapshot}).success).toBe(false);
 expect(projectCommand.safeParse({action:"save",id:crypto.randomUUID(),revision:0,snapshot:blankSnapshot}).success).toBe(false);
 expect(projectCommand.safeParse({action:"publicRead",token:"short"}).success).toBe(false);
 expect(canEdit("viewer")).toBe(false);expect(canEdit("editor")).toBe(true);
});
test("GitHub import accepts only supported public GitHub source file URLs",()=>{
 expect(githubRawUrl("https://github.com/example/project/blob/main/src/Model.ts").url).toBe("https://raw.githubusercontent.com/example/project/main/src/Model.ts");
 expect(()=>githubRawUrl("https://github.com.example.org/example/project/blob/main/Model.ts")).toThrow();
 expect(()=>githubRawUrl("https://github.com/example/project/blob/main/not-a-file.png")).toThrow();
});
test("fork commands require an explicit visibility choice and cannot inject another snapshot",()=>{
 const fork={action:"fork",id:crypto.randomUUID(),clientId:crypto.randomUUID(),name:"Fork",description:"",revision:1,listed:false};
 expect(projectCommand.safeParse(fork).success).toBe(true);
 expect(projectCommand.safeParse({...fork,listed:undefined}).success).toBe(false);
 expect(projectCommand.safeParse({...fork,snapshot:blankSnapshot}).success).toBe(false);
 expect(projectCommand.safeParse({action:"star",id:fork.id,starred:true,userId:"someone"}).success).toBe(false);
});
