import { pool } from "../accounts/server";
import type { GalleryItem, GalleryResult, GalleryDocument } from "./contracts";
const size = 12;
export const previewFields = `ARRAY(SELECT jsonb_build_object('id',n->>'id','fields',
      ARRAY(SELECT (CASE field->>'access' WHEN 'private' THEN '− ' WHEN 'protected' THEN '# ' WHEN 'package' THEN '~ ' ELSE '+ ' END) || left(field->>'name',15) FROM jsonb_array_elements(n->'fields') field LIMIT 2))
      FROM jsonb_array_elements(snapshot->'diagram'->'nodes') n LIMIT 4) AS preview,
    ARRAY(SELECT ARRAY[link->>'from',link->>'to'] FROM jsonb_array_elements(snapshot->'diagram'->'links') link LIMIT 12) AS links`;
export function previewEdges(preview:GalleryItem["preview"], links:string[][]){
        const ids = preview.map((n: { id: string }) => n.id);
        const edges: [number, number][] = [];
        for (const [from="", to=""] of links) {
            const a = ids.indexOf(from),
                b = ids.indexOf(to);
            if (a >= 0 && b >= 0 && a !== b) edges.push([a, b]);
        }
        return edges;
}
// A private source must never reveal its current name, author or URL.
export const forkSource = `(SELECT jsonb_build_object('id',s.id,'name',s.name,'author',creator.username)
 FROM uml_project s JOIN "user" creator ON creator.id=s.owner_id
 WHERE s.id=p.forked_from AND s.listed AND s.deleted_at IS NULL)`;
const starred = `EXISTS(SELECT 1 FROM uml_project_star st WHERE st.project_id=p.id AND st.user_id=$1)`;
const fields = `${forkSource} AS source,p.revision,
 (SELECT count(*)::int FROM uml_project_star st WHERE st.project_id=p.id) AS stars,
 ${starred} AS starred,
 (SELECT count(*)::int FROM uml_project f WHERE f.forked_from=p.id AND f.listed AND f.deleted_at IS NULL) AS forks,
 p.id,p.name,p.description,u.username AS author,p.updated_at,
 jsonb_array_length(p.snapshot->'diagram'->'nodes') AS classes,
 jsonb_array_length(p.snapshot->'diagram'->'links') AS relationships`;
const source = 'FROM uml_project p JOIN "user" u ON u.id=p.owner_id WHERE p.listed AND p.deleted_at IS NULL';
export async function galleryProject(id: string, user: string | null): Promise<GalleryDocument | null> {
    const p = (await pool.query(`SELECT ${fields},p.snapshot ${source} AND p.id=$2`, [user, id])).rows[0];
    if (!p) return null;
    const { updated_at, ...doc } = p;
    return { ...doc, updated: updated_at.getTime() };
}
export async function galleryPage(
    q: string,
    page: number,
    sort: string,
    user: string | null,
    onlyStarred: boolean,
): Promise<GalleryResult> {
    const order = sort === "classes" ? "classes DESC," : sort === "stars" ? "stars DESC," : "";
    // Select the page first. Send only a small schematic preview, never full documents in a list.
    const rows = (
        await pool.query(
            `WITH results AS MATERIALIZED (
    SELECT ${fields},p.snapshot ${source}
    ${onlyStarred ? "AND " + starred : ""}
    AND ($2=''  OR strpos(lower(p.name || ' ' || p.description || ' ' || coalesce(u.username,'')),lower($2))>0)
    ORDER BY ${order} p.updated_at DESC,p.id LIMIT $3 OFFSET $4
  ) SELECT id,name,description,author,updated_at,classes,relationships,revision,source,stars,starred,forks,
    ${previewFields}
    FROM results ORDER BY ${order} updated_at DESC,id`,
            [user, q, size + 1, page * size],
        )
    ).rows;
    const items = rows.slice(0, size).map(({ updated_at, links, preview, ...rest }) => {
        const edges = previewEdges(preview,links);
        return { ...rest, preview, edges, updated: updated_at.getTime() } as GalleryItem;
    });
    return { items, hasMore: rows.length > size };
}
