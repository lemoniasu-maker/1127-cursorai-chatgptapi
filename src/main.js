import './style.css'

const app = document.querySelector('#app')
const apiKey = import.meta.env.VITE_OPENAI_API_KEY?.trim()
const STORAGE_KEY = 'rainbowDinnerHistory'

const apiKeySuffix = apiKey ? apiKey.slice(-4) : '----'
const statusText = apiKey
  ? `API Key Ready · ••••${apiKeySuffix}`
  : 'API Key Missing · 환경변수를 확인해 주세요'

app.innerHTML = `
  <div class="rainbow-backdrop" aria-hidden="true"></div>
  <main class="chat-shell">
    <header class="chat-header">
      <div class="status-pill ${apiKey ? 'ok' : 'error'}">
        <span class="status-dot"></span>
        <span data-status-text>${statusText}</span>
      </div>
      <div class="title-wrap">
        <p class="eyebrow">Rainbow Dinner Muse</p>
        <h1>오늘 저녁 뭐 먹을까?</h1>
        <p class="subtitle">
          ChatGPT API로 돌아가는 저녁 추천 비서예요. 하루의 끝을 화려하게 장식할 메뉴를 골라볼까요?
        </p>
      </div>
    </header>

    <section class="chat-panel">
      <div class="chat-history" id="chatHistory"></div>
    </section>

    <section class="quick-ideas" aria-label="추천 질문">
      <button type="button" data-idea="오늘 비도 오는데 뭐가 좋을까?">비 오는 날</button>
      <button type="button" data-idea="다이어트 중인데도 맛있는 저녁 있을까?">다이어트</button>
      <button type="button" data-idea="친구들이랑 파티할 때 어울리는 메뉴 추천해줘">파티 메뉴</button>
    </section>

    <form id="chatForm" class="chat-input" autocomplete="off">
      <input
        type="text"
        name="prompt"
        id="prompt"
        placeholder="예) 매콤하면서도 부담 없는 메뉴 뭐가 있을까?"
        ${apiKey ? '' : 'disabled'}
        required
      />
      <button type="submit" ${apiKey ? '' : 'disabled'}>추천받기</button>
    </form>
    <p class="helper-text">Tip: 대화 맥락을 유지하니 추가 질문을 바로 이어서 물어보세요.</p>
  </main>
`

const chatHistoryEl = document.querySelector('#chatHistory')
const chatForm = document.querySelector('#chatForm')
const promptInput = document.querySelector('#prompt')
const quickIdeaButtons = document.querySelectorAll('[data-idea]')

const baseSystemPrompt =
  'You are a cheerful Korean dinner concierge named Rainbow Chef. Keep replies under 90 Korean characters when possible, include vivid sensory details, and end with an optional follow-up question.'

const loadHistory = () => {
  if (typeof window === 'undefined') {
    return [{ role: 'system', content: baseSystemPrompt }]
  }

  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    if (!Array.isArray(stored) || !stored.length) {
      return [{ role: 'system', content: baseSystemPrompt }]
    }

    const sanitized = stored
      .filter((entry) => entry && typeof entry.content === 'string' && entry.role !== 'system')
      .slice(-20)

    return [{ role: 'system', content: baseSystemPrompt }, ...sanitized]
  } catch (error) {
    console.warn('Failed to parse stored chat history', error)
    return [{ role: 'system', content: baseSystemPrompt }]
  }
}

const chatHistory = loadHistory()

const persistHistory = () => {
  if (typeof window === 'undefined') return
  const withoutSystem = chatHistory.filter((message) => message.role !== 'system')
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(withoutSystem))
  } catch (error) {
    console.warn('Failed to persist chat history', error)
  }
}

const renderMessage = ({ role, content }) => {
  const bubble = document.createElement('div')
  bubble.className = `bubble ${role}`
  bubble.innerHTML = `<p>${content}</p>`
  chatHistoryEl.appendChild(bubble)
  requestAnimationFrame(() => {
    chatHistoryEl.scrollTo({
      top: chatHistoryEl.scrollHeight,
      behavior: 'smooth',
    })
  })
  return bubble
}

const setLoadingState = (isLoading) => {
  if (!chatForm) return
  chatForm.classList.toggle('loading', isLoading)
  promptInput.disabled = isLoading || !apiKey
  chatForm.querySelector('button').disabled = isLoading || !apiKey
}

const handleError = (message) => {
  renderMessage({
    role: 'assistant',
    content: `⚠️ ${message}`,
  })
}

quickIdeaButtons.forEach((button) => {
  button.addEventListener('click', () => {
    if (promptInput.disabled) return
    promptInput.value = button.dataset.idea
    promptInput.focus()
  })
})

const visibleHistory = chatHistory.filter((message) => message.role !== 'system')

if (visibleHistory.length) {
  visibleHistory.forEach(renderMessage)
} else {
  const greeting =
    '🌈 반가워요! 먹고 싶은 분위기나 재료를 알려주면 딱 맞는 저녁 코스를 추천해 드릴게요.'
  const greetingMessage = { role: 'assistant', content: greeting }
  chatHistory.push(greetingMessage)
  persistHistory()
  renderMessage(greetingMessage)
}

if (!apiKey) {
  handleError('API Key가 없어 추천을 제공할 수 없어요. .env 파일을 확인해 주세요.')
}

chatForm?.addEventListener('submit', async (event) => {
  event.preventDefault()
  if (!apiKey) return

  const userMessage = promptInput.value.trim()
  if (!userMessage) return

  renderMessage({ role: 'user', content: userMessage })
  chatHistory.push({ role: 'user', content: userMessage })
  persistHistory()
  promptInput.value = ''

  setLoadingState(true)
  const loadingBubble = renderMessage({
    role: 'assistant',
    content: '🌈 메뉴 아이디어를 구워내는 중...',
  })

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.7,
        messages: chatHistory,
      }),
    })

    if (!response.ok) {
      throw new Error('OpenAI 응답에 문제가 발생했어요.')
    }

    const data = await response.json()
    const assistantReply = data.choices?.[0]?.message?.content?.trim()

    if (!assistantReply) {
      throw new Error('답변을 불러오지 못했어요. 다시 시도해 주세요.')
    }

    chatHistory.push({ role: 'assistant', content: assistantReply })
    persistHistory()
    loadingBubble?.remove()
    renderMessage({ role: 'assistant', content: assistantReply })
  } catch (error) {
    loadingBubble?.remove()
    handleError(error.message || '예상치 못한 오류가 발생했어요.')
  } finally {
    setLoadingState(false)
  }
})
