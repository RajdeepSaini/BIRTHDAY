/** Config paths are relative to the site's public directory, including on project Pages. */
export function publicMedia(path: string): string {
  return path.startsWith("/") && !path.startsWith("//") ? new URL(`.${path}`, document.baseURI).href : path;
}