import { create } from 'zustand';

// Kurze, gut sichtbare Rückmeldung zu Eingaben (D2.4). Eine Meldung zur Zeit, Antippen schließt sie.
export const useNotice = create(() => ({ item: null }));
let timer = null;
export const notify = (text, kind = 'info', ms = 6000) => {
  clearTimeout(timer);
  useNotice.setState({ item: { text, kind, id: Date.now() } });
  timer = setTimeout(() => useNotice.setState({ item: null }), ms);
};
export const clearNotice = () => { clearTimeout(timer); useNotice.setState({ item: null }); };
export function NoticeHost() {
  const it = useNotice((s) => s.item);
  return it ? <div className={`inote ${it.kind}`} role="status" onClick={() => useNotice.setState({ item: null })}>{it.text}</div> : null;
}
