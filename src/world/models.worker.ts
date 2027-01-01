import { type Model } from "./lod";
import { building, inCases } from "./models";

const here = self as unknown as {
  postMessage: (made: unknown, over: Transferable[]) => void;
};
// The building first: it is what there is to see first
const send = (name: string, model: Model) =>
  here.postMessage({ name, model }, [model.data.buffer, model.index.buffer]);
send("building", building());
send("scenes", inCases());
