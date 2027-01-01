// There are two versions of the homepage: the room, and /2d, which is a plain page with
// pictures of it. This is who gets which.

export type View = "3d" | "2d";

const KEY = "view"; // what somebody picked themselves
const WHY = "view-why"; // what was picked for them, for this visit

export const FLAT = "/2d";

// Before anything of the room is asked for. It goes in the page as it is, so it is
// written for old browsers.
export const SEND_ON = `try{var v=localStorage.getItem("${KEY}"),n=navigator,c=n.connection;if(v==="2d"||sessionStorage.getItem("${WHY}")&&v!=="3d")location.replace("${FLAT}");else if(v!=="3d"&&(n.deviceMemory<=1||c&&c.saveData)){sessionStorage.setItem("${WHY}","weak");location.replace("${FLAT}")}}catch(e){}`;

const read = (from: () => Storage, key: string) => {
  try {
    return from().getItem(key);
  } catch {
    return null; // not allowed to remember anything
  }
};
const write = (to: () => Storage, key: string, value: string) => {
  try {
    to().setItem(key, value);
  } catch {
    // Then it is asked again next time
  }
};
const long = () => window.localStorage;
const short = () => window.sessionStorage;

export const pick = (view: View) => write(long, KEY, view);
export const picked = () => read(long, KEY) as View | null;
export const isFlat = () =>
  picked() === "2d" || (picked() !== "3d" && !!read(short, WHY));

export type Why = "weak" | "slow" | "none";
export const why = () => read(short, WHY) as Why | null;

// The room is not going to work here. Returns whether there is somewhere else to go:
// not for somebody who asked for it anyway.
export function giveUp(reason: Why, place: string) {
  if (picked() === "3d") return false;
  write(short, WHY, reason);
  window.location.replace(FLAT + place);
  return true;
}
