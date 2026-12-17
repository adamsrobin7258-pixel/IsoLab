import { useEffect } from 'react';

// Einfacher Bestätigungsdialog (D2): Abbrechen links, Bestätigen rechts. Klick daneben = Abbrechen.
export default function Confirm({ title, children, yes = 'OK', no = 'Abbrechen', danger, onYes, onNo }) {
  useEffect(() => { const f = (e) => { if (e.key === 'Escape') onNo(); }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [onNo]);
  return (
    <div className="modal confirm-bg" onClick={onNo}>
      <div className="dlg bkdlg confirm" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <div className="confirm-body">{children}</div>
        <div className="bkbtns"><button className="confirm-no" onClick={onNo}>{no}</button><button className={`confirm-yes${danger ? ' danger' : ''}`} onClick={onYes}>{yes}</button></div>
      </div>
    </div>
  );
}
