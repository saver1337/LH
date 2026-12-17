import { memo, useMemo } from 'react'
import { View } from 'react-native'

interface QrCodeViewProps {
  matrix: boolean[][]
  size?: number
}

export default memo(({ matrix, size = 210 }: QrCodeViewProps) => {
  const content = useMemo(() => {
    const count = matrix.length
    if (!count) return { count: 0, cell: 0, rows: [] as Array<Array<{ left: number, width: number }>> }
    const cell = Math.max(2, Math.floor(size / (count + 8)))
    const rows: Array<Array<{ left: number, width: number }>> = []
    for (let y = 0; y < count; y++) {
      const runs: Array<{ left: number, width: number }> = []
      let x = 0
      while (x < count) {
        if (!matrix[y][x]) {
          x++
          continue
        }
        let len = 1
        while (x + len < count && matrix[y][x + len]) len++
        runs.push({ left: x * cell, width: len * cell })
        x += len
      }
      rows.push(runs)
    }
    return { count, cell, rows }
  }, [matrix, size])

  if (!content.count) return null
  const { count, cell, rows } = content
  const padding = cell * 4
  const innerSize = count * cell
  return (
    <View style={{ backgroundColor: '#fff', padding, borderRadius: 6 }}>
      <View style={{ width: innerSize, height: innerSize }}>
        {rows.map((runs, y) => (
          <View key={y} style={{ position: 'absolute', left: 0, top: y * cell, width: innerSize, height: cell }}>
            {runs.map((run, index) => (
              <View
                key={index}
                style={{
                  position: 'absolute',
                  left: run.left,
                  top: 0,
                  width: run.width,
                  height: cell,
                  backgroundColor: '#000',
                }}
              />
            ))}
          </View>
        ))}
      </View>
    </View>
  )
})
