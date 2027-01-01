// The key that opens it, for somebody on foot whose mouse is busy being their head.
// E is the first of them and the rest are numbered (see interact in World.tsx).
const Hint = ({ nth }: { nth: number }) => (
  <kbd aria-hidden className="hint">
    {nth ? nth + 1 : "E"}
  </kbd>
);

export default Hint;
