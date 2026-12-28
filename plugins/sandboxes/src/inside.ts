// What the server and a session's worker both say of a box.

/** What people attach goes beside the code, not into it. */
export const UPLOADS = "/work/.uploads";

/** The file namespace of a box, the same on the server and the worker. */
export const filesOf = (box: string): string => `pedroklein.sandboxes.box:${box}`;
