import { noises } from "./noise";

// Everything made here is handed over, not copied
const here = self as unknown as {
  onmessage: (event: MessageEvent<number>) => void;
  postMessage: (made: unknown, over: Transferable[]) => void;
};
here.onmessage = ({ data: rate }) => {
  const made = noises(rate);
  const all = [
    ...Object.values(made.steps).flat(),
    ...made.hall,
    ...made.breath,
  ];
  here.postMessage(
    made,
    all.map((each) => each.buffer)
  );
};
