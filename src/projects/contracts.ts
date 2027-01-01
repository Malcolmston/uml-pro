import { z } from "zod";
import type { Saved } from "../lib/saved";
const id=z.string().min(1).max(256);
const text=z.string().max(1000);
const mods=z.array(z.string().max(80)).max(32).optional();
const member=z.object({name:text,access:z.enum(["public","private","protected","package"]),type:text.optional(),mods,params:z.array(z.object({name:text,type:text,mods})).max(64).optional()});
const level=z.number().finite().min(-1000).max(1000);
const node=z.object({hiddenFromAI:z.boolean().optional(),id,kind:z.enum(["class","abstract","interface","enum","record","annotation"]),level,host:id.optional(),package:text.optional(),stereotype:text.optional(),tags:z.array(text).max(64).optional(),constants:z.array(text).max(128).optional(),fields:z.array(member).max(128).optional(),methods:z.array(member).max(128).optional()});
const point=z.object({x:z.number().finite().min(-1000000).max(1000000),y:z.number().finite().min(-1000000).max(1000000)});
export const snapshotSchema=z.object({
 diagram:z.object({
  hosts:z.array(z.object({id,language:z.enum(["java","kotlin","typescript","javascript","python","csharp","cpp","go","rust","swift","php","ruby"]),level})).max(200),
  nodes:z.array(node).max(500),
  links:z.array(z.object({hiddenFromAI:z.boolean().optional(),from:id,to:id,type:z.enum(["extends","implements","composition","aggregation","association","dependency"]),label:text.optional()})).max(1500),
  notes:z.array(z.object({hiddenFromAI:z.boolean().optional(),id,kind:z.enum(["note","error"]),text:z.string().max(10000),on:id.optional()})).max(500).optional(),
 }),
 offsets:z.record(z.string().max(256),point).refine(v=>Object.keys(v).length<=2000),
}).refine(s=>{
 const nodes=new Set(s.diagram.nodes.map(n=>n.id)), hosts=new Set(s.diagram.hosts.map(h=>h.id));
 return nodes.size===s.diagram.nodes.length&&hosts.size===s.diagram.hosts.length&&
 s.diagram.nodes.every(n=>!n.host||hosts.has(n.host))&&s.diagram.links.every(l=>nodes.has(l.from)&&nodes.has(l.to));
},"Invalid diagram references");
export const blankSnapshot:Saved={diagram:{hosts:[],nodes:[],links:[],notes:[]},offsets:{}};
const projectId=z.uuid();
const revision=z.number().int().min(1).max(2147483646);
const title=z.string().trim().min(1).max(80),description=z.string().trim().max(200);
export const publicToken=z.string().regex(/^[a-zA-Z0-9_-]{43}$/);
export const projectCommand=z.discriminatedUnion("action",[
 z.object({action:z.literal("create"),clientId:z.string().regex(/^[a-zA-Z0-9-]{1,80}$/),name:title,description,snapshot:snapshotSchema,listed:z.boolean().optional()}),
 z.object({action:z.literal("deleteChat"),id:projectId,thread:z.uuid()}).strict(),
 z.object({action:z.literal("star"),id:projectId,starred:z.boolean()}).strict(),
 z.object({action:z.literal("fork"),id:projectId,revision,clientId:z.uuid(),name:title,description,listed:z.boolean()}).strict(),
 z.object({action:z.literal("save"),id:projectId,revision,snapshot:snapshotSchema}),
 z.object({action:z.literal("rename"),id:projectId,revision,name:title,description}),
 z.object({action:z.literal("delete"),id:projectId,revision}),
 z.object({action:z.literal("undelete"),id:projectId}),
 z.object({action:z.literal("restore"),id:projectId,revision,version:revision}),
 z.object({action:z.literal("invite"),id:projectId,username:z.string().trim().regex(/^[a-zA-Z0-9_]{3,30}$/),role:z.enum(["viewer","editor"])}),
 z.object({action:z.literal("revoke"),id:projectId,username:z.string().trim().regex(/^[a-zA-Z0-9_]{3,30}$/)}),
 z.object({action:z.literal("visibility"),id:projectId,revision,listed:z.boolean()}),
 z.object({action:z.literal("publish"),id:projectId}),
 z.object({action:z.literal("unpublish"),id:projectId}),
 z.object({action:z.literal("publicRead"),token:publicToken})
]);
export type ProjectCommand=z.infer<typeof projectCommand>;
export type Role="owner"|"editor"|"viewer";
export type CloudProject={id:string;clientId?:string;name:string;description:string;updated:number;revision:number;role:Role;classes:number;errors:number;published?:boolean;listed?:boolean;bytes?:number;thumbnail?:Pick<GalleryItem,"preview"|"edges">;source?:ForkSource|null};
export type ProjectDocument=CloudProject&{snapshot:Saved};
export type Version={revision:number;name:string;createdAt:string};
export type Collaborator={username:string;role:"viewer"|"editor"};
export const canEdit=(role:Role)=>role==="owner"||role==="editor";

export type StarState = { stars: number; starred: boolean };
export type ForkSource = { id: string; name: string; author: string | null };
export type GalleryProject = StarState & {source:ForkSource|null;forks:number;revision:number;id:string;name:string;description:string;author:string|null;updated:number;classes:number;relationships:number};
export type GalleryItem=GalleryProject & {preview:{id:string;fields:string[]}[];edges:[number,number][]};
export type GalleryResult={items:GalleryItem[];hasMore:boolean};
export type GalleryDocument=GalleryProject&{snapshot:Saved};
