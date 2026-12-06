import { Link } from "react-router-dom";

export function WorkspaceHeading({ title, description }) {
  return (
    <div className="page-heading">
      <Link className="back-link" to="/updo">← Workspace</Link>
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
  );
}

export function TransferProgress({ value, label }) {
  return value === null
    ? <progress className="transfer-progress" aria-label={label} />
    : <progress className="transfer-progress" aria-label={label} max="100" value={value} />;
}
