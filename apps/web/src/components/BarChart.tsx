export interface BarSeriesItem {
  label: string
  value: number
  color: string
  note?: string
}

export function BarChart({
  title,
  unitLabel,
  items,
  total,
}: {
  title: string
  unitLabel: string
  items: BarSeriesItem[]
  total?: number
}) {
  const maxVal = Math.max(1, ...items.map((item) => item.value))
  const denominator = total ?? items.reduce((sum, item) => sum + item.value, 0)

  return (
    <figure className="chart-figure">
      <figcaption className="chart-title">{title}</figcaption>
      <div className="chart-bars" role="img" aria-label={`${title} bar chart`}>
        {items.map((item) => {
          const widthPct =
            item.value === 0 ? 0 : Math.max(4, Math.round((item.value / maxVal) * 100))
          return (
            <div className="chart-row" key={item.label}>
              <span className="chart-label">{item.label}</span>
              <div className="chart-track" aria-hidden="true">
                <div
                  className="chart-fill"
                  style={{ width: `${widthPct}%`, backgroundColor: item.color }}
                />
              </div>
              <span className="chart-value tabular-nums">{item.value}</span>
            </div>
          )
        })}
      </div>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Category</th>
              <th scope="col">{unitLabel}</th>
              <th scope="col">Share</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {items.map((item) => (
              <tr key={item.label}>
                <td>{item.label}</td>
                <td>{item.value}</td>
                <td>
                  {denominator > 0
                    ? `${Math.round((item.value / denominator) * 1000) / 10}%`
                    : 'Unavailable'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}
