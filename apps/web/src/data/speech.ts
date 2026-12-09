/**
 * 浏览器语音能力封装：朗读（SpeechSynthesis）与识别（SpeechRecognition）。
 * 两个能力都不是所有浏览器都有，所以这里全部返回显式的能力标志，让页面自己决定降级方案。
 */

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

export function canRecognize(): boolean {
  if (typeof window === 'undefined') return false
  const w = window as unknown as Record<string, unknown>
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition)
}

/** 列出可用英文语音，用于设置面板 */
export function listVoices(): SpeechSynthesisVoice[] {
  if (!canSpeak()) return []
  return window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'))
}

export type SpeakOptions = {
  rate?: number
  lang?: string
  voiceName?: string
}

/** 朗读一段文本，返回 Promise 以便串联播放 */
export function speak(text: string, options: SpeakOptions = {}): Promise<void> {
  return new Promise((resolve) => {
    if (!canSpeak() || !text.trim()) {
      resolve()
      return
    }
    const utter = new SpeechSynthesisUtterance(text)
    utter.lang = options.lang ?? 'en-US'
    utter.rate = options.rate ?? 0.9
    if (options.voiceName) {
      const voice = window.speechSynthesis.getVoices().find((v) => v.name === options.voiceName)
      if (voice) utter.voice = voice
    }
    utter.onend = () => resolve()
    utter.onerror = () => resolve()
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utter)
  })
}

export function cancelSpeech(): void {
  if (canSpeak()) window.speechSynthesis.cancel()
}

type RecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((event: RecognitionEventLike) => void) | null
  onerror: ((event: { error?: string }) => void) | null
  onend: (() => void) | null
}

type RecognitionEventLike = {
  results: ArrayLike<ArrayLike<{ transcript: string }>>
}

type RecognitionCtor = new () => RecognitionLike

/**
 * 单次语音识别，返回识别到的文本。
 * 注意：Chrome 的实现依赖在线语音服务，网络不可用时会走 onerror，调用方需要处理。
 */
export function recognizeOnce(options: { lang?: string; timeoutMs?: number } = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    const w = window as unknown as Record<string, unknown>
    const Ctor = (w.SpeechRecognition ?? w.webkitSpeechRecognition) as RecognitionCtor | undefined
    if (!Ctor) {
      reject(new Error('当前浏览器不支持语音识别'))
      return
    }

    const rec = new Ctor()
    rec.lang = options.lang ?? 'en-US'
    rec.continuous = false
    rec.interimResults = false
    rec.maxAlternatives = 1

    let settled = false
    const finish = (fn: () => void) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      try {
        rec.stop()
      } catch {
        /* 已经停了，忽略 */
      }
      fn()
    }

    const timer = window.setTimeout(() => {
      finish(() => reject(new Error('识别超时，可能没有收音或语音服务不可用')))
    }, options.timeoutMs ?? 10000)

    rec.onresult = (event) => {
      const text = event.results?.[0]?.[0]?.transcript ?? ''
      finish(() => resolve(text.trim()))
    }
    rec.onerror = (event) => {
      const code = event.error ?? 'unknown'
      const message =
        code === 'not-allowed'
          ? '麦克风权限被拒绝，请在地址栏允许麦克风'
          : code === 'network'
            ? '语音识别服务不可达（Chrome 需要联网访问语音服务）'
            : code === 'no-speech'
              ? '没有听到声音，再试一次'
              : `识别失败：${code}`
      finish(() => reject(new Error(message)))
    }
    rec.onend = () => {
      finish(() => reject(new Error('没有识别到内容')))
    }

    try {
      rec.start()
    } catch (err) {
      finish(() => reject(err instanceof Error ? err : new Error(String(err))))
    }
  })
}
