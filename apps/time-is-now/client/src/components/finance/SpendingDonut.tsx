import { useMemo, useState } from 'react'

export interface SpendingSlice {
  categoryId: number
  name: string
  color: string
  amount: number
}

const CENTER = 60
const RADIUS = 52
const STROKE = 14

export function SpendingDonut({ slices, total }: { slices: SpendingSlice[]; total: number }) {
  const [activeId, setActiveId] = useState<number | null>(null)
  const circumference = 2 * Math.PI * RADIUS

  const segments = useMemo(() => {
    let offset = 0
    return slices.map((slice) => {
      const fraction = total > 0 ? slice.amount / total : 0
      const length = fraction * circumference
      const segment = {
        ...slice,
        fraction,
        dash: `${Math.max(length - 2, 0)} ${circumference}`,
        offset,
      }
      offset -= length
      return segment
    })
  }, [slices, total, circumference])

  const active = segments.find((segment) => segment.categoryId === activeId)
  const highlight = (categoryId: number | null) => setActiveId(categoryId)

  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-6">
      <div className="relative mx-auto h-40 w-40 shrink-0">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" role="img" aria-label="Spending per category">
          <circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            fill="none"
            strokeWidth={STROKE}
            className="stroke-gray-200"
          />
          {segments.map((segment) => {
            const isActive = segment.categoryId === activeId
            return (
              <circle
                key={segment.categoryId}
                cx={CENTER}
                cy={CENTER}
                r={RADIUS}
                fill="none"
                stroke={segment.color}
                strokeWidth={isActive ? STROKE + 3 : STROKE}
                strokeDasharray={segment.dash}
                strokeDashoffset={segment.offset}
                className={`cursor-pointer transition-all duration-150 ${
                  activeId !== null && !isActive ? 'opacity-35' : 'opacity-100'
                }`}
                onMouseEnter={() => highlight(segment.categoryId)}
                onMouseLeave={() => highlight(null)}
              >
                <title>
                  {`${segment.name}: ${segment.amount.toFixed(2)} (${(segment.fraction * 100).toFixed(0)}%)`}
                </title>
              </circle>
            )
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <p className="max-w-[6.5rem] truncate text-xs text-gray-500">
            {active ? active.name : 'Total spent'}
          </p>
          <p className="text-lg font-semibold text-gray-800">
            {(active ? active.amount : total).toFixed(2)}
          </p>
          <p className="text-xs text-gray-500">
            {active ? `${(active.fraction * 100).toFixed(0)}% of spending` : `${slices.length} categories`}
          </p>
        </div>
      </div>

      <ul className="min-w-0 flex-1 space-y-0.5">
        {segments.map((segment) => (
          <li key={segment.categoryId}>
            <button
              type="button"
              onMouseEnter={() => highlight(segment.categoryId)}
              onMouseLeave={() => highlight(null)}
              onFocus={() => highlight(segment.categoryId)}
              onBlur={() => highlight(null)}
              className={`flex w-full items-center gap-2 rounded-md px-2 py-1 text-left transition ${
                segment.categoryId === activeId ? 'bg-hairline' : 'hover:bg-hairline'
              }`}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: segment.color }}
              />
              <span className="min-w-0 flex-1 truncate text-sm text-gray-700">{segment.name}</span>
              <span className="shrink-0 text-xs text-gray-500">
                {(segment.fraction * 100).toFixed(0)}%
              </span>
              <span className="w-20 shrink-0 text-right text-sm font-medium text-gray-800">
                {segment.amount.toFixed(2)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
