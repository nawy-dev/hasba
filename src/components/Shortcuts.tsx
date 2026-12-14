const shortcuts: [string, string][] = [
  ['Enter', 'النتيجة'],
  ['Esc', 'مسح الكل'],
  ['( )', 'أقواس'],
  ['^', 'أس'],
  ['r', 'جذر'],
  ['p', 'π'],
]

/** Web only: the keyboard does everything the keys do, including pasting an expression. */
export function Shortcuts() {
  return (
    <div className="shortcuts">
      <h3>لوحة المفاتيح</h3>
      <dl>
        {shortcuts.map(([key, meaning]) => (
          <div key={key}><dt><kbd>{key}</kbd></dt><dd>{meaning}</dd></div>
        ))}
      </dl>
      <p>يمكنك أيضًا لصق عملية كاملة.</p>
    </div>
  )
}
