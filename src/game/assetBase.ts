// Where the exported art and audio are served from. The Cloudflare build sets
// VITE_ASSET_BASE to the public R2 bucket's URL, whose assets/ folder CI's
// publish job keeps a mirror of main's export (scripts/upload_r2.sh). Its files
// are served no-cache, so a browser revalidates each one and takes a changed
// file on its next load. Everywhere else they come from this site's own
// /assets/.
const remote: string | undefined = import.meta.env.VITE_ASSET_BASE;

export const ASSET_BASE = remote
  ? `${remote.replace(/\/*$/, '/')}assets/`
  : `${import.meta.env.BASE_URL}assets/`;
