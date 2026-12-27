import katex from 'katex'
import { useMemo } from 'react'

interface MathBlockProps {
  latex: string
  display?: boolean
  className?: string
}

/**
 * Renders LaTeX mathematical and chemical equilibrium expressions via KaTeX.
 */
export function MathBlock({ latex, display = false, className = '' }: MathBlockProps) {
  const html = useMemo(
    () =>
      katex.renderToString(latex, {
        displayMode: display,
        throwOnError: false,
        strict: 'ignore',
      }),
    [latex, display],
  )

  if (display) {
    return (
      <div
        className={`my-3 overflow-x-auto ${className}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    )
  }

  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />
}
