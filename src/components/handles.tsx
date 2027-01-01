// Collaborators are credited by @handle, and the handles are real
export default function withHandles(text: string) {
  return text.split(/(@\w+)/).map((part, i) =>
    part.startsWith("@") ? (
      <a
        key={i}
        href={`https://github.com/${part.slice(1)}`}
        target="_blank"
        rel="noreferrer"
        className="plain-link"
      >
        {part}
      </a>
    ) : (
      part
    )
  );
}
