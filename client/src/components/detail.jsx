import { useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { useDropzone } from "react-dropzone";
import { toast } from "react-toastify";
import { api, UserContext } from "./UserContext";
import { TransferProgress, WorkspaceHeading } from "./FileUI";

function SelectedImage({ file }) {
  const [url, setUrl] = useState("");

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  return url && <img className="file-thumbnail" src={url} alt="" />;
}

export default function Detail() {
  const { userInfo, checkingSession } = useContext(UserContext);
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(null);
  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop: setFiles,
    disabled: uploading,
    noClick: true,
    noKeyboard: true,
  });

  async function upload() {
    setUploading(true);
    setProgress(null);
    const body = new FormData();
    files.forEach(file => body.append("file", file));

    try {
      // The existing backend sets the upload user without sending a response.
      const setup = new AbortController();
      void axios.post(api + "/api/upload/user", { email: userInfo.email }, { signal: setup.signal, withCredentials: true })
        .catch(() => {});
      await axios.post(api + "/api/upload", body, {
        withCredentials: true,
        onUploadProgress: ({ loaded, total }) => {
          if (total) setProgress(Math.round(loaded / total * 100));
        },
      }).finally(() => setup.abort());
      toast.success("Upload complete.");
      setFiles([]);
    } catch {
      toast.error("Upload failed. Your selected files are ready to retry.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <>
      <WorkspaceHeading title="Upload files" description="Choose one or more files from your device." />
      <section className="panel">
        <div {...getRootProps({ className: isDragActive ? "drop-area dragging" : "drop-area" })}>
          <input {...getInputProps()} />
          <span className="tile-icon" aria-hidden="true">↑</span>
          <h2>{isDragActive ? "Drop files here" : "Drag files here"}</h2>
          <button className="button secondary" onClick={open} disabled={uploading}>Choose files</button>
        </div>
        {files.length > 0 && (
          <ul className="file-list" aria-label="Selected files">
            {files.map((file, index) => (
              <li key={index} className="file-row">
                <div className="selected-file">
                  {file.type.startsWith("image/") && <SelectedImage file={file} />}
                  <span className="file-name">{file.name}</span>
                </div>
                <button className="button secondary" disabled={uploading}
                  aria-label={`Remove ${file.name}`}
                  onClick={() => setFiles(current => current.filter((_, itemIndex) => itemIndex !== index))}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="actions panel-actions">
          <button className="button primary" onClick={upload}
            disabled={uploading || !files.length || !userInfo.email}>
            {uploading ? "Uploading…" : files.length > 1 ? `Upload ${files.length} files` : "Upload file"}
          </button>
          {!userInfo.email && !checkingSession &&
            <Link to="/login" state={{ next: "/detail" }}>Sign in to upload</Link>}
        </div>
        {uploading && <TransferProgress label="Upload progress" value={progress} />}
      </section>
    </>
  );
}


