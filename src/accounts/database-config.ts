/** A development deployment must never fall back to the production connection. */
export function databaseUrlFor(env:Record<string,string|undefined>){
    const isDevelopment = env.VERCEL_ENV === "preview" && (env.VERCEL_GIT_COMMIT_REF === "development" || env.APP_ORIGIN?.trim() === "https://dev.umlpro.app");
    if(!isDevelopment) return env.DATABASE_URL;
    const dedicated=env.UMLDEV_DATABASE_URL;
    if(!dedicated)throw new Error("Development database is not configured");
    const host=(url:string)=>new URL(url).hostname.replace(/-pooler(?=\.)/,"");
    if(env.DATABASE_URL && host(dedicated)===host(env.DATABASE_URL))throw new Error("Development database must not match production");
    if(env.NEON_PROJECT_ID && env.UMLDEV_NEON_PROJECT_ID===env.NEON_PROJECT_ID)throw new Error("Development Neon project must be distinct");
    return dedicated;
}
