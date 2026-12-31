import { useEffect, useRef } from 'react';

// Let the browser trap focus, handle Escape and restore the trigger on close.
export default function ReportDialog({ children, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog ref={dialog} aria-label="Report an issue" className="report-dialog"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-card">{children}</div>
    </dialog>
  );
}
