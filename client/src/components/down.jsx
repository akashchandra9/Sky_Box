import { useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import fileDownload from "js-file-download";
import { toast } from "react-toastify";
import { api, UserContext } from "./UserContext";
import { TransferProgress, WorkspaceHeading } from "./FileUI";

export default function Down() {
  const { userInfo, checkingSession } = useContext(UserContext);
  const email = userInfo.email;
  const [fileName, setFileName] = useState("");
  const [files, setFiles] = useState([]);
  const [listStatus, setListStatus] = useState("loading");
  const [revision, setRevision] = useState(0);
  const [preview, setPreview] = useState("");
  const [deleteTarget, setDeleteTarget] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [downloading, setDownloading] = useState("");
  const [progress, setProgress] = useState(null);

  useEffect(() => {
    if (!email) return;
    const controller = new AbortController();
    setListStatus("loading");
    axios.post(api + "/api/files", { email }, { signal: controller.signal, withCredentials: true })
      .then(response => {
        setFiles(response.data);
        setListStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setListStatus("error");
      });

    return () => controller.abort();
  }, [email, revision]);

  async function download(name) {
    if (!name.trim() || downloading) return;
    setDownloading(name);
    setProgress(null);
    try {
      const response = await axios.post(api + "/api/down", { download: name, email }, {
        responseType: "blob",
        withCredentials: true,
        onDownloadProgress: ({ loaded, total }) => {
          if (total) setProgress(Math.round(loaded / total * 100));
        },
      });
      fileDownload(response.data, name);
      toast.success("Download ready.");
    } catch {
      toast.error("Could not download the file.");
    } finally {
      setDownloading("");
    }
  }

  async function deleteFile() {
    setDeleting(true);
    try {
      const response = await fetch(api + "/api/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ download: deleteTarget, email }),
      });
      if (!response.ok) throw new Error();
      setFiles(current => current.filter(file => file !== deleteTarget));
      if (preview === deleteTarget) setPreview("");
      setDeleteTarget("");
      setRevision(current => current + 1);
      toast.success("File deleted.");
    } catch {
      toast.error("Could not delete the file.");
    } finally {
      setDeleting(false);
    }
  }

  const previewUrl = api + "/api/files/" + encodeURIComponent(preview);
  return (
    <>
      <WorkspaceHeading title="Your files" description="Browse, preview and download your uploaded files." />
      {!email ? (
        <div className="panel">
          {checkingSession ? <p role="status">Checking your session…</p> :
            <Link className="button primary" to="/login" state={{ next: "/down" }}>Sign in to view files</Link>}
        </div>
      ) : (
        <div className="panel">
          <form className="lookup" onSubmit={event => { event.preventDefault(); download(fileName); }}>
            <label>File name
              <input value={fileName} placeholder="Enter the exact file name"
                onChange={event => setFileName(event.target.value)} />
            </label>
            <button className="button primary" disabled={!fileName.trim() || Boolean(downloading)}>Download</button>
            <button className="button secondary" type="button" disabled={!fileName.trim() || deleting}
              onClick={() => setDeleteTarget(fileName)}>Delete</button>
          </form>
          {downloading && <TransferProgress value={progress} label={`Downloading ${downloading}`} />}
          {deleteTarget && (
            <div className="notice" role="group" aria-label="Confirm deletion">
              <p>Delete <strong>{deleteTarget}</strong>?</p>
              <div className="actions">
                <button className="button danger" onClick={deleteFile} disabled={deleting}>
                  {deleting ? "Deleting…" : "Delete file"}
                </button>
                <button className="button secondary" onClick={() => setDeleteTarget("")} disabled={deleting}>Cancel</button>
              </div>
            </div>
          )}
          <div className="section-heading">
            <h2>Uploaded files</h2>
            <button className="button secondary" disabled={listStatus === "loading"}
              onClick={() => setRevision(current => current + 1)}>Refresh</button>
          </div>
          {listStatus === "loading" && <p className="muted" role="status">Loading files…</p>}
          {listStatus === "error" && <p className="muted" role="status">Could not load your files. Try refreshing.</p>}
          {listStatus === "ready" && !files.length && (
            <div className="empty"><p>No files uploaded yet.</p><Link to="/detail">Upload a file</Link></div>
          )}
          <ul className="file-list" aria-label="Uploaded files">
            {files.map((file, index) => (
              <li className="file-row" key={index}>
                <span className="file-name">{file}</span>
                <div className="actions">
                  <button className="button secondary" onClick={() => download(file)} disabled={Boolean(downloading)}>
                    {downloading === file ? "Downloading…" : "Download"}
                  </button>
                  <button className="button secondary" onClick={() => setPreview(file)}>Preview</button>
                  <button className="button secondary" onClick={() => setDeleteTarget(file)} disabled={deleting}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
          {preview && (
            <section className="notice">
              <div className="section-heading">
                <h2 className="file-name">{preview}</h2>
                <button className="button secondary" onClick={() => setPreview("")}>Close preview</button>
              </div>
              {/\.(jpe?g|png|gif)$/i.test(preview)
                ? <img className="preview-media" src={previewUrl} alt={preview} />
                : <video className="preview-media" key={preview} src={previewUrl} controls playsInline />}
            </section>
          )}
        </div>
      )}
    </>
  );
}
