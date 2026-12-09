/**
 * 主题：auto / light / dark
 *
 * auto 跟随系统 prefers-color-scheme；切换后写 localStorage，并在 <html> 上挂
 * data-theme 与 .dark（后者给 Element Plus 的暗色变量用）。
 */

import { ref } from 'vue'

export type ThemeMode = 'auto' | 'light' | 'dark'

/** 当前实际生效的主题；图表这类不走 CSS 的地方要读它 */
export const currentTheme = ref<'light' | 'dark'>(
  typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
)

/** 图表配色：ECharts 的颜色是写在 option 里的，必须按主题切换 */
export function chartPalette() {
  return currentTheme.value === 'dark'
    ? {
        axis: '#2a3a52',
        label: '#8b9cb3',
        split: '#1e2a3d',
        pieBorder: '#121a27',
        empty: '#1d2941',
        tooltipBg: '#1d2941',
      }
    : {
        axis: '#e4e7ec',
        label: '#98a2b3',
        split: '#eef2f6',
        pieBorder: '#ffffff',
        empty: '#eef2f6',
        tooltipBg: '#101828',
      }
}

const KEY = 'cet-study-theme'
const media = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null

export function readTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'light' || saved === 'dark' || saved === 'auto') return saved
  } catch {
    /* 隐私模式下 localStorage 可能不可用 */
  }
  return 'auto'
}

export function resolvedTheme(mode: ThemeMode = readTheme()): 'light' | 'dark' {
  if (mode === 'auto') return media?.matches ? 'dark' : 'light'
  return mode
}

export function applyTheme(mode: ThemeMode = readTheme()): 'light' | 'dark' {
  const resolved = resolvedTheme(mode)
  const root = document.documentElement
  root.dataset.theme = resolved
  root.classList.toggle('dark', resolved === 'dark')
  currentTheme.value = resolved
  return resolved
}

export function setTheme(mode: ThemeMode): 'light' | 'dark' {
  try {
    localStorage.setItem(KEY, mode)
  } catch {
    /* 存不了就只在本次生效 */
  }
  return applyTheme(mode)
}

/** 系统主题变化时，auto 模式要跟着变 */
export function watchSystemTheme(onChange?: (resolved: 'light' | 'dark') => void) {
  if (!media) return () => {}
  const handler = () => {
    if (readTheme() !== 'auto') return
    const resolved = applyTheme('auto')
    onChange?.(resolved)
  }
  media.addEventListener('change', handler)
  return () => media.removeEventListener('change', handler)
}
