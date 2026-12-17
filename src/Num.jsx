export function Num({ value, onCommit, w }) {
  return (
    <input
      className="num" style={w ? { width: w } : null} key={String(value)} defaultValue={value} inputMode="decimal"
      onBlur={(e) => {
        const v = parseFloat(String(e.target.value).replace(',', '.'));
        if (!Number.isNaN(v) && v !== value) onCommit(v); else e.target.value = value;
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
    />
  );
}
